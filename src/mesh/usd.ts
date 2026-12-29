/**
 * The USD writers of the mesh stage (design section "USD output"). The `usda` output is a Universal Scene Description
 * file as text. The `usdz` output is a ZIP package with that text as its one stored entry, with the data at a multiple
 * of 64 bytes. The output holds no date, so the same meshes always give the same bytes.
 */
import { RenderError } from "../errors.ts";
import { assertFinite } from "./finite.ts";
import { DEFAULT_COLOUR, materialName, triangleGroups } from "./glb.ts";
import type { CadMesh, LinearUnit } from "./read.ts";
import { writeStoredZip } from "./zip.ts";

/** The value of `metersPerUnit` for each output unit of the STEP and IGES readers. */
export const USD_METERS_PER_UNIT: Readonly<Record<LinearUnit, number>> = { millimeter: 0.001, centimeter: 0.01, meter: 1, inch: 0.0254, foot: 0.3048 };

/** The name of the root prim, which is the default prim of the stage. */
const ROOT = "model";
/** The name of the scope that holds the materials. A solid cannot have this name. */
const LOOKS = "Looks";
/** The name of the usda file in a usdz package. */
const USDZ_ENTRY = "model.usda";
/** The alignment of the data of an entry of a usdz package, in bytes. */
const USDZ_ALIGN = 64;
/** The largest number of characters of an identifier, before the suffix of a clash. */
const MAX_IDENTIFIER = 64;

/**
 * The bytes that a size bound counts per vertex (a point and a normal, with 22 characters or fewer for each number), per triangle (a count, three indexes, a colour
 * and a subset index), per mesh, per group of faces (a subset and a material), per code unit of a name (the longest
 * escape, `\x01`, has four bytes), and the fixed part.
 */
const BOUND = { vertex: 150, triangle: 100, mesh: 1024, group: 1536, nameUnit: 4, fixed: 4096 };
/** The bytes that the ZIP structure of a usdz package adds to the usda text, as an upper bound. */
const USDZ_OVERHEAD = 256;

/** The options of the USD writers. */
export interface UsdOptions {
  /** The length of one unit in metres, a finite number larger than 0. The default is 0.001: the mesh stage works in millimetres. */
  metersPerUnit?: number;
  /** With Y up, the root turns the model from the Z axis to the Y axis. */
  upAxis?: "Y" | "Z";
  /** The output format that an error message names. */
  format?: "usda" | "usdz";
}

/** Check the up axis for a call from JavaScript or a worker. */
export function usdUpAxis(value: unknown, format: string): "Y" | "Z" {
  if (value === undefined) return "Z";
  if (value === "Y" || value === "Z") return value;
  throw new RenderError("E_INPUT", `${format} upAxis must be Y or Z`);
}

const TEXT_ENCODER = new TextEncoder();

/**
 * The text of a single-precision number: the shortest decimal text that gives the same single-precision number. The
 * value is a single-precision number already. Nine significant digits always give the same number.
 */
export function floatText(value: number): string {
  if (value === 0) return "0";
  if (Number.isInteger(value) && value >= -999999 && value <= 999999) return String(value);
  const n6 = Number(value.toPrecision(6));
  if (Math.fround(n6) === value) return String(n6);
  const n7 = Number(value.toPrecision(7));
  if (Math.fround(n7) === value) return String(n7);
  const n8 = Number(value.toPrecision(8));
  if (Math.fround(n8) === value) return String(n8);
  return String(Number(value.toPrecision(9)));
}

/** Formats a single-precision value using a bounded per-call cache for repeated coordinates and normals. */
function cachedFloatText(value: number, cache: Map<number, string>): string {
  if (value === 0) return "0";
  if (Number.isInteger(value) && value >= -999999 && value <= 999999) return String(value);
  let text = cache.get(value);
  if (text !== undefined) return text;
  text = floatText(value);
  if (cache.size < 8192) cache.set(value, text);
  return text;
}

/**
 * Makes a USD identifier from a name. An identifier holds ASCII letters, digits and the underscore only, and its first
 * character is not a digit. Each other character becomes an underscore. An empty name becomes one underscore.
 */
export function usdIdentifier(name: string): string {
  const safe = name.slice(0, MAX_IDENTIFIER).replace(/[^A-Za-z0-9_]/g, "_");
  if (safe === "") return "_";
  return /^[0-9]/.test(safe) ? `_${safe}`.slice(0, MAX_IDENTIFIER) : safe;
}

/**
 * The identifier of a name that no other prim under the same parent has. On a clash, the identifier gets an underscore
 * and the lowest number from 1 that makes it free. The function adds the result to the used identifiers.
 *
 * The suffixes map keeps, for each base identifier, the next number to try. Each parent has one map beside its set of
 * used identifiers. The set only grows, so each number below the next number stays used, and the search can start
 * at the next number. The result is the same as a search from 1, also when a name such as `part_1` comes before or
 * after the clashes. Thus N names of one base cost about N lookups, not N * N / 2.
 */
export function uniqueIdentifier(name: string, used: Set<string>, suffixes: Map<string, number>): string {
  const base = usdIdentifier(name);
  let n = suffixes.get(base) ?? 0;
  let identifier = n === 0 ? base : `${base}_${n}`;
  while (used.has(identifier)) {
    n++;
    identifier = `${base}_${n}`;
  }
  suffixes.set(base, n + 1);
  used.add(identifier);
  return identifier;
}

/**
 * Escapes a text for a USD string in double quotes. A backslash and a double quote get a backslash. A line feed, a
 * carriage return and a tab become `\n`, `\r` and `\t`. Each other control character becomes `\x` and two hexadecimal
 * digits. Thus the string stays on one line, and no character of a name ends the string.
 */
export function escapeUsdString(text: string): string {
  return text.replace(/[\\"\u0000-\u001f\u007f]/g, (c) => {
    if (c === "\\" || c === '"') return `\\${c}`;
    if (c === "\n") return "\\n";
    if (c === "\r") return "\\r";
    if (c === "\t") return "\\t";
    return `\\x${c.charCodeAt(0).toString(16).padStart(2, "0")}`;
  });
}

/** One prim of the output: its type, its name, its metadata lines, its property lines and its child prims. */
interface Prim {
  type: string;
  name: string;
  meta: string[];
  props: string[];
  children: Prim[];
}

/** Adds the lines of a prim to the output, with the given indent. An empty line is between the properties and each child. */
function pushPrim(out: string[], prim: Prim, indent: string): void {
  const inner = `${indent}    `;
  if (prim.meta.length === 0) {
    out.push(`${indent}def ${prim.type} "${prim.name}"`);
  } else {
    out.push(`${indent}def ${prim.type} "${prim.name}" (`);
    for (const line of prim.meta) out.push(inner + line);
    out.push(`${indent})`);
  }
  out.push(`${indent}{`);
  for (const line of prim.props) out.push(inner + line);
  for (const [n, child] of prim.children.entries()) {
    if (n > 0 || prim.props.length > 0) out.push("");
    pushPrim(out, child, inner);
  }
  out.push(`${indent}}`);
}

/** The property lines of an attribute with one metadata value, the interpolation. */
const withInterpolation = (attribute: string, interpolation: string): string[] => [`${attribute} (`, `    interpolation = "${interpolation}"`, ")"];

/** The text of a list of vectors of three single-precision numbers: `[(x, y, z), ...]`. */
function vectorList(values: ArrayLike<number>, cache?: Map<number, string>): string {
  const count = Math.floor(values.length / 3);
  const items = new Array<string>(count);
  const c = cache ?? new Map<number, string>();
  for (let k = 0; k < count; k++) {
    const i = k * 3;
    items[k] = `(${cachedFloatText(values[i]!, c)}, ${cachedFloatText(values[i + 1]!, c)}, ${cachedFloatText(values[i + 2]!, c)})`;
  }
  return `[${items.join(", ")}]`;
}

/** The text of a colour with channels from 0 to 1. A channel outside the range is clamped. Each channel has six significant digits. */
function colourText(colour: readonly number[]): string {
  return `(${colour.map((c) => String(Number(Math.min(1, Math.max(0, c)).toPrecision(6)))).join(", ")})`;
}

const API_SCHEMAS = 'prepend apiSchemas = ["MaterialBindingAPI"]';

/** The materials of the stage: one for each group of a colour and a name, in the order of first use. */
interface Materials {
  identifierOf: Map<string, string>;
  used: Set<string>;
  /** The next suffix number of each base identifier of the materials. */
  suffixes: Map<string, number>;
  prims: Prim[];
}

/** The identifier of the material of a group of faces. The first use of a group adds its material prim. */
function materialOf(materials: Materials, format: string, meshName: string, group: { key: string; colour: [number, number, number] | null; name: string | null }): string {
  const known = materials.identifierOf.get(group.key);
  if (known !== undefined) return known;
  const name = materialName(group);
  const identifier = uniqueIdentifier(name, materials.used, materials.suffixes);
  materials.identifierOf.set(group.key, identifier);
  const colour = group.colour ?? DEFAULT_COLOUR;
  assertFinite(format, `mesh "${meshName}" colour`, colour);
  materials.prims.push({
    type: "Material",
    name: identifier,
    meta: [`displayName = "${escapeUsdString(name)}"`],
    props: [`token outputs:surface.connect = </${ROOT}/${LOOKS}/${identifier}/surface.outputs:surface>`],
    children: [
      {
        type: "Shader",
        name: "surface",
        meta: [],
        props: ['uniform token info:id = "UsdPreviewSurface"', `color3f inputs:diffuseColor = ${colourText(colour)}`, "token outputs:surface"],
        children: [],
      },
    ],
  });
  return identifier;
}

/**
 * Rejects with E_INPUT when a value of the mesh is not a finite single-precision number, when the indexes are not a list
 * of triangles, or when an index is outside the mesh.
 */
function checkMesh(format: string, mesh: CadMesh, normals: Float32Array | undefined): void {
  assertFinite(format, `mesh "${mesh.name}" positions`, mesh.positions, true);
  if (normals !== undefined) assertFinite(format, `mesh "${mesh.name}" normals`, normals, true);
  if (mesh.indices.length % 3 !== 0) {
    throw new RenderError("E_INPUT", `the ${format} output cannot hold mesh "${mesh.name}": ${mesh.indices.length} indices are not a list of triangles`);
  }
  const vertices = mesh.positions.length / 3;
  for (let i = 0; i < mesh.indices.length; i++) {
    if (!(mesh.indices[i]! < vertices)) {
      throw new RenderError("E_INPUT", `the ${format} output cannot hold mesh "${mesh.name}" indices[${i}] = ${mesh.indices[i]}: the mesh has ${vertices} vertices`);
    }
  }
}

/** The `Xform` prim of one mesh, with its `Mesh` prim. The function adds the materials of the mesh to the materials of the stage. */
function solidPrim(mesh: CadMesh, identifier: string, materials: Materials, format: string, floatCache: Map<number, string>): Prim {
  const normals = mesh.normals !== undefined && mesh.normals.length === mesh.positions.length ? mesh.normals : undefined;
  checkMesh(format, mesh, normals);
  const p = mesh.positions;
  let min0 = Infinity, min1 = Infinity, min2 = Infinity;
  let max0 = -Infinity, max1 = -Infinity, max2 = -Infinity;
  for (let i = 0, len = p.length; i < len; i += 3) {
    const x = p[i]!, y = p[i + 1]!, z = p[i + 2]!;
    if (x < min0) min0 = x;
    if (x > max0) max0 = x;
    if (y < min1) min1 = y;
    if (y > max1) max1 = y;
    if (z < min2) min2 = z;
    if (z > max2) max2 = z;
  }
  const triangles = mesh.indices.length / 3;
  const groups = triangleGroups(mesh).map((group) => ({ group, material: materialOf(materials, format, mesh.name, group) }));
  const single = groups.length === 1;
  const countsText = triangles > 0 ? `${"3, ".repeat(triangles - 1)}3` : "";
  const props = [
    `float3[] extent = ${vectorList([min0, min1, min2, max0, max1, max2], floatCache)}`,
    `int[] faceVertexCounts = [${countsText}]`,
    `int[] faceVertexIndices = [${mesh.indices.join(", ")}]`,
  ];
  if (single) props.push(`rel material:binding = </${ROOT}/${LOOKS}/${groups[0]!.material}>`);
  if (normals !== undefined) props.push(...withInterpolation(`normal3f[] normals = ${vectorList(normals, floatCache)}`, "vertex"));
  props.push(`point3f[] points = ${vectorList(p, floatCache)}`);
  if (single) {
    props.push(...withInterpolation(`color3f[] primvars:displayColor = [${colourText(groups[0]!.group.colour ?? DEFAULT_COLOUR)}]`, "constant"));
  } else {
    const colourOf = new Array<string>(triangles);
    for (const { group } of groups) {
      const colour = colourText(group.colour ?? DEFAULT_COLOUR);
      for (const t of group.triangles) colourOf[t] = colour;
    }
    props.push(...withInterpolation(`color3f[] primvars:displayColor = [${colourOf.join(", ")}]`, "uniform"));
  }
  props.push('uniform token subdivisionScheme = "none"');
  if (!single) props.push('uniform token subsetFamily:materialBind:familyType = "partition"');
  const subsets: Prim[] = single
    ? []
    : groups.map(({ group, material }) => ({
        type: "GeomSubset",
        name: material,
        meta: [API_SCHEMAS],
        props: [
          'uniform token elementType = "face"',
          'uniform token familyName = "materialBind"',
          `int[] indices = [${group.triangles.join(", ")}]`,
          `rel material:binding = </${ROOT}/${LOOKS}/${material}>`,
        ],
        children: [],
      }));
  return {
    type: "Xform",
    name: identifier,
    meta: [`displayName = "${escapeUsdString(mesh.name)}"`],
    props: [],
    children: [{ type: "Mesh", name: "mesh", meta: single ? [API_SCHEMAS] : [], props, children: subsets }],
  };
}

/** The text of the usda output of the meshes. */
function usdaText(meshes: CadMesh[], options: UsdOptions): string {
  const format = options.format ?? "usda";
  const metersPerUnit = options.metersPerUnit ?? USD_METERS_PER_UNIT.millimeter;
  if (!(metersPerUnit > 0 && metersPerUnit < Infinity)) {
    throw new RenderError("E_INPUT", `the ${format} output cannot hold metersPerUnit = ${metersPerUnit}: the value must be a finite number larger than 0`);
  }
  const materials: Materials = { identifierOf: new Map(), used: new Set(), suffixes: new Map(), prims: [] };
  const usedSolids = new Set<string>([LOOKS]);
  const solidSuffixes = new Map<string, number>();
  const solids: Prim[] = [];
  const floatCache = new Map<number, string>();
  for (const mesh of meshes) {
    if (mesh.indices.length < 3) continue;
    solids.push(solidPrim(mesh, uniqueIdentifier(mesh.name, usedSolids, solidSuffixes), materials, format, floatCache));
  }
  if (solids.length === 0) throw new RenderError("E_INPUT", "the meshes hold no triangles");
  const yUp = usdUpAxis(options.upAxis, format) === "Y";
  const props = yUp ? ['float xformOp:rotateX = -90', 'uniform token[] xformOpOrder = ["xformOp:rotateX"]'] : [];
  const out = ["#usda 1.0", "(", `    defaultPrim = "${ROOT}"`, `    metersPerUnit = ${metersPerUnit}`, yUp ? '    upAxis = "Y"' : '    upAxis = "Z"', ")", ""];
  const looks: Prim = { type: "Scope", name: LOOKS, meta: [], props: [], children: materials.prims };
  pushPrim(out, { type: "Xform", name: ROOT, meta: [], props, children: [...solids, looks] }, "");
  out.push("");
  return out.join("\n");
}

/**
 * An upper bound of the size of the usda output of the meshes, in bytes, from the counts and the name lengths only.
 * The backend compares the bound with maxMemoryMb before the writer builds any text.
 */
export function usdaByteLength(meshes: CadMesh[]): number {
  let total = BOUND.fixed;
  for (const mesh of meshes) {
    total += BOUND.mesh + BOUND.nameUnit * mesh.name.length + BOUND.vertex * (mesh.positions.length / 3) + BOUND.triangle * (mesh.indices.length / 3);
    // Each distinct group of a colour and a name is one subset and one material. The group with no face is one more.
    const groups = new Set<string>();
    for (const face of mesh.faces) {
      const key = JSON.stringify([face.color, face.name]);
      if (groups.has(key)) continue;
      groups.add(key);
      total += BOUND.group + BOUND.nameUnit * (face.name?.length ?? 0);
    }
    total += BOUND.group;
  }
  return total;
}

/** An upper bound of the size of the usdz output of the meshes, in bytes. */
export function usdzByteLength(meshes: CadMesh[]): number {
  return usdaByteLength(meshes) + USDZ_OVERHEAD;
}

/**
 * Writes the meshes as one usda file, as UTF-8 bytes. Each mesh with a triangle is one `Xform` with one `Mesh`. The
 * writer skips a mesh with no triangle. If all meshes have no triangle, the function rejects with E_INPUT. A value
 * that is not a finite single-precision number, or a vertex index outside the mesh, also rejects with E_INPUT. So does
 * a metersPerUnit that is not a finite number larger than 0.
 */
export function writeUsda(meshes: CadMesh[], options: UsdOptions = {}): Uint8Array {
  return TEXT_ENCODER.encode(usdaText(meshes, options));
}

/**
 * Writes the meshes as one usdz package: a ZIP archive with the usda file as its one entry. The entry is stored, and
 * its data starts at byte 64. The function rejects as `writeUsda` does, and its messages name the usdz output.
 */
export function writeUsdz(meshes: CadMesh[], options: UsdOptions = {}): Uint8Array {
  return writeStoredZip([{ name: USDZ_ENTRY, data: writeUsda(meshes, { ...options, format: "usdz" }) }], USDZ_ALIGN);
}

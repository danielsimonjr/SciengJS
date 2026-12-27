/**
 * The USD text reader of the mesh stage (design section "USD input"). It gives the meshes of one `usda` text in the
 * mesh form of the STEP reader: millimetres with the Z axis up. The reader applies the transform ops, makes a fan of
 * triangles from each face, and reads the display colour. It opens no file and makes no network request.
 */
import { RenderError, inputError, stageError, type ErrorLimit } from "../errors.ts";
import { MESH_NAME_MAX, type CadFace, type CadMesh } from "./read.ts";
import { parseUsda, type UsdaLayer, type UsdaMesh, type UsdaPosition, type UsdaPrim } from "./usda-parse.ts";

/** The meshes of one USD text and the warnings of the reader. */
export interface UsdaResult {
  meshes: CadMesh[];
  warnings: string[];
}

/**
 * A transform as 16 numbers in rows, as USD writes a matrix: a point is a row, and the translation is the last row.
 * The product `a` times `b` applies `a` first.
 */
type Matrix = readonly number[];

const IDENTITY: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** The turn from the Y axis up to the Z axis up: a point (x, y, z) becomes (x, -z, y). */
const Y_UP_TO_Z_UP: Matrix = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];
/** The millimetres of one metre. The mesh stage works in millimetres. */
const MM_PER_METER = 1000;
/** The relative tolerance of the test of a face that is not convex. */
const CONVEX_TOLERANCE = 1e-9;
/** The name of a mesh whose prims give an empty name. */
const DEFAULT_NAME = "model";
/** The sine and the cosine of each multiple of 90 degrees, by the number of quarter turns. */
const QUARTER_SIN = [0, 1, 0, -1];
const QUARTER_COS = [1, 0, -1, 0];
const INVERT = "!invert!";
const RESET = "!resetXformStack!";

/** The product of two transforms: `a` applies first. */
function multiply(a: Matrix, b: Matrix): Matrix {
  const out = new Array<number>(16);
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[row * 4 + k]! * b[k * 4 + column]!;
      out[row * 4 + column] = sum;
    }
  }
  return out;
}

/** The turn about one axis (0 for X, 1 for Y, 2 for Z) by an angle in degrees. A multiple of 90 degrees gives exact values. */
function rotation(axis: number, degrees: number): Matrix {
  const quarters = degrees / 90;
  const exact = Number.isInteger(quarters);
  const quarter = ((quarters % 4) + 4) % 4;
  const sin = exact ? QUARTER_SIN[quarter]! : Math.sin((degrees * Math.PI) / 180);
  const cos = exact ? QUARTER_COS[quarter]! : Math.cos((degrees * Math.PI) / 180);
  const out = IDENTITY.slice();
  const a = (axis + 1) % 3;
  const b = (axis + 2) % 3;
  out[a * 4 + a] = cos;
  out[a * 4 + b] = sin;
  out[b * 4 + a] = -sin;
  out[b * 4 + b] = cos;
  return out;
}

/** The transform of one op, from its type and its values. */
function opMatrix(type: string, values: readonly number[]): Matrix {
  if (type === "transform") return values;
  const out = IDENTITY.slice();
  if (type === "translate") {
    out[12] = values[0]!;
    out[13] = values[1]!;
    out[14] = values[2]!;
    return out;
  }
  if (type === "scale") {
    out[0] = values[0]!;
    out[5] = values[1]!;
    out[10] = values[2]!;
    return out;
  }
  // A rotation: the letters after "rotate" give the sequence of the axes. The values are the angles for X, Y and Z.
  const letters = type.slice("rotate".length);
  let turn: Matrix = IDENTITY;
  for (const letter of letters) {
    const axis = "XYZ".indexOf(letter);
    turn = multiply(turn, rotation(axis, letters.length === 1 ? values[0]! : values[axis]!));
  }
  return turn;
}

/** An error with the line and the column of a position. */
function fault(code: "E_INPUT" | "E_UNSUPPORTED" | ErrorLimit, at: UsdaPosition, message: string): RenderError {
  return code === "E_INPUT" ? inputError(at.line, message, at.column) : stageError(code, `line ${at.line}: ${message}`, { line: at.line, column: at.column });
}

/**
 * The transform of the ops of one prim, or undefined when the prim has no `xformOpOrder`. The last op of the order
 * applies to a point first. A name of the order that the reader cannot apply rejects.
 */
function localMatrix(prim: UsdaPrim): Matrix | undefined {
  const order = prim.opOrder;
  if (order === undefined) return undefined;
  let local: Matrix = IDENTITY;
  for (let i = order.names.length - 1; i >= 0; i--) {
    const name = order.names[i]!;
    if (name === RESET) throw fault("E_UNSUPPORTED", order, `xformOpOrder names ${RESET}; the reader does not reset the transform of the parents`);
    if (name.startsWith(INVERT)) throw fault("E_UNSUPPORTED", order, `xformOpOrder names ${name}; the reader does not invert an op`);
    const op = prim.ops.get(name);
    if (op === undefined) throw fault("E_INPUT", order, `xformOpOrder names ${name}, and the prim has no value for that attribute`);
    if (op.values === undefined) throw fault("E_UNSUPPORTED", op, `the reader does not read the transform op ${name}`);
    local = multiply(local, opMatrix(name.split(":")[1]!, op.values));
  }
  return local;
}

/** The determinant of the three rows of a transform without the translation. A negative value is a mirror. */
function determinant(m: Matrix): number {
  return m[0]! * (m[5]! * m[10]! - m[6]! * m[9]!) - m[1]! * (m[4]! * m[10]! - m[6]! * m[8]!) + m[2]! * (m[4]! * m[9]! - m[5]! * m[8]!);
}

/**
 * Whether the face is not convex. The points are those of the file, before the transform. The normal of the face
 * comes from the method of Newell. A corner that turns against the normal, by more than the tolerance, makes the face
 * not convex. A face with no area is convex.
 */
function notConvex(points: readonly number[], indices: readonly number[], first: number, count: number): boolean {
  const at = (k: number, axis: number): number => points[indices[first + (k % count)]! * 3 + axis]!;
  const normal = [0, 0, 0];
  for (let k = 0; k < count; k++) {
    for (let axis = 0; axis < 3; axis++) {
      const b = (axis + 1) % 3;
      const c = (axis + 2) % 3;
      normal[axis]! += (at(k, b) - at(k + 1, b)) * (at(k, c) + at(k + 1, c));
    }
  }
  const limit = -CONVEX_TOLERANCE * (normal[0]! * normal[0]! + normal[1]! * normal[1]! + normal[2]! * normal[2]!);
  for (let k = 0; k < count; k++) {
    let turn = 0;
    for (let axis = 0; axis < 3; axis++) {
      const b = (axis + 1) % 3;
      const c = (axis + 2) % 3;
      const cross = (at(k + 1, b) - at(k, b)) * (at(k + 2, c) - at(k + 1, c)) - (at(k + 1, c) - at(k, c)) * (at(k + 2, b) - at(k + 1, b));
      turn += cross * normal[axis]!;
    }
    if (turn < limit) return true;
  }
  return false;
}

/** The counts of the reader over all meshes of one file. */
interface Totals {
  maxFacets: number;
  triangles: number;
  notConvex: number;
  subdivided: number;
  colourIndexed: number;
  colourOther: number;
}

/** One colour channel in the range 0 to 1. */
function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * The face groups of a mesh from its display colour. A constant colour is one group. A uniform colour gives one group
 * for each run of faces with the same colour. A colour that the mesh form cannot hold gives no colour and a count.
 */
function faceGroups(mesh: UsdaMesh, faceCounts: readonly number[], triangles: number, totals: Totals): CadFace[] {
  const none: CadFace[] = [{ first: 0, last: triangles - 1, color: null }];
  const colours = mesh.colours;
  if (colours === undefined) return none;
  if (mesh.colourIndexed) {
    totals.colourIndexed++;
    return none;
  }
  const uniform = mesh.interpolation === "uniform";
  if (!uniform && mesh.interpolation !== "constant") {
    totals.colourOther++;
    return none;
  }
  const given = colours.values.length / 3;
  const colourOf = (n: number): [number, number, number] => [clamp(colours.values[n * 3]!), clamp(colours.values[n * 3 + 1]!), clamp(colours.values[n * 3 + 2]!)];
  if (!uniform) {
    if (given !== 1) throw fault("E_INPUT", colours, `primvars:displayColor has ${given} values; a constant colour has 1 value`);
    return [{ first: 0, last: triangles - 1, color: colourOf(0) }];
  }
  if (given !== faceCounts.length) {
    throw fault("E_INPUT", colours, `primvars:displayColor has ${given} values; a uniform colour has one value for each of the ${faceCounts.length} faces`);
  }
  const groups: CadFace[] = [];
  let triangle = 0;
  for (const [n, count] of faceCounts.entries()) {
    const color = colourOf(n);
    const last = groups[groups.length - 1];
    const lastColor = last?.color;
    triangle += count - 2;
    if (last !== undefined && lastColor != null && lastColor[0] === color[0] && lastColor[1] === color[1] && lastColor[2] === color[2]) last.last = triangle - 1;
    else groups.push({ first: triangle - (count - 2), last: triangle - 1, color });
  }
  return groups;
}

/**
 * The mesh of one `Mesh` prim, or undefined for a prim with no face. The function makes each check of the mesh before
 * it allocates the typed arrays.
 */
function buildMesh(prim: UsdaPrim, mesh: UsdaMesh, world: Matrix, parentName: string | undefined, totals: Totals): CadMesh | undefined {
  const counts = mesh.counts;
  if (counts === undefined || counts.values.length === 0) return undefined;
  if (mesh.points === undefined) throw fault("E_INPUT", prim, `the mesh "${prim.name}" has faces and no points`);
  if (mesh.indices === undefined) throw fault("E_INPUT", prim, `the mesh "${prim.name}" has faces and no faceVertexIndices`);
  const points = mesh.points.values;
  const indices = mesh.indices.values;
  let sum = 0;
  for (const count of counts.values) sum += count;
  if (indices.length !== sum) {
    throw fault("E_INPUT", mesh.indices, `faceVertexIndices has ${indices.length} indexes, and the sum of faceVertexCounts is ${sum}`);
  }
  const pointCount = points.length / 3;
  for (let i = 0; i < indices.length; i++) {
    if (indices[i]! >= pointCount) throw fault("E_INPUT", mesh.indices, `faceVertexIndices[${i}] is ${indices[i]}; the mesh has ${pointCount} points`);
  }
  const triangles = sum - 2 * counts.values.length;
  totals.triangles += triangles;
  if (totals.triangles > totals.maxFacets) throw fault("maxCadFacets", counts, `the usda file has more than ${totals.maxFacets} triangles`);
  const faces = faceGroups(mesh, counts.values, triangles, totals);

  const positions = new Float32Array(points.length);
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i]!;
    const y = points[i + 1]!;
    const z = points[i + 2]!;
    for (let axis = 0; axis < 3; axis++) {
      const value = Math.fround(x * world[axis]! + y * world[4 + axis]! + z * world[8 + axis]! + world[12 + axis]!);
      if (!Number.isFinite(value)) {
        throw fault("E_INPUT", mesh.points, `point ${i / 3} of the mesh "${prim.name}" is not a finite single-precision number after the transform`);
      }
      positions[i + axis] = value;
    }
  }
  // A mirror turns each triangle, and so does a left-handed mesh. The two together keep the order of the file.
  const turned = determinant(world) < 0 !== mesh.leftHanded;
  const triangleIndices = new Uint32Array(triangles * 3);
  let first = 0;
  let out = 0;
  for (const count of counts.values) {
    if (count > 3 && notConvex(points, indices, first, count)) totals.notConvex++;
    for (let k = 1; k + 1 < count; k++) {
      triangleIndices[out] = indices[first]!;
      triangleIndices[out + 1] = indices[first + (turned ? k + 1 : k)]!;
      triangleIndices[out + 2] = indices[first + (turned ? k : k + 1)]!;
      out += 3;
    }
    first += count;
  }
  if (mesh.subdivided) totals.subdivided++;
  const name = (prim.displayName ?? parentName ?? prim.name).slice(0, MESH_NAME_MAX);
  return { name: name === "" ? DEFAULT_NAME : name, positions, normals: undefined, indices: triangleIndices, faces };
}

/** Adds the meshes of a prim and of its children. The parser bounds the depth of the prims, so the recursion is safe. */
function walk(prim: UsdaPrim, parent: Matrix, parentName: string | undefined, totals: Totals, out: CadMesh[]): void {
  if (prim.invisible) return;
  const local = localMatrix(prim);
  const world = local === undefined ? parent : multiply(local, parent);
  if (prim.mesh !== undefined) {
    const mesh = buildMesh(prim, prim.mesh, world, parentName, totals);
    if (mesh !== undefined) out.push(mesh);
  }
  for (const child of prim.children) walk(child, world, prim.displayName, totals, out);
}

/** The text of a count with a noun: the singular for 1, and the plural for each other count. */
function counted(count: number, singular: string, plural: string): string {
  return count === 1 ? `1 ${singular}` : `${count} ${plural}`;
}

/**
 * Reads a USD text file to meshes in millimetres with the Z axis up. A fault of the text rejects with E_INPUT, a
 * construct outside the subset rejects with E_UNSUPPORTED, and a file over a limit rejects with E_LIMIT. Each error
 * has the line and the column. A file with no mesh gives an empty list. The warnings name what the reader did not
 * read: asset paths, skipped prim types, subdivision surfaces, faces that are not convex and colours of other forms.
 */
export function readUsda(text: string, maxFacets: number, maxTokens?: number): UsdaResult {
  return buildUsdMeshes(parseUsda(text, maxFacets, maxTokens), maxFacets);
}

/** Converts the prims of either USD encoding to the mesh stage in the same frame. */
export function buildUsdMeshes(layer: UsdaLayer, maxFacets: number): UsdaResult {
  const unit = layer.metersPerUnit * MM_PER_METER;
  const scale: Matrix = [unit, 0, 0, 0, 0, unit, 0, 0, 0, 0, unit, 0, 0, 0, 0, 1];
  const stage = layer.upAxis === "Y" ? multiply(scale, Y_UP_TO_Z_UP) : scale;
  const totals: Totals = { maxFacets, triangles: 0, notConvex: 0, subdivided: 0, colourIndexed: 0, colourOther: 0 };
  const meshes: CadMesh[] = [];
  for (const prim of layer.prims) walk(prim, stage, undefined, totals, meshes);
  const warnings: string[] = [];
  if (layer.assets > 0) warnings.push(`the file names ${counted(layer.assets, "asset path", "asset paths")}; the reader opens no file`);
  for (const type of layer.skippedTypes) warnings.push(`the reader skips each prim of the type ${type}`);
  if (layer.skippedSummary !== undefined) warnings.push(layer.skippedSummary);
  if (totals.subdivided > 0) warnings.push(`${counted(totals.subdivided, "mesh is a subdivision surface", "meshes are subdivision surfaces")}; the reader draws the control mesh`);
  if (totals.notConvex > 0) {
    warnings.push(`${counted(totals.notConvex, "face is not convex", "faces are not convex")}; the fan of triangles can draw ${totals.notConvex === 1 ? "it" : "them"} wrong`);
  }
  if (totals.colourOther > 0) {
    warnings.push(`${counted(totals.colourOther, "mesh has", "meshes have")} a display colour that is not constant and not uniform; the reader gives ${totals.colourOther === 1 ? "it" : "them"} no colour`);
  }
  if (totals.colourIndexed > 0) {
    warnings.push(`${counted(totals.colourIndexed, "mesh has", "meshes have")} a display colour with indices; the reader gives ${totals.colourIndexed === 1 ? "it" : "them"} no colour`);
  }
  return { meshes, warnings };
}

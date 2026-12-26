import { isRenderError, RenderError } from "../errors.ts";
import { buildUsdMeshes, type UsdaResult } from "./usda-mesh.ts";
import type { UsdaLayer, UsdaPrim } from "./usda-parse.ts";
import { cap, CrateCursor, crateTables, invalid, unsupported, type CratePath } from "./usdc-tables.ts";

/** The flags and type number at the top of a field representation. */
function unpack(bits: bigint) {
  const type = Number(bits >> 48n & 255n);
  const value = Number(bits & 0xffffffffffffn);
  const flags = Number(bits >> 56n);
  return { type, value, array: !!(flags & 128), inline: !!(flags & 64), compressed: !!(flags & 32) };
}

/** A scalar transform, a three-vector or a matrix. Inline vectors and diagonal matrices use signed bytes. */
function transform(bits: bigint, data: Uint8Array): number[] {
  const { type, value, array, inline, compressed } = unpack(bits);
  if (array || compressed) invalid("invalid transform");
  const cursor = new CrateCursor(data.subarray(value));
  if (type === 8 || type === 9) {
    if (!inline) return [cursor.float(type === 9)];
    const bytes = new Uint8Array(4);
    new DataView(bytes.buffer).setUint32(0, value, true);
    return [new CrateCursor(bytes).float(false)];
  }
  if (![15, 23, 24].includes(type)) unsupported("transform value");
  return Array.from({ length: type === 15 ? 16 : 3 }, (_, i) => {
    if (!inline) return cursor.float(type !== 24);
    if (type === 15 && i % 5 !== 0) return 0;
    const shift = 8 * (type === 15 ? i / 5 : i);
    return ((value >>> shift) << 24) >> 24;
  });
}

/** Reads a binary USD crate to the layer model of the text reader and applies the shared mesh rules. */
export function readUsdc(bytes: Uint8Array, maxFacets: number): UsdaResult {
  const { ordered, data, integers, token, strings, charge } = crateTables(bytes);
  const layer: UsdaLayer = { prims: [], upAxis: "Y", metersPerUnit: 0.01, assets: 0, skippedTypes: [] };
  const byPath = new Map<CratePath, UsdaPrim>();
  const order = new Map<CratePath, Map<string, number>>();
  const ranks = new Map<UsdaPrim, number>();
  const spent = { points: 0, counts: 0, indices: 0, colours: 0 };
  const position = { line: 1, column: 1 };
  const text = (bits: bigint | undefined) => {
    if (bits === undefined) return undefined;
    const info = unpack(bits);
    if (!info.inline || info.array) invalid("invalid text field");
    if (info.type === 11) return token(info.value);
    if (info.type === 10) return strings[info.value] ?? invalid("invalid string index");
    return invalid("expected text");
  };
  const names = (bits: bigint, max: number) => {
    const info = unpack(bits);
    if (info.type !== 41 && !(info.type === 11 && info.array)) invalid("invalid token array");
    if (!info.value) return [];
    const source = new CrateCursor(data.subarray(info.value));
    const length = cap(source.size(), max, "names");
    charge(length * 8);
    return Array.from({ length }, () => token(source.index()));
  };
  const array = (bits: bigint, key: keyof typeof spent) => {
    const info = unpack(bits);
    const vector = key === "points" || key === "colours";
    if (!info.array || info.inline || (vector ? ![23, 24].includes(info.type) : info.type !== 3)) invalid("incorrect array type");
    if (!info.value) return { ...position, values: [] };
    const source = new CrateCursor(data.subarray(info.value));
    const n = source.size();
    cap(spent[key] += n, maxFacets * (key === "counts" ? 1 : 3), key);
    const length = n * (vector ? 3 : 1);
    charge(length * 8);
    if (info.compressed && vector) unsupported("compressed vector");
    const values = info.compressed && n >= 16 ? Array.from(integers(source, n))
      : Array.from({ length }, () => vector ? source.float(info.type === 23) : source.index() | 0);
    if (key === "counts" && values.some(n => n < 3)) invalid("face with fewer than three points");
    if (key === "indices" && values.some(n => n < 0)) invalid("negative index");
    return { ...position, values };
  };
  for (const path of ordered) {
    const { name, fields, parent } = path;
    for (const arc of ["references", "payload", "subLayers", "inheritPaths", "specializes", "variantSetNames", "timeSamples"]) {
      if (fields.has(arc)) unsupported(arc);
    }
    const children = fields.get("primChildren");
    if (children !== undefined) {
      const list = names(children, 262144);
      order.set(path, new Map(list.map((name, i) => [name, i])));
    }
    if (!parent) {
      if (path !== ordered[0]) invalid("multiple roots");
      const unit = fields.get("metersPerUnit");
      if (unit !== undefined) {
        const scale = transform(unit, data);
        if (scale.length !== 1 || scale[0] <= 0) invalid("invalid stage scale");
        layer.metersPerUnit = scale[0];
      }
      const axis = text(fields.get("upAxis")) ?? "Y";
      if (axis !== "Y" && axis !== "Z") invalid("invalid up axis");
      layer.upAxis = axis;
      continue;
    }
    const owner = byPath.get(parent);
    if (!owner && parent !== ordered[0]) continue;
    if (!path.attribute) {
      if (path.kind !== 6) unsupported("non-prim path");
      const type = text(fields.get("typeName")) ?? "";
      if (type !== "Xform" && type !== "Mesh" && type !== "Scope" && type !== "") {
        if (!["Material", "Shader", "NodeGraph", "GeomSubset"].includes(type) && layer.skippedTypes.length < 64 && !layer.skippedTypes.includes(type)) layer.skippedTypes.push(type);
        continue;
      }
      const prim: UsdaPrim = {
        ...position, type, name, displayName: text(fields.get("displayName")), invisible: false,
        opOrder: undefined, ops: new Map(), children: [],
        mesh: type !== "Mesh" ? undefined : {
          points: undefined, counts: undefined, indices: undefined, colours: undefined,
          leftHanded: false, subdivided: true, interpolation: "constant", colourIndexed: false,
        },
      };
      ranks.set(prim, order.get(parent)?.get(name) ?? 0);
      byPath.set(path, prim);
      (owner?.children ?? layer.prims).push(prim);
      continue;
    }
    const bits = fields.get("default");
    if (bits === undefined || !owner) continue;
    const mesh = owner.mesh;
    if (unpack(bits).type === 12) layer.assets++;
    if (name === "visibility") owner.invisible = text(bits) === "invisible";
    else if (name === "xformOpOrder") owner.opOrder = { ...position, names: names(bits, 64) };
    else if (name.startsWith("xformOp:")) {
      const kind = name.split(":")[1];
      const size = kind === "transform" ? 16 : /^rotate[XYZ]$/.test(kind) ? 1
        : /^(translate|scale|rotate(?:XYZ|XZY|YXZ|YZX|ZXY|ZYX))$/.test(kind) ? 3 : 0;
      const values = size ? transform(bits, data) : undefined;
      if (values && values.length !== size) invalid("invalid transform size");
      if (values && size === 16 && (values[3] || values[7] || values[11] || values[15] !== 1)) invalid("invalid matrix");
      owner.ops.set(name, { ...position, values });
    } else if (mesh) {
      if (name === "points") mesh.points = array(bits, "points");
      if (name === "faceVertexCounts") mesh.counts = array(bits, "counts");
      if (name === "faceVertexIndices") mesh.indices = array(bits, "indices");
      if (name === "subdivisionScheme") mesh.subdivided = text(bits) !== "none";
      if (name === "orientation") mesh.leftHanded = text(bits) === "leftHanded";
      if (name === "holeIndices" && unpack(bits).value) unsupported("holeIndices");
      if (name === "primvars:displayColor:indices") mesh.colourIndexed = true;
      if (name === "primvars:displayColor") {
        mesh.colours = array(bits, "colours");
        mesh.interpolation = text(fields.get("interpolation")) ?? "constant";
      }
    }
  }
  const compare = (a: UsdaPrim, b: UsdaPrim) => ranks.get(a)! - ranks.get(b)!;
  layer.prims.sort(compare);
  for (const prim of byPath.values()) prim.children.sort(compare);
  try {
    return buildUsdMeshes(layer, maxFacets);
  } catch (error) {
    if (!isRenderError(error)) throw error;
    throw new RenderError(error.code, "usdc: " + error.message.replace(/^line 1: /, ""));
  }
}

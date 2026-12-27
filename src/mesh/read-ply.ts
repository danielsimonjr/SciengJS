import { RenderError } from "../errors.ts";
import type { CadMesh } from "./read.ts";

/** The sizes of the scalar types in a binary PLY file. */
const TYPES = { char: 1, uchar: 1, short: 2, ushort: 2, int: 4, uint: 4, float: 4, double: 8 };
type Scalar = keyof typeof TYPES;
const ALIASES = new Map<string, Scalar>([
  ["int8", "char"], ["uint8", "uchar"], ["int16", "short"], ["uint16", "ushort"],
  ["int32", "int"], ["uint32", "uint"], ["float32", "float"], ["float64", "double"],
]);

/** The count type is present only for a list. */
interface Property {
  name: string;
  type: Scalar;
  count?: Scalar;
}

/** One table of records. The property order is the order in the file. */
interface Element {
  name: string;
  rows: number;
  properties: Property[];
}

/** The geometry, the counts of all elements and the warnings of a PLY file. */
export interface PlyFile {
  mesh: CadMesh;
  elements: Record<string, number>;
  warnings: string[];
}

/** Reports a source fault. */
function bad(reason: string): never {
  throw new RenderError("E_INPUT", "PLY: " + reason);
}

/** Applies a limit before a loop or an allocation. */
function limit(value: number, maximum: number, name: string): void {
  if (value > maximum) throw new RenderError("E_LIMIT", `PLY: ${name} exceeds the limit of ${maximum}`, { limit: "unregistered" });
}

/** Resolves both sets of PLY names. A list length and an index must have an integer type. */
function scalar(name: string, integer = false): Scalar {
  const type = ALIASES.get(name) ?? name as Scalar;
  if (!Object.hasOwn(TYPES, type) || (integer && (type === "float" || type === "double"))) bad("invalid scalar type");
  return type;
}

/** Reads only the header bytes. A binary value can start immediately after the last newline. */
function header(bytes: Uint8Array) {
  const decoder = new TextDecoder();
  let offset = 0;
  const line = () => {
    const start = offset;
    while (offset < bytes.length && bytes[offset] !== 10 && bytes[offset] !== 13) {
      limit(++offset, 65536, "header length");
    }
    if (offset === bytes.length) bad("missing end_header");
    const text = decoder.decode(bytes.subarray(start, offset));
    if (bytes[offset++] === 13 && bytes[offset] === 10) offset++;
    limit(offset, 65536, "header length");
    return text.trim();
  };
  if (line() !== "ply") bad("missing signature");
  const format = /^format\s+(ascii|binary_little_endian|binary_big_endian)\s+1\.0$/.exec(line());
  if (!format) bad("unknown format or version");
  const elements: Element[] = [];
  for (;;) {
    const text = line();
    if (text === "end_header") break;
    const fields = text.split(/\s+/);
    const [key, name, count] = fields;
    if (key === "comment" || key === "obj_info") continue;
    if (key === "element" && fields.length === 3 && /^\d+$/.test(count)) {
      limit(elements.length + 1, 64, "elements");
      if (elements.some(e => e.name === name) || !Number.isSafeInteger(Number(count))) bad("invalid element");
      elements.push({ name, rows: Number(count), properties: [] });
      continue;
    }
    const current = elements.at(-1);
    if (key !== "property" || !current) bad("invalid header line");
    const properties = current.properties;
    limit(properties.length + 1, 256, "properties");
    const property = fields.at(-1)!;
    if (properties.some(p => p.name === property)) bad("duplicate property");
    if (name === "list" && fields.length === 5) {
      properties.push({ name: property, count: scalar(count, true), type: scalar(fields[3]) });
    } else if (fields.length === 3) {
      properties.push({ name: property, type: scalar(name) });
    } else bad("invalid property");
  }
  return { elements, offset, encoding: format[1] };
}

/**
 * Select the point viewer for model files with no face records. The chosen backend still validates every record
 * with readPly. Each valid face contributes at least one triangle.
 */
export function isPlyPointCloud(bytes: Uint8Array): boolean {
  return !header(bytes).elements.some(element => element.name === "face" && element.rows > 0);
}

/** Reads a scalar of the declared type and checks that the cursor stays in the body. */
function cursor(bytes: Uint8Array, offset: number, encoding: string) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const little = encoding === "binary_little_endian";
  const ascii = encoding === "ascii";
  const space = (b: number) => b === 32 || b === 9 || b === 10 || b === 13;
  const skip = () => { while (space(bytes[offset])) offset++; };
  const decoder = new TextDecoder();
  const read = (type: Scalar): number => {
    const width = TYPES[type];
    if (ascii) {
      skip();
      const start = offset;
      while (offset < bytes.length && !space(bytes[offset])) limit(++offset - start, 128, "number length");
      const token = decoder.decode(bytes.subarray(start, offset));
      if (type === "float" || type === "double") {
        if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(token)) bad("invalid number");
        return Number(token);
      }
      if (!/^[+-]?\d+$/.test(token)) bad("invalid integer");
      const range = 2 ** (width * 8);
      const min = type.startsWith("u") ? 0 : -range / 2;
      const value = Number(token);
      if (value < min || value >= min + range) bad("integer out of range");
      return value;
    }
    const p = offset;
    offset += width;
    if (offset > bytes.length) bad("short binary body");
    switch (type) {
      case "char": return view.getInt8(p);
      case "uchar": return view.getUint8(p);
      case "short": return view.getInt16(p, little);
      case "ushort": return view.getUint16(p, little);
      case "int": return view.getInt32(p, little);
      case "uint": return view.getUint32(p, little);
      case "float": return view.getFloat32(p, little);
      case "double": return view.getFloat64(p, little);
    }
  };
  return {
    next(type: Scalar) {
      const value = read(type);
      if (!Number.isFinite(type === "float" ? Math.fround(value) : value)) bad("non-finite number");
      return value;
    },
    finish() {
      if (ascii) skip();
      if (offset !== bytes.length) bad("extra data");
    },
  };
}

/** Converts an sRGB byte to a linear glTF colour component. */
function linear(byte: number): number {
  const x = byte / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}

/** Reads a PLY 1.0 mesh or point cloud. The first pass checks all values and counts before allocation. */
export function readPly(bytes: Uint8Array, maxFacets: number, maxMemoryMb = 512): PlyFile {
  const { elements, offset, encoding } = header(bytes);
  const counts = Object.fromEntries(elements.map(e => [e.name, e.rows]));
  const vertex = elements.find(e => e.name === "vertex");
  if (!vertex?.rows) bad("no vertices");
  limit(vertex.rows, maxFacets, "vertices");
  const xyz = ["x", "y", "z"];
  const rgb = ["red", "green", "blue"];
  const normal = ["nx", "ny", "nz"];
  const has = (names: string[]) => {
    const found = vertex.properties.filter(p => names.includes(p.name));
    if (found.length === 0) return false;
    if (found.length !== 3 || found.some(p => p.count || (names === rgb && p.type !== "uchar"))) bad("invalid vertex properties");
    return true;
  };
  if (!has(xyz)) bad("missing position");
  const colors = has(rgb);
  const normals = has(normal);
  const face = elements.find(e => e.name === "face");
  const lists = face?.properties.filter(p => p.name === "vertex_indices" || p.name === "vertex_index") ?? [];
  const indices = lists[0];
  if (face?.rows) {
    limit(face.rows, maxFacets, "faces");
    if (lists.length !== 1 || !indices.count) bad("missing face index list");
    scalar(indices.type, true);
  }
  const known = new Set([...xyz, ...rgb, ...normal]);
  let ignored = false;
  let minimum = 0;
  for (const e of elements) {
    if (e.rows && !e.properties.length) bad("empty record");
    for (const p of e.properties) {
      minimum += e.rows * (encoding === "ascii" ? 1 : TYPES[p.count ?? p.type]);
      if (e === vertex ? !known.has(p.name) : e !== face || p !== indices) ignored = true;
    }
  }
  if (minimum > bytes.length - offset) bad("short body");
  const pass = (mesh?: CadMesh) => {
    const input = cursor(bytes, offset, encoding);
    let triangles = 0;
    for (const e of elements) {
      for (let row = 0; row < e.rows; row++) {
        for (const p of e.properties) {
          if (p.count) {
            const n = input.next(p.count);
            if (n < 0 || (p === indices && n < 3)) bad("invalid list length");
            limit(n, 65536, "list length");
            if (p === indices) limit(triangles + n - 2, maxFacets, "triangles");
            let first = 0;
            let previous = 0;
            for (let i = 0; i < n; i++) {
              const index = input.next(p.type);
              if (p !== indices) continue;
              if (index < 0 || index >= vertex.rows) bad("face index out of range");
              if (!i) first = index;
              if (i >= 2) {
                mesh?.indices.set([first, previous, index], triangles * 3);
                triangles++;
              }
              previous = index;
            }
          } else {
            const value = input.next(p.type);
            if (e !== vertex || !known.has(p.name)) continue;
            if (!Number.isFinite(Math.fround(value))) bad("vertex value out of range");
            if (mesh) {
              if (rgb.includes(p.name)) mesh.colors![3 * row + rgb.indexOf(p.name)] = linear(value);
              else if (normal.includes(p.name)) mesh.normals![3 * row + normal.indexOf(p.name)] = value;
              else mesh.positions[3 * row + xyz.indexOf(p.name)] = value;
            }
          }
        }
      }
    }
    input.finish();
    return triangles;
  };
  const triangles = pass();
  const size = vertex.rows * 3;
  limit(4 * (size * (1 + Number(colors) + Number(normals)) + 3 * triangles), maxMemoryMb * 1048576, "geometry bytes");
  const mesh: CadMesh = {
    name: "PLY", positions: new Float32Array(size), indices: new Uint32Array(3 * triangles),
    normals: normals ? new Float32Array(size) : undefined, colors: colors ? new Float32Array(size) : undefined,
    faces: [], points: triangles === 0,
  };
  pass(mesh);
  return { mesh, elements: counts, warnings: ignored ? ["PLY: extra elements or properties were ignored"] : [] };
}

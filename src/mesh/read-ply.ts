import { RenderError } from "../errors.ts";
import { parseAsciiFloat } from "./ascii-number.ts";
import { withRoom } from "./grow.ts";
import type { CadMesh } from "./read.ts";

/** The sizes of the scalar types in a binary PLY file. */
const TYPES = { char: 1, uchar: 1, short: 2, ushort: 2, int: 4, uint: 4, float: 4, double: 8 };
type Scalar = keyof typeof TYPES;
const ALIASES = new Map<string, Scalar>([
  ["int8", "char"], ["uint8", "uchar"], ["int16", "short"], ["uint16", "ushort"],
  ["int32", "int"], ["uint32", "uint"], ["float32", "float"], ["float64", "double"],
]);

/** Compact numeric scalar type codes for tight inner loops. */
const SCALAR_CODE: Record<Scalar, number> = {
  char: 0,
  uchar: 1,
  short: 2,
  ushort: 3,
  int: 4,
  uint: 5,
  float: 6,
  double: 7,
};
const SCALAR_WIDTH = [1, 1, 2, 2, 4, 4, 4, 8];
const INT_MIN = [-128, 0, -32768, 0, -2147483648, 0];
const INT_MAX = [127, 255, 32767, 65535, 2147483647, 4294967295];

const TEXT_DECODER = new TextDecoder();

/** Precomputed sRGB byte (0..255) to linear float32 lookup table. */
const SRGB_TO_LINEAR = (() => {
  const table = new Float32Array(256);
  for (let byte = 0; byte < 256; byte++) {
    const x = byte / 255;
    table[byte] = x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  }
  return table;
})();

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

/** Compiled property descriptor for fast record decoding without string lookups. */
interface CompiledProperty {
  typeCode: number;
  countCode: number;
  /** 0 = ignore, 1..3 = pos x/y/z, 4..6 = norm x/y/z, 7..9 = color r/g/b. */
  target: number;
  isFaceIndex: boolean;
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
  let offset = 0;
  const line = () => {
    const start = offset;
    while (offset < bytes.length && bytes[offset] !== 10 && bytes[offset] !== 13) {
      limit(++offset, 65536, "header length");
    }
    if (offset === bytes.length) bad("missing end_header");
    const text = TEXT_DECODER.decode(bytes.subarray(start, offset));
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
    if (key === "element" && fields.length === 3 && /^\d+$/.test(count!)) {
      limit(elements.length + 1, 64, "elements");
      if (elements.some(e => e.name === name) || !Number.isSafeInteger(Number(count))) bad("invalid element");
      elements.push({ name: name!, rows: Number(count), properties: [] });
      continue;
    }
    const current = elements.at(-1);
    if (key !== "property" || !current) bad("invalid header line");
    const properties = current.properties;
    limit(properties.length + 1, 256, "properties");
    const property = fields.at(-1)!;
    if (properties.some(p => p.name === property)) bad("duplicate property");
    if (name === "list" && fields.length === 5) {
      properties.push({ name: property, count: scalar(count!, true), type: scalar(fields[3]!) });
    } else if (fields.length === 3) {
      properties.push({ name: property, type: scalar(name!) });
    } else bad("invalid property");
  }
  return { elements, offset, encoding: format[1]! };
}

/**
 * Select the point viewer for model files with no face records. The chosen backend still validates every record
 * with readPly. Each valid face contributes at least one triangle.
 */
export function isPlyPointCloud(bytes: Uint8Array): boolean {
  return !header(bytes).elements.some(element => element.name === "face" && element.rows > 0);
}

/** Parses a strict ASCII integer `[+-]?\d+` from `bytes[start..end)` and checks range `[min, max]`. */
function parseAsciiInt(bytes: Uint8Array, start: number, end: number, typeCode: number): number {
  if (start >= end) bad("invalid integer");
  let i = start;
  let neg = false;
  const b0 = bytes[i]!;
  if (b0 === 0x2d) {
    neg = true;
    i++;
  } else if (b0 === 0x2b) {
    i++;
  }
  if (i >= end) bad("invalid integer");
  let value = 0;
  for (; i < end; i++) {
    const d = bytes[i]! - 0x30;
    if (d < 0 || d > 9) bad("invalid integer");
    value = value * 10 + d;
  }
  if (neg) value = -value;
  if (value < INT_MIN[typeCode]! || value > INT_MAX[typeCode]!) bad("integer out of range");
  return value;
}

const TARGET_MAP: Readonly<Record<string, number>> = {
  x: 1, y: 2, z: 3,
  nx: 4, ny: 5, nz: 6,
  red: 7, green: 8, blue: 9,
};

/** Reads one binary scalar at byte offset `p` without bounds check (caller checks). */
function readBinScalar(view: DataView, p: number, typeCode: number, little: boolean): number {
  switch (typeCode) {
    case 0: return view.getInt8(p);
    case 1: return view.getUint8(p);
    case 2: return view.getInt16(p, little);
    case 3: return view.getUint16(p, little);
    case 4: return view.getInt32(p, little);
    case 5: return view.getUint32(p, little);
    case 6: {
      const value = view.getFloat32(p, little);
      if (!Number.isFinite(value)) bad("non-finite number");
      return value;
    }
    default: {
      const value = view.getFloat64(p, little);
      if (!Number.isFinite(value)) bad("non-finite number");
      return value;
    }
  }
}

/** Compiled element descriptor for body decoding. */
interface CompiledElement {
  rows: number;
  properties: CompiledProperty[];
  fixedWidth: number;
  isVertex: boolean;
}

/** Output buffers populated by the binary or ASCII body reader. */
interface PlyBuffers {
  outPositions: Float32Array;
  outNormals: Float32Array | undefined;
  outColors: Float32Array | undefined;
  outIndices: Uint32Array;
  triangles: number;
}

/** Decodes a binary PLY body into `buf`, checking every scalar and limit in one pass. */
function readPlyBinary(
  bytes: Uint8Array,
  bodyStart: number,
  little: boolean,
  compiled: CompiledElement[],
  vertexRows: number,
  maxFacets: number,
  vertexBytes: number,
  maxMemBytes: number,
  buf: PlyBuffers,
): void {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const byteLen = bytes.length;
  const { outPositions, outNormals, outColors } = buf;
  let outIndices = buf.outIndices;
  let offset = bodyStart;
  let triangles = 0;

  for (let ei = 0; ei < compiled.length; ei++) {
    const elem = compiled[ei]!;
    const rows = elem.rows;
    const props = elem.properties;
    const propCount = props.length;
    if (elem.fixedWidth >= 0) {
      const rowWidth = elem.fixedWidth;
      if (offset + rows * rowWidth > byteLen) bad("short binary body");
      if (elem.isVertex) {
        let px = -1, py = -1, pz = -1, tx = 0, ty = 0, tz = 0;
        let pnx = -1, pny = -1, pnz = -1, tnx = 0, tny = 0, tnz = 0;
        let pr = -1, pg = -1, pb = -1;
        let hasOtherFloat = false;
        let rel = 0;
        for (let pi = 0; pi < propCount; pi++) {
          const prop = props[pi]!;
          const t = prop.target;
          if (t === 1) { px = rel; tx = prop.typeCode; }
          else if (t === 2) { py = rel; ty = prop.typeCode; }
          else if (t === 3) { pz = rel; tz = prop.typeCode; }
          else if (t === 4) { pnx = rel; tnx = prop.typeCode; }
          else if (t === 5) { pny = rel; tny = prop.typeCode; }
          else if (t === 6) { pnz = rel; tnz = prop.typeCode; }
          else if (t === 7) { pr = rel; }
          else if (t === 8) { pg = rel; }
          else if (t === 9) { pb = rel; }
          else if (prop.typeCode >= 6) { hasOtherFloat = true; }
          rel += SCALAR_WIDTH[prop.typeCode]!;
        }
        if (!hasOtherFloat && tx === 6 && ty === 6 && tz === 6 && (outNormals === undefined || (tnx === 6 && tny === 6 && tnz === 6))) {
          for (let row = 0; row < rows; row++) {
            const row3 = row * 3;
            const x = view.getFloat32(offset + px, little);
            const y = view.getFloat32(offset + py, little);
            const z = view.getFloat32(offset + pz, little);
            if (!Number.isFinite(x + y + z)) bad("non-finite number");
            outPositions[row3] = x;
            outPositions[row3 + 1] = y;
            outPositions[row3 + 2] = z;
            if (outNormals !== undefined) {
              const nx = view.getFloat32(offset + pnx, little);
              const ny = view.getFloat32(offset + pny, little);
              const nz = view.getFloat32(offset + pnz, little);
              if (!Number.isFinite(nx + ny + nz)) bad("non-finite number");
              outNormals[row3] = nx;
              outNormals[row3 + 1] = ny;
              outNormals[row3 + 2] = nz;
            }
            if (outColors !== undefined) {
              outColors[row3] = SRGB_TO_LINEAR[bytes[offset + pr]!]!;
              outColors[row3 + 1] = SRGB_TO_LINEAR[bytes[offset + pg]!]!;
              outColors[row3 + 2] = SRGB_TO_LINEAR[bytes[offset + pb]!]!;
            }
            offset += rowWidth;
          }
          continue;
        }
      }
      for (let row = 0; row < rows; row++) {
        const row3 = row * 3;
        for (let pi = 0; pi < propCount; pi++) {
          const prop = props[pi]!;
          const tc = prop.typeCode;
          const value = readBinScalar(view, offset, tc, little);
          offset += SCALAR_WIDTH[tc]!;
          const target = prop.target;
          if (target === 0) continue;
          if (target >= 7) {
            outColors![row3 + (target - 7)] = SRGB_TO_LINEAR[value]!;
          } else {
            if (tc === 7 && !Number.isFinite(Math.fround(value))) bad("vertex value out of range");
            if (target <= 3) outPositions[row3 + (target - 1)] = value;
            else outNormals![row3 + (target - 4)] = value;
          }
        }
      }
      continue;
    }

    if (propCount === 1 && props[0]!.isFaceIndex) {
      const prop = props[0]!;
      const countCode = prop.countCode;
      const countWidth = SCALAR_WIDTH[countCode]!;
      const idxCode = prop.typeCode;
      const idxWidth = SCALAR_WIDTH[idxCode]!;
      for (let row = 0; row < rows; row++) {
        if (offset + countWidth > byteLen) bad("short binary body");
        const n = countCode === 1 ? bytes[offset]! : readBinScalar(view, offset, countCode, little);
        offset += countWidth;
        if (n < 3) bad("invalid list length");
        if (n > 65536) limit(n, 65536, "list length");
        if (offset + n * idxWidth > byteLen) bad("short binary body");
        const added = n - 2;
        const nextTriangles = triangles + added;
        if (nextTriangles > maxFacets) limit(nextTriangles, maxFacets, "triangles");
        if (nextTriangles * 3 > outIndices.length) {
          limit(vertexBytes + 12 * nextTriangles, maxMemBytes, "geometry bytes");
          outIndices = withRoom(outIndices, triangles * 3, added * 3);
        }
        if (n === 3 && idxCode === 4) {
          const a = view.getInt32(offset, little);
          const b = view.getInt32(offset + 4, little);
          const c = view.getInt32(offset + 8, little);
          offset += 12;
          if (a < 0 || a >= vertexRows || b < 0 || b >= vertexRows || c < 0 || c >= vertexRows) bad("face index out of range");
          const t3 = triangles * 3;
          outIndices[t3] = a;
          outIndices[t3 + 1] = b;
          outIndices[t3 + 2] = c;
          triangles++;
        } else {
          const first = readBinScalar(view, offset, idxCode, little);
          offset += idxWidth;
          if (first < 0 || first >= vertexRows) bad("face index out of range");
          let previous = readBinScalar(view, offset, idxCode, little);
          offset += idxWidth;
          if (previous < 0 || previous >= vertexRows) bad("face index out of range");
          for (let i = 2; i < n; i++) {
            const index = readBinScalar(view, offset, idxCode, little);
            offset += idxWidth;
            if (index < 0 || index >= vertexRows) bad("face index out of range");
            const t3 = triangles * 3;
            outIndices[t3] = first;
            outIndices[t3 + 1] = previous;
            outIndices[t3 + 2] = index;
            triangles++;
            previous = index;
          }
        }
      }
      continue;
    }

    for (let row = 0; row < rows; row++) {
      const row3 = row * 3;
      for (let pi = 0; pi < propCount; pi++) {
        const prop = props[pi]!;
        if (prop.countCode >= 0) {
          const cw = SCALAR_WIDTH[prop.countCode]!;
          if (offset + cw > byteLen) bad("short binary body");
          const n = readBinScalar(view, offset, prop.countCode, little);
          offset += cw;
          if (n < 0 || (prop.isFaceIndex && n < 3)) bad("invalid list length");
          limit(n, 65536, "list length");
          const iw = SCALAR_WIDTH[prop.typeCode]!;
          if (offset + n * iw > byteLen) bad("short binary body");
          if (prop.isFaceIndex) {
            const added = n - 2;
            const nextTriangles = triangles + added;
            limit(nextTriangles, maxFacets, "triangles");
            if (nextTriangles * 3 > outIndices.length) {
              limit(vertexBytes + 12 * nextTriangles, maxMemBytes, "geometry bytes");
              outIndices = withRoom(outIndices, triangles * 3, added * 3);
            }
            const first = readBinScalar(view, offset, prop.typeCode, little);
            offset += iw;
            if (first < 0 || first >= vertexRows) bad("face index out of range");
            let previous = readBinScalar(view, offset, prop.typeCode, little);
            offset += iw;
            if (previous < 0 || previous >= vertexRows) bad("face index out of range");
            for (let i = 2; i < n; i++) {
              const index = readBinScalar(view, offset, prop.typeCode, little);
              offset += iw;
              if (index < 0 || index >= vertexRows) bad("face index out of range");
              const t3 = triangles * 3;
              outIndices[t3] = first;
              outIndices[t3 + 1] = previous;
              outIndices[t3 + 2] = index;
              triangles++;
              previous = index;
            }
          } else {
            for (let i = 0; i < n; i++) {
              readBinScalar(view, offset, prop.typeCode, little);
              offset += iw;
            }
          }
        } else {
          const tc = prop.typeCode;
          const w = SCALAR_WIDTH[tc]!;
          if (offset + w > byteLen) bad("short binary body");
          const value = readBinScalar(view, offset, tc, little);
          offset += w;
          const target = prop.target;
          if (target === 0) continue;
          if (target >= 7) {
            outColors![row3 + (target - 7)] = SRGB_TO_LINEAR[value]!;
          } else {
            if (tc === 7 && !Number.isFinite(Math.fround(value))) bad("vertex value out of range");
            if (target <= 3) outPositions[row3 + (target - 1)] = value;
            else outNormals![row3 + (target - 4)] = value;
          }
        }
      }
    }
  }
  if (offset !== byteLen) bad("extra data");
  buf.outIndices = outIndices;
  buf.triangles = triangles;
}

/** Decodes an ASCII PLY body into `buf` without per-token string decoding or regex. */
function readPlyAscii(
  bytes: Uint8Array,
  bodyStart: number,
  compiled: CompiledElement[],
  vertexRows: number,
  maxFacets: number,
  vertexBytes: number,
  maxMemBytes: number,
  buf: PlyBuffers,
): void {
  const byteLen = bytes.length;
  const { outPositions, outNormals, outColors } = buf;
  let outIndices = buf.outIndices;
  let offset = bodyStart;
  let triangles = 0;

  for (let ei = 0; ei < compiled.length; ei++) {
    const elem = compiled[ei]!;
    const rows = elem.rows;
    const props = elem.properties;
    const propCount = props.length;
    for (let row = 0; row < rows; row++) {
      const row3 = row * 3;
      for (let pi = 0; pi < propCount; pi++) {
        const prop = props[pi]!;
        if (prop.countCode >= 0) {
          while (offset < byteLen) {
            const b = bytes[offset]!;
            if (b <= 32 && (b === 32 || b === 9 || b === 10 || b === 13)) offset++;
            else break;
          }
          const cStart = offset;
          while (offset < byteLen) {
            const b = bytes[offset]!;
            if (b <= 32 && (b === 32 || b === 9 || b === 10 || b === 13)) break;
            offset++;
            if (offset - cStart > 128) limit(offset - cStart, 128, "number length");
          }
          const n = parseAsciiInt(bytes, cStart, offset, prop.countCode);
          if (n < 0 || (prop.isFaceIndex && n < 3)) bad("invalid list length");
          limit(n, 65536, "list length");
          if (prop.isFaceIndex) {
            const added = n - 2;
            const nextTriangles = triangles + added;
            limit(nextTriangles, maxFacets, "triangles");
            if (nextTriangles * 3 > outIndices.length) {
              limit(vertexBytes + 12 * nextTriangles, maxMemBytes, "geometry bytes");
              outIndices = withRoom(outIndices, triangles * 3, added * 3);
            }
            let first = 0;
            let previous = 0;
            const idxCode = prop.typeCode;
            for (let i = 0; i < n; i++) {
              while (offset < byteLen) {
                const b = bytes[offset]!;
                if (b <= 32 && (b === 32 || b === 9 || b === 10 || b === 13)) offset++;
                else break;
              }
              const tStart = offset;
              while (offset < byteLen) {
                const b = bytes[offset]!;
                if (b <= 32 && (b === 32 || b === 9 || b === 10 || b === 13)) break;
                offset++;
                if (offset - tStart > 128) limit(offset - tStart, 128, "number length");
              }
              const index = parseAsciiInt(bytes, tStart, offset, idxCode);
              if (index < 0 || index >= vertexRows) bad("face index out of range");
              if (i === 0) first = index;
              else if (i >= 2) {
                const t3 = triangles * 3;
                outIndices[t3] = first;
                outIndices[t3 + 1] = previous;
                outIndices[t3 + 2] = index;
                triangles++;
              }
              previous = index;
            }
          } else {
            const tc = prop.typeCode;
            for (let i = 0; i < n; i++) {
              while (offset < byteLen) {
                const b = bytes[offset]!;
                if (b <= 32 && (b === 32 || b === 9 || b === 10 || b === 13)) offset++;
                else break;
              }
              const tStart = offset;
              while (offset < byteLen) {
                const b = bytes[offset]!;
                if (b <= 32 && (b === 32 || b === 9 || b === 10 || b === 13)) break;
                offset++;
                if (offset - tStart > 128) limit(offset - tStart, 128, "number length");
              }
              if (tc >= 6) {
                const v = parseAsciiFloat(bytes, tStart, offset);
                if (Number.isNaN(v)) bad("invalid number");
                if (!Number.isFinite(tc === 6 ? Math.fround(v) : v)) bad("non-finite number");
              } else {
                parseAsciiInt(bytes, tStart, offset, tc);
              }
            }
          }
        } else {
          while (offset < byteLen) {
            const b = bytes[offset]!;
            if (b <= 32 && (b === 32 || b === 9 || b === 10 || b === 13)) offset++;
            else break;
          }
          const tStart = offset;
          while (offset < byteLen) {
            const b = bytes[offset]!;
            if (b <= 32 && (b === 32 || b === 9 || b === 10 || b === 13)) break;
            offset++;
            if (offset - tStart > 128) limit(offset - tStart, 128, "number length");
          }
          const tc = prop.typeCode;
          let value: number;
          if (tc >= 6) {
            value = parseAsciiFloat(bytes, tStart, offset);
            if (Number.isNaN(value)) bad("invalid number");
            if (!Number.isFinite(tc === 6 ? Math.fround(value) : value)) bad("non-finite number");
          } else {
            value = parseAsciiInt(bytes, tStart, offset, tc);
          }
          const target = prop.target;
          if (target === 0) continue;
          if (target >= 7) {
            outColors![row3 + (target - 7)] = SRGB_TO_LINEAR[value]!;
          } else {
            if (tc === 7 && !Number.isFinite(Math.fround(value))) bad("vertex value out of range");
            if (target <= 3) outPositions[row3 + (target - 1)] = value;
            else outNormals![row3 + (target - 4)] = value;
          }
        }
      }
    }
  }
  while (offset < byteLen) {
    const b = bytes[offset]!;
    if (b <= 32 && (b === 32 || b === 9 || b === 10 || b === 13)) offset++;
    else break;
  }
  if (offset !== byteLen) bad("extra data");
  buf.outIndices = outIndices;
  buf.triangles = triangles;
}

/** Reads a PLY 1.0 mesh or point cloud in one validated pass, enforcing memory and facet limits before allocations. */
export function readPly(bytes: Uint8Array, maxFacets: number, maxMemoryMb = 512): PlyFile {
  const { elements, offset: bodyStart, encoding } = header(bytes);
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
  const faceIndicesProp = lists[0];
  if (face?.rows) {
    limit(face.rows, maxFacets, "faces");
    if (lists.length !== 1 || !faceIndicesProp!.count) bad("missing face index list");
    scalar(faceIndicesProp!.type, true);
  }
  const known = new Set([...xyz, ...rgb, ...normal]);
  let ignored = false;
  let minimum = 0;
  const compiled: CompiledElement[] = new Array(elements.length);
  for (let ei = 0; ei < elements.length; ei++) {
    const e = elements[ei]!;
    if (e.rows && !e.properties.length) bad("empty record");
    const props: CompiledProperty[] = new Array(e.properties.length);
    let fixedWidth = 0;
    for (let pi = 0; pi < e.properties.length; pi++) {
      const p = e.properties[pi]!;
      minimum += e.rows * (encoding === "ascii" ? 1 : TYPES[p.count ?? p.type]);
      if (e === vertex ? !known.has(p.name) : e !== face || p !== faceIndicesProp) ignored = true;
      const typeCode = SCALAR_CODE[p.type];
      const countCode = p.count === undefined ? -1 : SCALAR_CODE[p.count];
      if (countCode >= 0) fixedWidth = -1;
      else if (fixedWidth >= 0) fixedWidth += SCALAR_WIDTH[typeCode]!;
      props[pi] = {
        typeCode,
        countCode,
        target: e === vertex ? (TARGET_MAP[p.name] ?? 0) : 0,
        isFaceIndex: p === faceIndicesProp,
      };
    }
    compiled[ei] = { rows: e.rows, properties: props, fixedWidth, isVertex: e === vertex };
  }
  if (minimum > bytes.length - bodyStart) bad("short body");

  const size = vertex.rows * 3;
  const vertexBytes = 4 * size * (1 + Number(colors) + Number(normals));
  const maxMemBytes = maxMemoryMb * 1048576;
  const initialTris = face?.rows ?? 0;
  limit(vertexBytes + 12 * initialTris, maxMemBytes, "geometry bytes");

  const buf: PlyBuffers = {
    outPositions: new Float32Array(size),
    outNormals: normals ? new Float32Array(size) : undefined,
    outColors: colors ? new Float32Array(size) : undefined,
    outIndices: new Uint32Array(3 * initialTris),
    triangles: 0,
  };

  if (encoding === "ascii") {
    readPlyAscii(bytes, bodyStart, compiled, vertex.rows, maxFacets, vertexBytes, maxMemBytes, buf);
  } else {
    readPlyBinary(bytes, bodyStart, encoding === "binary_little_endian", compiled, vertex.rows, maxFacets, vertexBytes, maxMemBytes, buf);
  }

  const finalIndices = buf.outIndices.length === buf.triangles * 3 ? buf.outIndices : buf.outIndices.slice(0, buf.triangles * 3);
  const mesh: CadMesh = {
    name: "PLY",
    positions: buf.outPositions,
    indices: finalIndices,
    normals: buf.outNormals,
    colors: buf.outColors,
    faces: [],
    points: buf.triangles === 0,
  };
  return { mesh, elements: counts, warnings: ignored ? ["PLY: extra elements or properties were ignored"] : [] };
}

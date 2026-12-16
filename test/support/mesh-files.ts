// Builders of STL and glTF binary files for the tests and the corpus of the mesh file readers. They write each byte
// themselves and use no writer of src/, so a test of a reader does not trust a writer.

/** One triangle: nine coordinates. */
export type Triangle = number[];

/** The 12 triangle index triples of a box with the vertex number x + 2y + 4z. Each triangle turns outward. */
export const BOX_INDICES = [0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3, 0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5];

/** The 8 vertices of a box, as 24 coordinates. The vertex number is x + 2y + 4z. */
export function boxVertices(size: [number, number, number], origin: [number, number, number] = [0, 0, 0]): number[] {
  const out: number[] = [];
  for (let v = 0; v < 8; v++) {
    out.push(origin[0] + (v & 1 ? size[0] : 0), origin[1] + (v & 2 ? size[1] : 0), origin[2] + (v & 4 ? size[2] : 0));
  }
  return out;
}

/** The 12 triangles of a box, each with nine coordinates. */
export function boxTriangles(size: [number, number, number], origin: [number, number, number] = [0, 0, 0]): Triangle[] {
  const vertices = boxVertices(size, origin);
  const triangles: Triangle[] = [];
  for (let t = 0; t < BOX_INDICES.length; t += 3) {
    triangles.push([0, 1, 2].flatMap((k) => vertices.slice(BOX_INDICES[t + k]! * 3, BOX_INDICES[t + k]! * 3 + 3)));
  }
  return triangles;
}

/** A binary STL file. The count in the file is the number of triangles, unless the caller gives another count. */
export function binaryStl(triangles: Triangle[], options: { header?: string; count?: number; attribute?: number } = {}): Uint8Array {
  const bytes = new Uint8Array(84 + 50 * triangles.length);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode(options.header ?? "a test file").subarray(0, 80));
  view.setUint32(80, options.count ?? triangles.length, true);
  triangles.forEach((triangle, t) => {
    const at = 84 + 50 * t;
    // A normal that is wrong on purpose: the reader must not use it.
    view.setFloat32(at, 7, true);
    triangle.forEach((value, k) => view.setFloat32(at + 12 + 4 * k, value, true));
    view.setUint16(at + 48, options.attribute ?? 0, true);
  });
  return bytes;
}

/** The text of one ASCII solid. */
export function asciiSolid(name: string, triangles: Triangle[], eol = "\n"): string {
  const lines = [`solid ${name}`.trimEnd()];
  for (const t of triangles) {
    lines.push("  facet normal 0 0 0", "    outer loop");
    for (let v = 0; v < 3; v++) lines.push(`      vertex ${t[v * 3]} ${t[v * 3 + 1]} ${t[v * 3 + 2]}`);
    lines.push("    endloop", "  endfacet");
  }
  lines.push(`endsolid ${name}`.trimEnd(), "");
  return lines.join(eol);
}

/** The bytes of a text. */
export const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);

/** Options of a glTF binary file with faults on purpose. */
export interface GlbFileOptions {
  magic?: number;
  version?: number;
  /** The file length in the header. The default is the true length. */
  length?: number;
  /** The type of the first chunk. */
  jsonType?: number;
  /** The type of the second chunk. */
  binType?: number;
  /** The length of the second chunk in its header. */
  binLength?: number;
  /** The JSON chunk as text, in place of the object. */
  jsonText?: string;
  /** The JSON chunk as bytes, in place of the object. */
  jsonBytes?: Uint8Array;
  /** Bytes after the binary chunk: one more chunk. */
  tail?: Uint8Array;
}

/** A glTF binary file of a JSON object and an optional binary chunk. */
export function glbFile(json: unknown, bin?: Uint8Array, options: GlbFileOptions = {}): Uint8Array {
  let jsonBytes = options.jsonBytes ?? bytesOf(options.jsonText ?? JSON.stringify(json));
  if (jsonBytes.byteLength % 4 !== 0) {
    const padded = new Uint8Array(jsonBytes.byteLength + 4 - (jsonBytes.byteLength % 4)).fill(0x20);
    padded.set(jsonBytes);
    jsonBytes = padded;
  }
  const binBytes = bin === undefined ? undefined : new Uint8Array((bin.byteLength + 3) & ~3);
  binBytes?.set(bin!);
  const tail = options.tail ?? new Uint8Array(0);
  const length = 20 + jsonBytes.byteLength + (binBytes === undefined ? 0 : 8 + binBytes.byteLength) + tail.byteLength;
  const out = new Uint8Array(length);
  const view = new DataView(out.buffer);
  view.setUint32(0, options.magic ?? 0x46546c67, true);
  view.setUint32(4, options.version ?? 2, true);
  view.setUint32(8, options.length ?? length, true);
  view.setUint32(12, jsonBytes.byteLength, true);
  view.setUint32(16, options.jsonType ?? 0x4e4f534a, true);
  out.set(jsonBytes, 20);
  let at = 20 + jsonBytes.byteLength;
  if (binBytes !== undefined) {
    view.setUint32(at, options.binLength ?? binBytes.byteLength, true);
    view.setUint32(at + 4, options.binType ?? 0x004e4942, true);
    out.set(binBytes, at + 8);
    at += 8 + binBytes.byteLength;
  }
  out.set(tail, at);
  return out;
}

/** The little-endian bytes of 32-bit floats. */
export function f32(values: number[]): Uint8Array {
  const out = new Uint8Array(values.length * 4);
  const view = new DataView(out.buffer);
  values.forEach((v, i) => view.setFloat32(i * 4, v, true));
  return out;
}

/** The little-endian bytes of unsigned integers of 1, 2 or 4 bytes. */
export function uints(values: number[], size: 1 | 2 | 4): Uint8Array {
  const out = new Uint8Array(values.length * size);
  const view = new DataView(out.buffer);
  values.forEach((v, i) => (size === 1 ? view.setUint8(i, v) : size === 2 ? view.setUint16(i * 2, v, true) : view.setUint32(i * 4, v, true)));
  return out;
}

/** Joins byte arrays. */
export function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.byteLength;
  }
  return out;
}

/** The glTF component type of an unsigned integer of the given size. */
const UINT_TYPE = { 1: 5121, 2: 5123, 4: 5125 } as const;

/** The parts of a glTF file of one box: the JSON object and the binary chunk. A test changes them, then calls glbFile. */
export interface BoxGltf {
  json: {
    asset: Record<string, unknown>;
    scene?: number;
    scenes: { nodes: number[] }[];
    nodes: Record<string, unknown>[];
    meshes: { name?: string; primitives: Record<string, unknown>[] }[];
    materials: Record<string, unknown>[];
    accessors: Record<string, unknown>[];
    bufferViews: Record<string, unknown>[];
    buffers: Record<string, unknown>[];
    [key: string]: unknown;
  };
  bin: Uint8Array;
}

/**
 * A glTF file of one box with 8 shared vertices: accessor 0 is POSITION (buffer view 0, 96 bytes at offset 0), accessor 1
 * is the indices (buffer view 1, at offset 96). One node, one mesh, one primitive and one red material with the name "red".
 */
export function boxGltf(size: [number, number, number] = [10, 20, 30], indexSize: 1 | 2 | 4 = 2): BoxGltf {
  const bin = concat(f32(boxVertices(size)), uints(BOX_INDICES, indexSize));
  return {
    json: {
      asset: { version: "2.0" },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0, name: "box" }],
      meshes: [{ name: "box mesh", primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0, mode: 4 }] }],
      materials: [{ name: "red", pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1] } }],
      accessors: [
        { bufferView: 0, componentType: 5126, count: 8, type: "VEC3" },
        { bufferView: 1, componentType: UINT_TYPE[indexSize], count: 36, type: "SCALAR" },
      ],
      bufferViews: [
        { buffer: 0, byteOffset: 0, byteLength: 96 },
        { buffer: 0, byteOffset: 96, byteLength: 36 * indexSize },
      ],
      buffers: [{ byteLength: bin.byteLength }],
    },
    bin,
  };
}

/** The glTF binary file of a box, after an optional change of its parts. */
export function boxGlb(change?: (box: BoxGltf) => void, options: GlbFileOptions = {}, size?: [number, number, number]): Uint8Array {
  const box = boxGltf(size);
  change?.(box);
  return glbFile(box.json, box.bin, options);
}

/** The lowest and the highest coordinate of meshes, on each axis. */
export function bounds(meshes: { positions: Float32Array }[]): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of meshes) {
    mesh.positions.forEach((value, i) => {
      min[i % 3] = Math.min(min[i % 3]!, value);
      max[i % 3] = Math.max(max[i % 3]!, value);
    });
  }
  return { min, max };
}

/** Six times the signed volume of the meshes: positive when the triangles turn outward. */
export function volume6(meshes: { positions: Float32Array; indices: Uint32Array }[]): number {
  let sum = 0;
  for (const { positions: p, indices } of meshes) {
    for (let t = 0; t < indices.length; t += 3) {
      const [a, b, c] = [indices[t]! * 3, indices[t + 1]! * 3, indices[t + 2]! * 3];
      sum +=
        p[a]! * (p[b + 1]! * p[c + 2]! - p[b + 2]! * p[c + 1]!) -
        p[a + 1]! * (p[b]! * p[c + 2]! - p[b + 2]! * p[c]!) +
        p[a + 2]! * (p[b]! * p[c + 1]! - p[b + 1]! * p[c]!);
    }
  }
  return sum;
}

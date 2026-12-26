import { RenderError } from "../errors.ts";
import { assertFinite } from "./finite.ts";
import type { CadFace, CadMesh } from "./read.ts";

const MAGIC = 0x46546c67; // "glTF"
const VERSION = 2;
const CHUNK_JSON = 0x4e4f534a; // "JSON"
const CHUNK_BIN = 0x004e4942; // "BIN" and a zero byte
const COMPONENT_UINT32 = 5125;
const COMPONENT_FLOAT32 = 5126;
const MODE_TRIANGLES = 4;
/** The RGB colour, as three numbers from 0 to 1, of a triangle group that names no colour: a light grey. */
export const DEFAULT_COLOUR: [number, number, number] = [0.8, 0.8, 0.8];

/** One material of the output. */
interface Material {
  name: string;
  colour: [number, number, number];
}

/** One buffer view and its accessor, as they go into the JSON chunk. */
interface Accessor {
  bytes: Uint8Array;
  componentType: number;
  type: "VEC3" | "SCALAR";
  count: number;
  min?: number[];
  max?: number[];
}

/** The triangles of a mesh that share one material: one colour (or none) and one name (or none). */
export interface TriangleGroup {
  /** Tells apart the groups of one colour and different names. */
  key: string;
  colour: [number, number, number] | null;
  name: string | null;
  triangles: number[];
}

/** The material name of a group: the group name, else `face` and the colour values, else `default`. */
export function materialName(group: Pick<TriangleGroup, "colour" | "name">): string {
  return group.name ?? (group.colour === null ? "default" : `face ${group.colour.join(",")}`);
}

/**
 * Splits the triangles of a mesh into groups with one colour and one name. The groups come in the order of the first
 * triangle of each group. A triangle that no face covers is in the group with no colour and no name.
 */
export function triangleGroups(mesh: CadMesh): TriangleGroup[] {
  const triangles = mesh.indices.length / 3;
  const styleOf = new Array<{ colour: [number, number, number] | null; name: string | null } | undefined>(triangles);
  for (const face of mesh.faces as CadFace[]) {
    if (face.color === null && face.name === undefined) continue;
    const style = { colour: face.color, name: face.name ?? null };
    for (let t = face.first; t <= face.last && t < triangles; t++) styleOf[t] = style;
  }
  const groups = new Map<string, TriangleGroup>();
  for (let t = 0; t < triangles; t++) {
    const { colour, name } = styleOf[t] ?? { colour: null, name: null };
    const key = JSON.stringify([colour, name]);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, { key, colour, name, triangles: [t] });
    else group.triangles.push(t);
  }
  return [...groups.values()];
}

/** Packs a typed array as the bytes of one buffer view. */
function bytesOf(array: ArrayBufferView): Uint8Array {
  return new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
}

/** Pads a byte array with the given byte to a multiple of four bytes. */
function pad4(bytes: Uint8Array, fill: number): Uint8Array {
  const padded = (bytes.byteLength + 3) & ~3;
  if (padded === bytes.byteLength) return bytes;
  const out = new Uint8Array(padded).fill(fill);
  out.set(bytes);
  return out;
}

/**
 * Writes meshes as one glTF 2.0 binary file. Each mesh is one glTF mesh. Its triangles are grouped
 * by face colour, and each colour is one primitive with one material. Faces without a colour use a
 * default grey material. The positions and the normals are shared by the primitives of one mesh.
 * A point cloud uses the POINTS mode. Input with no point or triangle rejects with E_INPUT, because a
 * glTF buffer cannot have zero bytes. A position or a normal that is not finite rejects with E_INPUT. The message
 * names the output format, which is "glb" unless the caller writes the glb for the page of another format.
 */
export function writeGlb(meshes: CadMesh[], format = "glb"): Uint8Array {
  const materials: Material[] = [];
  const materialIndex = new Map<string, number>();
  const materialOf = (group: TriangleGroup): number => {
    let index = materialIndex.get(group.key);
    if (index === undefined) {
      index = materials.length;
      materials.push({ name: materialName(group), colour: group.colour ?? DEFAULT_COLOUR });
      materialIndex.set(group.key, index);
    }
    return index;
  };

  const accessors: Accessor[] = [];
  const addAccessor = (accessor: Accessor): number => {
    accessors.push(accessor);
    return accessors.length - 1;
  };
  const gltfMeshes: unknown[] = [];
  const nodes: unknown[] = [];

  for (const mesh of meshes) {
    const groups = triangleGroups(mesh);
    if (groups.length === 0 && !(mesh.points && mesh.positions.length)) continue;
    const positions = Float32Array.from(mesh.positions);
    assertFinite(format, `mesh "${mesh.name}" positions`, positions);
    const vertexCount = positions.length / 3;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i++) {
      const k = i % 3;
      min[k] = Math.min(min[k]!, positions[i]!);
      max[k] = Math.max(max[k]!, positions[i]!);
    }
    const attributes: Record<string, number> = {
      POSITION: addAccessor({ bytes: bytesOf(positions), componentType: COMPONENT_FLOAT32, type: "VEC3", count: vertexCount, min, max }),
    };
    if (mesh.normals !== undefined) {
      const normals = Float32Array.from(mesh.normals);
      assertFinite(format, `mesh "${mesh.name}" normals`, normals);
      attributes.NORMAL = addAccessor({ bytes: bytesOf(normals), componentType: COMPONENT_FLOAT32, type: "VEC3", count: normals.length / 3 });
    }

    if (mesh.colors !== undefined) {
      assertFinite(format, `mesh "${mesh.name}" colours`, mesh.colors);
      attributes.COLOR_0 = addAccessor({ bytes: bytesOf(mesh.colors), componentType: COMPONENT_FLOAT32, type: "VEC3", count: vertexCount });
    }

    const primitives: unknown[] = [];
    if (mesh.points) primitives.push({ attributes, mode: 0 });
    for (const group of groups) {
      const indices = new Uint32Array(group.triangles.length * 3);
      group.triangles.forEach((t, n) => {
        indices[n * 3] = mesh.indices[t * 3]!;
        indices[n * 3 + 1] = mesh.indices[t * 3 + 1]!;
        indices[n * 3 + 2] = mesh.indices[t * 3 + 2]!;
      });
      const indexAccessor = addAccessor({ bytes: bytesOf(indices), componentType: COMPONENT_UINT32, type: "SCALAR", count: indices.length });
      primitives.push({ attributes, indices: indexAccessor, ...(mesh.colors ? {} : { material: materialOf(group) }), mode: MODE_TRIANGLES });
    }
    nodes.push({ mesh: gltfMeshes.length, name: mesh.name });
    gltfMeshes.push({ name: mesh.name, primitives });
  }

  if (gltfMeshes.length === 0) {
    throw new RenderError("E_INPUT", "the meshes hold no triangles");
  }

  // Lay out the buffer: one buffer view per accessor, each on a four-byte boundary.
  const views: { byteOffset: number; byteLength: number }[] = [];
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (const accessor of accessors) {
    chunks.push(accessor.bytes);
    views.push({ byteOffset: total, byteLength: accessor.bytes.byteLength });
    total += accessor.bytes.byteLength;
  }
  const bin = new Uint8Array(total);
  let cursor = 0;
  for (const chunk of chunks) {
    bin.set(chunk, cursor);
    cursor += chunk.byteLength;
  }

  const json = {
    asset: { version: "2.0", generator: "sciengjs" },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes: gltfMeshes,
    materials: materials.length === 0 ? undefined : materials.map((m) => ({
      name: m.name,
      pbrMetallicRoughness: { baseColorFactor: [...m.colour, 1], metallicFactor: 0, roughnessFactor: 1 },
    })),
    accessors: accessors.map((a, i) => ({
      bufferView: i,
      byteOffset: 0,
      componentType: a.componentType,
      count: a.count,
      type: a.type,
      ...(a.min !== undefined ? { min: a.min, max: a.max } : {}),
    })),
    bufferViews: views.map((v) => ({ buffer: 0, byteOffset: v.byteOffset, byteLength: v.byteLength })),
    buffers: [{ byteLength: total }],
  };

  const jsonBytes = pad4(new TextEncoder().encode(JSON.stringify(json)), 0x20);
  const binBytes = pad4(bin, 0);
  const length = 12 + 8 + jsonBytes.byteLength + 8 + binBytes.byteLength;
  const out = new Uint8Array(length);
  const view = new DataView(out.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, VERSION, true);
  view.setUint32(8, length, true);
  view.setUint32(12, jsonBytes.byteLength, true);
  view.setUint32(16, CHUNK_JSON, true);
  out.set(jsonBytes, 20);
  const binHeader = 20 + jsonBytes.byteLength;
  view.setUint32(binHeader, binBytes.byteLength, true);
  view.setUint32(binHeader + 4, CHUNK_BIN, true);
  out.set(binBytes, binHeader + 8);
  return out;
}

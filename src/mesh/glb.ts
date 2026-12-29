import { RenderError } from "../errors.ts";
import { MESH_BOUNDS_WASM_MIN_VERTS, meshBoundsAndFinite } from "../wasm/index.ts";
import { assertFinite } from "./finite.ts";
import type { CadFace, CadMesh } from "./read.ts";

const MAGIC = 0x46546c67; // "glTF"
const VERSION = 2;
const CHUNK_JSON = 0x4e4f534a; // "JSON"
const CHUNK_BIN = 0x004e4942; // "BIN" and a zero byte
const COMPONENT_UINT32 = 5125;
const COMPONENT_FLOAT32 = 5126;
const MODE_TRIANGLES = 4;
const DEFAULT_STYLE_KEY = "[null,null]";
const TEXT_ENCODER = new TextEncoder();
/** The RGB colour, as three numbers from 0 to 1, of a triangle group that names no colour: a light grey. */
export const DEFAULT_COLOUR: [number, number, number] = [0.8, 0.8, 0.8];

/** One material of the output. */
interface Material {
  name: string;
  colour: [number, number, number];
}

/** One distinct style (colour and name) assigned to a group of triangles. */
interface TriangleStyle {
  key: string;
  colour: [number, number, number] | null;
  name: string | null;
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

/** The default style shared by triangles that no styled face covers. */
const DEFAULT_STYLE: TriangleStyle = { key: DEFAULT_STYLE_KEY, colour: null, name: null };

/**
 * Assigns each triangle a compact integer style ID from `mesh.faces`, or returns `null` when every triangle has the
 * default style. Style keys are computed once per face rather than once per triangle.
 */
function triangleStyleIds(mesh: CadMesh, triangles: number): { styles: TriangleStyle[]; styleIdOf: Uint32Array } | null {
  const faces = mesh.faces as CadFace[];
  if (faces.length === 0) return null;
  let styleIdOf: Uint32Array | null = null;
  let styles: TriangleStyle[] | null = null;
  let idByKey: Map<string, number> | null = null;
  for (let i = 0; i < faces.length; i++) {
    const face = faces[i]!;
    if (face.color === null && face.name === undefined) continue;
    const start = face.first < 0 ? 0 : face.first;
    const end = face.last < triangles ? face.last : triangles - 1;
    if (start > end) continue;
    if (styleIdOf === null) {
      styleIdOf = new Uint32Array(triangles);
      styles = [DEFAULT_STYLE];
      idByKey = new Map<string, number>([[DEFAULT_STYLE_KEY, 0]]);
    }
    const name = face.name ?? null;
    const key = JSON.stringify([face.color, name]);
    let id = idByKey!.get(key);
    if (id === undefined) {
      id = styles!.length;
      styles!.push({ key, colour: face.color, name });
      idByKey!.set(key, id);
    }
    styleIdOf.fill(id, start, end + 1);
  }
  return styleIdOf === null ? null : { styles: styles!, styleIdOf };
}

/**
 * Splits the triangles of a mesh into groups with one colour and one name. The groups come in the order of the first
 * triangle of each group. A triangle that no face covers is in the group with no colour and no name.
 */
export function triangleGroups(mesh: CadMesh): TriangleGroup[] {
  const triangles = mesh.indices.length / 3;
  if (triangles === 0) return [];
  const assigned = triangleStyleIds(mesh, triangles);
  if (assigned === null) {
    const list = new Array<number>(triangles);
    for (let t = 0; t < triangles; t++) list[t] = t;
    return [{ key: DEFAULT_STYLE_KEY, colour: null, name: null, triangles: list }];
  }
  const { styles, styleIdOf } = assigned;
  const groupById = new Array<TriangleGroup | undefined>(styles.length);
  const out: TriangleGroup[] = [];
  for (let t = 0; t < triangles; t++) {
    const id = styleIdOf[t]!;
    let group = groupById[id];
    if (group === undefined) {
      const style = styles[id]!;
      group = { key: style.key, colour: style.colour, name: style.name, triangles: [t] };
      groupById[id] = group;
      out.push(group);
    } else {
      group.triangles.push(t);
    }
  }
  return out;
}

/** One primitive group of a mesh, with its packed triangle index buffer ready for glTF. */
interface GlbPrimitiveGroup {
  style: TriangleStyle;
  indices: Uint32Array;
}

/**
 * Builds the primitive index buffers for a mesh directly from its style IDs, avoiding intermediate per-triangle arrays
 * and copying the source index buffer without allocation when the whole mesh shares one style.
 */
function glbPrimitiveGroups(mesh: CadMesh): GlbPrimitiveGroup[] {
  const triangles = mesh.indices.length / 3;
  if (triangles === 0) return [];
  const srcIndices = mesh.indices instanceof Uint32Array ? mesh.indices : Uint32Array.from(mesh.indices);
  const assigned = triangleStyleIds(mesh, triangles);
  if (assigned === null) {
    return [{ style: DEFAULT_STYLE, indices: srcIndices }];
  }
  const { styles, styleIdOf } = assigned;
  const counts = new Uint32Array(styles.length);
  const order: number[] = [];
  for (let t = 0; t < triangles; t++) {
    const id = styleIdOf[t]!;
    if (counts[id] === 0) order.push(id);
    counts[id]!++;
  }
  if (order.length === 1) {
    return [{ style: styles[order[0]!]!, indices: srcIndices }];
  }
  const outIndices = new Array<Uint32Array | undefined>(styles.length);
  const cursors = new Uint32Array(styles.length);
  for (let i = 0; i < order.length; i++) {
    const id = order[i]!;
    outIndices[id] = new Uint32Array(counts[id]! * 3);
  }
  let runStart = 0;
  let runId = styleIdOf[0]!;
  for (let t = 1; t <= triangles; t++) {
    const id = t < triangles ? styleIdOf[t]! : -1;
    if (id !== runId) {
      const dst = outIndices[runId]!;
      const w = cursors[runId]!;
      const runLen = t - runStart;
      if (runLen === 1) {
        const r = runStart * 3;
        dst[w] = srcIndices[r]!;
        dst[w + 1] = srcIndices[r + 1]!;
        dst[w + 2] = srcIndices[r + 2]!;
        cursors[runId] = w + 3;
      } else {
        dst.set(srcIndices.subarray(runStart * 3, t * 3), w);
        cursors[runId] = w + runLen * 3;
      }
      runStart = t;
      runId = id;
    }
  }
  const groups: GlbPrimitiveGroup[] = new Array(order.length);
  for (let i = 0; i < order.length; i++) {
    const id = order[i]!;
    groups[i] = { style: styles[id]!, indices: outIndices[id]! };
  }
  return groups;
}

/** Packs a typed array as the bytes of one buffer view. */
function bytesOf(array: ArrayBufferView): Uint8Array {
  return new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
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
  const materialOf = (group: TriangleStyle): number => {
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
    const groups = glbPrimitiveGroups(mesh);
    if (groups.length === 0 && !(mesh.points && mesh.positions.length)) continue;
    const positions = mesh.positions instanceof Float32Array ? mesh.positions : Float32Array.from(mesh.positions);
    const bounds = meshBoundsAndFinite(positions);
    if (!bounds.finite) {
      assertFinite(format, `mesh "${mesh.name}" positions`, positions);
      throw new RenderError("E_INPUT", `the ${format} output cannot hold mesh "${mesh.name}" positions[${bounds.badIndex}] = ${positions[bounds.badIndex]}: each value must be a finite number`);
    }
    const vertexCount = positions.length / 3;
    const attributes: Record<string, number> = {
      POSITION: addAccessor({
        bytes: bytesOf(positions),
        componentType: COMPONENT_FLOAT32,
        type: "VEC3",
        count: vertexCount,
        min: bounds.min,
        max: bounds.max,
      }),
    };
    if (mesh.normals !== undefined) {
      const normals = mesh.normals instanceof Float32Array ? mesh.normals : Float32Array.from(mesh.normals);
      if (normals.length >= MESH_BOUNDS_WASM_MIN_VERTS * 3) {
        if (!meshBoundsAndFinite(normals).finite) {
          assertFinite(format, `mesh "${mesh.name}" normals`, normals);
        }
      } else {
        assertFinite(format, `mesh "${mesh.name}" normals`, normals);
      }
      attributes.NORMAL = addAccessor({ bytes: bytesOf(normals), componentType: COMPONENT_FLOAT32, type: "VEC3", count: normals.length / 3 });
    }

    if (mesh.colors !== undefined) {
      if (mesh.colors instanceof Float32Array && mesh.colors.length >= MESH_BOUNDS_WASM_MIN_VERTS * 3) {
        if (!meshBoundsAndFinite(mesh.colors).finite) {
          assertFinite(format, `mesh "${mesh.name}" colours`, mesh.colors);
        }
      } else {
        assertFinite(format, `mesh "${mesh.name}" colours`, mesh.colors);
      }
      attributes.COLOR_0 = addAccessor({ bytes: bytesOf(mesh.colors), componentType: COMPONENT_FLOAT32, type: "VEC3", count: vertexCount });
    }

    const primitives: unknown[] = [];
    if (mesh.points) primitives.push({ attributes, mode: 0 });
    for (let g = 0; g < groups.length; g++) {
      const group = groups[g]!;
      const indexAccessor = addAccessor({ bytes: bytesOf(group.indices), componentType: COMPONENT_UINT32, type: "SCALAR", count: group.indices.length });
      primitives.push({ attributes, indices: indexAccessor, ...(mesh.colors ? {} : { material: materialOf(group.style) }), mode: MODE_TRIANGLES });
    }
    nodes.push({ mesh: gltfMeshes.length, name: mesh.name });
    gltfMeshes.push({ name: mesh.name, primitives });
  }

  if (gltfMeshes.length === 0) {
    throw new RenderError("E_INPUT", "the meshes hold no triangles");
  }

  // Lay out the buffer: one buffer view per accessor, each on a four-byte boundary.
  const views: { byteOffset: number; byteLength: number }[] = new Array(accessors.length);
  let total = 0;
  for (let i = 0; i < accessors.length; i++) {
    const byteLength = accessors[i]!.bytes.byteLength;
    views[i] = { byteOffset: total, byteLength };
    total += byteLength;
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

  const jsonRaw = TEXT_ENCODER.encode(JSON.stringify(json));
  const jsonLength = (jsonRaw.byteLength + 3) & ~3;
  const binLength = (total + 3) & ~3;
  const length = 12 + 8 + jsonLength + 8 + binLength;
  const out = new Uint8Array(length);
  const view = new DataView(out.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, VERSION, true);
  view.setUint32(8, length, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, CHUNK_JSON, true);
  out.set(jsonRaw, 20);
  for (let i = jsonRaw.byteLength; i < jsonLength; i++) out[20 + i] = 0x20;
  const binHeader = 20 + jsonLength;
  view.setUint32(binHeader, binLength, true);
  view.setUint32(binHeader + 4, CHUNK_BIN, true);
  let cursor = binHeader + 8;
  for (let i = 0; i < accessors.length; i++) {
    const bytes = accessors[i]!.bytes;
    out.set(bytes, cursor);
    cursor += bytes.byteLength;
  }
  return out;
}

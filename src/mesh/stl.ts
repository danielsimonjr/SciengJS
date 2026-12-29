import { RenderError } from "../errors.ts";
import { encodeStlFacets, MESH_BOUNDS_WASM_MIN_VERTS, meshBoundsAndFinite, STL_WASM_MIN_FACETS } from "../wasm/index.ts";
import { assertFinite } from "./finite.ts";
import type { CadMesh } from "./read.ts";

/** The bytes of the STL header. */
const HEADER_BYTES = 80;
/** The bytes of one facet: a normal, three vertices (12 floats) and an attribute word. */
const FACET_BYTES = 50;

/** The text of the STL header. A binary STL header must not start with "solid". */
const HEADER_TEXT = "binary STL from sciengjs";
/** The encoded bytes of the STL header. */
const HEADER_ENCODED = new TextEncoder().encode(HEADER_TEXT);

/** The number of facets of the meshes. */
export function stlFacetCount(meshes: CadMesh[]): number {
  let count = 0;
  for (const mesh of meshes) count += mesh.indices.length / 3;
  return count;
}

/** The size of the binary STL file of the meshes, in bytes. */
export function stlByteLength(meshes: CadMesh[]): number {
  return HEADER_BYTES + 4 + FACET_BYTES * stlFacetCount(meshes);
}

function validateStlPositions(mesh: CadMesh): void {
  const positions = mesh.positions;
  if (positions instanceof Float32Array && positions.length >= MESH_BOUNDS_WASM_MIN_VERTS * 3) {
    if (!meshBoundsAndFinite(positions).finite) {
      assertFinite("stl", `mesh "${mesh.name}" positions`, positions, true);
    }
    return;
  }
  assertFinite("stl", `mesh "${mesh.name}" positions`, positions, true);
}

/**
 * Writes the meshes as one binary STL file, little-endian. Each facet normal comes from the vertices of the facet
 * (right-hand rule). STL holds no colour and no name, so the writer drops them. A position that a single-precision
 * float cannot hold, or a vertex index outside the mesh, rejects with E_INPUT before the first byte.
 */
export function writeStl(meshes: CadMesh[]): Uint8Array {
  if (meshes.length === 1) {
    const mesh = meshes[0]!;
    validateStlPositions(mesh);
    const positions = mesh.positions;
    const indices = mesh.indices;
    if (positions instanceof Float32Array && indices instanceof Uint32Array && indices.length % 3 === 0) {
      const facetCount = indices.length / 3;
      const bytes = new Uint8Array(HEADER_BYTES + 4 + FACET_BYTES * facetCount);
      const view = new DataView(bytes.buffer);
      bytes.set(HEADER_ENCODED);
      view.setUint32(HEADER_BYTES, facetCount, true);
      const encoded = encodeStlFacets(positions, indices, bytes, HEADER_BYTES + 4);
      if (!encoded.ok) {
        const vertices = positions.length / 3;
        const bad = encoded.badIndex;
        throw new RenderError("E_INPUT", `the stl output cannot hold mesh "${mesh.name}" indices[${bad}] = ${indices[bad]}: the mesh has ${vertices} vertices`);
      }
      return bytes;
    }
  }
  let facetCount = 0;
  for (const mesh of meshes) {
    validateStlPositions(mesh);
    const vertices = mesh.positions.length / 3;
    const indices = mesh.indices;
    const len = indices.length;
    for (let i = 0; i < len; i++) {
      if (!(indices[i]! < vertices)) {
        throw new RenderError("E_INPUT", `the stl output cannot hold mesh "${mesh.name}" indices[${i}] = ${indices[i]}: the mesh has ${vertices} vertices`);
      }
    }
    facetCount += len / 3;
  }
  const bytes = new Uint8Array(HEADER_BYTES + 4 + FACET_BYTES * facetCount);
  const view = new DataView(bytes.buffer);
  bytes.set(HEADER_ENCODED);
  view.setUint32(HEADER_BYTES, facetCount, true);
  let at = HEADER_BYTES + 4;
  for (const mesh of meshes) {
    const p = mesh.positions;
    const indices = mesh.indices;
    const len = indices.length;
    if (p instanceof Float32Array && indices instanceof Uint32Array && len % 3 === 0 && len / 3 >= STL_WASM_MIN_FACETS) {
      encodeStlFacets(p, indices, bytes, at);
      at += (len / 3) * FACET_BYTES;
      continue;
    }
    for (let t = 0; t < len; t += 3) {
      const a = indices[t]! * 3;
      const b = indices[t + 1]! * 3;
      const c = indices[t + 2]! * 3;
      const ax = p[a]!;
      const ay = p[a + 1]!;
      const az = p[a + 2]!;
      const bx = p[b]!;
      const by = p[b + 1]!;
      const bz = p[b + 2]!;
      const cx = p[c]!;
      const cy = p[c + 1]!;
      const cz = p[c + 2]!;
      const ux = bx - ax;
      const uy = by - ay;
      const uz = bz - az;
      const vx = cx - ax;
      const vy = cy - ay;
      const vz = cz - az;
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const length = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      view.setFloat32(at, nx / length, true);
      view.setFloat32(at + 4, ny / length, true);
      view.setFloat32(at + 8, nz / length, true);
      view.setFloat32(at + 12, ax, true);
      view.setFloat32(at + 16, ay, true);
      view.setFloat32(at + 20, az, true);
      view.setFloat32(at + 24, bx, true);
      view.setFloat32(at + 28, by, true);
      view.setFloat32(at + 32, bz, true);
      view.setFloat32(at + 36, cx, true);
      view.setFloat32(at + 40, cy, true);
      view.setFloat32(at + 44, cz, true);
      at += FACET_BYTES;
    }
  }
  return bytes;
}

import { getWasmKernels, MAX_WASM_SCRATCH_BYTES } from "./loader.ts";

/** Minimum facet count to dispatch binary STL encoding to WebAssembly. */
export const STL_WASM_MIN_FACETS = 256;

/** Minimum vertex count to dispatch mesh AABB + finiteness checking to WebAssembly. */
export const MESH_BOUNDS_WASM_MIN_VERTS = 512;

/** Minimum pixel count to dispatch FITS grayscale stretching + row flip to WebAssembly. */
export const STRETCH_WASM_MIN_PIXELS = 4096;

/** Supported FITS/image intensity stretches. */
export type WasmStretchKind = "linear" | "sqrt" | "log" | "asinh";

/** Result of encoding triangle facets into 50-byte binary STL records. */
export type StlEncodeResult =
  | { readonly ok: true; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly badIndex: number };

/** Result of combined mesh AABB computation and single-precision finiteness checking. */
export type MeshBoundsResult =
  | {
      readonly finite: true;
      readonly min: [number, number, number];
      readonly max: [number, number, number];
    }
  | { readonly finite: false; readonly badIndex: number };

const align16 = (n: number): number => (n + 15) & ~15;

// Reusable 12-byte scratch for writing IEEE-754 little-endian float32 normals via Uint16Array in pure JS.
const jsNormalF32 = new Float32Array(3);
const jsNormalU16 = new Uint16Array(jsNormalF32.buffer);
const IS_LITTLE_ENDIAN = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;

/**
 * Pure-JS optimized binary STL facet encoder (50 bytes per facet, IEEE-754 f64 normal, bit-identical to `Math.hypot`).
 * Writes into `dest` at `destOffset` when provided, or allocates a fresh `Uint8Array(facetCount * 50)`.
 */
export function encodeStlFacetsJs(
  positions: Float32Array,
  indices: Uint32Array,
  dest?: Uint8Array,
  destOffset = 0,
): StlEncodeResult {
  const vertexCount = Math.floor(positions.length / 3);
  const facetCount = Math.floor(indices.length / 3);
  const byteLength = facetCount * 50;
  const out = dest ?? new Uint8Array(byteLength);
  const idxLen = facetCount * 3;

  if (IS_LITTLE_ENDIAN && (out.byteOffset + destOffset) % 2 === 0 && positions.byteOffset % 2 === 0) {
    const out16 = new Uint16Array(out.buffer, out.byteOffset + destOffset, byteLength >>> 1);
    const pos16 = new Uint16Array(positions.buffer, positions.byteOffset, positions.byteLength >>> 1);
    let at16 = 0;
    for (let t = 0; t < idxLen; t += 3) {
      const i0 = indices[t]!;
      if (i0 >= vertexCount) return { ok: false, badIndex: t };
      const i1 = indices[t + 1]!;
      if (i1 >= vertexCount) return { ok: false, badIndex: t + 1 };
      const i2 = indices[t + 2]!;
      if (i2 >= vertexCount) return { ok: false, badIndex: t + 2 };

      const a = i0 * 3;
      const b = i1 * 3;
      const c = i2 * 3;
      const ax = positions[a]!;
      const ay = positions[a + 1]!;
      const az = positions[a + 2]!;
      const bx = positions[b]!;
      const by = positions[b + 1]!;
      const bz = positions[b + 2]!;
      const cx = positions[c]!;
      const cy = positions[c + 1]!;
      const cz = positions[c + 2]!;

      const ux = bx - ax;
      const uy = by - ay;
      const uz = bz - az;
      const vx = cx - ax;
      const vy = cy - ay;
      const vz = cz - az;
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;

      const sq = nx * nx + ny * ny + nz * nz;
      let len = Math.sqrt(sq);
      if (len === 0 || len === Infinity) len = Math.hypot(nx, ny, nz) || 1;

      jsNormalF32[0] = nx / len;
      jsNormalF32[1] = ny / len;
      jsNormalF32[2] = nz / len;
      out16[at16] = jsNormalU16[0]!;
      out16[at16 + 1] = jsNormalU16[1]!;
      out16[at16 + 2] = jsNormalU16[2]!;
      out16[at16 + 3] = jsNormalU16[3]!;
      out16[at16 + 4] = jsNormalU16[4]!;
      out16[at16 + 5] = jsNormalU16[5]!;

      const a16 = a * 2;
      const b16 = b * 2;
      const c16 = c * 2;
      out16[at16 + 6] = pos16[a16]!;
      out16[at16 + 7] = pos16[a16 + 1]!;
      out16[at16 + 8] = pos16[a16 + 2]!;
      out16[at16 + 9] = pos16[a16 + 3]!;
      out16[at16 + 10] = pos16[a16 + 4]!;
      out16[at16 + 11] = pos16[a16 + 5]!;
      out16[at16 + 12] = pos16[b16]!;
      out16[at16 + 13] = pos16[b16 + 1]!;
      out16[at16 + 14] = pos16[b16 + 2]!;
      out16[at16 + 15] = pos16[b16 + 3]!;
      out16[at16 + 16] = pos16[b16 + 4]!;
      out16[at16 + 17] = pos16[b16 + 5]!;
      out16[at16 + 18] = pos16[c16]!;
      out16[at16 + 19] = pos16[c16 + 1]!;
      out16[at16 + 20] = pos16[c16 + 2]!;
      out16[at16 + 21] = pos16[c16 + 3]!;
      out16[at16 + 22] = pos16[c16 + 4]!;
      out16[at16 + 23] = pos16[c16 + 5]!;
      out16[at16 + 24] = 0;
      at16 += 25;
    }
    return { ok: true, bytes: out };
  }

  const view = new DataView(out.buffer, out.byteOffset + destOffset, byteLength);
  let at = 0;
  for (let t = 0; t < idxLen; t += 3) {
    const i0 = indices[t]!;
    if (i0 >= vertexCount) return { ok: false, badIndex: t };
    const i1 = indices[t + 1]!;
    if (i1 >= vertexCount) return { ok: false, badIndex: t + 1 };
    const i2 = indices[t + 2]!;
    if (i2 >= vertexCount) return { ok: false, badIndex: t + 2 };

    const a = i0 * 3;
    const b = i1 * 3;
    const c = i2 * 3;
    const ax = positions[a]!;
    const ay = positions[a + 1]!;
    const az = positions[a + 2]!;
    const bx = positions[b]!;
    const by = positions[b + 1]!;
    const bz = positions[b + 2]!;
    const cx = positions[c]!;
    const cy = positions[c + 1]!;
    const cz = positions[c + 2]!;

    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;

    const len = Math.hypot(nx, ny, nz) || 1;
    view.setFloat32(at, nx / len, true);
    view.setFloat32(at + 4, ny / len, true);
    view.setFloat32(at + 8, nz / len, true);
    view.setFloat32(at + 12, ax, true);
    view.setFloat32(at + 16, ay, true);
    view.setFloat32(at + 20, az, true);
    view.setFloat32(at + 24, bx, true);
    view.setFloat32(at + 28, by, true);
    view.setFloat32(at + 32, bz, true);
    view.setFloat32(at + 36, cx, true);
    view.setFloat32(at + 40, cy, true);
    view.setFloat32(at + 44, cz, true);
    view.setUint16(at + 48, 0, true);
    at += 50;
  }
  return { ok: true, bytes: out };
}

/**
 * Encodes mesh triangles into 50-byte little-endian binary STL facet records.
 * Dispatches to WebAssembly when `facetCount >= STL_WASM_MIN_FACETS` and the kernel module is available;
 * otherwise runs `encodeStlFacetsJs`. Output is bit-identical across both paths.
 */
export function encodeStlFacets(
  positions: Float32Array,
  indices: Uint32Array,
  dest?: Uint8Array,
  destOffset = 0,
): StlEncodeResult {
  const facetCount = Math.floor(indices.length / 3);
  if (facetCount < STL_WASM_MIN_FACETS) {
    return encodeStlFacetsJs(positions, indices, dest, destOffset);
  }
  const wasm = getWasmKernels();
  if (wasm === undefined) {
    return encodeStlFacetsJs(positions, indices, dest, destOffset);
  }
  const vertexCount = Math.floor(positions.length / 3);
  const posBytes = vertexCount * 12;
  const alignedPos = align16(posBytes);
  // If positions alone take more than half the scratch cap, fall back to JS to avoid excessive linear-memory growth.
  const remaining = MAX_WASM_SCRATCH_BYTES - alignedPos;
  if (remaining < 64 * 1024) {
    return encodeStlFacetsJs(positions, indices, dest, destOffset);
  }

  // Each facet needs 12 bytes of indices + 50 bytes of STL output = 62 bytes.
  const maxFacetsPerChunk = Math.max(1, Math.floor((remaining - 32) / 64));
  const chunkFacets = Math.min(facetCount, maxFacetsPerChunk);
  const chunkIdxBytes = align16(chunkFacets * 12);
  const chunkOutBytes = align16(chunkFacets * 50);
  const totalScratch = alignedPos + chunkIdxBytes + chunkOutBytes;

  const base = wasm.ensureScratch(totalScratch);
  if (base === 0) {
    return encodeStlFacetsJs(positions, indices, dest, destOffset);
  }

  const posOff = base;
  const idxOff = posOff + alignedPos;
  const outOff = idxOff + chunkIdxBytes;
  const out = dest ?? new Uint8Array(facetCount * 50);

  wasm.f32.set(positions.subarray(0, vertexCount * 3), posOff >>> 2);

  let facetStart = 0;
  while (facetStart < facetCount) {
    const count = Math.min(chunkFacets, facetCount - facetStart);
    const indexOffset = facetStart * 3;
    wasm.u32.set(indices.subarray(indexOffset, indexOffset + count * 3), idxOff >>> 2);
    const rc = wasm.exports.encodeStlFacets(posOff, idxOff, outOff, vertexCount, count);
    if (rc < 0) {
      return { ok: false, badIndex: indexOffset + (-rc - 1) };
    }
    const outBytes = count * 50;
    out.set(wasm.u8.subarray(outOff, outOff + outBytes), destOffset + facetStart * 50);
    facetStart += count;
  }
  return { ok: true, bytes: out };
}

/**
 * Pure-JS optimized single-pass AABB min/max and finiteness check over `Float32Array` vertex positions.
 */
export function meshBoundsAndFiniteJs(positions: Float32Array): MeshBoundsResult {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  const len = positions.length;
  let i = 0;
  for (; i + 2 < len; i += 3) {
    const x = positions[i]!;
    if (!Number.isFinite(x)) return { finite: false, badIndex: i };
    const y = positions[i + 1]!;
    if (!Number.isFinite(y)) return { finite: false, badIndex: i + 1 };
    const z = positions[i + 2]!;
    if (!Number.isFinite(z)) return { finite: false, badIndex: i + 2 };
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  for (; i < len; i++) {
    if (!Number.isFinite(positions[i]!)) return { finite: false, badIndex: i };
  }
  return { finite: true, min: [minX, minY, minZ], max: [maxX, maxY, maxZ] };
}

/**
 * Checks single-precision finiteness of every position and computes the 3D axis-aligned bounding box in one pass.
 * Dispatches to WebAssembly SIMD when vertex count `>= MESH_BOUNDS_WASM_MIN_VERTS`. Bit-identical to `meshBoundsAndFiniteJs`.
 */
export function meshBoundsAndFinite(positions: Float32Array): MeshBoundsResult {
  const floatCount = positions.length;
  if (floatCount < MESH_BOUNDS_WASM_MIN_VERTS * 3) {
    return meshBoundsAndFiniteJs(positions);
  }
  const wasm = getWasmKernels();
  if (wasm === undefined) {
    return meshBoundsAndFiniteJs(positions);
  }

  // Chunk on multiples of 12 floats (4 vertices) to stay within MAX_WASM_SCRATCH_BYTES.
  const maxChunkFloats = Math.floor((MAX_WASM_SCRATCH_BYTES - 64) / 48) * 12;
  const chunkFloats = Math.min(floatCount, maxChunkFloats);
  const chunkBytes = align16(chunkFloats * 4);
  const base = wasm.ensureScratch(chunkBytes + 32);
  if (base === 0) {
    return meshBoundsAndFiniteJs(positions);
  }
  const outOff = base + chunkBytes;

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  let offset = 0;
  while (offset < floatCount) {
    const count = Math.min(chunkFloats, floatCount - offset);
    wasm.f32.set(positions.subarray(offset, offset + count), base >>> 2);
    const bad = wasm.exports.meshBoundsAndFinite(base, count, outOff);
    if (bad >= 0) {
      return { finite: false, badIndex: offset + bad };
    }
    const f = outOff >>> 2;
    const cMinX = wasm.f32[f]!;
    const cMinY = wasm.f32[f + 1]!;
    const cMinZ = wasm.f32[f + 2]!;
    const cMaxX = wasm.f32[f + 3]!;
    const cMaxY = wasm.f32[f + 4]!;
    const cMaxZ = wasm.f32[f + 5]!;
    if (cMinX < minX) minX = cMinX;
    if (cMinY < minY) minY = cMinY;
    if (cMinZ < minZ) minZ = cMinZ;
    if (cMaxX > maxX) maxX = cMaxX;
    if (cMaxY > maxY) maxY = cMaxY;
    if (cMaxZ > maxZ) maxZ = cMaxZ;
    offset += count;
  }
  return { finite: true, min: [minX, minY, minZ], max: [maxX, maxY, maxZ] };
}

function stretchKindCode(kind: WasmStretchKind): number {
  if (kind === "sqrt") return 1;
  if (kind === "log") return 2;
  if (kind === "asinh") return 3;
  return 0;
}

/**
 * Pure-JS optimized grayscale stretch and vertical row flip (bottom-up FITS order to top-down raster order).
 * Matches `src/fits/stretch.ts` `greyPixels` bit-for-bit across `linear`, `sqrt`, `log`, and `asinh`.
 */
export function stretchGreyPixelsJs(
  values: Float64Array,
  width: number,
  height: number,
  low: number,
  high: number,
  kind: WasmStretchKind,
): Uint8Array {
  const total = width * height;
  const out = new Uint8Array(total);
  if (total <= 0 || !(high > low)) return out;
  const span = high - low;

  if (kind === "linear") {
    for (let row = 0; row < height; row++) {
      const from = (height - 1 - row) * width;
      const to = row * width;
      for (let x = 0; x < width; x++) {
        const t = (values[from + x]! - low) / span;
        if (!(t > 0)) out[to + x] = 0;
        else if (t >= 1) out[to + x] = 255;
        else out[to + x] = Math.round(255 * t);
      }
    }
    return out;
  }
  if (kind === "sqrt") {
    for (let row = 0; row < height; row++) {
      const from = (height - 1 - row) * width;
      const to = row * width;
      for (let x = 0; x < width; x++) {
        const t = (values[from + x]! - low) / span;
        if (!(t > 0)) out[to + x] = 0;
        else if (t >= 1) out[to + x] = 255;
        else out[to + x] = Math.round(255 * Math.sqrt(t));
      }
    }
    return out;
  }
  if (kind === "log") {
    const scale = 255 / Math.log(1001);
    for (let row = 0; row < height; row++) {
      const from = (height - 1 - row) * width;
      const to = row * width;
      for (let x = 0; x < width; x++) {
        const t = (values[from + x]! - low) / span;
        if (!(t > 0)) out[to + x] = 0;
        else if (t >= 1) out[to + x] = 255;
        else out[to + x] = Math.round(scale * Math.log(1 + 1000 * t));
      }
    }
    return out;
  }
  const scale = 255 / Math.asinh(10);
  for (let row = 0; row < height; row++) {
    const from = (height - 1 - row) * width;
    const to = row * width;
    for (let x = 0; x < width; x++) {
      const t = (values[from + x]! - low) / span;
      if (!(t > 0)) out[to + x] = 0;
      else if (t >= 1) out[to + x] = 255;
      else out[to + x] = Math.round(scale * Math.asinh(10 * t));
    }
  }
  return out;
}

/**
 * Stretches `Float64Array` image values to 8-bit grayscale with bottom-up to top-down row flipping.
 * Dispatches to WebAssembly SIMD when `width * height >= STRETCH_WASM_MIN_PIXELS`. Bit-identical to `stretchGreyPixelsJs`.
 */
export function stretchGreyPixels(
  values: Float64Array,
  width: number,
  height: number,
  low: number,
  high: number,
  kind: WasmStretchKind,
): Uint8Array {
  const total = width * height;
  if (total <= 0 || !(high > low)) return new Uint8Array(Math.max(0, total));
  if (total < STRETCH_WASM_MIN_PIXELS || width <= 0 || height <= 0) {
    return stretchGreyPixelsJs(values, width, height, low, high, kind);
  }
  const wasm = getWasmKernels();
  if (wasm === undefined) {
    return stretchGreyPixelsJs(values, width, height, low, high, kind);
  }

  // Process in row strips so scratch stays within MAX_WASM_SCRATCH_BYTES (9 bytes/pixel: 8 in + 1 out).
  const bytesPerRow = width * 9;
  const maxRowsPerChunk = Math.floor((MAX_WASM_SCRATCH_BYTES - 64) / bytesPerRow);
  if (maxRowsPerChunk < 1) {
    return stretchGreyPixelsJs(values, width, height, low, high, kind);
  }
  const chunkRows = Math.min(height, maxRowsPerChunk);
  const inChunkBytes = align16(chunkRows * width * 8);
  const outChunkBytes = align16(chunkRows * width);
  const base = wasm.ensureScratch(inChunkBytes + outChunkBytes);
  if (base === 0) {
    return stretchGreyPixelsJs(values, width, height, low, high, kind);
  }
  const outOff = base + inChunkBytes;
  const kindCode = stretchKindCode(kind);
  const out = new Uint8Array(total);

  // Chunking preserves bottom-up -> top-down flip: destination rows [destRow .. destRow+rows)
  // come from source rows [height - destRow - rows .. height - destRow).
  let destRow = 0;
  while (destRow < height) {
    const rows = Math.min(chunkRows, height - destRow);
    const srcRowStart = height - destRow - rows;
    const count = rows * width;
    wasm.f64.set(values.subarray(srcRowStart * width, srcRowStart * width + count), base >>> 3);
    wasm.exports.stretchGreyPixels(base, outOff, width, rows, low, high, kindCode);
    out.set(wasm.u8.subarray(outOff, outOff + count), destRow * width);
    destRow += rows;
  }
  return out;
}

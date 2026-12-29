import { getWasmKernels, MAX_WASM_SCRATCH_BYTES } from "./loader.ts";

/** Minimum facet count to dispatch binary STL encoding to WebAssembly. */
export const STL_WASM_MIN_FACETS = 256;

/** Minimum vertex count to dispatch mesh AABB + finiteness checking to WebAssembly. */
export const MESH_BOUNDS_WASM_MIN_VERTS = 512;

/** Minimum pixel count to dispatch FITS grayscale stretching + row flip to WebAssembly. */
export const STRETCH_WASM_MIN_PIXELS = 4096;

/** Minimum byte length to dispatch UTF-8/ASCII XML scanning to WebAssembly. */
export const XML_SCAN_BYTES_WASM_MIN = 512;

/** Minimum string length (UTF-16 code units) to dispatch XML scanning via `TextEncoder.encodeInto` to WebAssembly. */
export const XML_SCAN_STRING_WASM_MIN = 2048;

/** Minimum point count to dispatch linear plot coordinate transformation to WebAssembly. */
export const PLOT_TRANSFORM_WASM_MIN_POINTS = 2048;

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

/** Result of linear plot coordinate transformation with data-space extent and finiteness validation. */
export type PlotTransformResult =
  | {
      readonly finite: true;
      readonly px: Float64Array;
      readonly py: Float64Array;
      readonly minX: number;
      readonly maxX: number;
      readonly minY: number;
      readonly maxY: number;
    }
  | { readonly finite: false; readonly badIndex: number };

const align16 = (n: number): number => (n + 15) & ~15;

// Reusable 12-byte scratch for writing IEEE-754 little-endian float32 normals via Uint16Array in pure JS.
const jsNormalF32 = new Float32Array(3);
const jsNormalU16 = new Uint16Array(jsNormalF32.buffer);
const IS_LITTLE_ENDIAN = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;

const sharedEncoder = typeof TextEncoder !== "undefined" ? new TextEncoder() : undefined;

const XML_SPECIAL_RE = /[&<>"'\u0000-\u001f\u007f-\uffff]/;
const XML_FORBIDDEN_ASCII_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u0080-\uffff]/;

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

/**
 * Pure-JS byte scanner finding the first byte that is `<`, `>`, `&`, `"`, `'`, `< 0x20`, or `>= 0x7f`.
 * Returns `-1` when every byte is safe printable ASCII requiring no XML escaping.
 */
export function scanXmlSpecialBytesJs(bytes: Uint8Array): number {
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    const c = bytes[i]!;
    if (c < 0x20 || c >= 0x7f || c === 0x3c || c === 0x3e || c === 0x26 || c === 0x22 || c === 0x27) {
      return i;
    }
  }
  return -1;
}

/**
 * Scans UTF-8/ASCII bytes for the first byte requiring XML escaping or forbidden-char inspection.
 * Dispatches to WebAssembly SIMD `i8x16` when `bytes.byteLength >= XML_SCAN_BYTES_WASM_MIN`.
 */
export function scanXmlSpecialBytes(bytes: Uint8Array): number {
  const len = bytes.byteLength;
  if (len < XML_SCAN_BYTES_WASM_MIN) {
    return scanXmlSpecialBytesJs(bytes);
  }
  const wasm = getWasmKernels();
  if (wasm === undefined) {
    return scanXmlSpecialBytesJs(bytes);
  }
  const chunkLen = Math.min(len, MAX_WASM_SCRATCH_BYTES - 64);
  const base = wasm.ensureScratch(align16(chunkLen));
  if (base === 0) {
    return scanXmlSpecialBytesJs(bytes);
  }
  let offset = 0;
  while (offset < len) {
    const count = Math.min(chunkLen, len - offset);
    wasm.u8.set(bytes.subarray(offset, offset + count), base);
    const hit = wasm.exports.scanXmlSpecial(base, count);
    if (hit >= 0) return offset + hit;
    offset += count;
  }
  return -1;
}

/**
 * Scans a JS string for the first character requiring XML escaping (`&`, `<`, `>`, `"`, `'`, `< 0x20`, or `>= 0x7f`).
 * Returns the exact UTF-16 index of the first hit, or `-1` when the string is clean printable ASCII.
 * Uses `TextEncoder.encodeInto` + WebAssembly SIMD when `text.length >= XML_SCAN_STRING_WASM_MIN`.
 */
export function scanXmlSpecialString(text: string): number {
  const len = text.length;
  if (len < XML_SCAN_STRING_WASM_MIN || sharedEncoder === undefined) {
    return text.search(XML_SPECIAL_RE);
  }
  const wasm = getWasmKernels();
  if (wasm === undefined) {
    return text.search(XML_SPECIAL_RE);
  }
  const chunkChars = Math.min(len, 262_144);
  const maxBytes = align16(chunkChars * 3);
  const base = wasm.ensureScratch(maxBytes);
  if (base === 0) {
    return text.search(XML_SPECIAL_RE);
  }
  let offset = 0;
  while (offset < len) {
    const slice = offset === 0 && len <= chunkChars ? text : text.slice(offset, offset + chunkChars);
    const { written } = sharedEncoder.encodeInto(slice, wasm.u8.subarray(base, base + maxBytes));
    const hit = wasm.exports.scanXmlSpecial(base, written);
    // Every byte before `hit` is pure 1-byte ASCII, so `hit` equals the exact UTF-16 index within `slice`.
    if (hit >= 0) return offset + hit;
    offset += slice.length;
  }
  return -1;
}

/**
 * Pure-JS byte scanner finding the first byte that is an XML 1.0 forbidden ASCII control (`< 0x20` other than `\t`, `\n`, `\r`)
 * or non-ASCII (`>= 0x80`). Returns `-1` when the buffer is pure valid XML 1.0 ASCII.
 */
export function scanXmlForbiddenBytesJs(bytes: Uint8Array): number {
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    const c = bytes[i]!;
    if ((c < 0x20 && c !== 0x09 && c !== 0x0a && c !== 0x0d) || c >= 0x80) {
      return i;
    }
  }
  return -1;
}

/**
 * Scans UTF-8/ASCII bytes for the first XML 1.0 forbidden ASCII control or non-ASCII byte.
 * Dispatches to WebAssembly SIMD `i8x16` when `bytes.byteLength >= XML_SCAN_BYTES_WASM_MIN`.
 */
export function scanXmlForbiddenBytes(bytes: Uint8Array): number {
  const len = bytes.byteLength;
  if (len < XML_SCAN_BYTES_WASM_MIN) {
    return scanXmlForbiddenBytesJs(bytes);
  }
  const wasm = getWasmKernels();
  if (wasm === undefined) {
    return scanXmlForbiddenBytesJs(bytes);
  }
  const chunkLen = Math.min(len, MAX_WASM_SCRATCH_BYTES - 64);
  const base = wasm.ensureScratch(align16(chunkLen));
  if (base === 0) {
    return scanXmlForbiddenBytesJs(bytes);
  }
  let offset = 0;
  while (offset < len) {
    const count = Math.min(chunkLen, len - offset);
    wasm.u8.set(bytes.subarray(offset, offset + count), base);
    const hit = wasm.exports.scanXmlForbidden(base, count);
    if (hit >= 0) return offset + hit;
    offset += count;
  }
  return -1;
}

/**
 * Fast-path XML 1.0 validity scan over a JS string: returns `-1` when guaranteed pure valid XML 1.0 ASCII
 * (no forbidden control chars, no lone surrogates, no U+FFFE/U+FFFF), or the first UTF-16 index needing full Unicode check.
 */
export function scanXmlForbiddenString(text: string): number {
  const len = text.length;
  if (len < XML_SCAN_STRING_WASM_MIN || sharedEncoder === undefined) {
    return text.search(XML_FORBIDDEN_ASCII_RE);
  }
  const wasm = getWasmKernels();
  if (wasm === undefined) {
    return text.search(XML_FORBIDDEN_ASCII_RE);
  }
  const chunkChars = Math.min(len, 262_144);
  const maxBytes = align16(chunkChars * 3);
  const base = wasm.ensureScratch(maxBytes);
  if (base === 0) {
    return text.search(XML_FORBIDDEN_ASCII_RE);
  }
  let offset = 0;
  while (offset < len) {
    const slice = offset === 0 && len <= chunkChars ? text : text.slice(offset, offset + chunkChars);
    const { written } = sharedEncoder.encodeInto(slice, wasm.u8.subarray(base, base + maxBytes));
    const hit = wasm.exports.scanXmlForbidden(base, written);
    if (hit >= 0) return offset + hit;
    offset += slice.length;
  }
  return -1;
}

/**
 * Pure-JS linear plot coordinate transform with finiteness validation and min/max data extent.
 */
export function plotTransformLinearJs(
  xs: ArrayLike<number>,
  ys: ArrayLike<number>,
  xLo: number,
  xScale: number,
  xOff: number,
  yLo: number,
  yScale: number,
  yOff: number,
): PlotTransformResult {
  const n = Math.min(xs.length, ys.length);
  const px = new Float64Array(n);
  const py = new Float64Array(n);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = xs[i]!;
    const y = ys[i]!;
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return { finite: false, badIndex: i };
    }
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    px[i] = xOff + (x - xLo) * xScale;
    py[i] = yOff + (y - yLo) * yScale;
  }
  return { finite: true, px, py, minX, maxX, minY, maxY };
}

/**
 * Transforms `(xs, ys)` linearly to pixel coordinates `(px, py)` while validating finiteness and computing `[minX, maxX, minY, maxY]`.
 * Dispatches to WebAssembly SIMD `f64x2` when `n >= PLOT_TRANSFORM_WASM_MIN_POINTS`. Bit-identical to `plotTransformLinearJs`.
 */
export function plotTransformLinear(
  xs: ArrayLike<number>,
  ys: ArrayLike<number>,
  xLo: number,
  xScale: number,
  xOff: number,
  yLo: number,
  yScale: number,
  yOff: number,
): PlotTransformResult {
  const n = Math.min(xs.length, ys.length);
  if (n < PLOT_TRANSFORM_WASM_MIN_POINTS) {
    return plotTransformLinearJs(xs, ys, xLo, xScale, xOff, yLo, yScale, yOff);
  }
  const wasm = getWasmKernels();
  if (wasm === undefined) {
    return plotTransformLinearJs(xs, ys, xLo, xScale, xOff, yLo, yScale, yOff);
  }

  // 4 float64 arrays (x, y, px, py) = 32 bytes per point.
  const maxChunk = Math.floor((MAX_WASM_SCRATCH_BYTES - 128) / 32);
  const chunkN = Math.min(n, maxChunk);
  const stride = align16(chunkN * 8);
  const base = wasm.ensureScratch(stride * 4 + 32);
  if (base === 0) {
    return plotTransformLinearJs(xs, ys, xLo, xScale, xOff, yLo, yScale, yOff);
  }

  const xOffMem = base;
  const yOffMem = xOffMem + stride;
  const pxOffMem = yOffMem + stride;
  const pyOffMem = pxOffMem + stride;
  const extOffMem = pyOffMem + stride;

  const px = new Float64Array(n);
  const py = new Float64Array(n);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const xsIsTyped = xs instanceof Float64Array;
  const ysIsTyped = ys instanceof Float64Array;

  let offset = 0;
  while (offset < n) {
    const count = Math.min(chunkN, n - offset);
    const xIdx = xOffMem >>> 3;
    const yIdx = yOffMem >>> 3;
    if (xsIsTyped) {
      wasm.f64.set(xs.subarray(offset, offset + count), xIdx);
    } else if (offset === 0 && count === n && xs.length === n) {
      wasm.f64.set(xs, xIdx);
    } else {
      for (let k = 0; k < count; k++) wasm.f64[xIdx + k] = xs[offset + k]!;
    }
    if (ysIsTyped) {
      wasm.f64.set(ys.subarray(offset, offset + count), yIdx);
    } else if (offset === 0 && count === n && ys.length === n) {
      wasm.f64.set(ys, yIdx);
    } else {
      for (let k = 0; k < count; k++) wasm.f64[yIdx + k] = ys[offset + k]!;
    }

    const bad = wasm.exports.plotTransformLinear(
      xOffMem,
      yOffMem,
      pxOffMem,
      pyOffMem,
      count,
      xLo,
      xScale,
      xOff,
      yLo,
      yScale,
      yOff,
      extOffMem,
    );
    if (bad >= 0) {
      return { finite: false, badIndex: offset + bad };
    }

    const pxIdx = pxOffMem >>> 3;
    const pyIdx = pyOffMem >>> 3;
    const eIdx = extOffMem >>> 3;
    px.set(wasm.f64.subarray(pxIdx, pxIdx + count), offset);
    py.set(wasm.f64.subarray(pyIdx, pyIdx + count), offset);
    const cMinX = wasm.f64[eIdx]!;
    const cMaxX = wasm.f64[eIdx + 1]!;
    const cMinY = wasm.f64[eIdx + 2]!;
    const cMaxY = wasm.f64[eIdx + 3]!;
    if (cMinX < minX) minX = cMinX;
    if (cMaxX > maxX) maxX = cMaxX;
    if (cMinY < minY) minY = cMinY;
    if (cMaxY > maxY) maxY = cMaxY;
    offset += count;
  }

  return { finite: true, px, py, minX, maxX, minY, maxY };
}

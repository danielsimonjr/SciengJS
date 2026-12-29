/**
 * AssemblyScript-compiled WebAssembly SIMD kernels with reusable linear-memory scratch buffers,
 * empirical crossover thresholds, and bit-identical pure-JS fallbacks.
 */
export {
  getWasmKernels,
  initWasmKernels,
  initWasmKernelsAsync,
  isWasmKernelsAvailable,
  KERNELS_WASM_FILE,
  MAX_WASM_SCRATCH_BYTES,
  resetWasmKernels,
  setWasmKernelsEnabled,
  type WasmKernelExports,
  type WasmKernelState,
  type WasmMemoryLike,
  type WasmModuleLike,
} from "./loader.ts";
export {
  encodeStlFacets,
  encodeStlFacetsJs,
  MESH_BOUNDS_WASM_MIN_VERTS,
  meshBoundsAndFinite,
  meshBoundsAndFiniteJs,
  type MeshBoundsResult,
  STL_WASM_MIN_FACETS,
  type StlEncodeResult,
  STRETCH_WASM_MIN_PIXELS,
  stretchGreyPixels,
  stretchGreyPixelsJs,
  type WasmStretchKind,
} from "./kernels.ts";

// The build uses the Node types only, which do not declare the WebAssembly namespace, so this loader names the
// few structural WebAssembly members it uses and reaches `globalThis.WebAssembly` by value.

/** File name of the compiled AssemblyScript WebAssembly SIMD kernels inside the assets folder. */
export const KERNELS_WASM_FILE = "scieng-kernels.wasm";

/** Maximum linear-memory scratch allocation (32 MiB) used by bulk kernel helpers before chunking or falling back. */
export const MAX_WASM_SCRATCH_BYTES = 32 * 1024 * 1024;

/** Minimal structural shape of a `WebAssembly.Memory` object. */
export interface WasmMemoryLike {
  readonly buffer: ArrayBuffer;
}

/** Opaque handle representing a compiled `WebAssembly.Module`. */
export type WasmModuleLike = object;

/** Minimal structural shape of a `WebAssembly.Instance` object. */
interface WasmInstanceLike {
  readonly exports: Record<string, unknown>;
}

/** Minimal runtime shape of the global `WebAssembly` API. */
interface WasmApiLike {
  readonly Memory: new (...args: unknown[]) => WasmMemoryLike;
  readonly Module: new (bytes: Uint8Array) => WasmModuleLike;
  readonly Instance: new (mod: WasmModuleLike, imports?: Record<string, unknown>) => WasmInstanceLike;
  instantiate(
    source: WasmModuleLike | Uint8Array,
    imports?: Record<string, unknown>,
  ): Promise<WasmInstanceLike | { instance: WasmInstanceLike }>;
}

/** Raw WebAssembly exports exposed by `assets/scieng-kernels.wasm`. */
export interface WasmKernelExports {
  readonly memory: WasmMemoryLike;
  getScratchBase(): number;
  ensureScratch(byteLength: number): number;
  encodeStlFacets(posPtr: number, idxPtr: number, outPtr: number, vertexCount: number, facetCount: number): number;
  meshBoundsAndFinite(posPtr: number, floatCount: number, outPtr: number): number;
  stretchGreyPixels(inPtr: number, outPtr: number, width: number, height: number, low: number, high: number, kind: number): void;
  scanXmlSpecial(ptr: number, len: number): number;
  scanXmlForbidden(ptr: number, len: number): number;
  plotTransformLinear(
    xPtr: number,
    yPtr: number,
    pxPtr: number,
    pyPtr: number,
    n: number,
    xLo: number,
    xScale: number,
    xOff: number,
    yLo: number,
    yScale: number,
    yOff: number,
    outExtentPtr: number,
  ): number;
}

/** Instantiated WebAssembly kernel state with cached typed-array views over linear memory. */
export interface WasmKernelState {
  readonly exports: WasmKernelExports;
  /** Ensures at least `byteLength` bytes in linear memory scratch, refreshing cached views on growth. Returns base byte offset or 0 on failure. */
  ensureScratch(byteLength: number): number;
  /** Current `Uint8Array` view over WebAssembly linear memory. Re-read after `ensureScratch`. */
  u8: Uint8Array;
  /** Current `Uint32Array` view over WebAssembly linear memory. Re-read after `ensureScratch`. */
  u32: Uint32Array;
  /** Current `Float32Array` view over WebAssembly linear memory. Re-read after `ensureScratch`. */
  f32: Float32Array;
  /** Current `Float64Array` view over WebAssembly linear memory. Re-read after `ensureScratch`. */
  f64: Float64Array;
}

/** Minimal shape of a Node builtin module accessor when running under Node 22.3+ or compatible runtimes. */
interface BuiltinModuleHost {
  getBuiltinModule?: (id: string) => unknown;
}

interface NodeFsLike {
  readFileSync?: (path: string) => Uint8Array;
}

interface NodeUrlLike {
  fileURLToPath?: (url: URL | string) => string;
}

let enabled = true;
let attemptedAutoLoad = false;
let state: WasmKernelState | undefined;

function wasmApi(): WasmApiLike | undefined {
  return (globalThis as unknown as { WebAssembly?: WasmApiLike }).WebAssembly;
}

function isKernelExports(raw: Record<string, unknown>, api: WasmApiLike): raw is Record<string, unknown> & WasmKernelExports {
  return (
    raw.memory instanceof api.Memory &&
    typeof raw.getScratchBase === "function" &&
    typeof raw.ensureScratch === "function" &&
    typeof raw.encodeStlFacets === "function" &&
    typeof raw.meshBoundsAndFinite === "function" &&
    typeof raw.stretchGreyPixels === "function" &&
    typeof raw.scanXmlSpecial === "function" &&
    typeof raw.scanXmlForbidden === "function" &&
    typeof raw.plotTransformLinear === "function"
  );
}

function createState(instance: WasmInstanceLike, api: WasmApiLike): WasmKernelState | undefined {
  const raw = instance.exports;
  if (!isKernelExports(raw, api)) return undefined;
  let cachedBuffer = raw.memory.buffer;
  const kernelState: WasmKernelState = {
    exports: raw,
    u8: new Uint8Array(cachedBuffer),
    u32: new Uint32Array(cachedBuffer),
    f32: new Float32Array(cachedBuffer),
    f64: new Float64Array(cachedBuffer),
    ensureScratch(byteLength: number): number {
      const base = raw.ensureScratch(byteLength);
      if (base === 0) return 0;
      const current = raw.memory.buffer;
      if (current !== cachedBuffer) {
        cachedBuffer = current;
        kernelState.u8 = new Uint8Array(current);
        kernelState.u32 = new Uint32Array(current);
        kernelState.f32 = new Float32Array(current);
        kernelState.f64 = new Float64Array(current);
      }
      return base;
    },
  };
  return kernelState;
}

function defaultKernelAssetUrl(): URL | undefined {
  try {
    return new URL("../../assets/" + KERNELS_WASM_FILE, import.meta.url);
  } catch {
    return undefined;
  }
}

function readLocalWasmSync(): Uint8Array | undefined {
  if (typeof process === "undefined") return undefined;
  const host = process as unknown as BuiltinModuleHost;
  if (typeof host.getBuiltinModule !== "function") return undefined;
  const url = defaultKernelAssetUrl();
  if (url === undefined || url.protocol !== "file:") return undefined;
  try {
    const fsMod = host.getBuiltinModule("node:fs") as NodeFsLike | undefined;
    const urlMod = host.getBuiltinModule("node:url") as NodeUrlLike | undefined;
    if (typeof fsMod?.readFileSync !== "function" || typeof urlMod?.fileURLToPath !== "function") {
      return undefined;
    }
    return fsMod.readFileSync(urlMod.fileURLToPath(url));
  } catch {
    return undefined;
  }
}

/**
 * Synchronously compiles and instantiates the WebAssembly kernels from raw bytes or a pre-compiled `WebAssembly.Module`.
 * Safe to call in both Node and browser environments. Returns `true` when ready, `false` if WebAssembly SIMD is unsupported or invalid.
 */
export function initWasmKernels(source: Uint8Array | ArrayBuffer | WasmModuleLike): boolean {
  const api = wasmApi();
  if (api === undefined) return false;
  try {
    const mod =
      source instanceof api.Module
        ? source
        : new api.Module(source instanceof Uint8Array ? source : new Uint8Array(source as ArrayBuffer));
    const instance = new api.Instance(mod, {});
    const created = createState(instance, api);
    if (created === undefined) return false;
    state = created;
    attemptedAutoLoad = true;
    return true;
  } catch {
    return false;
  }
}

/**
 * Asynchronously initializes the WebAssembly kernels from supplied bytes, a `WebAssembly.Module`, or the bundled asset on Node.
 * Returns `true` when ready, or `false` when WebAssembly SIMD or the asset is unavailable (callers fall back to pure JS).
 */
export async function initWasmKernelsAsync(
  source?: Uint8Array | ArrayBuffer | WasmModuleLike,
): Promise<boolean> {
  const api = wasmApi();
  if (api === undefined) return false;
  try {
    if (source !== undefined && source instanceof api.Module) {
      const result = await api.instantiate(source, {});
      const instance = "instance" in result ? result.instance : result;
      const created = createState(instance, api);
      if (created === undefined) return false;
      state = created;
      attemptedAutoLoad = true;
      return true;
    }
    let bytes: Uint8Array | ArrayBuffer | undefined = source as Uint8Array | ArrayBuffer | undefined;
    if (bytes === undefined) {
      bytes = readLocalWasmSync();
    }
    if (bytes === undefined && typeof process !== "undefined") {
      const url = defaultKernelAssetUrl();
      if (url !== undefined && url.protocol === "file:") {
        const fsPromisesName = "node:fs/promises";
        const urlModuleName = "node:url";
        const fsPromises = (await import(/* @vite-ignore */ fsPromisesName)) as {
          readFile: (path: string) => Promise<Uint8Array>;
        };
        const urlMod = (await import(/* @vite-ignore */ urlModuleName)) as {
          fileURLToPath: (u: URL) => string;
        };
        bytes = await fsPromises.readFile(urlMod.fileURLToPath(url));
      }
    }
    if (bytes === undefined) return false;
    const buffer = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const result = await api.instantiate(buffer, {});
    const instance = "instance" in result ? result.instance : result;
    const created = createState(instance, api);
    if (created === undefined) return false;
    state = created;
    attemptedAutoLoad = true;
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns the active WebAssembly kernel state, attempting a one-time lazy synchronous load on Node-compatible runtimes.
 * Returns `undefined` when disabled, unavailable, or running in a browser before `initWasmKernels` is called.
 */
export function getWasmKernels(): WasmKernelState | undefined {
  if (!enabled) return undefined;
  if (state !== undefined) return state;
  if (attemptedAutoLoad) return undefined;
  attemptedAutoLoad = true;
  const bytes = readLocalWasmSync();
  if (bytes === undefined) return undefined;
  initWasmKernels(bytes);
  return state;
}

/** Returns `true` when the WebAssembly SIMD kernels are enabled and instantiated (attempting lazy load if needed). */
export function isWasmKernelsAvailable(): boolean {
  return getWasmKernels() !== undefined;
}

/** Enables or disables WebAssembly kernel dispatch. When disabled, every wrapper uses its optimized pure-JS fallback. */
export function setWasmKernelsEnabled(value: boolean): void {
  enabled = value;
}

/** Clears the cached WebAssembly instance and auto-load flag. Intended for tests and explicit re-initialization. */
export function resetWasmKernels(): void {
  state = undefined;
  attemptedAutoLoad = false;
  enabled = true;
}

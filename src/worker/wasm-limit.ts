/**
 * The WebAssembly memory bound of a render worker. The heap limit of a worker (`resourceLimits`) does not count
 * WebAssembly memory, so a module could grow the process past `maxMemoryMb`. The bound wraps
 * `WebAssembly.Memory.prototype.grow`: a growth that takes the sum of the WebAssembly memories of the worker past the
 * limit throws a RangeError and sets the flag. The Emscripten modules (Graphviz, manifold, occt-import-js) grow through
 * this method. The TeX engine has a fixed memory. resvg grows inside its module, so its pixel buffer check bounds it.
 */
export interface WasmLimit {
  /** The limit in megabytes. */
  readonly limitMb: number;
  /** True when the bound refused a growth. */
  tripped(): boolean;
  /** Current total byte length of all tracked WebAssembly memories in this worker. */
  bytes(): number;
}

/** The part of a WebAssembly memory that the bound reads. The build has no WebAssembly types, as in src/tex/wasm.ts. */
interface GrowableMemory {
  readonly buffer: { readonly byteLength: number };
}

/** The prototype of `WebAssembly.Memory`, with the method that the bound wraps. */
interface MemoryPrototype {
  grow(this: GrowableMemory, delta: number): number;
}

/** Installs the bound in this worker. Call it once, before any backend module loads. */
export function installWasmLimit(limitMb: number): WasmLimit {
  const limitBytes = limitMb * 2 ** 20;
  const memories = new Set<GrowableMemory>();
  const proto = (globalThis as unknown as { WebAssembly: { Memory: { prototype: MemoryPrototype } } }).WebAssembly.Memory.prototype;
  const grow = proto.grow;
  let refused = false;
  proto.grow = function (this: GrowableMemory, delta: number): number {
    memories.add(this);
    let total = delta * 65536;
    for (const memory of memories) total += memory.buffer.byteLength;
    if (total > limitBytes) {
      refused = true;
      throw new RangeError(`WebAssembly memory over the limit of ${limitMb} MB`);
    }
    return grow.call(this, delta);
  };
  return {
    limitMb,
    tripped: () => refused,
    bytes: () => {
      let total = 0;
      for (const memory of memories) total += memory.buffer.byteLength;
      return total;
    },
  };
}

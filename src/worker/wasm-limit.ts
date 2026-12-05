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
}

/** Installs the bound in this worker. Call it once, before any backend module loads. */
export function installWasmLimit(limitMb: number): WasmLimit {
  const limitBytes = limitMb * 2 ** 20;
  const memories = new Set<WebAssembly.Memory>();
  const grow = WebAssembly.Memory.prototype.grow;
  let refused = false;
  WebAssembly.Memory.prototype.grow = function (this: WebAssembly.Memory, delta: number): number {
    memories.add(this);
    let total = delta * 65536;
    for (const memory of memories) total += memory.buffer.byteLength;
    if (total > limitBytes) {
      refused = true;
      throw new RangeError(`WebAssembly memory over the limit of ${limitMb} MB`);
    }
    return grow.call(this, delta);
  };
  return { limitMb, tripped: () => refused };
}

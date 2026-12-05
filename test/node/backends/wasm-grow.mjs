// Test-only backend: grows one WebAssembly memory in steps of 16 MB up to the megabytes that the source names, as an
// Emscripten module does. A refused growth ends the module with an ExitStatus object, as the Emscripten runtime does.
const STEP_PAGES = 256;
export function render(request) {
  const target = Number(request.source);
  const memory = new WebAssembly.Memory({ initial: 0 });
  while (memory.buffer.byteLength / 2 ** 20 < target) {
    try {
      memory.grow(STEP_PAGES);
    } catch {
      throw { name: "ExitStatus", message: "Program terminated with exit(1)", status: 1 };
    }
  }
  return { bytes: new TextEncoder().encode(String(memory.buffer.byteLength)) };
}

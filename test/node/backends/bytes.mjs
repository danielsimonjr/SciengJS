// A backend for the Node worker tests. It reports how a byte source reaches the worker: the size of the view, its offset,
// the size and the kind of its buffer, and its bytes. A render returns the report as JSON bytes. A check returns it as the
// message of an info diagnostic.
function report(source) {
  if (typeof source === "string") return JSON.stringify({ kind: "text" });
  const shared = source.buffer instanceof SharedArrayBuffer;
  return JSON.stringify({ kind: "bytes", length: source.byteLength, offset: source.byteOffset, buffer: source.buffer.byteLength, shared, bytes: [...source] });
}

export function render(request) {
  return { bytes: new TextEncoder().encode(report(request.source)), warnings: [] };
}

export function check(request) {
  return { bytes: new Uint8Array(0), diagnostics: [{ code: "I_NO_CHECK", severity: "info", message: report(request.source) }] };
}

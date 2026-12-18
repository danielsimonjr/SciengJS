// Test-only backend. It reports how a byte source reaches the worker: the size of the view, its offset, the size and the
// kind of its buffer, and its bytes. A render returns the report as JSON bytes, and a check returns it as an info message.
import type { Diagnostic } from "../../../src/diagnostics.ts";

/** The facts of the source that the worker got. */
function report(source: string | Uint8Array): string {
  if (typeof source === "string") return JSON.stringify({ kind: "text" });
  const shared = typeof SharedArrayBuffer !== "undefined" && source.buffer instanceof SharedArrayBuffer;
  return JSON.stringify({ kind: "bytes", length: source.byteLength, offset: source.byteOffset, buffer: source.buffer.byteLength, shared, bytes: [...source] });
}

export function render(request: { source: string | Uint8Array }): { bytes: Uint8Array; warnings: string[] } {
  return { bytes: new TextEncoder().encode(report(request.source)), warnings: [] };
}

export function check(request: { source: string | Uint8Array }): { bytes: Uint8Array; diagnostics: Diagnostic[] } {
  return { bytes: new Uint8Array(0), diagnostics: [{ code: "I_NO_CHECK", severity: "info", message: report(request.source) }] };
}

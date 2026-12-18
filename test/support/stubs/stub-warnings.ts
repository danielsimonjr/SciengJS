// Test-only backend. The source is a whole number n. A render gives n warnings. A check gives two errors, then n
// warnings, then one info diagnostic, so that a test sees which diagnostics the cap of the warnings keeps.
import type { Diagnostic } from "../../../src/diagnostics.ts";

/** The n warning texts of a source. */
function texts(source: string | Uint8Array): string[] {
  const count = Number(typeof source === "string" ? source : 0);
  return Array.from({ length: count }, (_, i) => `line ${i + 3}: warning ${i + 1}`);
}

export function render(request: { source: string | Uint8Array }): { bytes: Uint8Array; warnings: string[] } {
  return { bytes: new Uint8Array([1]), warnings: texts(request.source) };
}

export function check(request: { source: string | Uint8Array }): { bytes: Uint8Array; diagnostics: Diagnostic[] } {
  return {
    bytes: new Uint8Array(0),
    diagnostics: [
      { code: "E_INPUT", severity: "error", message: "line 1: the first fault", line: 1 },
      { code: "E_INPUT", severity: "error", message: "line 2: the second fault", line: 2 },
      ...texts(request.source).map((message, i): Diagnostic => ({ code: "W_STAGE", severity: "warning", message, line: i + 3 })),
      { code: "I_NO_CHECK", severity: "info", message: "a note after the warnings" },
    ],
  };
}

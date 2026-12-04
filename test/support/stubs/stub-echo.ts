// Test-only backend. It returns the source as UTF-8 bytes, so a test sees what the engine passes to a stage.
export function render(request: { source: string | Uint8Array }): { bytes: Uint8Array; warnings: string[] } {
  const bytes = typeof request.source === "string" ? new TextEncoder().encode(request.source) : request.source;
  return { bytes, warnings: [] };
}

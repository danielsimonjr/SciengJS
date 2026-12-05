// Test-only backend. It runs the real Mermaid backend inside the worker and reports what the worker holds afterwards.
// The names of Object.prototype are read at the load of this module, before any render.
import { render as renderMermaid } from "../../../src/mermaid/backend-svg.ts";
import type { BackendOutput, WorkerJob } from "../../../src/worker/protocol.ts";

const BEFORE = new Set(Object.getOwnPropertyNames(Object.prototype));

export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  let outcome = "rendered";
  try {
    await renderMermaid(request);
  } catch (err) {
    outcome = (err as { code?: string }).code ?? "error";
  }
  const report = {
    outcome,
    objectPrototype: Object.getOwnPropertyNames(Object.prototype).filter((name) => !BEFORE.has(name)),
    rank: typeof ({} as Record<string, unknown>).rank,
  };
  return { bytes: new TextEncoder().encode(JSON.stringify(report)), warnings: [] };
}

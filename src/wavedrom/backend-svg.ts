import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { renderWavedromSvg } from "./render.ts";

/** Renders one WaveJSON source to SVG. The worker calls this function for the wavedrom:svg pair. The pair takes no option. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const result = renderWavedromSvg(sourceText(request.source));
  return { bytes: new TextEncoder().encode(result.svg), warnings: result.warnings };
}

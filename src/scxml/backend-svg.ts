import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { sourceText } from "../graph/text.ts";
import { renderScxmlSvg } from "./render.ts";

/** Renders one SCXML source to SVG through the graph stage. The worker calls this function for the scxml:svg pair. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const result = await renderScxmlSvg(sourceText(request.source));
  return { bytes: new TextEncoder().encode(result.svg), warnings: result.warnings };
}

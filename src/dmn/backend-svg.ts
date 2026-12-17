import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { sourceText } from "../graph/text.ts";
import { renderDmnSvg } from "./render.ts";

/** Renders one DMN source to SVG: a decision table or the requirements diagram. The worker calls this function for the dmn:svg pair. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const result = await renderDmnSvg(sourceText(request.source), request.options);
  return { bytes: new TextEncoder().encode(result.svg), warnings: result.warnings };
}

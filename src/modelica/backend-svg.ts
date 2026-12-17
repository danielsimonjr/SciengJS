import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { sourceText } from "../graph/text.ts";
import { renderModelicaSvg } from "./render.ts";

/** Renders one Modelica source to SVG through the graph stage. The worker calls this function for the modelica:svg pair. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const result = await renderModelicaSvg(sourceText(request.source), request.options);
  return { bytes: new TextEncoder().encode(result.svg), warnings: result.warnings };
}

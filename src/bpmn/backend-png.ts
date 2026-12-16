import { renderSvgStageToPng } from "../graph/backend-png.ts";
import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { renderBpmnSvg } from "./render.ts";

/**
 * Renders one BPMN source to PNG: the SVG of the process, then the raster stage. The option scale multiplies the pixel
 * size. The worker calls this function for the bpmn:png pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  return renderSvgStageToPng(request, () => renderBpmnSvg(sourceText(request.source)));
}

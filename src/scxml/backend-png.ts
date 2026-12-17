import { renderSvgStageToPng } from "../graph/backend-png.ts";
import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { renderScxmlSvg } from "./render.ts";

/**
 * Renders one SCXML source to PNG: the SVG of the chart, then the raster stage. The option scale multiplies the pixel
 * size. The worker calls this function for the scxml:png pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  return renderSvgStageToPng(request, () => renderScxmlSvg(sourceText(request.source)));
}

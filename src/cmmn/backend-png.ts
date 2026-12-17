import { renderSvgStageToPng } from "../graph/backend-png.ts";
import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { renderCmmnSvg } from "./render.ts";

/**
 * Renders one CMMN source to PNG: the SVG of the case, then the raster stage. The option scale multiplies the pixel
 * size. The worker calls this function for the cmmn:png pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  return renderSvgStageToPng(request, () => renderCmmnSvg(sourceText(request.source)));
}

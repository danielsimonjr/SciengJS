import { renderSvgStageToPng } from "../graph/backend-png.ts";
import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { renderTikzSvg } from "./stage.ts";

/**
 * Renders one tikz source to PNG: the SVG of the tex stage, then the raster stage. The option scale multiplies the pixel
 * size. The worker calls this function for the tikz:png pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  return renderSvgStageToPng(request, (options) => renderTikzSvg(sourceText(request.source), options, request.settings));
}

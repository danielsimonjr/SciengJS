import { renderSvgStageToPng } from "../graph/backend-png.ts";
import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { renderDmnSvg } from "./render.ts";

/**
 * Renders one DMN source to PNG: the SVG of the view, then the raster stage. The option scale multiplies the pixel
 * size, and the raster stage limits the pixels of the image. The worker calls this function for the dmn:png pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  return renderSvgStageToPng(request, (options) => renderDmnSvg(sourceText(request.source), options));
}

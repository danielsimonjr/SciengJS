import { renderSvgStageToPng } from "../graph/backend-png.ts";
import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { renderModelicaSvg } from "./render.ts";

/**
 * Renders one Modelica source to PNG: the SVG of the view, then the raster stage. The option scale multiplies the pixel
 * size. The worker calls this function for the modelica:png pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  return renderSvgStageToPng(request, (options) => renderModelicaSvg(sourceText(request.source), options));
}

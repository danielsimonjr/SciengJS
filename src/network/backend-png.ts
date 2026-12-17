import { renderSvgStageToPng } from "../graph/backend-png.ts";
import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { networkFormat, renderNetworkSvg } from "./render.ts";

/**
 * Renders one GraphML or GEXF source to PNG: the SVG of the graph, then the raster stage. The option scale multiplies
 * the pixel size. The worker calls this function for the graphml:png and gexf:png pairs.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  return renderSvgStageToPng(request, (options) => renderNetworkSvg(networkFormat(request.type), sourceText(request.source), options));
}

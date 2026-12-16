import { readScale, svgDocumentToPng } from "../graph/backend-png.ts";
import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readVcdOptions, renderVcdSvg } from "./render.ts";

/**
 * Renders one VCD source to PNG: the SVG of the window, then the raster stage at the option scale. The raster stage
 * limits the pixels of the image. The worker calls this function for the vcd:png pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const scale = readScale(request.options);
  const result = renderVcdSvg(sourceText(request.source), readVcdOptions(request.options));
  const png = await svgDocumentToPng(result.svg, request, scale);
  return { bytes: png.bytes, warnings: [...result.warnings, ...(png.warnings ?? [])] };
}

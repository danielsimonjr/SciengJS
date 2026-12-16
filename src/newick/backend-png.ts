import { readScale, svgDocumentToPng } from "../graph/backend-png.ts";
import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readNewickLayout, renderNewickSvg } from "./render.ts";

/**
 * Renders one Newick source to PNG: the SVG of the tree, then the raster stage at the option scale. The raster stage
 * limits the pixels of the image. The worker calls this function for the newick:png pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const scale = readScale(request.options);
  const result = renderNewickSvg(sourceText(request.source), readNewickLayout(request.options));
  const png = await svgDocumentToPng(result.svg, request, scale);
  return { bytes: png.bytes, warnings: [...result.warnings, ...(png.warnings ?? [])] };
}

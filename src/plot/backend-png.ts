import { readScale, svgDocumentToPng } from "../graph/backend-png.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { plotToSvg } from "./plotter.ts";
import { plotInput } from "./backend-svg.ts";

/** Renders plot, csv, tsv, touchstone or jcamp to png: the SVG of the figure, then the PNG of that SVG at the option scale. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const { source, lenient, warnings } = plotInput(request, ["lenient", "scale"], ["scale"]);
  const scale = readScale(request.options);
  const result = plotToSvg(source, { lenient });
  const png = await svgDocumentToPng(result.svg, request, scale);
  return { bytes: png.bytes, warnings: [...warnings, ...result.warnings, ...(png.warnings ?? [])] };
}

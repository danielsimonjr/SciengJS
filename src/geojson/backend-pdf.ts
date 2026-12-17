import { sourceText } from "../graph/text.ts";
import { drawSvgToPdf } from "../mermaid/browser.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readMapOptions, renderGeoJsonSvg } from "./render.ts";

/**
 * Renders one GeoJSON source to pdf: the SVG of the map, then the pdf of that SVG in the browser stage. The page has
 * the size of the options `width` and `height`. Their limit is below the limit of a pdf page, so no size check runs.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const result = renderGeoJsonSvg(sourceText(request.source), readMapOptions(request.options), request.type);
  const draw = await drawSvgToPdf(result.svg, request.settings);
  return { bytes: draw.bytes, warnings: [...result.warnings, ...draw.warnings] };
}

import { sourceText } from "../graph/text.ts";
import { drawSvgToPdf } from "../mermaid/browser.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readDxfPage, renderDxfSvg } from "./render.ts";

/**
 * Renders one DXF source to pdf: the SVG of the drawing, then the pdf of that SVG in the browser stage. The page has
 * the size of the drawing. The limit of the options keeps each side below the page limit of the browser stage.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const result = renderDxfSvg(sourceText(request.source), readDxfPage(request.options));
  const draw = await drawSvgToPdf(result.svg, request.settings);
  return { bytes: draw.bytes, warnings: [...result.warnings, ...draw.warnings] };
}

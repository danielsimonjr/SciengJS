import { drawSvgToPdf } from "../mermaid/browser.ts";
import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { renderCmmnSvg } from "./render.ts";

/** Renders one CMMN source to pdf: the SVG of the case, then the pdf of that SVG in the browser stage. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const svg = await renderCmmnSvg(sourceText(request.source));
  const draw = await drawSvgToPdf(svg.svg, request.settings);
  return { bytes: draw.bytes, warnings: [...svg.warnings, ...draw.warnings] };
}

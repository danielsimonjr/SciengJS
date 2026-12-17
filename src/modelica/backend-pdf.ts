import { drawSvgToPdf } from "../mermaid/browser.ts";
import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { renderModelicaSvg } from "./render.ts";

/** Renders one Modelica source to pdf: the SVG of the view, then the pdf of that SVG in the browser stage. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const svg = await renderModelicaSvg(sourceText(request.source), request.options);
  const draw = await drawSvgToPdf(svg.svg, request.settings);
  return { bytes: draw.bytes, warnings: [...svg.warnings, ...draw.warnings] };
}

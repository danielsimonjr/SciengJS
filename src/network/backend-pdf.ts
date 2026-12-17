import { drawSvgToPdf } from "../mermaid/browser.ts";
import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { networkFormat, renderNetworkSvg } from "./render.ts";

/** Renders one GraphML or GEXF source to pdf: the SVG of the graph, then the pdf of that SVG in the browser stage. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const svg = await renderNetworkSvg(networkFormat(request.type), sourceText(request.source), request.options);
  const draw = await drawSvgToPdf(svg.svg, request.settings);
  return { bytes: draw.bytes, warnings: [...svg.warnings, ...draw.warnings] };
}

import { MAX_SIDE } from "../browser/input.ts";
import { RenderError } from "../errors.ts";
import { drawSvgToPdf } from "../mermaid/browser.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { plotInput } from "./backend-svg.ts";
import { plotToSvg } from "./plotter.ts";

/**
 * Renders plot, csv, tsv, touchstone or jcamp to pdf: the SVG of the figure, then the pdf of that SVG in the browser stage. The page has the size of
 * the figure, so the pdf holds one page of vector paths and text. The only option is lenient. A figure side over
 * MAX_SIDE CSS pixels rejects with E_LIMIT before the browser starts: the browser prints a page of that size with no cause.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const { source, lenient, warnings } = plotInput(request, ["lenient"]);
  const plot = plotToSvg(source, { lenient });
  if (plot.width > MAX_SIDE || plot.height > MAX_SIDE) {
    throw new RenderError(
      "E_LIMIT",
      `the pdf page of a figure is at most ${MAX_SIDE} CSS pixels on each side; this figure has width ${plot.width} and height ${plot.height}`,
      { limit: "unregistered" },
    );
  }
  const draw = await drawSvgToPdf(plot.svg, request.settings);
  return { bytes: draw.bytes, warnings: [...warnings, ...plot.warnings, ...draw.warnings] };
}

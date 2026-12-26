import { MAX_SIDE } from "../browser/input.ts";
import { RenderError } from "../errors.ts";
import { sourceText } from "../graph/text.ts";
import { drawSvgToPdf } from "../mermaid/browser.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { renderDmnSvg } from "./render.ts";

/**
 * Renders one DMN source to pdf: the SVG of the view, then the pdf of that SVG in the browser stage. The page of a
 * decision table has the size of the table. A side over MAX_SIDE CSS pixels rejects with E_LIMIT before the browser starts.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const result = await renderDmnSvg(sourceText(request.source), request.options);
  if (result.width !== undefined && result.height !== undefined && (result.width > MAX_SIDE || result.height > MAX_SIDE)) {
    throw new RenderError(
      "E_LIMIT",
      `the pdf page of a decision table is at most ${MAX_SIDE} CSS pixels on each side; this table has width ${result.width} and height ${result.height}`,
      { limit: "unregistered" },
    );
  }
  const draw = await drawSvgToPdf(result.svg, request.settings);
  return { bytes: draw.bytes, warnings: [...result.warnings, ...draw.warnings] };
}

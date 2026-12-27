import { MAX_SIDE } from "../browser/input.ts";
import { RenderError } from "../errors.ts";
import { sourceText } from "../graph/text.ts";
import { drawSvgToPdf } from "../mermaid/browser.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readNewickLayout, renderNewickSvg } from "./render.ts";

/**
 * Renders one Newick source to pdf: the SVG of the tree, then the pdf of that SVG in the browser stage. The page has
 * the size of the drawing. A side over MAX_SIDE CSS pixels rejects with E_LIMIT before the browser starts.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const result = renderNewickSvg(sourceText(request.source), readNewickLayout(request.options));
  if (result.width > MAX_SIDE || result.height > MAX_SIDE) {
    throw new RenderError(
      "E_LIMIT",
      `the pdf page of a tree is at most ${MAX_SIDE} CSS pixels on each side; this drawing has width ${result.width} and height ${result.height}`,
      { limit: "unregistered" },
    );
  }
  const draw = await drawSvgToPdf(result.svg, request.settings);
  return { bytes: draw.bytes, warnings: [...result.warnings, ...draw.warnings] };
}

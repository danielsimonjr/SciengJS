import { MAX_SIDE } from "../browser/input.ts";
import { RenderError } from "../errors.ts";
import { sourceText } from "../graph/text.ts";
import { drawSvgToPdf } from "../mermaid/browser.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { renderWavedromSvg } from "./render.ts";

/**
 * Renders one WaveJSON source to pdf: the SVG of the diagram, then the pdf of that SVG in the browser stage. The page
 * has the size of the diagram. A side over MAX_SIDE CSS pixels rejects with E_LIMIT before the browser starts.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const result = renderWavedromSvg(sourceText(request.source));
  if (result.width > MAX_SIDE || result.height > MAX_SIDE) {
    throw new RenderError(
      "E_LIMIT",
      `the pdf page of a timing diagram is at most ${MAX_SIDE} CSS pixels on each side; this diagram has width ${result.width} and height ${result.height}`,
    );
  }
  const draw = await drawSvgToPdf(result.svg, request.settings);
  return { bytes: draw.bytes, warnings: [...result.warnings, ...draw.warnings] };
}

import { MAX_SIDE } from "../browser/input.ts";
import { RenderError } from "../errors.ts";
import { sourceText } from "../graph/text.ts";
import { drawSvgToPdf, type BrowserSettings } from "../mermaid/browser.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { renderWavedromSvg, type WavedromSvg } from "./render.ts";

/**
 * Prints the SVG of one timing diagram to pdf in the browser stage. The page has the size of the diagram. A side over
 * MAX_SIDE CSS pixels rejects with E_LIMIT before the browser starts. The warnings of the diagram come first.
 */
export async function timingDiagramToPdf(result: WavedromSvg, settings: BrowserSettings): Promise<BackendOutput> {
  if (result.width > MAX_SIDE || result.height > MAX_SIDE) {
    throw new RenderError(
      "E_LIMIT",
      `the pdf page of a timing diagram is at most ${MAX_SIDE} CSS pixels on each side; this diagram has width ${result.width} and height ${result.height}`,
      { limit: "unregistered" },
    );
  }
  const draw = await drawSvgToPdf(result.svg, settings);
  return { bytes: draw.bytes, warnings: [...result.warnings, ...draw.warnings] };
}

/**
 * Renders one WaveJSON source to pdf: the SVG of the diagram, then the pdf of that SVG in the browser stage. The page
 * has the size of the diagram. A side over MAX_SIDE CSS pixels rejects with E_LIMIT before the browser starts.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  return timingDiagramToPdf(renderWavedromSvg(sourceText(request.source)), request.settings);
}

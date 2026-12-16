import { sourceText } from "../graph/text.ts";
import { timingDiagramToPdf } from "../wavedrom/backend-pdf.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readVcdOptions, renderVcdSvg } from "./render.ts";

/**
 * Renders one VCD source to pdf: the SVG of the window, then the pdf of that SVG in the browser stage. The page has
 * the size of the diagram. A side over the page limit rejects with E_LIMIT before the browser starts.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  return timingDiagramToPdf(renderVcdSvg(sourceText(request.source), readVcdOptions(request.options)), request.settings);
}

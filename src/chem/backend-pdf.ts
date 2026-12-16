import { drawSvgToPdf } from "../mermaid/browser.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { drawRequest } from "./backend-svg.ts";

/**
 * Renders smiles, mol or sdf to pdf: the SVG of the structure, then the pdf of that SVG in the browser stage. The page has
 * the size of the cropped drawing. Only sdf takes options.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const drawing = await drawRequest(request);
  const draw = await drawSvgToPdf(drawing.svg, request.settings);
  return { bytes: draw.bytes, warnings: [...drawing.warnings, ...draw.warnings] };
}

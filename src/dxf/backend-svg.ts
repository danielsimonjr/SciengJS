import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readDxfPage, renderDxfSvg } from "./render.ts";

/** Renders one DXF source to SVG, with the options width, height and layers. The worker calls this function for the dxf:svg pair. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const result = renderDxfSvg(sourceText(request.source), readDxfPage(request.options));
  return { bytes: new TextEncoder().encode(result.svg), warnings: result.warnings };
}

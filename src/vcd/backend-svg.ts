import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readVcdOptions, renderVcdSvg } from "./render.ts";

/** Renders one VCD source to SVG, with the options of the window. The worker calls this function for the vcd:svg pair. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const result = renderVcdSvg(sourceText(request.source), readVcdOptions(request.options));
  return { bytes: new TextEncoder().encode(result.svg), warnings: result.warnings };
}

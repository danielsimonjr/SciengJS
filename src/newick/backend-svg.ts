import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readNewickLayout, renderNewickSvg } from "./render.ts";

/** Renders one Newick source to SVG, with the option layout. The worker calls this function for the newick:svg pair. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const result = renderNewickSvg(sourceText(request.source), readNewickLayout(request.options));
  return { bytes: new TextEncoder().encode(result.svg), warnings: result.warnings };
}

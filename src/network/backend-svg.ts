import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { sourceText } from "../graph/text.ts";
import { networkFormat, renderNetworkSvg } from "./render.ts";

/** Renders one GraphML or GEXF source to SVG through the graph stage. The worker calls this function for the graphml:svg and gexf:svg pairs. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const result = await renderNetworkSvg(networkFormat(request.type), sourceText(request.source), request.options);
  return { bytes: new TextEncoder().encode(result.svg), warnings: result.warnings };
}

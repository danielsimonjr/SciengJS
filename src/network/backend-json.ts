import { sourceText } from "../graph/text.ts";
import { joinWarnings, writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { selectLabel } from "./labels.ts";
import { readNetworkOptions } from "./options.ts";
import { networkFormat, readNetwork } from "./render.ts";
import { networkToGraph } from "./structure.ts";

/**
 * Renders one GraphML or GEXF source to json: the graph schema. The output takes the option label only, and no limit
 * of a layout engine applies. The worker calls this function for the graphml:json and gexf:json pairs.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const options = readNetworkOptions(request.options, false);
  const graph = readNetwork(networkFormat(request.type), sourceText(request.source));
  const structure = networkToGraph(graph, selectLabel(graph, options.label));
  if (options.label !== undefined) structure.label = options.label;
  const out = writeStructure(structure, request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: joinWarnings(graph.warnings, out.warnings) };
}

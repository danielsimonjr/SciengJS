import { sourceText } from "../graph/text.ts";
import { joinWarnings, writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readScxml } from "./model.ts";
import { scxmlToGraph } from "./structure.ts";

/**
 * Renders one SCXML source to json: the graph schema, with the states, the initial nodes, the transitions and the
 * groups of the compound states. The backend starts no layout. The worker calls this function for the scxml:json pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const model = readScxml(sourceText(request.source));
  const out = writeStructure(scxmlToGraph(model), request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: joinWarnings(model.warnings, out.warnings) };
}

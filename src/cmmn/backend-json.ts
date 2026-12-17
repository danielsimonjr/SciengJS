import { sourceText } from "../graph/text.ts";
import { joinWarnings, writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readCmmn } from "./model.ts";
import { cmmnToGraph } from "./structure.ts";

/**
 * Renders one CMMN source to json: the graph schema, with the items, the arrows of the sentries and the
 * groups of the stages. The backend starts no layout. The worker calls this function for the cmmn:json pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const model = readCmmn(sourceText(request.source));
  const out = writeStructure(cmmnToGraph(model), request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: joinWarnings(model.warnings, out.warnings) };
}

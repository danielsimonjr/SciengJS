import { sourceText } from "../graph/text.ts";
import { joinWarnings, writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readDmn } from "./model.ts";
import { readDmnDataOptions, selectDmnDecision } from "./render.ts";
import { dmnToStructure } from "./structure.ts";

/**
 * Renders one DMN source to json: the `decision` schema of the structure output. The output runs no layout and loads
 * no graph engine. The option `decision` limits the tables to one decision. The worker calls this function for the
 * dmn:json pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const options = readDmnDataOptions(request.options, "json");
  const model = readDmn(sourceText(request.source));
  const decision = options.decision === undefined ? undefined : selectDmnDecision(model, options);
  const out = writeStructure(dmnToStructure(model, decision), request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: joinWarnings(model.warnings, out.warnings) };
}

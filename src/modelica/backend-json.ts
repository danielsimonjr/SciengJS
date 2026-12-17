import { sourceText } from "../graph/text.ts";
import { joinWarnings, writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { parseModelica } from "./parse.ts";
import { modelicaToGraph, readModelicaOptions } from "./structure.ts";

/**
 * Renders one Modelica source to json: the graph schema, with the graph of the selected view. The options are those
 * of the drawing: class, view and layout. The backend starts no layout. The worker calls this function for the
 * modelica:json pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const options = readModelicaOptions(request.options);
  const model = parseModelica(sourceText(request.source));
  const view = modelicaToGraph(model, options);
  const out = writeStructure(view.graph, request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: joinWarnings([...model.warnings, ...view.warnings], out.warnings) };
}

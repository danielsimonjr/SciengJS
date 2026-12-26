import { sourceText } from "../graph/text.ts";
import { numberedSkips } from "../diagnostics.ts";
import { joinWarnings, writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { parseSysml } from "./parse.ts";
import { sysmlToGraph } from "./structure.ts";
import { readSysmlOptions } from "./views.ts";

/**
 * Renders one SysML source to json: the graph schema, with the graph of the selected view. The options are those of
 * the drawing: view, root and lenient. The worker calls this function for the sysml:json pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const options = readSysmlOptions(request.options);
  const model = parseSysml(sourceText(request.source), options.lenient);
  const structure = sysmlToGraph(model, options);
  if (request.options.lenient !== undefined) structure.lenient = options.lenient;
  const out = writeStructure(structure, request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: joinWarnings(numberedSkips(model.warnings), out.warnings) };
}

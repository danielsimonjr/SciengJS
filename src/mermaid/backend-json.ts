import { sourceText } from "../graph/text.ts";
import { numberedSkips } from "../diagnostics.ts";
import { joinWarnings, writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { mermaidStructure } from "./structure.ts";

/**
 * Renders one Mermaid source to json: the graph schema for a class or state diagram, and the sequence schema for a
 * sequence diagram. The backend starts no browser. The worker calls this function for the mermaid:json pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const result = mermaidStructure(sourceText(request.source), request.options);
  if (request.options.lenient !== undefined) result.structure.lenient = request.options.lenient === true;
  const out = writeStructure(result.structure, request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: joinWarnings(numberedSkips(result.warnings), out.warnings) };
}

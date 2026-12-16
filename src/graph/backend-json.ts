import { RenderError } from "../errors.ts";
import { joinWarnings, writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { dotToGraph } from "./dot.ts";
import { sourceText } from "./text.ts";

/**
 * Renders dot to json: the graph schema of the structure output. The backend takes no options, so any option is an
 * input error. The worker calls this function for the dot:json pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const names = Object.keys(request.options);
  if (names.length > 0) {
    throw new RenderError("E_INPUT", `dot to json takes no options; got ${names.join(", ")}`);
  }
  const result = await dotToGraph(sourceText(request.source));
  const out = writeStructure(result.graph, request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: joinWarnings(result.warnings, out.warnings) };
}

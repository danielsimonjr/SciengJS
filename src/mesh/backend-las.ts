import { RenderError } from "../errors.ts";
import { STRUCTURE_VERSION } from "../structure/types.ts";
import { writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { lasHeader } from "./las.ts";

/** Writes the LAS header without loading any points. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  if (Object.keys(request.options).length) throw new RenderError("E_INPUT", "las to json takes no options");
  return writeStructure({ schema: "las", version: STRUCTURE_VERSION, source: "las", ...lasHeader(request.source) }, request.settings.maxMemoryMb);
}

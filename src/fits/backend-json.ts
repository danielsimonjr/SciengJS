import { RenderError } from "../errors.ts";
import { joinWarnings, writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readFits } from "./reader.ts";
import { fitsBytes } from "./source.ts";
import { fitsStructure } from "./structure.ts";

/**
 * Renders a FITS file to json: the `fits` schema of the structure output, with the cards and the shape of each unit.
 * The backend reads no data value and takes no options. The worker calls this function for the fits:json pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const names = Object.keys(request.options);
  if (names.length > 0) throw new RenderError("E_INPUT", `fits to json takes no options; got ${names.join(", ")}`);
  const file = readFits(fitsBytes(request.source));
  const out = writeStructure(fitsStructure(file), request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: joinWarnings(file.warnings, out.warnings) };
}

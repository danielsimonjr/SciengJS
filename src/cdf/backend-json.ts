import { RenderError } from "../errors.ts";
import { joinWarnings, writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readCdf } from "./records.ts";
import { cdfBytes } from "./source.ts";
import { cdfStructure } from "./structure.ts";

/**
 * Renders a CDF file to json: the `cdf` schema of the structure output, with each variable and each attribute.
 * The backend reads no value of a variable and takes no options. The worker calls this function for the cdf:json pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const names = Object.keys(request.options);
  if (names.length > 0) throw new RenderError("E_INPUT", `cdf to json takes no options; got ${names.join(", ")}`);
  const file = readCdf(cdfBytes(request.source));
  const out = writeStructure(cdfStructure(file), request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: joinWarnings(file.warnings, out.warnings) };
}

import { sourceText } from "../graph/text.ts";
import { joinWarnings, writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readVcd } from "./reader.ts";
import { readVcdOptions } from "./render.ts";
import { sampleVcd } from "./sample.ts";
import { vcdToStructure } from "./structure.ts";

/**
 * Renders one VCD source to json: the waveform schema, with the scopes, the variables and the sample of the window.
 * The options are those of the drawing, and the warnings are the same. The worker calls this function for the
 * vcd:json pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const options = readVcdOptions(request.options);
  const dump = readVcd(sourceText(request.source), options);
  const sample = sampleVcd(dump);
  const out = writeStructure(vcdToStructure(dump, sample, options.signals), request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: joinWarnings(sample.warnings, out.warnings) };
}

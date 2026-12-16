import { STRUCTURE_VERSION, type WaveformStructure } from "../structure/types.ts";
import type { VcdDump } from "./reader.ts";
import { waveText, type VcdSample } from "./sample.ts";

/**
 * Gives a dump and its sample as the waveform schema of the structure output: the timescale, the flat scope list,
 * the variables, the window and the wave text of each selected signal.
 */
export function vcdToStructure(dump: VcdDump, sample: VcdSample): WaveformStructure {
  return {
    schema: "waveform",
    version: STRUCTURE_VERSION,
    source: "vcd",
    ...(dump.timescale === undefined ? {} : { timescale: dump.timescale }),
    start: dump.start,
    end: dump.end,
    scopes: dump.scopes,
    variables: dump.variables,
    window: dump.window,
    signals: sample.rows.map((row) => ({ name: row.name, path: row.path, size: row.size, ...waveText(row) })),
  };
}

import { RenderError } from "../errors.ts";
import type { RenderOptions } from "../types.ts";
import { renderWaveDiagramSvg, type WavedromSvg } from "../wavedrom/render.ts";
import { readVcd, type VcdOptions } from "./reader.ts";
import { sampleToDiagram, sampleVcd } from "./sample.ts";

/** A whole number option of the window, or undefined when the options do not hold it. */
function readTime(options: RenderOptions, name: "from" | "to" | "step", min: number): number | undefined {
  const value = options[name];
  if (value === undefined) return undefined;
  if (!Number.isSafeInteger(value) || (value as number) < min) {
    throw new RenderError("E_INPUT", `option ${name} must be a whole number from ${min} to ${Number.MAX_SAFE_INTEGER}`);
  }
  return value as number;
}

/**
 * Reads the options of the window from the options of a request: `signals`, `from`, `to` and `step`. Each other name
 * is the option of another step, for example `scale`, and the function drops it. A value of the wrong kind rejects
 * with E_INPUT.
 */
export function readVcdOptions(options: RenderOptions): VcdOptions {
  const out: VcdOptions = {};
  if (options.signals !== undefined) {
    if (typeof options.signals !== "string") throw new RenderError("E_INPUT", "option signals must be a string");
    out.signals = options.signals;
  }
  const from = readTime(options, "from", 0);
  const to = readTime(options, "to", 1);
  const step = readTime(options, "step", 1);
  if (from !== undefined) out.from = from;
  if (to !== undefined) out.to = to;
  if (step !== undefined) out.step = step;
  return out;
}

/**
 * Renders one VCD source to SVG: the reader, the sampling of the window, then the drawing and the sanitiser of the
 * WaveDrom stage. The sampling gives the rows to the drawing as a diagram, with no WaveJSON text. The warnings of the
 * reader come first, then those of the sampling.
 */
export function renderVcdSvg(source: string, options: VcdOptions): WavedromSvg {
  return renderWaveDiagramSvg(sampleToDiagram(sampleVcd(readVcd(source, options))));
}

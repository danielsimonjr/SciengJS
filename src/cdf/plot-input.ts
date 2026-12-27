import { RenderError } from "../errors.ts";
import type { WorkerJob } from "../worker/protocol.ts";
import { cdfPlotFigure, type CdfPlotOptions } from "./figure.ts";
import { cdfBytes } from "./source.ts";

const CDF_OPTIONS = ["x", "y", "time", "title"];

/**
 * Reads the figure and the options of a `cdf` request for a plot backend. The options are x, y, time and title, and
 * each name of `extra`, which the backend reads. Any other key rejects with E_INPUT. `warnings` holds the warnings of
 * the CDF readers: a backend puts them before the warnings of the plotter.
 */
export function cdfPlotInput(request: WorkerJob["request"], extra: readonly string[]): { source: object; lenient: boolean; warnings: string[] } {
  const options: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(request.options)) {
    if (CDF_OPTIONS.includes(key)) options[key] = value;
    else if (!extra.includes(key)) throw new RenderError("E_INPUT", `cdf takes no option ${key}`);
  }
  const read = cdfPlotFigure(cdfBytes(request.source), options as CdfPlotOptions, request.fromModel === true);
  return { source: read.figure, lenient: false, warnings: read.warnings };
}

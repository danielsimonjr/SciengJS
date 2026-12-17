import { RenderError } from "../errors.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { plotToSvg } from "./plotter.ts";
import { jcampToFigure } from "./jcamp.ts";
import { tableToFigure, type TableOptions } from "./table.ts";
import { touchstoneToFigure, type TouchstoneOptions } from "./touchstone.ts";
import { cdfPlotInput } from "../cdf/plot-input.ts";

/** Reads the plot options. The only key is lenient, a boolean. Any other key rejects with E_INPUT. */
export function readPlotOptions(options: Record<string, unknown>, allowed: readonly string[]): { lenient: boolean } {
  for (const key of Object.keys(options)) {
    if (!allowed.includes(key)) throw new RenderError("E_INPUT", "plot takes no option " + key);
  }
  const lenient = options.lenient;
  if (lenient !== undefined && typeof lenient !== "boolean") {
    throw new RenderError("E_INPUT", "option lenient must be true or false");
  }
  return { lenient: lenient === true };
}

const TABLE_OPTIONS = ["x", "y", "type", "header", "title"];
const TOUCHSTONE_OPTIONS = ["ports", "view", "params", "title"];

/**
 * Reads the figure source and the options of a plot backend. A `plot` request gives its JSON text and the lenient
 * option. A `csv` or `tsv` request gives the figure of its table: its options are x, y, type, header and title, and
 * each name of `extra`. A `touchstone` request gives the figure of its file: its options are ports, view, params and
 * title, and each name of `extra`. A `jcamp` request gives the figure of its spectrum: its options are the names of
 * `extra` only. Any other key rejects with E_INPUT. `warnings` holds the warnings of the Touchstone reader: a backend
 * puts them before the warnings of the plotter.
 */
export function plotInput(request: WorkerJob["request"], allowed: readonly string[], extra: readonly string[] = []): { source: string | object; lenient: boolean; warnings: string[] } {
  const type = request.type;
  if (type === "jcamp") {
    for (const key of Object.keys(request.options)) {
      if (!extra.includes(key)) throw new RenderError("E_INPUT", `jcamp takes no option ${key}`);
    }
    return { source: jcampToFigure(String(request.source)).figure, lenient: false, warnings: [] };
  }
  if (type === "cdf") return cdfPlotInput(request, extra);
  if (type !== "csv" && type !== "tsv" && type !== "touchstone") {
    return { source: String(request.source), lenient: readPlotOptions(request.options, allowed).lenient, warnings: [] };
  }
  const names = type === "touchstone" ? TOUCHSTONE_OPTIONS : TABLE_OPTIONS;
  const options: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(request.options)) {
    if (names.includes(key)) options[key] = value;
    else if (!extra.includes(key)) throw new RenderError("E_INPUT", `${type} takes no option ${key}`);
  }
  if (type === "touchstone") {
    const read = touchstoneToFigure(String(request.source), options as TouchstoneOptions);
    return { source: read.figure, lenient: false, warnings: read.warnings };
  }
  return { source: tableToFigure(String(request.source), type === "tsv" ? "\t" : ",", options as TableOptions), lenient: false, warnings: [] };
}

/** Renders plot, csv, tsv, touchstone or jcamp to svg. The option of plot is lenient only. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const { source, lenient, warnings } = plotInput(request, ["lenient"]);
  const result = plotToSvg(source, { lenient });
  return { bytes: new TextEncoder().encode(result.svg), warnings: [...warnings, ...result.warnings] };
}

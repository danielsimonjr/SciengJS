import { RenderError } from "../errors.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { plotToSvg } from "./plotter.ts";
import { tableToFigure, type TableOptions } from "./table.ts";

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

/**
 * Reads the figure source and the options of a plot backend. A `plot` request gives its JSON text and the lenient
 * option. A `csv` or `tsv` request gives the figure of its table: its options are x, y, type, header and title, and
 * each name of `extra`. Any other key rejects with E_INPUT.
 */
export function plotInput(request: WorkerJob["request"], allowed: readonly string[], extra: readonly string[] = []): { source: string | object; lenient: boolean } {
  if (request.type !== "csv" && request.type !== "tsv") {
    return { source: String(request.source), lenient: readPlotOptions(request.options, allowed).lenient };
  }
  const options: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(request.options)) {
    if (TABLE_OPTIONS.includes(key)) options[key] = value;
    else if (!extra.includes(key)) throw new RenderError("E_INPUT", `${request.type} takes no option ${key}`);
  }
  return { source: tableToFigure(String(request.source), request.type === "tsv" ? "\t" : ",", options as TableOptions), lenient: false };
}

/** Renders plot, csv or tsv to svg. The option of plot is lenient only. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const { source, lenient } = plotInput(request, ["lenient"]);
  const result = plotToSvg(source, { lenient });
  return { bytes: new TextEncoder().encode(result.svg), warnings: result.warnings };
}

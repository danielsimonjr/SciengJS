import { dotToSvg } from "../graph/dot.ts";
import { FORBIDDEN_CHAR_WARNING, holdsForbiddenChar } from "../svg/safe.ts";
import { modelicaToDot } from "./dot.ts";
import { parseModelica } from "./parse.ts";
import { modelicaToGraph, readModelicaOptions } from "./structure.ts";

/** The SVG text and the warnings of one Modelica render. */
export interface ModelicaSvg {
  svg: string;
  warnings: string[];
}

/**
 * Renders one Modelica source to SVG: the options, the parser, the graph of the view, the DOT writer, then the graph
 * stage with its sanitiser. The render draws the structure. It never simulates the model and never evaluates a text
 * of the source.
 */
export async function renderModelicaSvg(source: string, options: Record<string, unknown> = {}): Promise<ModelicaSvg> {
  const opts = readModelicaOptions(options);
  const model = parseModelica(source);
  const view = modelicaToGraph(model, opts);
  const text = modelicaToDot(view.graph, opts.layout === "placement");
  const dot = await dotToSvg(text.dot, undefined, text.engine);
  const chars = holdsForbiddenChar(view.graph) && !dot.warnings.includes(FORBIDDEN_CHAR_WARNING) ? [FORBIDDEN_CHAR_WARNING] : [];
  return { svg: dot.svg, warnings: [...model.warnings, ...view.warnings, ...text.warnings, ...chars, ...dot.warnings] };
}

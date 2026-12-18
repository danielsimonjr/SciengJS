import { modelDotToSvg } from "../graph/dot.ts";
import { scxmlToDot } from "./dot.ts";
import { readScxml } from "./model.ts";

/** The SVG text and the warnings of one SCXML render. */
export interface ScxmlSvg {
  svg: string;
  warnings: string[];
}

/**
 * Renders one SCXML source to SVG: the XML reader, the mapper, the DOT writer, then the graph stage with its
 * sanitiser. The render draws the chart and never runs it.
 */
export async function renderScxmlSvg(source: string): Promise<ScxmlSvg> {
  const model = readScxml(source);
  const dot = await modelDotToSvg(scxmlToDot(model));
  return { svg: dot.svg, warnings: [...model.warnings, ...dot.warnings] };
}

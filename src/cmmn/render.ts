import { drawLayout } from "./di.ts";
import { modelDotToSvg } from "../graph/dot.ts";
import { cmmnToDot } from "./dot.ts";
import { readCmmn } from "./model.ts";

/** The SVG text and the warnings of one CMMN render. */
export interface CmmnSvg {
  svg: string;
  warnings: string[];
}

/**
 * Renders one CMMN source to SVG: the XML reader, the mapper, the DOT writer, then the graph stage with its
 * sanitiser. The render draws the case and never runs it.
 */
export async function renderCmmnSvg(source: string): Promise<CmmnSvg> {
  const model = readCmmn(source);
  if (model.layout) return drawLayout(model, model.layout);
  const dot = await modelDotToSvg(cmmnToDot(model));
  return { svg: dot.svg, warnings: [...model.warnings, ...dot.warnings] };
}

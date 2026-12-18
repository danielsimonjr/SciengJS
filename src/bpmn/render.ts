import { modelDotToSvg } from "../graph/dot.ts";
import { sanitizeSvg } from "../svg/safe.ts";
import { bpmnToDot } from "./dot.ts";
import { readBpmn } from "./model.ts";
import { drawBpmn } from "./svg.ts";

/** The SVG text and the warnings of one BPMN render. */
export interface BpmnSvg {
  svg: string;
  warnings: string[];
}

/**
 * Renders one BPMN 2.0 source to SVG: the XML reader and the mapper, then one of two drawings. A file with complete
 * positions goes to the SVG writer of the stage. Each other file goes to the DOT writer and the graph stage. Each SVG
 * goes through the sanitiser.
 */
export async function renderBpmnSvg(source: string): Promise<BpmnSvg> {
  const model = readBpmn(source);
  if (model.diagram === undefined) {
    const dot = await modelDotToSvg(bpmnToDot(model));
    return { svg: dot.svg, warnings: [...model.warnings, ...dot.warnings] };
  }
  const drawing = drawBpmn(model);
  const clean = sanitizeSvg(drawing.svg);
  const warnings = [...model.warnings];
  if (drawing.cut > 0) warnings.push(`the drawing cuts the name of ${drawing.cut} ${drawing.cut === 1 ? "element" : "elements"}; each cut name ends with ...`);
  return { svg: clean.svg, warnings: [...warnings, ...clean.warnings] };
}

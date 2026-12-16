import { dotToSvg } from "../graph/dot.ts";
import { bpmnToDot } from "./dot.ts";
import { readBpmn } from "./model.ts";

/** The SVG text and the warnings of one BPMN render. */
export interface BpmnSvg {
  svg: string;
  warnings: string[];
}

/** Renders one BPMN 2.0 source to SVG: the XML reader, the mapper, the DOT writer, then the graph stage with its sanitiser. */
export async function renderBpmnSvg(source: string): Promise<BpmnSvg> {
  const model = readBpmn(source);
  const dot = await dotToSvg(bpmnToDot(model));
  return { svg: dot.svg, warnings: [...model.warnings, ...dot.warnings] };
}

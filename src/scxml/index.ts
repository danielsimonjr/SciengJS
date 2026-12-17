/**
 * The public surface of the SCXML stage. The surface holds the mapper of the State Chart XML subset, the DOT writer,
 * the graph structure and the SVG render. The stage draws a chart and never runs it.
 */
export {
  readScxml,
  MAX_SCXML_ARROWS,
  MAX_SCXML_ID,
  MAX_SCXML_LABEL,
  MAX_SCXML_STATES,
  SCXML_NAMESPACE,
  type ScxmlModel,
  type ScxmlState,
  type ScxmlStateKind,
  type ScxmlTransition,
} from "./model.ts";
export { scxmlToDot, transitionLabel, ENTRY_ROW, EXIT_ROW } from "./dot.ts";
export { scxmlToGraph, CHART_INITIAL } from "./structure.ts";
export { renderScxmlSvg, type ScxmlSvg } from "./render.ts";

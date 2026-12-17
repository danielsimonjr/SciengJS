/**
 * The public surface of the CMMN stage. The surface holds the mapper of the CMMN 1.1 subset, the DOT writer, the graph
 * structure and the SVG render. The stage draws a case plan model and never runs it.
 */
export {
  readCmmn,
  CMMN_NAMESPACE,
  MAX_CMMN_ARROWS,
  MAX_CMMN_ID,
  MAX_CMMN_ITEMS,
  MAX_CMMN_LABEL,
  type CmmnArrow,
  type CmmnDefinitionKind,
  type CmmnItem,
  type CmmnKind,
  type CmmnModel,
} from "./model.ts";
export { cmmnToDot, arrowLabel, markerRow } from "./dot.ts";
export { cmmnToGraph } from "./structure.ts";
export { renderCmmnSvg, type CmmnSvg } from "./render.ts";

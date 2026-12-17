/**
 * The public surface of the DMN stage. The surface holds the mapper of the DMN subset, the DOT writer of the
 * requirements diagram, the layout and the SVG writer of the decision table, the SVG render, the mapper to the
 * `decision` schema of the structure output and the Markdown writer.
 */
export {
  readDmn,
  DMN_NAMESPACES,
  MAX_DMN_CELL,
  MAX_DMN_COLUMNS,
  MAX_DMN_RULES,
  type DmnInput,
  type DmnModel,
  type DmnNode,
  type DmnNodeKind,
  type DmnOutput,
  type DmnRequirement,
  type DmnRequirementKind,
  type DmnRule,
  type DmnTable,
  type DmnVersion,
} from "./model.ts";
export { dmnToDot } from "./dot.ts";
export { drawDmnTable, textUnits, wrapCell, CELL_CAP, CELL_LINES, type DmnTableDrawing, type WrappedCell } from "./table.ts";
export { dmnToStructure } from "./structure.ts";
export { dmnMarkdownOutput, escapeDmnMarkdown, writeDmnMarkdown } from "./md.ts";
export { renderDmnSvg, readDmnOptions, readDmnDataOptions, selectDmnDecision, DMN_VIEWS, DECISION_MAX, type DmnOptions, type DmnSvg, type DmnView } from "./render.ts";

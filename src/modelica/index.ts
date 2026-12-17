/**
 * The public surface of the Modelica stage. The surface holds the tokenizer, the parser of the design subset, the
 * reader of a placement, the option reader, the graph of each view, the DOT writer and the SVG render. No function
 * simulates a model or evaluates a text of the source.
 */
export { tokenize, stringValue, KEYWORDS, MAX_MODELICA_NAME, MAX_MODELICA_TOKENS, type Token, type TokenKind } from "./tokens.ts";
export {
  parseModelica,
  CLASS_KINDS,
  MAX_MODELICA_PATH,
  MAX_MODELICA_TEXT,
  type ModelicaModel,
  type ModelicaClass,
  type ModelicaKind,
  type ModelicaComponent,
  type ModelicaConnect,
  type ModelicaReference,
  type ModelicaExtends,
} from "./parse.ts";
export { readPlacement, MAX_PLACEMENT_VALUE, UNREADABLE, type Placement } from "./annotation.ts";
export {
  readModelicaOptions,
  modelicaToGraph,
  MAX_MODELICA_NODES,
  MAX_MODELICA_EDGES,
  type ModelicaOptions,
  type ModelicaView,
  type ModelicaLayout,
  type ModelicaGraph,
} from "./structure.ts";
export { modelicaToDot, OVERLAP_WARNING, type ModelicaDot } from "./dot.ts";
export { placementFactor, MAX_DRAWING_SIDE, type PlacedBox } from "./layout.ts";
export { renderModelicaSvg, type ModelicaSvg } from "./render.ts";

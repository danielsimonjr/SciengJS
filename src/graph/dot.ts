import { addWarning, MAX_WARNING_CODE_POINTS, returnedText } from "../diagnostics.ts";
import { RenderError } from "../errors.ts";
import { FORBIDDEN_CHAR_WARNING, sanitizeSvg, xmlSafe } from "../svg/safe.ts";
import type { GraphStructure } from "../structure/types.ts";
import { scanDotNesting, scanModelDotNesting } from "./dot-nesting.ts";
import { stripImageAttributes } from "./image.ts";
import { graphOfDotJson } from "./structure.ts";

type VizModule = typeof import("@viz-js/viz");
type Viz = Awaited<ReturnType<VizModule["instance"]>>;

let vizInstancePromise: Promise<Viz> | undefined;
let nopInstancePromise: Promise<Viz> | undefined;

async function createVizInstance(): Promise<Viz> {
  const viz = await import("@viz-js/viz");
  return viz.instance();
}

/** The Graphviz module of each drawing. No call of the engine `nop` goes to this module. */
function vizInstance(): Promise<Viz> {
  if (vizInstancePromise === undefined) {
    vizInstancePromise = createVizInstance();
  }
  return vizInstancePromise;
}

/**
 * The Graphviz module of the engine `nop`, apart from the module of each drawing. The engine `nop` sets a global flag
 * of its module, and no call clears the flag. With the flag set, `neato` reads a fixed position in points, not in
 * inches, so a check before a drawing changed the drawing.
 */
function nopInstance(): Promise<Viz> {
  if (nopInstancePromise === undefined) {
    nopInstancePromise = createVizInstance();
  }
  return nopInstancePromise;
}

/** The layout engines of the Graphviz build that the stage can draw with. */
export type LayoutEngine = "dot" | "neato" | "fdp" | "circo" | "twopi";

/** The SVG of a DOT graph, and the warnings of the render. */
export interface DotSvgResult {
  svg: string;
  warnings: string[];
}

/** The warning of one attribute that the source scanner removed. */
function removalWarning(key: string, line: number, value: string): string {
  if (key === "image") return `line ${line}: image attribute "${value}" removed; the graph stage reads no image file`;
  if (key === "stylesheet") return `line ${line}: stylesheet attribute "${value}" removed; the graph stage links no external style sheet`;
  return `line ${line}: ${key} attribute removed; a font name holds only letters, digits, space and the characters , . _ + -`;
}

/** One message of Graphviz. */
interface VizMessage {
  level?: string;
  message: string;
}

/**
 * The text that Graphviz reads, and the warnings of the steps before Graphviz. The nesting scan then reads that text
 * and rejects a deep text with E_LIMIT. A source of the user (`scan` true) has the bounds of a DOT source. The DOT text
 * that a stage writes from its model has the bound of a model text, because the reader of a stage does not bound the
 * depth of its drawing.
 */
function prepareDot(source: string, scan: boolean, format?: "json"): { text: string; warnings: string[] } {
  const warnings: string[] = [];
  const safe = xmlSafe(source);
  if (safe !== source) addWarning(warnings, FORBIDDEN_CHAR_WARNING);
  const stripped = stripImageAttributes(
    safe,
    (item) => addWarning(warnings, removalWarning(item.key, item.line, item.file)),
    format === "json" ? (name, line) => addWarning(warnings, () => returnedText(
      `line ${line}: graph JSON omits DOT attribute "${name}"`, MAX_WARNING_CODE_POINTS,
    )) : undefined,
  );
  if (scan) scanDotNesting(stripped.source);
  else scanModelDotNesting(stripped.source);
  return { text: stripped.source, warnings };
}

/** The E_INPUT error of a source that Graphviz refused, with the line that the message of Graphviz names. */
function failure(errors: readonly VizMessage[]): RenderError {
  const error = errors.find((entry) => entry.level === "error") ?? errors[0];
  const message = error?.message ?? "graphviz failed and gave no error message";
  const lineMatch = /line (\d+)/.exec(message);
  return new RenderError("E_INPUT", message, lineMatch === null ? undefined : { line: Number(lineMatch[1]) });
}

/** The warning text of one message of Graphviz for a source that it accepted. */
function messageWarning(entry: VizMessage): string {
  return entry.level === "warning" ? "graphviz warning: " + entry.message : "graphviz message: " + entry.message;
}

/**
 * The two messages that Graphviz gives for each graph when the engine is `nop`: that engine does no layout, and it
 * reports that a node has no position. The messages say nothing about the source.
 */
const NO_LAYOUT_MESSAGE = /has no position$|^as required by the -n flag$/;

/**
 * Checks a DOT source with the parser of Graphviz and returns the warnings. The engine `nop` does no layout, so the
 * cost of the check does not grow with the cost of a layout. A source that nests deeper than its bounds rejects with
 * E_LIMIT before Graphviz runs, as in a render. A syntax error rejects with E_INPUT, as in a render. The
 * parser stops at its first error. A warning that only a layout gives, for example an unknown arrow type, is not found.
 */
export async function checkDot(source: string, getViz: () => Promise<Viz> = nopInstance): Promise<string[]> {
  const { text, warnings } = prepareDot(source, true);
  const viz = await getViz();
  const result = viz.render(text, { format: "canon", engine: "nop" });
  if (result.status === "failure") throw failure(result.errors);
  for (const entry of result.errors) if (!NO_LAYOUT_MESSAGE.test(entry.message)) addWarning(warnings, messageWarning(entry));
  return warnings;
}

/**
 * The message that Graphviz gives when it has no width for a character of a label. Graphviz measures each label also
 * with the engine `nop`. The structure output draws no text, so the message says nothing about that output.
 */
const TEXT_WIDTH_MESSAGE = /no value for width of non-ASCII character/;

/** The graph of a DOT source, and the warnings of the read. */
export interface DotGraphResult {
  graph: GraphStructure;
  warnings: string[];
}

/**
 * Reads a DOT source as a graph: its nodes, its edges and its subgraphs. Graphviz parses the source with the engine
 * `nop`, which does no layout, and writes its `dot_json` format. The function maps that text to the graph schema. The
 * source goes through the same steps as before a drawing. Only JSON warns about names with a leading underscore.
 * A source that nests deeper than its bounds rejects with E_LIMIT before Graphviz runs. A syntax error rejects with
 * E_INPUT. A warning that only a layout gives is not found, and a warning about the width of a character is dropped.
 */
export async function dotToGraph(source: string, getViz: () => Promise<Viz> = nopInstance): Promise<DotGraphResult> {
  const { text, warnings } = prepareDot(source, true, "json");
  const viz = await getViz();
  const result = viz.render(text, { format: "dot_json", engine: "nop" });
  if (result.status === "failure") throw failure(result.errors);
  for (const entry of result.errors) {
    if (!NO_LAYOUT_MESSAGE.test(entry.message) && !TEXT_WIDTH_MESSAGE.test(entry.message)) addWarning(warnings, messageWarning(entry));
  }
  return { graph: graphOfDotJson(result.output), warnings };
}

/**
 * Draws the text of a DOT source with Graphviz, then sanitises the SVG. When `scan` is true, the nesting scan of a DOT
 * source of the caller runs, else the nesting scan of the DOT text of a model.
 */
async function drawDot(source: string, getViz: () => Promise<Viz>, engine: LayoutEngine, scan: boolean): Promise<DotSvgResult> {
  const { text, warnings } = prepareDot(source, scan);
  const viz = await getViz();
  const result = viz.render(text, { format: "svg", engine });
  if (result.status === "failure") throw failure(result.errors);
  for (const entry of result.errors) addWarning(warnings, messageWarning(entry));

  const clean = sanitizeSvg(result.output);
  for (const warning of clean.warnings) if (!warnings.includes(warning)) addWarning(warnings, warning);
  return { svg: clean.svg, warnings };
}

/**
 * Renders a DOT source to SVG with the viz library. Each character that XML 1.0 forbids becomes U+FFFD first. Image and
 * stylesheet attributes and unsafe font names are removed before layout, and the SVG goes through the output sanitiser.
 * A source that nests deeper than its bounds rejects with E_LIMIT before Graphviz runs. A syntax error rejects with
 * E_INPUT. The viz instance is a parameter so that a test can fail it. The layout engine is `dot`, and only the network
 * stage passes another engine.
 */
export async function dotToSvg(source: string, getViz: () => Promise<Viz> = vizInstance, engine: LayoutEngine = "dot"): Promise<DotSvgResult> {
  return drawDot(source, getViz, engine, true);
}

/**
 * Renders the DOT text that a stage writes from its model, as `dotToSvg` does. The nesting scan uses the bound of a
 * model text, MODEL_DOT_MAX_NESTING, and its E_LIMIT error names the drawing with no position. The design section "The
 * nesting limit of a DOT source" gives the measurements.
 */
export async function modelDotToSvg(source: string, engine: LayoutEngine = "dot"): Promise<DotSvgResult> {
  return drawDot(source, vizInstance, engine, false);
}

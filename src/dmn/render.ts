import { RenderError } from "../errors.ts";
import { modelDotToSvg } from "../graph/dot.ts";
import { DECISION_MAX, DMN_VIEWS } from "../options.ts";
import { sanitizeSvg } from "../svg/safe.ts";
import { shownName } from "../xml/strict.ts";
import { dmnToDot } from "./dot.ts";
import { readDmn, type DmnModel, type DmnNode } from "./model.ts";
import { drawDmnTable } from "./table.ts";

export { DECISION_MAX, DMN_VIEWS };

/** One view of a DMN render. */
export type DmnView = (typeof DMN_VIEWS)[number];

/** The options of a DMN render. */
export interface DmnOptions {
  view: DmnView;
  /** The id of the decision whose table the engine draws. */
  decision?: string;
}

/** The SVG text and the warnings of one DMN render. A table also has its size in CSS pixels. */
export interface DmnSvg {
  svg: string;
  warnings: string[];
  /** The view that the engine drew. */
  view: "diagram" | "table";
  width?: number;
  height?: number;
}

/** Reads the options of a DMN render. A bad option rejects with E_INPUT. */
export function readDmnOptions(options: Record<string, unknown>): DmnOptions {
  const out: DmnOptions = { view: "auto" };
  for (const [key, value] of Object.entries(options)) {
    if (value === undefined) continue;
    if (key === "view") {
      if (!DMN_VIEWS.includes(value as DmnView)) throw new RenderError("E_INPUT", "option view must be auto, diagram or table");
      out.view = value as DmnView;
    } else if (key === "decision") {
      if (typeof value !== "string" || value.length < 1 || value.length > DECISION_MAX) {
        throw new RenderError("E_INPUT", `option decision must be the id of a decision, as a text of 1 to ${DECISION_MAX} characters`);
      }
      out.decision = value;
    } else {
      throw new RenderError("E_INPUT", `dmn takes no option ${key}`);
    }
  }
  if (out.decision !== undefined && out.view === "diagram") throw new RenderError("E_INPUT", "the option decision is not for the view diagram");
  return out;
}

/**
 * Reads the options of a data output of a DMN source: the pair `json` or `md`. The one option is `decision`. A bad
 * option rejects with E_INPUT.
 */
export function readDmnDataOptions(options: Record<string, unknown>, format: "json" | "md"): DmnOptions {
  for (const [key, value] of Object.entries(options)) {
    if (key !== "decision" && value !== undefined) throw new RenderError("E_INPUT", `dmn to ${format} takes no option ${key}`);
  }
  return readDmnOptions({ decision: options.decision });
}

/**
 * Selects the decision whose table the engine draws, or undefined for the requirements diagram. The option decision
 * selects a decision by its id. Without it, the view `auto` selects the table of a file that holds one table.
 */
export function selectDmnDecision(model: DmnModel, options: DmnOptions): DmnNode | undefined {
  if (options.decision !== undefined) {
    const node = model.nodes.find((item) => item.kind === "decision" && item.id === options.decision);
    if (node === undefined) throw new RenderError("E_INPUT", `the option decision names no decision of the file: "${shownName(options.decision)}"`);
    if (node.table === undefined) throw new RenderError("E_INPUT", `the decision "${shownName(options.decision)}" has no decision table`);
    return node;
  }
  if (options.view === "diagram") return undefined;
  const tables = model.nodes.filter((item) => item.table !== undefined);
  if (tables.length === 1) return tables[0];
  if (options.view === "table") {
    throw new RenderError("E_INPUT", `the view table needs the option decision, because the file holds ${tables.length} decision tables`);
  }
  return undefined;
}

/**
 * Renders one DMN source to SVG. The XML reader and the mapper read the whole file first, so a fault of the source
 * comes before a fault of an option. A decision table is an SVG of the engine. The requirements diagram goes through
 * the DOT writer and the graph stage. Each SVG goes through the sanitiser.
 */
export async function renderDmnSvg(source: string, options: Record<string, unknown> = {}): Promise<DmnSvg> {
  const opts = readDmnOptions(options);
  const model = readDmn(source);
  const decision = selectDmnDecision(model, opts);
  if (decision === undefined) {
    const dot = await modelDotToSvg(dmnToDot(model));
    return { svg: dot.svg, warnings: [...model.warnings, ...dot.warnings], view: "diagram" };
  }
  const drawing = drawDmnTable(decision.name, decision.table!);
  const clean = sanitizeSvg(drawing.svg);
  const warnings = [...model.warnings];
  if (drawing.cut > 0) warnings.push(`the table cuts the text of ${drawing.cut} ${drawing.cut === 1 ? "cell" : "cells"}; each cut text ends with ...`);
  return { svg: clean.svg, warnings: [...warnings, ...clean.warnings], view: "table", width: drawing.width, height: drawing.height };
}

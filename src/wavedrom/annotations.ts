/**
 * The reader of the annotations of a WaveJSON source: the nodes of a signal, the edges between the nodes, the head, the
 * foot and the config. The design sections "WaveDrom nodes and edges" and "WaveDrom head, foot and config" give the
 * rules. Each function checks its limits and its values before the layout runs.
 */
import { addWarning } from "../diagnostics.ts";
import { RenderError } from "../errors.ts";

/** The most edges of a diagram. */
export const MAX_EDGES = 256;
/** The most characters of one edge text, of one title and of one caption. */
export const MAX_NOTE_CHARS = 256;
/** The largest scale of the width of a column. */
export const MAX_HSCALE = 8;
/** The largest first number of the column numbers, in each direction. */
export const MAX_TICK = 1000000;
/** The largest step between two columns with a number. */
export const MAX_EVERY = 4096;

/** One named point of a signal. */
export interface WaveNode {
  /** The name: one ASCII letter or digit. */
  name: string;
  /** The index of the cell at whose start the node is, from 0. */
  cell: number;
  /** True for a node that shows its name. */
  label: boolean;
}

/** The line of an edge. */
export type EdgeLine = "line" | "curve" | "lineCurve" | "curveLine" | "stepEnd" | "stepStart" | "stepMiddle";

/** One edge between two nodes. */
export interface WaveEdge {
  from: string;
  to: string;
  line: EdgeLine;
  /** True for an arrowhead on the node `from`. */
  startArrow: boolean;
  /** True for an arrowhead on the node `to`. */
  endArrow: boolean;
  /** The label. An edge with no label has an empty text. */
  label: string;
}

/** The head or the foot of a diagram. */
export interface WaveCaption {
  /** The title or the caption. An empty text draws nothing. */
  text: string;
  /** The number of the first border of the columns. */
  tick?: number;
  /** The number of the first column. */
  tock?: number;
  /** Each column whose index is a multiple of this value gets a number. */
  every: number;
}

/** What a shape draws. */
interface ShapeParts {
  line: EdgeLine;
  startArrow: boolean;
  endArrow: boolean;
}

/** The lines with the characters of each, in the sequence of the design. */
const LINES: readonly (readonly [string, EdgeLine])[] = [
  ["-", "line"],
  ["~", "curve"],
  ["-~", "lineCurve"],
  ["~-", "curveLine"],
  ["-|", "stepEnd"],
  ["|-", "stepStart"],
  ["-|-", "stepMiddle"],
];

/** Each shape with its parts: each line alone, with `>` at the end, with `<` at the start, and with the two. */
const SHAPES: ReadonlyMap<string, ShapeParts> = new Map(
  LINES.flatMap(([chars, line]): [string, ShapeParts][] => [
    [chars, { line, startArrow: false, endArrow: false }],
    [`${chars}>`, { line, startArrow: false, endArrow: true }],
    [`<${chars}`, { line, startArrow: true, endArrow: false }],
    [`<${chars}>`, { line, startArrow: true, endArrow: true }],
  ]),
);

/** The shapes of an edge that the reader knows. */
export const EDGE_SHAPES: readonly string[] = [...SHAPES.keys()];

const inputError = (message: string): RenderError => new RenderError("E_INPUT", message);
const limitError = (message: string): RenderError => new RenderError("E_LIMIT", message, { limit: "unregistered" });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** True for a whole number from `low` to `high`. */
function isWholeIn(value: unknown, low: number, high: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= low && value <= high;
}

/**
 * Reads the node text of one signal. `owner` names the signal in a message. `cells`, `period` and `phase` are the
 * values of the signal. `seen` holds the place of each node of the signals before, by name, and gets the new nodes.
 * The work is linear in the text, and the text is at most one character longer than the wave.
 */
export function readNodes(value: unknown, owner: string, cells: number, period: number, phase: number, seen: Map<string, string>): WaveNode[] {
  if (typeof value !== "string") throw inputError(`${owner}: node must be a text`);
  if (value.length > cells + 1) throw inputError(`${owner}: node has more characters than the wave has cells plus 1`);
  const nodes: WaveNode[] = [];
  for (let cell = 0; cell < value.length; cell += 1) {
    const name = value.charAt(cell);
    if (name === ".") continue;
    const lower = name >= "a" && name <= "z";
    if (!lower && !(name >= "A" && name <= "Z") && !(name >= "0" && name <= "9")) {
      throw inputError(`${owner}: the node character ${JSON.stringify(name)} at position ${cell + 1} must be a point, a letter or a digit`);
    }
    const place = `position ${cell + 1}`;
    const first = seen.get(name);
    if (first !== undefined) throw inputError(`${owner}: the node "${name}" at ${place} has the name of the node at ${first}`);
    // The small number removes the rounding error of a product such as 3 * 0.1.
    if (cell * period - phase < -1e-9) throw inputError(`${owner}: the node "${name}" at ${place} is before the first column`);
    seen.set(name, `${place} of ${owner}`);
    nodes.push({ name, cell, label: !lower });
  }
  return nodes;
}

/** Reads the list of the edges. `declared` tells if a signal declares a node name. Each message gives the index of its edge. */
export function readEdges(value: unknown, declared: (name: string) => boolean): WaveEdge[] {
  if (!Array.isArray(value)) throw inputError("the key edge of the wavedrom source must be a list of texts");
  if (value.length > MAX_EDGES) throw limitError(`the wavedrom source has more than ${MAX_EDGES} edges`);
  return value.map((item: unknown, index): WaveEdge => {
    const place = `edge[${index}]`;
    if (typeof item !== "string") throw inputError(`${place} must be a text`);
    if (item.length > MAX_NOTE_CHARS) throw limitError(`${place} has more than ${MAX_NOTE_CHARS} characters`);
    const blank = item.indexOf(" ");
    const head = blank < 0 ? item : item.slice(0, blank);
    const label = blank < 0 ? "" : item.slice(blank + 1).trim();
    if (head.length < 3) throw inputError(`${place} must have the form <from><shape><to>, then optionally a blank and a label`);
    const shape = head.slice(1, -1);
    const parts = SHAPES.get(shape);
    if (parts === undefined) throw inputError(`${place}: unknown shape ${JSON.stringify(shape)}`);
    const from = head.charAt(0);
    const to = head.charAt(head.length - 1);
    for (const name of [from, to]) {
      if (!declared(name)) throw inputError(`${place} names the node ${JSON.stringify(name)}, and no signal declares it`);
    }
    if (from === to) throw inputError(`${place} goes from the node "${from}" to the same node`);
    return { from, to, line: parts.line, startArrow: parts.startArrow, endArrow: parts.endArrow, label };
  });
}

/** The keys of a head and of a foot that the reader knows. */
const CAPTION_KEYS: readonly string[] = ["text", "tick", "tock", "every"];

/** Reads a head or a foot. `key` is `head` or `foot`. A key that the reader does not know adds a warning. */
export function readCaption(value: unknown, key: string, warnings: string[]): WaveCaption {
  if (!isRecord(value)) throw inputError(`the key ${key} of the wavedrom source must be an object`);
  for (const name of Object.keys(value)) {
    if (!CAPTION_KEYS.includes(name)) addWarning(warnings, `the diagram ignores the key ${name} of ${key}`);
  }
  const text: unknown = value.text ?? "";
  if (Array.isArray(text)) throw new RenderError("E_UNSUPPORTED", `${key}.text is a JsonML array; the reader reads only plain text`);
  if (typeof text !== "string") throw inputError(`${key}.text must be a plain text`);
  if (text.length > MAX_NOTE_CHARS) throw limitError(`${key}.text has more than ${MAX_NOTE_CHARS} characters`);
  const caption: WaveCaption = { text, every: 1 };
  for (const name of ["tick", "tock"] as const) {
    const first: unknown = value[name];
    if (first === undefined) continue;
    if (!isWholeIn(first, -MAX_TICK, MAX_TICK)) throw inputError(`${key}.${name} must be a whole number from -${MAX_TICK} to ${MAX_TICK}`);
    caption[name] = first;
  }
  if (value.every !== undefined) {
    if (!isWholeIn(value.every, 1, MAX_EVERY)) throw inputError(`${key}.every must be a whole number from 1 to ${MAX_EVERY}`);
    caption.every = value.every;
  }
  return caption;
}

/** Reads the config. The result is the scale of the column width, or undefined for a config with no `hscale`. */
export function readConfig(value: unknown, warnings: string[]): number | undefined {
  if (!isRecord(value)) throw inputError("the key config of the wavedrom source must be an object");
  for (const name of Object.keys(value)) {
    if (name !== "hscale") addWarning(warnings, `the diagram ignores the key ${name} of config`);
  }
  if (value.hscale === undefined) return undefined;
  if (!isWholeIn(value.hscale, 1, MAX_HSCALE)) throw inputError(`config.hscale must be a whole number from 1 to ${MAX_HSCALE}`);
  return value.hscale;
}

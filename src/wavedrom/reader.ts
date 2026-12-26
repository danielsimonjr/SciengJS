/**
 * The reader of the WaveJSON subset of the design section "WaveDrom". The reader takes strict JSON text and gives the
 * rows of a timing diagram. It checks each limit and each value before the layout runs.
 */
import { addWarning } from "../diagnostics.ts";
import { RenderError } from "../errors.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";
import { readCaption, readConfig, readEdges, readNodes, type WaveCaption, type WaveEdge, type WaveNode } from "./annotations.ts";

/** The deepest nesting of the groups, in levels. */
export const MAX_GROUP_DEPTH = 8;
/** The most rows of a diagram. A signal and a group are each one row of this count. */
export const MAX_ROWS = 256;
/** The most characters of one wave, and the most labels of one data list. */
export const MAX_WAVE_CHARS = 1024;
/** The most cells of all waves together. */
export const MAX_TOTAL_CELLS = 32768;
/** The widest diagram, in columns. */
export const MAX_COLUMNS = 4096;
/** The most characters of one name and of one label. */
export const MAX_TEXT_CHARS = 256;
/** The largest period of a signal, in columns for each cell. */
export const MAX_PERIOD = 64;
/** The largest phase of a signal in each direction, in columns. */
export const MAX_PHASE = 1024;

/** What a run of cells shows. */
export type WaveKind =
  | "low"
  | "high"
  | "lowSharp"
  | "highSharp"
  | "pullDown"
  | "pullUp"
  | "unknown"
  | "highZ"
  | "bus"
  | "clockPos"
  | "clockNeg";

/** One run of a wave: a wave character with the cells that continue it. */
export interface WaveRun {
  kind: WaveKind;
  /** The index of the first cell, from 0. */
  start: number;
  /** The number of cells. */
  length: number;
  /** The indexes of the cells that show a gap mark. */
  gaps: number[];
  /** The fill number of a bus run, 2 to 9. Each other run has 0. */
  fill: number;
  /** True for a clock that shows an arrow on its active edge. */
  arrow: boolean;
  /** The label of a bus run, when data gives one. */
  label?: string;
}

/** One signal of the diagram. A signal with no name and no wave is an empty row. */
export interface SignalRow {
  type: "signal";
  name: string;
  runs: WaveRun[];
  /** The number of cells of the wave. */
  cells: number;
  /** The width of one cell, in columns. */
  period: number;
  /** The move of the wave to the left, in columns. */
  phase: number;
  /** The nodes of the signal, in the sequence of their cells. A signal with no node has no list. */
  nodes?: WaveNode[];
}

/** One group of rows with its name. */
export interface GroupRow {
  type: "group";
  name: string;
  rows: WaveRow[];
}

/** One row of the diagram. */
export type WaveRow = SignalRow | GroupRow;

/** One timing diagram, as the layout reads it. */
export interface WaveDiagram {
  rows: WaveRow[];
  /** The width of the diagram, in full columns. The value is 1 or more. */
  columns: number;
  /** The deepest nesting of the groups. A diagram with no group has 0. */
  groupDepth: number;
  warnings: string[];
  /** The edges between the nodes. A diagram with no edge has no list. */
  edges?: WaveEdge[];
  /** The title and the column numbers above the waves. */
  head?: WaveCaption;
  /** The caption and the column numbers below the waves. */
  foot?: WaveCaption;
  /** The scale of the column width, a whole number. A diagram with no scale has the scale 1. */
  hscale?: number;
}

/** The kind of each wave character that starts a run with no fill and no arrow. */
const LEVEL_KINDS: ReadonlyMap<string, WaveKind> = new Map<string, WaveKind>([
  ["0", "low"],
  ["1", "high"],
  ["l", "lowSharp"],
  ["h", "highSharp"],
  ["d", "pullDown"],
  ["u", "pullUp"],
  ["x", "unknown"],
  ["z", "highZ"],
  ["p", "clockPos"],
  ["n", "clockNeg"],
]);

/** The keys of the source that the reader knows. */
const TOP_KEYS: readonly string[] = ["signal", "edge", "head", "foot", "config"];
/** The keys of a signal that the reader knows. */
const SIGNAL_KEYS: readonly string[] = ["name", "wave", "data", "period", "phase", "node"];

const inputError = (message: string): RenderError => new RenderError("E_INPUT", message);
const limitError = (message: string): RenderError => new RenderError("E_LIMIT", message, { limit: "unregistered" });

/** The run that one wave character starts, or undefined for a character outside the subset. */
function startRun(char: string, start: number): WaveRun | undefined {
  const level = LEVEL_KINDS.get(char);
  if (level !== undefined) return { kind: level, start, length: 1, gaps: [], fill: 0, arrow: false };
  if (char === "P") return { kind: "clockPos", start, length: 1, gaps: [], fill: 0, arrow: true };
  if (char === "N") return { kind: "clockNeg", start, length: 1, gaps: [], fill: 0, arrow: true };
  if (char === "=") return { kind: "bus", start, length: 1, gaps: [], fill: 2, arrow: false };
  if (char >= "2" && char <= "9") return { kind: "bus", start, length: 1, gaps: [], fill: Number(char), arrow: false };
  return undefined;
}

/**
 * Reads the characters of one wave into runs, in one linear pass. A `.` and a `|` make the run before them longer.
 * At the start of the wave they continue an unknown value. The same character again continues its run, but a bus
 * character always starts a new value. A character outside the subset rejects with E_INPUT. The message starts with
 * `owner`, the text that names the signal, and gives the position of the character, from 1.
 */
export function parseWave(wave: string, owner: string): WaveRun[] {
  const runs: WaveRun[] = [];
  let last: WaveRun | undefined;
  for (let index = 0; index < wave.length; index += 1) {
    const char = wave.charAt(index);
    if (char === "." || char === "|") {
      if (last === undefined) {
        last = { kind: "unknown", start: 0, length: 0, gaps: [], fill: 0, arrow: false };
        runs.push(last);
      }
      last.length += 1;
      if (char === "|") last.gaps.push(index);
      continue;
    }
    const next = startRun(char, index);
    if (next === undefined) {
      throw inputError(`${owner}: unknown wave character ${JSON.stringify(char)} at position ${index + 1}`);
    }
    if (last !== undefined && next.kind !== "bus" && last.kind === next.kind && last.arrow === next.arrow) {
      last.length += 1;
      continue;
    }
    runs.push(next);
    last = next;
  }
  return runs;
}

/**
 * Checks the nesting of a JSON text in one linear scan, before JSON.parse reads the text. Each `[` and each `{`
 * outside a string adds a level. A text that nests deeper than MAX_NESTING rejects with E_LIMIT.
 */
function checkNesting(text: string): void {
  let depth = 0;
  let inString = false;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (inString) {
      if (code === 92) index += 1;
      else if (code === 34) inString = false;
    } else if (code === 34) {
      inString = true;
    } else if (code === 91 || code === 123) {
      depth += 1;
      if (depth > MAX_NESTING) throw nestingError("WaveJSON source");
    } else if (code === 93 || code === 125) {
      depth -= 1;
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The labels of a data value: the items of a list as texts, or the words of one text. */
function readData(value: unknown, owner: string): string[] {
  let labels: string[];
  if (typeof value === "string") {
    labels = value.split(/\s+/).filter((word) => word !== "");
  } else if (Array.isArray(value)) {
    labels = value.map((item: unknown, index) => {
      if (typeof item === "string") return item;
      if (typeof item === "number") return String(item);
      throw inputError(`${owner}: data[${index}] must be a text or a number`);
    });
  } else {
    throw inputError(`${owner}: data must be a text or a list of texts and numbers`);
  }
  if (labels.length > MAX_WAVE_CHARS) throw limitError(`${owner}: data has more than ${MAX_WAVE_CHARS} labels`);
  labels.forEach((label, index) => {
    if (label.length > MAX_TEXT_CHARS) throw limitError(`${owner}: data[${index}] has more than ${MAX_TEXT_CHARS} characters`);
  });
  return labels;
}

/** The state of one read: the counts that the limits bound, and the warnings. */
interface ReadState {
  rows: number;
  cells: number;
  columns: number;
  groupDepth: number;
  warnings: string[];
  /** The place of each node, by its name. */
  nodes: Map<string, string>;
}

/** Reads one signal object. `path` is the place of the signal in the source, for example `signal[1][2]`. */
function readSignal(source: Record<string, unknown>, path: string, state: ReadState): SignalRow {
  const name: unknown = source.name ?? "";
  if (typeof name !== "string") throw inputError(`${path}: name must be a text`);
  if (name.length > MAX_TEXT_CHARS) throw limitError(`${path}: name has more than ${MAX_TEXT_CHARS} characters`);
  const owner = `signal ${JSON.stringify(name)} at ${path}`;
  for (const key of Object.keys(source)) {
    if (!SIGNAL_KEYS.includes(key)) addWarning(state.warnings, `${owner}: the diagram ignores the key ${key}`);
  }

  const wave: unknown = source.wave ?? "";
  if (typeof wave !== "string") throw inputError(`${owner}: wave must be a text`);
  if (wave.length > MAX_WAVE_CHARS) throw limitError(`${owner}: wave has more than ${MAX_WAVE_CHARS} characters`);
  state.cells += wave.length;
  if (state.cells > MAX_TOTAL_CELLS) throw limitError(`the waves of the wavedrom source have more than ${MAX_TOTAL_CELLS} cells`);
  const runs = parseWave(wave, owner);

  const period: unknown = source.period === undefined ? 1 : source.period;
  if (typeof period !== "number" || !(period > 0) || !(period <= MAX_PERIOD)) {
    throw inputError(`${owner}: period must be a number above 0 and not more than ${MAX_PERIOD}`);
  }
  const phase: unknown = source.phase === undefined ? 0 : source.phase;
  if (typeof phase !== "number" || !(phase >= -MAX_PHASE) || !(phase <= MAX_PHASE)) {
    throw inputError(`${owner}: phase must be a number from -${MAX_PHASE} to ${MAX_PHASE}`);
  }
  if (wave.length > 0) {
    // The small number removes the rounding error of a product such as 100 * 0.07.
    const span = Math.ceil(wave.length * period - phase - 1e-9);
    if (span > MAX_COLUMNS) throw limitError(`${owner}: the row is wider than ${MAX_COLUMNS} columns`);
    state.columns = Math.max(state.columns, span);
  }

  if (source.data !== undefined) {
    const labels = readData(source.data, owner);
    const buses = runs.filter((run) => run.kind === "bus");
    buses.forEach((run, index) => {
      const label = labels[index];
      if (label !== undefined) run.label = label;
    });
    const spare = labels.length - buses.length;
    if (spare > 0) addWarning(state.warnings, `${owner}: ${spare} ${spare === 1 ? "label of data has" : "labels of data have"} no bus value`);
  }
  const row: SignalRow = { type: "signal", name, runs, cells: wave.length, period, phase };
  if (source.node !== undefined) {
    const nodes = readNodes(source.node, owner, wave.length, period, phase, state.nodes);
    if (nodes.length > 0) row.nodes = nodes;
  }
  return row;
}

/** Reads a list of rows. `depth` is the number of groups around the list. The recursion is at most MAX_GROUP_DEPTH deep. */
function readRows(items: readonly unknown[], path: string, first: number, depth: number, state: ReadState): WaveRow[] {
  const rows: WaveRow[] = [];
  for (let index = first; index < items.length; index += 1) {
    const item: unknown = items[index];
    const place = `${path}[${index}]`;
    state.rows += 1;
    if (state.rows > MAX_ROWS) throw limitError(`the wavedrom source has more than ${MAX_ROWS} rows`);
    if (Array.isArray(item)) {
      const name: unknown = item[0];
      if (typeof name !== "string") throw inputError(`${place} is a group, and its first item must be the name of the group`);
      if (name.length > MAX_TEXT_CHARS) throw limitError(`${place}: the name of the group has more than ${MAX_TEXT_CHARS} characters`);
      if (depth + 1 > MAX_GROUP_DEPTH) throw limitError(`the groups of the wavedrom source nest deeper than ${MAX_GROUP_DEPTH} levels`);
      state.groupDepth = Math.max(state.groupDepth, depth + 1);
      rows.push({ type: "group", name, rows: readRows(item, place, 1, depth + 1, state) });
    } else if (isRecord(item)) {
      rows.push(readSignal(item, place, state));
    } else {
      throw inputError(`${place} must be a signal object or a group list`);
    }
  }
  return rows;
}

/**
 * Reads a WaveJSON source. The source is strict JSON: a text that JSON.parse refuses rejects with E_INPUT and a message
 * that tells that the source must be JSON. A source over a limit rejects with E_LIMIT. A key that the reader does not
 * know gives a warning. The rows come first, then the keys `edge`, `head`, `foot` and `config`.
 */
export function readWaveJson(source: string): WaveDiagram {
  checkNesting(source);
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw inputError(`the wavedrom source must be JSON, with each key in double quotes: ${detail}`);
  }
  if (!isRecord(parsed)) throw inputError("the wavedrom source must be a JSON object with the key signal");
  const signal: unknown = parsed.signal;
  if (!Array.isArray(signal)) throw inputError("the key signal of the wavedrom source must be a list of rows");
  const state: ReadState = { rows: 0, cells: 0, columns: 1, groupDepth: 0, warnings: [], nodes: new Map() };
  for (const key of Object.keys(parsed)) {
    if (!TOP_KEYS.includes(key)) addWarning(state.warnings, `the diagram ignores the top-level key ${key}`);
  }
  const rows = readRows(signal, "signal", 0, 0, state);
  const diagram: WaveDiagram = { rows, columns: state.columns, groupDepth: state.groupDepth, warnings: state.warnings };
  if (parsed.edge !== undefined) {
    const edges = readEdges(parsed.edge, (name) => state.nodes.has(name));
    if (edges.length > 0) diagram.edges = edges;
  }
  if (parsed.head !== undefined) diagram.head = readCaption(parsed.head, "head", state.warnings);
  if (parsed.foot !== undefined) diagram.foot = readCaption(parsed.foot, "foot", state.warnings);
  if (parsed.config !== undefined) {
    const hscale = readConfig(parsed.config, state.warnings);
    if (hscale !== undefined) diagram.hscale = hscale;
  }
  return diagram;
}

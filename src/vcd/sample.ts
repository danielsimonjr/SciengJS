/**
 * The sampling of a VCD window: one cell for each step of each selected signal. The sample becomes the rows of a
 * timing diagram, in the signal form of the WaveDrom stage, or the wave text of the structure output.
 */
import type { SignalRow, WaveDiagram, WaveKind, WaveRun } from "../wavedrom/reader.ts";
import type { VcdDump, VcdSignal, VcdWindow } from "./reader.ts";

/** One row of a sample. A cell holds the value at its start: `size` characters of `0`, `1`, `x` and `z`. */
export interface VcdSampleRow {
  /** The name of the row. */
  name: string;
  /** The path of the variable. */
  path: string;
  /** The number of the bits of the variable. */
  size: number;
  /** The value of each cell. A cell before the first value of the signal has none. */
  cells: (string | undefined)[];
}

/** The sample of one dump: the window, the rows, and the warnings of the reader and of the sampling. */
export interface VcdSample {
  window: VcdWindow;
  rows: VcdSampleRow[];
  warnings: string[];
}

/** The wave text of a row: one character for each cell, and the hex text of each bus cell of a vector. */
export interface VcdWaveText {
  wave: string;
  data?: string[];
}

const HEX_DIGITS = "0123456789abcdef";

/**
 * The hex text of a value of `0`, `1`, `x` and `z` bits. A digit holds 4 bits, and the first digit holds the bits
 * that are left. A digit with an `x` bit is `x`. A digit with a `z` bit and no `x` bit is `z`.
 */
export function hexOf(bits: string): string {
  let out = "";
  for (let end = bits.length % 4 || 4; end <= bits.length; end += 4) {
    const digit = bits.slice(Math.max(0, end - 4), end);
    if (digit.includes("x")) out += "x";
    else if (digit.includes("z")) out += "z";
    else out += HEX_DIGITS.charAt(Number.parseInt(digit, 2));
  }
  return out;
}

/** The cells of one signal, and the start time of the first cell that hides a value. */
function sampleSignal(signal: VcdSignal, window: VcdWindow): { cells: (string | undefined)[]; hidden: number | undefined } {
  const { times, values } = signal;
  const cells: (string | undefined)[] = [];
  let hidden: number | undefined;
  let value = signal.initial;
  let next = 0;
  for (let start = window.from; start < window.to; start += window.step) {
    while (next < times.length && times[next]! <= start) {
      value = values[next];
      next += 1;
    }
    cells.push(value);
    // Two changes after the start of the cell, and not after its end, hide the value of the first one.
    if (hidden === undefined && next + 1 < times.length && times[next + 1]! <= start + window.step) hidden = start;
  }
  return { cells, hidden };
}

/**
 * Samples the window of a dump. A cell shows the value of the last change at or before its start, so a change inside
 * a cell shows at the start of the next cell. A signal that hides a value in a cell gives one warning, with the start
 * time of the first such cell. The work is linear in the cells and in the kept changes.
 */
export function sampleVcd(dump: VcdDump): VcdSample {
  const warnings = [...dump.warnings];
  const rows = dump.signals.map((signal) => {
    const { cells, hidden } = sampleSignal(signal, dump.window);
    if (hidden !== undefined) {
      warnings.push(`signal ${signal.variable.path}: 2 or more changes in one cell, first in the cell at time ${hidden}; a smaller step shows each value`);
    }
    return { name: signal.name, path: signal.variable.path, size: signal.variable.size, cells };
  });
  return { window: dump.window, rows, warnings };
}

/** The wave character of a scalar value: its level, or `x` for a cell with no value. */
function levelOf(value: string | undefined): string {
  return value ?? "x";
}

/**
 * The wave text of one row, with the wave characters of the design section "WaveDrom". A signal of 1 bit gives its
 * levels. A signal of more bits gives `=` for each new value, with the hex text of the value in `data`. A `.` continues
 * the cell before it.
 */
export function waveText(row: VcdSampleRow): VcdWaveText {
  const data: string[] = [];
  let wave = "";
  /** The level character of the cell before, or `=` and the value of a bus cell. */
  let lastKey: string | undefined;
  for (const value of row.cells) {
    const bus = row.size > 1 && value !== undefined;
    const char = bus ? "=" : levelOf(value);
    const key = bus ? `=${value}` : char;
    if (key === lastKey) {
      wave += ".";
    } else {
      wave += char;
      if (bus) data.push(hexOf(value));
    }
    lastKey = key;
  }
  return row.size === 1 ? { wave } : { wave, data };
}

/** The kind of the run of each level character. */
const LEVEL_KINDS: Readonly<Record<string, WaveKind>> = { "0": "low", "1": "high", x: "unknown", z: "highZ" };

/** The runs of one row: a new run for each new level, and for each new value of a vector. */
function runsOf(row: VcdSampleRow): WaveRun[] {
  const runs: WaveRun[] = [];
  let last: WaveRun | undefined;
  let lastValue: string | undefined;
  row.cells.forEach((value, index) => {
    const bus = row.size > 1 && value !== undefined;
    const kind: WaveKind = bus ? "bus" : LEVEL_KINDS[levelOf(value)]!;
    if (last !== undefined && last.kind === kind && (!bus || value === lastValue)) {
      last.length += 1;
    } else {
      last = { kind, start: index, length: 1, gaps: [], fill: bus ? 2 : 0, arrow: false, ...(bus ? { label: hexOf(value) } : {}) };
      runs.push(last);
    }
    lastValue = value;
  });
  return runs;
}

/**
 * Gives the sample as a timing diagram of the WaveDrom stage: one signal row for each row, with a period of 1 and no
 * phase. The diagram has no group. It carries the warnings of the sample.
 */
export function sampleToDiagram(sample: VcdSample): WaveDiagram {
  const rows: SignalRow[] = sample.rows.map((row) => ({ type: "signal", name: row.name, runs: runsOf(row), cells: row.cells.length, period: 1, phase: 0 }));
  const { from, to, step } = sample.window;
  return { rows, columns: Math.ceil((to - from) / step), groupDepth: 0, warnings: sample.warnings };
}

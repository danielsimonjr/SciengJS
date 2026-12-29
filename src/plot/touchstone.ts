import { addWarning } from "../diagnostics.ts";
import { RenderError } from "../errors.ts";
import { MAX_TOUCHSTONE_PORTS, TOUCHSTONE_VIEWS } from "../option-limits.ts";
import { parseCell, parseCellSpan, type TableFigure } from "./table.ts";

export { MAX_TOUCHSTONE_PORTS, TOUCHSTONE_PARAMS_MAX, TOUCHSTONE_VIEWS } from "../option-limits.ts";

/** The largest count of data records of a Touchstone file. */
export const MAX_TOUCHSTONE_RECORDS = 100000;
/** The largest length of one line of a Touchstone file, in UTF-16 code units. */
export const MAX_TOUCHSTONE_LINE_CHARS = 4096;

/** The number format of a Touchstone file: magnitude and angle, dB and angle, or real part and imaginary part. */
export type TouchstoneFormat = "MA" | "DB" | "RI";
/** The frequency unit of a Touchstone file. */
export type TouchstoneUnit = "Hz" | "kHz" | "MHz" | "GHz";
/** The parameter kind of a Touchstone file. */
export type TouchstoneParameter = "S" | "Y" | "Z";
/** The view of a Touchstone figure. */
export type TouchstoneView = (typeof TOUCHSTONE_VIEWS)[number];

/** The options of a Touchstone figure. */
export interface TouchstoneOptions {
  ports?: number | undefined;
  view?: TouchstoneView | undefined;
  params?: string | undefined;
  title?: string | undefined;
}

/**
 * The data of a Touchstone file. The index of a parameter is (row - 1) * ports + (column - 1), so the order is S11,
 * S12, S21, S22 for two ports. `a[k]` and `b[k]` hold the first number and the second number of each pair of
 * parameter k, one for each record. `lines` holds the source line of the start of each record.
 */
export interface TouchstoneData {
  unit: TouchstoneUnit;
  parameter: TouchstoneParameter;
  format: TouchstoneFormat;
  resistance: number;
  ports: number;
  frequencies: number[];
  lines: number[];
  a: number[][];
  b: number[][];
  warnings: string[];
}

const UNITS: Record<string, TouchstoneUnit> = { hz: "Hz", khz: "kHz", mhz: "MHz", ghz: "GHz" };
const FORMATS: Record<string, TouchstoneFormat> = { ma: "MA", db: "DB", ri: "RI" };
const PARAMETERS: Record<string, TouchstoneParameter> = { s: "S", y: "Y", z: "Z" };
const PARAM_NAME_PATTERN = /^([A-Za-z])([1-9])([1-9])$/;
const TOKEN_START_CHARS = 40;
const AXIS_TITLES: Record<TouchstoneView, string> = { db: "Magnitude (dB)", phase: "Phase (degrees)", vswr: "VSWR" };

function optionError(message: string): RenderError {
  return new RenderError("E_INPUT", message);
}

function lineError(line: number, message: string): RenderError {
  return new RenderError("E_INPUT", `line ${line}: ${message}`, { line });
}

function countError(line: number, message: string): RenderError {
  return new RenderError("E_INPUT", `line ${line} ${message}`, { line });
}

function unsupported(line: number, message: string): RenderError {
  return new RenderError("E_UNSUPPORTED", `line ${line}: ${message}`, { line });
}

/** The magnitude of one pair of numbers: `a` for MA, 10^(a/20) for DB, and the length of the vector (a, b) for RI. */
export function magnitudeOf(format: TouchstoneFormat, a: number, b: number): number {
  if (format === "MA") return a;
  if (format === "DB") return Math.pow(10, a / 20);
  return Math.hypot(a, b);
}

/**
 * The value of one pair in dB. A DB pair gives its first number with no change. Another pair gives 20 times the
 * base-10 logarithm of its magnitude. A magnitude of 0, and a magnitude that is not finite, give undefined.
 */
export function toDb(format: TouchstoneFormat, a: number, b: number): number | undefined {
  if (format === "DB") return a;
  const value = 20 * Math.log10(magnitudeOf(format, a, b));
  return Number.isFinite(value) ? value : undefined;
}

/** The angle of one pair in degrees. An MA or DB pair gives its second number. An RI pair gives the angle of the point (a, b), from -180 to 180. */
export function toPhase(format: TouchstoneFormat, a: number, b: number): number {
  if (format !== "RI") return b;
  return (Math.atan2(b, a) * 180) / Math.PI;
}

/** The voltage standing wave ratio of one pair: (1 + m) / (1 - m) for the magnitude m. A magnitude of 1 or more gives undefined. */
export function toVswr(format: TouchstoneFormat, a: number, b: number): number | undefined {
  const m = magnitudeOf(format, a, b);
  if (!(m < 1)) return undefined;
  return (1 + m) / (1 - m);
}

function checkPorts(ports: unknown): void {
  if (typeof ports !== "number" || !Number.isInteger(ports) || ports < 1 || ports > MAX_TOUCHSTONE_PORTS) {
    throw optionError(`option ports must be an integer from 1 to ${MAX_TOUCHSTONE_PORTS}`);
  }
}

/** The options of the option line. A key is absent until the line gives its token. */
interface OptionLine {
  unit?: TouchstoneUnit;
  parameter?: TouchstoneParameter;
  format?: TouchstoneFormat;
  resistance?: number;
}

/** Reads the tokens of the option line, after the number sign. The tokens can be in any order and in any case. */
function readOptionLine(tokens: readonly string[], line: number): OptionLine {
  const out: OptionLine = {};
  const twice = (what: string): RenderError => lineError(line, `the option line gives the ${what} two times`);
  for (let k = 0; k < tokens.length; k += 1) {
    const token = tokens[k]!;
    const key = token.toLowerCase();
    if (Object.hasOwn(UNITS, key)) {
      if (out.unit !== undefined) throw twice("frequency unit");
      out.unit = UNITS[key]!;
    } else if (Object.hasOwn(PARAMETERS, key)) {
      if (out.parameter !== undefined) throw twice("parameter kind");
      out.parameter = PARAMETERS[key]!;
    } else if (key === "g" || key === "h") {
      throw unsupported(line, `the parameter kind ${key.toUpperCase()} is not supported; the kinds are S, Y and Z`);
    } else if (Object.hasOwn(FORMATS, key)) {
      if (out.format !== undefined) throw twice("number format");
      out.format = FORMATS[key]!;
    } else if (key === "r") {
      if (out.resistance !== undefined) throw twice("reference resistance");
      k += 1;
      const value = k < tokens.length ? parseCell(tokens[k]!) : undefined;
      if (value === undefined || !(value > 0)) throw lineError(line, "the option line needs a number greater than 0 after R");
      out.resistance = value;
    } else {
      throw lineError(line, `the option line has the unknown token ${JSON.stringify(token)}`);
    }
  }
  return out;
}

/**
 * Reads a Touchstone file of version 1 with one linear scan. `ports` is the port count. Without it, the count comes
 * from the count of numbers of the first data line: 3 give one port, 7 give three ports, and 9 give two ports, or
 * four ports when the second data line has 8 numbers. A file of one port or of two ports has one record on each
 * line. A file of three or of four ports continues a record on the lines that follow. A fault of the source rejects
 * with E_INPUT and its line. A keyword of version 2, the kinds G and H, and noise data reject with E_UNSUPPORTED.
 * A line over MAX_TOUCHSTONE_LINE_CHARS, or more than MAX_TOUCHSTONE_RECORDS records, rejects with E_LIMIT.
 */
export function readTouchstone(text: string, ports?: number): TouchstoneData {
  if (ports !== undefined) checkPorts(ports);
  const warnings: string[] = [];
  const frequencies: number[] = [];
  const lines: number[] = [];
  const a: number[][] = [];
  const b: number[][] = [];
  let option: OptionLine | undefined;
  let count = ports;
  let need = 0;
  let held: { numbers: number[]; line: number } | undefined;
  let record: number[] = [];
  let recordLine = 0;
  let last = -1;

  const setPorts = (n: number): void => {
    count = n;
    need = 1 + 2 * n * n;
    for (let k = 0; k < n * n; k += 1) {
      a.push([]);
      b.push([]);
    }
  };
  if (ports !== undefined) setPorts(ports);

  const commit = (numbers: readonly number[], line: number): void => {
    if (frequencies.length === MAX_TOUCHSTONE_RECORDS) {
      throw new RenderError("E_LIMIT", `the file has more than ${MAX_TOUCHSTONE_RECORDS} data records (line ${line})`, { limit: "unregistered", line });
    }
    const frequency = numbers[0]!;
    if (frequency < 0) throw lineError(line, `the frequency ${frequency} is less than 0`);
    if (frequency <= last) throw lineError(line, `the frequency ${frequency} is not larger than the frequency ${last} before it`);
    last = frequency;
    const n = count!;
    for (let k = 0; k < n * n; k += 1) {
      const first = numbers[1 + 2 * k]!;
      if ((option!.format ?? "MA") === "MA" && first < 0) throw lineError(line, `the magnitude ${first} is less than 0`);
      // A file of two ports has the order S11, S21, S12, S22. Each other file has the row order.
      const index = n === 2 && (k === 1 || k === 2) ? 3 - k : k;
      a[index]!.push(first);
      b[index]!.push(numbers[2 + 2 * k]!);
    }
    frequencies.push(frequency);
    lines.push(line);
  };

  const feed = (numbers: number[], line: number): void => {
    const n = count!;
    if (n <= 2) {
      if (numbers.length !== need) {
        if (n === 2 && numbers.length === 5 && frequencies.length > 0) {
          throw unsupported(line, "a line of 5 numbers is noise data; the reader does not read noise data");
        }
        throw countError(line, `has ${numbers.length} number(s); a record of a file with ${n} port(s) has ${need}`);
      }
      commit(numbers, line);
      return;
    }
    if (record.length === 0) recordLine = line;
    for (const value of numbers) record.push(value);
    if (record.length > need) {
      throw countError(line, `has more numbers than the record that starts on line ${recordLine} needs; a record of ${n} ports has ${need}`);
    }
    if (record.length === need) {
      commit(record, recordLine);
      record = [];
    }
  };

  const dataLine = (numbers: number[], line: number): void => {
    if (count !== undefined) {
      feed(numbers, line);
      return;
    }
    if (held !== undefined) {
      // The first data line has 9 numbers. A second line of 8 numbers is a continuation line of four ports.
      setPorts(numbers.length === 8 ? 4 : 2);
      feed(held.numbers, held.line);
      held = undefined;
      feed(numbers, line);
      return;
    }
    if (numbers.length === 3) setPorts(1);
    else if (numbers.length === 7) setPorts(3);
    else if (numbers.length === 9) {
      held = { numbers: numbers.slice(), line };
      return;
    } else {
      throw countError(line, `has ${numbers.length} number(s); the first data line has 3, 7 or 9 numbers, or the option ports gives the count`);
    }
    feed(numbers, line);
  };

  const size = text.length;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  let line = 0;
  const lineNumbers: number[] = [];
  while (i < size) {
    line += 1;
    const start = i;
    let comment = -1;
    while (i < size) {
      const c = text.charCodeAt(i);
      if (c === 10 || c === 13) break;
      if (comment < 0 && c === 33) comment = i;
      i += 1;
      if (i - start > MAX_TOUCHSTONE_LINE_CHARS) {
        throw new RenderError("E_LIMIT", `line ${line} has more than ${MAX_TOUCHSTONE_LINE_CHARS} characters`, { limit: "unregistered", line });
      }
    }
    const bodyEnd = comment < 0 ? i : comment;
    if (i < size) i += text.charCodeAt(i) === 13 && i + 1 < size && text.charCodeAt(i + 1) === 10 ? 2 : 1;

    // Skip leading spaces/tabs to find first token.
    let p = start;
    while (p < bodyEnd) {
      const c = text.charCodeAt(p);
      if (c === 32 || c === 9) p += 1;
      else break;
    }
    if (p >= bodyEnd) continue;
    const headCh = text.charCodeAt(p);
    if (headCh === 91) {
      throw unsupported(line, "a keyword in brackets is a part of Touchstone version 2; the reader reads version 1 only");
    }
    if (headCh === 35) {
      if (option !== undefined) {
        addWarning(warnings, `line ${line}: the reader ignores a second option line`);
        continue;
      }
      const tokens = text.slice(p, bodyEnd).split(/[ \t]+/).filter((token) => token !== "");
      const rest = tokens[0]!.slice(1);
      option = readOptionLine(rest === "" ? tokens.slice(1) : [rest, ...tokens.slice(1)], line);
      continue;
    }
    if (option === undefined) throw lineError(line, "a data line comes before the option line; the option line starts with #");
    lineNumbers.length = 0;
    while (p < bodyEnd) {
      const tStart = p;
      while (p < bodyEnd) {
        const c = text.charCodeAt(p);
        if (c === 32 || c === 9) break;
        p += 1;
      }
      const value = parseCellSpan(text, tStart, p);
      if (value === undefined) {
        const token = text.slice(tStart, p);
        const shown = token.length > TOKEN_START_CHARS ? `${token.slice(0, TOKEN_START_CHARS)}...` : token;
        throw lineError(line, `"${shown}" is not a number`);
      }
      lineNumbers.push(value);
      while (p < bodyEnd) {
        const c = text.charCodeAt(p);
        if (c === 32 || c === 9) p += 1;
        else break;
      }
    }
    dataLine(lineNumbers, line);
  }
  if (held !== undefined) {
    setPorts(2);
    feed(held.numbers, held.line);
  }
  if (record.length > 0) {
    throw lineError(recordLine, `the file ends in the record that starts on this line; the record has ${record.length} of ${need} numbers`);
  }
  if (option === undefined || frequencies.length === 0) throw optionError("the file has no data record");
  return {
    unit: option.unit ?? "GHz",
    parameter: option.parameter ?? "S",
    format: option.format ?? "MA",
    resistance: option.resistance ?? 50,
    ports: count!,
    frequencies,
    lines,
    a,
    b,
    warnings,
  };
}

/** Checks the view, the params and the title. The reader checks the option ports. */
function checkOptions(options: TouchstoneOptions): void {
  if (options.view !== undefined && !TOUCHSTONE_VIEWS.includes(options.view)) {
    throw optionError(`option view must be one of ${TOUCHSTONE_VIEWS.join(", ")}`);
  }
  for (const key of ["params", "title"] as const) {
    if (options[key] !== undefined && typeof options[key] !== "string") throw optionError(`option ${key} must be a string`);
  }
}

/** One selected parameter: its index in the data and its name. */
interface Selected {
  index: number;
  name: string;
}

/** Reads the option params: names with a comma between them. Without the option, the selection is each parameter, or each reflection parameter for the view vswr. */
function selectParams(params: string | undefined, data: TouchstoneData, view: TouchstoneView): Selected[] {
  const n = data.ports;
  const kind = data.parameter;
  const selected: Selected[] = [];
  if (params === undefined) {
    for (let row = 1; row <= n; row += 1) {
      for (let column = 1; column <= n; column += 1) {
        if (view !== "vswr" || row === column) selected.push({ index: (row - 1) * n + (column - 1), name: `${kind}${row}${column}` });
      }
    }
    return selected;
  }
  const seen = new Set<number>();
  for (const part of params.split(",")) {
    const name = part.replace(/^[ \t]+/, "").replace(/[ \t]+$/, "");
    const shown = JSON.stringify(name);
    const match = PARAM_NAME_PATTERN.exec(name);
    if (match === null || match[1]!.toUpperCase() !== kind) {
      throw optionError(`option params: ${shown} is not a parameter name; a name is ${kind}, then the row and the column, such as ${kind}21`);
    }
    const row = Number(match[2]);
    const column = Number(match[3]);
    if (row > n || column > n) throw optionError(`option params: ${shown} names a port over the port count of the file, which is ${n}`);
    if (view === "vswr" && row !== column) {
      throw optionError(`option params: the view vswr is for a reflection parameter such as S11; ${shown} is not one`);
    }
    const index = (row - 1) * n + (column - 1);
    if (seen.has(index)) throw optionError(`option params: ${shown} is in the selection two times`);
    seen.add(index);
    selected.push({ index, name: `${kind}${row}${column}` });
  }
  return selected;
}

/**
 * Reads a Touchstone file and builds a figure of the plot subset. Each selected parameter gives one trace of lines
 * with the parameter name. The horizontal axis is the frequency in the unit of the file. The view `db` is the
 * default. The view `vswr` is for a reflection parameter of the kind S only. A point with no finite value in the
 * view is dropped, and the figure gets one warning with the count and the line of the first point. A selected
 * parameter with no point left rejects with E_INPUT.
 */
export function touchstoneToFigure(text: string, options: TouchstoneOptions = {}): { figure: TableFigure; warnings: string[] } {
  checkOptions(options);
  const data = readTouchstone(text, options.ports);
  const view = options.view ?? "db";
  if (view === "vswr" && data.parameter !== "S") {
    throw optionError(`the view vswr needs S-parameters; this file holds ${data.parameter}-parameters`);
  }
  const selected = selectParams(options.params, data, view);
  const convert = view === "db" ? toDb : view === "phase" ? toPhase : toVswr;
  const warnings = [...data.warnings];
  const rows = data.frequencies.length;
  let dropped = 0;
  let firstLine = Infinity;
  const traces = selected.map(({ index, name }) => {
    const first = data.a[index]!;
    const second = data.b[index]!;
    const x: number[] = [];
    const y: number[] = [];
    for (let j = 0; j < rows; j += 1) {
      const value = convert(data.format, first[j]!, second[j]!);
      if (value === undefined) {
        dropped += 1;
        if (data.lines[j]! < firstLine) firstLine = data.lines[j]!;
        continue;
      }
      x.push(data.frequencies[j]!);
      y.push(value);
    }
    if (y.length === 0) throw optionError(`the parameter ${name} has no point with a finite value in the view ${view}`);
    return { type: "scatter", mode: "lines", name, x, y };
  });
  if (dropped > 0) {
    addWarning(warnings, `line ${firstLine}: the view ${view} drops ${dropped} point(s) that have no finite value; the first point is on this line`);
  }
  const layout: Record<string, unknown> = {};
  if (options.title !== undefined) layout.title = { text: options.title };
  layout.xaxis = { title: { text: `Frequency (${data.unit})` } };
  layout.yaxis = { title: { text: AXIS_TITLES[view] } };
  return { figure: { data: traces, layout }, warnings };
}

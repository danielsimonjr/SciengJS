import { RenderError } from "../errors.ts";
import { TABLE_TYPES } from "../option-limits.ts";
import { defaultColor } from "./plotter.ts";

export { TABLE_TYPES } from "../option-limits.ts";

/** The largest count of data records of a table. */
export const MAX_TABLE_ROWS = 100000;
/** The largest count of fields of one record. */
export const MAX_TABLE_COLUMNS = 256;
/** The largest length of one field, in UTF-16 code units. */
export const MAX_FIELD_CHARS = 1024;
/** The largest count of bars of a bar figure. */
export const MAX_BARS = 5000;

/** The options of a table figure. `x` and `y` select columns by name, or by number from 1. */
export interface TableOptions {
  x?: string | undefined;
  y?: string | undefined;
  type?: (typeof TABLE_TYPES)[number] | undefined;
  header?: boolean | undefined;
  title?: string | undefined;
}

/** A figure of the plot subset. */
export interface TableFigure {
  data: Array<Record<string, unknown>>;
  layout: Record<string, unknown>;
}

const DATE_PATTERN = /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}/;
const COLUMN_NUMBER_PATTERN = /^[1-9]\d{0,3}$/;
const CELL_START_CHARS = 40;

function inputError(message: string, line?: number): RenderError {
  return new RenderError("E_INPUT", message, line === undefined ? {} : { line });
}

function limitError(message: string, line: number): RenderError {
  return new RenderError("E_LIMIT", message, { limit: "unregistered", line });
}

/** Internal RFC 4180 table scanner starting at `startIndex` and `startLine`. */
function scanTableFrom(
  text: string,
  startIndex: number,
  startLine: number,
  separator: string,
  onRecord: (fields: string[], line: number) => void,
): void {
  const n = text.length;
  let i = startIndex;
  let line = startLine;
  const isEnd = (c: string | undefined): boolean => c === "\n" || c === "\r";
  while (i < n) {
    if (isEnd(text[i])) {
      i += text[i] === "\r" && text[i + 1] === "\n" ? 2 : 1;
      line += 1;
      continue;
    }
    const recordLine = line;
    const fields: string[] = [];
    for (;;) {
      if (fields.length === MAX_TABLE_COLUMNS) {
        throw limitError(`line ${recordLine} has more than ${MAX_TABLE_COLUMNS} fields`, recordLine);
      }
      let value: string;
      if (text[i] === '"') {
        const quoteLine = line;
        let done = "";
        let start = i + 1;
        let length = 0;
        i = start;
        for (;;) {
          if (i >= n) throw inputError(`the quote that opens on line ${quoteLine} does not close`, quoteLine);
          const c = text[i];
          if (c === '"') {
            if (text[i + 1] !== '"') break;
            // A quote pair: keep the first quote and skip the second.
            done += text.slice(start, i + 1);
            i += 2;
            start = i;
          } else {
            if (c === "\n" || (c === "\r" && text[i + 1] !== "\n")) line += 1;
            i += 1;
          }
          length += 1;
          if (length > MAX_FIELD_CHARS) {
            throw limitError(`a field that starts on line ${quoteLine} has more than ${MAX_FIELD_CHARS} characters`, quoteLine);
          }
        }
        value = done + text.slice(start, i);
        i += 1;
        if (i < n && text[i] !== separator && !isEnd(text[i])) {
          throw inputError(`line ${line} has text after the closing quote of a field`, line);
        }
      } else {
        const start = i;
        while (i < n && text[i] !== separator && !isEnd(text[i])) {
          if (text[i] === '"') throw inputError(`line ${line} has a quote in a field with no quotes`, line);
          i += 1;
          if (i - start > MAX_FIELD_CHARS) {
            throw limitError(`a field on line ${line} has more than ${MAX_FIELD_CHARS} characters`, line);
          }
        }
        value = text.slice(start, i);
      }
      fields.push(value);
      if (i >= n || text[i] !== separator) break;
      i += 1;
    }
    if (i < n) {
      i += text[i] === "\r" && text[i + 1] === "\n" ? 2 : 1;
      line += 1;
    }
    onRecord(fields, recordLine);
  }
}

/**
 * Reads a table by RFC 4180 and gives each record to `onRecord` with the line of its start. The reader reads each
 * character once and keeps no record. A field in double quotes can hold the separator, a line end and a quote pair.
 * A record ends at CRLF, LF or CR. A line with no character is not a record. A byte order mark at the start is dropped.
 * A bad quote rejects with E_INPUT. A field over MAX_FIELD_CHARS or a record over MAX_TABLE_COLUMNS rejects with E_LIMIT.
 */
export function scanTable(text: string, separator: string, onRecord: (fields: string[], line: number) => void): void {
  scanTableFrom(text, text.charCodeAt(0) === 0xfeff ? 1 : 0, 1, separator, onRecord);
}

const POW10: readonly number[] = [
  1, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15,
];

/**
 * Reads a finite decimal number from `text[s0..e0)` with optional leading/trailing blanks or tabs. Returns undefined
 * for any other text. Avoids substring slicing and `Number()` for decimals of at most 15 digits with no exponent.
 */
export function parseCellSpan(text: string, s0: number, e0: number): number | undefined {
  let start = s0;
  let end = e0;
  while (start < end) {
    const c = text.charCodeAt(start);
    if (c === 32 || c === 9) start += 1;
    else break;
  }
  while (end > start) {
    const c = text.charCodeAt(end - 1);
    if (c === 32 || c === 9) end -= 1;
    else break;
  }
  if (start >= end) return undefined;
  let i = start;
  let neg = false;
  const first = text.charCodeAt(i);
  if (first === 45) {
    neg = true;
    i += 1;
  } else if (first === 43) {
    i += 1;
  }
  let intVal = 0;
  let intDigits = 0;
  let totalDigits = 0;
  while (i < end) {
    const d = text.charCodeAt(i) - 48;
    if (d >= 0 && d <= 9) {
      if (totalDigits < 15) intVal = intVal * 10 + d;
      intDigits += 1;
      totalDigits += 1;
      i += 1;
    } else break;
  }
  let fracDigits = 0;
  if (i < end && text.charCodeAt(i) === 46) {
    i += 1;
    while (i < end) {
      const d = text.charCodeAt(i) - 48;
      if (d >= 0 && d <= 9) {
        if (totalDigits < 15) intVal = intVal * 10 + d;
        fracDigits += 1;
        totalDigits += 1;
        i += 1;
      } else break;
    }
  }
  if (intDigits === 0 && fracDigits === 0) return undefined;
  if (i === end) {
    if (totalDigits <= 15) {
      const val = fracDigits === 0 ? intVal : intVal / POW10[fracDigits]!;
      return neg ? -val : val;
    }
    const value = Number(text.slice(start, end));
    return Number.isFinite(value) ? value : undefined;
  }
  const e = text.charCodeAt(i);
  if (e !== 101 && e !== 69) return undefined;
  i += 1;
  if (i < end) {
    const s = text.charCodeAt(i);
    if (s === 43 || s === 45) i += 1;
  }
  let expDigits = 0;
  while (i < end) {
    const d = text.charCodeAt(i) - 48;
    if (d >= 0 && d <= 9) {
      expDigits += 1;
      i += 1;
    } else break;
  }
  if (expDigits === 0 || i !== end) return undefined;
  const value = Number(text.slice(start, end));
  return Number.isFinite(value) ? value : undefined;
}

/** Reads one cell as a finite decimal number. Blanks and tabs around the number are permitted. Any other cell gives undefined. The cell is never evaluated. */
export function parseCell(cell: string): number | undefined {
  return parseCellSpan(cell, 0, cell.length);
}

/** Finds the column of one selector: a name of exactly one column, else a column number from 1. */
export function columnOf(selector: string, names: readonly string[], option: string): number {
  let found = -1;
  let count = 0;
  names.forEach((name, index) => {
    if (name !== selector) return;
    count += 1;
    if (found < 0) found = index;
  });
  if (count > 1) throw inputError(`option ${option}: ${JSON.stringify(selector)} names ${count} columns; select the column by its number`);
  if (count === 1) return found;
  if (COLUMN_NUMBER_PATTERN.test(selector) && Number(selector) <= names.length) return Number(selector) - 1;
  throw inputError(`option ${option}: ${JSON.stringify(selector)} names no column of the table`);
}

/** Reads the y option: one CSV record of column selectors. */
export function ySelectors(y: string): string[] {
  const records: string[][] = [];
  scanTable(y, ",", (fields) => records.push(fields));
  if (records.length === 0) throw inputError("option y must name one or more columns");
  if (records.length > 1) throw inputError("option y must be one record of column names, with no line end between them");
  return records[0]!;
}

function checkOptions(options: TableOptions): void {
  for (const key of ["x", "y", "title"] as const) {
    if (options[key] !== undefined && typeof options[key] !== "string") throw inputError(`option ${key} must be a string`);
  }
  if (options.header !== undefined && typeof options.header !== "boolean") throw inputError("option header must be true or false");
  if (options.type !== undefined && !TABLE_TYPES.includes(options.type)) {
    throw inputError(`option type must be one of ${TABLE_TYPES.join(", ")}`);
  }
}

/** The message of a cell that is not a number: its line, its column and the start of the cell. */
function cellError(cell: string, name: string, line: number): RenderError {
  const shown = cell.length > CELL_START_CHARS ? `${cell.slice(0, CELL_START_CHARS)}...` : cell;
  const date = DATE_PATTERN.test(cell.trim()) ? ". The plot stage has no date axis: convert each date to a number first" : "";
  return inputError(`line ${line}, column ${JSON.stringify(name)}: the cell "${shown}" is not a number${date}`, line);
}

/** Builds the shapes, the marker traces and the axis ranges of a bar figure. */
export function barFigure(xs: number[] | undefined, ys: number[][], names: string[], layout: Record<string, unknown>): TableFigure {
  const rows = ys[0]!.length;
  const series = ys.length;
  const x = xs ?? Array.from({ length: rows }, (_unused, j) => j + 1);
  const sorted = [...x].sort((a, b) => a - b);
  let gap = Infinity;
  for (let j = 1; j < sorted.length; j += 1) {
    const step = sorted[j]! - sorted[j - 1]!;
    if (step > 0 && step < gap) gap = step;
  }
  if (gap === Infinity) gap = 1;
  const width = (0.8 * gap) / series;
  const shapes: Array<Record<string, unknown>> = [];
  const data: Array<Record<string, unknown>> = [];
  let low = 0;
  let high = 0;
  ys.forEach((values, s) => {
    const color = defaultColor(s);
    const centers: number[] = [];
    values.forEach((value, j) => {
      const left = x[j]! - 0.4 * gap + s * width;
      shapes.push({ type: "rect", xref: "x", yref: "y", x0: left, x1: left + width, y0: 0, y1: value, fillcolor: color, line: { color, width: 0 } });
      centers.push(left + width / 2);
      if (value < low) low = value;
      if (value > high) high = value;
    });
    data.push({ type: "scatter", mode: "markers", name: names[s]!, x: centers, y: values, marker: { symbol: "square", size: 6, color } });
  });
  const pad = (high - low) * 0.05;
  const yRange = high === low ? [0, 1] : [low < 0 ? low - pad : 0, high > 0 ? high + pad : 0];
  const xRange = [sorted[0]! - gap / 2, sorted[sorted.length - 1]! + gap / 2];
  return {
    data,
    layout: {
      ...layout,
      shapes,
      xaxis: { range: xRange, ...(layout.xaxis as object | undefined) },
      yaxis: { range: yRange, ...(layout.yaxis as object | undefined) },
    },
  };
}

/**
 * Reads a table of numbers and builds a figure of the plot subset. Each y column gives one trace with the column name.
 * A cell of a selected column that is not a number rejects with E_INPUT and its line. A column that is not selected is
 * not read. A record whose field count differs from the first record rejects with E_INPUT. More than MAX_TABLE_ROWS
 * data records, or more than MAX_BARS bars, rejects with E_LIMIT.
 */
export function tableToFigure(text: string, separator: string, options: TableOptions = {}): TableFigure {
  checkOptions(options);
  const header = options.header !== false;
  let names: string[] | undefined;
  let xColumn: number | undefined;
  let yColumns: number[] = [];
  let xs: number[] | undefined;
  const ys: number[][] = [];
  let rows = 0;

  const select = (first: string[]): void => {
    const all = header ? first : first.map((_unused, index) => `column ${index + 1}`);
    names = all;
    if (options.x !== undefined) {
      xColumn = columnOf(options.x, all, "x");
      xs = [];
    }
    yColumns = options.y === undefined
      ? all.map((_unused, index) => index).filter((index) => index !== xColumn)
      : ySelectors(options.y).map((selector) => columnOf(selector, all, "y"));
    if (yColumns.length === 0) throw inputError("the table has no y column: the x column is its only column");
    const seen = new Set<number>(xColumn === undefined ? [] : [xColumn]);
    for (const column of yColumns) {
      if (seen.has(column)) throw inputError(`column ${JSON.stringify(all[column])} is in the selection two times`);
      seen.add(column);
      ys.push([]);
    }
  };

  const processRecord = (fields: string[], line: number): void => {
    if (names === undefined) {
      select(fields);
      if (header) return;
    }
    if (fields.length !== names!.length) {
      throw inputError(`line ${line} has ${fields.length} field(s); the first record has ${names!.length}`, line);
    }
    rows += 1;
    if (rows > MAX_TABLE_ROWS) throw limitError(`the table has more than ${MAX_TABLE_ROWS} data records (line ${line})`, line);
    if (xColumn !== undefined) {
      const value = parseCell(fields[xColumn]!);
      if (value === undefined) throw cellError(fields[xColumn]!, names![xColumn]!, line);
      xs!.push(value);
    }
    for (let k = 0; k < yColumns.length; k += 1) {
      const column = yColumns[k]!;
      const value = parseCell(fields[column]!);
      if (value === undefined) throw cellError(fields[column]!, names![column]!, line);
      ys[k]!.push(value);
    }
  };

  // Fast unquoted streaming path: parses numeric cells directly from source offsets without slicing field strings.
  // Falls back to RFC 4180 scanTable from the current line whenever a double-quote appears.
  const n = text.length;
  const sepCode = separator.charCodeAt(0);
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  let line = 1;
  const fStarts = new Int32Array(MAX_TABLE_COLUMNS);
  const fEnds = new Int32Array(MAX_TABLE_COLUMNS);
  let fallbackAt = -1;
  let fallbackLine = 1;

  while (i < n) {
    const ch0 = text.charCodeAt(i);
    if (ch0 === 10 || ch0 === 13) {
      i += ch0 === 13 && i + 1 < n && text.charCodeAt(i + 1) === 10 ? 2 : 1;
      line += 1;
      continue;
    }
    const lineStart = i;
    const recordLine = line;
    let fieldCount = 0;
    let sawQuote = false;
    for (;;) {
      if (fieldCount === MAX_TABLE_COLUMNS) {
        throw limitError(`line ${recordLine} has more than ${MAX_TABLE_COLUMNS} fields`, recordLine);
      }
      if (i < n && text.charCodeAt(i) === 34) {
        sawQuote = true;
        break;
      }
      const start = i;
      while (i < n) {
        const c = text.charCodeAt(i);
        if (c === sepCode || c === 10 || c === 13) break;
        if (c === 34) throw inputError(`line ${line} has a quote in a field with no quotes`, line);
        i += 1;
        if (i - start > MAX_FIELD_CHARS) {
          throw limitError(`a field on line ${line} has more than ${MAX_FIELD_CHARS} characters`, line);
        }
      }
      fStarts[fieldCount] = start;
      fEnds[fieldCount] = i;
      fieldCount += 1;
      if (i >= n || text.charCodeAt(i) !== sepCode) break;
      i += 1;
    }
    if (sawQuote) {
      fallbackAt = lineStart;
      fallbackLine = recordLine;
      break;
    }
    if (i < n) {
      const endCh = text.charCodeAt(i);
      i += endCh === 13 && i + 1 < n && text.charCodeAt(i + 1) === 10 ? 2 : 1;
      line += 1;
    }
    if (names === undefined) {
      const firstFields = new Array<string>(fieldCount);
      for (let c = 0; c < fieldCount; c += 1) firstFields[c] = text.slice(fStarts[c]!, fEnds[c]!);
      select(firstFields);
      if (header) continue;
    }
    if (fieldCount !== names!.length) {
      throw inputError(`line ${recordLine} has ${fieldCount} field(s); the first record has ${names!.length}`, recordLine);
    }
    rows += 1;
    if (rows > MAX_TABLE_ROWS) throw limitError(`the table has more than ${MAX_TABLE_ROWS} data records (line ${recordLine})`, recordLine);
    if (xColumn !== undefined) {
      const value = parseCellSpan(text, fStarts[xColumn]!, fEnds[xColumn]!);
      if (value === undefined) throw cellError(text.slice(fStarts[xColumn]!, fEnds[xColumn]!), names![xColumn]!, recordLine);
      xs!.push(value);
    }
    for (let k = 0; k < yColumns.length; k += 1) {
      const col = yColumns[k]!;
      const value = parseCellSpan(text, fStarts[col]!, fEnds[col]!);
      if (value === undefined) throw cellError(text.slice(fStarts[col]!, fEnds[col]!), names![col]!, recordLine);
      ys[k]!.push(value);
    }
  }
  if (fallbackAt >= 0) {
    scanTableFrom(text, fallbackAt, fallbackLine, separator, processRecord);
  }
  if (names === undefined || rows === 0) throw inputError("the table has no data record");

  const all: string[] = names;
  const traceNames = yColumns.map((column) => all[column]!);
  const layout: Record<string, unknown> = {};
  if (options.title !== undefined) layout.title = { text: options.title };
  if (xColumn !== undefined) layout.xaxis = { title: { text: all[xColumn]! } };
  if (traceNames.length === 1) layout.yaxis = { title: { text: traceNames[0]! } };

  if (options.type === "bar") {
    if (rows * ys.length > MAX_BARS) {
      throw new RenderError("E_LIMIT", `a bar figure of ${rows * ys.length} bars is over the limit of ${MAX_BARS} bars`, { limit: "unregistered" });
    }
    return barFigure(xs, ys, traceNames, layout);
  }
  const mode = options.type === "scatter" ? "markers" : "lines";
  const data = ys.map((values, k) => ({ type: "scatter", mode, name: traceNames[k]!, ...(xs === undefined ? {} : { x: xs }), y: values }));
  return { data, layout };
}

import { RenderError } from "../errors.ts";
import type { TableFigure } from "../plot/table.ts";
import { readCdf, type CdfFile, type CdfVariable } from "./records.ts";
import { epoch16ToUnixMs, epochToUnixMs, tt2000ToUnixMs } from "./time.ts";
import { readValues, valuesInRecord, type CdfValues } from "./values.ts";

/** The largest number of records of one variable in a figure. */
export const MAX_CDF_PLOT_RECORDS = 100000;
/** The largest number of traces in a figure. */
export const MAX_CDF_TRACES = 16;
/** The largest length of the option y. */
export const CDF_Y_MAX = 1000;
/** The largest length of the option x: the length of a name field. */
export const CDF_X_MAX = 256;
/** The largest length of the option title. */
const TITLE_MAX = 200;
/** The forms of a time variable on the horizontal axis. */
export const CDF_TIMES = ["seconds", "date"] as const;
/** The most variable names in the message of a render with no y. */
const NAMES_SHOWN = 10;

/** The options of a figure of a CDF file. */
export interface CdfPlotOptions {
  /** The variable of the horizontal axis. Without it, the horizontal value is the record number, from 0. */
  x?: string | undefined;
  /** One or more variable names, with a comma between them. */
  y?: string | undefined;
  /** The form of a time variable on the horizontal axis. The default is `seconds`. */
  time?: (typeof CDF_TIMES)[number] | undefined;
  title?: string | undefined;
}

function input(message: string): RenderError {
  return new RenderError("E_INPUT", message);
}

function checkText(value: unknown, name: string, max: number): void {
  if (value !== undefined && (typeof value !== "string" || value.length < 1 || value.length > max)) throw input(`option ${name} must be a string of 1 to ${max} characters`);
}

function checkOptions(options: CdfPlotOptions): void {
  checkText(options.y, "y", CDF_Y_MAX);
  checkText(options.x, "x", CDF_X_MAX);
  checkText(options.title, "title", TITLE_MAX);
  if (options.time !== undefined && !CDF_TIMES.includes(options.time)) throw input(`option time must be ${CDF_TIMES.join(" or ")}`);
}

/** Finds a variable by its name, and checks the properties that each variable of a figure needs. */
function select(file: CdfFile, name: string, option: "x" | "y"): CdfVariable {
  const variable = file.variables.find((item) => item.name === name);
  if (variable === undefined) throw input(`option ${option}: the file has no variable ${name}`);
  if (variable.type.kind === "char") throw input(`option ${option}: the variable ${name} has the string type ${variable.type.name}`);
  if (variable.elements !== 1) throw input(`option ${option}: the variable ${name} has ${variable.elements} elements in a value; the figure needs 1`);
  if (variable.records > MAX_CDF_PLOT_RECORDS) throw new RenderError("E_LIMIT", `the variable ${name} has ${variable.records} records; the limit of a figure is ${MAX_CDF_PLOT_RECORDS}`, { limit: "unregistered" });
  return variable;
}

function isTime(variable: CdfVariable): boolean {
  return variable.type.kind === "epoch" || variable.type.kind === "epoch16" || variable.type.kind === "tt2000";
}

/** The first value of the FILLVAL attribute of a variable, as the number and as the exact whole number that the values hold. */
function fillOf(variable: CdfVariable): { number: number | undefined; exact: bigint | undefined } {
  const entry = variable.attributes.find((item) => item.name === "FILLVAL");
  const first = entry === undefined || typeof entry.value === "string" ? undefined : entry.value[0];
  if (first === undefined) return { number: undefined, exact: undefined };
  if (typeof first === "string") {
    // A string is a whole number of 64 bits, or a number that is not finite.
    return /^-?\d+$/.test(first) ? { number: undefined, exact: BigInt(first) } : { number: undefined, exact: undefined };
  }
  // A value of 4 bytes is compared as a number of 4 bytes, so a fill value of 8 bytes applies to it.
  return { number: variable.type.kind === "float" && variable.type.bytes === 4 ? Math.fround(first) : first, exact: undefined };
}

/** The values of a variable with no time type: NaN marks a value that gives no point. */
function plainValues(variable: CdfVariable, values: CdfValues): number[] {
  const fill = fillOf(variable);
  const out: number[] = [];
  for (let k = 0; k < values.numbers.length; k++) {
    const value = values.numbers[k]!;
    const filled = values.exact !== undefined && fill.exact !== undefined ? !Number.isNaN(value) && values.exact[k] === fill.exact : value === fill.number;
    out.push(Number.isFinite(value) && !filled ? value : Number.NaN);
  }
  return out;
}

/** The horizontal values of a time variable: seconds from the first time with a value, or dates. NaN marks a time with no value. */
function timeValues(variable: CdfVariable, values: CdfValues, asDate: boolean, warnings: string[]): number[] {
  const { name } = variable;
  const kind = variable.type.kind;
  const count = values.numbers.length;
  const dates: Array<number | undefined> = [];
  let before = 0;
  let after = 0;
  for (let k = 0; k < count; k++) {
    if (kind === "epoch") dates.push(epochToUnixMs(values.numbers[k]!));
    else if (kind === "epoch16") dates.push(epoch16ToUnixMs(values.numbers[k]!, values.pico![k]!));
    else if (Number.isNaN(values.numbers[k]!)) dates.push(undefined);
    else {
      const date = tt2000ToUnixMs(values.exact![k]!);
      if (date.note === "before") before += 1;
      if (date.note === "after") after += 1;
      dates.push(date.ms);
    }
  }
  const first = dates.findIndex((date) => date !== undefined);
  if (first < 0) throw input(`the x variable ${name} has no time with a value`);
  if (asDate) {
    if (before > 0) warnings.push(`the x variable ${name}: ${before} value(s) are before 1972; the engine uses a difference of 10 seconds between TAI and UTC for them`);
    if (after > 0) warnings.push(`the x variable ${name}: ${after} value(s) are after 30 June 2026; the table of leap seconds of the engine can be old, and the engine uses 37 seconds for them`);
    return dates.map((date) => date ?? Number.NaN);
  }
  return dates.map((date, k) => {
    if (date === undefined) return Number.NaN;
    // The seconds come from the stored values, so a TT2000 difference counts each leap second and needs no table.
    if (kind === "epoch") return (values.numbers[k]! - values.numbers[first]!) / 1000;
    if (kind === "epoch16") return values.numbers[k]! - values.numbers[first]! + (values.pico![k]! - values.pico![first]!) / 1e12;
    return Number(values.exact![k]! - values.exact![first]!) / 1e9;
  });
}

/** The index text of each value of a record in row order: "[0]" or "[1,2]". A variable with one value has no index. */
function indexTexts(variable: CdfVariable): string[] {
  const sizes = variable.dims.filter((_size, k) => variable.dimVarys[k] === true);
  let texts = [""];
  for (const size of sizes) texts = texts.flatMap((text) => Array.from({ length: size }, (_v, k) => (text === "" ? `${k}` : `${text},${k}`)));
  return sizes.length === 0 ? [""] : texts.map((text) => `[${text}]`);
}

function namedSeries(file: CdfFile, options: CdfPlotOptions): CdfVariable[] {
  if (options.y === undefined) {
    const names = file.variables.map((variable) => variable.name);
    const more = names.length > NAMES_SHOWN ? ` and ${names.length - NAMES_SHOWN} more` : "";
    throw input(`the option y is necessary: it names the variables to draw. The file has the variables ${names.slice(0, NAMES_SHOWN).join(", ")}${more}`);
  }

  // The variables of the traces.
  const selected: CdfVariable[] = [];
  let traces = 0;
  for (const part of options.y.split(",")) {
    const name = part.trim();
    if (name === "") throw input("option y: a name between two commas is empty");
    if (selected.some((variable) => variable.name === name)) throw input(`option y: the variable ${name} is in the list two times`);
    const variable = select(file, name, "y");
    if (isTime(variable)) throw input(`option y: the variable ${name} has the time type ${variable.type.name}; a time variable can be the x variable only`);
    if (variable.records === 0) throw input(`option y: the variable ${name} has no record`);
    traces += valuesInRecord(variable);
    selected.push(variable);
  }
  if (traces > MAX_CDF_TRACES) throw new RenderError("E_LIMIT", `the figure has ${traces} traces; the limit is ${MAX_CDF_TRACES}`, { limit: "unregistered" });
  return selected;
}

/** Prefer a series of several records. Try a single record only if the file has no usable longer series. */
function modelSeries(bytes: Uint8Array, file: CdfFile, x: CdfVariable | undefined, xs: number[] | undefined) {
  // Bound the search, including discarded fill values, to the value count of one full figure.
  let remaining = MAX_CDF_PLOT_RECORDS * MAX_CDF_TRACES;
  for (const multiple of [true, false]) {
    for (const variable of file.variables) {
      if (variable === x || isTime(variable) || variable.type.kind === "char" || variable.elements !== 1) continue;
      if (variable.sparse || variable.compression === "unknown" || variable.compression === "zstd") continue;
      if (!variable.segments.length || variable.records > MAX_CDF_PLOT_RECORDS) continue;
      const records = variable.recordVariance ? variable.records : 1;
      if ((records > 1) !== multiple || (xs && records !== xs.length)) continue;
      const width = valuesInRecord(variable);
      if (width > MAX_CDF_TRACES) continue;
      remaining -= records * width;
      if (remaining < 0) throw input("automatic CDF selection reached the figure size limit. Set option y to choose a variable");
      const result = readValues(bytes, file, variable);
      const ys = plainValues(variable, result.values);
      // Each vector component needs a point with both coordinates present.
      const present = new Set<number>();
      for (let i = 0; i < ys.length && present.size < width; i++) {
        if (Number.isFinite(ys[i]) && (!xs || Number.isFinite(xs[Math.floor(i / width)]))) present.add(i % width);
      }
      if (present.size === width) return { variable, ys, ...result };
    }
  }
  throw input("the CDF file has no numeric series suitable for the selected horizontal axis");
}

/**
 * Builds a figure of the plot subset from the variables of a CDF file. The option `y` names the variables of the
 * traces and `x` names the variable of the horizontal axis. A time variable as `x` gives seconds from its first value,
 * or dates in UTC on a date axis with `time: "date"`. A value with no number gives no point. The record reader and
 * the value reader check the file, so their rejections apply.
 */
export function cdfToFigure(bytes: Uint8Array, options: CdfPlotOptions = {}): { figure: TableFigure; warnings: string[] } {
  return cdfPlotFigure(bytes, options, false);
}

/** Only a worker rendering a model file can select a default series when the caller omits y. */
export function cdfPlotFigure(bytes: Uint8Array, options: CdfPlotOptions, fromModel: boolean): { figure: TableFigure; warnings: string[] } {
  checkOptions(options);
  const file = readCdf(bytes);
  const warnings = [...file.warnings];
  if (file.variables.length === 0) throw input("the file has no variable");
  const automatic = fromModel && options.y === undefined;
  const selected = automatic ? [] : namedSeries(file, options);

  // The variable of the horizontal axis.
  const asDate = options.time === "date";
  let xVariable: CdfVariable | undefined;
  if (options.x === undefined) {
    if (asDate) throw input("option time: the value date needs the option x with a time variable");
  } else {
    xVariable = select(file, options.x, "x");
    const inRecord = valuesInRecord(xVariable);
    if (inRecord !== 1) throw input(`option x: the variable ${xVariable.name} has ${inRecord} values in a record; the horizontal axis needs 1`);
    if (asDate && !isTime(xVariable)) throw input(`option time: the value date needs a time variable as x; the variable ${xVariable.name} has the type ${xVariable.type.name}`);
  }

  const read = selected.map((variable) => {
    const result = readValues(bytes, file, variable);
    warnings.push(...result.warnings);
    return result.values;
  });
  let xs: number[] | undefined;
  if (xVariable !== undefined) {
    const result = readValues(bytes, file, xVariable);
    warnings.push(...result.warnings);
    for (let k = 0; k < selected.length; k++) {
      if (read[k]!.records !== result.values.records) {
        throw input(`the variable ${selected[k]!.name} has ${read[k]!.records} record(s), and the x variable ${xVariable.name} has ${result.values.records}`);
      }
    }
    xs = isTime(xVariable) ? timeValues(xVariable, result.values, asDate, warnings) : plainValues(xVariable, result.values);
    const none = xs.reduce((sum, value) => (Number.isNaN(value) ? sum + 1 : sum), 0);
    if (none > 0) warnings.push(`the x variable ${xVariable.name}: ${none} record(s) have no value and give no point`);
  }

  let automaticValues: number[] | undefined;
  if (automatic) {
    const choice = modelSeries(bytes, file, xVariable, xs);
    selected.push(choice.variable);
    read.push(choice.values);
    automaticValues = choice.ys;
    warnings.unshift(`Selected CDF variable ${choice.variable.name} for y. Set option y to choose a different series.`);
    warnings.push(...choice.warnings);
  }

  const data: Array<Record<string, unknown>> = [];
  selected.forEach((variable, k) => {
    const values = read[k]!;
    const ys = automaticValues ?? plainValues(variable, values);
    const texts = indexTexts(variable);
    let dropped = 0;
    for (let position = 0; position < values.perRecord; position++) {
      const x: number[] = [];
      const y: number[] = [];
      for (let record = 0; record < values.records; record++) {
        const horizontal = xs === undefined ? record : xs[record]!;
        if (Number.isNaN(horizontal)) continue;
        const value = ys[record * values.perRecord + position]!;
        if (Number.isNaN(value)) {
          dropped += 1;
          continue;
        }
        x.push(horizontal);
        y.push(value);
      }
      const name = `${variable.name}${texts[position]!}`;
      if (y.length === 0) throw input(`the trace ${name} has no point`);
      data.push({ type: "scatter", mode: automatic && y.length === 1 ? "markers" : "lines", name, x, y });
    }
    if (dropped > 0) warnings.push(`the variable ${variable.name}: ${dropped} value(s) give no point, because they are not finite or are the fill value`);
  });

  const layout: Record<string, unknown> = {};
  if (options.title !== undefined) layout.title = { text: options.title };
  if (xVariable !== undefined) {
    const text = !isTime(xVariable) ? xVariable.name : asDate ? `${xVariable.name} (UTC)` : `${xVariable.name}, seconds from the first value`;
    layout.xaxis = { ...(asDate ? { type: "date" } : {}), title: { text } };
  }
  if (selected.length === 1) layout.yaxis = { title: { text: selected[0]!.name } };
  return { figure: { data, layout }, warnings };
}

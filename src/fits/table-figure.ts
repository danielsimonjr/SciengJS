import { RenderError } from "../errors.ts";
import { barFigure, columnOf, MAX_BARS, MAX_TABLE_ROWS, TABLE_TYPES, ySelectors, type TableFigure } from "../plot/table.ts";
import type { FitsUnit } from "./reader.ts";
import { checkDrawable, columnLabel, describeTable, isDrawable, readColumn, type FitsColumn } from "./table.ts";

/** The largest count of points of the selected y columns of one figure. */
export const MAX_FITS_POINTS = 1000000;
/** The names of the options of a figure of a table, without `hdu`. */
export const TABLE_OPTION_NAMES: readonly string[] = ["x", "y", "type", "title"];

/** The options of a figure of a table. `x` and `y` select columns by name, or by number from 1. */
export interface FitsTableOptions {
  x?: string;
  y?: string;
  type?: (typeof TABLE_TYPES)[number];
  title?: string;
}

/** Reads the options x, y, type and title of a figure of a table. A value of the wrong kind rejects with E_INPUT. The function ignores each other name. */
export function readTableOptions(options: Record<string, unknown>): FitsTableOptions {
  const out: FitsTableOptions = {};
  for (const key of ["x", "y", "title"] as const) {
    const value: unknown = options[key];
    if (value === undefined) continue;
    if (typeof value !== "string") throw new RenderError("E_INPUT", `option ${key} must be a string`);
    out[key] = value;
  }
  const type: unknown = options.type;
  if (type !== undefined) {
    if (!(TABLE_TYPES as readonly unknown[]).includes(type)) throw new RenderError("E_INPUT", `option type must be one of ${TABLE_TYPES.join(", ")}`);
    out.type = type as (typeof TABLE_TYPES)[number];
  }
  return out;
}

/** The title of an axis: the name of the column, with its unit in parentheses when the column has one. */
function axisTitle(column: FitsColumn, name: string): { title: { text: string } } {
  return { title: { text: column.unit === undefined || column.unit === "" ? name : `${name} (${column.unit})` } };
}

/** The warning of the points with no value. */
function missingWarning(count: number): string {
  return count === 1 ? "1 point has no value and is not in the figure" : `${count} points have no value and are not in the figure`;
}

/**
 * Reads the selected columns of one table unit and builds a figure of the plot subset. Each y column gives one trace
 * with the column name. Without `y`, the figure shows each number column that is not the x column. Without `x`, the
 * horizontal value is the row number from 1. A point with a missing x or y value is dropped from its trace. A bar
 * figure drops the row from each trace. The figure gets one warning with the count of the dropped points. The row
 * limit, the point limit and the bar limit reject with E_LIMIT before a value is read. A fault of the selection, a
 * table with no row and a trace with no point reject with E_INPUT.
 */
export function fitsTableToFigure(bytes: Uint8Array, unit: FitsUnit, options: FitsTableOptions): { figure: TableFigure; warnings: string[] } {
  const table = describeTable(unit);
  const where = `unit ${table.unit}`;
  const rows = table.rows;
  if (rows > MAX_TABLE_ROWS) throw new RenderError("E_LIMIT", `${where}: the table has ${rows} rows; a figure shows ${MAX_TABLE_ROWS} rows at most`, { limit: "unregistered" });
  if (rows === 0) throw new RenderError("E_INPUT", `${where}: the table has no row`);
  const names = table.columns.map((column) => column.name ?? `column ${column.number}`);
  const xIndex = options.x === undefined ? undefined : columnOf(options.x, names, "x");
  const yIndexes =
    options.y === undefined
      ? table.columns.map((_unused, index) => index).filter((index) => index !== xIndex && isDrawable(table, table.columns[index]!))
      : ySelectors(options.y).map((selector) => columnOf(selector, names, "y"));
  if (yIndexes.length === 0) throw new RenderError("E_INPUT", `${where} has no number column for the vertical axis`);
  const seen = new Set<number>(xIndex === undefined ? [] : [xIndex]);
  for (const index of yIndexes) {
    if (seen.has(index)) throw new RenderError("E_INPUT", `column ${JSON.stringify(names[index])} is in the selection two times`);
    seen.add(index);
  }
  for (const index of seen) checkDrawable(table, table.columns[index]!);
  const points = rows * yIndexes.length;
  if (points > MAX_FITS_POINTS) throw new RenderError("E_LIMIT", `${where}: the selected columns hold ${points} points; a figure shows ${MAX_FITS_POINTS} points at most`, { limit: "unregistered" });
  const bar = options.type === "bar";
  if (bar && points > MAX_BARS) throw new RenderError("E_LIMIT", `a bar figure of ${points} bars is over the limit of ${MAX_BARS} bars`, { limit: "unregistered" });

  const xValues = xIndex === undefined ? undefined : readColumn(bytes, unit, table, table.columns[xIndex]!);
  const yValues = yIndexes.map((index) => readColumn(bytes, unit, table, table.columns[index]!));
  const xAt = (row: number): number => (xValues === undefined ? row + 1 : xValues[row]!);
  const traceNames = yIndexes.map((index) => names[index]!);
  const layout: Record<string, unknown> = {};
  if (options.title !== undefined) layout.title = { text: options.title };
  if (xIndex !== undefined) layout.xaxis = axisTitle(table.columns[xIndex]!, names[xIndex]!);
  if (yIndexes.length === 1) layout.yaxis = axisTitle(table.columns[yIndexes[0]!]!, traceNames[0]!);
  let dropped = 0;

  if (bar) {
    const xs: number[] = [];
    const ys: number[][] = yValues.map(() => []);
    for (let row = 0; row < rows; row++) {
      if (Number.isNaN(xAt(row)) || yValues.some((values) => Number.isNaN(values[row]!))) {
        dropped += yValues.length;
        continue;
      }
      xs.push(xAt(row));
      yValues.forEach((values, k) => ys[k]!.push(values[row]!));
    }
    if (xs.length === 0) throw new RenderError("E_INPUT", `${where}: the table has no row with a value in each selected column`);
    return { figure: barFigure(xs, ys, traceNames, layout), warnings: dropped === 0 ? [] : [missingWarning(dropped)] };
  }
  const mode = options.type === "scatter" ? "markers" : "lines";
  const data = yValues.map((values, k) => {
    const x: number[] = [];
    const y: number[] = [];
    for (let row = 0; row < rows; row++) {
      if (Number.isNaN(xAt(row)) || Number.isNaN(values[row]!)) {
        dropped += 1;
        continue;
      }
      x.push(xAt(row));
      y.push(values[row]!);
    }
    if (y.length === 0) throw new RenderError("E_INPUT", `${where}: the column ${columnLabel(table.columns[yIndexes[k]!]!)} has no value for the figure`);
    return { type: "scatter", mode, name: traceNames[k]!, x, y };
  });
  return { figure: { data, layout }, warnings: dropped === 0 ? [] : [missingWarning(dropped)] };
}

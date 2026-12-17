// The builders of the FITS table test files: a binary table and an ASCII table as one unit each. The builders write
// the keywords and the big-endian values of the FITS standard, so the files need no download.
import { ascii, card, extensionCards, unit } from "./fits-files.ts";

/** One column of a binary table: its TFORM value, its values and the other cards of the column, such as TSCALn. */
export interface BinaryColumn {
  form: string;
  name?: string;
  unit?: string;
  /** One entry for each row: a number, or the raw bytes of the field. */
  values: readonly (number | bigint | string | readonly number[])[];
  /** Cards of the column: the text `#` in a keyword becomes the column number. */
  more?: readonly (readonly [string, string | number | boolean])[];
}

/** The byte count of one element of each type letter. */
const ELEMENT: Readonly<Record<string, number>> = { L: 1, X: 1, B: 1, I: 2, J: 4, K: 8, A: 1, E: 4, D: 8, C: 8, M: 16, P: 8, Q: 16 };

/** The byte count of a field of a binary table. */
function fieldBytes(form: string): number {
  const match = /^(\d*)([A-Z])/.exec(form)!;
  const repeat = match[1] === "" ? 1 : Number(match[1]);
  return match[2] === "X" ? Math.ceil(repeat / 8) : repeat * ELEMENT[match[2]!]!;
}

/** Writes one value of a binary table at the position. A list of numbers and a string are raw bytes. */
function put(view: DataView, at: number, form: string, value: number | bigint | string | readonly number[]): void {
  if (typeof value === "string") {
    for (let i = 0; i < value.length; i++) view.setUint8(at + i, value.charCodeAt(i));
    return;
  }
  if (typeof value === "object") {
    value.forEach((byte, i) => view.setUint8(at + i, byte));
    return;
  }
  const letter = /[A-Z]/.exec(form)![0];
  if (letter === "B") view.setUint8(at, Number(value));
  else if (letter === "I") view.setInt16(at, Number(value));
  else if (letter === "J") view.setInt32(at, Number(value));
  else if (letter === "K") view.setBigInt64(at, BigInt(value));
  else if (letter === "E") view.setFloat32(at, Number(value));
  else view.setFloat64(at, Number(value));
}

/** The cards of the columns: TFORMn, TTYPEn, TUNITn and the other cards of each column. */
function columnCards(columns: readonly { form: string; name?: string; unit?: string; more?: readonly (readonly [string, string | number | boolean])[] }[]): string[] {
  return columns.flatMap((column, i) => [
    card(`TFORM${i + 1}`, column.form),
    ...(column.name === undefined ? [] : [card(`TTYPE${i + 1}`, column.name)]),
    ...(column.unit === undefined ? [] : [card(`TUNIT${i + 1}`, column.unit)]),
    ...(column.more ?? []).map(([keyword, value]) => card(keyword.replace("#", String(i + 1)), value)),
  ]);
}

/** One binary table unit. Each column has the same count of values. `heap` is the count of heap bytes after the rows. */
export function binaryTable(columns: readonly BinaryColumn[], options: { name?: string; heap?: number; more?: readonly string[] } = {}): Uint8Array {
  const widths = columns.map((column) => fieldBytes(column.form));
  const rowBytes = widths.reduce((sum, width) => sum + width, 0);
  const rows = columns[0]?.values.length ?? 0;
  const heap = options.heap ?? 0;
  const data = new Uint8Array(rowBytes * rows + heap);
  const view = new DataView(data.buffer);
  for (let row = 0; row < rows; row++) {
    let at = row * rowBytes;
    columns.forEach((column, i) => {
      put(view, at, column.form, column.values[row]!);
      at += widths[i]!;
    });
  }
  const cards = [...extensionCards("BINTABLE", 8, [rowBytes, rows], heap), card("TFIELDS", columns.length), ...columnCards(columns), ...(options.name === undefined ? [] : [card("EXTNAME", options.name)]), ...(options.more ?? [])];
  return unit(cards, data);
}

/** One column of an ASCII table: its TFORM value and the text of its field in each row. A text is put at the right of the field. */
export interface AsciiColumn {
  form: string;
  name?: string;
  unit?: string;
  fields: readonly string[];
  more?: readonly (readonly [string, string | number | boolean])[];
}

/** One ASCII table unit. One blank is between two fields. */
export function asciiTable(columns: readonly AsciiColumn[], options: { name?: string } = {}): Uint8Array {
  const widths = columns.map((column) => Number(/^[A-Z](\d+)/.exec(column.form)![1]));
  const starts: number[] = [];
  let rowBytes = 0;
  widths.forEach((width, i) => {
    starts.push(rowBytes + 1);
    rowBytes += width + (i < widths.length - 1 ? 1 : 0);
  });
  const rows = columns[0]?.fields.length ?? 0;
  let text = "";
  for (let row = 0; row < rows; row++) text += columns.map((column, i) => column.fields[row]!.padStart(widths[i]!, " ").slice(0, widths[i]!)).join(" ");
  const cards = [
    ...extensionCards("TABLE", 8, [rowBytes, rows]),
    card("TFIELDS", columns.length),
    ...columns.map((_unused, i) => card(`TBCOL${i + 1}`, starts[i]!)),
    ...columnCards(columns),
    ...(options.name === undefined ? [] : [card("EXTNAME", options.name)]),
  ];
  const data = ascii(text);
  // The fill of an ASCII table is blanks.
  const filled = new Uint8Array(Math.ceil(data.byteLength / 2880) * 2880).fill(0x20);
  filled.set(data);
  return unit(cards, filled);
}

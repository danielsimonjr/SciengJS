import { RenderError } from "../errors.ts";
import type { FitsCard } from "./cards.ts";
import { findCard, type FitsFile, type FitsUnit } from "./reader.ts";

/** The largest value of TFIELDS. */
export const MAX_FIELDS = 999;
/** The byte count of one element of each type letter of a binary table. A field of X has one byte for each 8 bits. */
export const ELEMENT_BYTES: Readonly<Record<string, number>> = { L: 1, X: 1, B: 1, I: 2, J: 4, K: 8, A: 1, E: 4, D: 8, C: 8, M: 16, P: 8, Q: 16 };
/** The type letters of a binary table that a figure can show. */
const BINARY_NUMBERS = "BIJKED";
/** The type letters of an ASCII table that a figure can show. */
const ASCII_NUMBERS = "IFED";

/** A repeat count of 9 digits at most, a type letter and the text after it. */
const BINARY_FORMAT = /^(\d{0,9})([LXBIJKAEDCMPQ])(.*)$/;
/** A letter, a width of 9 digits at most and an optional count of decimals. */
const ASCII_FORMAT = /^([AIFED])(\d{1,9})(?:\.(\d{1,9}))?$/;
/** An integer with an optional sign. */
const INTEGER = /^[+-]?\d+$/;
/** A real number: a sign, digits, an optional point with digits, and an optional exponent with the letter E or D. Each part can match in one way only. */
const REAL = /^([+-]?)(\d*)(?:(\.)(\d*))?(?:[EDed]([+-]?\d+))?$/;

/** The format of a field of a binary table. */
export interface BinaryFormat {
  repeat: number;
  letter: string;
  /** The byte count of the field. */
  bytes: number;
}

/** The format of a field of an ASCII table. */
export interface AsciiFormat {
  letter: string;
  /** The character count of the field. */
  width: number;
  /** The count of decimals: 0 for the letters A and I. */
  decimals: number;
}

/**
 * Reads the TFORM value of a binary table: an optional repeat count, which is 1 by default, and one type letter. Text
 * after the letter is permitted for A, P and Q only. The repeat count of P and Q is 0 or 1. Another text gives undefined.
 */
export function readBinaryFormat(text: string): BinaryFormat | undefined {
  const match = BINARY_FORMAT.exec(text.trimEnd());
  if (match === null) return undefined;
  const letter = match[2]!;
  const repeat = match[1] === "" ? 1 : Number(match[1]);
  const descriptor = letter === "P" || letter === "Q";
  if (match[3] !== "" && letter !== "A" && !descriptor) return undefined;
  if (descriptor && repeat > 1) return undefined;
  const bytes = letter === "X" ? Math.ceil(repeat / 8) : repeat * ELEMENT_BYTES[letter]!;
  return { repeat, letter, bytes };
}

/** Reads the TFORM value of an ASCII table: Aw, Iw, Fw.d, Ew.d or Dw.d, with a width of 1 or more. Another text gives undefined. */
export function readAsciiFormat(text: string): AsciiFormat | undefined {
  const match = ASCII_FORMAT.exec(text.trimEnd());
  if (match === null) return undefined;
  const letter = match[1]!;
  const real = letter !== "A" && letter !== "I";
  if (real !== (match[3] !== undefined)) return undefined;
  const width = Number(match[2]);
  if (width < 1) return undefined;
  return { letter, width, decimals: real ? Number(match[3]) : 0 };
}

/**
 * Reads the field of a number column of an ASCII table. Blanks before the number and after it are permitted. A blank
 * field gives NaN. The letter I needs an integer. A real number with no decimal point has an implied point: its last
 * `decimals` digits are the fraction. An exponent has the letter E or D. A text that is no such number gives undefined.
 */
export function readAsciiNumber(field: string, letter: string, decimals: number): number | undefined {
  let start = 0;
  let end = field.length;
  while (start < end && field[start] === " ") start += 1;
  while (end > start && field[end - 1] === " ") end -= 1;
  if (start === end) return Number.NaN;
  const body = field.slice(start, end);
  if (letter === "I") return INTEGER.test(body) ? Number(body) : undefined;
  const match = REAL.exec(body);
  if (match === null) return undefined;
  const sign = match[1]!;
  const whole = match[2]!;
  const fraction = match[4] ?? "";
  if (whole === "" && fraction === "") return undefined;
  const power = Number(match[5] ?? "0") - (match[3] === undefined ? decimals : 0);
  return Number(`${sign}${whole}.${fraction}e${power}`);
}

/** One column of a table. */
export interface FitsColumn {
  /** The number of the column, from 1. */
  number: number;
  /** The value of TTYPEn, with no blanks at its end. */
  name?: string;
  /** The value of TFORMn, with no blanks at its end. */
  format: string;
  /** The value of TUNITn, with no blanks at its end. */
  unit?: string;
  letter: string;
  /** The repeat count of a field of a binary table. A field of an ASCII table has 1. */
  repeat: number;
  /** The position of the field in a row, from 0. */
  offset: number;
  /** The byte count of the field. */
  width: number;
  /** The count of decimals of a field of an ASCII table. */
  decimals: number;
  /** TSCALn, or 1. */
  scale: number;
  /** TZEROn, or 0. */
  zero: number;
  /** TNULLn: an integer of a binary table, as a number or as its digits, or the text of an ASCII table. */
  nullValue?: number | string;
}

/** The columns of one table unit. */
export interface FitsTable {
  /** The index of the unit. */
  unit: number;
  /** True for an ASCII table. */
  ascii: boolean;
  /** NAXIS1: the byte count of one row. */
  rowBytes: number;
  /** NAXIS2: the row count. */
  rows: number;
  columns: FitsColumn[];
}

/** Whether the unit is a tile-compressed image: a binary table with ZIMAGE of T. The engine does not read that convention. */
export function isTileImage(unit: FitsUnit): boolean {
  return unit.kind === "bintable" && findCard(unit.cards, "ZIMAGE")?.value === true;
}

/** Whether the unit is a table that the stage reads: a binary table or an ASCII table, and not a tile-compressed image. */
export function isTableUnit(unit: FitsUnit): boolean {
  return (unit.kind === "table" || unit.kind === "bintable") && !isTileImage(unit);
}

/** The text of the value of a card for a message. */
function shown(card: FitsCard | undefined): string {
  if (card === undefined) return "the header has no such card";
  return card.value === undefined ? "it has no value" : `it is ${JSON.stringify(card.value)}`;
}

/** The text of a string card with no blanks at its end, or undefined when the header has no such card. Another value rejects with E_INPUT. */
function stringOf(card: FitsCard | undefined, keyword: string, unit: number): string | undefined {
  if (card === undefined) return undefined;
  if (typeof card.value !== "string") throw new RenderError("E_INPUT", `unit ${unit}: ${keyword} must be a string; ${shown(card)}`);
  return card.value.trimEnd();
}

/**
 * Reads the table keywords of a unit of the kind `table` or `bintable` and gives its columns with their positions. The
 * function reads no data value. A fault of a keyword rejects with E_INPUT, and the message names the unit and the
 * keyword. The sum of the field widths of a binary table must be NAXIS1. Each field of an ASCII table must end in the row.
 */
export function describeTable(unit: FitsUnit): FitsTable {
  const at = unit.index;
  if (unit.kind !== "table" && unit.kind !== "bintable") throw new RenderError("E_INPUT", `unit ${at} is ${unit.kind === "image" ? "an" : "a"} ${unit.kind} unit, not a table`);
  const ascii = unit.kind === "table";
  if (unit.bitpix !== 8) throw new RenderError("E_INPUT", `unit ${at}: BITPIX of a table must be 8; it is ${unit.bitpix}`);
  if (unit.axes.length !== 2) throw new RenderError("E_INPUT", `unit ${at}: NAXIS of a table must be 2; it is ${unit.axes.length}`);
  if (unit.gcount !== 1) throw new RenderError("E_INPUT", `unit ${at}: GCOUNT of a table must be 1; it is ${unit.gcount}`);
  if (ascii && unit.pcount !== 0) throw new RenderError("E_INPUT", `unit ${at}: PCOUNT of an ASCII table must be 0; it is ${unit.pcount}`);
  const [rowBytes, rows] = unit.axes as [number, number];
  // The first card of each keyword, so that the read of a wide table stays linear.
  const cards = new Map<string, FitsCard>();
  for (const card of unit.cards) {
    if (!cards.has(card.keyword)) cards.set(card.keyword, card);
  }
  const fields = cards.get("TFIELDS");
  const count = fields?.value;
  if (!(typeof count === "number" && Number.isInteger(count) && count >= 0 && count <= MAX_FIELDS)) {
    throw new RenderError("E_INPUT", `unit ${at}: TFIELDS must be an integer from 0 to ${MAX_FIELDS}; ${shown(fields)}`);
  }
  const columns: FitsColumn[] = [];
  let offset = 0;
  for (let n = 1; n <= count; n++) {
    const formCard = cards.get(`TFORM${n}`);
    const format = stringOf(formCard, `TFORM${n}`, at);
    if (format === undefined) throw new RenderError("E_INPUT", `unit ${at}: TFORM${n} must be a string; ${shown(formCard)}`);
    let letter: string;
    let repeat = 1;
    let width: number;
    let decimals = 0;
    if (ascii) {
      const read = readAsciiFormat(format);
      if (read === undefined) throw new RenderError("E_INPUT", `unit ${at}: TFORM${n} is ${JSON.stringify(format)}; the format of an ASCII table is Aw, Iw, Fw.d, Ew.d or Dw.d`);
      const startCard = cards.get(`TBCOL${n}`);
      const start = startCard?.value;
      if (!(typeof start === "number" && Number.isInteger(start) && start >= 1)) {
        throw new RenderError("E_INPUT", `unit ${at}: TBCOL${n} must be an integer of 1 or more; ${shown(startCard)}`);
      }
      ({ letter, width, decimals } = read);
      offset = start - 1;
      if (offset + width > rowBytes) throw new RenderError("E_INPUT", `unit ${at}: the field of column ${n} ends at character ${offset + width}; NAXIS1 is ${rowBytes}`);
    } else {
      const read = readBinaryFormat(format);
      if (read === undefined) {
        throw new RenderError("E_INPUT", `unit ${at}: TFORM${n} is ${JSON.stringify(format)}; the format of a binary table is a repeat count and one of the letters ${Object.keys(ELEMENT_BYTES).join(", ")}`);
      }
      ({ letter, repeat } = read);
      width = read.bytes;
    }
    const name = stringOf(cards.get(`TTYPE${n}`), `TTYPE${n}`, at);
    const unitText = stringOf(cards.get(`TUNIT${n}`), `TUNIT${n}`, at);
    const scaleCard = cards.get(`TSCAL${n}`);
    if (scaleCard !== undefined && (typeof scaleCard.value !== "number" || scaleCard.value === 0)) {
      throw new RenderError("E_INPUT", `unit ${at}: TSCAL${n} must be a number that is not 0; ${shown(scaleCard)}`);
    }
    const zeroCard = cards.get(`TZERO${n}`);
    if (zeroCard !== undefined && typeof zeroCard.value !== "number") throw new RenderError("E_INPUT", `unit ${at}: TZERO${n} must be a number; ${shown(zeroCard)}`);
    const nullCard = cards.get(`TNULL${n}`);
    const nullValue = nullCard?.value;
    if (nullCard !== undefined) {
      if (ascii && typeof nullValue !== "string") throw new RenderError("E_INPUT", `unit ${at}: TNULL${n} of an ASCII table must be a string; ${shown(nullCard)}`);
      // An integer over the safe range stays as the text of its digits in the card.
      const integer = typeof nullValue === "number" ? Number.isInteger(nullValue) : typeof nullValue === "string" && INTEGER.test(nullValue);
      if (!ascii && !integer) throw new RenderError("E_INPUT", `unit ${at}: TNULL${n} of a binary table must be an integer; ${shown(nullCard)}`);
    }
    columns.push({
      number: n,
      ...(name === undefined ? {} : { name }),
      format,
      ...(unitText === undefined ? {} : { unit: unitText }),
      letter,
      repeat,
      offset,
      width,
      decimals,
      scale: (scaleCard?.value as number | undefined) ?? 1,
      zero: (zeroCard?.value as number | undefined) ?? 0,
      ...(nullValue === undefined ? {} : { nullValue: nullValue as number | string }),
    });
    if (!ascii) offset += width;
  }
  if (!ascii && offset !== rowBytes) throw new RenderError("E_INPUT", `unit ${at}: NAXIS1 is ${rowBytes}; the fields of the table have ${offset} bytes`);
  return { unit: at, ascii, rowBytes, rows, columns };
}

/** The name of a column for a message: its TTYPE value in quotes, or its number. */
export function columnLabel(column: FitsColumn): string {
  return column.name === undefined ? String(column.number) : JSON.stringify(column.name);
}

/** Whether a figure can show the column: a number type, and the repeat count 1 in a binary table. */
export function isDrawable(table: FitsTable, column: FitsColumn): boolean {
  return table.ascii ? ASCII_NUMBERS.includes(column.letter) : column.repeat === 1 && BINARY_NUMBERS.includes(column.letter);
}

/**
 * Rejects a column that a figure cannot show. A variable-length array rejects with E_UNSUPPORTED, because the engine
 * does not read the heap. Another type, and a repeat count that is not 1, reject with E_INPUT. The message names the
 * column and its format.
 */
export function checkDrawable(table: FitsTable, column: FitsColumn): void {
  const start = `unit ${table.unit}: the column ${columnLabel(column)} has the format ${JSON.stringify(column.format)}`;
  if (table.ascii) {
    if (!isDrawable(table, column)) throw new RenderError("E_INPUT", `${start}; a figure shows a number column of the type I, F, E or D`);
    return;
  }
  if (column.letter === "P" || column.letter === "Q") throw new RenderError("E_UNSUPPORTED", `${start}; the engine does not read a variable-length array`);
  if (!isDrawable(table, column)) {
    throw new RenderError("E_INPUT", `${start}; a figure shows a number column of the type B, I, J, K, E or D with the repeat count 1`);
  }
}

/** The stored number of one field of a binary table, or NaN for the value of TNULL. An integer of 64 bits outside the safe range rejects with E_UNSUPPORTED. */
function storedBinary(view: DataView, at: number, column: FitsColumn, nullValue: number | bigint | undefined, table: FitsTable, row: number): number {
  let stored: number;
  switch (column.letter) {
    case "E":
      return view.getFloat32(at);
    case "D":
      return view.getFloat64(at);
    case "B":
      stored = view.getUint8(at);
      break;
    case "I":
      stored = view.getInt16(at);
      break;
    case "J":
      stored = view.getInt32(at);
      break;
    default: {
      const big = view.getBigInt64(at);
      if (big === nullValue) return Number.NaN;
      stored = Number(big);
      if (!Number.isSafeInteger(stored)) {
        throw new RenderError("E_UNSUPPORTED", `unit ${table.unit}, row ${row + 1}: the column ${columnLabel(column)} holds an integer of 64 bits that is not a safe integer`);
      }
      return stored;
    }
  }
  return stored === nullValue ? Number.NaN : stored;
}

/**
 * Reads the values of one column of a table, one for each row. The value is TZERO plus TSCAL times the stored value.
 * A missing value is NaN: a stored integer equal to TNULL, a NaN, a blank field of an ASCII table, a field equal to
 * TNULL of an ASCII table, and a value that is not finite after the scaling. The caller checks the row count before
 * the call, because the result has one number for each row. A column that a figure cannot show rejects, see
 * checkDrawable. A field of an ASCII table that is not a number rejects with E_INPUT, with its row and its column.
 */
export function readColumn(bytes: Uint8Array, unit: FitsUnit, table: FitsTable, column: FitsColumn): Float64Array {
  checkDrawable(table, column);
  const values = new Float64Array(table.rows);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const { scale, zero } = column;
  const blank = typeof column.nullValue === "string" ? column.nullValue.trim() : undefined;
  let nullValue: number | bigint | undefined;
  if (!table.ascii && column.nullValue !== undefined) nullValue = column.letter === "K" ? BigInt(column.nullValue) : Number(column.nullValue);
  for (let row = 0; row < table.rows; row++) {
    const at = unit.dataOffset + row * table.rowBytes + column.offset;
    let stored: number;
    if (table.ascii) {
      let field = "";
      for (let i = 0; i < column.width; i++) field += String.fromCharCode(bytes[at + i]!);
      const read = field.trim() === blank ? Number.NaN : readAsciiNumber(field, column.letter, column.decimals);
      if (read === undefined) {
        throw new RenderError("E_INPUT", `unit ${table.unit}, row ${row + 1}: the field ${JSON.stringify(field)} of the column ${columnLabel(column)} is not a number of the format ${column.format}`);
      }
      stored = read;
    } else {
      stored = storedBinary(view, at, column, nullValue, table, row);
    }
    const value = zero + scale * stored;
    values[row] = Number.isFinite(value) ? value : Number.NaN;
  }
  return values;
}

/** Reads the table keywords of each table unit of a file. The first fault rejects with E_INPUT. The function reads no data value. */
export function checkTables(file: FitsFile): void {
  for (const unit of file.units) {
    if (isTableUnit(unit)) describeTable(unit);
  }
}

/**
 * The layout and the SVG writer of a DMN decision table. The layout is a grid: one column for the rule numbers, then
 * one column for each input, each output and each annotation. The width of a column follows its text up to a cap. A
 * longer text continues on the next line, and a cell with too many lines is cut. Each text goes through `escapeXml`.
 * The writer shows the text of a FEEL expression and never evaluates it. The work is linear in the text of the table.
 */
import { escapeXml } from "../svg/safe.ts";
import type { DmnTable } from "./model.ts";

/** The widest line of a cell, in characters. A wide character counts as two. */
export const CELL_CAP = 32;
/** The largest number of lines of one cell. */
export const CELL_LINES = 3;
/** The mark at the end of a text that the table cuts. The font of the raster stage holds each of its characters. */
const CUT_MARK = "...";

/** The space around the drawing. */
const MARGIN = 10;
/** The width of one character of a cell, as the layout estimates it. */
const UNIT = 7;
/** The font size of a cell. */
const FONT = 12;
/** The distance between the baselines of two lines of a cell. */
const LINE = 16;
/** The space between the border of a cell and its text, to the left and to the right. */
const PAD_X = 8;
/** The space between the border of a cell and its text, above and below. */
const PAD_Y = 6;
/** The narrowest column, in characters. */
const MIN_UNITS = 2;
/** The font size of the title. */
const TITLE_FONT = 14;
/** The width of one character of the title, as the layout estimates it. */
const TITLE_UNIT = 9;
/** The distance between the baselines of two lines of the title. */
const TITLE_LINE = 20;
/** The space between the title and the table. */
const TITLE_GAP = 6;
/** The distance from the middle of a box to the baseline of a text in the middle of the box. */
const BASELINE = 4;
const INK = "#000";
const INPUT_FILL = "#dbe9f6";
const OUTPUT_FILL = "#dff0d8";
const PLAIN_FILL = "#eee";

/** The SVG of one decision table, its size in CSS pixels and the number of the texts that the table cuts. */
export interface DmnTableDrawing {
  svg: string;
  width: number;
  height: number;
  cut: number;
}

/** The lines of one cell, and whether the table cut its text. */
export interface WrappedCell {
  lines: string[];
  cut: boolean;
}

/** The first and the last code point of each range of wide characters, in ascending order. */
const WIDE_RANGES: readonly (readonly [number, number])[] = [
  [0x1100, 0x115f],
  [0x2e80, 0xa4cf],
  [0xac00, 0xd7a3],
  [0xf900, 0xfaff],
  [0xfe30, 0xfe4f],
  [0xff00, 0xff60],
  [0xffe0, 0xffe6],
  [0x1f300, 0x1faff],
  [0x20000, 0x3fffd],
];

/** The places that one character takes: two for a wide character, such as a CJK character, and one for each other. */
function unitsOf(character: string): number {
  const code = character.codePointAt(0)!;
  for (const [first, last] of WIDE_RANGES) {
    if (code < first) return 1;
    if (code <= last) return 2;
  }
  return 1;
}

/** The width of a text in characters. A wide character counts as two. A surrogate pair is one character. */
export function textUnits(text: string): number {
  let units = 0;
  for (const character of text) units += unitsOf(character);
  return units;
}

/**
 * Divides the text of one cell into lines of `cap` characters at most. A line end of the text starts a new line. A
 * line breaks at its last space, or at the cap when it has no space. A text with more than `maxLines` lines is cut:
 * its last line ends with three dots, in the cap. The function reads each character a fixed number of times.
 */
export function wrapCell(text: string, cap: number = CELL_CAP, maxLines: number = CELL_LINES): WrappedCell {
  const lines: string[] = [];
  const add = (characters: string[]): void => {
    const line = characters.join("").trim();
    if (line !== "") lines.push(line);
  };
  for (const paragraph of text.split(/\r\n?|\n/)) {
    if (lines.length > maxLines) break;
    const characters = Array.from(paragraph.replace(/\t/g, " ").trim());
    let start = 0;
    let units = 0;
    /** The index of the last space of the line, and the width of the line after that space. The width has a meaning only while the line has a space. */
    let space = -1;
    let afterSpace = 0;
    for (let k = 0; k < characters.length && lines.length <= maxLines; k++) {
      const character = characters[k]!;
      const width = unitsOf(character);
      if (units + width > cap) {
        if (character === " ") {
          add(characters.slice(start, k));
          start = k + 1;
          units = 0;
          space = -1;
          continue;
        }
        if (space >= 0) {
          add(characters.slice(start, space));
          start = space + 1;
          units = afterSpace;
        } else {
          add(characters.slice(start, k));
          start = k;
          units = 0;
        }
        space = -1;
      }
      units += width;
      if (character === " ") {
        space = k;
        afterSpace = 0;
      } else {
        afterSpace += width;
      }
    }
    add(characters.slice(start));
  }
  if (lines.length <= maxLines) return { lines, cut: false };
  lines.length = maxLines;
  let kept = "";
  let units = 0;
  for (const character of lines[maxLines - 1]!) {
    const width = unitsOf(character);
    if (units + width > cap - CUT_MARK.length) break;
    kept += character;
    units += width;
  }
  lines[maxLines - 1] = kept.trimEnd() + CUT_MARK;
  return { lines, cut: true };
}

/** Writes a number with at most 2 decimals. */
function fmt(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** One cell of the grid: its lines, and whether its text is in the middle of the column. */
interface Cell {
  lines: string[];
  centered: boolean;
  bold: boolean;
}

/**
 * Draws one decision table. The title is the name of the decision. The header shows the letter of the hit policy, then
 * the label of each column. A second header row shows the expression of an input and the name of an output, when a
 * column has a label that is different. Each rule is one row with its number.
 */
export function drawDmnTable(name: string, table: DmnTable): DmnTableDrawing {
  let cut = 0;
  const cell = (text: string, centered: boolean, bold: boolean, cap = CELL_CAP): Cell => {
    const wrapped = wrapCell(text, cap);
    if (wrapped.cut) cut += 1;
    return { lines: wrapped.lines, centered, bold };
  };

  // The texts of the two header rows. A column with a label shows its other text in the second row.
  const first: string[] = [];
  const second: string[] = [];
  for (const input of table.inputs) {
    first.push(input.label === "" ? input.expression : input.label);
    second.push(input.label === "" || input.expression === input.label ? "" : input.expression);
  }
  for (const output of table.outputs) {
    first.push(output.label === "" ? output.name : output.label);
    second.push(output.label === "" || output.name === output.label ? "" : output.name);
  }
  for (const annotation of table.annotations) {
    first.push(annotation === "" ? "Annotation" : annotation);
    second.push("");
  }
  const twoRows = second.some((text) => text !== "");
  const columns = first.length;

  const rows: Cell[][] = [first.map((text) => cell(text, true, true))];
  if (twoRows) rows.push(second.map((text) => cell(text, true, false)));
  const headerRows = rows.length;
  for (const rule of table.rules) {
    const texts = [...rule.inputs.map((text) => (text === "" ? "-" : text)), ...rule.outputs, ...rule.annotations];
    rows.push(Array.from({ length: columns }, (_, index) => cell(texts[index] ?? "", false, false)));
  }

  // The width of each column: the first column holds the letter of the policy and the rule numbers.
  const widths = [Math.max(MIN_UNITS, textUnits(table.policy), String(table.rules.length).length) * UNIT + 2 * PAD_X];
  for (let column = 0; column < columns; column++) {
    let units = MIN_UNITS;
    for (const row of rows) for (const line of row[column]!.lines) units = Math.max(units, textUnits(line));
    widths.push(units * UNIT + 2 * PAD_X);
  }
  const tableWidth = widths.reduce((sum, width) => sum + width, 0);
  const heights = rows.map((row) => Math.max(1, ...row.map((item) => item.lines.length)) * LINE + 2 * PAD_Y);

  const title = cell(name, false, true, Math.max(CELL_CAP, Math.floor(tableWidth / TITLE_UNIT)));
  const titleWidth = Math.max(0, ...title.lines.map(textUnits)) * TITLE_UNIT;
  const titleHeight = title.lines.length === 0 ? 0 : title.lines.length * TITLE_LINE + TITLE_GAP;

  const left = MARGIN;
  const top = MARGIN + titleHeight;
  const width = 2 * MARGIN + Math.max(tableWidth, titleWidth);
  const tableHeight = heights.reduce((sum, height) => sum + height, 0);
  const height = top + tableHeight + MARGIN;
  /** The left side of each column, and the right side of the table as the last value. */
  const xs = [left];
  for (const columnWidth of widths) xs.push(xs[xs.length - 1]! + columnWidth);
  /** The top of each row, and the bottom of the table as the last value. */
  const ys = [top];
  for (const rowHeight of heights) ys.push(ys[ys.length - 1]! + rowHeight);
  const right = xs[xs.length - 1]!;
  const bottom = ys[ys.length - 1]!;
  const headerBottom = ys[headerRows]!;
  const outputsLeft = xs[1 + table.inputs.length]!;
  const annotationsLeft = xs[1 + table.inputs.length + table.outputs.length]!;

  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(width)}" height="${fmt(height)}" viewBox="0 0 ${fmt(width)} ${fmt(height)}">`);
  out.push(`<rect width="${fmt(width)}" height="${fmt(height)}" fill="#fff"/>`);
  const fill = (x0: number, x1: number, color: string): void => {
    if (x1 > x0) out.push(`<rect x="${fmt(x0)}" y="${fmt(top)}" width="${fmt(x1 - x0)}" height="${fmt(headerBottom - top)}" fill="${color}"/>`);
  };
  fill(left, xs[1]!, PLAIN_FILL);
  fill(xs[1]!, outputsLeft, INPUT_FILL);
  fill(outputsLeft, annotationsLeft, OUTPUT_FILL);
  fill(annotationsLeft, right, PLAIN_FILL);

  out.push(`<g font-family="sans-serif" font-size="${FONT}" fill="${INK}">`);
  const text = (x: number, y: number, value: string, attributes: string): void => {
    out.push(`<text x="${fmt(x)}" y="${fmt(y)}"${attributes}>${escapeXml(value)}</text>`);
  };
  title.lines.forEach((line, index) => text(left, MARGIN + TITLE_FONT + 1 + index * TITLE_LINE, line, ` font-size="${TITLE_FONT}" font-weight="bold"`));
  text((left + xs[1]!) / 2, (top + headerBottom) / 2 + BASELINE, table.policy, ' text-anchor="middle" font-weight="bold"');
  rows.forEach((row, rowIndex) => {
    const rowTop = ys[rowIndex]!;
    const number = rowIndex - headerRows + 1;
    if (number > 0) text((left + xs[1]!) / 2, rowTop + PAD_Y + FONT, String(number), ' text-anchor="middle"');
    row.forEach((item, column) => {
      const x = item.centered ? (xs[column + 1]! + xs[column + 2]!) / 2 : xs[column + 1]! + PAD_X;
      const attributes = (item.centered ? ' text-anchor="middle"' : "") + (item.bold ? ' font-weight="bold"' : "");
      item.lines.forEach((line, index) => text(x, rowTop + PAD_Y + FONT + index * LINE, line, attributes));
    });
  });
  out.push("</g>");

  // The thin lines of the grid. The line between the two header rows does not cross the cell of the hit policy.
  let grid = "";
  for (let column = 1; column < xs.length - 1; column++) grid += `M${fmt(xs[column]!)} ${fmt(top)}V${fmt(bottom)}`;
  for (let row = 1; row < ys.length - 1; row++) grid += `M${fmt(row < headerRows ? xs[1]! : left)} ${fmt(ys[row]!)}H${fmt(right)}`;
  if (grid !== "") out.push(`<path d="${grid}" fill="none" stroke="${INK}" stroke-width="1"/>`);
  let thick = `M${fmt(left)} ${fmt(headerBottom)}H${fmt(right)}`;
  if (table.inputs.length > 0) thick += `M${fmt(outputsLeft)} ${fmt(top)}V${fmt(bottom)}`;
  out.push(`<path d="${thick}" fill="none" stroke="${INK}" stroke-width="2.5"/>`);
  out.push(`<rect x="${fmt(left)}" y="${fmt(top)}" width="${fmt(tableWidth)}" height="${fmt(tableHeight)}" fill="none" stroke="${INK}" stroke-width="1.5"/>`);
  out.push("</svg>");
  return { svg: out.join(""), width, height, cut };
}

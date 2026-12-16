/**
 * The drawing of an SD file: one record as one structure, or the first records as a grid of structures with a label
 * under each. Each check of the source runs before the toolkit loads, and the whole grid is one call of one worker.
 */
import { RenderError } from "../errors.ts";
import { inRange } from "../range.ts";
import { escapeXml, sanitizeSvg } from "../svg/safe.ts";
import { CHEM_MARGIN, drawChecked, loadChemToolkit, type ChemSvg, type ChemToolkit } from "./draw.ts";
import { checkSdfRecord, MAX_SDF_COLUMNS, MAX_SDF_GRID, MAX_SDF_NAME_CHARS, MAX_SDF_RECORDS, readSdf, selectSdfRecord } from "./sdf.ts";

/** The width of one cell of a grid, in CSS pixels. */
export const SDF_CELL_WIDTH = 240;

/** The height of the structure of one cell of a grid, in CSS pixels. */
export const SDF_CELL_HEIGHT = 180;

/** The height that a cell gets for its label, in CSS pixels. */
export const SDF_LABEL_HEIGHT = 24;

/** The longest label of a cell, in characters. A longer label is cut. */
export const MAX_SDF_LABEL_CHARS = 40;

/** The distance from the top of the label row to the baseline of the label, in CSS pixels. */
const LABEL_BASELINE = 16;

/** The font size of a label, in CSS pixels. */
const LABEL_FONT_SIZE = 13;

/** The identifier of the SVG of a grid. The structure of record N has the identifier `chem-N`. */
const GRID_ID = "chem";

/** The options of the image outputs of an SD file. */
export interface SdfDrawOptions {
  /** The number of the record to draw, from 1. The default is 1. */
  record?: number;
  /** The number of columns of a grid. With it, the output is a grid of the first records. */
  columns?: number;
  /** The name of the data field whose value is the label of each structure of a grid. */
  label?: string;
}

/** One cell of a grid: the cleaned SVG of its structure, and the text of its label. */
export interface SdfGridCell {
  svg: string;
  /** The text of the label. An absent label and an empty label draw no text. */
  label?: string;
}

/**
 * Reads the options `record`, `columns` and `label` and checks each value, so a direct call of a backend takes the
 * same values as `render`. A bad value rejects with E_INPUT. Each other key is ignored: the caller checks the names.
 */
export function readSdfOptions(options: Record<string, unknown>): SdfDrawOptions {
  const out: SdfDrawOptions = {};
  const { record, columns, label } = options;
  if (record !== undefined) {
    if (!inRange(record, { integer: true, min: 1, max: MAX_SDF_RECORDS })) {
      throw new RenderError("E_INPUT", `the option record must be an integer from 1 to ${MAX_SDF_RECORDS}`);
    }
    out.record = record;
  }
  if (columns !== undefined) {
    if (!inRange(columns, { integer: true, min: 1, max: MAX_SDF_COLUMNS })) {
      throw new RenderError("E_INPUT", `the option columns must be an integer from 1 to ${MAX_SDF_COLUMNS}`);
    }
    out.columns = columns;
  }
  if (label !== undefined) {
    if (typeof label !== "string" || label.length < 1 || label.length > MAX_SDF_NAME_CHARS) {
      throw new RenderError("E_INPUT", `the option label must be a string of 1 to ${MAX_SDF_NAME_CHARS} characters`);
    }
    out.label = label;
  }
  return out;
}

/**
 * The label of a field value: its first line, without the blanks at its two ends. A label of more than
 * MAX_SDF_LABEL_CHARS characters is cut to three characters less, and three dots follow. The cut counts code points.
 */
export function sdfLabel(value: string): string {
  const end = value.indexOf("\n");
  const characters = Array.from((end < 0 ? value : value.slice(0, end)).trim());
  if (characters.length <= MAX_SDF_LABEL_CHARS) return characters.join("");
  return characters.slice(0, MAX_SDF_LABEL_CHARS - 3).join("") + "...";
}

/** Writes a length or a position with two decimals at most. */
function fmt(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** The first tag of a drawing of the toolkit: its width, its height and its view box. */
const ROOT_TAG = /^<svg id="[^"]*" xmlns="[^"]*" version="1\.1" width="([0-9.]+)px" height="([0-9.]+)px" viewBox="([^"]*)">\n/;

/**
 * Writes the SVG of a grid. The rows fill from left to right. Each cell is SDF_CELL_WIDTH by SDF_CELL_HEIGHT, and with
 * `labelled` each cell has SDF_LABEL_HEIGHT more for its label. A drawing becomes a nested `svg` element in the center
 * of its cell, with its own identifier and its own view box. A drawing larger than the cell is scaled down. A label
 * goes through `escapeXml`. The grid is not wider than its cells. The result does not go through the sanitiser here.
 */
export function gridSvg(cells: readonly SdfGridCell[], columns: number, labelled: boolean): string {
  const perRow = Math.min(columns, cells.length);
  const rowHeight = SDF_CELL_HEIGHT + (labelled ? SDF_LABEL_HEIGHT : 0);
  const width = perRow * SDF_CELL_WIDTH;
  const height = Math.ceil(cells.length / perRow) * rowHeight;
  const out = [`<svg id="${GRID_ID}" xmlns="http://www.w3.org/2000/svg" version="1.1" width="${width}px" height="${height}px" viewBox="0 0 ${width} ${height}">`];
  cells.forEach((cell, index) => {
    const root = ROOT_TAG.exec(cell.svg);
    if (root === null) throw new RenderError("E_INTERNAL", "the toolkit gave a drawing with no size for a cell of the grid");
    const drawnWidth = Number(root[1]);
    const drawnHeight = Number(root[2]);
    const scale = Math.min(1, SDF_CELL_WIDTH / drawnWidth, SDF_CELL_HEIGHT / drawnHeight);
    const left = (index % perRow) * SDF_CELL_WIDTH;
    const top = Math.floor(index / perRow) * rowHeight;
    const x = left + (SDF_CELL_WIDTH - drawnWidth * scale) / 2;
    const y = top + (SDF_CELL_HEIGHT - drawnHeight * scale) / 2;
    const id = /^<svg id="([^"]*)"/.exec(cell.svg)?.[1] as string;
    out.push(`<svg id="${id}" x="${fmt(x)}" y="${fmt(y)}" width="${fmt(drawnWidth * scale)}" height="${fmt(drawnHeight * scale)}" viewBox="${root[3]}">`);
    out.push(cell.svg.slice(root[0].length).trimEnd());
    if (cell.label !== undefined && cell.label !== "") {
      const labelX = left + SDF_CELL_WIDTH / 2;
      const labelY = top + SDF_CELL_HEIGHT + LABEL_BASELINE;
      out.push(`<text x="${fmt(labelX)}" y="${fmt(labelY)}" font-family="sans-serif" font-size="${LABEL_FONT_SIZE}" text-anchor="middle" fill="rgb(0,0,0)" stroke="none">${escapeXml(cell.label)}</text>`);
    }
  });
  out.push("</svg>");
  return out.join("\n");
}

/**
 * Draws an SD file to SVG. Without `columns`, the drawing is the record of `record`, and its bytes are the bytes of a
 * `mol` render of that Molfile. With `columns`, the drawing is a grid of the first MAX_SDF_GRID records, with the
 * value of the field `label` under each structure. The reader, the option rules and the Molfile check of each record
 * that is drawn run before the toolkit loads. The SVG goes through the output sanitiser.
 */
export async function sdfToSvg(source: string, options: SdfDrawOptions = {}, load: () => Promise<ChemToolkit> = loadChemToolkit): Promise<ChemSvg> {
  const { record, columns, label } = options;
  if (columns === undefined && label !== undefined) throw new RenderError("E_INPUT", "the option label needs the option columns");
  if (columns !== undefined && record !== undefined) throw new RenderError("E_INPUT", "the options record and columns cannot be used together");
  const records = readSdf(source);
  if (columns === undefined) {
    const selected = selectSdfRecord(records, record ?? 1);
    const checked = checkSdfRecord(selected);
    const { Molecule } = await load();
    const clean = sanitizeSvg(drawChecked(Molecule, "mol", checked.text, `Molfile of record ${selected.number}`));
    return { svg: clean.svg, warnings: clean.warnings };
  }
  const shown = records.slice(0, MAX_SDF_GRID);
  const warnings: string[] = [];
  if (records.length > shown.length) warnings.push(`the grid shows the first ${shown.length} of ${records.length} records`);
  const checked = shown.map(checkSdfRecord);
  let labels: (string | undefined)[] = [];
  if (label !== undefined) {
    labels = shown.map((item) => {
      const field = item.fields.find((candidate) => candidate.name === label);
      return field === undefined ? undefined : sdfLabel(field.value);
    });
    const missing = labels.filter((text) => text === undefined).length;
    if (missing === shown.length) throw new RenderError("E_INPUT", `no record of the grid has the data field ${label}`);
    if (missing > 0) warnings.push(`${missing} ${missing === 1 ? "record of the grid has" : "records of the grid have"} no data field ${label}`);
  }
  const { Molecule } = await load();
  // The crop of the toolkit adds its margin on each side, so the canvas is the cell less that margin.
  const canvas = { width: SDF_CELL_WIDTH - 2 * CHEM_MARGIN, height: SDF_CELL_HEIGHT - 2 * CHEM_MARGIN };
  const cells = shown.map((item, index) => {
    const svg = drawChecked(Molecule, "mol", (checked[index] as { text: string }).text, `Molfile of record ${item.number}`, { ...canvas, id: `${GRID_ID}-${item.number}` });
    const text = labels[index];
    return text === undefined ? { svg } : { svg, label: text };
  });
  const clean = sanitizeSvg(gridSvg(cells, columns, label !== undefined));
  return { svg: clean.svg, warnings: [...warnings, ...clean.warnings] };
}

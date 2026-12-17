// The table corpus of the FITS stage: each file of test/corpus/fits/tables, built by the builders of
// fits-table-files.ts. The script test/corpus/regenerate-fits.ts writes the files. A test holds that the files in git
// are the files of this table. No file comes from a download.
import { arrayData, ascii, card, extensionCards, join, primaryCards, rawCard, unit } from "./fits-files.ts";
import { asciiTable, binaryTable } from "./fits-table-files.ts";

/** A table file that a render must reject: its bytes, the options, the error, and whether the check finds the fault. */
export interface BadTable {
  bytes: Uint8Array;
  options?: Record<string, unknown>;
  code: "E_INPUT" | "E_LIMIT" | "E_UNSUPPORTED";
  message: string;
  /** True for a fault of the table keywords: the check finds it, and the json output gives a warning. */
  keywords: boolean;
}

const empty = unit(primaryCards(8, []));
const NAN = Number.NaN;
/** A file with an empty primary unit and one binary table from its cards after TFIELDS. */
const binary = (rowBytes: number, rows: number, fields: number, cards: string[], data: number[] = [], shape = extensionCards("BINTABLE", 8, [rowBytes, rows])) =>
  join(empty, unit([...shape, card("TFIELDS", fields), ...cards], new Uint8Array(data)));
/** A file with an empty primary unit and one ASCII table from its cards after TFIELDS. */
const text = (rowBytes: number, rows: number, fields: number, cards: string[], data = "") => join(empty, unit([...extensionCards("TABLE", 8, [rowBytes, rows]), card("TFIELDS", fields), ...cards], ascii(data)));
const J = card("TFORM1", "J");

/** The good files, with the options of their figure. */
export const GOOD_TABLES: Record<string, { bytes: Uint8Array; options?: Record<string, unknown> }> = {
  "types.fits": {
    bytes: join(
      empty,
      binaryTable(
        [
          { form: "B", name: "BYTE", values: [0, 128, 255] },
          { form: "I", name: "SHORT", values: [-32768, 258, 32767] },
          { form: "J", name: "LONG", values: [-2147483648, 65538, 2147483647] },
          { form: "K", name: "WIDE", values: [-9007199254740991n, 4294967298n, 9007199254740991n] },
          { form: "E", name: "SINGLE", values: [-2.5, 0.15625, 1e10] },
          { form: "D", name: "DOUBLE", values: [-0.1, Math.PI, 1e-300] },
        ],
        { name: "TYPES" },
      ),
    ),
    options: { x: "BYTE", type: "scatter" },
  },
  "scaled.fits": {
    bytes: join(
      empty,
      binaryTable([
        { form: "J", name: "ROW", values: [1, 2, 3] },
        { form: "I", name: "UNSIGNED", unit: "adu", values: [-32768, 0, 32767], more: [["TZERO#", 32768]] },
        { form: "E", name: "KELVIN", unit: "K", values: [0, 10, 20], more: [["TSCAL#", 0.5], ["TZERO#", 273.15]] },
        { form: "B", name: "HALF", values: [1, 2, 3], more: [["TSCAL#", -0.5]] },
      ]),
    ),
    options: { x: "ROW", y: "UNSIGNED,KELVIN,HALF" },
  },
  "nulls.fits": {
    bytes: join(
      empty,
      binaryTable([
        { form: "E", name: "TIME", unit: "d", values: [0.5, 1.5, 2.5, 3.5, 4.5] },
        { form: "J", name: "COUNTS", unit: "ct", values: [100, -999, 120, 130, -999], more: [["TNULL#", -999]] },
        { form: "D", name: "FLUX", unit: "Jy", values: [1.25, 1.5, NAN, 1.75, 2] },
        { form: "B", name: "QUALITY", values: [0, 255, 0, 0, 1], more: [["TNULL#", 255]] },
      ]),
    ),
    options: { x: "TIME", title: "Missing values" },
  },
  "ascii.fits": {
    bytes: join(
      empty,
      asciiTable(
        [
          { form: "I4", name: "N", fields: ["1", "2", "3", "4"] },
          { form: "F8.3", name: "MAG", unit: "mag", fields: ["12.500", "13.25", "", "12750"] },
          { form: "E12.4", name: "FLUX", unit: "Jy", fields: ["1.5000E+01", "2.5E-1", "-1.0E0", "3.0E0"], more: [["TSCAL#", 2], ["TZERO#", 1]] },
          { form: "D12.4", name: "ERR", fields: ["1.0D-2", "2.0D-2", "***", "4.0D-2"], more: [["TNULL#", "***"]] },
          { form: "A4", name: "BAND", fields: ["V", "V", "B", "B"] },
        ],
        { name: "PHOTOMETRY" },
      ),
    ),
    options: { x: "N" },
  },
  "lightcurve.fits": {
    bytes: join(
      empty,
      unit([...extensionCards("IMAGE", 16, [2, 2]), card("EXTNAME", "SCI")], arrayData(16, [1, 2, 3, 4])),
      binaryTable(
        [
          { form: "D", name: "TIME", unit: "s", values: [0, 10, 20, 30] },
          { form: "E", name: "RATE", unit: "ct/s", values: [5, 7.5, 6, 9] },
          { form: "8A", name: "OBSERVER", values: ["site-a  ", "site-a  ", "site-b  ", "site-b  "] },
          { form: "1PE(3)", name: "SPECTRUM", values: [[0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 3, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0]] },
          { form: "2I", name: "PAIR", values: [[0, 1, 0, 2], [0, 3, 0, 4], [0, 5, 0, 6], [0, 7, 0, 8]] },
        ],
        { name: "RATE", heap: 12 },
      ),
    ),
    options: { x: "TIME" },
  },
  "bars.fits": {
    bytes: join(
      empty,
      binaryTable([
        { form: "B", name: "BIN", values: [1, 2, 3, 4] },
        { form: "J", name: "ON", values: [4, 9, 2, 7] },
        { form: "J", name: "OFF", values: [3, -1, 5, 6], more: [["TNULL#", -1]] },
      ]),
    ),
    options: { x: "BIN", type: "bar" },
  },
};

const curve = join(empty, binaryTable([{ form: "E", name: "TIME", values: [1, 2] }, { form: "D", name: "FLUX", values: [3, 4] }, { form: "4A", name: "FLAG", values: ["good", "bad "] }, { form: "2E", name: "PAIR", values: [[0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0]] }]));

/** The bad files, with the approved error of an svg render. */
export const BAD_TABLES: Record<string, BadTable> = {
  "tfields-missing.fits": { bytes: join(empty, unit(extensionCards("BINTABLE", 8, [0, 0]))), code: "E_INPUT", message: "unit 1: TFIELDS must be an integer from 0 to 999; the header has no such card", keywords: true },
  "tfields-1000.fits": { bytes: binary(0, 0, 1000, []), code: "E_INPUT", message: "unit 1: TFIELDS must be an integer from 0 to 999; it is 1000", keywords: true },
  "tform-missing.fits": { bytes: binary(4, 0, 1, []), code: "E_INPUT", message: "unit 1: TFORM1 must be a string; the header has no such card", keywords: true },
  "tform-binary.fits": { bytes: binary(4, 0, 1, [card("TFORM1", "1G")]), code: "E_INPUT", message: 'unit 1: TFORM1 is "1G"; the format of a binary table is a repeat count and one of the letters L, X, B, I, J, K, A, E, D, C, M, P, Q', keywords: true },
  "tform-ascii.fits": { bytes: text(8, 0, 1, [card("TBCOL1", 1), card("TFORM1", "G8.3")]), code: "E_INPUT", message: 'unit 1: TFORM1 is "G8.3"; the format of an ASCII table is Aw, Iw, Fw.d, Ew.d or Dw.d', keywords: true },
  "tbcol-missing.fits": { bytes: text(8, 0, 1, [card("TFORM1", "F8.3")]), code: "E_INPUT", message: "unit 1: TBCOL1 must be an integer of 1 or more; the header has no such card", keywords: true },
  "field-past-row.fits": { bytes: text(8, 0, 1, [card("TBCOL1", 3), card("TFORM1", "F8.3")]), code: "E_INPUT", message: "unit 1: the field of column 1 ends at character 10; NAXIS1 is 8", keywords: true },
  "row-width.fits": { bytes: binary(16, 0, 2, [card("TFORM1", "E"), card("TFORM2", "D")]), code: "E_INPUT", message: "unit 1: NAXIS1 is 16; the fields of the table have 12 bytes", keywords: true },
  "bitpix-16.fits": { bytes: binary(4, 0, 1, [J], [], extensionCards("BINTABLE", 16, [4, 0])), code: "E_INPUT", message: "unit 1: BITPIX of a table must be 8; it is 16", keywords: true },
  "naxis-3.fits": { bytes: binary(4, 0, 1, [J], [], extensionCards("BINTABLE", 8, [4, 0, 1])), code: "E_INPUT", message: "unit 1: NAXIS of a table must be 2; it is 3", keywords: true },
  "gcount-2.fits": { bytes: binary(4, 0, 1, [J], [], extensionCards("BINTABLE", 8, [4, 0], 0, 2)), code: "E_INPUT", message: "unit 1: GCOUNT of a table must be 1; it is 2", keywords: true },
  "ascii-pcount.fits": { bytes: join(empty, unit([...extensionCards("TABLE", 8, [4, 1], 4), card("TFIELDS", 1), card("TBCOL1", 1), card("TFORM1", "I4")], ascii("   1    "))), code: "E_INPUT", message: "unit 1: PCOUNT of an ASCII table must be 0; it is 4", keywords: true },
  "tscal-zero.fits": { bytes: binary(4, 0, 1, [J, card("TSCAL1", 0)]), code: "E_INPUT", message: "unit 1: TSCAL1 must be a number that is not 0; it is 0", keywords: true },
  "tzero-string.fits": { bytes: binary(4, 0, 1, [J, card("TZERO1", "32768")]), code: "E_INPUT", message: 'unit 1: TZERO1 must be a number; it is "32768"', keywords: true },
  "tnull-real.fits": { bytes: binary(4, 0, 1, [J, card("TNULL1", -1.5)]), code: "E_INPUT", message: "unit 1: TNULL1 of a binary table must be an integer; it is -1.5", keywords: true },
  "tnull-ascii-number.fits": { bytes: text(4, 0, 1, [card("TBCOL1", 1), card("TFORM1", "I4"), card("TNULL1", -99)]), code: "E_INPUT", message: "unit 1: TNULL1 of an ASCII table must be a string; it is -99", keywords: true },
  "ttype-number.fits": { bytes: binary(4, 0, 1, [J, card("TTYPE1", 7)]), code: "E_INPUT", message: "unit 1: TTYPE1 must be a string; it is 7", keywords: true },
  "tunit-logical.fits": { bytes: binary(4, 0, 1, [J, rawCard("TUNIT1  =                    T")]), code: "E_INPUT", message: "unit 1: TUNIT1 must be a string; it is true", keywords: true },
  "string-column.fits": { bytes: curve, options: { y: "FLAG" }, code: "E_INPUT", message: 'unit 1: the column "FLAG" has the format "4A"; a figure shows a number column of the type B, I, J, K, E or D with the repeat count 1', keywords: false },
  "repeat-2.fits": { bytes: curve, options: { x: "TIME", y: "PAIR" }, code: "E_INPUT", message: 'unit 1: the column "PAIR" has the format "2E"; a figure shows a number column of the type B, I, J, K, E or D with the repeat count 1', keywords: false },
  "unknown-column.fits": { bytes: curve, options: { x: "PHASE" }, code: "E_INPUT", message: 'option x: "PHASE" names no column of the table', keywords: false },
  "heap-column.fits": {
    bytes: join(empty, binaryTable([{ form: "E", name: "T", values: [1] }, { form: "1QD(1)", name: "SPEC", values: [[0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]] }], { heap: 8 })),
    options: { y: "SPEC" },
    code: "E_UNSUPPORTED",
    message: 'unit 1: the column "SPEC" has the format "1QD(1)"; the engine does not read a variable-length array',
    keywords: false,
  },
  "wide-integer.fits": { bytes: join(empty, binaryTable([{ form: "K", name: "ID", values: [1n, 9007199254740992n] }])), code: "E_UNSUPPORTED", message: 'unit 1, row 2: the column "ID" holds an integer of 64 bits that is not a safe integer', keywords: false },
  "ascii-field.fits": { bytes: join(empty, asciiTable([{ form: "F8.3", name: "MAG", fields: ["12.5", "n/a"] }])), code: "E_INPUT", message: 'unit 1, row 2: the field "     n/a" of the column "MAG" is not a number of the format F8.3', keywords: false },
  "ascii-string-column.fits": { bytes: join(empty, asciiTable([{ form: "A4", name: "BAND", fields: ["V"] }])), options: { y: "BAND" }, code: "E_INPUT", message: 'unit 1: the column "BAND" has the format "A4"; a figure shows a number column of the type I, F, E or D', keywords: false },
  "no-number-column.fits": { bytes: join(empty, binaryTable([{ form: "4A", name: "FLAG", values: ["good"] }])), code: "E_INPUT", message: "unit 1 has no number column for the vertical axis", keywords: false },
  "no-row.fits": { bytes: binary(4, 0, 1, [J]), code: "E_INPUT", message: "unit 1: the table has no row", keywords: false },
  "no-value.fits": { bytes: join(empty, binaryTable([{ form: "E", name: "FLUX", values: [NAN, NAN] }])), code: "E_INPUT", message: 'unit 1: the column "FLUX" has no value for the figure', keywords: false },
  "too-many-rows.fits": { bytes: binary(1, 100001, 1, [card("TFORM1", "B")], new Array(100001).fill(0)), code: "E_LIMIT", message: "unit 1: the table has 100001 rows; a figure shows 100000 rows at most", keywords: false },
  "too-many-bars.fits": { bytes: binary(1, 5001, 1, [card("TFORM1", "B")], new Array(5001).fill(1)), options: { type: "bar" }, code: "E_LIMIT", message: "a bar figure of 5001 bars is over the limit of 5000 bars", keywords: false },
  "image-unit.fits": { bytes: join(empty, unit(extensionCards("IMAGE", 8, [2, 2]), new Uint8Array(4)), curve.subarray(2880)), options: { hdu: 1 }, code: "E_INPUT", message: "unit 1 is an image; the format svg shows a table (the formats png, webp and jpeg show an image)", keywords: false },
  "no-table.fits": { bytes: unit(primaryCards(8, [2, 2]), new Uint8Array(4)), code: "E_INPUT", message: "the file holds no table", keywords: false },
};

/** The texts of an SVG, in the order of the document, with the count of its paths and of its rectangles. */
export function svgSummary(svg: string): { texts: string[]; paths: number; rects: number } {
  const texts = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((match) => match[1]!);
  return { texts, paths: svg.split("<path").length - 1, rects: svg.split("<rect").length - 1 };
}

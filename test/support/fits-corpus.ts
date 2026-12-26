// The corpus of the FITS stage: each file of test/corpus/fits, built by the builders of fits-files.ts. The script
// test/corpus/regenerate-fits.ts writes the files. A test holds that the files in git are the files of this table, so
// a file cannot change without a change here. No file comes from a download.
import { tiled } from "./fits-tiles.ts";
import { decodeGreyPng } from "./fits-png.ts";
import { arrayData, ascii, BLOCK, card, extensionCards, header, imageFile, join, primaryCards, rawCard, unit } from "./fits-files.ts";

/** A file that the reader must reject: its bytes, the error code and the message. */
export interface BadFits {
  bytes: Uint8Array;
  code: "E_INPUT" | "E_LIMIT" | "E_UNSUPPORTED";
  message: string;
}

const empty = unit(primaryCards(8, []));
/** Twelve values in three rows of four: row 1 is the lowest. */
const STEPS = [0, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200, 220];

/** A star on a sky with a slope: 64 by 48 pixels of 32-bit floating point, with two pixels of no value. */
function star(): Uint8Array {
  const values: number[] = [];
  for (let y = 0; y < 48; y++) {
    for (let x = 0; x < 64; x++) {
      const r2 = (x - 40) * (x - 40) + (y - 30) * (y - 30);
      values.push(100 + x + 2 * y + 5000 * Math.exp(-r2 / 18));
    }
  }
  values[0] = Number.NaN;
  values[64 * 48 - 1] = Number.NaN;
  return imageFile(-32, [64, 48], values, [card("OBJECT", "test star"), card("BUNIT", "adu")]);
}

/** The card forms: strings with quotes, a long string, the number forms, a value with no known form and comment cards. */
const cards = unit([
  ...primaryCards(8, []),
  card("OBJECT", "M 31", "the target"),
  rawCard("OBSERVER= 'O''HARA  '           / a quote in a string"),
  rawCard("LONGSTR = 'This string is longer than one card can hold, so the value goes on&'"),
  rawCard("CONTINUE  ' in the next card&'"),
  rawCard("CONTINUE  ' and ends here.' / joined by the CONTINUE convention"),
  card("EXPTIME", 1200.5, "seconds"),
  rawCard("EQUINOX =               2.0D3 / exponent letter D"),
  rawCard("NCOMBINE=                   +7"),
  rawCard("FLAG    =                    F / a logical value"),
  rawCard("FREE    = 42 / free format"),
  rawCard("NOVALUE =                      / no value"),
  rawCard("COMPLEX = (1.5, -2.0)          / a form that the reader does not know"),
  rawCard("HIERARCH ESO DET CHIP1 ID = 'CCD-42'"),
  rawCard("COMMENT   a comment card"),
  rawCard("HISTORY made by the corpus script"),
  rawCard(""),
]);

/** A binary table of 3 rows of 12 bytes with a heap of 7 bytes, and an ASCII table of 2 rows of 10 characters. */
const tables = join(
  empty,
  unit([...extensionCards("IMAGE", -32, [2, 2]), card("EXTNAME", "SCI")], arrayData(-32, [1, 2, 3, 4])),
  unit([...extensionCards("BINTABLE", 8, [12, 3], 7), card("TFIELDS", 2), card("TFORM1", "1E"), card("TTYPE1", "TIME"), card("TFORM2", "1D"), card("TTYPE2", "FLUX"), card("EXTNAME", "LIGHTCURVE")], new Uint8Array(43)),
  unit([...extensionCards("TABLE", 8, [10, 2]), card("TFIELDS", 1), card("TBCOL1", 1), card("TFORM1", "F10.3"), card("TTYPE1", "MAG")], ascii("    12.500    13.250")),
);

/** The good files, with the options of their image. */
export const GOOD_FITS: Record<string, { bytes: Uint8Array; options?: Record<string, unknown> }> = {
  "bitpix8.fits": { bytes: imageFile(8, [4, 3], STEPS), options: { percentile: 100 } },
  "bitpix16.fits": { bytes: imageFile(16, [4, 3], STEPS.map((v) => v * 100 - 32768), [card("BZERO", 32768), card("BSCALE", 1), card("BLANK", -32768)]), options: { percentile: 100 } },
  "bitpix32.fits": { bytes: imageFile(32, [4, 3], STEPS.map((v) => v * 100000)), options: { min: 0, max: 22000000, stretch: "sqrt" } },
  "bitpix64.fits": { bytes: imageFile(64, [4, 3], STEPS.map((v) => v * 10000000000)), options: { percentile: 100, stretch: "log" } },
  "float32.fits": { bytes: imageFile(-32, [4, 3], STEPS.map((v, i) => (i === 5 ? Number.NaN : v / 8))), options: { percentile: 100, stretch: "asinh" } },
  "float64.fits": { bytes: imageFile(-64, [4, 3], STEPS.map((v) => v * 1e-9), [card("BSCALE", 2), card("BZERO", -1e-7)]), options: { percentile: 100 } },
  "cube.fits": { bytes: imageFile(16, [3, 2, 2], [0, 1, 2, 3, 4, 5, 50, 40, 30, 20, 10, 0]), options: { plane: 2, percentile: 100 } },
  "star.fits": { bytes: star(), options: { stretch: "asinh" } },
  "cards.fits": { bytes: cards },
  "tables.fits": { bytes: tables, options: { hdu: 1, percentile: 100 } },
  "rice.fits": { bytes: tiled({ method: "RICE_1", width: 2, data: [Uint8Array.of(0, 1, 25, 36)] }) },
  "tiles.fits": { bytes: join(empty, unit([...extensionCards("BINTABLE", 8, [8, 1], 0), card("ZIMAGE", true), card("ZCMPTYPE", "RICE_1")], new Uint8Array(8))) },
};

const twoByTwo = imageFile(16, [2, 2], [1, 2, 3, 4]);

/** The bad files: each rejects in the reader. */
export const BAD_FITS: Record<string, BadFits> = {
  "short.fits": { bytes: twoByTwo.subarray(0, 800), code: "E_INPUT", message: "a FITS file has 2880 bytes or more; the source has 800" },
  "not-fits.fits": { bytes: new Uint8Array(BLOCK).fill(0x41), code: "E_INPUT", message: "the source is not a FITS file: the first card does not start with SIMPLE  =" },
  "simple-false.fits": { bytes: header([card("SIMPLE", false), card("BITPIX", 8), card("NAXIS", 0)]), code: "E_UNSUPPORTED", message: "unit 0: the file does not conform to the FITS standard (SIMPLE is F)" },
  "tab-in-header.fits": { bytes: header([...primaryCards(8, []), rawCard("COMMENT a\tb")]), code: "E_INPUT", message: "unit 0, card 4: the byte 9 at column 10 is not a printable ASCII character" },
  "no-end.fits": { bytes: header(primaryCards(8, [])).fill(0x20, 240, 320), code: "E_INPUT", message: "unit 0: the header has no END card before the end of the file" },
  "bitpix-24.fits": { bytes: header([card("SIMPLE", true), card("BITPIX", 24), card("NAXIS", 0)]), code: "E_INPUT", message: "unit 0, card 2: BITPIX must be 8, 16, 32, 64, -32 or -64; it is 24" },
  "naxis-order.fits": { bytes: header([card("SIMPLE", true), card("NAXIS", 0), card("BITPIX", 8)]), code: "E_INPUT", message: "unit 0, card 2: the card must be BITPIX; it is NAXIS" },
  "no-naxis2.fits": { bytes: header([card("SIMPLE", true), card("BITPIX", 8), card("NAXIS", 2), card("NAXIS1", 4)]), code: "E_INPUT", message: "unit 0, card 5: the card must be NAXIS2; the header ends" },
  "negative-axis.fits": { bytes: header(primaryCards(8, [-4, 4])), code: "E_INPUT", message: "unit 0, card 4: NAXIS1 must be an integer that is not negative; it is -4" },
  "cut-data.fits": { bytes: twoByTwo.subarray(0, BLOCK + 7), code: "E_INPUT", message: "unit 0: the data needs 8 bytes; the file has 7 bytes after the header" },
  "huge-axes.fits": { bytes: header(primaryCards(-64, [1000000, 1000000])), code: "E_INPUT", message: "unit 0: the data needs 8000000000000 bytes; the file has 0 bytes after the header" },
  "unsafe-size.fits": { bytes: header(primaryCards(8, [3000000000, 3000000000, 3000000000])), code: "E_INPUT", message: "unit 0: the byte count of the data is not a safe integer" },
  "open-string.fits": { bytes: header([...primaryCards(8, []), rawCard("OBJECT  = 'M 31")]), code: "E_INPUT", message: "unit 0, card 4: the string of OBJECT has no closing quote" },
  "bscale-zero.fits": { bytes: imageFile(16, [2, 2], [1, 2, 3, 4], [card("BSCALE", 0)]), code: "E_INPUT", message: "unit 0: BSCALE must be a number that is not 0; it is 0" },
  "bad-extension.fits": { bytes: join(empty, header([card("XTENSION", "IMAGE"), card("BITPIX", 8), card("NAXIS", 1), card("NAXIS1", 3), card("PCOUNT", -1)])), code: "E_INPUT", message: "unit 1: PCOUNT must be an integer that is not negative; it is -1" },
};

/** The grey rows of a PNG as text: one string of hexadecimal bytes for each row, the top row first. An image of more than 16 columns gives a count of each level in place of the rows. */
export function pngSummary(png: Uint8Array): { width: number; height: number; rows?: string[]; levels?: Record<string, number> } {
  const image = decodeGreyPng(png);
  if (image.width > 16) {
    const levels: Record<string, number> = {};
    for (const level of image.pixels) levels[level] = (levels[level] ?? 0) + 1;
    return { width: image.width, height: image.height, levels };
  }
  const rows: string[] = [];
  for (let y = 0; y < image.height; y++) {
    rows.push([...image.pixels.subarray(y * image.width, (y + 1) * image.width)].map((b) => b.toString(16).padStart(2, "0")).join(" "));
  }
  return { width: image.width, height: image.height, rows };
}

/** One line for each unit of a json output: the index, the kind, the name, BITPIX, the axes, the data bytes and the card count. */
export function unitSummary(json: Uint8Array): string[] {
  const structure = JSON.parse(new TextDecoder().decode(json)) as { units: { index: number; kind: string; name?: string; bitpix: number; axes: number[]; dataBytes: number; cards: unknown[] }[] };
  return structure.units.map((u) => `${u.index} ${u.kind}${u.name === undefined ? "" : ` ${u.name}`}: BITPIX ${u.bitpix}, axes [${u.axes.join(", ")}], ${u.dataBytes} data bytes, ${u.cards.length} cards`);
}

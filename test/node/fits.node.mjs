// Runs under Node 22 against the BUILT package (dist/). It proves that the PNG writer of the FITS stage, which uses
// deflateSync of node:zlib, works in plain Node, and that a FITS file renders through render().
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { crc32, inflateSync } from "node:zlib";

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "..", "..", "dist");
const corpus = join(here, "..", "corpus", "fits");
const expected = JSON.parse(readFileSync(join(corpus, "expected.json"), "utf8"));

/** Reads a grey PNG with the CRC-32 and the inflate of node:zlib: the size and one text of hexadecimal bytes for each row. */
function readGreyPng(bytes) {
  assert.deepEqual([...bytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks = [];
  let idat;
  for (let at = 8; at < bytes.byteLength; ) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    assert.equal(crc32(bytes.subarray(at + 4, at + 8 + length)), view.getUint32(at + 8 + length), `the CRC of ${type}`);
    if (type === "IDAT") idat = bytes.subarray(at + 8, at + 8 + length);
    chunks.push(type);
    at += 12 + length;
  }
  assert.deepEqual(chunks, ["IHDR", "IDAT", "IEND"]);
  assert.deepEqual([...bytes.subarray(24, 29)], [8, 0, 0, 0, 0]);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  const raw = inflateSync(idat);
  assert.equal(raw.byteLength, height * (width + 1));
  const rows = [];
  for (let y = 0; y < height; y++) {
    assert.equal(raw[y * (width + 1)], 0);
    rows.push([...raw.subarray(y * (width + 1) + 1, (y + 1) * (width + 1))].map((b) => b.toString(16).padStart(2, "0")).join(" "));
  }
  return { width, height, rows };
}

test("node writes a grey PNG that node:zlib reads back", async () => {
  const { writeGreyPng, crc32: ownCrc32 } = await import(pathToFileURL(join(dist, "fits", "index.js")).href);
  const pixels = Uint8Array.from({ length: 6 }, (_, i) => i * 50);
  assert.deepEqual(readGreyPng(writeGreyPng(3, 2, pixels)), { width: 3, height: 2, rows: ["00 32 64", "96 c8 fa"] });
  assert.equal(ownCrc32(pixels), crc32(pixels));
});

test("node renders each image of the FITS corpus to the approved PNG through render()", async () => {
  const { render } = await import(pathToFileURL(join(dist, "index.js")).href);
  let images = 0;
  for (const [name, entry] of Object.entries(expected)) {
    if (entry.png.rows === undefined) continue;
    const source = new Uint8Array(readFileSync(join(corpus, name)));
    const result = await render({ type: "fits", source, format: "png", options: entry.options }, {});
    assert.equal(result.mime, "image/png");
    assert.deepEqual({ ...readGreyPng(result.bytes), warnings: result.warnings }, entry.png, name);
    images += 1;
  }
  assert.equal(images, 9);
});

test("node gives the units of a FITS file as json and checks a bad file", async () => {
  const { render, check } = await import(pathToFileURL(join(dist, "index.js")).href);
  const source = new Uint8Array(readFileSync(join(corpus, "tables.fits")));
  const structure = JSON.parse(new TextDecoder().decode((await render({ type: "fits", source, format: "json" }, {})).bytes));
  assert.deepEqual(structure.units.map((unit) => unit.kind), ["image", "image", "bintable", "table"]);
  const bad = new Uint8Array(readFileSync(join(corpus, "bad", "cut-data.fits")));
  assert.deepEqual((await check({ type: "fits", source: bad }, {})).diagnostics, [{ code: "E_INPUT", severity: "error", message: "unit 0: the data needs 8 bytes; the file has 7 bytes after the header" }]);
});

test("node reads the columns of a table and draws the figure", async () => {
  const { render, check } = await import(pathToFileURL(join(dist, "index.js")).href);
  const tables = join(corpus, "tables");
  const approved = JSON.parse(readFileSync(join(tables, "expected.json"), "utf8"));
  const { readFits, fitsTableToFigure, readTableOptions } = await import(pathToFileURL(join(dist, "fits", "index.js")).href);
  let files = 0;
  for (const [name, entry] of Object.entries(approved)) {
    const source = new Uint8Array(readFileSync(join(tables, name)));
    // The number routines of the table reader give the approved values in Node: big-endian integers, floating point and decimal fields.
    const unit = readFits(source).units[entry.options.hdu ?? entry.columns.findIndex((columns) => columns !== null)];
    assert.deepEqual(JSON.parse(JSON.stringify(fitsTableToFigure(source, unit, readTableOptions(entry.options)).figure)), entry.figure, name);
    const svg = await render({ type: "fits", source, format: "svg", options: entry.options }, {});
    assert.deepEqual(svg.warnings, entry.svg.warnings, name);
    assert.equal(svg.backend, "fits/table+plot/svg");
    files += 1;
  }
  assert.equal(files, 6);
  const bad = new Uint8Array(readFileSync(join(tables, "bad", "row-width.fits")));
  assert.deepEqual((await check({ type: "fits", source: bad }, {})).diagnostics, [{ code: "E_INPUT", severity: "error", message: "unit 1: NAXIS1 is 16; the fields of the table have 12 bytes" }]);
});

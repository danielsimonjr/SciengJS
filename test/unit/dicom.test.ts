import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { checkSource } from "../../src/check/stages.ts";
import { readDicom, imagePixels } from "../../src/dicom/reader.ts";
import { STRUCTURE_SCHEMAS } from "../../src/structure/schemas.ts";
import { dicom } from "../support/dicom.ts";
import { decodeGreyPng } from "../support/fits-png.ts";
import { decodePng } from "../support/png-decode.ts";
import { undeclaredFields, validate, type Schema } from "../support/json-schema.ts";
import { renderIsolated } from "../support/test-registry.ts";
import expected from "../corpus/dicom/expected.json" with { type: "json" };

const limits = { maxMathChars: 8000, maxChemChars: 1000, maxCadNodes: 1000, maxCadFacets: 1000 };
const grey = [0, 64, 128, 255];
const rgb = [255,0,0, 0,255,0, 0,0,255, 255,255,255];
const pixels = (source: Uint8Array, options = {}) => [...imagePixels(readDicom(source), options, 64)];

test("DICOM metadata includes only approved tags and PNG includes only the pixel data", async () => {
  const source = readFileSync(new URL("../corpus/dicom/grey.dcm", import.meta.url));
  expect([...source]).toEqual([...dicom()]);
  expect(() => readDicom(source)).not.toThrow();
  expect(() => readDicom(dicom({ syntax: "rle", frames: 2 }))).not.toThrow();
  const out = await renderIsolated({ type: "dicom", source, format: "json" });
  const json = JSON.parse(new TextDecoder().decode(out.bytes));
  expect(json).toEqual(expected["grey.dcm"]);
  const schema = STRUCTURE_SCHEMAS.dicom as Schema;
  expect(undeclaredFields(schema, json)).toEqual([]);
  expect(validate(schema, json)).toEqual([]);
  expect(out.warnings).toEqual([]);
  expect(await checkSource("dicom", source, limits)).toEqual([]);
  const png = decodeGreyPng((await renderIsolated({ type: "dicom", source, format: "png" })).bytes);
  expect([...png.pixels]).toEqual(grey);
  expect(png.chunks).toEqual(["IHDR", "IDAT", "IEND"]);
  const color = await renderIsolated({ type: "dicom", source: dicom({ rgb: true }), format: "png" });
  expect([...decodePng(color.bytes).rgba]).toEqual([255,0,0,255, 0,255,0,255, 0,0,255,255, 255,255,255,255]);
});

test("DICOM parses both byte orders, implicit VR, signed stored bits and rescale before the window", () => {
  for (const syntax of ["implicit", "explicit", "big"] as const) {
    expect(pixels(dicom({ syntax, depth: 3 }))).toEqual(grey);
    expect(pixels(dicom({ syntax, signed: true }))).toEqual([0, 32, 159, 255]);
    expect(pixels(dicom({ syntax, inverse: true }))).toEqual([255, 191, 127, 0]);
    expect(pixels(dicom({ syntax, frames: 2 }), { frame: 2 })).toEqual([85, 85, 85, 85]);
    expect(pixels(dicom({ syntax }), { windowCenter: 128, windowWidth: 1 })).toEqual([0, 0, 255, 255]);
  }
});

test("DICOM handles RGB planes and RLE planes with literal and repeated segments", () => {
  for (const planar of [true, false]) expect(pixels(dicom({ rgb: true, planar }))).toEqual(rgb);
  expect(pixels(dicom({ syntax: "rle", rgb: true, planar: true }))).toEqual(rgb);
  const frames = dicom({ syntax: "rle", frames: 2 });
  expect(pixels(frames)).toEqual(grey);
  expect(pixels(frames, { frame: 2 })).toEqual([85, 85, 85, 85]);
});

test("DICOM rejects invalid lengths, tags, syntax, runs and depth without leaking a value", async () => {
  const broken = dicom();
  broken[128] = 0;
  for (const source of [
    broken, dicom().slice(0, 131), dicom().slice(0, -1), dicom({ syntax: "jpeg" }), dicom({ depth: 33 }),
    ...(["window", "size", "end", "vr", "duplicate", "dimensions"] as const).map(bad => dicom({ bad })),
    dicom({ syntax: "rle", bad: "run" }), dicom({ syntax: "rle", bad: "offset" }),
  ]) {
    const issues = await checkSource("dicom", source, limits);
    expect(issues).toHaveLength(1);
    expect(["E_INPUT", "E_UNSUPPORTED", "E_LIMIT"]).toContain(issues[0]!.code);
    expect(JSON.stringify(issues)).not.toMatch(/PRIVATE|EXAMPLE|synthetic-ID/);
    expect(() => readDicom(source)).toThrow(/DICOM/);
  }
});

test("DICOM bounds the frame, window and allocations", () => {
  for (const options of [{ frame: 2 }, { frame: 0 }, { windowWidth: 1 }, { windowCenter: 0 }, { windowCenter: 0, windowWidth: 0 }]) {
    expect(() => pixels(dicom(), options)).toThrow();
  }
  expect(() => pixels(dicom({ rgb: true }), { windowCenter: 0, windowWidth: 1 })).toThrow();
  expect(() => imagePixels(readDicom(dicom()), {}, 0)).toThrow(/memory/);
});

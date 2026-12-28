import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  BINARY_INPUT_TYPES, INPUT_TYPES, OPTION_TABLE, OUTPUT_FORMATS, packSourceFile, render, unpackSourceFile, type SourceFormat,
} from "../../src/index.ts";
import { convertModelFile, MODEL_FILE_FORMATS, readModelFile, type ModelFileFormat } from "../../src/model/index.ts";
import { PAIRS } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { fixture, inventory } from "../model/fit2/fixtures.ts";
import { tinyPng } from "../support/notebook-images.ts";

const formats = ["scng", "model"] as const;
const text = (data: Uint8Array) => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(data);

test("the interchange routes cover exactly the native inputs", () => {
  expect([...inventory.keys()].sort()).toEqual([...INPUT_TYPES].sort());
  expect(INPUT_TYPES).toHaveLength(56);
  expect(OUTPUT_FORMATS).toHaveLength(23);
  const writers = INPUT_TYPES.filter(type => type !== "lean" && type !== "yaml")
    .flatMap(type => formats.map(format => ({ type, format, stage: "model" })));
  expect(PAIRS.slice(-writers.length)).toEqual(writers);
  for (const type of INPUT_TYPES) {
    for (const format of formats) {
      const key = `${type}:${format}` as const;
      expect(OPTION_TABLE[key]).toEqual({});
      const backend = type === "lean" || type === "yaml" ? "outline/" + type + "+model" : "model/source";
      expect(DEFAULT_REGISTRY[key]?.backend).toBe(backend);
    }
  }
});

test("an MDZ document keeps its nested entry point and primary text through both model formats", async () => {
  const source = fixture("mdz");
  const expected = readFileSync(new URL("../corpus/mdz/sample.expected.md", import.meta.url), "utf8");
  const output = await render({ type: "mdz", source, format: "md" });
  expect(text(output.bytes)).toBe(expected);
  const direct = await render({ type: "mdz", source, format: "json" });
  const data = JSON.parse(text(direct.bytes));
  expect(data).toMatchObject({
    schema: "mdz", version: 1, source: "mdz", entryPoint: "notes/report.md", markdown: expected,
    manifest: { mdz_version: "2.0.0", document: { title: "Sensor report" } },
    files: expect.arrayContaining([{ name: "notes/report.md", bytes: Buffer.byteLength(expected) }]),
  });
  for (const type of formats) {
    const stored = await render({ type: "mdz", source, format: type });
    const view = await render({ type, source: stored.bytes, format: "json" });
    expect(JSON.parse(text(view.bytes))).toEqual(data);
  }
}, 30000);

function checkFile(type: SourceFormat, source: string | Uint8Array, format: ModelFileFormat, bytes: Uint8Array) {
  const file = "input" + MODEL_FILE_FORMATS[format].extension;
  expect(readModelFile(file, bytes).format).toBe(format);
  const recovered = unpackSourceFile(file, format === "model" ? text(bytes) : bytes);
  expect(recovered.type).toBe(type);
  expect(recovered.warnings).toEqual([]);
  if (typeof source === "string") {
    expect(recovered.source).toBe(source);
  } else {
    expect(recovered.source).toBeInstanceOf(Uint8Array);
    expect(Buffer.from(recovered.source).equals(source)).toBe(true);
  }
}

function checkBoth(type: SourceFormat, source: string | Uint8Array, format: ModelFileFormat, bytes: Uint8Array) {
  checkFile(type, source, format, bytes);
  const other = format === "scng" ? "model" : "scng";
  const converted = convertModelFile("input" + MODEL_FILE_FORMATS[format].extension, bytes, other);
  expect([converted.format, converted.mime]).toEqual([other, MODEL_FILE_FORMATS[other].mime]);
  checkFile(type, source, other, converted.bytes);
}

for (const type of INPUT_TYPES) {
  test(type + " keeps the pinned source through both render formats and both transcodes", async () => {
    const bytes = fixture(type);
    const source = BINARY_INPUT_TYPES.includes(type) ? new Uint8Array(bytes) : text(bytes);
    for (const format of formats) {
      const result = await render({ type, source, format });
      expect(result.mime).toBe(MODEL_FILE_FORMATS[format].mime);
      checkBoth(type, source, format, result.bytes);
    }
  }, 30000);
}

test("the DXF byte route keeps the binary file alongside the text route", async () => {
  const source = readFileSync(new URL("../corpus/dxf-binary/r2007.dxf", import.meta.url));
  for (const format of formats) {
    const result = await render({ type: "dxf", source, format });
    checkBoth("dxf", source, format, result.bytes);
  }
});

test("render removes the first text mark and packSourceFile preserves both marks", async () => {
  const source = "\ufeff\ufeffdigraph { Δ -> β }\r\n";
  for (const format of formats) {
    const result = await render({ type: "dot", source, format });
    checkBoth("dot", source.slice(1), format, result.bytes);
    const exact = packSourceFile("dot", source, format);
    checkBoth("dot", source, format, exact.bytes);
  }
});

const sample = (path: string) => readFileSync(new URL("../corpus/" + path, import.meta.url), "utf8");
// Storage must leave arbitrary binary payloads alone, even when they are not valid UTF-8.
const opaque = Uint8Array.from([9, 0, 255, 128, 10, 13, 0, 8]).subarray(1, 7);
const outputs = {
  svg: sample("dot/unicode.expected.svg"),
  json: sample("dxf/plate.expected.json"),
  md: "# Sensor Δ\r\n\r\nData\t\n",
  png: tinyPng(), jpeg: opaque, webp: opaque, pdf: opaque, pdf3d: opaque, prc: opaque, u3d: opaque,
};

test("all output-only formats except the two model formats have a storage case", () => {
  const types = new Set<string>([...INPUT_TYPES, ...formats]);
  expect(Object.keys(outputs).sort()).toEqual(OUTPUT_FORMATS.filter(format => !types.has(format)).sort());
});

for (const type of Object.keys(outputs) as (keyof typeof outputs)[]) {
  test(type + " is stored without conversion and keeps the original source kind", () => {
    const sample = outputs[type];
    const sources = typeof sample === "string" ? [sample, new TextEncoder().encode(sample)] : [sample];
    for (const source of sources) {
      const packed = packSourceFile(type, source);
      expect([packed.format, packed.mime]).toEqual(["scng", MODEL_FILE_FORMATS.scng.mime]);
      checkBoth(type, source, "scng", packed.bytes);
      const editable = packSourceFile(type, source, "model");
      expect([editable.format, editable.mime]).toEqual(["model", MODEL_FILE_FORMATS.model.mime]);
      checkBoth(type, source, "model", editable.bytes);
    }
  });
}

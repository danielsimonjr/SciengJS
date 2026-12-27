import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  MODEL_FILE_FORMATS, convertModelFile, modelFileName, modelFormatFromPath, readModelFile, type ModelFileFormat,
} from "../../src/model/index.ts";
import { manifest } from "../../src/model/manifest.ts";
import { pack, version } from "./safety/validator.ts";
import { fitsToScng } from "./slice/fits/route.ts";

const graph = readFileSync(new URL("../corpus/model/base/graph/good.json", import.meta.url));
const inputError = expect.objectContaining({ code: "E_INPUT" });
const unsupported = expect.objectContaining({ code: "E_UNSUPPORTED" });

test("SCNG filenames use the complete suffix on the last path component", () => {
  expect(modelFormatFromPath("sample.scng")).toBe("scng");
  expect(modelFormatFromPath("dir.scng/project.v2.SCNG.Json")).toBe("model");
  expect(modelFormatFromPath("C:\\data\\image.ScNg")).toBe("scng");
  for (const name of [
    "", ".scng", ".scng.json", "dir/.scng.json", "dir\\.scng", "a.json",
    "a.scng.json.gz", "a.scng/child", "a.scng?download", "a.scng.json#root",
  ]) {
    expect(modelFormatFromPath(name), name).toBeUndefined();
  }
});

test("the two file suffixes use the media types in the model manifest", () => {
  const formats = manifest().flatMap(part => part.entries).filter(entry => entry.type === "format");
  expect(MODEL_FILE_FORMATS).toEqual({
    model: { extension: ".scng.json", mime: "application/vnd.scieng.model+json", binary: false },
    scng: { extension: ".scng", mime: "application/vnd.scieng.model", binary: true },
  });
  for (const format of ["model", "scng"] as const) {
    expect(formats.find(entry => entry.name === format)?.default).toBe(MODEL_FILE_FORMATS[format].mime);
    const name = modelFileName("paper.v2", format);
    expect(name).toBe("paper.v2" + MODEL_FILE_FORMATS[format].extension);
    expect(modelFormatFromPath(name)).toBe(format);
    expect(modelFileName(name, format)).toBe(name);
  }
  expect(modelFileName("data.json")).toBe("data.json.scng");
  expect(modelFileName("dir.scng/image.SCNG.JSON")).toBe("dir.scng/image.scng");
  expect(modelFileName("C:\\data\\image.ScNg", "model")).toBe("C:\\data\\image.scng.json");
  expect(() => modelFileName("dir/")).toThrow(inputError);
  expect(() => modelFileName("graph", "json" as ModelFileFormat)).toThrow(unsupported);
  expect(() => convertModelFile("graph.scng.json", graph, "constructor" as ModelFileFormat)).toThrow(unsupported);
});

test("an authored UTF-8 model survives each file representation with its warnings", () => {
  const doc = JSON.parse(graph.toString());
  doc.root.props.name = "μ → Δ";
  doc.losses = [{ code: "core:partialLayout", kind: "loss", stage: "read", count: 1, detail: {}, path: { id: "missing" } }];
  const source = JSON.stringify(doc, null, 2);
  const warnings = ["unresolved loss id"];
  const text = readModelFile("graph.scng.json", source);
  expect(text).toMatchObject({ model: doc, format: "model", warnings });
  expect(text.chunks.size).toBe(0);
  const binary = convertModelFile("graph.SCNG.JSON", source);
  expect(binary).toMatchObject({ format: "scng", mime: MODEL_FILE_FORMATS.scng.mime, warnings });
  expect([...binary.bytes.subarray(0, 8)]).toEqual([137, 83, 67, 78, 71, 13, 10, 26]);
  expect(readModelFile("graph.scng", binary.bytes)).toMatchObject({ model: doc, format: "scng", warnings });
  const back = convertModelFile("graph.scng", binary.bytes, "model");
  expect(back).toMatchObject({ format: "model", mime: MODEL_FILE_FORMATS.model.mime, warnings });
  expect(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(back.bytes))).toEqual(doc);
  expect(readModelFile("graph.scng.json", back.bytes).model).toEqual(doc);
});

test("a copy of the specification example keeps the original text bytes", () => {
  const spec = readFileSync(new URL("../../docs/superpowers/specs/scng-files.md", import.meta.url), "utf8");
  const source = spec.split("```json")[1].split("```")[0];
  const bytes = new TextEncoder().encode(source);
  expect(convertModelFile("note.scng.json", source, "model").bytes).toEqual(bytes);
  expect(convertModelFile("note.scng.json", bytes, "model").bytes).toEqual(bytes);
});

test("filenames cannot bypass the model and container validators", () => {
  const binary = convertModelFile("graph.scng.json", graph).bytes;
  expect(() => readModelFile("graph.json", graph)).toThrow(unsupported);
  expect(() => readModelFile("graph.scng", graph.toString())).toThrow(inputError);
  expect(() => readModelFile("graph.scng", graph)).toThrow(inputError);
  expect(() => readModelFile("graph.scng.json", binary)).toThrow(inputError);
  expect(() => convertModelFile("graph.scng.json", graph.toString().replace("{", '{"root":{},'), "model")).toThrow(inputError);
  expect(() => readModelFile("graph.scng.json", Buffer.concat([Buffer.of(0xff), graph]))).toThrow(inputError);
  expect(() => readModelFile("graph.scng.json", "\uFEFF" + graph.toString())).toThrow(inputError);
  expect(() => readModelFile("graph.scng.json", graph.toString().replaceAll("0.1", "0.2"))).toThrow(unsupported);
  const request = { ...JSON.parse(graph.toString()), request: { "graph:allowNetwork": "all" } };
  expect(() => convertModelFile("graph.scng.json", JSON.stringify(request))).toThrow(inputError);
});

test("conversion enforces the inline size limit of the text reader", () => {
  const value = { dtype: "string", shape: [1], dims: ["_n"], values: ["x".repeat(2 ** 20)] };
  const source = JSON.stringify({
    scieng: version,
    vocabularies: { data: { ...version, id: "data", required: true } },
    root: { type: "data:attribute", props: { value } },
  });
  expect(() => convertModelFile("data.scng.json", source)).toThrow(
    expect.objectContaining({ code: "E_LIMIT", limit: "maxInlineBytes" }),
  );
});

test("a text table cannot declare binary records without a payload", () => {
  const source = JSON.stringify({
    scieng: version,
    root: { type: "core:table", recordChunks: [{}], children: [] },
  });
  expect(() => convertModelFile("table.scng.json", source)).toThrow(inputError);
  expect(() => readModelFile("table.scng.json", source)).toThrow(inputError);
});

test("conversion checks the container layout even inside a loss detail", () => {
  const detail = { dtype: "int8", shape: [1], chunks: [{}] };
  const source = JSON.stringify({
    scieng: version, root: { type: "core:comment" },
    losses: [{ code: "core:partialLayout", kind: "loss", stage: "read", count: 1, detail }],
  });
  expect(() => convertModelFile("report.scng.json", source)).toThrow(inputError);
});

test("copying a chunked image keeps the original bytes and checks the checksum", () => {
  const original = fitsToScng(readFileSync(new URL("../corpus/fits/float32.fits", import.meta.url)));
  const view = new Uint8Array(original.length + 7).subarray(3, 3 + original.length);
  view.set(original);
  const image = readModelFile("image.scng", view);
  expect(image.chunks.size).toBe(1);
  const [[ref, decoded]] = [...image.chunks];
  expect(decoded.byteLength).toBe(12 * 4);
  expect(ref).toMatchObject({ endian: "big", length: decoded.byteLength });
  const copy = convertModelFile("image.scng", view);
  expect(() => convertModelFile("image.scng", view, "model")).toThrow(unsupported);
  view[(ref as { offset: number }).offset] ^= 1;
  expect(copy.bytes).toEqual(original);
  expect(() => convertModelFile("image.scng", view)).toThrow(inputError);
});

test("a deferred chunk in an optional vocabulary cannot be lost in text output", () => {
  const chunk = {};
  const bytes = pack({
    scieng: version,
    vocabularies: { x: { ...version, id: "org.example.extra", required: false } },
    root: { type: "x:item", props: { chunk } },
  }, new Map([[chunk, Uint8Array.of(42)]]));
  expect(readModelFile("future.scng", bytes).chunks.size).toBe(0);
  expect(() => convertModelFile("future.scng", bytes, "model")).toThrow(unsupported);
});

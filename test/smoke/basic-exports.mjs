// Run after a build with a configured browser and local TeX bundles. Optional arguments select source types.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  BINARY_INPUT_TYPES, INPUT_TYPES, MODEL_BASIC_FORMATS, modelBasicRoutes, packSourceFile, render, unpackSourceFile,
} from "../../dist/index.js";

const inventory = readFileSync("docs/analysis/universal-model/size-inventory.md", "utf8");
const fixtures = new Map();
for (const [, type, path, hash] of inventory.matchAll(/^\| `([^`]+)` \| `([^`]+)` \| \d+ \| `([0-9a-f]{64})` \|/gm)) {
  const bytes = readFileSync("test/corpus/" + path);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), hash);
  fixtures.set(type, BINARY_INPUT_TYPES.includes(type) ? bytes : new TextDecoder("utf8", { fatal: true }).decode(bytes));
}
assert.equal(fixtures.size, INPUT_TYPES.length);

function verify(output, format, source) {
  const bytes = Buffer.from(output.bytes);
  assert.ok(bytes.length > 0);
  if (format === "html") assert.match(bytes.toString(), /<(?:html|!doctype html)\b/i);
  if (format === "svg") assert.match(bytes.toString(), /<svg\b[^>]*>[\s\S]+<\/svg>/);
  if (format === "png") assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  if (format === "jpeg") assert.equal(bytes.subarray(0, 3).toString("hex"), "ffd8ff");
  if (format === "pdf") assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  if (format === "webp") assert.equal(bytes.subarray(8, 12).toString(), "WEBP");
  if (format === "json") {
    const record = JSON.parse(bytes.toString());
    if (record?.schema === "source-file") {
      assert.equal(record.bytes, Buffer.byteLength(source));
      assert.deepEqual(Buffer.from(record.data, record.encoding), Buffer.from(source));
    }
  }
}

async function exercise(type) {
  // Make the ten extra examples with the actual SciengJS writers.
  const native = fixtures.has(type);
  const source = native ? fixtures.get(type) : (await render({ type: "yaml", source: fixtures.get("yaml"), format: type })).bytes;
  for (const model of ["scng", "model"]) {
    const { bytes } = native ? await render({ type, source, format: model }) : packSourceFile(type, source, model);
    const path = model === "scng" ? "sample.scng" : "sample.scng.json";
    const recovered = unpackSourceFile(path, bytes);
    assert.equal(recovered.type, type);
    assert.deepEqual(Buffer.from(recovered.source), Buffer.from(source));
    for (const format of MODEL_BASIC_FORMATS) {
      try {
        const output = await render({ type: model, source: bytes, format });
        verify(output, format, source);
        console.log([type, path.slice(6), "exact", format, output.mime, output.backend, output.bytes.length, output.warnings.length].join(","));
      } catch (error) {
        console.error(type, model, format, error.code, error.message.slice(0, 180));
        process.exitCode = 1;
      }
    }
  }
}

const types = new Set(modelBasicRoutes().map(row => row.type));
const names = process.argv.slice(2);
console.log("source,model,recovery,output,mime,backend,bytes,warnings");
for (const type of names.length ? names : types) {
  assert.ok(types.has(type));
  await exercise(type);
}

// Runs under Node 22 against the BUILT package (dist/). It proves that the value reader of the CDF stage, which uses
// gunzipSync of node:zlib with an output limit, works in plain Node, and that a CDF file renders through render().
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "..", "..", "dist");
const corpus = join(here, "..", "corpus", "cdf");
const expected = JSON.parse(readFileSync(join(corpus, "expected.json"), "utf8"));
const bad = JSON.parse(readFileSync(join(corpus, "bad", "expected.json"), "utf8"));
const file = (name) => new Uint8Array(readFileSync(join(corpus, name)));

test("node reads the gzip variables of the corpus", async () => {
  const { readCdf, readValues, cdfToFigure } = await import(pathToFileURL(join(dist, "cdf", "index.js")).href);
  const bytes = file("gzip.cdf");
  const read = readCdf(bytes);
  const wave = readValues(bytes, read, read.variables[1]);
  assert.deepEqual(wave.warnings, []);
  assert.equal(wave.values.numbers.length, 600);
  assert.deepEqual([...wave.values.numbers.subarray(0, 3), wave.values.numbers[599]], [0, 40, 80, Math.round(1000 * Math.sin(599 / 25))]);
  const figure = cdfToFigure(bytes, { y: "wave", x: "t" }).figure;
  assert.equal(`wave: 600 point(s), from (${figure.data[0].x[0]}, ${figure.data[0].y[0]}) to (${figure.data[0].x[599]}, ${figure.data[0].y[599]})`, expected["gzip.cdf"].svg.traces[0]);
});

test("node stops a gzip stream that expands to more than its records", async () => {
  const { readCdf, readValues } = await import(pathToFileURL(join(dist, "cdf", "index.js")).href);
  // The CVVR of the variable t gets a stream of 64 MiB of zero bytes. The records of the variable need 4800 bytes.
  const bytes = file("gzip.cdf");
  const read = readCdf(bytes);
  const first = read.variables[0].segments[0];
  const bomb = new Uint8Array(gzipSync(new Uint8Array(64 * 1024 * 1024)));
  const out = new Uint8Array(bytes.byteLength + 24 + bomb.length);
  out.set(bytes);
  const view = new DataView(out.buffer);
  const at = bytes.byteLength;
  view.setBigInt64(at, BigInt(24 + bomb.length));
  view.setInt32(at + 8, 13);
  view.setBigInt64(at + 16, BigInt(bomb.length));
  out.set(bomb, at + 24);
  // The index entry of the variable t holds the offset of its CVVR: the data start minus 24.
  let entry = -1;
  for (let p = 8; p + 8 <= bytes.byteLength; p++) if (view.getBigInt64(p) === BigInt(first.offset - 24)) entry = p;
  assert.notEqual(entry, -1);
  view.setBigInt64(entry, BigInt(at));
  const changed = readCdf(out);
  const before = process.memoryUsage().arrayBuffers;
  assert.throws(() => readValues(out, changed, changed.variables[0]), { code: "E_INPUT", message: "the gzip stream of the records 0 to 599 of the variable t does not expand to the 4800 bytes of its records" });
  assert.ok(process.memoryUsage().arrayBuffers - before < 8 * 1024 * 1024);
});

test("node renders each file of the CDF corpus through render()", async () => {
  const { render } = await import(pathToFileURL(join(dist, "index.js")).href);
  let figures = 0;
  for (const [name, entry] of Object.entries(expected)) {
    const json = await render({ type: "cdf", source: file(name), format: "json" }, {});
    assert.equal(json.mime, "application/json");
    assert.deepEqual(json.warnings, entry.jsonWarnings, name);
    if (entry.svg.code !== undefined) {
      await assert.rejects(render({ type: "cdf", source: file(name), format: "svg", options: entry.options }, {}), { code: entry.svg.code, message: entry.svg.message });
      continue;
    }
    const svg = await render({ type: "cdf", source: file(name), format: "svg", options: entry.options }, {});
    const labels = [...new TextDecoder().decode(svg.bytes).matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((match) => match[1]);
    assert.deepEqual({ labels, warnings: svg.warnings }, { labels: entry.svg.labels, warnings: entry.svg.warnings }, name);
    figures += 1;
  }
  assert.equal(figures, 7);
});

test("node checks each bad file of the CDF corpus", async () => {
  const { check } = await import(pathToFileURL(join(dist, "index.js")).href);
  for (const [name, entry] of Object.entries(bad)) {
    const result = await check({ type: "cdf", source: file(join("bad", name)) }, {});
    const limit = entry.code === "E_LIMIT" ? { limit: "unregistered" } : {};
    assert.deepEqual(result.diagnostics, [{ ...entry, ...limit, severity: "error" }], name);
  }
  assert.equal(Object.keys(bad).length, 18);
});

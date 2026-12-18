// Runs under Node 22 against the BUILT package (dist/). It proves that a byte source reaches the render worker as a
// buffer of its own: a view of a larger buffer and a view on a SharedArrayBuffer become a copy of the bytes of the view.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "..", "..", "dist");
const { checkWithDeps, renderAllWithRegistry, renderWithRegistry } = await import(pathToFileURL(join(dist, "core.js")).href);
const { render, check } = await import(pathToFileURL(join(dist, "index.js")).href);

const backend = pathToFileURL(join(here, "backends", "bytes.mjs")).href;
const registry = { "stl:glb": { backend: "test/bytes", moduleUrl: backend } };

/** Config dependencies that read no file and no environment. */
const deps = {
  env: {},
  platform: "linux",
  homedir: "/nonexistent-home",
  engineVersion: "0.0.0",
  readFile: async (filePath) => {
    const err = new Error(`ENOENT: ${filePath}`);
    err.code = "ENOENT";
    throw err;
  },
};

const BYTES = Array.from({ length: 32 }, (_, i) => i + 1);
const OWN = { kind: "bytes", length: 32, offset: 0, buffer: 32, shared: false, bytes: BYTES };

function viewOfLargeBuffer() {
  const view = new Uint8Array(1024 * 1024).subarray(1000, 1032);
  view.set(BYTES);
  return view;
}

function sharedView(offset, spare) {
  const view = new Uint8Array(new SharedArrayBuffer(offset + 32 + spare), offset, 32);
  view.set(BYTES);
  return view;
}

async function rendered(source) {
  const out = await renderWithRegistry({ type: "stl", format: "glb", source }, {}, registry, deps);
  return JSON.parse(new TextDecoder().decode(out.bytes));
}

test("render sends a small view of a large buffer as a buffer of the size of the view", async () => {
  assert.deepEqual(await rendered(viewOfLargeBuffer()), OWN);
});

test("render sends a view on a SharedArrayBuffer as a copy, not as shared memory", async () => {
  assert.deepEqual(await rendered(sharedView(0, 0)), OWN);
  assert.deepEqual(await rendered(sharedView(16, 16)), OWN);
});

test("renderAll and check send each view as a buffer of its own", async () => {
  const items = await renderAllWithRegistry(
    [viewOfLargeBuffer(), sharedView(16, 16)].map((source) => ({ type: "stl", format: "glb", source })),
    {},
    registry,
    deps,
  );
  assert.deepEqual(items.map((item) => (item.ok ? JSON.parse(new TextDecoder().decode(item.result.bytes)) : item.error.message)), [OWN, OWN]);
  for (const source of [viewOfLargeBuffer(), sharedView(0, 0)]) {
    const out = await checkWithDeps({ type: "fits", source }, {}, deps, backend);
    assert.deepEqual(JSON.parse(out.diagnostics[0].message), OWN);
  }
});

test("the result of a render and of a check does not change for a view", async () => {
  const file = new Uint8Array(readFileSync(join(here, "..", "corpus", "fits", "bitpix16.fits")));
  const inLarge = new Uint8Array(file.byteLength + 4096).subarray(2048, 2048 + file.byteLength);
  inLarge.set(file);
  const shared = new Uint8Array(new SharedArrayBuffer(file.byteLength + 8), 8, file.byteLength);
  shared.set(file);
  const [plain, ...views] = await Promise.all([file, inLarge, shared].map((source) => render({ type: "fits", format: "png", source })));
  for (const out of views) assert.deepEqual(out.bytes, plain.bytes);
  const [plainCheck, ...viewChecks] = await Promise.all([file, inLarge, shared].map((source) => check({ type: "fits", source })));
  for (const out of viewChecks) assert.deepEqual(out, plainCheck);
});

// Runs under Node against the BUILT package (dist/). Invariant I2: the dense Graphviz graph of the finding ends with
// E_LIMIT under a limit of 64 MB and the host stays under 600 MB; a wide graph renders under the default limit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { lastJsonLine, spawnWithOwnTemp } from "../support/own-temp-child.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const child = join(here, "..", "support", "wasm-growth-child.mjs");
const index = join(here, "..", "..", "dist", "index.js");

// Each child gets its own temporary folder, so that no count of the shared folder is involved.
function run(which, mb) {
  const out = spawnWithOwnTemp([child, index, which, String(mb)], { prefix: "scieng-wasm-limit-", timeoutMs: 150000 });
  assert.equal(out.status, 0, `the child ended: ${out.stdout} ${out.stderr.slice(0, 400)}`);
  return lastJsonLine(out.stdout);
}

test("the dense graph under 64 MB ends with E_LIMIT and the host stays under 600 MB", () => {
  const out = run("dense", 64);
  assert.equal(out.result, "E_LIMIT");
  assert.match(out.message, /64 MB/);
  assert.ok(out.peakMb < 600, `peak ${out.peakMb} MB`);
});

test("a wide graph renders under the default limit (no false kill)", () => {
  assert.equal(run("wide", 2048).result, "OK");
});

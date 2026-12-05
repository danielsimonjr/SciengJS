// Runs under Node against the BUILT package (dist/). It proves that no heap limit can end the host process.
// Node ends the whole process (exit 3, "GC during deserialization") when a worker starts with a heap limit of 1 or
// 2 MB, so the engine refuses each value under MIN_MAX_MEMORY_MB before a worker starts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { MIN_MAX_MEMORY_MB } from "../../dist/config.js";

const here = dirname(fileURLToPath(import.meta.url));
const child = join(here, "..", "support", "heap-floor-child.mjs");
const index = join(here, "..", "..", "dist", "index.js");

function run(mb) {
  const out = spawnSync(process.execPath, [child, index, String(mb)], { encoding: "utf8", timeout: 120000 });
  assert.equal(out.status, 0, `the host process ended at ${mb} MB: ${out.stderr.slice(0, 400)}`);
  return JSON.parse(out.stdout.trim().split("\n").pop());
}

test("the host survives a render at the heap floor", () => {
  const { result } = run(MIN_MAX_MEMORY_MB);
  assert.ok(result === "OK" || result === "E_LIMIT", `result ${result}`);
});

test("a heap limit under the floor is refused with E_CONFIG before a worker starts", () => {
  for (const mb of [MIN_MAX_MEMORY_MB - 1, 2, 1]) {
    assert.deepEqual(run(mb), { result: "E_CONFIG", addedJobs: 0 });
  }
});

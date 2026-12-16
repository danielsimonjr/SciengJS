// Runs under Node 22 against the BUILT package (dist/). It proves that the heap limit of a render worker holds
// when the host process has a V8 heap flag. V8 gives such a flag to each new isolate, and the `resourceLimits`
// of a worker then have no effect. The backend keeps 96 MB and then returns. When the limit of 16 MB does not
// hold, the render resolves and the child prints the code "none".
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const child = join(here, "..", "support", "heap-flags-child.mjs");

/** Runs the child with the given flags and NODE_OPTIONS, and returns the object that it prints. */
function run(flags, nodeOptions) {
  const env = { ...process.env, NODE_OPTIONS: nodeOptions };
  delete env.NODE_TEST_CONTEXT;
  const out = spawnSync(process.execPath, [...flags, child], { encoding: "utf8", timeout: 120000, env });
  assert.equal(out.status, 0, `exit ${out.status}: ${out.stdout}\n${out.stderr}`);
  return JSON.parse(out.stdout.trim().split("\n").at(-1));
}

test("NODE_OPTIONS with --max-old-space-size: the worker ends with E_LIMIT and the flag comes back", () => {
  const out = run([], "--max-old-space-size=3072");
  assert.match(out.code, /^E_LIMIT .*16 MB/);
  assert.ok(out.laterLimitMb >= 3072 && out.laterLimitMb < 3072 + 256, `later limit ${out.laterLimitMb} MB`);
});

test("--max_old_space_size on the command line: the worker ends with E_LIMIT and the flag comes back", () => {
  const out = run(["--max_old_space_size=3072"], "");
  assert.match(out.code, /^E_LIMIT .*16 MB/);
  assert.ok(out.laterLimitMb >= 3072 && out.laterLimitMb < 3072 + 256, `later limit ${out.laterLimitMb} MB`);
});

test("--max-heap-size on the command line: the worker ends with E_LIMIT and the flag comes back", () => {
  const out = run(["--max-heap-size=3072"], "");
  assert.match(out.code, /^E_LIMIT .*16 MB/);
  assert.ok(out.laterLimitMb >= 3072 - 256 && out.laterLimitMb <= 3072, `later limit ${out.laterLimitMb} MB`);
});

test("with no heap flag the worker ends with E_LIMIT", () => {
  const out = run([], "");
  assert.match(out.code, /^E_LIMIT .*16 MB/);
});

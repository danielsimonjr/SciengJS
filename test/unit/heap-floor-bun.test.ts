// The heap floor under the test runtime (Bun): the host survives a render at MIN_MAX_MEMORY_MB, and a value under it is
// refused with E_CONFIG before a worker starts. test/node/heap-floor.node.mjs proves the same under Node.
import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { MIN_MAX_MEMORY_MB } from "../../src/config.ts";

const child = join(import.meta.dir, "..", "support", "heap-floor-child.mjs");
const index = join(import.meta.dir, "..", "..", "src", "index.ts");

function run(mb: number): { result: string; addedJobs: number } {
  const out = spawnSync(process.execPath, [child, index, String(mb)], { encoding: "utf8", timeout: 120000 });
  expect(out.status, out.stderr).toBe(0);
  return JSON.parse(out.stdout.trim().split("\n").pop()!);
}

test("the host survives a render at the heap floor", () => {
  expect(["OK", "E_LIMIT"]).toContain(run(MIN_MAX_MEMORY_MB).result);
}, 130000);

test("a heap limit under the floor is refused with E_CONFIG before a worker starts", () => {
  for (const mb of [MIN_MAX_MEMORY_MB - 1, 2, 1]) expect(run(mb)).toEqual({ result: "E_CONFIG", addedJobs: 0 });
}, 400000);

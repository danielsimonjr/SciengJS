import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "bun:test";

// The type-level checks of the options (test/types/options-types.check.ts) run in `bun run typecheck`. This test runs
// the same compiler on that file alone and asserts that it reports nothing, so a change that weakens the types fails
// an assertion here, and the mutation runner (which runs `bun test` only) counts it as killed by an assertion.

const TSC = fileURLToPath(new URL("../../node_modules/typescript/bin/tsc", import.meta.url));
const PROJECT = fileURLToPath(new URL("../types/tsconfig.json", import.meta.url));

// The compiler needs about five seconds on a slow machine, so the test sets its own limit, above the default of bun test.
const COMPILE_LIMIT_MS = 180000;

test("the type checks of the options compile: each unknown name and each wrong value is a compile error", () => {
  const run = spawnSync(process.execPath, [TSC, "--noEmit", "-p", PROJECT], { encoding: "utf8", timeout: COMPILE_LIMIT_MS });
  expect(run.error).toBeUndefined();
  expect(run.stdout).toBe("");
  expect(run.status).toBe(0);
}, COMPILE_LIMIT_MS + 10000);

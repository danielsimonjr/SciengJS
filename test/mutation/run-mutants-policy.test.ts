// The verdict policy of the mutation runner: what makes a run fail, and the check of the lists with no test run.
// A mutant whose original text no longer occurs exactly once fails the run. A survivor fails the run. A mutant whose
// test file skipped tests is "not run", never "survived" and never "killed".
import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const RUNNER = resolve(import.meta.dir, "run-mutants.mjs");
const LIMIT_MS = 120000;

interface Mutant {
  id: string;
  file?: string;
  test?: string;
  original?: string;
  replacement?: string;
  equivalent?: string | null;
}

const KILLS = 'test("kills", () => { if (mutated) expect(1).toBe(2); });';
const SURVIVES = 'test("passes", () => { expect(1).toBe(1); });';
const SKIPS = 'test("passes", () => { expect(1).toBe(1); });\ntest.skipIf(true)("needs a browser", () => { if (mutated) expect(1).toBe(2); });';
const TODOS = 'test("passes", () => { expect(1).toBe(1); });\ntest.todo("later");';
const FAILS_ALWAYS = 'test("fails", () => { throw new Error("this file must not run"); });';

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/** A project with one source file, test files by name, and mutant lists by name. */
function makeProject(tests: Record<string, string>, lists: Record<string, Mutant[]>, source = "export const value = 1;\n"): string {
  const root = mkdtempSync(join(tmpdir(), "sciengjs-mutation-policy-"));
  roots.push(root);
  mkdirSync(join(root, "src"));
  writeFileSync(join(root, "src", "value.ts"), source);
  for (const [name, body] of Object.entries(tests)) {
    mkdirSync(dirname(join(root, "test", name)), { recursive: true });
    writeFileSync(
      join(root, "test", name),
      [
        'import { expect, test } from "bun:test";',
        'import { readFileSync } from "node:fs";',
        'import { join } from "node:path";',
        'const mutated = readFileSync(join(import.meta.dir, "..", "src", "value.ts"), "utf8").includes("MUTATED");',
        body,
        "",
      ].join("\n"),
    );
  }
  mkdirSync(join(root, "test", "mutation"), { recursive: true });
  for (const [name, mutants] of Object.entries(lists)) {
    writeFileSync(join(root, "test", "mutation", name), JSON.stringify({ mutants: mutants.map(withDefaults) }));
  }
  return root;
}

const withDefaults = (m: Mutant): Mutant => ({
  file: "src/value.ts",
  test: "test/probe.test.ts",
  original: "export const value = 1;",
  replacement: "export const value = 2; // MUTATED",
  equivalent: null,
  ...m,
});

/** Runs the runner. Returns the exit code, the output and the markdown report. */
function run(root: string, args: string[], env: Record<string, string> = {}): { code: number | null; out: string; report: string } {
  const report = join(root, "report.md");
  const r = spawnSync(process.execPath, [RUNNER, `--root=${root}`, `--report=${report}`, ...args], {
    env: { ...process.env, BUN_BIN: process.execPath, ...env },
    encoding: "utf8",
    timeout: LIMIT_MS,
  });
  let text = "";
  try {
    text = readFileSync(report, "utf8");
  } catch {
    // A run that stops before the report has none.
  }
  return { code: r.status, out: `${r.stdout}${r.stderr}`, report: text };
}

const resultOf = (report: string, id: string) => new RegExp(`\\| ${id} \\| [^|]* \\| ([a-z ]+) \\|`).exec(report)?.[1];

describe("the exit code of a run", () => {
  test("a run in which every non-equivalent mutant is killed exits 0", () => {
    const r = run(makeProject({ "probe.test.ts": KILLS }, { "mutants.json": [{ id: "a" }] }), []);
    expect([r.code, resultOf(r.report, "a")]).toEqual([0, "killed"]);
  }, LIMIT_MS);

  test("a surviving non-equivalent mutant exits 1", () => {
    const r = run(makeProject({ "probe.test.ts": SURVIVES }, { "mutants.json": [{ id: "a" }] }), []);
    expect([r.code, resultOf(r.report, "a")]).toEqual([1, "survived"]);
  }, LIMIT_MS);

  test("a surviving equivalent mutant does not fail the run", () => {
    const r = run(makeProject({ "probe.test.ts": SURVIVES }, { "mutants.json": [{ id: "a", equivalent: "the output is the same" }] }), []);
    expect(r.code).toBe(0);
  }, LIMIT_MS);

  test("a mutant whose original text does not occur exits 1, is reported invalid and is never killed or skipped", () => {
    const root = makeProject({ "probe.test.ts": KILLS }, { "mutants.json": [{ id: "a" }, { id: "stale", original: "export const gone = 1;" }] });
    const r = run(root, []);
    expect([r.code, resultOf(r.report, "stale"), resultOf(r.report, "a")]).toEqual([1, "invalid", "killed"]);
    expect(r.out).toContain("stale");
  }, LIMIT_MS);

  test("an equivalent mutant whose original text is stale still fails the run", () => {
    const root = makeProject({ "probe.test.ts": KILLS }, { "mutants.json": [{ id: "a" }, { id: "stale", original: "export const gone = 1;", equivalent: "the output is the same" }] });
    const r = run(root, []);
    expect([r.code, resultOf(r.report, "stale")]).toEqual([1, "invalid"]);
  }, LIMIT_MS);

  test("a mutant whose original text occurs twice exits 1 as well", () => {
    const root = makeProject({ "probe.test.ts": KILLS }, { "mutants.json": [{ id: "dup" }] }, "export const value = 1;\nexport const value = 1;\n");
    const r = run(root, []);
    expect([r.code, resultOf(r.report, "dup")]).toEqual([1, "invalid"]);
  }, LIMIT_MS);
});

describe("a test that skipped", () => {
  const project = () => makeProject({ "probe.test.ts": SKIPS }, { "mutants.json": [{ id: "a" }] });

  test("a mutant that no test failed on, in a file that skipped tests, is not run: it is neither survived nor killed", () => {
    const r = run(project(), []);
    expect(resultOf(r.report, "a")).toBe("not run");
    expect(r.report).toContain("1 not run");
    expect(r.code).toBe(1);
  }, LIMIT_MS);

  test("--allow-not-run lets a partial local run exit 0 and still reports not run", () => {
    const r = run(project(), ["--allow-not-run"]);
    expect([r.code, resultOf(r.report, "a")]).toEqual([0, "not run"]);
  }, LIMIT_MS);

  test("a todo test counts as not run, as a skipped test does", () => {
    const r = run(makeProject({ "probe.test.ts": TODOS }, { "mutants.json": [{ id: "a" }] }), []);
    expect([r.code, resultOf(r.report, "a")]).toEqual([1, "not run"]);
  }, LIMIT_MS);

  test("the environment variable MUTATION_ALLOW_NOT_RUN=1 allows a not run mutant, as the flag does", () => {
    const r = run(project(), [], { MUTATION_ALLOW_NOT_RUN: "1" });
    expect([r.code, resultOf(r.report, "a")]).toEqual([0, "not run"]);
  }, LIMIT_MS);

  test("a failing test is a kill even when the file skipped other tests", () => {
    const body = `${KILLS}\ntest.skipIf(true)("needs a browser", () => {});`;
    const r = run(makeProject({ "probe.test.ts": body }, { "mutants.json": [{ id: "a" }] }), []);
    expect([r.code, resultOf(r.report, "a")]).toEqual([0, "killed"]);
  }, LIMIT_MS);
});

describe("--validate", () => {
  test("it checks the lists, runs no test and exits 0 when every mutant is valid", () => {
    const r = run(makeProject({ "probe.test.ts": FAILS_ALWAYS }, { "mutants.json": [{ id: "a" }] }), ["--validate"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("1 mutants");
  }, LIMIT_MS);

  test("it exits 1 and names a mutant whose original text is stale", () => {
    const r = run(makeProject({ "probe.test.ts": FAILS_ALWAYS }, { "mutants.json": [{ id: "stale", original: "nowhere" }] }), ["--validate"]);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/stale.*occurs 0 times/);
  }, LIMIT_MS);

  test.each([
    ["a file that does not exist", { file: "src/none.ts" }, /file/],
    ["a test file that does not exist", { test: "test/none.test.ts" }, /test file/],
    ["a replacement equal to the original", { replacement: "export const value = 1;" }, /replacement/],
    ["an equivalent that is an empty string", { equivalent: "" }, /equivalent/],
    ["an equivalent that holds only blanks", { equivalent: "   " }, /equivalent/],
    ["an original text that occurs twice", { original: "export" }, /occurs 2 times/],
  ])("it exits 1 for %s", (_label, over, pattern) => {
    const r = run(makeProject({ "probe.test.ts": FAILS_ALWAYS }, { "mutants.json": [{ id: "m", ...over }] }, "export const value = 1;\nexport const other = 2;\n"), ["--validate"]);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(pattern);
  }, LIMIT_MS);

  test("it exits 1 for an id that two mutants of one list share", () => {
    const r = run(makeProject({ "probe.test.ts": FAILS_ALWAYS }, { "mutants.json": [{ id: "m" }, { id: "m" }] }), ["--validate"]);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/twice/);
  }, LIMIT_MS);
});

describe("a folder as the config", () => {
  test("every list of the folder is read, and one stale list fails the check", () => {
    const root = makeProject({ "probe.test.ts": FAILS_ALWAYS }, { "one-mutants.json": [{ id: "a" }], "two-mutants.json": [{ id: "b", original: "nowhere" }] });
    const r = run(root, ["--validate", "--config=test/mutation"]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("two-mutants.json");
    expect(r.out).toContain("2 mutants in 2 list(s)");
  }, LIMIT_MS);

  test("a folder run kills across lists and exits 0 when all are killed", () => {
    const root = makeProject({ "probe.test.ts": KILLS }, { "one-mutants.json": [{ id: "a" }], "two-mutants.json": [{ id: "b" }] });
    const r = run(root, ["--config=test/mutation"]);
    expect([r.code, resultOf(r.report, "a"), resultOf(r.report, "b")]).toEqual([0, "killed", "killed"]);
  }, LIMIT_MS);

  test("--list prints the names of the lists as JSON, with no run", () => {
    const root = makeProject({ "probe.test.ts": FAILS_ALWAYS }, { "one-mutants.json": [{ id: "a" }], "two-mutants.json": [{ id: "b" }] });
    const r = run(root, ["--list", "--config=test/mutation"]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out.trim())).toEqual(["test/mutation/one-mutants.json", "test/mutation/two-mutants.json"]);
  }, LIMIT_MS);
});

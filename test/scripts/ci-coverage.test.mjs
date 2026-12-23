import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { findUncovered, jobBlock, kindOf, staleReferences } from "../support/ci-coverage.mjs";
import { LIMITS } from "../support/limits.ts";

// Each test of the repository files runs git and reads each test file. That took 0.1 s alone, and 6.3 s in a loaded
// run of the full suite, which is more than the bun default of 5 s.
setDefaultTimeout(LIMITS.lightFileDefaultMs);

const root = resolve(import.meta.dir, "..", "..");
const config = JSON.parse(readFileSync(join(root, "test/support/ci-coverage.json"), "utf8"));
const read = (path) => readFileSync(join(root, path), "utf8");
const tracked = () => execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
const workflowsOf = () => {
  const folder = join(root, config.workflowFolder);
  return readdirSync(folder)
    .filter((name) => /\.ya?ml$/.test(name))
    .map((name) => ({ name, text: readFileSync(join(folder, name), "utf8") }));
};

const CI = ["jobs:", "  test:", "    env:", "      SCIENG_BROWSER: x", "    steps:", "      - run: bun test", "  smoke:", "    steps:", "      - run: node --test test/node/a.node.mjs"].join("\n");
const fixture = (files, texts, workflows = [{ name: "ci.yml", text: CI }], packageJson = { scripts: {} }) =>
  findUncovered({ files, read: (path) => texts[path] ?? "", workflows, packageJson, config });

describe("the finder of test files that no job runs", () => {
  test("a test file under `bun test` and a named node test are covered", () => {
    expect(fixture(["test/unit/a.test.ts", "test/node/a.node.mjs"], {})).toEqual([]);
  });

  test("a node test that no workflow names is reported", () => {
    expect(fixture(["test/node/b.node.mjs"], {}).map((p) => p.path)).toEqual(["test/node/b.node.mjs"]);
  });

  test("a gate script that no workflow names is reported, and a listed helper is not", () => {
    const hits = fixture(["test/node/gate.mjs", "test/node/browser-probe.mjs", "test/node/sub/x.mjs"], {});
    expect(hits.map((p) => p.path)).toEqual(["test/node/gate.mjs"]);
  });

  test("a file that skips without a TeX variable needs a workflow line that sets the variable and names the file", () => {
    const texts = { "test/unit/t.test.ts": "const d = process.env.SCIENG_TEX_BUILD_DIR;" };
    expect(fixture(["test/unit/t.test.ts"], texts).map((p) => p.reason)).toEqual([expect.stringContaining("SCIENG_TEX_BUILD_DIR")]);
    const ok = { name: "tex.yml", text: "      - run: SCIENG_TEX_BUILD_DIR=.tex-build bun test test/unit/t.test.ts" };
    expect(fixture(["test/unit/t.test.ts"], texts, [{ name: "ci.yml", text: CI }, ok])).toEqual([]);
  });

  test("the variable on another line does not count", () => {
    const texts = { "test/unit/t.test.ts": "texBuildOrSkip()" };
    const split = { name: "tex.yml", text: "SCIENG_TEX_BUILD_DIR=.tex-build\nbun test test/unit/t.test.ts" };
    expect(fixture(["test/unit/t.test.ts"], texts, [{ name: "ci.yml", text: CI }, split])).toHaveLength(1);
  });

  test("a browser test needs the variable in the env of the test job", () => {
    const texts = { "test/integration/b.test.ts": "process.env.SCIENG_BROWSER" };
    expect(fixture(["test/integration/b.test.ts"], texts)).toEqual([]);
    const bare = { name: "ci.yml", text: CI.replace("      SCIENG_BROWSER: x\n", "") };
    expect(fixture(["test/integration/b.test.ts"], texts, [bare]).map((p) => p.reason)).toEqual([expect.stringContaining("does not set SCIENG_BROWSER")]);
  });

  test("a listed exception is accepted", () => {
    const texts = { "test/integration/gallery.test.ts": "env: { SCIENG_TEX_BUNDLE_DIR: bundles }" };
    expect(fixture(["test/integration/gallery.test.ts"], texts)).toEqual([]);
  });

  test("`bun test` with a path in every step covers nothing by itself", () => {
    const only = { name: "ci.yml", text: "      - run: bun test test/unit/a.test.ts" };
    expect(fixture(["test/unit/b.test.ts"], {}, [only]).map((p) => p.path)).toEqual(["test/unit/b.test.ts"]);
  });

  test("a wrapped `bun test` step covers every file", () => {
    const wrapped = { name: "ci.yml", text: "        run: node scripts/check-temp-leaks.mjs -- bun test" };
    expect(fixture(["test/unit/b.test.ts"], {}, [wrapped])).toEqual([]);
  });

  test("the script `test:node` covers the files that it names", () => {
    const wf = [{ name: "ci.yml", text: CI.replace("node --test test/node/a.node.mjs", "bun run test:node") }];
    const pkg = { scripts: { "test:node": "node --test test/node/a.node.mjs" } };
    expect(fixture(["test/node/a.node.mjs", "test/node/z.node.mjs"], {}, wf, pkg).map((p) => p.path)).toEqual(["test/node/z.node.mjs"]);
  });

  test("a workflow that names a file git does not track is reported", () => {
    const stale = { name: "tex.yml", text: "      - run: bun test test/unit/gone.test.ts" };
    const known = ["test/node/a.node.mjs"];
    expect(staleReferences({ files: known, workflows: [{ name: "ci.yml", text: CI }, stale] }).map((p) => p.path)).toEqual(["test/unit/gone.test.ts"]);
  });

  test("kindOf and jobBlock", () => {
    expect(["a.test.ts", "a.test.mjs", "a.spec.ts", "x.node.mjs", "test/node/g.mjs", "test/node/s/h.mjs", "src/a.ts"].map((p) => kindOf(p, config)))
      .toEqual(["bun", "bun", "bun", "node", "script", null, null]);
    expect(jobBlock(CI, "smoke")).toContain("a.node.mjs");
    expect(jobBlock(CI, "smoke")).not.toContain("SCIENG_BROWSER");
    expect(jobBlock(CI, "none")).toBe("");
  });
});

describe("the files of this repository", () => {
  test("each test file is in a job", () => {
    const problems = findUncovered({ files: tracked(), read, workflows: workflowsOf(), packageJson: JSON.parse(read("package.json")), config });
    expect(problems.map((p) => `${p.path}: ${p.reason}`)).toEqual([]);
  });

  test("no workflow names a test file that git does not track", () => {
    expect(staleReferences({ files: tracked(), workflows: workflowsOf() })).toEqual([]);
  });

  test("the data file lists only helpers that exist", () => {
    const files = new Set(tracked());
    expect(config.helpers.filter((h) => !files.has(h.path)).map((h) => h.path)).toEqual([]);
    expect(config.gateExceptions.filter((e) => !files.has(e.path)).map((e) => e.path)).toEqual([]);
  });
});

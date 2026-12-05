// The matrix of the mutation workflow: one entry for each mutant list, with the words that the list needs.
import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { matrixOf, needsOf } from "../../scripts/mutation-plan.mjs";

const repo = resolve(import.meta.dir, "..", "..");
const script = join(repo, "scripts", "mutation-plan.mjs");
const runner = join(repo, "test", "mutation", "run-mutants.mjs");

const roots = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

const mutant = { id: "a", file: "src/a.ts", test: "test/a.test.ts", original: "x", replacement: "y", equivalent: null };

/** A project folder with the named lists. Returns the root. */
function project(lists) {
  const root = mkdtempSync(join(tmpdir(), "sciengjs-mutation-plan-"));
  roots.push(root);
  mkdirSync(join(root, "test", "mutation"), { recursive: true });
  for (const [name, body] of Object.entries(lists)) writeFileSync(join(root, "test", "mutation", name), JSON.stringify({ mutants: [mutant], ...body }));
  return root;
}

function plan(root, ...extra) {
  const r = spawnSync(process.execPath, [script, `--root=${root}`, `--runner=${runner}`, ...extra], { encoding: "utf8", timeout: 60000 });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

describe("needsOf", () => {
  test("a list with no key needs nothing, and a list of words is kept", () => {
    expect(needsOf("l", undefined)).toEqual([]);
    expect(needsOf("l", ["tex-bundles", "browser"])).toEqual(["tex-bundles", "browser"]);
  });

  test.each([
    ["a text", "tex-bundles"],
    ["an empty word", [""]],
    ["a word with a space", ["tex bundles"]],
    ["a word with a capital", ["Browser"]],
    ["a number", [1]],
    ["a repeated word", ["a", "a"]],
  ])("it refuses %s", (_label, value) => {
    expect(() => needsOf("test/mutation/l.json", value)).toThrow(/l\.json/);
  });
});

describe("matrixOf", () => {
  test("each entry holds the path, the file name without its extension and the words in one text", () => {
    expect(matrixOf([{ list: "test/mutation/a-mutants.json", needs: ["x", "y"] }, { list: "test/mutation/b.json", needs: undefined }])).toEqual({
      include: [
        { list: "test/mutation/a-mutants.json", name: "a-mutants", needs: "x y" },
        { list: "test/mutation/b.json", name: "b", needs: "" },
      ],
    });
  });
});

describe("the script", () => {
  test("it prints one entry for each list of the folder, in name order, with exit 0", () => {
    const r = plan(project({ "two-mutants.json": { needs: ["tex-bundles"] }, "one-mutants.json": {} }));
    expect([r.code, JSON.parse(r.out)]).toEqual([
      0,
      {
        include: [
          { list: "test/mutation/one-mutants.json", name: "one-mutants", needs: "" },
          { list: "test/mutation/two-mutants.json", name: "two-mutants", needs: "tex-bundles" },
        ],
      },
    ]);
  });

  test("a list that names its needs wrongly gives exit 1 and names the list", () => {
    const r = plan(project({ "bad-mutants.json": { needs: "tex-bundles" } }));
    expect([r.code, r.out]).toEqual([1, ""]);
    expect(r.err).toContain("bad-mutants.json");
  });

  test("a folder that the runner cannot read gives exit 2 and prints no matrix", () => {
    const r = plan(project({ "one-mutants.json": {} }), "--config=test/none");
    expect([r.code, r.out]).toEqual([2, ""]);
    expect(r.err).toContain("the runner cannot name the lists");
  });

  test("--config names one list", () => {
    const r = plan(project({ "one-mutants.json": {}, "two-mutants.json": {} }), "--config=test/mutation/two-mutants.json");
    expect(JSON.parse(r.out).include.map((e) => e.name)).toEqual(["two-mutants"]);
  });
});

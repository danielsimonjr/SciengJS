import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..", "..");
const read = (path) => readFileSync(join(root, path), "utf8");
const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);

// 2.11.0 is the first version of repo-tools whose `docs` gate reads exported constants.
const FIRST_WITH_CONSTANTS = [2, 11, 0];
const NAME = "@danielsimonjr/repo-tools";

/** Each version that a workflow, a hook or a dependency list of package.json names for the tool. */
function pinsOf() {
  const pins = [];
  for (const path of tracked.filter((p) => p.startsWith(".github/") || p === "package.json" || p.startsWith(".husky/"))) {
    const text = read(path);
    for (const m of text.matchAll(/@danielsimonjr\/repo-tools@([^\s"'`)]+)/g)) pins.push({ path, version: m[1] });
    if (path === "package.json") {
      const manifest = JSON.parse(text);
      for (const key of ["dependencies", "devDependencies", "optionalDependencies"]) {
        if (manifest[key]?.[NAME] !== undefined) pins.push({ path: `${path} ${key}`, version: manifest[key][NAME] });
      }
    }
  }
  return pins;
}

const parts = (v) => v.split(".").map(Number);
const atLeast = (v, floor) => parts(v).reduce((acc, n, i) => (acc !== 0 ? acc : n - floor[i]), 0) >= 0;

describe("the repo-tools version", () => {
  test("a workflow pins the tool", () => {
    expect(pinsOf().length).toBeGreaterThan(0);
  });

  test("each place that names a version names the same exact version", () => {
    const pins = pinsOf();
    expect(pins.filter((p) => !/^\d+\.\d+\.\d+$/.test(p.version)).map((p) => `${p.path}: ${p.version}`)).toEqual([]);
    expect([...new Set(pins.map((p) => p.version))]).toHaveLength(1);
  });

  test("the version reads exported constants", () => {
    for (const pin of pinsOf()) expect([pin.path, atLeast(pin.version, FIRST_WITH_CONSTANTS)]).toEqual([pin.path, true]);
  });
});

describe("the doc comment gate of src", () => {
  test("the gate counts exported constants", () => {
    expect(JSON.parse(read("src/.code-docs.json")).constants).toBe(true);
  });
});

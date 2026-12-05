import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..", "..");
const read = (path) => readFileSync(join(root, path), "utf8");
const packageJson = JSON.parse(read("package.json"));
const scripts = packageJson.scripts;
const TOOL = "@danielsimonjr/repo-tools";

/** The TypeScript project of each `tsc` command of a script, and whether the command writes no file. */
function projectsOf(script) {
  return script.split("&&").map((part) => {
    const words = part.trim().split(/\s+/);
    const flag = words.findIndex((w) => w === "-p" || w === "--project");
    return { tsc: words[0] === "tsc", project: flag >= 0 ? words[flag + 1] : "tsconfig.json", noEmit: words.includes("--noEmit") };
  });
}

describe("the typecheck", () => {
  const configs = readdirSync(root).filter((name) => /^tsconfig(\..+)?\.json$/.test(name)).sort();

  test("it runs tsc with no output on every tsconfig of the root, so it sees each error that the build sees", () => {
    const commands = projectsOf(scripts.typecheck);
    expect(commands.every((c) => c.tsc && c.noEmit)).toBe(true);
    expect(commands.map((c) => c.project).sort()).toEqual(configs);
  });

  test("the build project is one of them", () => {
    expect(String(scripts.build)).toContain("tsc -p tsconfig.build.json");
    expect(projectsOf(scripts.typecheck).map((c) => c.project)).toContain("tsconfig.build.json");
  });
});

describe("the documentation scripts", () => {
  test("each one runs the repo-tools of the lockfile", () => {
    expect(scripts["docs:map"]).toBe("repo-tools map .");
    expect(scripts["docs:check"]).toBe("repo-tools check . --docs=docs/architecture");
    expect(scripts["docs:comments"]).toBe("repo-tools docs check src");
  });

  test("the CI job of the architecture documents runs them and names the repair", () => {
    const ci = read(".github/workflows/ci.yml");
    expect(ci).toContain("bun run docs:check");
    expect(ci).toContain("bun run docs:comments");
    expect(ci).toMatch(/::error[^\n]*bun run docs:map/);
  });
});

describe("the repo-tools pin", () => {
  const version = packageJson.devDependencies?.[TOOL];

  test("package.json lists the tool as a development dependency with one exact version", () => {
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  test("bun.lock holds the same version and its integrity hash", () => {
    const entry = read("bun.lock")
      .split(/\r?\n/)
      .find((line) => line.trimStart().startsWith(`"${TOOL}": [`));
    expect(entry).toBeDefined();
    expect(entry).toContain(`"${TOOL}@${version}"`);
    expect(entry).toMatch(/"sha512-[A-Za-z0-9+/]{86}==",?\s*\]/);
  });
});

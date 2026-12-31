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
    expect(scripts["docs:map"]).toBe("node scripts/architecture-docs.mjs map");
    expect(scripts["docs:check"]).toBe("node scripts/architecture-docs.mjs check");
    expect(read("scripts/architecture-docs.mjs")).toContain("@danielsimonjr/repo-tools/dist/cli.js");
    expect(scripts["docs:comments"]).toBe("repo-tools docs check src");
  });

  test("the CI job of the architecture documents runs them and names the repair", () => {
    const ci = read(".github/workflows/ci.yml");
    expect(ci).toContain("bun run docs:check");
    expect(ci).toContain("bun run docs:comments");
    expect(ci).toMatch(/::error[^\n]*bun run docs:map/);
  });
});

describe("the prose gate", () => {
  const STE = "repo-tools ste README.md AGENTS.md CLAUDE.md CONTRIBUTING.md SECURITY.md docs/ROADMAP.md docs/analysis docs/superpowers changes memory";

  test("the script checks each document that has no older finding, in full", () => {
    expect(scripts["docs:ste"]).toBe(STE);
  });

  test("the script names no generated report, no changelog and no notices file", () => {
    for (const path of ["docs/architecture", "CHANGELOG.md", "THIRD_PARTY_NOTICES.md", "todo.md"]) {
      expect(String(scripts["docs:ste"]).split(" ")).not.toContain(path);
    }
  });

  test("the CI job of the architecture documents runs the script", () => {
    expect(read(".github/workflows/ci.yml")).toContain("bun run docs:ste");
  });

  test("a pull request checks the lines that it changes in todo.md, against the base branch", () => {
    const ci = read(".github/workflows/ci.yml");
    expect(scripts["docs:ste:todo"]).toBe("repo-tools ste todo.md");
    expect(ci).toContain('bun run docs:ste:todo --since="origin/$BASE_REF"');
    const job = ci.slice(ci.indexOf("\n  prose:"));
    expect(job.slice(0, job.indexOf("\n\n  "))).toContain("if: github.event_name == 'pull_request'");
    expect(job).toContain("fetch-depth: 0");
  });
});

describe("the Node versions of CI", () => {
  test("one job runs the smoke test and the Node tests of the built package under Node 24", () => {
    const ci = read(".github/workflows/ci.yml");
    const start = ci.indexOf("\n  smoke-node-24:");
    expect(start).toBeGreaterThan(0);
    const job = ci.slice(start, ci.indexOf("\n  browser-gates:", start));
    expect(job).toContain("node-version: '24'");
    expect(job).toContain("bun install --frozen-lockfile");
    expect(job).toContain("node test/smoke/smoke.mjs");
    expect(job).toContain("bun run test:node");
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

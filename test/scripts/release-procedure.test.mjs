// Tests of the release procedure in the build plan: one place, numbered steps, short sentences, and each script
// that it names exists. Each script of package.json is named.
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const read = (file) => readFileSync(join(ROOT, file), "utf8");
const PLAN = "docs/superpowers/plans/2026-11-01-scieng-engine-build.md";
const HEADING = "### The release procedure";
const MAX_WORDS = 20;

const plan = read(PLAN);
const start = plan.indexOf(HEADING);
const section = start < 0 ? "" : plan.slice(start, plan.slice(start + HEADING.length).search(/\n#{2,3} /) + start + HEADING.length);
const outside = start < 0 ? plan : plan.replace(section, "");
const scripts = Object.keys(JSON.parse(read("package.json")).scripts);
const steps = section.split("\n").filter((line) => /^\d+\. /.test(line));

/** The scripts that a text names: `bun run x`, `npm run x`, `bun test`, and a script name in code marks. */
function namedScripts(text) {
  const named = new Set();
  for (const match of text.matchAll(/\b(?:bun|npm) run ([\w:-]+)/g)) named.add(match[1]);
  if (/\bbun test\b/.test(text)) named.add("test");
  for (const match of text.matchAll(/`([\w:-]+)`/g)) if (scripts.includes(match[1])) named.add(match[1]);
  return named;
}

describe("the release procedure", () => {
  test("exists as a section of the build plan", () => {
    expect(start).toBeGreaterThan(0);
    expect(steps.length).toBeGreaterThanOrEqual(12);
  });

  test("the steps are numbered 1, 2, 3 and so on", () => {
    expect(steps.map((line) => Number.parseInt(line, 10))).toEqual(steps.map((_, index) => index + 1));
  });

  test("the check step compares the release sources with their pins, and the upload step lists them", () => {
    const check = steps.find((line) => /tools\/tex\/check-bundles\.mjs/.test(line)) ?? "";
    const upload = steps.find((line) => /GitHub release/.test(line)) ?? "";
    expect(check).toContain("release-sources.json");
    expect(upload).toContain("src/tex/release-sources.json");
    expect(upload).toContain("xcolor.dtx");
    expect(upload).toContain("src/tex/bundles.json");
  });

  test("the steps name the release actions in order", () => {
    const text = steps.join("\n");
    const order = ["bun run clean", "bun run typecheck", "repo-tools check", "## [Unreleased]", "annotated tag", "tex-build", "tools/tex/check-bundles.mjs", "GitHub release", "npm pack", "bun run check:release", "npm publish <tarball> --ignore-scripts --access public", "bun run check:published", "npm install"];
    let at = -1;
    for (const marker of order) {
      const index = text.indexOf(marker, at + 1);
      expect(`${marker}: ${index}`).not.toBe(`${marker}: -1`);
      expect(index).toBeGreaterThan(at);
      at = index;
    }
  });

  test("the step before the publish step runs the guard on the tarball that the publish step names", () => {
    const publish = steps.findIndex((line) => /npm publish/.test(line));
    expect(steps.filter((line) => /npm publish/.test(line)).length).toBe(1);
    expect(publish).toBeGreaterThan(0);
    expect(steps[publish - 1]).toContain("`bun run check:release <tarball>`");
    expect(steps[publish]).toContain("`npm publish <tarball> --ignore-scripts");
  });

  test("the procedure says that the publish of a tarball runs no script, and the script prepublishOnly runs the same guard", () => {
    expect(section).toContain("`npm publish <tarball>` runs no lifecycle script");
    expect(section).toContain("`prepublishOnly`");
    expect(scripts).toContain("prepublishOnly");
    const all = JSON.parse(read("package.json")).scripts;
    expect(all.prepublishOnly).toBe(all["check:release"]);
  });

  test("each sentence of a step has at most 20 words", () => {
    const long = [];
    for (const line of steps) {
      const plain = line.replace(/^\d+\.\s+/, "").replace(/`[^`]*`/g, "CODE");
      for (const sentence of plain.split(/(?<=[.!?])\s+/)) {
        const words = sentence.split(/\s+/).filter(Boolean).length;
        if (words > MAX_WORDS) long.push(`${words} words: ${sentence}`);
      }
    }
    expect(long).toEqual([]);
  });

  test("it names every script of package.json", () => {
    const named = namedScripts(section);
    expect(scripts.filter((name) => !named.has(name))).toEqual([]);
  });

  test("it names no script that does not exist", () => {
    const invented = [...section.matchAll(/\b(?:bun|npm) run ([\w:-]+)/g)].map((match) => match[1]).filter((name) => !scripts.includes(name));
    expect(invented).toEqual([]);
  });

  test("each file and folder that it names exists", () => {
    const missing = [];
    for (const match of section.matchAll(/`((?:scripts|tools|test|docs|src)\/[^`\s<>*]+)`/g)) {
      if (!existsSync(join(ROOT, match[1].replace(/[.,;:]$/, "")))) missing.push(match[1]);
    }
    expect(missing).toEqual([]);
  });

  test("it is the only description of the publish steps", () => {
    // The commands of the procedure appear in no other place. The test compares a boolean, so a failure does not print a whole file.
    const commands = /--access public|--ignore-scripts|gh run download|npm pack/;
    for (const [name, text] of [["the build plan outside the section", outside], ["CONTRIBUTING.md", read("CONTRIBUTING.md")], ["AGENTS.md", read("AGENTS.md")]]) {
      expect([name, commands.test(text)]).toEqual([name, false]);
    }
    const row = read("todo.md").split("\n").find((line) => line.includes("I12 release assets")) ?? "";
    expect(/release procedure/.test(row)).toBe(true);
    expect(/npm publish|tex-build artifact/.test(row)).toBe(false);
  });

  test("the plan points at the procedure from the release step", () => {
    expect(outside).toMatch(/\*\*Release\.\*\*[^\n]*release procedure/);
  });
});

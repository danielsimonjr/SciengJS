import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import type { SciengConfig } from "../../src/config.ts";
import { INPUT_TYPES, OUTPUT_FORMATS } from "../../src/types.ts";
import { PAIRS } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import pkg from "../../package.json" with { type: "json" };

test("the published schemas carry the experimental notice", () => {
  const exports = Object.keys(pkg.exports).filter(key => key.startsWith("./schemas/"));
  expect(exports.length).toBeGreaterThan(0);
  const readme = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
  expect(readme).toContain("The `json` output and the schema files are experimental.");
});

test("internal model formats stay outside the public API without a release decision", () => {
  for (const decision of ["", "Act: no-go", "Discuss go", "Act: go\nAct: no-go"]) {
    expect(hasGo(decision)).toBe(false);
  }
  expect(hasGo("Act: go\nDate: 2026-12-26")).toBe(true);
  const file = new URL("../../docs/analysis/universal-model/signatures/go.md", import.meta.url);
  const approved = existsSync(file) && hasGo(readFileSync(file, "utf8"));
  // The compiler checks this flag when the interface changes.
  const hasModelKey: "model" extends keyof SciengConfig ? true : false = false;
  if (approved) return;
  expect(hasModelKey).toBe(false);
  for (const name of ["model", "scng"]) {
    expect(INPUT_TYPES).not.toContain(name);
    expect(OUTPUT_FORMATS).not.toContain(name);
    expect(PAIRS.filter(pair => pair.type === name || pair.format === name)).toEqual([]);
    expect(Object.keys(DEFAULT_REGISTRY).filter(key => key.split(":").includes(name))).toEqual([]);
  }
});

// Q23 protects the file. This guard checks only the decision field.
function hasGo(text: string): boolean {
  const acts = text.split(/\r?\n/).filter(line => /^Act:/i.test(line.trim()));
  return acts.length === 1 && acts[0].trim() === "Act: go";
}

test("the model core needs a nonempty kill criterion before P1", () => {
  for (const heading of ["## The model core", "### The model core ###\r\n", "The model core\n---"]) {
    for (const missing of [undefined, "", " \r\n\t"]) {
      expect(coreAllowed(heading, missing)).toBe(false);
    }
    expect(coreAllowed(heading, "fixture")).toBe(true);
  }
  expect(coreAllowed("See The model core.\n\n## The model core examples")).toBe(true);
  expect(coreAllowed("```md\n## The model core\n```")).toBe(true);

  const design = new URL("../../docs/superpowers/specs/2026-11-01-scieng-engine-design.md", import.meta.url);
  const file = new URL("../../docs/analysis/universal-model/signatures/kill.md", import.meta.url);
  const criterion = existsSync(file) ? readFileSync(file, "utf8") : undefined;
  expect(coreAllowed(readFileSync(design, "utf8"), criterion), "The model core requires signatures/kill.md").toBe(true);
});

// Q23 verifies authorship. This test checks only the prerequisite file.
function coreAllowed(design: string, criterion?: string): boolean {
  if (criterion?.trim()) return true;
  let hasCore = false;
  Bun.markdown.render(design, {
    heading(text) {
      if (text.trim() === "The model core") hasCore = true;
      return text;
    },
  });
  return !hasCore;
}

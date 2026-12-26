import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import type { SciengConfig } from "../../src/config.ts";
import { OUTPUT_FORMATS } from "../../src/types.ts";
import pkg from "../../package.json" with { type: "json" };

test("the published schemas carry the experimental notice", () => {
  const exports = Object.keys(pkg.exports).filter(key => key.startsWith("./schemas/"));
  expect(exports.length).toBeGreaterThan(0);
  const readme = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
  expect(readme).toContain("The `json` output and the schema files are experimental.");
});

test("only an explicit go permits public model options or outputs", () => {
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
  expect(OUTPUT_FORMATS).not.toContain("model");
  expect(OUTPUT_FORMATS).not.toContain("scng");
});

// Q23 protects the file. This guard checks only the decision field.
function hasGo(text: string): boolean {
  const acts = text.split(/\r?\n/).filter(line => /^Act:/i.test(line.trim()));
  return acts.length === 1 && acts[0].trim() === "Act: go";
}

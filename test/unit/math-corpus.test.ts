import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderIsolated } from "../support/test-registry.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

const CORPUS = fileURLToPath(new URL("../corpus/math", import.meta.url));
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const sources = readdirSync(CORPUS).filter((f) => f.endsWith(".tex")).sort();
const expectedOf = (file: string): string => file.replace(/\.tex$/, ".expected.svg");

describe("math corpus", () => {
  test("every source has an expected SVG, and every expected SVG has a source", () => {
    const expected = readdirSync(CORPUS).filter((f) => f.endsWith(".expected.svg")).sort();
    expect(sources.map(expectedOf)).toEqual(expected);
  });

  test("the corpus holds at least six sources", () => {
    expect(sources.length).toBeGreaterThanOrEqual(6);
  });

  test("the expected files come from the pinned MathJax version", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { dependencies: Record<string, string> };
    expect(pkg.dependencies["@mathjax/src"]).toBe("4.1.3");
  });

  for (const file of sources) {
    // The first render of the file loads the worker and MathJax, which takes longer on a loaded machine.
    test(`${file}: the public render is byte-exact with its expected SVG, well formed, with no warning`, async () => {
      const source = readFileSync(join(CORPUS, file), "utf8");
      const expected = readFileSync(join(CORPUS, expectedOf(file)), "utf8");
      const result = await renderIsolated({ type: "math", source, format: "svg" }, { allowNetwork: "none" });
      const svg = new TextDecoder().decode(result.bytes);
      expect(svg).toBe(expected);
      expect(xmlErrors(svg)).toEqual([]);
      expect(result.warnings).toEqual([]);
    }, 60000);
  }

  test("git keeps the corpus files byte for byte, so a CRLF checkout keeps the byte-exact compare", () => {
    const file = "test/corpus/math/fraction.expected.svg";
    const run = spawnSync("git", ["check-attr", "text", "--", file], { cwd: ROOT, encoding: "utf8" });
    expect(run.status).toBe(0);
    expect(run.stdout).toBe(`${file}: text: unset\n`);
  });
});

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PAIRS } from "../../src/pairs.ts";

// The owner decided that the json output and the ./schemas/* exports ship as experimental (R1, finding P-03).
// These tests keep the label in the README and in the design file. To remove the label, the owner also removes
// this test, in the same pull request.

const read = (relative: string): string =>
  readFileSync(fileURLToPath(new URL(relative, import.meta.url)), "utf8").replace(/\r\n/g, "\n");

const README = read("../../README.md");
const DESIGN = read("../../docs/superpowers/specs/2026-11-01-scieng-engine-design.md");

/** The text of one section, from its heading to the next heading of the same level. */
function section(text: string, heading: string): string {
  const start = text.indexOf(`\n${heading}\n`);
  expect(start).toBeGreaterThan(-1);
  const level = heading.slice(0, heading.indexOf(" ") + 1);
  const end = text.indexOf(`\n${level}`, start + heading.length + 2);
  return text.slice(start, end === -1 ? text.length : end);
}

describe("the experimental label of the json output and the schema exports", () => {
  test("the README section Structure output holds the label and its meaning", () => {
    const text = section(README, "## Structure output");
    expect(text).toContain("The `json` output and the schema files are experimental.");
    expect(text).toContain("A field can change in a minor release of the package.");
    expect(text).toContain("The package ships each schema as a JSON Schema file (draft 2020-12). The schema files are experimental.");
  });

  test("the README table of input types labels the json row", () => {
    const count = PAIRS.filter((pair) => pair.format === "json").length;
    expect(README).toContain(`| Each input type with a \`json\` pair (${count} types) | JSON (experimental) |`);
  });

  test("the design section Structure output holds the label and its meaning", () => {
    const text = section(DESIGN, "### Structure output");
    expect(text).toContain("The `json` output and the `./schemas/*` exports are experimental.");
    expect(text).toContain("A field can change in a minor release of the package.");
  });
});

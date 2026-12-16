import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ENV, loadConfig } from "../../src/config.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

/**
 * The configuration table of the README against src/config.ts: each key has a row, each row names the right variable,
 * and each default that is a number or a word equals the default that the loader gives.
 */

// A Windows checkout with core.autocrlf writes CRLF. The tests match LF text, so the line endings are normalized here.
const README = readFileSync(fileURLToPath(new URL("../../README.md", import.meta.url)), "utf8").replace(/\r\n/g, "\n");

/** The README section for a contributor. It names variables of the test setup, which the engine does not read. */
const CONTRIBUTOR_SECTION = "\n## Development\n";

interface Row {
  key: string;
  variable: string;
  default: string;
}

/** The text of the section "Configuration", up to the next section. */
function configSection(): string {
  const start = README.indexOf("\n## Configuration\n");
  expect(start).toBeGreaterThan(-1);
  const end = README.indexOf("\n## ", start + 1);
  return README.slice(start, end);
}

/** The rows of the table of the section, each as key, variable and default. */
function rows(): Row[] {
  const out: Row[] = [];
  for (const line of configSection().split("\n")) {
    const match = /^\| `(\w+)` \| `(SCIENG_\w+)` \| (.+) \|$/.exec(line);
    if (match) out.push({ key: match[1]!, variable: match[2]!, default: match[3]! });
  }
  return out;
}

const KEYS = (Object.keys(ENV) as (keyof typeof ENV)[]).filter((key) => key !== "configFile");

describe("the configuration table of the README", () => {
  test("has a row for each configuration key, and no row for another key", () => {
    expect(rows().map((r) => r.key).sort()).toEqual([...KEYS].sort());
  });

  test("names the environment variable that src/config.ts reads for each key", () => {
    for (const row of rows()) expect(`${row.key}: ${row.variable}`).toBe(`${row.key}: ${ENV[row.key as keyof typeof ENV]}`);
  });

  test("names the variable of the configuration file in the text under the table", () => {
    expect(configSection()).toContain(`\`${ENV.configFile}\``);
  });

  test("names no SCIENG variable that the engine does not read, outside the section for a contributor", () => {
    const known = new Set<string>(Object.values(ENV));
    const start = README.indexOf(CONTRIBUTOR_SECTION);
    expect(start).toBeGreaterThan(-1);
    const end = README.indexOf("\n## ", start + 1);
    const engineText = README.slice(0, start) + (end < 0 ? "" : README.slice(end));
    const named = new Set(engineText.match(/SCIENG_[A-Z0-9_]+/g) ?? []);
    expect([...named].filter((name) => !known.has(name)).sort()).toEqual([]);
  });

  test("gives, for each key whose default is a number, the number that the loader gives", async () => {
    const config = (await loadConfig({}, ISOLATED_CONFIG_DEPS)) as unknown as Record<string, unknown>;
    const numeric = rows().filter((r) => typeof config[r.key] === "number");
    expect(numeric.map((r) => r.key).sort()).toEqual(
      ["batchConcurrency", "imageTimeoutMs", "maxBatchRequests", "maxCadFacets", "maxCadNodes", "maxChemChars", "maxDrawingFacets", "maxImageBytes", "maxMathChars", "maxMemoryMb", "maxSourceBytes", "profileRemoveMs", "timeoutMs"].sort(),
    );
    for (const row of numeric) {
      expect(`${row.key}: ${/^(\d+)/.exec(row.default)?.[1]}`).toBe(`${row.key}: ${config[row.key]}`);
    }
  });

  test("gives the default network policy that the loader gives", async () => {
    const config = await loadConfig({}, ISOLATED_CONFIG_DEPS);
    const row = rows().find((r) => r.key === "allowNetwork")!;
    expect(row.default.startsWith(`\`${config.allowNetwork}\``)).toBe(true);
  });

  test("states the default time limit in the text on the STEP size, with the value of the loader", async () => {
    const config = await loadConfig({}, ISOLATED_CONFIG_DEPS);
    expect(configSection()).toContain(`default \`timeoutMs\` of ${config.timeoutMs / 1000} s`);
  });
});

// The SARIF writer: a pure function from a list of diagnostics to one SARIF 2.1.0 log. The tests hold the parts of
// the SARIF 2.1.0 specification that the writer uses: the required properties and the allowed values.
import { describe, expect, test } from "bun:test";
import * as index from "../../src/index.ts";
import { DIAGNOSTIC_CODES, type Diagnostic } from "../../src/diagnostics.ts";
import { toSarif } from "../../src/sarif.ts";
import { ENGINE_VERSION } from "../../src/version.ts";

const LIST: Diagnostic[] = [
  { code: "E_INPUT", severity: "error", message: "line 3: bad", line: 3, column: 5 },
  { code: "E_LIMIT", severity: "error", message: "too large" },
  { code: "W_STAGE", severity: "warning", message: "line 2: changed", line: 2 },
  { code: "I_NO_CHECK", severity: "info", message: "no check" },
];

describe("the SARIF writer", () => {
  test("the package exports the writer", () => {
    expect(index.toSarif).toBe(toSarif);
  });

  test("an empty list gives a log with the required properties and no result", () => {
    const log = toSarif([]);
    expect(log.version).toBe("2.1.0");
    expect(log.$schema).toBe("https://json.schemastore.org/sarif-2.1.0.json");
    expect(log.runs.length).toBe(1);
    expect(log.runs[0]!.results).toEqual([]);
    expect(log.runs[0]!.columnKind).toBe("utf16CodeUnits");
    expect(log.runs[0]!.tool.driver.name).toBe("sciengjs");
    expect(log.runs[0]!.tool.driver.version).toBe(ENGINE_VERSION);
  });

  test("the driver has one rule for each code, in the order of the list, each with a description", () => {
    const rules = toSarif([]).runs[0]!.tool.driver.rules;
    expect(rules.map((rule) => rule.id)).toEqual([...DIAGNOSTIC_CODES]);
    for (const rule of rules) expect(rule.shortDescription.text.length).toBeGreaterThan(10);
    expect(new Set(rules.map((rule) => rule.shortDescription.text)).size).toBe(rules.length);
  });

  test("a result names its rule, its level and its message", () => {
    const results = toSarif(LIST).runs[0]!.results;
    expect(results.map((r) => [r.ruleId, r.ruleIndex, r.level, r.message.text])).toEqual([
      ["E_INPUT", 0, "error", "line 3: bad"],
      ["E_LIMIT", 2, "error", "too large"],
      ["W_STAGE", 4, "warning", "line 2: changed"],
      ["I_NO_CHECK", 5, "note", "no check"],
    ]);
  });

  test("without a uri no result has a location", () => {
    for (const result of toSarif(LIST).runs[0]!.results) expect("locations" in result).toBe(false);
  });

  test("with a uri each result has one location, and the region follows the position of the diagnostic", () => {
    const results = toSarif(LIST, { uri: "diagrams/a.mmd" }).runs[0]!.results;
    expect(results.map((r) => r.locations)).toEqual([
      [{ physicalLocation: { artifactLocation: { uri: "diagrams/a.mmd" }, region: { startLine: 3, startColumn: 5 } } }],
      [{ physicalLocation: { artifactLocation: { uri: "diagrams/a.mmd" } } }],
      [{ physicalLocation: { artifactLocation: { uri: "diagrams/a.mmd" }, region: { startLine: 2 } } }],
      [{ physicalLocation: { artifactLocation: { uri: "diagrams/a.mmd" } } }],
    ]);
  });

  test("a code that the writer does not know gives a result with no rule index", () => {
    const later = { code: "E_LATER", severity: "error", message: "m" } as unknown as Diagnostic;
    const result = toSarif([later]).runs[0]!.results[0]!;
    expect(result.ruleId).toBe("E_LATER");
    expect("ruleIndex" in result).toBe(false);
  });

  test("the log is plain JSON: a round trip gives the same value, and the input list does not change", () => {
    const before = JSON.stringify(LIST);
    const log = toSarif(LIST, { uri: "a.dot" });
    expect(JSON.parse(JSON.stringify(log))).toEqual(log);
    expect(JSON.stringify(LIST)).toBe(before);
  });
});

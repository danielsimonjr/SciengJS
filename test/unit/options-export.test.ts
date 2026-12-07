import { describe, expect, test } from "bun:test";
import { OPTION_TABLE, type OptionSpec } from "../../src/index.ts";
import { checkOptions, OPTION_TABLE as TABLE_OF_CHECK } from "../../src/options.ts";
import { PAIRS } from "../../src/pairs.ts";

describe("the option table that the package exports", () => {
  test("is the table that the check of render reads", () => {
    expect(OPTION_TABLE).toBe(TABLE_OF_CHECK);
  });

  test("has one row for each pair of the pair table, and no other row", () => {
    expect(Object.keys(OPTION_TABLE).sort()).toEqual(PAIRS.map((p) => `${p.type}:${p.format}`).sort());
  });

  test("gives each option a kind and a line of documentation, with a type that a consumer can name", () => {
    const spec: OptionSpec = OPTION_TABLE["cad:md"].minWall;
    expect(spec.kind).toBe("number");
    for (const row of Object.values(OPTION_TABLE) as Record<string, OptionSpec>[]) {
      for (const option of Object.values(row)) {
        expect(["boolean", "number", "string", "enum"]).toContain(option.kind);
        expect(option.doc.length).toBeGreaterThan(0);
      }
    }
  });

  test("is frozen at every level, so a consumer cannot change a check", () => {
    const seen = new Set<object>();
    const walk = (value: unknown, path: string): void => {
      if (typeof value !== "object" || value === null || seen.has(value)) return;
      seen.add(value);
      expect(Object.isFrozen(value), path).toBe(true);
      for (const [key, child] of Object.entries(value)) walk(child, `${path}.${key}`);
    };
    walk(OPTION_TABLE, "OPTION_TABLE");
  });

  test("rejects a write, and the check keeps its range", () => {
    const scale = (OPTION_TABLE["dot:png"] as unknown as { scale: { min: number } }).scale;
    expect(() => {
      scale.min = -5;
    }).toThrow(TypeError);
    expect(() => {
      (OPTION_TABLE as unknown as Record<string, unknown>)["dot:svg"] = { scale: scale };
    }).toThrow(TypeError);
    expect(() => checkOptions("dot", "png", { scale: -1 })).toThrow("option scale must be");
    expect(() => checkOptions("dot", "svg", { scale: 1 })).toThrow("dot to svg takes no option scale");
  });
});

import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { samples } from "../support/model-numeric-samples.ts";

// N16. A new stage with a runtime-dependent calculation needs its own probe.
// Exclude powers with base 2 used for integer widths, limits and exact scaling.
test("each stage with direct floating-point Math calls has a Node and Bun probe", () => {
  const root = fileURLToPath(new URL("../../src/", import.meta.url));
  const stages = new Set<string>();
  const numeric = /\bMath\.(?:a?(?:sin|cos|tan)h?|atan2|cbrt|exp(?:m1)?|hypot|log(?:1p|2|10)?|pow|sqrt)\s*\(/;
  for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
    if (!file.endsWith(".ts")) continue;
    const source = readFileSync(join(root, file), "utf8");
    if (numeric.test(source) || /(?<!\b2) \*\* /.test(source)) stages.add(file.split(/[\\/]/)[0]);
  }
  expect([...stages].sort()).toEqual(Object.keys(samples()).sort());
});

// Section 5 of the decision record. At cancellation the input scale bounds
// the absolute error even when the derived coordinate is close to zero.
function close(a: number, b: number, scale: number): boolean {
  return Number.isFinite(a) && Number.isFinite(b) &&
    Math.abs(a - b) <= 2 ** -40 * Math.max(Math.abs(a), Math.abs(b), scale);
}

test("the derived value bound accepts cancellation and rejects outliers", () => {
  expect(close(0, 8 * 2 ** -40, 8)).toBe(true);
  expect(close(0, 9 * 2 ** -40, 8)).toBe(false);
  expect(close(100, 100 + 90 * 2 ** -40, 1)).toBe(true);
  expect(close(Infinity, Infinity, 1)).toBe(false);
});

test("the derived values of each stage agree on Node and Bun", () => {
  const script = fileURLToPath(new URL("../support/model-numeric-samples.ts", import.meta.url));
  const output = execFileSync("node", ["--experimental-strip-types", script], {
    encoding: "utf8", timeout: 30000, maxBuffer: 8 * 1024 * 1024,
  });
  const node: ReturnType<typeof samples> = JSON.parse(output);
  const bun = samples();
  expect(Object.keys(node)).toEqual(Object.keys(bun));
  for (const [stage, { values, scale }] of Object.entries(bun)) {
    const other = node[stage]!;
    expect(values.length, stage).toBeGreaterThan(0);
    expect(other.values.length, stage).toBe(values.length);
    const index = values.findIndex((value, i) => !close(value, other.values[i]!, scale));
    expect(index, stage + " at " + index + ": " + values[index] + " vs " + other.values[index]).toBe(-1);
  }
}, 35000);

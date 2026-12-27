import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { validate, report, summarize } from "./report.ts";

const path = new URL("../../../docs/analysis/universal-model/fit2-results.md", import.meta.url);

test("each pinned input has a checked mapping and two recorded sizes", async () => {
  expect(await report()).toBe(readFileSync(path, "utf8").replaceAll("\r\n", "\n"));
}, 30000);

test("size checks reject missing or implausible samples", () => {
  const sample = { source: 1, json: 1, arrays: 0 };
  expect(() => validate("dot", [sample])).toThrow();
  expect(() => validate("dot", [sample, sample])).toThrow();
  expect(() => validate("math", [sample, { ...sample, source: 7873 }])).toThrow();
});

test("the stop counts only eligible ratios strictly over 16", () => {
  const make = (n: number) => Array.from({ length: n }, (_,i) => ({ counted: true, ratio: i < 3 ? 17 : 16 }));
  expect(() => summarize(make(39))).toThrow(/minimum/);
  expect(summarize([...make(40), { counted: false, ratio: 30 }])).toEqual({ counted: 40, over: 3 });
  expect(() => summarize([...make(40), { counted: true, ratio: 16.001 }])).toThrow(/stop/);
});

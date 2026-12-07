// The rows of the render-time budget come from recorded samples. A sample is the four ratios that the gate printed in one CI job.
// The tests read two data files and no clock. They fail when a runtime has fewer than 10 samples, when a Linux or macOS row is not the
// median of its own samples, when two runtimes have the same row, or when a recorded sample is near its own limit.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
// @ts-expect-error The module is a plain .mjs file that the node gate script also imports.
import { median } from "../support/tex-render-gate.mjs";

type Check = "picture" | "engine" | "svg" | "load";
type Row = Record<`${Check}Ratio`, number> & { source: string };
type Sample = Record<`${Check}Ratio`, number> & { run: number; job: number; runtime: string; sha: string };
type Budget = { marginRatio: number; margins: Partial<Record<Check, number>>; runtimes: Record<string, Row> };

const support = join(import.meta.dir, "..", "support");
const budget = JSON.parse(readFileSync(join(support, "tex-render-budget.json"), "utf8")) as Budget;
const samples = (JSON.parse(readFileSync(join(support, "tex-render-samples.json"), "utf8")) as { samples: Sample[] }).samples;

const KEYS = ["darwin-bun", "darwin-node", "linux-bun", "linux-node", "win32-bun", "win32-node"];
const CHECKS: Check[] = ["picture", "engine", "svg", "load"];
// A runtime needs this many samples before its row can be a median (the issue asks for at least 10 runs).
const MIN_SAMPLES = 10;
// The limit of a check must be at least this many times the largest recorded value of the check, so a busy runner does not fail the gate.
const MIN_HEADROOM = 1.5;

const round3 = (x: number): number => Number(x.toPrecision(3));
const samplesOf = (key: string): Sample[] => samples.filter((s) => s.runtime === key);
const limitOf = (key: string, check: Check): number => budget.runtimes[key][`${check}Ratio`] * (1 + (budget.margins[check] ?? budget.marginRatio));

describe("the samples of the render-time gate", () => {
  test("the budget has one row for each of the six runtimes", () => {
    expect(Object.keys(budget.runtimes).sort()).toEqual(KEYS);
  });

  test("each runtime has at least 10 samples, and each job is counted once", () => {
    for (const key of KEYS) expect(samplesOf(key).length).toBeGreaterThanOrEqual(MIN_SAMPLES);
    expect(samples.every((s) => KEYS.includes(s.runtime))).toBe(true);
    expect(new Set(samples.map((s) => s.job)).size).toBe(samples.length);
    expect(new Set(samples.map((s) => `${s.run}/${s.runtime}`)).size).toBe(samples.length);
  });

  test("each recorded ratio is a positive finite number", () => {
    for (const s of samples) for (const check of CHECKS) expect(s[`${check}Ratio`] > 0 && Number.isFinite(s[`${check}Ratio`])).toBe(true);
  });
});

describe("the rows of the budget", () => {
  test("a Linux or macOS row is the median of its own samples, rounded to three significant digits", () => {
    const problems: string[] = [];
    for (const key of KEYS.filter((k) => !k.startsWith("win32"))) {
      const own = samplesOf(key);
      const expected = Object.fromEntries(CHECKS.map((c) => [`${c}Ratio`, round3(median(own.map((s) => s[`${c}Ratio`])))]));
      const row = budget.runtimes[key];
      if (row.source !== `median of ${own.length} jobs`) problems.push(`${key}: source is "${row.source}", expected "median of ${own.length} jobs"`);
      for (const [name, value] of Object.entries(expected)) {
        if (row[name as `${Check}Ratio`] !== value) problems.push(`${key}: ${name} is ${row[name as `${Check}Ratio`]}, expected ${value}; the row of the samples is ${JSON.stringify(expected)}`);
      }
    }
    expect(problems).toEqual([]);
  });

  test("no two runtimes have the same row, so no row is a copy of another runtime", () => {
    const seen = new Map<string, string>();
    for (const key of KEYS) {
      const row = budget.runtimes[key];
      const id = CHECKS.map((c) => row[`${c}Ratio`]).join("/");
      expect(seen.get(id)).toBeUndefined();
      seen.set(id, key);
    }
  });

  test("every recorded sample is under the limit of its runtime, with at least 1.5 times headroom for the largest", () => {
    const problems: string[] = [];
    for (const key of KEYS) {
      for (const check of CHECKS) {
        const largest = Math.max(...samplesOf(key).map((s) => s[`${check}Ratio`]));
        const limit = limitOf(key, check);
        if (largest > limit) problems.push(`${key} ${check}: the largest sample ${largest} is over the limit ${limit}`);
        else if (limit < MIN_HEADROOM * largest) problems.push(`${key} ${check}: the limit ${limit} is under ${MIN_HEADROOM} times the largest sample ${largest}`);
      }
    }
    expect(problems).toEqual([]);
  });
});

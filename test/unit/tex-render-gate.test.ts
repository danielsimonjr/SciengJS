// The verdict of the render-time gate is a pure function of ratios. A ratio compares two times that one job measured in turn,
// so a busy host that slows both by the same factor does not change the verdict. No test here reads a clock.
import { describe, expect, test } from "bun:test";
// @ts-expect-error The module is a plain .mjs file that the node gate script also imports.
import { judge, median, ratios } from "../support/tex-render-gate.mjs";

type Measured = { kernel: number[]; ref: number[]; circuitTex: number[]; circuitSvg: number[]; load: number[] };
const budget = { marginRatio: 1.5 };
const row = { pictureRatio: 2.0, engineRatio: 50, svgRatio: 0.04, loadRatio: 8 };
const idle: Measured = { kernel: [10, 10, 10], ref: [500, 500, 500], circuitTex: [1000, 1000, 1000], circuitSvg: [20, 20, 20], load: [80, 80, 80] };
const scale = (m: Measured, factor: number): Measured => ({
  kernel: m.kernel.map((x) => x * factor),
  ref: m.ref.map((x) => x * factor),
  circuitTex: m.circuitTex.map((x) => x * factor),
  circuitSvg: m.circuitSvg.map((x) => x * factor),
  load: m.load.map((x) => x * factor),
});

describe("the medians and the ratios", () => {
  test("the median of an odd and an even list, and of a list that is not sorted", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([7])).toBe(7);
  });

  test("the median sorts by value and not by text, and it does not change the list it reads", () => {
    const xs = [10, 9, 100];
    expect(median(xs)).toBe(10);
    expect(xs).toEqual([10, 9, 100]);
  });

  test("an empty list has no median", () => {
    expect(() => median([])).toThrow("no value");
  });

  test("the four ratios are medians over the median of one baseline", () => {
    expect(ratios(idle)).toEqual({ picture: 2, engine: 50, svg: 0.04, load: 8 });
  });
});

describe("the verdict", () => {
  test("a run at the calibrated ratios passes", () => {
    expect(judge(idle, row, budget).problems).toEqual([]);
  });

  test("a host that is 5 times slower for every measure gives the same verdict, because every ratio is the same", () => {
    expect(ratios(scale(idle, 5))).toEqual(ratios(idle));
    expect(judge(scale(idle, 5), row, budget).problems).toEqual([]);
  });

  test("a picture that costs 3 times more relative to the reference fails and names the ratio", () => {
    const slow = { ...idle, circuitTex: idle.circuitTex.map((x) => x * 3) };
    const problems = judge(slow, row, budget).problems;
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("picture");
    expect(problems[0]).toContain("6.00");
  });

  test("an engine that is 3 times slower than the host kernel fails, and only the engine check fails", () => {
    const slow = { ...idle, ref: idle.ref.map((x) => x * 3), circuitTex: idle.circuitTex.map((x) => x * 3), circuitSvg: idle.circuitSvg.map((x) => x * 3) };
    const problems = judge(slow, row, budget).problems;
    expect(problems.map((p: string) => p.split(" ")[0])).toEqual(["engine"]);
  });

  test("an SVG step that costs 3 times more relative to the reference fails, and only the svg check fails", () => {
    const slow = { ...idle, circuitSvg: idle.circuitSvg.map((x) => x * 3) };
    expect(judge(slow, row, budget).problems.map((p: string) => p.split(" ")[0])).toEqual(["svg"]);
  });

  test("a first load that is 3 times slower than the host kernel fails", () => {
    const slow = { ...idle, load: idle.load.map((x) => x * 3) };
    const problems = judge(slow, row, budget).problems;
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("load");
  });

  test("the limit is the calibrated ratio times 1 + marginRatio, and a value equal to the limit passes", () => {
    const limit = row.pictureRatio * (1 + budget.marginRatio);
    const at = { ...idle, circuitTex: idle.ref.map((x) => x * limit) };
    expect(judge(at, row, budget).problems).toEqual([]);
    const over = { ...idle, circuitTex: idle.ref.map((x) => x * limit * 1.001) };
    expect(judge(over, row, budget).problems).toHaveLength(1);
  });

  test("a check with its own margin uses it, and the other checks keep the general margin", () => {
    const own = { marginRatio: 1.5, margins: { load: 3 } };
    const near = { ...idle, load: idle.load.map((x) => x * 3.9) };
    const out = judge(near, row, own);
    expect(out.problems).toEqual([]);
    expect(out.lines[3]).toBe("load ratio 31.20 (limit 32.00 = 8 * 4)");
    expect(judge(near, row, budget).problems).toHaveLength(1);
    const wide = { ...idle, circuitTex: idle.circuitTex.map((x) => x * 3) };
    expect(judge(wide, row, own).problems).toHaveLength(1);
  });

  test("the report lines show every ratio with its limit, and a failed check says how far it is over", () => {
    const slow = { ...idle, circuitTex: idle.circuitTex.map((x) => x * 4) };
    const out = judge(slow, row, budget);
    expect(out.lines).toHaveLength(4);
    expect(out.lines[0]).toBe("picture ratio 8.00 (limit 5.00 = 2 * 2.5)");
    expect(out.problems[0]).toBe("picture ratio 8.00 is over the limit 5.00 (calibrated 2, margin ratio 1.5)");
  });

  test("a row without a ratio is a problem, not a pass", () => {
    const { loadRatio, ...short } = row;
    void loadRatio;
    const out = judge(idle, short, budget);
    expect(out.problems).toEqual(["load: the budget row has no ratio, so the gate cannot judge"]);
    expect(out.lines).toHaveLength(3);
  });

  test("a measure with no value is a problem, not a pass", () => {
    expect(() => judge({ ...idle, kernel: [] }, row, budget)).toThrow("no value");
  });
});

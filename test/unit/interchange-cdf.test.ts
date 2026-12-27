import { expect, test } from "bun:test";
import { cdfPlotInput } from "../../src/cdf/plot-input.ts";
import type { TableFigure } from "../../src/plot/table.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { buildCdf, CDF_CHAR, CDF_EPOCH, CDF_INT2, CDF_REAL8, type VariableSpec } from "../support/cdf-files.ts";
import { testSettings } from "../support/settings.ts";

const x = { name: "sample", type: CDF_INT2, records: [[4], [5], [6]] };
const values = { name: "count", type: CDF_INT2, records: [[7], [8], [9]] };

function plot(variables: VariableSpec[], options: WorkerJob["request"]["options"] = {}, fromModel = true) {
  const source = buildCdf({ variables }).bytes;
  const result = cdfPlotInput({ type: "cdf", format: "svg", options, source, settings: testSettings(), fromModel }, []);
  return { figure: result.source as TableFigure, warnings: result.warnings };
}

test("only a model plot chooses y automatically and names the selected series", () => {
  expect(() => plot([values], {}, false)).toThrow(/option y is necessary/);
  const result = plot([
    { name: "time", type: CDF_EPOCH, records: [[0], [1000]] },
    { name: "text", type: CDF_CHAR, records: ["x", "y"] },
    { name: "empty", type: CDF_INT2, records: [] },
    { ...values, name: "sparse", sparse: 1 },
    { ...values, name: "large", maxRec: 100000 },
    { name: "many", type: CDF_INT2, dims: [17], records: [Array(17).fill(0), Array(17).fill(1)] },
    { name: "missing", type: CDF_REAL8, records: [[NaN], [NaN]] },
    { name: "constant", type: CDF_INT2, records: [[1]] },
    values, x,
  ]);
  expect(result.figure.data).toEqual([{ type: "scatter", mode: "lines", name: "count", x: [0, 1, 2], y: [7, 8, 9] }]);
  expect(result.warnings[0]).toContain("count");
});

test("a caller can set x and title, select y explicitly or get an error for a bad variable", () => {
  const variables = [x, { name: "short", type: CDF_INT2, records: [[1], [2]] }, values];
  const result = plot(variables, { x: "sample", title: "Measurement" });
  expect(result.figure.data[0]).toMatchObject({ name: "count", x: [4, 5, 6] });
  expect(result.figure.layout.title).toEqual({ text: "Measurement" });
  expect(plot(variables, { y: "short" })).toEqual(plot(variables, { y: "short" }, false));
  expect(() => plot(variables, { y: "unknown" })).toThrow(/no variable unknown/);
  expect(() => plot(variables, { x: "unknown" })).toThrow(/no variable unknown/);
});

test("automatic plots accept vectors and a single record, without splitting a variable name at commas", () => {
  const vector = { name: "field, nT", type: CDF_REAL8, dims: [2], records: [[1, 2], [3, 4]] };
  expect(plot([vector]).figure.data.map(t => t.y)).toEqual([[1, 3], [2, 4]]);
  expect(plot([{ ...values, records: [[42]] }]).figure.data[0]).toMatchObject({ y: [42], mode: "markers" });
  expect(() => plot([{ name: "text", type: CDF_CHAR, records: ["x"] }])).toThrow(/numeric/);
});

test("every component needs a value at a valid x coordinate", () => {
  const axis = { name: "axis", type: CDF_REAL8, records: [[1], [NaN], [3]] };
  const partial = { name: "partial", type: CDF_REAL8, dims: [2], records: [[1, NaN], [2, 4], [3, NaN]] };
  const result = plot([axis, partial, values], { x: "axis" });
  expect(result.figure.data[0]).toMatchObject({ name: "count", x: [1, 3], y: [7, 9] });
  expect(result.warnings[1]).toContain("no value");
  const vector = { ...partial, records: [[1, 2], [2, 4], [3, 5]] };
  expect(plot([axis, vector], { x: "axis" }).figure.data.map(t => t.y)).toEqual([[1, 3], [2, 5]]);
});

test("a series at both plot limits fits the search budget", () => {
  const wide = { name: "wide", type: CDF_INT2, dims: [16], records: [Array(16).fill(1)], maxRec: 99999 };
  expect(plot([wide]).figure.data).toHaveLength(16);
});

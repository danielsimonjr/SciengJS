/** The figure of a FITS table: the options, the choice of the columns, the missing values, the axis titles and the limits. */
import { describe, expect, test } from "bun:test";
import { readFits } from "../../src/fits/reader.ts";
import { fitsTableToFigure, MAX_FITS_POINTS, readTableOptions } from "../../src/fits/table-figure.ts";
import { MAX_BARS, MAX_TABLE_ROWS } from "../../src/plot/table.ts";
import { card, extensionCards, join, primaryCards, unit } from "../support/fits-files.ts";
import { asciiTable, binaryTable } from "../support/fits-table-files.ts";
import { rejection } from "../support/rejections.ts";

const empty = unit(primaryCards(8, []));
const NAN = Number.NaN;
const fault = (fn: () => unknown) => {
  const err = rejection(fn);
  return `${err.code}: ${err.message}`;
};
const figure = (extension: Uint8Array, options: Record<string, unknown> = {}) => {
  const bytes = join(empty, extension);
  return fitsTableToFigure(bytes, readFits(bytes).units[1]!, readTableOptions(options));
};
const CURVE = binaryTable([
  { form: "E", name: "TIME", unit: "s", values: [1, 2, 3] },
  { form: "D", name: "FLUX", unit: "Jy", values: [10, 20, 30] },
  { form: "I", name: "COUNT", values: [7, 8, 9] },
  { form: "4A", name: "FLAG", values: ["good", "good", "bad "] },
]);

describe("readTableOptions", () => {
  test("the options are x, y, type and title", () => {
    expect(readTableOptions({})).toEqual({});
    expect(readTableOptions({ x: "TIME", y: "FLUX,COUNT", type: "scatter", title: "A curve" })).toEqual({ x: "TIME", y: "FLUX,COUNT", type: "scatter", title: "A curve" });
    expect(readTableOptions({ type: "bar" })).toEqual({ type: "bar" });
    expect(readTableOptions({ type: "line" })).toEqual({ type: "line" });
  });
  test("a value of the wrong kind rejects", () => {
    expect(fault(() => readTableOptions({ x: 1 }))).toBe("E_INPUT: option x must be a string");
    expect(fault(() => readTableOptions({ y: ["FLUX"] }))).toBe("E_INPUT: option y must be a string");
    expect(fault(() => readTableOptions({ title: 5 }))).toBe("E_INPUT: option title must be a string");
    expect(fault(() => readTableOptions({ type: "area" }))).toBe("E_INPUT: option type must be one of line, scatter, bar");
  });
});

describe("fitsTableToFigure", () => {
  test("each number column that is not the x column gives a trace of lines", () => {
    expect(figure(CURVE, { x: "TIME" })).toEqual({
      figure: {
        data: [
          { type: "scatter", mode: "lines", name: "FLUX", x: [1, 2, 3], y: [10, 20, 30] },
          { type: "scatter", mode: "lines", name: "COUNT", x: [1, 2, 3], y: [7, 8, 9] },
        ],
        layout: { xaxis: { title: { text: "TIME (s)" } } },
      },
      warnings: [],
    });
  });
  test("without x, the horizontal value is the row number from 1", () => {
    expect(figure(CURVE, { y: "FLUX", type: "scatter", title: "Light" }).figure).toEqual({
      data: [{ type: "scatter", mode: "markers", name: "FLUX", x: [1, 2, 3], y: [10, 20, 30] }],
      layout: { title: { text: "Light" }, yaxis: { title: { text: "FLUX (Jy)" } } },
    });
    expect(figure(CURVE).figure.data.map((trace) => trace.name)).toEqual(["TIME", "FLUX", "COUNT"]);
  });
  test("a column is selected by its name or by its number from 1", () => {
    const out = figure(CURVE, { x: "1", y: "3,FLUX" }).figure;
    expect(out.data.map((trace) => [trace.name, trace.y])).toEqual([["COUNT", [7, 8, 9]], ["FLUX", [10, 20, 30]]]);
    expect(out.layout).toEqual({ xaxis: { title: { text: "TIME (s)" } } });
    expect(figure(CURVE, { x: "TIME", y: "COUNT" }).figure.layout).toEqual({ xaxis: { title: { text: "TIME (s)" } }, yaxis: { title: { text: "COUNT" } } });
  });
  test("a column with no TTYPE has the name column N, and an empty unit gives no parentheses", () => {
    const out = figure(binaryTable([{ form: "B", values: [1, 2] }, { form: "B", name: "B", unit: "", values: [3, 4] }]), { x: "column 1" }).figure;
    expect(out).toEqual({ data: [{ type: "scatter", mode: "lines", name: "B", x: [1, 2], y: [3, 4] }], layout: { xaxis: { title: { text: "column 1" } }, yaxis: { title: { text: "B" } } } });
  });
  test("the selection faults", () => {
    expect(fault(() => figure(CURVE, { x: "NONE" }))).toBe('E_INPUT: option x: "NONE" names no column of the table');
    expect(fault(() => figure(CURVE, { y: "FLUX,9" }))).toBe('E_INPUT: option y: "9" names no column of the table');
    expect(fault(() => figure(CURVE, { x: "TIME", y: "TIME" }))).toBe('E_INPUT: column "TIME" is in the selection two times');
    expect(fault(() => figure(CURVE, { y: "FLUX,2" }))).toBe('E_INPUT: column "FLUX" is in the selection two times');
    expect(fault(() => figure(CURVE, { y: "FLAG" }))).toContain('E_INPUT: unit 1: the column "FLAG" has the format "4A"');
    expect(fault(() => figure(CURVE, { x: "FLAG" }))).toContain('E_INPUT: unit 1: the column "FLAG" has the format "4A"');
    expect(fault(() => figure(binaryTable([{ form: "E", name: "T", values: [1] }, { form: "2A", name: "S", values: ["ab"] }]), { x: "T" }))).toBe("E_INPUT: unit 1 has no number column for the vertical axis");
    expect(fault(() => figure(binaryTable([{ form: "2A", name: "S", values: ["ab"] }])))).toBe("E_INPUT: unit 1 has no number column for the vertical axis");
    expect(fault(() => figure(binaryTable([{ form: "E", name: "T", values: [] }])))).toBe("E_INPUT: unit 1: the table has no row");
    const twice = binaryTable([{ form: "B", name: "A", values: [1] }, { form: "B", name: "A", values: [2] }]);
    expect(fault(() => figure(twice, { x: "A" }))).toBe('E_INPUT: option x: "A" names 2 columns; select the column by its number');
  });
  test("a point with a missing value is dropped from its trace, with one warning", () => {
    const holes = binaryTable([
      { form: "E", name: "T", values: [1, 2, NAN, 4] },
      { form: "I", name: "A", values: [10, -1, 30, 40], more: [["TNULL#", -1]] },
      { form: "D", name: "B", values: [5, 6, 7, NAN] },
    ]);
    const out = figure(holes, { x: "T" });
    expect(out.figure.data).toEqual([
      { type: "scatter", mode: "lines", name: "A", x: [1, 4], y: [10, 40] },
      { type: "scatter", mode: "lines", name: "B", x: [1, 2], y: [5, 6] },
    ]);
    expect(out.warnings).toEqual(["4 points have no value and are not in the figure"]);
    const one = figure(holes, { y: "A" });
    expect(one.figure.data).toEqual([{ type: "scatter", mode: "lines", name: "A", x: [1, 3, 4], y: [10, 30, 40] }]);
    expect(one.warnings).toEqual(["1 point has no value and is not in the figure"]);
    expect(fault(() => figure(binaryTable([{ form: "E", name: "T", values: [NAN, NAN] }])))).toBe('E_INPUT: unit 1: the column "T" has no value for the figure');
    expect(fault(() => figure(binaryTable([{ form: "E", values: [NAN] }, { form: "E", name: "Y", values: [1] }]), { x: "1" }))).toBe('E_INPUT: unit 1: the column "Y" has no value for the figure');
  });
  test("a bar figure drops the row from each trace", () => {
    const bars = binaryTable([
      { form: "B", name: "X", values: [1, 2, 3] },
      { form: "E", name: "A", values: [4, NAN, 6] },
      { form: "E", name: "B", values: [7, 8, 9] },
    ]);
    const out = figure(bars, { x: "X", type: "bar" });
    expect(out.figure.data.map((trace) => [trace.name, trace.y])).toEqual([["A", [4, 6]], ["B", [7, 9]]]);
    expect((out.figure.layout.shapes as unknown[]).length).toBe(4);
    expect(out.figure.layout.xaxis).toEqual({ range: [0, 4], title: { text: "X" } });
    expect(out.warnings).toEqual(["2 points have no value and are not in the figure"]);
    const plain = figure(bars, { y: "B", type: "bar" });
    expect(plain.figure.data.map((trace) => trace.y)).toEqual([[7, 8, 9]]);
    expect(plain.figure.layout.xaxis).toEqual({ range: [0.5, 3.5] });
    expect(plain.warnings).toEqual([]);
    const noX = figure(binaryTable([{ form: "E", name: "X", values: [1, NAN, 3] }, { form: "E", name: "A", values: [4, 5, 6] }]), { x: "X", type: "bar" });
    expect([noX.figure.data.map((trace) => trace.y), noX.warnings]).toEqual([[[4, 6]], ["1 point has no value and is not in the figure"]]);
    expect(fault(() => figure(binaryTable([{ form: "E", name: "A", values: [NAN] }]), { type: "bar" }))).toBe("E_INPUT: unit 1: the table has no row with a value in each selected column");
  });
  test("an ASCII table gives a figure", () => {
    const out = figure(asciiTable([{ form: "F6.1", name: "PHASE", fields: ["0.0", "0.5", "1.0"] }, { form: "E10.3", name: "MAG", unit: "mag", fields: ["1.25E1", "", "1.35E1"] }]), { x: "PHASE" });
    expect(out).toEqual({
      figure: { data: [{ type: "scatter", mode: "lines", name: "MAG", x: [0, 1], y: [12.5, 13.5] }], layout: { xaxis: { title: { text: "PHASE" } }, yaxis: { title: { text: "MAG (mag)" } } } },
      warnings: ["1 point has no value and is not in the figure"],
    });
  });
  test("the limits reject before a value is read", () => {
    // The data of each table is one block of zero bytes at most, or is cut: the limit check must come before the read.
    const tall = (rows: number, fields: number) => {
      const cards = [...extensionCards("BINTABLE", 8, [fields, rows]), card("TFIELDS", fields), ...Array.from({ length: fields }, (_unused, i) => card(`TFORM${i + 1}`, "B"))];
      const bytes = join(empty, unit(cards, new Uint8Array(fields * rows)));
      return () => fitsTableToFigure(bytes, readFits(bytes).units[1]!, {});
    };
    expect(MAX_FITS_POINTS).toBe(1000000);
    expect(fault(tall(MAX_TABLE_ROWS + 1, 1))).toBe("E_LIMIT: unit 1: the table has 100001 rows; a figure shows 100000 rows at most");
    expect(tall(MAX_TABLE_ROWS, 1)().figure.data.length).toBe(1);
    expect(fault(tall(50001, 20))).toBe("E_LIMIT: unit 1: the selected columns hold 1000020 points; a figure shows 1000000 points at most");
    expect(tall(50000, 20)().figure.data.length).toBe(20);
    const bars = (rows: number) => {
      const bytes = join(empty, binaryTable([{ form: "B", values: new Array(rows).fill(1) }, { form: "B", values: new Array(rows).fill(2) }]));
      return () => fitsTableToFigure(bytes, readFits(bytes).units[1]!, { type: "bar" });
    };
    expect(fault(bars(MAX_BARS / 2 + 1))).toBe("E_LIMIT: a bar figure of 5002 bars is over the limit of 5000 bars");
    expect(bars(MAX_BARS / 2)().figure.data.length).toBe(2);
  });
});

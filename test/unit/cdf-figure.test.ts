/** The mapper of the CDF stage: the variables of a file to a figure of the plot stage. */
import { describe, expect, test } from "bun:test";
import { CDF_TIMES, CDF_Y_MAX, MAX_CDF_PLOT_RECORDS, MAX_CDF_TRACES, cdfToFigure, type CdfPlotOptions } from "../../src/cdf/figure.ts";
import { readPlotFigure } from "../../src/plot/reader.ts";
import { buildCdf, CDF_CHAR, CDF_DOUBLE, CDF_EPOCH, CDF_EPOCH16, CDF_INT2, CDF_INT4, CDF_INT8, CDF_REAL4, CDF_REAL8, CDF_TIME_TT2000, type CdfSpec, type VariableSpec } from "../support/cdf-files.ts";
import { rejection } from "../support/rejections.ts";

/** The CDF_EPOCH value of 2020-03-01T10:00:00 UTC. */
const E0 = Date.parse("2020-03-01T10:00:00Z") + 62167219200000;
/** The TT2000 count of a UTC time after 2017: plus 32.184 s and 37 s, from 2000-01-01T12:00. */
const tt = (utc: string) => BigInt(Date.parse(utc) - Date.UTC(2000, 0, 1, 12) + 32184 + 37000) * 1000000n;
const VARIABLES: VariableSpec[] = [
  { name: "Epoch", type: CDF_EPOCH, records: [[E0], [E0 + 1500], [E0 + 4000], [E0 + 60000]] },
  { name: "Epoch16", type: CDF_EPOCH16, records: [[E0 / 1000, 25e10], [E0 / 1000 + 1, 75e10], [E0 / 1000 + 4, 25e10], [E0 / 1000 + 60, 5e11]] },
  { name: "tt", type: CDF_TIME_TT2000, records: [[tt("2020-03-01T10:00:00Z")], [tt("2020-03-01T10:00:01.500Z")], [tt("2020-03-01T10:00:04Z")], [tt("2020-03-01T10:01:00Z")]] },
  { name: "n", type: CDF_INT4, records: [[5], [6], [-7], [8]], attributes: { UNITS: { type: CDF_CHAR, value: "counts" } } },
  { name: "B", type: CDF_REAL4, dims: [3], records: [[1, 2, 3], [4, -1e31, 6], [7, 8, 9], [10, 11, 12]], attributes: { FILLVAL: { type: CDF_REAL4, value: [-1e31] } } },
  { name: "s", type: CDF_REAL8, records: [[0.5], [1.5], [2.5], [3.5]] },
  { name: "label", type: CDF_CHAR, elements: 2, records: ["ab", "cd", "ef", "gh"] },
  { name: "short", type: CDF_INT2, records: [[1], [2]] },
];
const FILE = buildCdf({ variables: VARIABLES }).bytes;
const figure = (options: CdfPlotOptions, bytes = FILE) => cdfToFigure(bytes, options);
const reject = (options: CdfPlotOptions, bytes = FILE) => {
  const err = rejection(() => cdfToFigure(bytes, options));
  return `${err.code}: ${err.message}`;
};
const file = (variables: VariableSpec[], more: Partial<CdfSpec> = {}) => buildCdf({ ...more, variables }).bytes;

describe("cdfToFigure: the traces", () => {
  test("a variable with one value in a record gives one trace against the record number", () => {
    const out = figure({ y: "n" });
    expect(out.warnings).toEqual([]);
    expect(out.figure).toEqual({ data: [{ type: "scatter", mode: "lines", name: "n", x: [0, 1, 2, 3], y: [5, 6, -7, 8] }], layout: { yaxis: { title: { text: "n" } } } });
    // The plot reader accepts the figure.
    expect(readPlotFigure(JSON.stringify(out.figure)).warnings).toEqual([]);
  });
  test("two or more variables give one trace each, in the order of the option", () => {
    const out = figure({ y: " s , n ", x: "s", title: "two" });
    expect(out.figure.data.map((trace) => [trace.name, trace.x, trace.y])).toEqual([
      ["s", [0.5, 1.5, 2.5, 3.5], [0.5, 1.5, 2.5, 3.5]],
      ["n", [0.5, 1.5, 2.5, 3.5], [5, 6, -7, 8]],
    ]);
    expect(out.figure.layout).toEqual({ title: { text: "two" }, xaxis: { title: { text: "s" } } });
  });
  test("a variable with N values in a record gives N traces, and a fill value gives no point", () => {
    const out = figure({ y: "B", x: "n" });
    expect(out.figure.data.map((trace) => [trace.name, trace.x, trace.y])).toEqual([
      ["B[0]", [5, 6, -7, 8], [1, 4, 7, 10]],
      ["B[1]", [5, -7, 8], [2, 8, 11]],
      ["B[2]", [5, 6, -7, 8], [3, 6, 9, 12]],
    ]);
    expect(out.warnings).toEqual(["the variable B: 1 value(s) give no point, because they are not finite or are the fill value"]);
    expect(out.figure.layout).toEqual({ xaxis: { title: { text: "n" } }, yaxis: { title: { text: "B" } } });
  });
  test("the name of a trace has the index of each dimension, in each majority", () => {
    for (const majority of ["row", "column"] as const) {
      // The value at the indexes i and j is 10 i + j.
      const record = majority === "row" ? [0, 1, 2, 10, 11, 12] : [0, 10, 1, 11, 2, 12];
      const out = figure({ y: "m" }, file([{ name: "m", type: CDF_INT2, dims: [2, 3], records: [record, record.map((value) => value + 100)] }], { majority }));
      expect(out.figure.data.map((trace) => [trace.name, trace.y])).toEqual([
        ["m[0,0]", [0, 100]],
        ["m[0,1]", [1, 101]],
        ["m[0,2]", [2, 102]],
        ["m[1,0]", [10, 110]],
        ["m[1,1]", [11, 111]],
        ["m[1,2]", [12, 112]],
      ]);
    }
    const partial = figure({ y: "m" }, file([{ name: "m", type: CDF_INT2, dims: [2, 3], dimVarys: [false, true], records: [[7, 8, 9]] }]));
    expect(partial.figure.data.map((trace) => trace.name)).toEqual(["m[0]", "m[1]", "m[2]"]);
  });
  test("a value that is not finite gives no point, and a fill value of another type applies", () => {
    const bytes = file([
      { name: "a", type: CDF_REAL8, records: [[1], [Number.NaN], [Number.POSITIVE_INFINITY], [4]] },
      { name: "b", type: CDF_REAL4, records: [[1], [-1e31], [3], [4]], attributes: { FILLVAL: { type: CDF_DOUBLE, value: [-1e31] } } },
      { name: "c", type: CDF_INT8, records: [[1n], [-9223372036854775808n], [3n], [9007199254740993n]], attributes: { FILLVAL: { type: CDF_INT8, value: [-9223372036854775808n] } } },
      { name: "d", type: CDF_INT2, records: [[1], [-32768], [3], [4]], attributes: { FILLVAL: { type: CDF_CHAR, value: "-32768" } } },
      // A fill value of 4 bytes that a number of 4 bytes cannot hold: the whole number is compared as it is.
      { name: "e", type: CDF_INT4, records: [[1], [2147483647], [3], [4]], attributes: { FILLVAL: { type: CDF_INT4, value: [2147483647] } } },
      // A fill value of 8 bytes for a variable of 8 bytes is compared with each digit.
      { name: "f", type: CDF_REAL8, records: [[1], [0.1], [Math.fround(0.1)], [4]], attributes: { FILLVAL: { type: CDF_REAL8, value: [0.1] } } },
      // A fill value of 64 bits for a variable of 16 bits, and a fill value of 32 bits for a variable of 64 bits.
      { name: "g", type: CDF_INT2, records: [[1], [-1], [3], [4]], attributes: { FILLVAL: { type: CDF_INT8, value: [-1n] } } },
      { name: "h", type: CDF_INT8, records: [[1n], [-1n], [3n], [4n]], attributes: { FILLVAL: { type: CDF_INT4, value: [-1] } } },
    ]);
    const others = figure({ y: "e,f,g,h" }, bytes);
    expect(others.figure.data.map((trace) => [trace.name, trace.x, trace.y])).toEqual([
      ["e", [0, 2, 3], [1, 3, 4]],
      ["f", [0, 2, 3], [1, Math.fround(0.1), 4]],
      ["g", [0, 1, 2, 3], [1, -1, 3, 4]],
      ["h", [0, 2, 3], [1, 3, 4]],
    ]);
    const out = figure({ y: "a,b,c,d" }, bytes);
    expect(out.figure.data.map((trace) => [trace.name, trace.x, trace.y])).toEqual([
      ["a", [0, 3], [1, 4]],
      ["b", [0, 2, 3], [1, 3, 4]],
      ["c", [0, 2, 3], [1, 3, 9007199254740992]],
      ["d", [0, 1, 2, 3], [1, -32768, 3, 4]],
    ]);
    expect(out.warnings).toEqual([
      "the variable a: 2 value(s) give no point, because they are not finite or are the fill value",
      "the variable b: 1 value(s) give no point, because they are not finite or are the fill value",
      "the variable c: 1 value(s) give no point, because they are not finite or are the fill value",
    ]);
  });
  test("a record of x with no value gives no point in each trace", () => {
    const bytes = file([
      { name: "x", type: CDF_REAL8, records: [[1], [-1], [3]], attributes: { FILLVAL: { type: CDF_REAL8, value: [-1] } } },
      { name: "y", type: CDF_INT2, records: [[10], [20], [30]] },
      { name: "z", type: CDF_INT2, records: [[11], [21], [31]], ranges: [[0, 1]] },
    ]);
    const out = figure({ y: "y,z", x: "x" }, bytes);
    expect(out.figure.data.map((trace) => [trace.x, trace.y])).toEqual([[[1, 3], [10, 30]], [[1], [11]]]);
    expect(out.warnings).toEqual([
      "the variable z has no stored value for 1 of its 3 records",
      "the x variable x: 1 record(s) have no value and give no point",
      "the variable z: 1 value(s) give no point, because they are not finite or are the fill value",
    ]);
  });
  test("the warnings of the record reader come first", () => {
    const out = figure({ y: "v" }, buildCdf({ extraFlags: 4, variables: [{ name: "v", type: CDF_INT2, records: [[1]] }] }).bytes);
    expect(out.warnings).toEqual(["the file has a checksum; the reader does not check it"]);
  });
});

describe("cdfToFigure: the time of the horizontal axis", () => {
  test("each time type gives seconds from its first value by default", () => {
    for (const x of ["Epoch", "Epoch16", "tt"]) {
      const out = figure({ y: "n", x });
      expect(out.warnings).toEqual([]);
      expect(out.figure.data[0]!.x).toEqual(x === "Epoch16" ? [0, 1.5, 4, 60.25] : [0, 1.5, 4, 60]);
      expect(out.figure.layout.xaxis).toEqual({ title: { text: `${x}, seconds from the first value` } });
      expect(figure({ y: "n", x, time: "seconds" }).figure).toEqual(out.figure);
    }
  });
  test("each time type gives dates in UTC with the option time", () => {
    const start = Date.parse("2020-03-01T10:00:00Z");
    for (const x of ["Epoch", "Epoch16", "tt"]) {
      const out = figure({ y: "n", x, time: "date" });
      expect(out.warnings).toEqual([]);
      expect(out.figure.data[0]!.x).toEqual(x === "Epoch16" ? [start + 250, start + 1750, start + 4250, start + 60500] : [start, start + 1500, start + 4000, start + 60000]);
      expect(out.figure.layout.xaxis).toEqual({ type: "date", title: { text: `${x} (UTC)` } });
      expect(readPlotFigure(JSON.stringify(out.figure)).warnings).toEqual([]);
    }
  });
  test("the seconds of TT2000 count a leap second, and the seconds of a UTC date do not", () => {
    // From 2016-12-31T23:59:50 to 2017-01-01T00:00:10 UTC: 21 seconds, with the leap second.
    const before = BigInt(Date.parse("2016-12-31T23:59:50Z") - Date.UTC(2000, 0, 1, 12) + 32184 + 36000) * 1000000n;
    const bytes = file([{ name: "t", type: CDF_TIME_TT2000, records: [[before], [tt("2017-01-01T00:00:10Z")]] }, { name: "v", type: CDF_INT2, records: [[1], [2]] }]);
    expect(figure({ y: "v", x: "t" }, bytes).figure.data[0]!.x).toEqual([0, 21]);
    const dates = figure({ y: "v", x: "t", time: "date" }, bytes).figure.data[0]!.x as number[];
    expect((dates[1]! - dates[0]!) / 1000).toBe(20);
  });
  test("a difference of TT2000 counts keeps its nanoseconds far from the year 2000", () => {
    const base = tt("2024-01-01T00:00:00Z");
    const bytes = file([{ name: "t", type: CDF_TIME_TT2000, records: [[base], [base + 1n], [base + 1000000001n]] }, { name: "v", type: CDF_INT2, records: [[1], [2], [3]] }]);
    expect(figure({ y: "v", x: "t" }, bytes).figure.data[0]!.x).toEqual([0, 1e-9, 1.000000001]);
  });
  test("a time with no value gives no point, and the seconds start at the first time with a value", () => {
    const bytes = file([
      { name: "e", type: CDF_EPOCH, records: [[-1e31], [E0], [0], [E0 + 2000]] },
      { name: "e16", type: CDF_EPOCH16, records: [[-1e31, -1e31], [E0 / 1000, 0], [E0 / 1000, 1e12], [E0 / 1000 + 2, 0]] },
      { name: "t", type: CDF_TIME_TT2000, records: [[-9223372036854775808n], [tt("2020-03-01T10:00:00Z")], [-9223372036854775807n], [tt("2020-03-01T10:00:02Z")]] },
      { name: "hole", type: CDF_TIME_TT2000, records: [[0n], [tt("2020-03-01T10:00:00Z")], [0n], [tt("2020-03-01T10:00:02Z")]], ranges: [[1, 1], [3, 3]] },
      { name: "v", type: CDF_INT2, records: [[1], [2], [3], [4]] },
    ]);
    for (const x of ["e", "e16", "t", "hole"]) {
      for (const time of ["seconds", "date"] as const) {
        const out = figure({ y: "v", x, time }, bytes);
        const start = Date.parse("2020-03-01T10:00:00Z");
        expect([x, time, out.figure.data[0]!.x, out.figure.data[0]!.y]).toEqual([x, time, time === "date" ? [start, start + 2000] : [0, 2], [2, 4]]);
        expect(out.warnings).toEqual([...(x === "hole" ? ["the variable hole has no stored value for 2 of its 4 records"] : []), `the x variable ${x}: 2 record(s) have no value and give no point`]);
      }
    }
    const none = file([{ name: "e", type: CDF_EPOCH, records: [[0], [-1e31]] }, { name: "v", type: CDF_INT2, records: [[1], [2]] }]);
    expect(reject({ y: "v", x: "e" }, none)).toBe("E_INPUT: the x variable e has no time with a value");
    expect(reject({ y: "v", x: "e", time: "date" }, none)).toBe("E_INPUT: the x variable e has no time with a value");
  });
  test("a TT2000 date before 1972 or after the end of the table gives one warning each", () => {
    const old = BigInt(Date.parse("1965-01-01T00:00:00Z") - Date.UTC(2000, 0, 1, 12) + 32184 + 10000) * 1000000n;
    const bytes = file([{ name: "t", type: CDF_TIME_TT2000, records: [[old], [old + 1000000000n], [tt("2020-01-01T00:00:00Z")], [tt("2026-07-01T00:00:00Z")]] }, { name: "v", type: CDF_INT2, records: [[1], [2], [3], [4]] }]);
    const out = figure({ y: "v", x: "t", time: "date" }, bytes);
    expect((out.figure.data[0]!.x as number[]).map((ms) => new Date(ms).toISOString())).toEqual(["1965-01-01T00:00:00.000Z", "1965-01-01T00:00:01.000Z", "2020-01-01T00:00:00.000Z", "2026-07-01T00:00:00.000Z"]);
    expect(out.warnings).toEqual([
      "the x variable t: 2 value(s) are before 1972; the engine uses a difference of 10 seconds between TAI and UTC for them",
      "the x variable t: 1 value(s) are after 30 June 2026; the table of leap seconds of the engine can be old, and the engine uses 37 seconds for them",
    ]);
    const one = file([{ name: "t", type: CDF_TIME_TT2000, records: [[old], [tt("2020-01-01T00:00:00Z")]] }, { name: "v", type: CDF_INT2, records: [[1], [2]] }]);
    expect(figure({ y: "v", x: "t", time: "date" }, one).warnings).toEqual(["the x variable t: 1 value(s) are before 1972; the engine uses a difference of 10 seconds between TAI and UTC for them"]);
    // The seconds need no table, so they give no such warning.
    expect(figure({ y: "v", x: "t" }, bytes).warnings).toEqual([]);
  });
  test("the option time with the value date needs a time variable as x", () => {
    expect(reject({ y: "n", time: "date" })).toBe("E_INPUT: option time: the value date needs the option x with a time variable");
    expect(reject({ y: "n", x: "s", time: "date" })).toBe("E_INPUT: option time: the value date needs a time variable as x; the variable s has the type CDF_REAL8");
  });
});

describe("cdfToFigure: the options and the rejections", () => {
  test("the limits and the values of the options", () => {
    expect([MAX_CDF_PLOT_RECORDS, MAX_CDF_TRACES, CDF_Y_MAX, [...CDF_TIMES]]).toEqual([100000, 16, 1000, ["seconds", "date"]]);
  });
  test("a render with no y names the variables of the file", () => {
    expect(reject({})).toBe("E_INPUT: the option y is necessary: it names the variables to draw. The file has the variables Epoch, Epoch16, tt, n, B, s, label, short");
    const many = file(Array.from({ length: 12 }, (_v, k) => ({ name: `v${k}`, type: CDF_INT2, records: [] })));
    expect(reject({}, many)).toBe("E_INPUT: the option y is necessary: it names the variables to draw. The file has the variables v0, v1, v2, v3, v4, v5, v6, v7, v8, v9 and 2 more");
    const ten = file(Array.from({ length: 10 }, (_v, k) => ({ name: `v${k}`, type: CDF_INT2, records: [] })));
    expect(reject({}, ten)).toBe("E_INPUT: the option y is necessary: it names the variables to draw. The file has the variables v0, v1, v2, v3, v4, v5, v6, v7, v8, v9");
    expect(reject({}, file([]))).toBe("E_INPUT: the file has no variable");
    expect(reject({ y: "n" }, file([]))).toBe("E_INPUT: the file has no variable");
  });
  test("a bad option rejects", () => {
    const bad = (options: Record<string, unknown>) => reject(options as CdfPlotOptions);
    expect(bad({ y: 5 })).toBe("E_INPUT: option y must be a string of 1 to 1000 characters");
    expect(bad({ y: "" })).toBe("E_INPUT: option y must be a string of 1 to 1000 characters");
    expect(bad({ y: "n".repeat(1001) })).toBe("E_INPUT: option y must be a string of 1 to 1000 characters");
    expect(bad({ y: "n", x: "" })).toBe("E_INPUT: option x must be a string of 1 to 256 characters");
    expect(bad({ y: "n", x: "n".repeat(257) })).toBe("E_INPUT: option x must be a string of 1 to 256 characters");
    expect(bad({ y: "n", x: 1 })).toBe("E_INPUT: option x must be a string of 1 to 256 characters");
    expect(bad({ y: "n", time: "utc" })).toBe("E_INPUT: option time must be seconds or date");
    expect(bad({ y: "n", title: "" })).toBe("E_INPUT: option title must be a string of 1 to 200 characters");
    expect(bad({ y: "n", title: "t".repeat(201) })).toBe("E_INPUT: option title must be a string of 1 to 200 characters");
    expect(bad({ y: "n", title: 3 })).toBe("E_INPUT: option title must be a string of 1 to 200 characters");
    expect(figure({ y: "n", title: "t".repeat(200), x: "s" }).figure.data).toHaveLength(1);
    expect(reject({ y: "n".repeat(1000) })).toBe(`E_INPUT: option y: the file has no variable ${"n".repeat(1000)}`);
  });
  test("a name of no variable, an empty name and a name two times reject", () => {
    expect(reject({ y: "n,nope" })).toBe("E_INPUT: option y: the file has no variable nope");
    expect(reject({ y: "n,,s" })).toBe("E_INPUT: option y: a name between two commas is empty");
    expect(reject({ y: " " })).toBe("E_INPUT: option y: a name between two commas is empty");
    expect(reject({ y: "n, n" })).toBe("E_INPUT: option y: the variable n is in the list two times");
    expect(reject({ y: "n", x: "nope" })).toBe("E_INPUT: option x: the file has no variable nope");
    expect(reject({ y: "N" })).toBe("E_INPUT: option y: the file has no variable N");
  });
  test("a y variable needs a number type and one element", () => {
    expect(reject({ y: "label" })).toBe("E_INPUT: option y: the variable label has the string type CDF_CHAR");
    expect(reject({ y: "Epoch" })).toBe("E_INPUT: option y: the variable Epoch has the time type CDF_EPOCH; a time variable can be the x variable only");
    expect(reject({ y: "Epoch16" })).toBe("E_INPUT: option y: the variable Epoch16 has the time type CDF_EPOCH16; a time variable can be the x variable only");
    expect(reject({ y: "tt" })).toBe("E_INPUT: option y: the variable tt has the time type CDF_TIME_TT2000; a time variable can be the x variable only");
    const two = file([{ name: "p", type: CDF_INT2, elements: 2, records: [[1, 2]] }]);
    expect(reject({ y: "p" }, two)).toBe("E_INPUT: option y: the variable p has 2 elements in a value; the figure needs 1");
    expect(reject({ y: "p" }, file([{ name: "p", type: CDF_INT2, records: [] }]))).toBe("E_INPUT: option y: the variable p has no record");
  });
  test("the x variable needs one value in a record and no string type", () => {
    expect(reject({ y: "n", x: "label" })).toBe("E_INPUT: option x: the variable label has the string type CDF_CHAR");
    expect(reject({ y: "n", x: "B" })).toBe("E_INPUT: option x: the variable B has 3 values in a record; the horizontal axis needs 1");
    const two = file([{ name: "p", type: CDF_INT2, elements: 2, records: [[1, 2]] }, { name: "q", type: CDF_INT2, records: [[1]] }]);
    expect(reject({ y: "q", x: "p" }, two)).toBe("E_INPUT: option x: the variable p has 2 elements in a value; the figure needs 1");
  });
  test("each y variable needs the record count of the x variable", () => {
    expect(reject({ y: "n,short", x: "Epoch" })).toBe("E_INPUT: the variable short has 2 record(s), and the x variable Epoch has 4");
    expect(figure({ y: "n,short" }).figure.data.map((trace) => trace.x)).toEqual([[0, 1, 2, 3], [0, 1]]);
    const fixed = file([{ name: "c", type: CDF_INT2, recordVariance: false, records: [[9]] }, { name: "t", type: CDF_INT2, records: [[1], [2]] }]);
    expect(figure({ y: "c" }, fixed).figure.data[0]!.y).toEqual([9]);
    expect(reject({ y: "c", x: "t" }, fixed)).toBe("E_INPUT: the variable c has 1 record(s), and the x variable t has 2");
  });
  test("a trace with no point rejects", () => {
    const bytes = file([{ name: "a", type: CDF_REAL8, dims: [2], records: [[1, Number.NaN], [2, Number.NaN]] }, { name: "b", type: CDF_INT2, records: [[1], [2]], ranges: [] }]);
    expect(reject({ y: "a" }, bytes)).toBe("E_INPUT: the trace a[1] has no point");
    expect(reject({ y: "b" }, bytes)).toBe("E_INPUT: the trace b has no point");
  });
  test("the count of the traces and the count of the records have limits", () => {
    const wide = (count: number) => file([{ name: "w", type: CDF_INT2, dims: [count], records: [Array.from({ length: count }, (_v, k) => k)] }, { name: "one", type: CDF_INT2, records: [[1]] }]);
    expect(figure({ y: "w" }, wide(16)).figure.data).toHaveLength(16);
    expect(reject({ y: "w" }, wide(17))).toBe("E_LIMIT: the figure has 17 traces; the limit is 16");
    expect(reject({ y: "w,one" }, wide(16))).toBe("E_LIMIT: the figure has 17 traces; the limit is 16");
    const long = (count: number) => file([{ name: "l", type: CDF_INT2, records: Array.from({ length: count }, (_v, k) => [k % 100]) }]);
    expect(figure({ y: "l" }, long(100000)).figure.data[0]!.y).toHaveLength(100000);
    expect(reject({ y: "l" }, long(100001))).toBe("E_LIMIT: the variable l has 100001 records; the limit of a figure is 100000");
    expect(reject({ y: "one", x: "l" }, file([{ name: "l", type: CDF_INT2, records: [], maxRec: 100000 }, { name: "one", type: CDF_INT2, records: [[1]] }]))).toBe("E_LIMIT: the variable l has 100001 records; the limit of a figure is 100000");
  });
  test("a fault of the value reader and of the record reader rejects", () => {
    expect(reject({ y: "v" }, file([{ name: "v", type: CDF_INT4, records: [[1]], sparse: 1 }]))).toBe("E_UNSUPPORTED: the variable v has sparse records; the reader does not read them");
    expect(reject({ y: "v" }, file([{ name: "v", type: CDF_INT4, records: [[1]], compression: 16 }]))).toBe("E_UNSUPPORTED: the variable v has the compression zstd; the reader reads RLE, Huffman, adaptive Huffman and gzip");
    expect(reject({ y: "v" }, new Uint8Array(4))).toBe("E_INPUT: a CDF file has 8 bytes or more; the source has 4");
    expect(figure({ y: "v" }, file([{ name: "v", type: CDF_INT4, records: [[1], [2]], compression: 5 }])).figure.data[0]!.y).toEqual([1, 2]);
  });
});

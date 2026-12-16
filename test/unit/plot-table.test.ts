import { describe, expect, test } from "bun:test";
import { MAX_BARS, MAX_FIELD_CHARS, MAX_TABLE_COLUMNS, MAX_TABLE_ROWS, parseCell, scanTable, tableToFigure } from "../../src/plot/table.ts";
import { plotToSvg } from "../../src/plot/plotter.ts";
import { readPlotFigure } from "../../src/plot/reader.ts";

/** Reads a table to a list of records, each with its line. */
function records(text: string, separator = ","): Array<{ fields: string[]; line: number }> {
  const out: Array<{ fields: string[]; line: number }> = [];
  scanTable(text, separator, (fields, line) => out.push({ fields, line }));
  return out;
}

const fieldsOf = (text: string, separator = ","): string[][] => records(text, separator).map((r) => r.fields);

/** Runs a call and returns the error that it throws. A call that does not throw gives the code "none", so that the assertion of the test fails. */
function errorOf(run: () => unknown): { code?: string; message: string; line?: number } {
  try {
    run();
  } catch (error) {
    return error as { code?: string; message: string; line?: number };
  }
  return { code: "none", message: "the call did not throw" };
}

describe("the table reader: records and fields", () => {
  test("reads fields between commas and records between line ends", () => {
    expect(fieldsOf("a,b,c\n1,2,3\n")).toEqual([["a", "b", "c"], ["1", "2", "3"]]);
  });

  test("a record ends at CRLF, at LF and at CR, and each end counts one line", () => {
    expect(records("a\r\nb\nc\rd")).toEqual([
      { fields: ["a"], line: 1 },
      { fields: ["b"], line: 2 },
      { fields: ["c"], line: 3 },
      { fields: ["d"], line: 4 },
    ]);
  });

  test("the last record needs no line end, and a last line end adds no record", () => {
    expect(fieldsOf("a,b")).toEqual([["a", "b"]]);
    expect(fieldsOf("a,b\n")).toEqual([["a", "b"]]);
    expect(fieldsOf("a,b\r\n")).toEqual([["a", "b"]]);
  });

  test("an empty text has no record", () => {
    expect(fieldsOf("")).toEqual([]);
    expect(fieldsOf("﻿")).toEqual([]);
  });

  test("a line with no character is not a record, and it counts as a line", () => {
    expect(records("a\n\n\r\nb\n\n")).toEqual([
      { fields: ["a"], line: 1 },
      { fields: ["b"], line: 4 },
    ]);
  });

  test("keeps empty fields at the start, in the middle and at the end", () => {
    expect(fieldsOf(",a,,b,\n,")).toEqual([["", "a", "", "b", ""], ["", ""]]);
  });

  test("drops a byte order mark at the start only", () => {
    expect(fieldsOf("﻿a,b\n﻿c,d")).toEqual([["a", "b"], ["﻿c", "d"]]);
  });

  test("keeps blanks of a field", () => {
    expect(fieldsOf(" a , b ")).toEqual([[" a ", " b "]]);
  });
});

describe("the table reader: quotes", () => {
  test("a quoted field holds the separator", () => {
    expect(fieldsOf('"a,b",c')).toEqual([["a,b", "c"]]);
  });

  test("two quotes in a quoted field give one quote", () => {
    expect(fieldsOf('"he said ""no""",x')).toEqual([['he said "no"', "x"]]);
    expect(fieldsOf('""""')).toEqual([['"']]);
    expect(fieldsOf('"a""""b"')).toEqual([['a""b']]);
  });

  test("an empty quoted field is an empty field", () => {
    expect(fieldsOf('"",""\n')).toEqual([["", ""]]);
  });

  test("a quoted field holds a line end, and the next record has the correct line", () => {
    expect(records('"a\nb",1\n"c\r\nd\re",2\nx,3')).toEqual([
      { fields: ["a\nb", "1"], line: 1 },
      { fields: ["c\r\nd\re", "2"], line: 3 },
      { fields: ["x", "3"], line: 6 },
    ]);
  });

  test("a quoted field can end the text and can come before each line end", () => {
    expect(fieldsOf('a,"b"')).toEqual([["a", "b"]]);
    expect(fieldsOf('"a"\r\n"b"\n"c"\r"d"')).toEqual([["a"], ["b"], ["c"], ["d"]]);
  });

  test("a quote in a field with no quotes rejects with its line", () => {
    const error = errorOf(() => records('a,b\nc,d"e\n'));
    expect(error.code).toBe("E_INPUT");
    expect(error.line).toBe(2);
    expect(error.message).toContain("line 2");
  });

  test("text after a closing quote rejects with its line", () => {
    const error = errorOf(() => records('x\n"a"b,c'));
    expect(error.code).toBe("E_INPUT");
    expect(error.line).toBe(2);
    expect(error.message).toContain("after the closing quote");
  });

  test("an open quote rejects with the line of the quote", () => {
    const error = errorOf(() => records('x\ny,"abc\ndef\n'));
    expect(error.code).toBe("E_INPUT");
    expect(error.line).toBe(2);
    expect(error.message).toContain("does not close");
  });
});

describe("the table reader: the tab separator", () => {
  test("splits at a tab and keeps a comma", () => {
    expect(fieldsOf("a,b\tc\n1\t2", "\t")).toEqual([["a,b", "c"], ["1", "2"]]);
  });

  test("uses the same quote rules", () => {
    expect(fieldsOf('"a\tb"\t"c""d"', "\t")).toEqual([["a\tb", 'c"d']]);
  });
});

describe("the table reader: limits", () => {
  test("a field at the length limit passes, and one character more rejects with E_LIMIT", () => {
    expect(fieldsOf("a".repeat(MAX_FIELD_CHARS))[0]![0]!.length).toBe(MAX_FIELD_CHARS);
    const error = errorOf(() => records("ok\n" + "a".repeat(MAX_FIELD_CHARS + 1)));
    expect(error.code).toBe("E_LIMIT");
    expect(error.line).toBe(2);
  });

  test("a quoted field has the same length limit, and a quote pair counts one character", () => {
    expect(fieldsOf('"' + "a".repeat(MAX_FIELD_CHARS) + '"')[0]![0]!.length).toBe(MAX_FIELD_CHARS);
    expect(fieldsOf('"' + '""'.repeat(MAX_FIELD_CHARS) + '"')[0]![0]!.length).toBe(MAX_FIELD_CHARS);
    expect(errorOf(() => records('"' + "a".repeat(MAX_FIELD_CHARS + 1) + '"')).code).toBe("E_LIMIT");
    expect(errorOf(() => records('"' + '""'.repeat(MAX_FIELD_CHARS + 1) + '"')).code).toBe("E_LIMIT");
  });

  test("a record at the field count limit passes, and one field more rejects with E_LIMIT", () => {
    expect(fieldsOf("1" + ",1".repeat(MAX_TABLE_COLUMNS - 1))[0]!.length).toBe(MAX_TABLE_COLUMNS);
    const error = errorOf(() => records("1\n1" + ",1".repeat(MAX_TABLE_COLUMNS)));
    expect(error.code).toBe("E_LIMIT");
    expect(error.line).toBe(2);
  });

  test("the reader reads a field of the largest length in one pass", () => {
    // 2000 records of 2 fields at the limit: a scan that is not linear does not end in the time of a test.
    const row = "a".repeat(MAX_FIELD_CHARS) + ',"' + "b".repeat(MAX_FIELD_CHARS) + '"\n';
    let count = 0;
    scanTable(row.repeat(2000), ",", () => {
      count += 1;
    });
    expect(count).toBe(2000);
  });
});

describe("parseCell", () => {
  test("reads decimal numbers", () => {
    expect(parseCell("12")).toBe(12);
    expect(parseCell("-0.5")).toBe(-0.5);
    expect(parseCell("+3")).toBe(3);
    expect(parseCell("1.5e-3")).toBe(0.0015);
    expect(parseCell("2E+2")).toBe(200);
    expect(parseCell(".5")).toBe(0.5);
    expect(parseCell("5.")).toBe(5);
    expect(parseCell("0")).toBe(0);
  });

  test("permits blanks and tabs around the number", () => {
    expect(parseCell("  7 \t")).toBe(7);
  });

  test("gives undefined for a cell that is not a decimal number", () => {
    for (const cell of ["", " ", "abc", "1 2", "1,5", "0x10", "1e", "e5", ".", "+", "-", "--1", "1.2.3", "Infinity", "NaN", "1e999", "2024-01-05", "12:30", "1_000", "١٢"]) {
      expect(parseCell(cell)).toBeUndefined();
    }
  });

  test("never evaluates a formula", () => {
    for (const cell of ["=1+1", "+1+1", "-1-1", "@SUM(A1)", "=cmd|' /C calc'!A0", "=2"]) {
      expect(parseCell(cell)).toBeUndefined();
    }
  });
});

/** Rounds each number of a value to 9 decimals, so that a test compares no float noise. */
function rounded<T>(value: T): T {
  return JSON.parse(JSON.stringify(value), (_key, v: unknown) => (typeof v === "number" ? Math.round(v * 1e9) / 1e9 : v)) as T;
}

const TABLE = "t,force,temp\n0,1.5,20\n1,2.5,21\n2,-1,22\n";

describe("tableToFigure: columns", () => {
  test("without x and y, each column is a trace and the plotter counts the records", () => {
    const figure = tableToFigure("a,b\n1,2\n3,4", ",", {});
    expect(figure.data).toEqual([
      { type: "scatter", mode: "lines", name: "a", y: [1, 3] },
      { type: "scatter", mode: "lines", name: "b", y: [2, 4] },
    ]);
    expect(figure.layout).toEqual({});
  });

  test("x by name: the other columns are the traces, and the axis gets the name", () => {
    const figure = tableToFigure(TABLE, ",", { x: "t" });
    expect(figure.data).toEqual([
      { type: "scatter", mode: "lines", name: "force", x: [0, 1, 2], y: [1.5, 2.5, -1] },
      { type: "scatter", mode: "lines", name: "temp", x: [0, 1, 2], y: [20, 21, 22] },
    ]);
    expect(figure.layout).toEqual({ xaxis: { title: { text: "t" } } });
  });

  test("one y column gives the title of the vertical axis", () => {
    const figure = tableToFigure(TABLE, ",", { x: "t", y: "temp", title: "Run 1" });
    expect(figure.data.map((trace) => trace.name)).toEqual(["temp"]);
    expect(figure.layout).toEqual({ title: { text: "Run 1" }, xaxis: { title: { text: "t" } }, yaxis: { title: { text: "temp" } } });
  });

  test("y takes more than one column, in the order of the option", () => {
    const figure = tableToFigure(TABLE, ",", { y: "temp,force" });
    expect(figure.data.map((trace) => trace.name)).toEqual(["temp", "force"]);
    expect(figure.data[0]!.x).toBeUndefined();
  });

  test("a column number from 1 selects a column", () => {
    const figure = tableToFigure(TABLE, ",", { x: "1", y: "3" });
    expect(figure.data).toEqual([{ type: "scatter", mode: "lines", name: "temp", x: [0, 1, 2], y: [20, 21, 22] }]);
    expect(tableToFigure(TABLE, ",", { y: "2" }).data[0]!.name).toBe("force");
  });

  test("a name that agrees with a header cell has priority over a number", () => {
    const figure = tableToFigure("2,1\n10,20\n", ",", { y: "1" });
    expect(figure.data[0]!.y).toEqual([20]);
  });

  test("a name with a comma goes in quotes in the y option", () => {
    const figure = tableToFigure('"load, max",b\n1,2\n', ",", { y: '"load, max",b' });
    expect(figure.data.map((trace) => trace.name)).toEqual(["load, max", "b"]);
  });

  test("a column that is not selected can hold text", () => {
    const figure = tableToFigure("date,v\n2024-01-05,1\n2024-01-06,2\n", ",", { y: "v" });
    expect(figure.data[0]!.y).toEqual([1, 2]);
  });

  test("without a header, the first record is data and the names are column N", () => {
    const figure = tableToFigure("1,2\n3,4\n", ",", { header: false, x: "column 1" });
    expect(figure.data).toEqual([{ type: "scatter", mode: "lines", name: "column 2", x: [1, 3], y: [2, 4] }]);
    expect(tableToFigure("1,2\n3,4\n", ",", { header: false, y: "2" }).data[0]!.y).toEqual([2, 4]);
  });

  test("the tsv separator reads a table with tabs", () => {
    const figure = tableToFigure("a\tb\n1\t2\n", "\t", { x: "a" });
    expect(figure.data).toEqual([{ type: "scatter", mode: "lines", name: "b", x: [1], y: [2] }]);
  });

  test("a table with CRLF, a byte order mark and quoted numbers reads the same", () => {
    const figure = tableToFigure('﻿"a","b"\r\n"1","2"\r\n', ",", {});
    expect(figure.data.map((trace) => trace.y)).toEqual([[1], [2]]);
  });
});

describe("tableToFigure: rejections", () => {
  const cases: Array<[string, string, Record<string, unknown>, string]> = [
    ["a name that no column has", TABLE, { x: "nope" }, "names no column"],
    ["a number over the column count", TABLE, { y: "4" }, "names no column"],
    ["the number zero", TABLE, { y: "0" }, "names no column"],
    ["a name that two columns have", "a,a,b\n1,2,3\n", { y: "a" }, "names 2 columns"],
    ["a y column two times", TABLE, { y: "temp,temp" }, "two times"],
    ["a y column by name and by number", TABLE, { y: "temp,3" }, "two times"],
    ["the x column in y", TABLE, { x: "t", y: "t" }, "two times"],
    ["no column left for y", "a\n1\n", { x: "a" }, "no y column"],
    ["an empty y option", TABLE, { y: "" }, "option y"],
    ["a y option of two records", TABLE, { y: "temp\nforce" }, "option y"],
    ["no data record", "a,b\n", {}, "no data record"],
    ["an empty text", "", {}, "no data record"],
    ["an empty text without a header", "", { header: false }, "no data record"],
  ];
  for (const [name, text, options, part] of cases) {
    test(`rejects ${name}`, () => {
      const error = errorOf(() => tableToFigure(text, ",", options));
      expect(error.code).toBe("E_INPUT");
      expect(error.message).toContain(part);
    });
  }

  test("a record with a different field count rejects with its line", () => {
    const error = errorOf(() => tableToFigure("a,b\n1,2\n3\n", ",", {}));
    expect(error.code).toBe("E_INPUT");
    expect(error.line).toBe(3);
    expect(error.message).toContain("line 3 has 1 field");
    expect(errorOf(() => tableToFigure("a,b\n1,2,3\n", ",", {})).line).toBe(2);
  });

  test("a cell that is not a number rejects with its line, its column and its start", () => {
    const error = errorOf(() => tableToFigure("t,v\n0,1\n1,abc\n", ",", {}));
    expect(error.code).toBe("E_INPUT");
    expect(error.line).toBe(3);
    expect(error.message).toContain('line 3, column "v"');
    expect(error.message).toContain('"abc"');
  });

  test("the line of a bad cell follows a quoted line end", () => {
    const error = errorOf(() => tableToFigure('n,v\n"a\nb",1\nc,x\n', ",", { y: "v" }));
    expect(error.line).toBe(4);
  });

  test("the message shows only the start of a long cell", () => {
    const error = errorOf(() => tableToFigure("v\n" + "z".repeat(500) + "\n", ",", {}));
    expect(error.message).toContain('"' + "z".repeat(40) + '..."');
    expect(error.message.length).toBeLessThan(200);
  });

  test("an empty cell of a selected column rejects", () => {
    const error = errorOf(() => tableToFigure("a,b\n1,\n", ",", {}));
    expect(error.code).toBe("E_INPUT");
    expect(error.line).toBe(2);
  });

  test("a bad cell in the x column rejects", () => {
    const error = errorOf(() => tableToFigure("a,b\nq,1\n", ",", { x: "a" }));
    expect(error.message).toContain('column "a"');
  });

  test("a column of dates rejects, and the message names the missing date axis", () => {
    const error = errorOf(() => tableToFigure("date,v\n2024-01-05,1\n", ",", { x: "date" }));
    expect(error.code).toBe("E_INPUT");
    expect(error.line).toBe(2);
    expect(error.message).toContain("no date axis");
  });

  test("a formula cell is text: it rejects as a cell that is not a number", () => {
    for (const cell of ["=1+1", "+1+1", "-2-1", "@SUM(A1:A2)"]) {
      const error = errorOf(() => tableToFigure(`v\n${cell}\n`, ",", {}));
      expect(error.code).toBe("E_INPUT");
      expect(error.line).toBe(2);
    }
  });

  test("a cell with a sign is a number", () => {
    expect(tableToFigure("v\n-5\n+5\n", ",", {}).data[0]!.y).toEqual([-5, 5]);
  });

  test("a header cell that starts as a formula is a name, and the svg escapes it", () => {
    const figure = tableToFigure('=1+1,@<b>,-x,+y\n1,2,3,4\n', ",", { x: "=1+1" });
    expect(figure.data.map((trace) => trace.name)).toEqual(["@<b>", "-x", "+y"]);
    const svg = plotToSvg(figure).svg;
    expect(svg).toContain("@&lt;b&gt;");
    expect(svg).toContain(">=1+1</text>");
    expect(svg).not.toContain("<b>");
  });

  test("a bad option value rejects with E_INPUT", () => {
    for (const options of [{ x: 1 }, { y: 2 }, { type: "pie" }, { header: "no" }, { title: 5 }]) {
      expect(errorOf(() => tableToFigure(TABLE, ",", options as never)).code).toBe("E_INPUT");
    }
  });

  test("the record limit counts data records: the limit passes and one more rejects with E_LIMIT", () => {
    const body = "1\n".repeat(MAX_TABLE_ROWS);
    expect(tableToFigure("v\n" + body, ",", {}).data[0]!.y).toHaveLength(MAX_TABLE_ROWS);
    expect(tableToFigure(body, ",", { header: false }).data[0]!.y).toHaveLength(MAX_TABLE_ROWS);
    const error = errorOf(() => tableToFigure("v\n" + body + "1\n", ",", {}));
    expect(error.code).toBe("E_LIMIT");
    expect(error.line).toBe(MAX_TABLE_ROWS + 2);
    expect(errorOf(() => tableToFigure(body + "1\n", ",", { header: false })).code).toBe("E_LIMIT");
  });
});

describe("tableToFigure: trace types", () => {
  test("scatter gives markers", () => {
    expect(tableToFigure(TABLE, ",", { x: "t", y: "temp", type: "scatter" }).data[0]!.mode).toBe("markers");
  });

  test("line gives lines", () => {
    expect(tableToFigure(TABLE, ",", { x: "t", y: "temp", type: "line" }).data[0]!.mode).toBe("lines");
  });

  test("bar with one column: a rect from zero for each cell, and the ranges hold zero", () => {
    const figure = rounded(tableToFigure("x,v\n1,2\n2,4\n4,-1\n", ",", { x: "x", y: "v", type: "bar" }));
    expect(figure.layout.shapes).toEqual([
      { type: "rect", xref: "x", yref: "y", x0: 0.6, x1: 1.4, y0: 0, y1: 2, fillcolor: "#1f77b4", line: { color: "#1f77b4", width: 0 } },
      { type: "rect", xref: "x", yref: "y", x0: 1.6, x1: 2.4, y0: 0, y1: 4, fillcolor: "#1f77b4", line: { color: "#1f77b4", width: 0 } },
      { type: "rect", xref: "x", yref: "y", x0: 3.6, x1: 4.4, y0: 0, y1: -1, fillcolor: "#1f77b4", line: { color: "#1f77b4", width: 0 } },
    ]);
    expect(figure.data).toEqual([
      { type: "scatter", mode: "markers", name: "v", x: [1, 2, 4], y: [2, 4, -1], marker: { symbol: "square", size: 6, color: "#1f77b4" } },
    ]);
    expect(figure.layout.xaxis).toEqual({ range: [0.5, 4.5], title: { text: "x" } });
    expect(figure.layout.yaxis).toEqual({ range: [-1.25, 4.25], title: { text: "v" } });
  });

  test("bar with two columns: the bars of a record stand side by side", () => {
    const figure = rounded(tableToFigure("a,b\n1,3\n2,4\n", ",", { type: "bar" }));
    const shapes = figure.layout.shapes as Array<Record<string, unknown>>;
    expect(shapes.map((s) => [s.x0, s.x1, s.y1, s.fillcolor])).toEqual([
      [0.6, 1, 1, "#1f77b4"],
      [1.6, 2, 2, "#1f77b4"],
      [1, 1.4, 3, "#ff7f0e"],
      [2, 2.4, 4, "#ff7f0e"],
    ]);
    expect(figure.data.map((trace) => trace.x)).toEqual([[0.8, 1.8], [1.2, 2.2]]);
    expect(figure.layout.xaxis).toEqual({ range: [0.5, 2.5] });
    expect(figure.layout.yaxis).toEqual({ range: [0, 4.2] });
  });

  test("bar: the width follows the smallest distance of x values in any order", () => {
    const figure = tableToFigure("x,v\n10,1\n0,1\n0.5,1\n10,2\n", ",", { x: "x", type: "bar" });
    const shapes = figure.layout.shapes as Array<Record<string, number>>;
    expect(shapes[1]!.x0).toBeCloseTo(-0.2, 12);
    expect(shapes[1]!.x1).toBeCloseTo(0.2, 12);
    expect((figure.layout.xaxis as { range: number[] }).range).toEqual([-0.25, 10.25]);
  });

  test("bar: one record has the width of one unit, and all negative values keep zero at the top", () => {
    const figure = rounded(tableToFigure("v\n-4\n", ",", { type: "bar" }));
    const shapes = figure.layout.shapes as Array<Record<string, number>>;
    expect([shapes[0]!.x0, shapes[0]!.x1]).toEqual([0.6, 1.4]);
    expect(figure.layout.yaxis).toEqual({ range: [-4.2, 0], title: { text: "v" } });
  });

  test("bar: values of zero only give a range of one unit", () => {
    expect(tableToFigure("v\n0\n0\n", ",", { type: "bar" }).layout.yaxis).toEqual({ range: [0, 1], title: { text: "v" } });
  });

  test("bar: the bar limit passes, and one bar more rejects with E_LIMIT", () => {
    const body = "1,1\n".repeat(MAX_BARS / 2);
    expect((tableToFigure(body, ",", { header: false, type: "bar" }).layout.shapes as unknown[]).length).toBe(MAX_BARS);
    expect(errorOf(() => tableToFigure(body + "1,1\n", ",", { header: false, type: "bar" })).code).toBe("E_LIMIT");
    expect(tableToFigure(body + "1,1\n", ",", { header: false, type: "line" }).data).toHaveLength(2);
  });
});

describe("the figure of a table and the plot stage", () => {
  for (const type of ["line", "scatter", "bar"] as const) {
    test(`the plot reader accepts the ${type} figure with no warning, and the plotter draws it`, () => {
      const figure = tableToFigure(TABLE, ",", { x: "t", type, title: "T" });
      expect(readPlotFigure(figure).warnings).toEqual([]);
      const svg = plotToSvg(figure).svg;
      expect(svg.startsWith("<svg")).toBe(true);
      expect(svg).toContain(">force</text>");
      // A bar figure adds 6 bars, 6 square markers and 2 legend squares.
      const lineSvg = plotToSvg(tableToFigure(TABLE, ",", { x: "t", type: "line", title: "T" })).svg;
      expect(svg.split("<rect").length - lineSvg.split("<rect").length).toBe(type === "bar" ? 14 : 0);
    });
  }
});

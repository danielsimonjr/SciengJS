import { describe, expect, test } from "bun:test";
import { readVcd, type VcdOptions } from "../../src/vcd/reader.ts";
import { hexOf, sampleToDiagram, sampleVcd, waveText } from "../../src/vcd/sample.ts";
import { readWaveJson } from "../../src/wavedrom/reader.ts";

const HEAD = "$scope module top $end\n$var wire 1 ! clk $end\n$var wire 8 \" d [7:0] $end\n$upscope $end\n$enddefinitions $end\n";
const sample = (body: string, options: VcdOptions = {}) => sampleVcd(readVcd(HEAD + body, options));
const cells = (body: string, options: VcdOptions = {}) => sample(body, options).rows.map((row) => row.cells);

describe("the hex text of a vector value", () => {
  test("each digit holds 4 bits, and the first digit holds the bits that are left", () => {
    expect(hexOf("0000")).toBe("0");
    expect(hexOf("1010")).toBe("a");
    expect(hexOf("11111111")).toBe("ff");
    expect(hexOf("0000000100100011010001010110011110001001101010111100110111101111")).toBe("0123456789abcdef");
    expect(hexOf("11")).toBe("3");
    expect(hexOf("10000")).toBe("10");
    expect(hexOf("1011111")).toBe("5f");
    expect(hexOf("1")).toBe("1");
  });

  test("a digit with an x bit is x, and a digit with a z bit and no x bit is z", () => {
    expect(hexOf("xxxx")).toBe("x");
    expect(hexOf("zzzz")).toBe("z");
    expect(hexOf("000x")).toBe("x");
    expect(hexOf("z000")).toBe("z");
    expect(hexOf("1zx1")).toBe("x");
    expect(hexOf("x1z1")).toBe("x");
    expect(hexOf("1x0000z01111")).toBe("xzf");
    expect(hexOf("zz")).toBe("z");
    expect(hexOf("x0001")).toBe("x1");
  });
});

describe("the sampling of a window", () => {
  test("a cell shows the value of the last change at or before its start", () => {
    const out = sample("#0 0! b0 \" #10 1! #20 0! b1010 \" #30 1! #40 0! bx \"");
    expect(out.window).toEqual({ from: 0, to: 50, step: 10 });
    expect(out.rows).toEqual([
      { name: "clk", path: "top.clk", size: 1, cells: ["0", "1", "0", "1", "0"] },
      { name: "d[7:0]", path: "top.d", size: 8, cells: ["00000000", "00000000", "00001010", "00001010", "xxxxxxxx"] },
    ]);
    expect(out.warnings).toEqual([]);
  });

  test("a change inside a cell shows at the start of the next cell", () => {
    expect(cells("#0 0! #1 1! #10 0! #19 1! #20 0! #40", { signals: "clk", step: 10, to: 40 })).toEqual([["0", "0", "0", "0"]]);
    expect(cells("#0 0! #3 1! #40", { signals: "clk", step: 10, to: 30 })).toEqual([["0", "1", "1"]]);
    expect(cells("#0 0! #10 1! #40", { signals: "clk", step: 10, to: 30 })).toEqual([["0", "1", "1"]]);
    expect(cells("#0 0! #9 1! #40", { signals: "clk", step: 10, to: 30 })).toEqual([["0", "1", "1"]]);
    expect(cells("#0 0! #11 1! #40", { signals: "clk", step: 10, to: 30 })).toEqual([["0", "0", "1"]]);
  });

  test("a signal with no change at or before a cell shows no value there", () => {
    expect(cells("#0 #20 1! #50", { step: 10, to: 50 })).toEqual([[undefined, undefined, "1", "1", "1"], [undefined, undefined, undefined, undefined, undefined]]);
  });

  test("the value before the window is the value of the first cell", () => {
    expect(cells("#0 1! b11 \" #100 0! #105 b100 \" #200", { from: 100, to: 120, step: 5 })).toEqual([["0", "0", "0", "0"], ["00000011", "00000100", "00000100", "00000100"]]);
    expect(cells("#0 1! b11 \" #100 0! #200", { from: 50, to: 60, step: 5 })).toEqual([["1", "1"], ["00000011", "00000011"]]);
  });

  test("the last cell can be shorter than a step", () => {
    expect(cells("#0 0! #10 1! #20 0! #99", { signals: "clk", to: 25 })).toEqual([["0", "1", "0"]]);
    expect(sample("#0 0! #10 1! #20 0! #99", { signals: "clk", to: 21 }).rows[0]?.cells).toHaveLength(3);
    expect(sampleToDiagram(sample("#0 0! #10 1! #20 0! #99", { signals: "clk", to: 21 })).columns).toBe(3);
    expect(sample("#0 0! #10 1! #20 0! #99", { signals: "clk", to: 20 }).rows[0]?.cells).toHaveLength(2);
  });

  test("two or more changes after the start of a cell and not after its end give one warning for each signal", () => {
    const body = "#0 0! b0 \" #2 1! #4 0! #10 1! #12 0! #15 1! #20 0! #22 b1 \" #29 b10 \" #40";
    const out = sample(body, { step: 10, to: 40 });
    expect(out.rows.map((row) => row.cells)).toEqual([["0", "1", "0", "0"], ["00000000", "00000000", "00000000", "00000010"]]);
    expect(out.warnings).toEqual([
      "signal top.clk: 2 or more changes in one cell, first in the cell at time 0; a smaller step shows each value",
      "signal top.d: 2 or more changes in one cell, first in the cell at time 20; a smaller step shows each value",
    ]);
  });

  test("the hidden value rule counts a change at the end of the cell and not a change at its start", () => {
    const warned = (body: string, options: VcdOptions): string[] => sample(body, { signals: "clk", ...options }).warnings;
    // One change inside the cell and one at its end: the first value is hidden.
    expect(warned("#0 0! #5 1! #10 0! #40", { step: 10, to: 40 })).toEqual(["signal top.clk: 2 or more changes in one cell, first in the cell at time 0; a smaller step shows each value"]);
    // One change at the start of the cell and one inside it: each value shows.
    expect(warned("#0 0! #10 1! #15 0! #40", { step: 10, to: 40 })).toEqual([]);
    expect(warned("#0 0! #10 1! #20 0! #30 1! #40", { step: 10, to: 40 })).toEqual([]);
    expect(warned("#0 0! #1 1! #11 0! #21 1! #40", { step: 10, to: 40 })).toEqual([]);
    // The second cell hides a value, and the first cell does not.
    expect(warned("#0 0! #7 1! #11 0! #12 1! #40", { step: 10, to: 40 })).toEqual(["signal top.clk: 2 or more changes in one cell, first in the cell at time 10; a smaller step shows each value"]);
    // A window that starts later counts from its own start.
    expect(warned("#0 0! #7 1! #11 0! #12 1! #40", { from: 3, step: 10, to: 33 })).toEqual(["signal top.clk: 2 or more changes in one cell, first in the cell at time 3; a smaller step shows each value"]);
    // Two changes in the last cell.
    expect(warned("#0 0! #31 1! #32 0! #40", { step: 10, to: 40 })).toEqual(["signal top.clk: 2 or more changes in one cell, first in the cell at time 30; a smaller step shows each value"]);
    expect(warned("#0 0! #31 1! #40", { step: 10, to: 40 })).toEqual([]);
  });

  test("the warnings of the reader come before the warnings of the sampling", () => {
    const out = sampleVcd(readVcd("$odd $end " + HEAD + "#0 0! #1 1! #2 0! #40", { signals: "clk", step: 10, to: 40 }));
    expect(out.warnings).toEqual([
      "the header keyword $odd is not in the subset; the reader skips its section",
      "signal top.clk: 2 or more changes in one cell, first in the cell at time 0; a smaller step shows each value",
    ]);
  });

  test("two variables that share one code give two rows with the same cells", () => {
    const out = sampleVcd(readVcd("$var wire 1 ! a $end $var wire 1 ! b $end $enddefinitions $end #0 0! #1 1! #2 0!"));
    expect(out.rows.map((row) => [row.name, row.cells])).toEqual([["a", ["0", "1", "0"]], ["b", ["0", "1", "0"]]]);
  });
});

describe("the wave text of a row", () => {
  const texts = (body: string, options: VcdOptions = {}) => sample(body, options).rows.map(waveText);

  test("a scalar gives its level characters, with a dot for no change", () => {
    expect(texts("#0 0! #10 1! #30 x! #40 z! #60 0! #70", { signals: "clk", step: 10, to: 70 })).toEqual([{ wave: "01.xz.0" }]);
    expect(texts("#0 #20 1! #50", { signals: "clk", step: 10, to: 50 })).toEqual([{ wave: "x.1.." }]);
    expect(texts("#0 x! #20 1! #30 x! #50", { signals: "clk", step: 10, to: 50 })).toEqual([{ wave: "x.1x." }]);
  });

  test("a vector gives a bus cell for each new value, with its hex text in data", () => {
    expect(texts("#0 #10 b1 \" #30 b11111111 \" #40 bx \" #50 bz0000 \" #60 b1 \" #80", { signals: "d", step: 10, to: 80 })).toEqual([{ wave: "x=.====.", data: ["01", "ff", "xx", "z0", "01"] }]);
    expect(texts("#0 b0 \" #50", { signals: "d", step: 10, to: 30 })).toEqual([{ wave: "=..", data: ["00"] }]);
    expect(texts("#0 #50", { signals: "d", step: 10, to: 30 })).toEqual([{ wave: "x..", data: [] }]);
  });
});

describe("the diagram of a sample", () => {
  /** The diagram that the WaveJSON reader gives for the same rows, as the oracle of the signal form. */
  const oracle = (signal: unknown[]) => readWaveJson(JSON.stringify({ signal }));

  test("the rows are the rows that the WaveJSON reader gives for the wave text of each row", () => {
    const body = "#0 0! #10 1! b101 \" #20 0! #30 x! b11110000 \" #40 z! bz \" #50 1! #60 0! b1 \" #70 #80 1!";
    const out = sample(body, { step: 10, to: 100 });
    const diagram = sampleToDiagram(out);
    const expected = oracle(out.rows.map((row) => ({ name: row.name, ...waveText(row) })));
    expect(out.rows.map(waveText)).toEqual([{ wave: "010xz10.1." }, { wave: "x=.==.=...", data: ["05", "f0", "zz", "01"] }]);
    expect(diagram).toEqual(expected);
    expect(diagram.columns).toBe(10);
    expect(diagram.groupDepth).toBe(0);
    expect(diagram.rows[0]).toMatchObject({ type: "signal", name: "clk", cells: 10, period: 1, phase: 0 });
  });

  test("the same vector value again continues its bus value, and a new value starts one", () => {
    const diagram = sampleToDiagram(sample("#0 b1 \" #10 b10 \" #20 b10 \" #30 b1 \" #60", { signals: "d", step: 10, to: 60 }));
    expect(diagram.rows).toEqual([
      {
        type: "signal",
        name: "d[7:0]",
        cells: 6,
        period: 1,
        phase: 0,
        runs: [
          { kind: "bus", start: 0, length: 1, gaps: [], fill: 2, arrow: false, label: "01" },
          { kind: "bus", start: 1, length: 2, gaps: [], fill: 2, arrow: false, label: "02" },
          { kind: "bus", start: 3, length: 3, gaps: [], fill: 2, arrow: false, label: "01" },
        ],
      },
    ]);
  });

  test("a scalar gives the kinds low, high, unknown and highZ, and a vector with no value is unknown", () => {
    const diagram = sampleToDiagram(sample("#0 #10 0! #20 1! #30 x! #40 z! #50 b0 \" #60", { step: 10, to: 60 }));
    const kinds = diagram.rows.map((row) => (row.type === "signal" ? row.runs.map((run) => `${run.kind}:${run.start}+${run.length}`) : []));
    expect(kinds).toEqual([["unknown:0+1", "low:1+1", "high:2+1", "unknown:3+1", "highZ:4+2"], ["unknown:0+5", "bus:5+1"]]);
  });

  test("a signal of 2 bits is a vector", () => {
    const out = sampleVcd(readVcd("$var wire 2 ! pair $end $enddefinitions $end #0 b1 ! #1 b10 ! #2 bz !"));
    expect(out.rows.map(waveText)).toEqual([{ wave: "===", data: ["1", "2", "z"] }]);
    const row = sampleToDiagram(out).rows[0];
    expect(row?.type === "signal" ? row.runs.map((run) => [run.kind, run.label]) : []).toEqual([["bus", "1"], ["bus", "2"], ["bus", "z"]]);
  });

  test("the diagram carries the warnings of the sample", () => {
    const out = sample("#0 0! #1 1! #2 0! #40", { signals: "clk", step: 10, to: 40 });
    expect(sampleToDiagram(out).warnings).toEqual(out.warnings);
    expect(out.warnings).toHaveLength(1);
  });

  test("the widest window gives 512 columns for each of 64 rows", () => {
    const head = Array.from({ length: 64 }, (_, i) => `$var wire 1 c${i} s${i} $end\n`).join("") + "$enddefinitions $end\n";
    const out = sampleVcd(readVcd(head + "#0 #511", { signals: Array.from({ length: 64 }, (_, i) => `s${i}`).join(","), to: 512, step: 1 }));
    const diagram = sampleToDiagram(out);
    expect(diagram.rows).toHaveLength(64);
    expect(diagram.columns).toBe(512);
  });
});

import { describe, expect, test } from "bun:test";
import { MAX_NESTING } from "../../src/nesting.ts";
import {
  MAX_COLUMNS,
  MAX_GROUP_DEPTH,
  MAX_ROWS,
  MAX_TEXT_CHARS,
  MAX_TOTAL_CELLS,
  MAX_WAVE_CHARS,
  parseWave,
  readWaveJson,
  type GroupRow,
  type SignalRow,
  type WaveDiagram,
  type WaveRun,
} from "../../src/wavedrom/reader.ts";

/** Reads a diagram from a value. An error goes to the caller. */
const raw = (value: unknown): WaveDiagram => readWaveJson(JSON.stringify(value));

/** Runs a call that must not throw. A thrown error fails an assertion, so that the test names the message. */
function noError<T>(call: () => T): T {
  let result: T | undefined;
  let message = "no error";
  try {
    result = call();
  } catch (error) {
    message = (error as Error).message;
  }
  expect(message).toBe("no error");
  return result as T;
}

/** Reads a diagram from a value that the reader must accept. */
const read = (value: unknown): WaveDiagram => noError(() => raw(value));

/** The error of a call, as its code and its message. */
function errorOf(run: () => unknown): { code?: string; message: string } {
  try {
    run();
  } catch (error) {
    const e = error as { code?: string; message: string };
    return { code: e.code, message: e.message };
  }
  return { message: "no error" };
}

/** The runs of a wave that the reader must accept. */
const runsOf = (wave: string, owner: string): WaveRun[] => noError(() => parseWave(wave, owner));

/** The first row of a diagram, as a signal. */
const first = (value: unknown): SignalRow => read(value).rows[0] as SignalRow;

/** A run with the default values of the keys that the test does not give. */
const run = (part: Partial<WaveRun> & Pick<WaveRun, "kind" | "start" | "length">): WaveRun => ({ gaps: [], fill: 0, arrow: false, ...part });

describe("parseWave: the wave characters", () => {
  test("each level character gives a run of its kind", () => {
    const kinds = { "0": "low", "1": "high", l: "lowSharp", h: "highSharp", d: "pullDown", u: "pullUp", x: "unknown", z: "highZ" } as const;
    for (const [char, kind] of Object.entries(kinds)) {
      expect(runsOf(char, "w")).toEqual([run({ kind, start: 0, length: 1 })]);
    }
  });

  test("= and 2 to 9 give a bus run with the fill number, and = has the fill 2", () => {
    expect(runsOf("=", "w")).toEqual([run({ kind: "bus", start: 0, length: 1, fill: 2 })]);
    for (let digit = 2; digit <= 9; digit += 1) {
      expect(runsOf(String(digit), "w")).toEqual([run({ kind: "bus", start: 0, length: 1, fill: digit })]);
    }
  });

  test("p, n, P and N give clock runs, with an arrow for the capital letters", () => {
    expect(runsOf("p", "w")).toEqual([run({ kind: "clockPos", start: 0, length: 1 })]);
    expect(runsOf("n", "w")).toEqual([run({ kind: "clockNeg", start: 0, length: 1 })]);
    expect(runsOf("P", "w")).toEqual([run({ kind: "clockPos", start: 0, length: 1, arrow: true })]);
    expect(runsOf("N", "w")).toEqual([run({ kind: "clockNeg", start: 0, length: 1, arrow: true })]);
  });

  test("a dot makes the run before it longer", () => {
    expect(runsOf("1..0.", "w")).toEqual([run({ kind: "high", start: 0, length: 3 }), run({ kind: "low", start: 3, length: 2 })]);
  });

  test("a gap makes the run longer and records the cell of the gap", () => {
    expect(runsOf("=.|.|", "w")).toEqual([run({ kind: "bus", start: 0, length: 5, fill: 2, gaps: [2, 4] })]);
  });

  test("a dot or a gap at the start continues an unknown value", () => {
    expect(runsOf("..1", "w")).toEqual([run({ kind: "unknown", start: 0, length: 2 }), run({ kind: "high", start: 2, length: 1 })]);
    expect(runsOf("|", "w")).toEqual([run({ kind: "unknown", start: 0, length: 1, gaps: [0] })]);
  });

  test("the same level, unknown or clock character again makes one run", () => {
    expect(runsOf("11", "w")).toEqual([run({ kind: "high", start: 0, length: 2 })]);
    expect(runsOf("xx", "w")).toEqual([run({ kind: "unknown", start: 0, length: 2 })]);
    expect(runsOf("pp", "w")).toEqual([run({ kind: "clockPos", start: 0, length: 2 })]);
    expect(runsOf("zzz", "w")).toEqual([run({ kind: "highZ", start: 0, length: 3 })]);
  });

  test("a clock with an arrow and a clock with no arrow are two runs", () => {
    expect(runsOf("pP", "w")).toEqual([run({ kind: "clockPos", start: 0, length: 1 }), run({ kind: "clockPos", start: 1, length: 1, arrow: true })]);
    expect(runsOf("Np", "w").map((r) => r.kind)).toEqual(["clockNeg", "clockPos"]);
  });

  test("a bus character again starts a new bus value, also with the same fill", () => {
    expect(runsOf("==", "w")).toEqual([run({ kind: "bus", start: 0, length: 1, fill: 2 }), run({ kind: "bus", start: 1, length: 1, fill: 2 })]);
    expect(runsOf("33", "w").length).toBe(2);
  });

  test("0 and l are different runs", () => {
    expect(runsOf("0l1h", "w").map((r) => r.kind)).toEqual(["low", "lowSharp", "high", "highSharp"]);
  });

  test("an empty wave gives no run", () => {
    expect(runsOf("", "w")).toEqual([]);
  });

  test("an unknown character rejects with E_INPUT, the owner and the position from 1", () => {
    expect(errorOf(() => parseWave("01q", 'signal "clk" at signal[0]'))).toEqual({
      code: "E_INPUT",
      message: 'signal "clk" at signal[0]: unknown wave character "q" at position 3',
    });
    expect(errorOf(() => parseWave("H", "w")).message).toBe('w: unknown wave character "H" at position 1');
    for (const bad of ["a", "L", " ", "-", ":", "/", "A", "<"]) {
      expect(errorOf(() => parseWave("0" + bad, "w")).code).toBe("E_INPUT");
    }
  });
});

describe("readWaveJson: the source", () => {
  test("a signal has its name, its runs, its cells, its period and its phase", () => {
    const row = first({ signal: [{ name: "clk", wave: "p..", period: 2, phase: 0.5 }] });
    expect(row).toEqual({ type: "signal", name: "clk", runs: [run({ kind: "clockPos", start: 0, length: 3 })], cells: 3, period: 2, phase: 0.5 });
  });

  test("the defaults are an empty name, an empty wave, period 1 and phase 0", () => {
    expect(first({ signal: [{}] })).toEqual({ type: "signal", name: "", runs: [], cells: 0, period: 1, phase: 0 });
  });

  test("the columns are the longest row in full columns, and at least 1", () => {
    expect(read({ signal: [{ wave: "01" }, { wave: "0101." }] }).columns).toBe(5);
    expect(read({ signal: [{ wave: "010", period: 2 }] }).columns).toBe(6);
    expect(read({ signal: [{ wave: "010", period: 0.5 }] }).columns).toBe(2);
    expect(read({ signal: [{ wave: "0101", phase: 1.5 }] }).columns).toBe(3);
    expect(read({ signal: [{ wave: "01", phase: -1 }] }).columns).toBe(3);
    expect(read({ signal: [{ wave: "0", phase: 5 }] }).columns).toBe(1);
    expect(read({ signal: [] }).columns).toBe(1);
  });

  test("a row with no wave adds no column, and a product with a rounding error adds none", () => {
    expect(read({ signal: [{ phase: -3 }] }).columns).toBe(1);
    // 100 * 0.07 is 7.000000000000001 as a float.
    expect(read({ signal: [{ wave: "0".repeat(100), period: 0.07 }] }).columns).toBe(7);
  });

  test("the phase is in columns and does not grow with the period", () => {
    expect(read({ signal: [{ wave: "0101", period: 2, phase: 1 }] }).columns).toBe(7);
  });

  test("data as a list gives the labels of the bus runs in sequence", () => {
    const row = first({ signal: [{ wave: "x=.3x4", data: ["a", 12, "c c"] }] });
    expect(row.runs.map((r) => r.label)).toEqual([undefined, "a", "12", undefined, "c c"]);
  });

  test("data as one text gives one label for each word", () => {
    const row = first({ signal: [{ wave: "===", data: "  head  body\ttail " }] });
    expect(row.runs.map((r) => r.label)).toEqual(["head", "body", "tail"]);
  });

  test("an empty data text gives no label and no warning", () => {
    const out = read({ signal: [{ wave: "=", data: "  " }] });
    expect((out.rows[0] as SignalRow).runs[0]?.label).toBeUndefined();
    expect(out.warnings).toEqual([]);
  });

  test("a bus run with no label has none, and no warning comes", () => {
    const out = read({ signal: [{ wave: "==", data: ["a"] }] });
    expect((out.rows[0] as SignalRow).runs.map((r) => r.label)).toEqual(["a", undefined]);
    expect(out.warnings).toEqual([]);
  });

  test("a label with no bus run gives a warning with the count", () => {
    const out = read({ signal: [{ name: "d", wave: "=0", data: ["a", "b", "c"] }] });
    expect(out.warnings).toEqual(['signal "d" at signal[0]: 2 labels of data have no bus value']);
    expect(read({ signal: [{ wave: "=", data: ["a", "b"] }] }).warnings).toEqual(['signal "" at signal[0]: 1 label of data has no bus value']);
  });

  test("a group has its name and its rows, and a group can hold a group", () => {
    const out = read({ signal: [{ wave: "0" }, ["outer", { name: "a", wave: "1" }, ["inner", { name: "b" }]]] });
    const outer = out.rows[1] as GroupRow;
    expect(outer.type).toBe("group");
    expect(outer.name).toBe("outer");
    expect(outer.rows.length).toBe(2);
    expect((outer.rows[0] as SignalRow).name).toBe("a");
    const inner = outer.rows[1] as GroupRow;
    expect(inner).toEqual({ type: "group", name: "inner", rows: [{ type: "signal", name: "b", runs: [], cells: 0, period: 1, phase: 0 }] });
    expect(out.groupDepth).toBe(2);
  });

  test("a diagram with no group has the group depth 0, and a group with no row counts", () => {
    expect(read({ signal: [{ wave: "0" }] }).groupDepth).toBe(0);
    expect(read({ signal: [["g"]] }).groupDepth).toBe(1);
    expect(read({ signal: [["g"], ["h", ["i"]], ["j"]] }).groupDepth).toBe(2);
  });

  test("an error in a group names the path of the signal", () => {
    expect(errorOf(() => raw({ signal: [{}, ["g", {}, { name: "n", wave: "0?" }]] })).message).toBe(
      'signal "n" at signal[1][2]: unknown wave character "?" at position 2',
    );
  });
});

describe("readWaveJson: warnings", () => {
  test("an unknown top-level key gives a warning and the diagram draws", () => {
    const out = read({ signal: [{ wave: "0" }], edge: ["a~>b"], zebra: 1 });
    expect(out.warnings).toEqual(["the diagram ignores the top-level key edge", "the diagram ignores the top-level key zebra"]);
    expect(out.rows.length).toBe(1);
  });

  test("an unknown key of a signal gives a warning", () => {
    expect(read({ signal: [{ wave: "0", node: ".a" }] }).warnings).toEqual(['signal "" at signal[0]: the diagram ignores the key node']);
  });

  test("a source with known keys only gives no warning", () => {
    expect(read({ signal: [{ name: "a", wave: "=", data: ["x"], period: 1, phase: 0 }] }).warnings).toEqual([]);
  });
});

describe("readWaveJson: rejections with E_INPUT", () => {
  test("a text that is not JSON tells that the source must be JSON", () => {
    for (const source of ["{ signal: [ { name: 'clk', wave: 'p..' } ] }", "{signal: []}", "", "{\"signal\": [],}", "// c\n{}"]) {
      const error = errorOf(() => readWaveJson(source));
      expect(error.code).toBe("E_INPUT");
      expect(error.message.startsWith("the wavedrom source must be JSON, with each key in double quotes: ")).toBe(true);
      expect(error.message.length).toBeGreaterThan("the wavedrom source must be JSON, with each key in double quotes: ".length);
    }
  });

  test("a source that is not an object rejects", () => {
    for (const source of ["[]", "null", "1", '"a"', "true"]) {
      expect(errorOf(() => readWaveJson(source))).toEqual({ code: "E_INPUT", message: "the wavedrom source must be a JSON object with the key signal" });
    }
  });

  test("a source with no signal list rejects", () => {
    for (const value of [{}, { signal: {} }, { signal: "01" }, { signal: null }]) {
      expect(errorOf(() => raw(value))).toEqual({ code: "E_INPUT", message: "the key signal of the wavedrom source must be a list of rows" });
    }
  });

  test("a row that is not an object and not a list rejects with its path", () => {
    for (const row of [1, "a", null, true]) {
      expect(errorOf(() => raw({ signal: [{}, row] }))).toEqual({ code: "E_INPUT", message: "signal[1] must be a signal object or a group list" });
    }
  });

  test("a group with no name rejects", () => {
    for (const group of [[], [{ wave: "0" }], [1], [["g"]]]) {
      expect(errorOf(() => raw({ signal: [group] }))).toEqual({ code: "E_INPUT", message: "signal[0] is a group, and its first item must be the name of the group" });
    }
  });

  test("a key of a signal with the wrong type rejects with the signal and the key", () => {
    expect(errorOf(() => raw({ signal: [{ name: 1 }] }))).toEqual({ code: "E_INPUT", message: "signal[0]: name must be a text" });
    expect(errorOf(() => raw({ signal: [{ name: "s", wave: 1 }] }))).toEqual({ code: "E_INPUT", message: 'signal "s" at signal[0]: wave must be a text' });
    expect(errorOf(() => raw({ signal: [{ name: "s", data: 1 }] })).message).toBe('signal "s" at signal[0]: data must be a text or a list of texts and numbers');
    expect(errorOf(() => raw({ signal: [{ name: "s", data: {} }] })).code).toBe("E_INPUT");
    expect(errorOf(() => raw({ signal: [{ name: "s", data: ["a", null] }] })).message).toBe('signal "s" at signal[0]: data[1] must be a text or a number');
    expect(errorOf(() => raw({ signal: [{ name: "s", data: [true] }] })).message).toBe('signal "s" at signal[0]: data[0] must be a text or a number');
    expect(errorOf(() => raw({ signal: [{ name: "s", data: [["a"]] }] })).code).toBe("E_INPUT");
  });

  test("a period outside its range rejects", () => {
    const message = 'signal "s" at signal[0]: period must be a number above 0 and not more than 64';
    for (const period of ["0", "-1", "64.5", '"2"', "null", "1e999", "true"]) {
      expect(errorOf(() => readWaveJson(`{"signal":[{"name":"s","period":${period}}]}`))).toEqual({ code: "E_INPUT", message });
    }
    expect(first({ signal: [{ period: 64 }] }).period).toBe(64);
    expect(first({ signal: [{ period: 0.01 }] }).period).toBe(0.01);
  });

  test("a phase outside its range rejects", () => {
    const message = 'signal "s" at signal[0]: phase must be a number from -1024 to 1024';
    for (const phase of ["1025", "-1024.5", '"1"', "null", "1e999", "-1e999"]) {
      expect(errorOf(() => readWaveJson(`{"signal":[{"name":"s","phase":${phase}}]}`))).toEqual({ code: "E_INPUT", message });
    }
    expect(first({ signal: [{ phase: 1024 }] }).phase).toBe(1024);
    expect(first({ signal: [{ phase: -1024 }] }).phase).toBe(-1024);
  });
});

describe("readWaveJson: limits with E_LIMIT", () => {
  test("the limits have the values of the design", () => {
    expect([MAX_GROUP_DEPTH, MAX_ROWS, MAX_WAVE_CHARS, MAX_TOTAL_CELLS, MAX_COLUMNS, MAX_TEXT_CHARS]).toEqual([8, 256, 1024, 32768, 4096, 256]);
  });

  test("a JSON text that nests deeper than MAX_NESTING rejects before the parser", () => {
    const deep = (levels: number): string => '{"signal":' + "[".repeat(levels - 1) + "]".repeat(levels - 1) + "}";
    expect(errorOf(() => readWaveJson(deep(MAX_NESTING + 1)))).toEqual({ code: "E_LIMIT", message: `the WaveJSON source nests deeper than ${MAX_NESTING} levels` });
    expect(errorOf(() => readWaveJson(deep(MAX_NESTING))).code).toBe("E_INPUT");
    expect(errorOf(() => readWaveJson("[".repeat(100000))).code).toBe("E_LIMIT");
    expect(errorOf(() => readWaveJson("{".repeat(MAX_NESTING + 1))).code).toBe("E_LIMIT");
  });

  test("a bracket in a JSON string adds no level, also after an escaped quote", () => {
    const text = "[{".repeat(300) + '\\"' + "[".repeat(300) + "\\\\";
    const out = noError(() => readWaveJson(`{"signal":[{"zz":"${text}"}]}`));
    expect(out.rows.length).toBe(1);
  });

  test("a closed bracket lowers the level, so a long flat list passes", () => {
    const rows = Array.from({ length: 200 }, () => ["g"]);
    expect(read({ signal: rows }).rows.length).toBe(200);
    expect(read({ signal: [], lists: Array.from({ length: 300 }, () => []) }).warnings.length).toBe(1);
    expect(read({ signal: [], objects: Array.from({ length: 300 }, () => ({})) }).warnings.length).toBe(1);
  });

  test("groups deeper than 8 levels reject, and 8 levels pass", () => {
    const nest = (levels: number): unknown => (levels === 0 ? { wave: "0" } : ["g", nest(levels - 1)]);
    expect(read({ signal: [nest(MAX_GROUP_DEPTH)] }).groupDepth).toBe(8);
    expect(errorOf(() => raw({ signal: [nest(MAX_GROUP_DEPTH + 1)] }))).toEqual({ code: "E_LIMIT", message: "the groups of the wavedrom source nest deeper than 8 levels" });
  });

  test("more than 256 rows reject, and a group counts as a row", () => {
    const rows = (count: number): unknown[] => Array.from({ length: count }, () => ({}));
    expect(read({ signal: rows(MAX_ROWS) }).rows.length).toBe(256);
    const message = "the wavedrom source has more than 256 rows";
    expect(errorOf(() => raw({ signal: rows(MAX_ROWS + 1) }))).toEqual({ code: "E_LIMIT", message });
    expect(errorOf(() => raw({ signal: [["g", ...rows(MAX_ROWS)]] }))).toEqual({ code: "E_LIMIT", message });
    expect((read({ signal: [["g", ...rows(MAX_ROWS - 1)]] }).rows[0] as GroupRow).rows.length).toBe(255);
  });

  test("a wave of more than 1024 characters rejects before its characters are read", () => {
    expect(first({ signal: [{ wave: "0".repeat(MAX_WAVE_CHARS) }] }).cells).toBe(1024);
    expect(errorOf(() => raw({ signal: [{ name: "w", wave: "?".repeat(MAX_WAVE_CHARS + 1) }] }))).toEqual({
      code: "E_LIMIT",
      message: 'signal "w" at signal[0]: wave has more than 1024 characters',
    });
  });

  test("more than 32768 cells in all waves reject", () => {
    const rows = (count: number, last: string): unknown[] => [...Array.from({ length: count }, () => ({ wave: "0".repeat(1024) })), { wave: last }];
    expect(read({ signal: rows(32, "") }).rows.length).toBe(33);
    expect(errorOf(() => raw({ signal: rows(32, "0") }))).toEqual({ code: "E_LIMIT", message: "the waves of the wavedrom source have more than 32768 cells" });
  });

  test("a row wider than 4096 columns rejects", () => {
    expect(read({ signal: [{ wave: "0".repeat(1024), period: 4 }] }).columns).toBe(4096);
    expect(read({ signal: [{ wave: "0".repeat(64), period: 64 }] }).columns).toBe(4096);
    const message = 'signal "" at signal[0]: the row is wider than 4096 columns';
    expect(errorOf(() => raw({ signal: [{ wave: "0".repeat(1024), period: 4, phase: -1 }] }))).toEqual({ code: "E_LIMIT", message });
    expect(errorOf(() => raw({ signal: [{ wave: "0".repeat(65), period: 64 }] }))).toEqual({ code: "E_LIMIT", message });
  });

  test("a name or a label of more than 256 characters rejects", () => {
    const long = "n".repeat(MAX_TEXT_CHARS + 1);
    expect(first({ signal: [{ name: "n".repeat(MAX_TEXT_CHARS) }] }).name.length).toBe(256);
    expect(errorOf(() => raw({ signal: [{ name: long }] }))).toEqual({ code: "E_LIMIT", message: "signal[0]: name has more than 256 characters" });
    expect(errorOf(() => raw({ signal: [[long]] }))).toEqual({ code: "E_LIMIT", message: "signal[0]: the name of the group has more than 256 characters" });
    expect((read({ signal: [["n".repeat(MAX_TEXT_CHARS)]] }).rows[0] as GroupRow).name.length).toBe(256);
    expect(errorOf(() => raw({ signal: [{ wave: "=", data: ["a", long] }] }))).toEqual({ code: "E_LIMIT", message: 'signal "" at signal[0]: data[1] has more than 256 characters' });
    expect(first({ signal: [{ wave: "=", data: ["n".repeat(MAX_TEXT_CHARS)] }] }).runs[0]?.label?.length).toBe(256);
  });

  test("a data list of more than 1024 labels rejects", () => {
    expect(errorOf(() => raw({ signal: [{ data: Array.from({ length: MAX_WAVE_CHARS + 1 }, () => 1) }] }))).toEqual({
      code: "E_LIMIT",
      message: 'signal "" at signal[0]: data has more than 1024 labels',
    });
    expect(read({ signal: [{ data: Array.from({ length: MAX_WAVE_CHARS }, () => 1) }] }).warnings.length).toBe(1);
    expect(errorOf(() => raw({ signal: [{ data: "a ".repeat(MAX_WAVE_CHARS + 1) }] })).code).toBe("E_LIMIT");
  });
});

import { describe, expect, test } from "bun:test";
import { EDGE_SHAPES, MAX_EDGES, MAX_EVERY, MAX_HSCALE, MAX_NOTE_CHARS, MAX_TICK } from "../../src/wavedrom/annotations.ts";
import { readWaveJson, type SignalRow, type WaveDiagram } from "../../src/wavedrom/reader.ts";

/** Reads a diagram from a value. An error goes to the caller. */
const raw = (value: unknown): WaveDiagram => readWaveJson(JSON.stringify(value));

/** Reads a diagram from a value that the reader must accept. A thrown error fails an assertion with its message. */
function read(value: unknown): WaveDiagram {
  let result: WaveDiagram | undefined;
  let message = "no error";
  try {
    result = raw(value);
  } catch (error) {
    message = (error as Error).message;
  }
  expect(message).toBe("no error");
  return result as WaveDiagram;
}

/** The error of a read, as its code and its message. */
function fault(value: unknown): { code?: string; message: string } {
  try {
    raw(value);
  } catch (error) {
    const e = error as { code?: string; message: string };
    return { code: e.code, message: e.message };
  }
  return { message: "no error" };
}

const input = (message: string) => ({ code: "E_INPUT", message });
const limit = (message: string) => ({ code: "E_LIMIT", message });
/** Two signals with the nodes a, B and c. */
const TWO = [
  { name: "x", wave: "01..", node: ".a.B" },
  { name: "y", wave: "0.1.", node: "..c" },
];

describe("the limits of the annotations", () => {
  test("the limits have the values of the design", () => {
    expect({ MAX_EDGES, MAX_NOTE_CHARS, MAX_HSCALE, MAX_TICK, MAX_EVERY }).toEqual({
      MAX_EDGES: 256,
      MAX_NOTE_CHARS: 256,
      MAX_HSCALE: 8,
      MAX_TICK: 1000000,
      MAX_EVERY: 4096,
    });
  });

  test("the list of the shapes is the list of the design", () => {
    expect([...EDGE_SHAPES]).toEqual([
      "-", "->", "<-", "<->",
      "~", "~>", "<~", "<~>",
      "-~", "-~>", "<-~", "<-~>",
      "~-", "~->", "<~-", "<~->",
      "-|", "-|>", "<-|", "<-|>",
      "|-", "|->", "<|-", "<|->",
      "-|-", "-|->", "<-|-", "<-|->",
    ]);
  });
});

describe("readWaveJson: the key node of a signal", () => {
  test("each character other than the point gives a node at its cell, and a lower-case letter is hidden", () => {
    const out = read({ signal: TWO });
    expect((out.rows[0] as SignalRow).nodes).toEqual([
      { name: "a", cell: 1, label: false },
      { name: "B", cell: 3, label: true },
    ]);
    expect((out.rows[1] as SignalRow).nodes).toEqual([{ name: "c", cell: 2, label: false }]);
    expect(out.warnings).toEqual([]);
  });

  test("a digit and the letters A and Z draw their label, and the letters a and z do not", () => {
    const nodes = (read({ signal: [{ wave: "0.....", node: "09AZaz" }] }).rows[0] as SignalRow).nodes ?? [];
    expect(nodes.map((n) => `${n.name}${n.label ? "+" : "-"}`)).toEqual(["0+", "9+", "A+", "Z+", "a-", "z-"]);
  });

  test("a signal with no node key, and a node text of points only, have no node list", () => {
    expect((read({ signal: [{ wave: "01" }] }).rows[0] as SignalRow).nodes).toBeUndefined();
    expect((read({ signal: [{ wave: "01", node: ".." }] }).rows[0] as SignalRow).nodes).toBeUndefined();
  });

  test("a node text can have one character more than the wave, and no more", () => {
    expect((read({ signal: [{ wave: "01", node: "..e" }] }).rows[0] as SignalRow).nodes).toEqual([{ name: "e", cell: 2, label: false }]);
    expect(fault({ signal: [{ name: "s", wave: "01", node: "...." }] })).toEqual(input('signal "s" at signal[0]: node has more characters than the wave has cells plus 1'));
    expect(fault({ signal: [{ wave: "01", node: "a..." }] }).code).toBe("E_INPUT");
  });

  test("a node that is not a text rejects", () => {
    expect(fault({ signal: [{ name: "s", wave: "01", node: 5 }] })).toEqual(input('signal "s" at signal[0]: node must be a text'));
    expect(fault({ signal: [{ wave: "01", node: ["a"] }] }).message).toBe('signal "" at signal[0]: node must be a text');
  });

  test("a character that is not a point, a letter or a digit rejects with its position", () => {
    const message = (char: string) => `signal "s" at signal[0]: the node character ${JSON.stringify(char)} at position 2 must be a point, a letter or a digit`;
    for (const char of ["#", " ", "-", "<", "/", ":", "@", "[", "`", "{", "é"]) {
      expect(fault({ signal: [{ name: "s", wave: "01.", node: `.${char}` }] })).toEqual(input(message(char)));
    }
  });

  test("the same name two times rejects with the two signals and the two positions", () => {
    expect(fault({ signal: [{ name: "x", wave: "0...", node: "a..a" }] })).toEqual(
      input('signal "x" at signal[0]: the node "a" at position 4 has the name of the node at position 1 of signal "x" at signal[0]'),
    );
    expect(fault({ signal: [{ name: "x", wave: "0..", node: ".q" }, ["g", { name: "y", wave: "0..", node: "..q" }]] })).toEqual(
      input('signal "y" at signal[1][1]: the node "q" at position 3 has the name of the node at position 2 of signal "x" at signal[0]'),
    );
  });

  test("an upper-case letter and its lower-case letter are two names", () => {
    expect((read({ signal: [{ wave: "0.", node: "aA" }] }).rows[0] as SignalRow).nodes?.length).toBe(2);
  });

  test("a node before the first column rejects, and a node on the first column does not", () => {
    expect(fault({ signal: [{ name: "s", wave: "0...", node: "a", phase: 0.5 }] })).toEqual(input('signal "s" at signal[0]: the node "a" at position 1 is before the first column'));
    expect((read({ signal: [{ wave: "0...", node: ".a", phase: 1 }] }).rows[0] as SignalRow).nodes).toEqual([{ name: "a", cell: 1, label: false }]);
    expect((read({ signal: [{ wave: "0...", node: ".a", phase: 1, period: 2 }] }).rows[0] as SignalRow).nodes?.length).toBe(1);
    expect(fault({ signal: [{ wave: "0...", node: ".a", phase: 1.5 }] }).code).toBe("E_INPUT");
    expect((read({ signal: [{ wave: "0...", node: "a", phase: -3 }] }).rows[0] as SignalRow).nodes?.length).toBe(1);
    // Cell 2 of period 0.25 starts at column 0.5, which is before a phase of 1.
    expect(fault({ signal: [{ wave: "0...", node: "..a", period: 0.25, phase: 1 }] }).code).toBe("E_INPUT");
    // 3 * 0.3 - 0.9 is a small number below 0 in floating point. The node is on the first column.
    expect(3 * 0.3 - 0.9).toBeLessThan(0);
    expect((read({ signal: [{ wave: "0...", node: "...a", period: 0.3, phase: 0.9 }] }).rows[0] as SignalRow).nodes?.length).toBe(1);
  });

  test("a source can use each of the 62 names one time", () => {
    const names = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    const nodes = (read({ signal: [{ wave: "0" + ".".repeat(61), node: names }] }).rows[0] as SignalRow).nodes ?? [];
    expect(nodes.length).toBe(62);
    expect(nodes.filter((n) => n.label).length).toBe(36);
  });
});

describe("readWaveJson: the key edge", () => {
  const edges = (...edge: unknown[]) => read({ signal: TWO, edge }).edges;

  test("an edge gives its two nodes, its line, its arrowheads and its label", () => {
    expect(edges("a~>c time")).toEqual([{ from: "a", to: "c", line: "curve", startArrow: false, endArrow: true, label: "time" }]);
    expect(edges("a-|->B setup time")).toEqual([{ from: "a", to: "B", line: "stepMiddle", startArrow: false, endArrow: true, label: "setup time" }]);
    expect(edges("c<->a")).toEqual([{ from: "c", to: "a", line: "line", startArrow: true, endArrow: true, label: "" }]);
    expect(edges("a-c")).toEqual([{ from: "a", to: "c", line: "line", startArrow: false, endArrow: false, label: "" }]);
  });

  test("each shape of the list gives its line and its arrowheads", () => {
    const lines: Record<string, string> = { "-": "line", "~": "curve", "-~": "lineCurve", "~-": "curveLine", "-|": "stepEnd", "|-": "stepStart", "-|-": "stepMiddle" };
    for (const shape of EDGE_SHAPES) {
      const start = shape.startsWith("<");
      const end = shape.endsWith(">");
      const base = shape.slice(start ? 1 : 0, end ? -1 : undefined);
      expect(edges(`a${shape}c`)).toEqual([{ from: "a", to: "c", line: lines[base] as never, startArrow: start, endArrow: end, label: "" }]);
    }
    expect(EDGE_SHAPES.length).toBe(28);
  });

  test("the label is the text after the first blank, with no blank at its ends", () => {
    expect(edges("a-c  two  words ")?.[0]?.label).toBe("two  words");
    expect(edges("a-c ")?.[0]?.label).toBe("");
    expect(edges("a-c <b> & 'x'")?.[0]?.label).toBe("<b> & 'x'");
  });

  test("a source with no edge key, and an empty edge list, have no edges", () => {
    expect(read({ signal: TWO }).edges).toBeUndefined();
    expect(read({ signal: TWO, edge: [] }).edges).toBeUndefined();
    expect(read({ signal: TWO, edge: [] }).warnings).toEqual([]);
  });

  test("an edge value that is not a list rejects", () => {
    expect(fault({ signal: TWO, edge: "a-c" })).toEqual(input("the key edge of the wavedrom source must be a list of texts"));
    expect(fault({ signal: TWO, edge: { a: 1 } }).message).toBe("the key edge of the wavedrom source must be a list of texts");
  });

  test("an edge that is not a text rejects with its index", () => {
    expect(fault({ signal: TWO, edge: ["a-c", 7] })).toEqual(input("edge[1] must be a text"));
  });

  test("an edge with less than 3 characters before the blank rejects with its index", () => {
    const message = "edge[0] must have the form <from><shape><to>, then optionally a blank and a label";
    expect(fault({ signal: TWO, edge: ["ac"] })).toEqual(input(message));
    expect(fault({ signal: TWO, edge: ["ac a-c"] }).message).toBe(message);
    expect(fault({ signal: TWO, edge: [""] }).message).toBe(message);
    expect(fault({ signal: TWO, edge: [" a-c"] }).message).toBe(message);
  });

  test("a shape outside the list rejects with the index and the shape", () => {
    expect(fault({ signal: TWO, edge: ["a-c", "a=>c x"] })).toEqual(input('edge[1]: unknown shape "=>"'));
    expect(fault({ signal: TWO, edge: ["a+c"] }).message).toBe('edge[0]: unknown shape "+"');
    expect(fault({ signal: TWO, edge: ["a-->c"] }).message).toBe('edge[0]: unknown shape "-->"');
    expect(fault({ signal: TWO, edge: ["a>-c"] }).message).toBe('edge[0]: unknown shape ">-"');
    // The name of a property of each object is not a shape.
    expect(fault({ signal: TWO, edge: ["atoStringc"] }).message).toBe('edge[0]: unknown shape "toString"');
  });

  test("a node that no signal declares rejects with the index and the node", () => {
    expect(fault({ signal: TWO, edge: ["a-c", "a-c", "q->c"] })).toEqual(input('edge[2] names the node "q", and no signal declares it'));
    expect(fault({ signal: TWO, edge: ["a->Q late"] })).toEqual(input('edge[0] names the node "Q", and no signal declares it'));
    expect(fault({ signal: [{ wave: "0" }], edge: ["a-b"] }).message).toBe('edge[0] names the node "a", and no signal declares it');
  });

  test("an edge from a node to the same node rejects", () => {
    expect(fault({ signal: TWO, edge: ["a-a"] })).toEqual(input('edge[0] goes from the node "a" to the same node'));
  });

  test("the edges have a limit of their count", () => {
    expect(read({ signal: TWO, edge: Array.from({ length: MAX_EDGES }, () => "a-c") }).edges?.length).toBe(MAX_EDGES);
    expect(fault({ signal: TWO, edge: Array.from({ length: MAX_EDGES + 1 }, () => "a-c") })).toEqual(limit("the wavedrom source has more than 256 edges"));
  });

  test("an edge text has a limit of its length, checked before its form", () => {
    expect(read({ signal: TWO, edge: ["a-c " + "x".repeat(MAX_NOTE_CHARS - 4)] }).edges?.[0]?.label.length).toBe(252);
    expect(fault({ signal: TWO, edge: ["a-c", "a=c " + "x".repeat(MAX_NOTE_CHARS - 3)] })).toEqual(limit("edge[1] has more than 256 characters"));
  });
});

describe("readWaveJson: the keys head and foot", () => {
  test("a head and a foot give their text, their numbers and the default of every", () => {
    const out = read({ signal: TWO, head: { text: "Title", tick: 0 }, foot: { text: "Caption", tock: 5, every: 2 } });
    expect(out.head).toEqual({ text: "Title", tick: 0, every: 1 });
    expect(out.foot).toEqual({ text: "Caption", tock: 5, every: 2 });
    expect(out.warnings).toEqual([]);
  });

  test("an empty object gives an empty text, and a source with no key gives no caption", () => {
    expect(read({ signal: TWO, head: {} }).head).toEqual({ text: "", every: 1 });
    expect(read({ signal: TWO, head: {} }).foot).toBeUndefined();
    expect(read({ signal: TWO, foot: {} }).head).toBeUndefined();
    expect(read({ signal: TWO, head: {} }).warnings).toEqual([]);
  });

  test("a value that is not an object rejects and names its key", () => {
    expect(fault({ signal: TWO, head: "Title" })).toEqual(input("the key head of the wavedrom source must be an object"));
    expect(fault({ signal: TWO, foot: ["x"] })).toEqual(input("the key foot of the wavedrom source must be an object"));
    expect(fault({ signal: TWO, foot: null }).message).toBe("the key foot of the wavedrom source must be an object");
  });

  test("a text that is a JsonML array rejects with E_UNSUPPORTED", () => {
    expect(fault({ signal: TWO, head: { text: ["tspan", { class: "h1" }, "Title"] } })).toEqual({
      code: "E_UNSUPPORTED",
      message: "head.text is a JsonML array; the reader reads only plain text",
    });
    expect(fault({ signal: TWO, foot: { text: [] } })).toEqual({ code: "E_UNSUPPORTED", message: "foot.text is a JsonML array; the reader reads only plain text" });
  });

  test("a text of any other type rejects with E_INPUT", () => {
    expect(fault({ signal: TWO, head: { text: 5 } })).toEqual(input("head.text must be a plain text"));
    expect(fault({ signal: TWO, foot: { text: { a: 1 } } })).toEqual(input("foot.text must be a plain text"));
  });

  test("a text has a limit of its length", () => {
    expect(read({ signal: TWO, head: { text: "x".repeat(MAX_NOTE_CHARS) } }).head?.text.length).toBe(256);
    expect(fault({ signal: TWO, head: { text: "x".repeat(MAX_NOTE_CHARS + 1) } })).toEqual(limit("head.text has more than 256 characters"));
    expect(fault({ signal: TWO, foot: { text: "x".repeat(MAX_NOTE_CHARS + 1) } })).toEqual(limit("foot.text has more than 256 characters"));
  });

  test("tick and tock are whole numbers in their range", () => {
    expect(read({ signal: TWO, head: { tick: -MAX_TICK, tock: MAX_TICK } }).head).toEqual({ text: "", tick: -1000000, tock: 1000000, every: 1 });
    const message = (key: string) => `${key} must be a whole number from -1000000 to 1000000`;
    expect(fault({ signal: TWO, head: { tick: 0.5 } })).toEqual(input(message("head.tick")));
    expect(fault({ signal: TWO, head: { tick: "0" } })).toEqual(input(message("head.tick")));
    expect(fault({ signal: TWO, head: { tick: MAX_TICK + 1 } })).toEqual(input(message("head.tick")));
    expect(fault({ signal: TWO, head: { tick: -MAX_TICK - 1 } })).toEqual(input(message("head.tick")));
    expect(fault({ signal: TWO, foot: { tock: null } })).toEqual(input(message("foot.tock")));
    expect(fault({ signal: TWO, foot: { tock: true } })).toEqual(input(message("foot.tock")));
  });

  test("every is a whole number from 1 to its limit", () => {
    expect(read({ signal: TWO, head: { every: 1 } }).head?.every).toBe(1);
    expect(read({ signal: TWO, head: { every: MAX_EVERY } }).head?.every).toBe(4096);
    const message = "head.every must be a whole number from 1 to 4096";
    expect(fault({ signal: TWO, head: { every: 0 } })).toEqual(input(message));
    expect(fault({ signal: TWO, head: { every: 1.5 } })).toEqual(input(message));
    expect(fault({ signal: TWO, head: { every: MAX_EVERY + 1 } })).toEqual(input(message));
    expect(fault({ signal: TWO, head: { every: "2" } })).toEqual(input(message));
    expect(fault({ signal: TWO, foot: { every: -1 } })).toEqual(input("foot.every must be a whole number from 1 to 4096"));
  });

  test("a key that the reader does not know gives a warning", () => {
    expect(read({ signal: TWO, head: { text: "t", zebra: 1 }, foot: { tspan: 2 } }).warnings).toEqual([
      "the diagram ignores the key zebra of head",
      "the diagram ignores the key tspan of foot",
    ]);
  });
});

describe("readWaveJson: the key config", () => {
  test("hscale is a whole number from 1 to its limit", () => {
    expect(read({ signal: TWO, config: { hscale: 1 } }).hscale).toBe(1);
    expect(read({ signal: TWO, config: { hscale: MAX_HSCALE } }).hscale).toBe(8);
    const message = "config.hscale must be a whole number from 1 to 8";
    expect(fault({ signal: TWO, config: { hscale: 0 } })).toEqual(input(message));
    expect(fault({ signal: TWO, config: { hscale: MAX_HSCALE + 1 } })).toEqual(input(message));
    expect(fault({ signal: TWO, config: { hscale: 1.5 } })).toEqual(input(message));
    expect(fault({ signal: TWO, config: { hscale: "2" } })).toEqual(input(message));
  });

  test("a config with no hscale, and a source with no config, have no scale", () => {
    expect(read({ signal: TWO, config: {} }).hscale).toBeUndefined();
    expect(read({ signal: TWO }).hscale).toBeUndefined();
  });

  test("skin and each other key give a warning", () => {
    expect(read({ signal: TWO, config: { skin: "narrow", hscale: 2, marks: true } }).warnings).toEqual([
      "the diagram ignores the key skin of config",
      "the diagram ignores the key marks of config",
    ]);
  });

  test("a config that is not an object rejects", () => {
    expect(fault({ signal: TWO, config: 2 })).toEqual(input("the key config of the wavedrom source must be an object"));
    expect(fault({ signal: TWO, config: [] }).message).toBe("the key config of the wavedrom source must be an object");
  });
});

describe("readWaveJson: the sequence of the checks", () => {
  test("the warnings come in the sequence top-level keys, signals, head, foot, config", () => {
    const out = read({ zebra: 1, config: { skin: "x" }, foot: { a: 1 }, head: { b: 1 }, signal: [{ wave: "0", bad: 1 }] });
    expect(out.warnings).toEqual([
      "the diagram ignores the top-level key zebra",
      'signal "" at signal[0]: the diagram ignores the key bad',
      "the diagram ignores the key b of head",
      "the diagram ignores the key a of foot",
      "the diagram ignores the key skin of config",
    ]);
  });

  test("a fault of a signal comes before a fault of an edge, and an edge before the head", () => {
    expect(fault({ signal: [{ wave: "Q" }], edge: 5, head: 5 }).message).toContain("unknown wave character");
    expect(fault({ signal: TWO, edge: 5, head: 5 }).message).toContain("edge");
    expect(fault({ signal: TWO, head: 5, foot: 5, config: 5 }).message).toContain("head");
    expect(fault({ signal: TWO, foot: 5, config: 5 }).message).toContain("foot");
  });

  test("a source with none of the new keys has none of the new fields", () => {
    expect(Object.keys(read({ signal: [{ name: "a", wave: "01" }] })).sort()).toEqual(["columns", "groupDepth", "rows", "warnings"]);
    expect(Object.keys(read({ signal: [{ name: "a", wave: "01" }] }).rows[0] as SignalRow).sort()).toEqual(["cells", "name", "period", "phase", "runs", "type"]);
  });
});

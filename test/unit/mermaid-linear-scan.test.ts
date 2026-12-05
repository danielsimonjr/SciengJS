// Invariant I4: the native Mermaid parsers read each content line in linear time. Each line shape below made a regular
// expression try each way to split a run of blanks. The test counts the work in steps through src/scan-work.ts at two
// sizes 8 times apart, never in time. A parser that reads a shape with an uncounted expression fails on the floor.
import { describe, expect, test } from "bun:test";
import { prepare } from "../../src/mermaid/common.ts";
import { parseSequenceDiagram } from "../../src/mermaid/sequence.ts";
import { parseClassDiagram } from "../../src/mermaid/class.ts";
import { parseStateDiagram } from "../../src/mermaid/state.ts";
import { render } from "../../src/index.ts";
import { scanWork } from "../../src/scan-work.ts";

type Parse = (src: ReturnType<typeof prepare>) => unknown;

interface Shape {
  name: string;
  header: string;
  base: string;
  parse: Parse;
  line: (blanks: string) => string;
}

const sequence = { header: "sequenceDiagram", base: "Z->>Y: base", parse: parseSequenceDiagram as Parse };
const klass = { header: "classDiagram", base: "Z <|-- Y", parse: parseClassDiagram as Parse };
const state = { header: "stateDiagram-v2", base: "Z --> Y", parse: parseStateDiagram as Parse };

const SHAPES: Shape[] = [
  { name: "message, blanks after the arrow", ...sequence, line: (b) => `A->>${b}x` },
  { name: "message, blanks before an inner CR", ...sequence, line: (b) => `A->>B:${b}\rx` },
  { name: "note, blanks before an inner CR", ...sequence, line: (b) => `Note over A:${b}\rx` },
  { name: "participant, blanks before an inner CR", ...sequence, line: (b) => `participant A as${b}\rx` },
  { name: "block, blanks before an inner CR", ...sequence, line: (b) => `loop${b}\rx` },
  { name: "branch, blanks before an inner CR", ...sequence, line: (b) => `alt a\nelse${b} x\nend` },
  { name: "unsupported block, blanks before an inner CR", ...sequence, line: (b) => `opt${b}\rx` },
  { name: "block inside a skipped block, blanks before an inner CR", ...sequence, line: (b) => `opt\nloop${b}\rx\nend\nend` },
  { name: "class relation, blanks before an inner CR", ...klass, line: (b) => `A --> B :${b}\rx` },
  { name: "state transition, blanks before an inner CR", ...state, line: (b) => `A --> B :${b} x` },
];

/** The steps of one parse of the shape with `n` blanks. A rejection of the line still counts its steps. */
function steps(shape: Shape, n: number): number {
  const src = prepare(`${shape.header}\n${shape.line(" ".repeat(n))}\n${shape.base}\n`, { lenient: true });
  scanWork.characters = 0;
  try {
    shape.parse(src);
  } catch {
    // A strict rejection is fine here: the count is the subject.
  }
  return scanWork.characters;
}

describe("I4: each Mermaid line shape costs linear steps", () => {
  for (const shape of SHAPES) {
    test(shape.name, () => {
      const small = steps(shape, 2000);
      const large = steps(shape, 16000);
      // The reader reads each blank at least once, so the count is not empty.
      expect(small).toBeGreaterThanOrEqual(2000);
      expect(large).toBeGreaterThanOrEqual(16000);
      // Linear: 8 times the blanks cost not more than 8 times the steps, plus the fixed part of the line.
      expect(large).toBeLessThanOrEqual(8 * small + 64);
    });
  }
});

test("I4: a message line with 40000 blanks rejects with E_INPUT through the public render", async () => {
  // The quadratic expression needed about 5 s of worker time for this line. The limit of 3 s turns that into E_TIMEOUT.
  const source = `sequenceDiagram
A->>${" ".repeat(40000)}x
`;
  await expect(render({ type: "mermaid", format: "svg", source }, { timeoutMs: 3000 })).rejects.toMatchObject({ code: "E_INPUT" });
}, 20000);

/** Parses one line in lenient mode. Returns the model and true when the parser skipped the line with a warning. */
function lenient(header: string, parse: Parse, line: string): { model: unknown; skipped: boolean } {
  const src = prepare(`${header}\n${line}\n`, { lenient: true });
  const model = parse(src);
  return { model, skipped: src.warnings.length > 0 };
}

describe("I4: the readers keep the grammar of the old expressions", () => {
  const S = (line: string) => lenient("sequenceDiagram", parseSequenceDiagram as Parse, `${line}\nZ->>Y: base`);
  const C = (line: string) => lenient("classDiagram", parseClassDiagram as Parse, `${line}\nZ <|-- Y`);
  const T = (line: string) => lenient("stateDiagram-v2", parseStateDiagram as Parse, `${line}\nZ --> Y`);

  test("a rest with a line terminator does not match, as the `.` of an expression did not", () => {
    for (const end of ["\r", "\u2028", "\u2029"]) {
      expect(S(`A->>B: a${end}b`).skipped).toBe(true);
      expect(S(`Note over A: a${end}b`).skipped).toBe(true);
      expect(S(`participant A as a${end}b`).skipped).toBe(true);
      expect(S(`loop a${end}b\nend`).skipped).toBe(true);
      expect(C(`A --> B : a${end}b`).skipped).toBe(true);
      expect(T(`A --> B : a${end}b`).skipped).toBe(true);
    }
  });

  test("the lines of each reader parse as before", () => {
    const seq = S("participant A as Alpha one\nA-B->>+C-D:  hi there \nNote over A , C-D : n1\nloop  again\nC-D-->>-A:\nend") as { model: { participants: unknown[]; events: unknown[] }; skipped: boolean };
    expect(seq.skipped).toBe(true); // the message with no text
    expect(seq.model.participants).toEqual([
      { id: "A", label: "Alpha one", line: 2 },
      { id: "A-B", label: "A-B", line: 3 },
      { id: "C-D", label: "C-D", line: 3 },
      { id: "Z", label: "Z", line: 8 },
      { id: "Y", label: "Y", line: 8 },
    ]);
    expect(seq.model.events.slice(0, 3)).toEqual([
      { kind: "message", from: "A-B", to: "C-D", token: "->>", dashed: false, arrowhead: true, text: "hi there", activateTarget: true, deactivateSource: false, line: 3 },
      { kind: "note", position: "over", ids: ["A", "C-D"], text: "n1", line: 4 },
      { kind: "block", type: "loop", line: 5, branches: [{ label: "again", line: 5, events: [] }] },
    ]);
    expect(S("participant A as").skipped).toBe(true);
    expect(S("Note left of A, B: x").skipped).toBe(true);
    expect(S("Note over A:").skipped).toBe(true);
    expect(S("A->>+-B: x").skipped).toBe(true);
    expect(S("A--x->>B: x").skipped).toBe(true);
    expect(S("participant A asb").skipped).toBe(true);
    expect(S("Note over A, : x").skipped).toBe(true);
    expect(S("loopx\nend").skipped).toBe(true);
    expect(S("A->>+ B: t").skipped).toBe(false);
    expect(C("A-B --> C").skipped).toBe(true);

    const cls = C('A "1" --> "many" B : owns  ') as { model: { relations: { fromCardinality?: string; toCardinality?: string; label?: string; token: string }[] }; skipped: boolean };
    expect(cls.skipped).toBe(false);
    expect(cls.model.relations[0]).toMatchObject({ fromCardinality: "1", toCardinality: "many", label: "owns", token: "-->" });
    expect(C('A "1"--> B').skipped).toBe(true);
    expect(C("A -->B").skipped).toBe(true);
    expect(C("A\t--> B").skipped).toBe(true);
    expect(C("A --> B :").skipped).toBe(true);

    expect(T("A --> B :x").skipped).toBe(true);
    expect(T("A --> B: x").skipped).toBe(true);
    const st = T("[*]\t-->  A :  go") as { model: { transitions: unknown[] }; skipped: boolean };
    expect(st.skipped).toBe(false);
    expect(st.model.transitions[0]).toMatchObject({ from: "[*]", to: "A", label: "go" });
  });
});

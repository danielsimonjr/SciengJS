// The check of each stage: the reader of the stage runs on a source, with no render, and returns the faults as diagnostics.
// A reader that continues gives each fault of a source with two faults. A reader that stops gives the first fault only.
import { describe, expect, test } from "bun:test";
import { checkSource } from "../../src/check/stages.ts";
import type { Diagnostic } from "../../src/diagnostics.ts";

const LIMITS = { maxMathChars: 20000, maxChemChars: 2000, maxCadNodes: 10000, maxCadFacets: 2000000 };
const run = (type: Parameters<typeof checkSource>[0], source: string, limits = LIMITS): Promise<Diagnostic[]> => checkSource(type, source, limits);
const errors = (list: Diagnostic[]): Diagnostic[] => list.filter((d) => d.severity === "error");

describe("mermaid: the native readers continue after a fault", () => {
  test("a class diagram with two faults gives two diagnostics, each with its line and column", async () => {
    const out = await run("mermaid", "classDiagram\n  class A\n  ??? one\n  A <|-- B\n    !!! two\n");
    expect(out).toEqual([
      { code: "E_INPUT", severity: "error", message: 'line 3: a construct is outside the supported grammar: "??? one"', line: 3, column: 3 },
      { code: "E_INPUT", severity: "error", message: 'line 5: a construct is outside the supported grammar: "!!! two"', line: 5, column: 5 },
    ]);
  });

  test("a class body that no line closes is a fault after the faults of the lines", async () => {
    const out = await run("mermaid", "classDiagram\n??? one\nclass A {\n+x\n");
    expect(out.map((d) => [d.line, d.column, d.message])).toEqual([
      [2, 1, 'line 2: a construct is outside the supported grammar: "??? one"'],
      [3, 1, "line 3: the body of class A is not closed by a line with }"],
    ]);
  });

  test("a state diagram with two faults gives two diagnostics", async () => {
    const out = await run("mermaid", "stateDiagram-v2\n[*] --> [*]\nA --> B\nstate C {\n}\n");
    expect(out.map((d) => [d.code, d.line])).toEqual([["E_INPUT", 2], ["E_INPUT", 4]]);
    expect(out[0]!.message).toContain("a start marker cannot also be an end marker");
    expect(out[1]!.message).toContain("a composite state is outside the supported grammar");
  });

  test("a sequence diagram with two faults gives two diagnostics, and a block with no end is a third", async () => {
    const out = await run("mermaid", "sequenceDiagram\nA->>B: hi\nend\ndeactivate A\nloop again\nB->>A: yo\n");
    expect(out.map((d) => [d.code, d.line, d.column])).toEqual([["E_INPUT", 3, 1], ["E_INPUT", 4, 1], ["E_INPUT", 5, 1]]);
    expect(out[0]!.message).toContain("end has no open block");
    expect(out[1]!.message).toContain("A is not active");
    expect(out[2]!.message).toBe("line 5: the loop block is not closed by an end line");
  });

  test("each block with no end is a fault, in the order of the lines", async () => {
    const out = await run("mermaid", "sequenceDiagram\nloop a\nalt b\nA->>B: x\n");
    expect(out.map((d) => [d.line, d.message])).toEqual([
      [2, "line 2: the loop block is not closed by an end line"],
      [3, "line 3: the alt block is not closed by an end line"],
    ]);
  });

  test("a diagram with faults only gives the faults, and no diagnostic for the empty diagram", async () => {
    const out = await run("mermaid", "classDiagram\n???\n");
    expect(out.map((d) => d.line)).toEqual([2]);
  });

  test("an empty diagram with no other fault gives the diagnostic of the empty diagram", async () => {
    for (const [header, text] of [["classDiagram", "no class or relation"], ["stateDiagram-v2", "no state or transition"], ["sequenceDiagram", "no participant or message"]]) {
      const out = await run("mermaid", `${header}\n`);
      expect(out).toEqual([{ code: "E_INPUT", severity: "error", message: `line 1: the diagram holds ${text}`, line: 1, column: 1 }]);
    }
  });

  test("a good diagram gives no diagnostic", async () => {
    expect(await run("mermaid", "classDiagram\nclass A\nA <|-- B\n")).toEqual([]);
    expect(await run("mermaid", "stateDiagram-v2\n[*] --> A\nA --> [*]\n")).toEqual([]);
    expect(await run("mermaid", "sequenceDiagram\nA->>B: hi\n")).toEqual([]);
  });

  test("a warning of the reader is a W_STAGE diagnostic after the errors", async () => {
    const out = await run("mermaid", "sequenceDiagram\nA->>B: a\u0001b\n???\n");
    expect(out.map((d) => [d.code, d.severity, d.line])).toEqual([["E_INPUT", "error", 3], ["W_STAGE", "warning", 2]]);
  });

  test("a front matter and a directive are faults of the strict grammar, and the reader continues", async () => {
    const out = await run("mermaid", "---\ntitle: x\n---\n%%{init: {}}%%\nclassDiagram\nclass A\n");
    expect(out.map((d) => d.line)).toEqual([1, 4]);
  });

  test("a header that names no diagram is one fault", async () => {
    const out = await run("mermaid", "nothing here\nclass A\n");
    expect(out.map((d) => [d.code, d.line, d.column])).toEqual([["E_INPUT", 1, 1]]);
  });

  test("a Mermaid type of the browser stage has no check", async () => {
    const out = await run("mermaid", "flowchart LR\n  A --> B\n");
    expect(out).toEqual([{ code: "I_NO_CHECK", severity: "info", message: "the browser stage draws this Mermaid type; the engine has no check for it" }]);
  });

  test("a sequence diagram that nests too deep gives E_LIMIT after the faults before it", async () => {
    const out = await run("mermaid", "sequenceDiagram\n???\n" + "loop x\n".repeat(300));
    expect(out.map((d) => d.code)).toEqual(["E_INPUT", "E_LIMIT"]);
    expect(out[1]!.line).toBe(259);
  });
});

describe("plot: the reader continues after a fault of a key or a value", () => {
  test("a figure with three faults gives three diagnostics", async () => {
    const out = await run("plot", JSON.stringify({ data: [{ x: [1, 2], y: "no", bogus: 1 }], layout: { width: -5 } }));
    expect(out).toEqual([
      { code: "E_INPUT", severity: "error", message: "data[0].y must be an array of numbers" },
      { code: "E_INPUT", severity: "error", message: "unknown plot figure key data[0].bogus" },
      { code: "E_INPUT", severity: "error", message: "layout.width must be a number above zero" },
    ]);
  });

  test("a trace that is not an object, a child that is not an object and an unknown top key are faults", async () => {
    const out = await run("plot", JSON.stringify({ data: [7, { line: 3 }], layout: {}, extra: 1 }));
    expect(out.map((d) => d.message)).toEqual([
      "unknown plot figure key extra: a figure holds only data and layout",
      "data[0] must be an object",
      "data[1].line must be an object",
    ]);
  });

  test("a shape list with a fault in each of two shapes gives two diagnostics", async () => {
    const out = await run("plot", JSON.stringify({ data: [], layout: { shapes: [{ type: "oval" }, 4, { x0: "a" }] } }));
    expect(out.map((d) => d.message)).toEqual([
      "layout.shapes[0].type must be one of line, rect",
      "layout.shapes[1] must be an object",
      "layout.shapes[2].x0 must be a number",
    ]);
  });

  test("a shape list that is not an array is one fault, and the reader continues", async () => {
    const out = await run("plot", JSON.stringify({ data: [{ bogus: 1 }], layout: { shapes: 3, height: "tall" } }));
    expect(out.map((d) => d.message)).toEqual([
      "unknown plot figure key data[0].bogus",
      "layout.shapes must be an array of shape objects",
      "layout.height must be a number above zero",
    ]);
  });

  test("text that is not JSON gives one diagnostic", async () => {
    const out = await run("plot", "{ data: [");
    expect(out.length).toBe(1);
    expect(out[0]!.code).toBe("E_INPUT");
    expect(out[0]!.message).toStartWith("plot figure is not valid JSON text: ");
  });

  test("a figure with no data array, and a layout that is not an object, give one diagnostic each", async () => {
    expect((await run("plot", "[]")).map((d) => d.message)).toEqual(['plot figure must be an object with "data" and "layout" keys']);
    expect((await run("plot", "{}")).map((d) => d.message)).toEqual(['plot figure "data" must be an array of traces']);
    expect((await run("plot", '{"data":[],"layout":3}')).map((d) => d.message)).toEqual(['plot figure "layout" must be an object']);
  });

  test("a fault that only the plotter finds is a diagnostic when the reader finds none", async () => {
    const out = await run("plot", JSON.stringify({ data: [{ x: [1, 2], y: [1] }] }));
    expect(out).toEqual([{ code: "E_INPUT", severity: "error", message: "data[0].x and data[0].y must have the same length" }]);
  });

  test("a good figure gives no diagnostic", async () => {
    expect(await run("plot", JSON.stringify({ data: [{ x: [1, 2], y: [3, 4] }], layout: { title: { text: "t" } } }))).toEqual([]);
  });
});

describe("dot: the parser of Graphviz stops at the first fault", () => {
  test("a source with two syntax faults gives the first one, with its line", async () => {
    const out = await run("dot", "digraph {\n a -> b\n c -> -> d\n e -> -> f\n}");
    expect(out).toEqual([{ code: "E_INPUT", severity: "error", message: "syntax error in line 3 near '->'", line: 3 }]);
  });

  test("a good graph gives no diagnostic, and no message about a node position", async () => {
    expect(await run("dot", "digraph { a -> b; b -> c }")).toEqual([]);
  });

  test("a warning that only a layout gives is not found: the check runs no layout", async () => {
    expect(await run("dot", "digraph { a -> b [arrowhead=foo] }")).toEqual([]);
  });

  test("a warning that Graphviz gives with no layout is a W_STAGE diagnostic", async () => {
    const out = await run("dot", "digraph { a [color=zzzz] }");
    expect(out).toEqual([{ code: "W_STAGE", severity: "warning", message: "graphviz warning: zzzz is not a known color." }]);
  });

  test("an attribute that the stage removes is a warning with its line", async () => {
    const out = await run("dot", 'digraph {\n a [image="x.png"]\n}');
    expect(out.map((d) => [d.code, d.severity, d.line])).toEqual([["W_STAGE", "warning", 2]]);
    expect(out[0]!.message).toContain('image attribute "x.png" removed');
  });
});

describe("dmn: the XML reader and the mapper stop at the first fault", () => {
  const file = (body: string): string => `<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/">\n${body}\n</definitions>`;
  const table = (body: string): string => file(`<decision id="d"><decisionTable>${body}</decisionTable></decision>`);

  test("a fault of the XML reader is one E_INPUT with its line and column", async () => {
    const out = await run("dmn", file(`<decision name="&nbsp;"/><decision name="&nbsp;"/>`));
    expect(out.map((d) => [d.code, d.severity, d.line, d.column])).toEqual([["E_INPUT", "error", 2, 17]]);
    expect(out[0]!.message).toContain("the entity reference &nbsp; is not predefined");
  });

  test("an href that names no element is one E_INPUT with the position of its element", async () => {
    const out = await run("dmn", file(`<decision id="d"><informationRequirement>\n  <requiredInput href="#x"/></informationRequirement></decision>`));
    expect(out.map((d) => [d.code, d.line, d.column])).toEqual([["E_INPUT", 3, 3]]);
    expect(out[0]!.message).toBe(`line 3: the href "#x" of the requiredInput names no element of the file`);
  });

  test("the check reads each decision table, also a table that a render does not draw", async () => {
    const good = `<decision id="a"><decisionTable><output name="o"/></decisionTable></decision>`;
    const out = await run("dmn", file(`${good}\n<decision id="b"><decisionTable><output name="o"/>\n <rule/></decisionTable></decision>`));
    expect(out.map((d) => [d.code, d.line, d.column, d.message])).toEqual([["E_INPUT", 4, 2, "line 4: the rule has 0 output entries; the table has 1 outputs"]]);
  });

  test("a table over a limit is E_LIMIT, and a source that nests too deep is E_LIMIT", async () => {
    const out = await run("dmn", table(`<output name="o"/>${"<rule><outputEntry/></rule>".repeat(501)}`));
    expect(out.map((d) => [d.code, d.line])).toEqual([["E_LIMIT", 2]]);
    expect((await run("dmn", "<a>".repeat(300))).map((d) => d.code)).toEqual(["E_LIMIT"]);
  });

  test("a clean source gives no diagnostic, and a warning of the mapper is a warning", async () => {
    expect(await run("dmn", table(`<output name="o"/><rule><outputEntry><text>1 + 1</text></outputEntry></rule>`))).toEqual([]);
    const out = await run("dmn", file(`<decision id="d"/><textAnnotation/>`));
    expect(out.map((d) => [d.severity, d.line])).toEqual([["warning", 2]]);
  });
});

describe("graphml and gexf: the XML reader and the reader of the format stop at the first fault", () => {
  const graphml = (body: string): string => `<graphml xmlns="http://graphml.graphdrawing.org/xmlns">\n<graph edgedefault="directed">${body}</graph>\n</graphml>`;
  const gexf = (body: string): string => `<gexf xmlns="http://gexf.net/1.3">\n<graph>${body}</graph>\n</gexf>`;

  test("a fault of the XML reader is one E_INPUT with its line and column", async () => {
    const out = await run("graphml", graphml(`<node id="&nbsp;"/><node id="&nbsp;"/>`));
    expect(out.map((d) => [d.code, d.severity, d.line, d.column])).toEqual([["E_INPUT", "error", 2, 41]]);
    expect((await run("gexf", gexf(`<nodes><node id="a"/>`) + "<x")).map((d) => [d.code, d.line])).toEqual([["E_INPUT", 2]]);
  });

  test("an edge that names no node is one E_INPUT with the position of the edge", async () => {
    const one = await run("graphml", graphml(`<node id="a"/>\n  <edge source="a" target="b"/>`));
    expect(one.map((d) => [d.code, d.line, d.column])).toEqual([["E_INPUT", 3, 3]]);
    expect(one[0]!.message).toContain('the target "b" of the edge names no node');
    const two = await run("gexf", gexf(`<nodes><node id="a"/></nodes>\n<edges>\n <edge source="z" target="a"/></edges>`));
    expect(two.map((d) => [d.code, d.line, d.column])).toEqual([["E_INPUT", 4, 2]]);
  });

  test("a source over a limit is E_LIMIT: the nesting, the node count and the label length", async () => {
    expect((await run("graphml", "<a>".repeat(300))).map((d) => d.code)).toEqual(["E_LIMIT"]);
    const many = Array.from({ length: 2001 }, (_, i) => `<node id="n${i}"/>`).join("");
    expect((await run("graphml", graphml(many))).map((d) => d.code)).toEqual(["E_LIMIT"]);
    expect((await run("gexf", gexf(`<nodes>${many}</nodes>`))).map((d) => d.code)).toEqual(["E_LIMIT"]);
    const long = await run("gexf", gexf(`<nodes>\n<node id="a" label="${"x".repeat(257)}"/></nodes>`));
    expect(long.map((d) => [d.code, d.line])).toEqual([["E_LIMIT", 3]]);
  });

  test("a clean source gives no diagnostic, and a warning of the reader is a warning", async () => {
    expect(await run("graphml", graphml(`<node id="a"/>`))).toEqual([]);
    expect(await run("gexf", gexf(`<nodes><node id="a"/></nodes>`))).toEqual([]);
    const out = await run("graphml", graphml(`<node id="a"/><hyperedge/>`));
    expect(out.map((d) => [d.severity, d.line, d.message])).toEqual([["warning", 2, "line 2: the engine ignores each hyperedge (1 in the file)"]]);
  });
});

describe("bpmn: the XML reader and the mapper stop at the first fault", () => {
  const file = (body: string): string => `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL">\n<process>${body}</process>\n</definitions>`;

  test("a fault of the XML reader is one E_INPUT with its line and column", async () => {
    const out = await run("bpmn", file(`<task name="&nbsp;"/><task name="&nbsp;"/>`));
    expect(out.map((d) => [d.code, d.severity, d.line, d.column])).toEqual([["E_INPUT", "error", 2, 22]]);
    expect(out[0]!.message).toContain("the entity reference &nbsp; is not predefined");
  });

  test("a fault of the mapper is one E_INPUT with the position of its element", async () => {
    const out = await run("bpmn", file(`<task id="a"/>\n  <sequenceFlow sourceRef="a" targetRef="b"/>`));
    expect(out.map((d) => [d.code, d.line, d.column])).toEqual([["E_INPUT", 3, 3]]);
  });

  test("a source over a limit is E_LIMIT", async () => {
    expect((await run("bpmn", "<a>".repeat(300))).map((d) => d.code)).toEqual(["E_LIMIT"]);
  });

  test("a clean source gives no diagnostic, and a warning of the mapper is a warning", async () => {
    expect(await run("bpmn", file(`<task id="a"/>`))).toEqual([]);
    const out = await run("bpmn", file(`<task id="a"/><dataObject/>`));
    expect(out.map((d) => [d.severity, d.line])).toEqual([["warning", 2]]);
  });
});

describe("bpmn: the check reads the diagram positions of the file", () => {
  const NS = `xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"`;
  const file = (plane: string): string => `<definitions ${NS}>\n<process><task id="a"/><task id="b"/></process>\n<bpmndi:BPMNDiagram><bpmndi:BPMNPlane>${plane}</bpmndi:BPMNPlane></bpmndi:BPMNDiagram></definitions>`;
  const shape = (id: string, x: string): string => `<bpmndi:BPMNShape bpmnElement="${id}"><dc:Bounds x="${x}" y="0" width="10" height="10"/></bpmndi:BPMNShape>`;

  test("a bad number is one E_INPUT, and a number over the limit is one E_LIMIT, with the position of the element", async () => {
    const bad = await run("bpmn", file(shape("a", "1.2.3")));
    expect(bad.map((d) => [d.code, d.severity, d.line, d.column])).toEqual([["E_INPUT", "error", 3, 73]]);
    const large = await run("bpmn", file(shape("a", "0") + shape("b", "30000")));
    expect(large.map((d) => [d.code, d.severity, d.line, d.column])).toEqual([["E_LIMIT", "error", 3, 21]]);
  });

  test("a bad reference is one E_INPUT", async () => {
    const out = await run("bpmn", file(shape("zz", "0")));
    expect(out.map((d) => [d.code, d.line, d.column])).toEqual([["E_INPUT", 3, 39]]);
  });

  test("complete positions give no diagnostic, and positions that are not complete give one warning", async () => {
    expect(await run("bpmn", file(shape("a", "0") + shape("b", "50")))).toEqual([]);
    const out = await run("bpmn", file(shape("a", "0")));
    expect(out.map((d) => [d.severity, d.message])).toEqual([["warning", "the diagram of the file gives a position to 1 of 2 drawn elements; the graph stage sets the layout"]]);
  });
});

describe("sysml: the parser stops at the first fault", () => {
  test("a source with two faults gives the first one, with its line and column", async () => {
    const out = await run("sysml", "part def A {\n  attribute x : ;\n}\npart def B {\n  port ;\n}\n");
    expect(errors(out).length).toBe(1);
    expect(out[0]!.code).toBe("E_INPUT");
    expect(out[0]!.line).toBe(2);
    expect(typeof out[0]!.column).toBe("number");
  });

  test("a fault of the tokenizer has its position", async () => {
    const out = await run("sysml", "part def A { }\n  /* open");
    expect(out).toEqual([{ code: "E_INPUT", severity: "error", message: "line 2: the comment is not closed by */", line: 2, column: 3 }]);
  });

  test("a statement with an unknown keyword is a fault: the check reads the strict grammar", async () => {
    const out = await run("sysml", "part def A { }\nwidget W { }\n");
    expect(out.map((d) => [d.code, d.severity, d.line])).toEqual([["E_INPUT", "error", 2]]);
  });

  test("a good source gives no diagnostic", async () => {
    expect(await run("sysml", "part def A { attribute mass : Real; }\n")).toEqual([]);
  });

  test("a source that nests too deep gives E_LIMIT", async () => {
    const out = await run("sysml", "part def A " + "{ part p ".repeat(300) + "}".repeat(300));
    expect(out.map((d) => d.code)).toEqual(["E_LIMIT"]);
  });
});

describe("cad: the document check stops at the first fault", () => {
  test("a document with two faults gives the first one", async () => {
    const out = await run("cad", JSON.stringify({ version: 1, model: { type: "union", children: [{ type: "cube", size: [1, -1, 1] }, { type: "sphere", radius: -2 }] } }));
    expect(out.length).toBe(1);
    expect(out[0]!.code).toBe("E_INPUT");
    expect(out[0]!.message).toStartWith("model.children[0].size");
  });

  test("text that is not JSON gives one diagnostic", async () => {
    const out = await run("cad", "{");
    expect(out.map((d) => d.code)).toEqual(["E_INPUT"]);
    expect(out[0]!.message).toStartWith("the CAD document is not JSON: ");
  });

  test("a document over the node limit gives E_LIMIT", async () => {
    const doc = { version: 1, model: { type: "union", children: [{ type: "cube", size: [1, 1, 1] }, { type: "cube", size: [1, 1, 1] }] } };
    const out = await run("cad", JSON.stringify(doc), { ...LIMITS, maxCadNodes: 2 });
    expect(out).toEqual([{ code: "E_LIMIT", limit: "maxCadNodes", severity: "error", message: "the document has more than 2 nodes" }]);
  });

  test("a good document gives no diagnostic", async () => {
    expect(await run("cad", JSON.stringify({ version: 1, model: { type: "cube", size: [1, 2, 3] } }))).toEqual([]);
  });
});

describe("math: MathJax stops at the first fault", () => {
  test("a source with two faults gives the first one", async () => {
    const out = await run("math", "\\foo + \\frac{a}{b");
    expect(out).toEqual([{ code: "E_INPUT", severity: "error", message: "TeX input error: Undefined control sequence \\foo" }]);
  });

  test("a good formula gives no diagnostic", async () => {
    expect(await run("math", "\\frac{a}{b} + \\ce{H2O}")).toEqual([]);
  });

  test("a source over the character limit gives E_LIMIT", async () => {
    const out = await run("math", "x".repeat(11), { ...LIMITS, maxMathChars: 10 });
    expect(out.map((d) => d.code)).toEqual(["E_LIMIT"]);
    expect(out[0]!.message).toContain("maxMathChars");
  });

  test("the limit of the chemistry arguments applies", async () => {
    const out = await run("math", "\\ce{" + "H".repeat(30) + "}", { ...LIMITS, maxChemChars: 10 });
    expect(out.map((d) => d.code)).toEqual(["E_LIMIT"]);
    expect(out[0]!.message).toContain("maxChemChars");
  });

  test("a source that nests too deep gives E_LIMIT", async () => {
    const out = await run("math", "{".repeat(300) + "x" + "}".repeat(300));
    expect(out.map((d) => d.code)).toEqual(["E_LIMIT"]);
  });

  test("a package that the stage does not hold gives E_UNSUPPORTED", async () => {
    const out = await run("math", "\\require{physics} x");
    expect(out.map((d) => d.code)).toEqual(["E_UNSUPPORTED"]);
  });
});

describe("a stage with no check", () => {
  test("tikz, html, step, iges, brep, stl, glb, obj, 3mf, smiles and mol give one I_NO_CHECK diagnostic", async () => {
    for (const type of ["tikz", "html", "step", "iges", "brep", "stl", "glb", "obj", "3mf", "smiles", "mol"] as const) {
      const out = await run(type, "anything");
      expect(out).toEqual([{ code: "I_NO_CHECK", severity: "info", message: `the ${type} stage has no check; only a render finds a fault of this source` }]);
    }
  });
});

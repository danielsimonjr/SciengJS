import { describe, expect, test } from "bun:test";
import { rejection } from "../support/rejections.ts";
import { parseModelica } from "../../src/modelica/parse.ts";
import { MAX_MODELICA_EDGES, MAX_MODELICA_NODES, modelicaToGraph, readModelicaOptions, type ModelicaOptions } from "../../src/modelica/structure.ts";
import { modelicaToDot } from "../../src/modelica/dot.ts";
import { MAX_DRAWING_SIDE, placementFactor } from "../../src/modelica/layout.ts";

const options = (over: Record<string, unknown> = {}): ModelicaOptions => readModelicaOptions(over);
const view = (source: string, over: Record<string, unknown> = {}) => modelicaToGraph(parseModelica(source), options(over));
const dotOf = (source: string, over: Record<string, unknown> = {}) => modelicaToDot(view(source, over).graph, options(over).layout === "placement");

/** Asserts a rejection of a view with its code, its position and its message. */
function rejects(source: string, over: Record<string, unknown>, code: string, line: number | undefined, column: number | undefined, message: string): void {
  const err = rejection(() => view(source, over));
  expect([err.code, err.line, err.column, err.message]).toEqual([code, line, column, message]);
}

const CIRCUIT = `package Lab
  model Circuit "a test"
    Resistor r1(R = 10);
    Capacitor c[2] if useC "the caps";
    parameter Real k = 1;
  protected
    Ground g;
  equation
    connect(r1.p, c[1].n);
    connect(r1.n, g.p);
    connect(r1.p, g.p);
  end Circuit;
  model Empty end Empty;
end Lab;
`;

describe("modelica options", () => {
  test("the defaults are the connection view and the automatic layout", () => {
    expect(options()).toEqual({ className: undefined, view: "connections", layout: "auto" });
    expect(options({ class: undefined, view: undefined, layout: undefined })).toEqual({ className: undefined, view: "connections", layout: "auto" });
  });

  test("each option is read", () => {
    expect(options({ class: "A.B", view: "connections", layout: "placement" })).toEqual({ className: "A.B", view: "connections", layout: "placement" });
    expect(options({ view: "inheritance" }).view).toBe("inheritance");
    expect(options({ view: "package", layout: "auto" }).view).toBe("package");
  });

  test("a bad value and an unknown option reject", () => {
    const message = (over: Record<string, unknown>): string => {
      const err = rejection(() => options(over));
      expect(err.code).toBe("E_INPUT");
      return err.message;
    };
    expect(message({ class: 5 })).toBe("option class must be a string of 1 to 1024 characters");
    expect(message({ class: "" })).toBe("option class must be a string of 1 to 1024 characters");
    expect(message({ class: "a".repeat(1025) })).toBe("option class must be a string of 1 to 1024 characters");
    expect(options({ class: "a".repeat(1024) }).className).toHaveLength(1024);
    expect(message({ view: "bdd" })).toBe("option view must be connections, inheritance or package");
    expect(message({ layout: "neato" })).toBe("option layout must be auto or placement");
    expect(message({ root: "A" })).toBe("modelica takes no option root");
    expect(message({ view: "package", class: "A" })).toBe("the option class is only for the view connections");
    expect(message({ view: "inheritance", class: "A" })).toBe("the option class is only for the view connections");
    expect(message({ view: "inheritance", layout: "placement" })).toBe("the option layout: placement is only for the view connections");
    expect(message({ view: "package", layout: "placement" })).toBe("the option layout: placement is only for the view connections");
  });
});

describe("modelica connection view", () => {
  test("the graph has one node for each component and one edge for each connect", () => {
    const { graph, warnings } = view(CIRCUIT);
    expect(warnings).toEqual([]);
    expect(graph).toEqual({
      schema: "graph",
      version: 1,
      source: "modelica",
      name: "Lab.Circuit",
      diagram: "connections",
      directed: false,
      nodes: [
        { id: "r1", label: "r1 : Resistor", kind: "component", members: ["p", "n"], attributes: { type: "Resistor", modification: "(R = 10)" }, line: 3 },
        { id: "c", label: "c[2] : Capacitor", kind: "component", members: ["[1].n"], attributes: { type: "Capacitor", subscripts: "[2]", condition: "useC", description: "the caps" }, line: 4 },
        { id: "k", label: "k : Real", kind: "component", attributes: { type: "Real", prefixes: "parameter", modification: "= 1" }, line: 5 },
        { id: "g", label: "g : Ground", kind: "component", members: ["p"], attributes: { type: "Ground", protected: "true" }, line: 7 },
      ],
      edges: [
        { from: "r1", to: "c", kind: "connect", fromPort: "p", toPort: "[1].n", line: 9 },
        { from: "r1", to: "g", kind: "connect", fromPort: "n", toPort: "p", line: 10 },
        { from: "r1", to: "g", kind: "connect", fromPort: "p", toPort: "p", line: 11 },
      ],
      groups: [{ id: "Lab.Circuit", label: "Lab.Circuit", nodes: ["r1", "c", "k", "g"] }],
    });
  });

  test("the default class is the first one with a connect, else the first one with a component", () => {
    const source = "model A Real x; end A;\nmodel B Real y; equation connect(y, y); end B;\nmodel C Real z; equation connect(z, z); end C;";
    expect(view(source).graph.name).toBe("B");
    expect(view("package P model A end A; model B Real y; end B; model C Real z; end C; end P;").graph.name).toBe("P.B");
    rejects("package P model A end A; end P;", {}, "E_INPUT", undefined, undefined, "the source holds no class with a component");
  });

  test("the option class selects a class by its full name", () => {
    const source = "package P model A Real x; end A; model B Real y; end B; end P;\nmodel A Real z; end A;";
    expect(view(source, { class: "P.B" }).graph.nodes.map((n) => n.id)).toEqual(["y"]);
    expect(view(source, { class: "A" }).graph.nodes.map((n) => n.id)).toEqual(["z"]);
    rejects(source, { class: "B" }, "E_INPUT", undefined, undefined, "the option class: B names no class of the source");
    rejects(source, { class: "P" }, "E_INPUT", undefined, undefined, "the class P has no component to draw");
  });

  test("a connect in a frame has the attribute conditional", () => {
    const { graph } = view("model M A a;\nequation\n for i in 1:2 loop\n  connect(a.p[i], a.n[i]);\n end for;\n connect(a, a);\nend M;");
    expect(graph.edges).toEqual([
      { from: "a", to: "a", kind: "connect", fromPort: "p[i]", toPort: "n[i]", attributes: { conditional: "true" }, line: 4 },
      { from: "a", to: "a", kind: "connect", line: 6 },
    ]);
    expect(graph.nodes[0]!.members).toEqual(["p[i]", "n[i]"]);
  });

  test("an undeclared name of a class with a base is a node of the kind undeclared", () => {
    const { graph } = view("model M\n extends OnePort;\n A a;\nequation\n connect(p, a.p);\n connect(a.n, n.x);\n connect(p, n.x);\nend M;");
    expect(graph.nodes).toEqual([
      { id: "a", label: "a : A", kind: "component", members: ["p", "n"], attributes: { type: "A" }, line: 3 },
      { id: "p", label: "p", kind: "undeclared", line: 5 },
      { id: "n", label: "n", kind: "undeclared", members: ["x"], line: 6 },
    ]);
    expect(graph.groups[0]!.nodes).toEqual(["a", "p", "n"]);
  });

  test("a node with a readable placement has the position attributes", () => {
    const { graph } = view("model M A a annotation(Placement(transformation(extent = {{-10, 0}, {10, 30}}, origin = {0.5, 1})));\nend M;");
    expect(graph.nodes[0]!.attributes).toEqual({ type: "A", x: "0.5", y: "16", width: "20", height: "30" });
  });

  test("the node limit and the edge limit reject with E_LIMIT", () => {
    expect([MAX_MODELICA_NODES, MAX_MODELICA_EDGES]).toEqual([500, 1000]);
    const components = (n: number): string => Array.from({ length: n }, (_, i) => `A a${i};`).join(" ");
    expect(view(`model M ${components(500)} end M;`).graph.nodes).toHaveLength(500);
    rejects(`model M ${components(501)} end M;`, {}, "E_LIMIT", undefined, undefined, "the view has more than 500 nodes");
    const connects = (n: number): string => "connect(a, a); ".repeat(n);
    expect(view(`model M A a; equation ${connects(1000)} end M;`).graph.edges).toHaveLength(1000);
    rejects(`model M A a; equation ${connects(1001)} end M;`, {}, "E_LIMIT", undefined, undefined, "the view has more than 1000 edges");
  });
});

describe("modelica placement layout", () => {
  const at = (x: number, y: number): string => `annotation(Placement(transformation(extent = {{${x - 10}, ${y - 10}}, {${x + 10}, ${y + 10}}})))`;

  test("a component with no placement and no connect is not drawn, with one warning", () => {
    const source = `model M\n A a ${at(0, 0)};\n B b ${at(50, 0)};\n parameter Real k;\n parameter Real j;\nequation\n connect(a.p, b.p);\nend M;`;
    const { graph, warnings } = view(source, { layout: "placement" });
    expect(graph.nodes.map((n) => n.id)).toEqual(["a", "b"]);
    expect(graph.groups[0]!.nodes).toEqual(["a", "b"]);
    expect(warnings).toEqual(["the placement layout does not draw each component with no readable placement (2 in the class)"]);
    expect(view(source).graph.nodes.map((n) => n.id)).toEqual(["a", "b", "k", "j"]);
    expect(view(source).warnings).toEqual([]);
  });

  test("a model where each component has a placement gives no warning", () => {
    expect(view(`model M A a ${at(0, 0)}; end M;`, { layout: "placement" }).warnings).toEqual([]);
  });

  test("a connect to a component with no placement rejects at the component", () => {
    rejects(`model M\n A a ${at(0, 0)};\n B b;\nequation\n connect(a.p, b.p);\nend M;`, { layout: "placement" }, "E_INPUT", 3, 4, "line 3: the placement layout needs a readable placement of the component b, because a connect names it");
    rejects(`model M\n A a ${at(0, 0)};\n B b;\nequation\n connect(b.p, a.p);\nend M;`, { layout: "placement" }, "E_INPUT", 3, 4, "line 3: the placement layout needs a readable placement of the component b, because a connect names it");
  });

  test("a connect to an undeclared name rejects at the reference", () => {
    rejects(`model M\n extends B;\n A a ${at(0, 0)};\nequation\n connect(a.p, p);\nend M;`, { layout: "placement" }, "E_INPUT", 5, 15, "line 5: the placement layout has no position for p, because the class M does not declare it");
  });

  test("a class where no component has a placement rejects", () => {
    rejects("model M A a; end M;", { layout: "placement" }, "E_INPUT", undefined, undefined, "the class M has no component with a readable placement");
  });

  test("the DOT text pins each node at its scaled centre, with the y axis up", () => {
    const { dot, engine, warnings } = dotOf(`model M\n A a ${at(0, 0)};\n B b ${at(100, 50)};\nequation\n connect(a.p, b.p);\nend M;`, { layout: "placement" });
    expect(engine).toBe("neato");
    expect(warnings).toEqual([]);
    const pins = [...dot.matchAll(/pos="([-0-9.]+),([-0-9.]+)!"/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(pins).toHaveLength(2);
    expect(pins[0]).toEqual([0, 0]);
    expect(pins[1]![0]).toBeGreaterThan(0);
    expect(pins[1]![1]).toBeCloseTo(pins[1]![0]! / 2, 3);
    expect(dot).toContain('label="M";');
    expect(dot).not.toContain("cluster");
  });

  test("the DOT text of the placement layout has a node with its label only, and the ports at the ends of a line", () => {
    const { dot } = dotOf(`model M\n A a ${at(0, 0)};\n B b ${at(100, 50)};\n C c;\nequation\n connect(a.p, b.q);\n connect(a, b);\n if x then\n  connect(b.r, a);\n end if;\nend M;`, { layout: "placement" });
    expect(dot).toBe(
      [
        "graph modelica {",
        "  node [shape=record];",
        '  label="M";',
        "  labelloc=t;",
        "  overlap=true;",
        "  edge [fontsize=10];",
        '  n0 [label="{a : A}", pos="0,0!"];',
        '  n1 [label="{b : B}", pos="1.2222,0.6111!"];',
        '  n0 -- n1 [taillabel="p", headlabel="q"];',
        "  n0 -- n1;",
        '  n1 -- n0 [taillabel="r", style=dashed];',
        "}",
        "",
      ].join("\n"),
    );
  });

  test("the height of a node sets the factor of two nodes on one vertical line", () => {
    const { dot } = dotOf(`model M\n A a ${at(0, 0)};\n B b ${at(0, 50)};\nend M;`, { layout: "placement" });
    expect(dot).toContain('n1 [label="{b : B}", pos="0,0.8333!"];');
  });

  test("two components at one position give the overlap warning", () => {
    const { warnings } = dotOf(`model M\n A a ${at(0, 0)};\n B b ${at(0, 0)};\nend M;`, { layout: "placement" });
    expect(warnings).toEqual(["the placement layout shows components one on the other, because their positions are equal or too near"]);
  });
});

describe("modelica placement factor", () => {
  const box = (x: number, y: number, width = 100, height = 40) => ({ x, y, width, height });

  test("no box, one box and boxes at one position give the factor 1", () => {
    expect(placementFactor([])).toEqual({ factor: 1, overlap: false });
    expect(placementFactor([box(5, 5)])).toEqual({ factor: 1, overlap: false });
    expect(placementFactor([box(5, 5), box(5, 5)])).toEqual({ factor: 1, overlap: true });
  });

  test("the factor separates two boxes on the axis that needs the smaller factor", () => {
    expect(placementFactor([box(0, 0), box(10, 0)])).toEqual({ factor: 10, overlap: false });
    expect(placementFactor([box(0, 0), box(0, 10)])).toEqual({ factor: 4, overlap: false });
    expect(placementFactor([box(0, 0), box(10, 10)])).toEqual({ factor: 4, overlap: false });
    expect(placementFactor([box(0, 0), box(-10, 2)])).toEqual({ factor: 10, overlap: false });
    expect(placementFactor([box(0, 0, 100, 40), box(10, 0, 60, 20)])).toEqual({ factor: 8, overlap: false });
    expect(placementFactor([box(0, 0, 100, 40), box(0, -10, 60, 20)])).toEqual({ factor: 3, overlap: false });
  });

  test("boxes that are far apart give a factor below 1", () => {
    expect(placementFactor([box(0, 0), box(1000, 0)])).toEqual({ factor: 0.1, overlap: false });
  });

  test("the bound uses the distance of the outer centres, and not their values", () => {
    expect(placementFactor([box(1000, 0), box(1001, 0), box(2000, 0)])).toEqual({ factor: 20, overlap: true });
    expect(placementFactor([box(0, 1000), box(0, 1001), box(0, 2000)])).toEqual({ factor: 20, overlap: true });
    expect(placementFactor([box(-2000, 0), box(-1999, 0), box(-1000, 0)])).toEqual({ factor: 20, overlap: true });
  });

  test("the factor is the largest need of each two boxes", () => {
    expect(placementFactor([box(0, 0), box(100, 0), box(105, 0)])).toEqual({ factor: 20, overlap: false });
    expect(placementFactor([box(105, 0), box(0, 0), box(100, 0)])).toEqual({ factor: 20, overlap: false });
    expect(placementFactor([box(0, 0), box(5, 0), box(100, 0)])).toEqual({ factor: 20, overlap: false });
  });

  test("the bound of the drawing side cuts the factor and gives the overlap", () => {
    expect(MAX_DRAWING_SIDE).toBe(20000);
    expect(placementFactor([box(0, 0), box(1, 0), box(1000, 0)])).toEqual({ factor: 20, overlap: true });
    expect(placementFactor([box(0, 0), box(0, 1), box(0, -999)])).toEqual({ factor: 20, overlap: true });
    expect(placementFactor([box(0, 0), box(5, 0), box(1000, 0)])).toEqual({ factor: 20, overlap: false });
    expect(placementFactor([box(0, 0), box(0, 2), box(5, 2000)])).toEqual({ factor: 10, overlap: true });
  });

  test("a pair at one position does not hide the need of another pair", () => {
    expect(placementFactor([box(0, 0), box(0, 0), box(10, 0)])).toEqual({ factor: 10, overlap: true });
  });
});

describe("modelica inheritance view", () => {
  const SOURCE = `package P
  partial model Base Real x; end Base;
  model A extends Base; end A;
  model B extends A(x = 1); extends Modelica.Icons.Example; end B;
  package Q
    model Base end Base;
    model C extends Base; extends P.A; extends .P.B; extends .Top; end C;
  end Q;
  model Lone end Lone;
end P;
model Top extends P.Q.C; end Top;
`;

  test("each class with a base and each base is a node, and each extends is an edge", () => {
    const { graph, warnings } = view(SOURCE, { view: "inheritance" });
    expect(warnings).toEqual([]);
    expect([graph.diagram, graph.directed, graph.name, graph.groups]).toEqual(["inheritance", true, undefined, []]);
    expect(graph.nodes).toEqual([
      { id: "P.A", label: "P.A", kind: "model", line: 3 },
      { id: "P.Base", label: "P.Base", kind: "model", line: 2 },
      { id: "P.B", label: "P.B", kind: "model", line: 4 },
      { id: "external:Modelica.Icons.Example", label: "Modelica.Icons.Example", kind: "external" },
      { id: "P.Q.C", label: "P.Q.C", kind: "model", line: 7 },
      { id: "P.Q.Base", label: "P.Q.Base", kind: "model", line: 6 },
      { id: "Top", label: "Top", kind: "model", line: 11 },
    ]);
    expect(graph.edges).toEqual([
      { from: "P.A", to: "P.Base", kind: "extends", line: 3 },
      { from: "P.B", to: "P.A", kind: "extends", line: 4 },
      { from: "P.B", to: "external:Modelica.Icons.Example", kind: "extends", line: 4 },
      { from: "P.Q.C", to: "P.Q.Base", kind: "extends", line: 7 },
      { from: "P.Q.C", to: "P.A", kind: "extends", line: 7 },
      { from: "P.Q.C", to: "P.B", kind: "extends", line: 7 },
      { from: "P.Q.C", to: "Top", kind: "extends", line: 7 },
      { from: "Top", to: "P.Q.C", kind: "extends", line: 11 },
    ]);
  });

  test("a name with a point at its start is looked up at the top only", () => {
    const { graph } = view("package P model A end A; model B extends .A; end B; end P;", { view: "inheritance" });
    expect(graph.edges[0]!.to).toBe("external:.A");
    expect(view("package P model A end A; model B extends A; end B; end P;", { view: "inheritance" }).graph.edges[0]!.to).toBe("P.A");
  });

  test("a class can find a class in it, and the nearest class wins", () => {
    const source = "model A end A;\npackage P model A end A; model B model A end A; extends A; end B; model C extends A; end C; end P;\nmodel D extends A; end D;";
    expect(view(source, { view: "inheritance" }).graph.edges.map((e) => [e.from, e.to])).toEqual([
      ["P.B", "P.B.A"],
      ["P.C", "P.A"],
      ["D", "A"],
    ]);
  });

  test("a source with no extends clause rejects, and a short class gives no edge", () => {
    rejects("model A end A;\ntype T = Real;", { view: "inheritance" }, "E_INPUT", undefined, undefined, "the source holds no extends clause");
  });

  test("the DOT text has a dashed box for an external base and an empty triangle", () => {
    const { dot, engine } = dotOf("model A extends B; extends Ext.C; end A;\nmodel B end B;", { view: "inheritance" });
    expect(engine).toBe("dot");
    expect(dot).toBe(
      [
        "digraph modelica {",
        "  rankdir=BT;",
        "  node [shape=box];",
        '  n0 [label="model\\nA"];',
        '  n1 [label="model\\nB"];',
        '  n2 [label="external\\nExt.C", style=dashed];',
        "  n0 -> n1 [arrowhead=empty];",
        "  n0 -> n2 [arrowhead=empty];",
        "}",
        "",
      ].join("\n"),
    );
  });
});

describe("modelica package view", () => {
  test("each class is a node, and each class in a class is an edge", () => {
    const { graph } = view('package P "d"\n model A Real x; end A;\n package Q\n  type T = Real(unit = "V");\n end Q;\nend P;\nrecord R end R;', { view: "package" });
    expect([graph.diagram, graph.directed, graph.groups]).toEqual(["package", true, []]);
    expect(graph.nodes).toEqual([
      { id: "P", label: "P", kind: "package", line: 1 },
      { id: "P.A", label: "A", kind: "model", line: 2 },
      { id: "P.Q", label: "Q", kind: "package", line: 3 },
      { id: "P.Q.T", label: "T", kind: "type", attributes: { definition: 'Real(unit = "V")' }, line: 4 },
      { id: "R", label: "R", kind: "record", line: 7 },
    ]);
    expect(graph.edges).toEqual([
      { from: "P", to: "P.A", kind: "contains", line: 2 },
      { from: "P", to: "P.Q", kind: "contains", line: 3 },
      { from: "P.Q", to: "P.Q.T", kind: "contains", line: 4 },
    ]);
  });

  test("the DOT text has a diamond at the class that holds", () => {
    expect(dotOf("package P model A end A; end P;", { view: "package" }).dot).toBe(
      ["digraph modelica {", "  rankdir=LR;", "  node [shape=box];", '  n0 [label="package\\nP"];', '  n1 [label="model\\nA"];', "  n0 -> n1 [dir=both, arrowtail=diamond, arrowhead=none];", "}", ""].join("\n"),
    );
  });

  test("the node limit applies to the classes", () => {
    const many = (n: number): string => Array.from({ length: n }, (_, i) => `model M${i} end M${i};`).join("\n");
    expect(view(many(500), { view: "package" }).graph.nodes).toHaveLength(500);
    rejects(many(501), { view: "package" }, "E_LIMIT", undefined, undefined, "the view has more than 500 nodes");
  });
});

describe("modelica DOT text of the connection view", () => {
  test("a node is a record with one field for each port, and an edge ends at the field", () => {
    const { dot, engine, warnings } = dotOf(CIRCUIT);
    expect([engine, warnings]).toEqual(["dot", []]);
    expect(dot).toBe(
      [
        "graph modelica {",
        "  node [shape=record];",
        "  subgraph cluster_0 {",
        '    label="Lab.Circuit";',
        '    n0 [label="{r1 : Resistor|{<p0> p|<p1> n}}"];',
        '    n1 [label="{c[2] : Capacitor|{<p0> [1].n}}"];',
        '    n2 [label="{k : Real}"];',
        '    n3 [label="{g : Ground|{<p0> p}}"];',
        "  }",
        "  n0:p0 -- n1:p0;",
        "  n0:p1 -- n3:p0;",
        "  n0:p0 -- n3:p0;",
        "}",
        "",
      ].join("\n"),
    );
  });

  test("an undeclared node and a conditional edge are dashed, and an edge with no port ends at the node", () => {
    const { dot } = dotOf("model M\n extends B;\n A a;\nequation\n if c then\n  connect(a, p.q);\n end if;\nend M;");
    expect(dot).toContain('    n0 [label="{a : A}"];');
    expect(dot).toContain('    n1 [label="{p|{<p0> q}}", style=dashed];');
    expect(dot).toContain("  n0 -- n1:p0 [style=dashed];");
  });

  test("each text of the source is escaped for a record label and for a quoted string", () => {
    const { dot } = dotOf("model 'a\"b|c&' 'T<x>' 'n{1}&', 'k{}'; equation connect('n{1}&'.'p q\\\\', 'n{1}&'); end 'a\"b|c&';");
    expect(dot).toContain('label="\'a\\"b|c&amp;\'";');
    expect(dot).toContain("n1 [label=\"{'k\\{\\}' : 'T\\<x\\>'}\"];");
    const boxes = dotOf("package 'a\"b&' model 'c\\\\d' end 'c\\\\d'; end 'a\"b&';", { view: "package" }).dot;
    expect(boxes).toContain("n0 [label=\"package\\n'a\\\"b&amp;'\"];");
    expect(boxes).toContain("n1 [label=\"model\\n'c\\\\\\\\d'\"];");
    expect(dot).toContain("n0 [label=\"{'n\\{1\\}&amp;' : 'T\\<x\\>'|{<p0> 'p q\\\\\\\\'}}\"];");
  });
});

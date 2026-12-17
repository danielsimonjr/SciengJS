import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render as dotJson } from "../../src/graph/backend-json.ts";
import { render as dotSvg } from "../../src/graph/backend-svg.ts";
import { render as mermaidJson } from "../../src/mermaid/backend-json.ts";
import { render as cadJson } from "../../src/mesh/backend-json.ts";
import { render as plotJson } from "../../src/plot/backend-json.ts";
import { render as sysmlJson } from "../../src/sysml/backend-json.ts";
import { parseSysml } from "../../src/sysml/parse.ts";
import { sysmlToGraph } from "../../src/sysml/structure.ts";
import { readSysmlOptions } from "../../src/sysml/views.ts";
import { FORBIDDEN_CHAR_WARNING } from "../../src/svg/safe.ts";
import type { InputType } from "../../src/types.ts";
import type { BackendOutput, WorkerJob } from "../../src/worker/protocol.ts";
import { undeclaredFields, validate, type Schema } from "../support/json-schema.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { renderIsolated } from "../support/test-registry.ts";

const ROOT = join(import.meta.dir, "..", "..");
const schemaOf = (name: string): Schema => JSON.parse(readFileSync(join(ROOT, "src", "structure", "schemas", `${name}.schema.json`), "utf8")) as Schema;

type Json = Record<string, unknown>;
type Backend = (request: WorkerJob["request"]) => Promise<BackendOutput>;

function job(type: InputType, source: string, options: Record<string, unknown> = {}, settings = testSettings()): WorkerJob["request"] {
  return { type, format: "json", source, options, settings };
}

/** Renders, checks the text form and the schema of the output, and returns the parsed object with the warnings. */
async function structure(backend: Backend, request: WorkerJob["request"]): Promise<{ value: Json; warnings: string[] }> {
  const out = await backend(request);
  const text = new TextDecoder("utf-8", { fatal: true }).decode(out.bytes);
  expect(text.endsWith("}\n")).toBe(true);
  expect(text.startsWith('{\n  "schema": ')).toBe(true);
  const value = JSON.parse(text) as Json;
  const schema = schemaOf(String(value.schema));
  expect(validate(schema, value)).toEqual([]);
  expect(undeclaredFields(schema, value)).toEqual([]);
  if (value.schema === "graph") {
    const ids = (value.nodes as { id: string }[]).map((node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const edge of value.edges as { from: string; to: string }[]) expect(ids).toContain(edge.from), expect(ids).toContain(edge.to);
    for (const group of value.groups as { nodes: string[] }[]) for (const id of group.nodes) expect(ids).toContain(id);
  }
  return { value, warnings: out.warnings ?? [] };
}

const DOT = `digraph G {
  rankdir=LR;
  a [label="A node", shape=box];
  subgraph cluster_x { label="X"; b; subgraph cluster_y { c } }
  a -> b [label="go", color=red];
  b -> c;
  d;
}`;

describe("dot to json", () => {
  test("gives the nodes, the edges and the groups of the source, with no position", async () => {
    const { value, warnings } = await structure(dotJson, job("dot", DOT));
    expect(warnings).toEqual([]);
    expect(value).toEqual({
      schema: "graph",
      version: 1,
      source: "dot",
      name: "G",
      directed: true,
      nodes: [{ id: "a", label: "A node", attributes: { shape: "box" } }, { id: "b" }, { id: "c" }, { id: "d" }],
      edges: [{ from: "a", to: "b", label: "go", attributes: { color: "red" } }, { from: "b", to: "c" }],
      groups: [
        { id: "cluster_x", label: "X", nodes: ["b", "c"], attributes: { rankdir: "LR" } },
        { id: "cluster_y", label: "X", parent: "cluster_x", nodes: ["c"], attributes: { rankdir: "LR" } },
      ],
    });
  });

  test("an undirected graph with no name gives directed false and no name, and keeps parallel edges and ports", async () => {
    const { value } = await structure(dotJson, job("dot", 'graph { a -- b; a -- b; a:n -- "x\\"y":s }'));
    expect(value.directed).toBe(false);
    expect(value).not.toHaveProperty("name");
    expect(value.nodes).toEqual([{ id: "a" }, { id: "b" }, { id: 'x"y' }]);
    expect(value.edges).toEqual([{ from: "a", to: "b" }, { from: "a", to: "b" }, { from: "a", to: 'x"y', fromPort: "n", toPort: "s" }]);
    expect(value.groups).toEqual([]);
  });

  test("the output holds no layout attribute, also when the source gives one", async () => {
    const { value } = await structure(dotJson, job("dot", 'digraph { a [pos="1,2", width=3, height=2, fontsize=9]; a -> a [pos="e,1,1", lp="3,3", weight=2] }'));
    expect(value.nodes).toEqual([{ id: "a", attributes: { fontsize: "9" } }]);
    expect(value.edges).toEqual([{ from: "a", to: "a", attributes: { weight: "2" } }]);
    expect(JSON.stringify(value)).not.toContain("_gvid");
  });

  test("a syntax error rejects with E_INPUT and the line, as the svg render does", async () => {
    const bad = "digraph {\n a -> ;\n}";
    const fromJson = await rejectionOf(dotJson(job("dot", bad)));
    const fromSvg = await rejectionOf(dotSvg({ ...job("dot", bad), format: "svg" }));
    expect(fromJson.code).toBe("E_INPUT");
    expect(fromJson.line).toBe(2);
    expect(fromJson.message).toBe(fromSvg.message);
  });

  test("a removed image attribute is absent, with the warning of the svg render", async () => {
    const { value, warnings } = await structure(dotJson, job("dot", 'digraph { a [image="x.png", label="k"] }'));
    expect(value.nodes).toEqual([{ id: "a", label: "k" }]);
    expect(warnings).toEqual(['line 1: image attribute "x.png" removed; the graph stage reads no image file']);
  });

  test("a forbidden character becomes U+FFFD with the warning", async () => {
    const { value, warnings } = await structure(dotJson, job("dot", 'digraph { a [label="x\u0001y"] }'));
    expect(value.nodes).toEqual([{ id: "a", label: "x�y" }]);
    expect(warnings).toEqual([FORBIDDEN_CHAR_WARNING]);
  });

  test("a warning of Graphviz about the source stays, and a warning about a text width does not", async () => {
    const { warnings } = await structure(dotJson, job("dot", 'digraph { a:nowhere -> b [label="\u00e9\u4e2d"] }'));
    expect(warnings).toEqual(["graphviz warning: node a, port nowhere unrecognized"]);
  });

  test("an option rejects with E_INPUT", async () => {
    const err = await rejectionOf(dotJson(job("dot", "digraph {}", { scale: 2 })));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe("dot to json takes no options; got scale");
  });

  test("an output over maxMemoryMb rejects with E_LIMIT", async () => {
    const err = await rejectionOf(dotJson(job("dot", DOT, {}, testSettings({ maxMemoryMb: 0.0001 }))));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toMatch(/^the json output needs \d+ bytes; the limit of maxMemoryMb is 104 bytes$/);
  });
});

const CLASS = `classDiagram
  direction LR
  class Animal {
    +String name
    +eat()
  }
  class Box~T~
  Animal <|-- Dog : is a
  Owner "1" ..> "many" Dog`;

const STATE = `stateDiagram-v2
  [*] --> Idle
  Idle --> Run : start
  state "Running fast" as Run
  Run --> [*]`;

const SEQUENCE = `sequenceDiagram
  participant A as Alice
  participant B
  A->>B: hello
  Note over A,B: think
  loop every minute
    alt ok
      B-->>A: pong
    else bad
      B-->A: fail
    end
  end
  A->B: bye`;

describe("mermaid to json", () => {
  test("a class diagram gives the graph schema", async () => {
    const { value, warnings } = await structure(mermaidJson, job("mermaid", CLASS));
    expect(warnings).toEqual([]);
    expect(value).toEqual({
      schema: "graph",
      version: 1,
      source: "mermaid",
      diagram: "class",
      direction: "LR",
      directed: true,
      nodes: [
        { id: "Animal", members: ["+String name", "+eat()"], line: 3 },
        { id: "Box", attributes: { generic: "T" }, line: 7 },
        { id: "Dog", line: 8 },
        { id: "Owner", line: 9 },
      ],
      edges: [
        { from: "Animal", to: "Dog", label: "is a", kind: "<|--", attributes: { tail: "triangle", head: "none", stroke: "solid" }, line: 8 },
        { from: "Owner", to: "Dog", kind: "..>", fromLabel: "1", toLabel: "many", attributes: { tail: "none", head: "arrow", stroke: "dashed" }, line: 9 },
      ],
      groups: [],
    });
  });

  test("a state diagram gives the graph schema, with a start node and an end node", async () => {
    const { value } = await structure(mermaidJson, job("mermaid", STATE));
    expect(value).toEqual({
      schema: "graph",
      version: 1,
      source: "mermaid",
      diagram: "state",
      direction: "TB",
      directed: true,
      nodes: [
        { id: "[*]start", kind: "start" },
        { id: "[*]end", kind: "end" },
        { id: "Idle", label: "Idle", line: 2 },
        { id: "Run", label: "Running fast", line: 3 },
      ],
      edges: [
        { from: "[*]start", to: "Idle", line: 2 },
        { from: "Idle", to: "Run", label: "start", line: 3 },
        { from: "Run", to: "[*]end", line: 5 },
      ],
      groups: [],
    });
  });

  test("a state diagram with no start and no end has no such node", async () => {
    const { value } = await structure(mermaidJson, job("mermaid", "stateDiagram-v2\nA --> B"));
    expect((value.nodes as Json[]).map((node) => node.id)).toEqual(["A", "B"]);
    const started = await structure(mermaidJson, job("mermaid", "stateDiagram-v2\n[*] --> A"));
    expect((started.value.nodes as Json[]).map((node) => node.id)).toEqual(["[*]start", "A"]);
    const ended = await structure(mermaidJson, job("mermaid", "stateDiagram-v2\nA --> [*]"));
    expect((ended.value.nodes as Json[]).map((node) => node.id)).toEqual(["[*]end", "A"]);
  });

  test("a sequence diagram gives the sequence schema, with the blocks of each message", async () => {
    const { value } = await structure(mermaidJson, job("mermaid", SEQUENCE));
    expect(value).toEqual({
      schema: "sequence",
      version: 1,
      source: "mermaid",
      actors: [
        { id: "A", label: "Alice", line: 2 },
        { id: "B", label: "B", line: 3 },
      ],
      messages: [
        { from: "A", to: "B", text: "hello", token: "->>", dashed: false, arrowhead: true, line: 4 },
        {
          from: "B", to: "A", text: "pong", token: "-->>", dashed: true, arrowhead: true, line: 8,
          blocks: [{ type: "loop", label: "every minute" }, { type: "alt", label: "ok" }],
        },
        {
          from: "B", to: "A", text: "fail", token: "-->", dashed: true, arrowhead: false, line: 10,
          blocks: [{ type: "loop", label: "every minute" }, { type: "alt", label: "bad" }],
        },
        { from: "A", to: "B", text: "bye", token: "->", dashed: false, arrowhead: false, line: 13 },
      ],
      notes: [{ position: "over", actors: ["A", "B"], text: "think", line: 5 }],
    });
  });

  test("a type of the browser stage rejects with E_UNSUPPORTED and starts no browser", async () => {
    const err = await rejectionOf(mermaidJson(job("mermaid", "flowchart LR\n a --> b")));
    expect(err.code).toBe("E_UNSUPPORTED");
    expect(err.message).toBe("line 1: flowchart diagrams have no json output; the json output reads classDiagram, stateDiagram-v2 and sequenceDiagram");
    expect(err.line).toBe(1);
  });

  test("a line outside the grammar rejects, and lenient skips it with a warning", async () => {
    const source = "stateDiagram-v2\nA --> B\nnote right of A: text";
    const err = await rejectionOf(mermaidJson(job("mermaid", source)));
    expect(err.code).toBe("E_INPUT");
    expect(err.line).toBe(3);
    const { value, warnings } = await structure(mermaidJson, job("mermaid", source, { lenient: true }));
    expect((value.edges as Json[]).length).toBe(1);
    expect(warnings.length).toBe(1);
    expect(warnings[0]).toStartWith("line 3: ");
  });

  test("another option rejects with E_INPUT", async () => {
    const err = await rejectionOf(mermaidJson(job("mermaid", STATE, { scale: 2 })));
    expect(err.message).toBe("mermaid takes no option scale");
  });
});

const sysmlSource = (name: string): string => readFileSync(join(ROOT, "test", "corpus", "sysml", name), "utf8");

describe("sysml to json", () => {
  test("the bdd view gives each definition, and the part and specializes edges", async () => {
    const source = `port def Plug { attribute volts = 12; }
part def Wheel;
part def Car {
  attribute mass : Real = 900;
  port power : Plug;
  part wheels : Wheel [4];
}
part def Taxi :> Car { attribute fare = 3; }`;
    const { value, warnings } = await structure(sysmlJson, job("sysml", source));
    expect(warnings).toEqual([]);
    expect(value).toEqual({
      schema: "graph",
      version: 1,
      source: "sysml",
      diagram: "bdd",
      directed: true,
      nodes: [
        { id: "Wheel", kind: "part def", line: 2 },
        { id: "Car", kind: "part def", members: ["mass : Real = 900", "port power : Plug"], line: 3 },
        { id: "Taxi", kind: "part def", members: ["fare = 3", "mass : Real = 900 (from Car)"], line: 8 },
        { id: "Plug", kind: "port def", members: ["volts = 12"], line: 1 },
      ],
      edges: [
        { from: "Car", to: "Wheel", label: "wheels", kind: "part", toLabel: "4", line: 6 },
        { from: "Taxi", to: "Car", kind: "specializes", line: 8 },
      ],
      groups: [],
    });
  });

  test("the ibd view gives the option root, the root as a group, and each connection with its ports", async () => {
    const { value } = await structure(sysmlJson, job("sysml", sysmlSource("ibd-inherited.sysml"), { view: "ibd", root: "RemoteStation" }));
    expect(value).toEqual({
      schema: "graph",
      version: 1,
      source: "sysml",
      diagram: "ibd",
      root: "RemoteStation",
      directed: false,
      nodes: [
        { id: "part:sensor", label: "sensor : Sensor", kind: "part", members: ["port signal : SignalPort"], line: 6 },
        { id: "part:logger", label: "logger : Logger", kind: "part", members: ["port input : SignalPort"], line: 7 },
        { id: "port:uplink", label: "uplink : SignalPort", kind: "port", line: 11 },
      ],
      edges: [
        { from: "part:logger", to: "port:uplink", kind: "connect", fromPort: "input", line: 12 },
        { from: "part:sensor", to: "part:logger", kind: "connect", fromPort: "signal", toPort: "input", line: 8 },
      ],
      groups: [{ id: "RemoteStation", label: "RemoteStation", nodes: ["part:sensor", "part:logger", "port:uplink"] }],
    });
  });

  test("a connection from a port of the root starts at the port node, and an interface usage gives a label", async () => {
    const source = `port def P;
interface def Link;
part def Box { port inlet : P; }
part def Rig {
  port feed : P;
  part box : Box;
  interface pipe : Link connect feed to box.inlet;
}`;
    const { value } = await structure(sysmlJson, job("sysml", source, { view: "ibd", root: "Rig" }));
    expect(value.edges).toEqual([{ from: "port:feed", to: "part:box", label: "pipe : Link", kind: "connect", toPort: "inlet", line: 7 }]);
  });

  test("the requirements view gives the contains, defined by, specializes and satisfy edges", async () => {
    const { value } = await structure(sysmlJson, job("sysml", sysmlSource("requirements-nested.sysml"), { view: "requirements" }));
    expect(value.diagram).toBe("requirements");
    // Only the ibd view takes the option root, so only its output has the field, also before the JSON text drops an absent value.
    expect(Object.hasOwn(value, "root")).toBe(false);
    const model = parseSysml("part def A;", false);
    expect(["bdd", "requirements"].map((view) => Object.hasOwn(sysmlToGraph(model, readSysmlOptions({ view })), "root"))).toEqual([false, false]);
    expect(value.nodes).toEqual([
      { id: "req:Safety", label: "Safety", kind: "requirement def", members: ['level = "ASIL B"'], line: 2 },
      { id: "req:BrakeSafety", label: "BrakeSafety", kind: "requirement def", line: 3 },
      { id: "req:vehicleSafety", label: "vehicleSafety : Safety", kind: "requirement", line: 4 },
      { id: "req:vehicleSafety.braking", label: "braking : BrakeSafety", kind: "requirement", line: 5 },
      { id: "req:vehicleSafety.braking.stopDistance", label: "stopDistance", kind: "requirement", members: ["meters = 40"], line: 5 },
      { id: "req:vehicleSafety.lighting", label: "lighting", kind: "requirement", line: 6 },
      { id: "elem:Vehicle.brake", label: "brake : Brake", kind: "part" },
      { id: "elem:Vehicle.lamps", label: "lamps : Lamp", kind: "part" },
    ]);
    const edges = value.edges as { from: string; to: string; kind: string }[];
    expect(edges.map((edge) => `${edge.from} ${edge.kind} ${edge.to}`)).toEqual([
      "req:BrakeSafety specializes req:Safety",
      "req:vehicleSafety defined by req:Safety",
      "req:vehicleSafety contains req:vehicleSafety.braking",
      "req:vehicleSafety.braking defined by req:BrakeSafety",
      "req:vehicleSafety.braking contains req:vehicleSafety.braking.stopDistance",
      "req:vehicleSafety contains req:vehicleSafety.lighting",
      "elem:Vehicle.brake satisfy req:vehicleSafety.braking",
      "elem:Vehicle.brake satisfy req:vehicleSafety.braking.stopDistance",
      "elem:Vehicle.lamps satisfy req:vehicleSafety.lighting",
    ]);
  });

  test("a satisfied part def is a node of the requirements view", async () => {
    const { value } = await structure(sysmlJson, job("sysml", sysmlSource("requirements-basic.sysml"), { view: "requirements" }));
    expect((value.nodes as Json[]).at(-1)).toEqual({ id: "elem:Vehicle", label: "Vehicle", kind: "part def" });
  });

  test("the option rules of the drawing apply", async () => {
    expect((await rejectionOf(sysmlJson(job("sysml", "part def A;", { view: "ibd" })))).message).toBe("the ibd view needs the option root");
    expect((await rejectionOf(sysmlJson(job("sysml", "part def A;", { view: "ibd", root: "B" })))).message).toBe("the option root: B names no part def");
    expect((await rejectionOf(sysmlJson(job("sysml", "part def A", {})))).code).toBe("E_INPUT");
  });
});

describe("plot, csv and tsv to json", () => {
  test("a figure gives its traces with the point counts, and the axes of the traces and of the layout", async () => {
    const figure = {
      data: [
        { type: "scatter", mode: "lines", name: "first", x: [1, 2, 3], y: [4, 5, 6] },
        { y: [1, 10], xaxis: "x2", yaxis: "y2" },
      ],
      layout: {
        title: { text: "Two panels" },
        xaxis: { title: { text: "time" }, range: [0, 5] },
        yaxis2: { type: "log" },
        grid: { rows: 1, columns: 2, pattern: "independent" },
      },
    };
    const { value, warnings } = await structure(plotJson, job("plot", JSON.stringify(figure)));
    expect(warnings).toEqual([]);
    expect(value).toEqual({
      schema: "plot",
      version: 1,
      source: "plot",
      title: "Two panels",
      traces: [
        { type: "scatter", name: "first", mode: "lines", points: 3, xaxis: "x", yaxis: "y" },
        { type: "scatter", points: 2, xaxis: "x2", yaxis: "y2" },
      ],
      axes: [
        { id: "x", type: "linear", title: "time", range: [0, 5] },
        { id: "y", type: "linear" },
        { id: "x2", type: "linear" },
        { id: "y2", type: "log" },
      ],
    });
  });

  test("a figure that the plotter rejects also rejects for json", async () => {
    const err = await rejectionOf(plotJson(job("plot", JSON.stringify({ data: [{ x: [1, 2], y: [1] }] }))));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe("data[0].x and data[0].y must have the same length");
  });

  test("an unknown key rejects, and lenient drops it with a warning", async () => {
    const source = JSON.stringify({ data: [{ y: [1, 2], hovertext: "h" }] });
    expect((await rejectionOf(plotJson(job("plot", source)))).code).toBe("E_INPUT");
    const { value, warnings } = await structure(plotJson, job("plot", source, { lenient: true }));
    expect(value.traces).toEqual([{ type: "scatter", points: 2, xaxis: "x", yaxis: "y" }]);
    expect(warnings.length).toBe(1);
  });

  test("a csv table gives the figure of the table reader", async () => {
    const { value } = await structure(plotJson, job("csv", "t,a,b\n0,1,2\n1,3,4\n2,5,6\n", { x: "t", title: "Table" }));
    expect(value.source).toBe("csv");
    expect(value.title).toBe("Table");
    expect((value.traces as Json[]).map((trace) => [trace.name, trace.points])).toEqual([["a", 3], ["b", 3]]);
    expect((value.axes as Json[]).map((axis) => axis.id)).toEqual(["x", "y"]);
  });

  test("a tsv table uses the tab separator, and an unknown option rejects", async () => {
    const { value } = await structure(plotJson, job("tsv", "t\ta\n0\t1\n1\t3\n"));
    expect(value.source).toBe("tsv");
    expect((value.traces as Json[]).length).toBe(2);
    expect((await rejectionOf(plotJson(job("tsv", "a\n1\n", { lenient: true })))).message).toBe("tsv takes no option lenient");
  });

  test("a forbidden character in a name becomes U+FFFD with the warning", async () => {
    const { value, warnings } = await structure(plotJson, job("plot", JSON.stringify({ data: [{ y: [1], name: "a\u0000b" }] })));
    expect((value.traces as Json[])[0]!.name).toBe("a�b");
    expect(warnings).toEqual([FORBIDDEN_CHAR_WARNING]);
  });
});

describe("cad to json", () => {
  const model = {
    version: 1,
    segments: 16,
    model: {
      type: "difference",
      name: "plate",
      children: [
        { type: "cube", size: [20, 10, 2], color: [1, 0, 0] },
        { type: "translate", offset: [10, 5, -1], child: { type: "extrude", height: 4, child: { type: "polygon", points: [[0, 0], [2, 0], [0, 2]] } } },
      ],
    },
  };

  test("gives the flat tree, the bounds, the volume and the area of the solid", async () => {
    const { value, warnings } = await structure(cadJson, job("cad", JSON.stringify(model)));
    expect(warnings).toEqual([]);
    expect(value.nodes).toEqual([
      { type: "difference", name: "plate", children: [1, 2] },
      { type: "cube", color: [1, 0, 0], size: [20, 10, 2] },
      { type: "translate", offset: [10, 5, -1], children: [3] },
      { type: "extrude", height: 4, children: [4] },
      { type: "polygon", points: 3 },
    ]);
    expect(value.bounds).toEqual({ min: [0, 0, 0], max: [20, 10, 2] });
    expect(value.volume as number).toBeCloseTo(20 * 10 * 2 - 2 * 2, 6);
    expect(value.area as number).toBeCloseTo(2 * (200 + 40 + 20) - 2 * 2 + (2 + 2 + Math.sqrt(8)) * 2, 4);
    expect(Object.keys(value)).toEqual(["schema", "version", "source", "nodes", "bounds", "volume", "area"]);
  });

  test("a polyhedron gives its points and its faces as counts", async () => {
    const tetra = { type: "polyhedron", points: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], faces: [[0, 2, 1], [0, 1, 3], [1, 2, 3], [0, 3, 2]] };
    const { value } = await structure(cadJson, job("cad", JSON.stringify({ version: 1, model: tetra })));
    expect(value.nodes).toEqual([{ type: "polyhedron", points: 4, faces: 4 }]);
    expect(value.volume as number).toBeCloseTo(1 / 6, 6);
  });

  test("a chain of 2000 nodes gives a flat list, with no deep JSON", async () => {
    let node: Json = { type: "cube", size: 1 };
    for (let i = 0; i < 1999; i++) node = { type: "translate", offset: [0, 0, 0], child: node };
    const out = await cadJson(job("cad", JSON.stringify({ version: 1, model: node })));
    const value = JSON.parse(new TextDecoder().decode(out.bytes)) as { nodes: Json[] };
    expect(value.nodes.length).toBe(2000);
    expect(value.nodes[1998]).toEqual({ type: "translate", offset: [0, 0, 0], children: [1999] });
    expect(value.nodes[1999]).toEqual({ type: "cube", size: 1 });
  });

  test("a bad document rejects as for each other cad output, and an option rejects", async () => {
    const err = await rejectionOf(cadJson(job("cad", JSON.stringify({ version: 1, model: { type: "cube", size: -1 } }))));
    expect(err.code).toBe("E_INPUT");
    expect((await rejectionOf(cadJson(job("cad", JSON.stringify(model), { z: 1 })))).message).toBe("cad to json takes no options; got z");
  });

  test("a model with no solid rejects with E_INPUT", async () => {
    const empty = { type: "intersection", children: [{ type: "cube", size: 1 }, { type: "translate", offset: [5, 0, 0], child: { type: "cube", size: 1 } }] };
    const err = await rejectionOf(cadJson(job("cad", JSON.stringify({ version: 1, model: empty }))));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe("the model holds no solid");
  });
});

describe("the json pairs through the public render", () => {
  test("a dot source renders in the worker with the JSON MIME type", async () => {
    const result = await renderIsolated({ type: "dot", format: "json", source: "digraph { a -> b }" });
    expect(result.mime).toBe("application/json");
    expect(result.backend).toBe("graph/viz+structure");
    expect((JSON.parse(new TextDecoder().decode(result.bytes)) as Json).edges).toEqual([{ from: "a", to: "b" }]);
  });

  test("math to json is not a pair", async () => {
    const err = await rejectionOf(renderIsolated({ type: "math", format: "json", source: "x" }));
    expect(err.code).toBe("E_UNSUPPORTED");
  });
});

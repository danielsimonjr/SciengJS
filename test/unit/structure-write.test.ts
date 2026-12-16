import { describe, expect, test } from "bun:test";
import { graphOfDotJson } from "../../src/graph/structure.ts";
import { solidNodes } from "../../src/mesh/structure.ts";
import type { CadDocument } from "../../src/mesh/cad-document.ts";
import { render as cadJson } from "../../src/mesh/backend-json.ts";
import { plotStructure } from "../../src/plot/structure.ts";
import { sequenceToStructure } from "../../src/mermaid/structure.ts";
import type { GraphStructure, Structure } from "../../src/structure/types.ts";
import { joinWarnings, writeStructure } from "../../src/structure/write.ts";
import { FORBIDDEN_CHAR_WARNING } from "../../src/svg/safe.ts";
import { rejection, rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";

const graph = (extra: Partial<GraphStructure> = {}): GraphStructure => ({ schema: "graph", version: 1, source: "dot", directed: true, nodes: [], edges: [], groups: [], ...extra });
const textOf = (structure: Structure, maxMemoryMb = 1): string => new TextDecoder().decode(writeStructure(structure, maxMemoryMb).bytes);

describe("writeStructure", () => {
  test("writes an indent of two spaces and one line feed at the end", () => {
    expect(textOf(graph({ nodes: [{ id: "a" }] }))).toBe(
      '{\n  "schema": "graph",\n  "version": 1,\n  "source": "dot",\n  "directed": true,\n  "nodes": [\n    {\n      "id": "a"\n    }\n  ],\n  "edges": [],\n  "groups": []\n}\n',
    );
  });

  test("each string and each key goes through the forbidden-character rule, with one warning", () => {
    const out = writeStructure(graph({ nodes: [{ id: "a\u0000", members: ["m\uD800"], attributes: { "k\u0008": "v￾" } }] }), 1);
    const value = JSON.parse(new TextDecoder().decode(out.bytes)) as GraphStructure;
    expect(value.nodes).toEqual([{ id: "a�", members: ["m�"], attributes: { "k�": "v�" } }]);
    expect(out.warnings).toEqual([FORBIDDEN_CHAR_WARNING]);
  });

  test("a clean structure gives no warning, and valid text outside the BMP stays", () => {
    const out = writeStructure(graph({ nodes: [{ id: "tab\there \u{1F600} é" }] }), 1);
    expect(out.warnings).toEqual([]);
    expect((JSON.parse(new TextDecoder().decode(out.bytes)) as GraphStructure).nodes[0]!.id).toBe("tab\there \u{1F600} é");
  });

  test("the key __proto__ of an attribute stays an own key", () => {
    const attributes = JSON.parse('{"__proto__": "x"}') as Record<string, string>;
    const value = JSON.parse(textOf(graph({ nodes: [{ id: "a", attributes }] }))) as GraphStructure;
    expect(Object.keys(value.nodes[0]!.attributes!)).toEqual(["__proto__"]);
  });

  test("a key with the value undefined is absent", () => {
    expect(textOf(graph({ nodes: [{ id: "a", label: undefined as unknown as string }] }))).not.toContain("label");
  });

  test.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])("the number %p rejects with E_INPUT and its path", (bad) => {
    const solid: Structure = { schema: "solid", version: 1, source: "cad", nodes: [{ type: "cube" }], bounds: { min: [0, 0, 0], max: [1, bad, 1] }, volume: 1, area: 6 };
    const err = rejection(() => writeStructure(solid, 1));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe("the json output holds a number that is not finite at $.bounds.max[1]");
  });

  test("a null value rejects with E_INTERNAL, because a field is absent and never null", () => {
    const err = rejection(() => writeStructure(graph({ name: null as unknown as string }), 1));
    expect(err.code).toBe("E_INTERNAL");
    expect(err.message).toBe("the json output holds a value of the kind null at $.name");
  });

  test("the limit counts UTF-8 bytes: a text of exactly the limit passes, and one more byte rejects", () => {
    // The limit is 20 bytes over the text of a graph with an empty name. Ten characters of two bytes each fill it.
    const base = textOf(graph({ name: "" })).length;
    const limit = base + 20;
    const fits = graph({ name: "é".repeat((limit - base) / 2) });
    expect(writeStructure(fits, limit / 1048576).bytes.byteLength).toBe(limit);
    const over = graph({ name: "é".repeat((limit - base) / 2) + "a" });
    const err = rejection(() => writeStructure(over, limit / 1048576));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe(`the json output needs ${limit + 1} bytes; the limit of maxMemoryMb is ${limit} bytes`);
  });
});

describe("joinWarnings", () => {
  test("adds the warning of the writer after the warnings of the reader", () => {
    expect(joinWarnings(["line 2: skipped"], [FORBIDDEN_CHAR_WARNING])).toEqual(["line 2: skipped", FORBIDDEN_CHAR_WARNING]);
  });

  test("does not add a warning that the reader gave, with or without a line", () => {
    expect(joinWarnings([FORBIDDEN_CHAR_WARNING], [FORBIDDEN_CHAR_WARNING])).toEqual([FORBIDDEN_CHAR_WARNING]);
    expect(joinWarnings([`line 3: ${FORBIDDEN_CHAR_WARNING}`], [FORBIDDEN_CHAR_WARNING])).toEqual([`line 3: ${FORBIDDEN_CHAR_WARNING}`]);
  });
});

describe("graphOfDotJson", () => {
  const text = (value: unknown): string => JSON.stringify(value);

  test("maps the objects, the edges and the subgraphs, also when a subgraph comes before its parent", () => {
    const out = graphOfDotJson(
      text({
        name: "G",
        directed: false,
        _subgraph_cnt: 2,
        objects: [
          { name: "inner", _gvid: 0, nodes: [2] },
          { name: "outer", _gvid: 1, label: "O", subgraphs: [0], nodes: [2, 3], color: "blue" },
          { name: "a", _gvid: 2, label: "\\N", pos: "1,2", _draw_: "x" },
          { name: "b", _gvid: 3, label: "Bee", shape: "box", width: "1", height: "1", bb: "0,0,1,1", rects: "0", xlp: "1,1" },
        ],
        edges: [{ _gvid: 0, tail: 2, head: 3, label: "", tailport: "n", headport: "", penwidth: "2", pos: "e", lp: "1,1", lwidth: "1", lheight: "1", head_lp: "1,1", tail_lp: "1,1" }],
      }),
    );
    expect(out).toEqual({
      schema: "graph",
      version: 1,
      source: "dot",
      name: "G",
      directed: false,
      nodes: [{ id: "a" }, { id: "b", label: "Bee", attributes: { shape: "box" } }],
      edges: [{ from: "a", to: "b", fromPort: "n", attributes: { penwidth: "2" } }],
      groups: [
        { id: "inner", parent: "outer", nodes: ["a"] },
        { id: "outer", label: "O", nodes: ["a", "b"], attributes: { color: "blue" } },
      ],
    });
  });

  test("the name of a graph with no name is absent, and a name that only starts like it stays", () => {
    expect(graphOfDotJson(text({ name: "%12", directed: true }))).not.toHaveProperty("name");
    expect(graphOfDotJson(text({ name: "%12a", directed: true })).name).toBe("%12a");
    expect(graphOfDotJson(text({ name: "a%1", directed: true })).name).toBe("a%1");
  });

  test("a graph with no objects gives empty lists, and directed is true only for the value true", () => {
    expect(graphOfDotJson(text({ name: "G", directed: "yes" }))).toEqual({ schema: "graph", version: 1, source: "dot", name: "G", directed: false, nodes: [], edges: [], groups: [] });
  });

  test("an attribute that is not a string is not an attribute", () => {
    expect(graphOfDotJson(text({ objects: [{ name: "a", peripheries: 2, style: "bold" }] })).nodes).toEqual([{ id: "a", attributes: { style: "bold" } }]);
  });

  test.each([
    ["not json", "a syntax error"],
    ["[1]", "no object at the top"],
    ['{"objects":[1]}', "an item that is not an object"],
    ['{"edges":["x"]}', "an item that is not an object"],
    ['{"objects":[{"name":"a"}],"edges":[{"tail":0,"head":4}]}', "a reference to no object: 4"],
    ['{"objects":[{"name":"a"}],"edges":[{"tail":"0","head":0}]}', "a reference to no object: 0"],
    ['{"objects":[{"label":"a"}]}', "a reference to no object: 0"],
  ])("the text %p rejects with E_INTERNAL", (bad, what) => {
    const err = rejection(() => graphOfDotJson(bad));
    expect(err.code).toBe("E_INTERNAL");
    expect(err.message).toBe(`the graph stage gave a JSON text with ${what}`);
  });
});

describe("plotStructure", () => {
  test("counts the points from y, then from x, and gives 0 with no list", () => {
    const out = plotStructure({ data: [{ x: [1, 2, 3], y: [1, 2] }, { x: [1, 2, 3] }, {}], layout: {} }, "plot");
    expect(out.traces.map((trace) => trace.points)).toEqual([2, 3, 0]);
  });

  test("an empty name, an empty mode and an empty title are absent", () => {
    const out = plotStructure({ data: [{ y: [1], name: "", mode: "" }], layout: { title: { text: "" }, xaxis: { title: { text: "" } } } }, "csv");
    expect(out).toEqual({ schema: "plot", version: 1, source: "csv", traces: [{ type: "scatter", points: 1, xaxis: "x", yaxis: "y" }], axes: [{ id: "x", type: "linear" }, { id: "y", type: "linear" }] });
  });

  test("the axes of the traces come first, each once, then the other axes of the layout", () => {
    const layout = { yaxis10: { type: "log", range: [0, 2] }, xaxis2: {}, width: 300, xaxisfoo: {}, myaxis5: {} };
    const out = plotStructure({ data: [{ y: [1], xaxis: "x2" }, { y: [1], xaxis: "x2", yaxis: "y3" }], layout }, "plot");
    expect(out.axes).toEqual([
      { id: "x2", type: "linear" },
      { id: "y", type: "linear" },
      { id: "y3", type: "linear" },
      { id: "y10", type: "log", range: [0, 2] },
    ]);
  });

  test("a range that is not a pair is absent", () => {
    const out = plotStructure({ data: [], layout: { xaxis: { range: [1, 2, 3] }, yaxis: { range: "auto" } } }, "plot");
    expect(out.axes).toEqual([{ id: "x", type: "linear" }, { id: "y", type: "linear" }]);
  });
});

describe("sequenceToStructure", () => {
  test("an activation is not in the output, and the block list of each message is its own list", () => {
    const out = sequenceToStructure({
      participants: [{ id: "A", label: "A", line: 2 }],
      events: [
        { kind: "activate", id: "A", line: 3 },
        {
          kind: "block",
          type: "par",
          line: 4,
          branches: [
            { label: "one", line: 4, events: [{ kind: "message", from: "A", to: "A", token: "->", dashed: false, arrowhead: false, text: "x", activateTarget: false, deactivateSource: false, line: 5 }] },
            { label: "two", line: 6, events: [{ kind: "note", position: "left", ids: ["A"], text: "n", line: 7 }] },
          ],
        },
        { kind: "deactivate", id: "A", line: 9 },
      ],
    });
    expect(out.messages).toEqual([{ from: "A", to: "A", text: "x", token: "->", dashed: false, arrowhead: false, line: 5, blocks: [{ type: "par", label: "one" }] }]);
    expect(out.notes).toEqual([{ position: "left", actors: ["A"], text: "n", line: 7 }]);
  });
});

describe("solidNodes", () => {
  test("gives the parent before its children, with the positions of the children in order", () => {
    const document = {
      version: 1,
      model: {
        type: "union",
        children: [
          { type: "difference", children: [{ type: "sphere", radius: 2, segments: 8 }, { type: "cube", size: 1, center: true }] },
          { type: "revolve", degrees: 180, child: { type: "circle", radius: 1 } },
          { type: "cylinder", height: 2, radius1: 1, radius2: 0.5, name: "cone" },
        ],
      },
    } as unknown as CadDocument;
    expect(solidNodes(document)).toEqual([
      { type: "union", children: [1, 4, 6] },
      { type: "difference", children: [2, 3] },
      { type: "sphere", radius: 2, segments: 8 },
      { type: "cube", size: 1, center: true },
      { type: "revolve", degrees: 180, children: [5] },
      { type: "circle", radius: 1 },
      { type: "cylinder", name: "cone", radius1: 1, radius2: 0.5, height: 2 },
    ]);
  });

  test("a list of points or of faces becomes its count, and the fields keep the order of the output", () => {
    const tetra = { type: "polyhedron", faces: [[0, 2, 1], [0, 1, 3], [1, 2, 3], [0, 3, 2]], points: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]] };
    const cone = { type: "cylinder", segments: 8, radius2: 0.5, radius1: 1, height: 2, center: true, name: "cone" };
    const nodes = solidNodes({ version: 1, model: { type: "union", children: [tetra, cone] } } as unknown as CadDocument);
    expect(nodes[1]).toEqual({ type: "polyhedron", points: 4, faces: 4 });
    expect(Object.keys(nodes[1]!)).toEqual(["type", "points", "faces"]);
    expect(Object.keys(nodes[2]!)).toEqual(["type", "name", "center", "radius1", "radius2", "height", "segments"]);
  });

  test("the output shares no list with the document", () => {
    const cube = { type: "cube", size: [1, 2, 3], color: [0, 1, 0] };
    const nodes = solidNodes({ version: 1, model: cube } as unknown as CadDocument);
    expect(nodes[0]!.size).toEqual([1, 2, 3]);
    expect(nodes[0]!.size).not.toBe(cube.size);
    expect(nodes[0]!.color).not.toBe(cube.color);
  });
});

describe("cad to json with a size that is not finite", () => {
  const request = { type: "cad" as const, format: "json" as const, source: JSON.stringify({ version: 1, model: { type: "cube", size: 1 } }), options: {}, settings: testSettings() };
  const size = { min: [0, 0, 0], max: [1, 1, 1], volume: 1, area: 6 };

  test.each([
    ["the bounding box minimum[2]", { ...size, min: [0, 0, Number.NaN] }],
    ["the bounding box maximum[0]", { ...size, max: [Number.POSITIVE_INFINITY, 1, 1] }],
    ["the volume and the area[0]", { ...size, volume: Number.NaN }],
    ["the volume and the area[1]", { ...size, area: Number.NEGATIVE_INFINITY }],
  ])("%s rejects with E_INPUT", async (what, bad) => {
    const err = await rejectionOf(cadJson(request, { size: async () => bad }));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain(`the json output cannot hold ${what} = `);
  });

  test("a finite size passes", async () => {
    const out = await cadJson(request, { size: async () => size });
    expect((JSON.parse(new TextDecoder().decode(out.bytes)) as { volume: number }).volume).toBe(1);
  });
});

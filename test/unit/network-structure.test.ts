// The structure output of the network stage: a GraphML or GEXF file in the graph schema.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { render as networkJson } from "../../src/network/backend-json.ts";
import { readGexf } from "../../src/network/gexf.ts";
import { readGraphml } from "../../src/network/graphml.ts";
import { selectLabel } from "../../src/network/labels.ts";
import { networkToGraph } from "../../src/network/structure.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { undeclaredFields, validate, type Schema } from "../support/json-schema.ts";
import { gexf, graphml } from "../support/network-fixture.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";

const SCHEMA = JSON.parse(readFileSync(fileURLToPath(new URL("../../src/structure/schemas/graph.schema.json", import.meta.url)), "utf8")) as Schema;
const KEYS = `<key id="l" for="node" attr.name="label"/><key id="c" for="node" attr.name="color"/><key id="el" for="edge" attr.name="label"/><key id="w" for="edge" attr.name="weight"/>`;

const job = (type: "graphml" | "gexf", source: string, options: Record<string, unknown> = {}): WorkerJob["request"] => ({ type, format: "json", source, options, settings: testSettings() });

/** Renders through the backend, checks the schema of the output, and returns the parsed object with the warnings. */
async function structure(request: WorkerJob["request"]): Promise<{ value: Record<string, unknown>; warnings: string[] }> {
  const out = await networkJson(request);
  const text = new TextDecoder("utf-8", { fatal: true }).decode(out.bytes);
  expect(text.startsWith('{\n  "schema": ')).toBe(true);
  const value = JSON.parse(text) as Record<string, unknown>;
  expect(validate(SCHEMA, value)).toEqual([]);
  expect(undeclaredFields(SCHEMA, value)).toEqual([]);
  return { value, warnings: out.warnings ?? [] };
}

describe("graphml to json", () => {
  test("the output has each node, each edge and each attribute by its name", async () => {
    const source = graphml(`\n<node id="a"><data key="l">Pump</data><data key="c">red</data></node>\n<node id="b"/>\n<edge source="a" target="b"><data key="el">feeds</data><data key="w">2.5</data></edge>\n<edge source="b" target="a" directed="false"/>`, KEYS);
    const { value, warnings } = await structure(job("graphml", source));
    expect(warnings).toEqual([]);
    expect(value).toEqual({
      schema: "graph",
      version: 1,
      source: "graphml",
      directed: true,
      nodes: [
        { id: "a", label: "Pump", attributes: { label: "Pump", color: "red" }, line: 2 },
        { id: "b", line: 3 },
      ],
      edges: [
        { from: "a", to: "b", label: "feeds", attributes: { label: "feeds", weight: "2.5" }, line: 4 },
        { from: "b", to: "a", kind: "undirected", line: 5 },
      ],
      groups: [],
    });
  });

  test("the keys of the output have the order of the schema", async () => {
    const out = await networkJson(job("graphml", graphml(`<node id="g"><data key="l">G</data><graph><node id="a"/></graph></node><edge source="a" target="g"><data key="el">x</data></edge>`, KEYS)));
    const value = JSON.parse(new TextDecoder().decode(out.bytes)) as { nodes: object[]; edges: object[]; groups: object[] };
    expect(Object.keys(value)).toEqual(["schema", "version", "source", "directed", "nodes", "edges", "groups"]);
    expect(Object.keys(value.nodes[0]!)).toEqual(["id", "label", "kind", "attributes", "line"]);
    expect(Object.keys(value.edges[0]!)).toEqual(["from", "to", "label", "attributes", "line"]);
    expect(Object.keys(value.groups[0]!)).toEqual(["id", "label", "nodes"]);
  });

  test("a node with a nested graph is a node of the kind group and a group that lists each node inside it", async () => {
    const source = graphml(`<node id="top"/><node id="g"><data key="l">Group</data><graph><node id="a"/><node id="h"><graph><node id="b"/></graph></node><node id="c"/></graph></node><node id="e"><graph/></node><edge source="top" target="g"/>`, KEYS);
    const { value } = await structure(job("graphml", source));
    expect((value.nodes as { id: string; kind?: string }[]).map((node) => `${node.id}:${node.kind ?? ""}`)).toEqual(["top:", "g:group", "a:", "h:group", "b:", "c:", "e:"]);
    expect(value.groups).toEqual([
      { id: "g", label: "Group", nodes: ["a", "h", "b", "c"] },
      { id: "h", parent: "g", nodes: ["b"] },
    ]);
    expect(value.edges).toEqual([{ from: "top", to: "g", line: 1 }]);
  });

  test("the option label selects the label of each node, and id gives no label", async () => {
    const source = graphml(`<node id="a"><data key="l">Pump</data><data key="c">red</data></node><node id="b"><data key="c"></data></node>`, KEYS);
    const labels = async (options: Record<string, unknown>): Promise<unknown[]> => ((await structure(job("graphml", source, options))).value.nodes as { label?: string }[]).map((node) => node.label);
    expect(await labels({})).toEqual(["Pump", undefined]);
    expect(await labels({ label: "color" })).toEqual(["red", undefined]);
    expect(await labels({ label: "id" })).toEqual([undefined, undefined]);
    expect((await rejectionOf(networkJson(job("graphml", source, { label: "none" })))).code).toBe("E_INPUT");
  });

  test("the output takes no layout and no rankdir, and the check comes before the reader", async () => {
    for (const options of [{ layout: "dot" }, { rankdir: "LR" }, { scale: 2 }]) {
      const err = await rejectionOf(networkJson(job("graphml", "not xml", options)));
      expect([err.code, err.message]).toEqual(["E_INPUT", `this output takes no option ${Object.keys(options)[0]}`]);
    }
  });

  test("no limit of a layout engine applies: a graph that dot does not take gives its structure", async () => {
    const nodes = Array.from({ length: 2000 }, (_, i) => `<node id="n${i}"/>`).join("");
    const { value } = await structure(job("graphml", graphml(nodes)));
    expect(value.nodes).toHaveLength(2000);
  });

  test("the limits of the model apply: the label length and the node count", async () => {
    expect((await rejectionOf(networkJson(job("graphml", graphml(`<node id="${"i".repeat(257)}"/>`))))).code).toBe("E_LIMIT");
    const nodes = Array.from({ length: 2001 }, (_, i) => `<node id="n${i}"/>`).join("");
    expect((await rejectionOf(networkJson(job("graphml", graphml(nodes))))).code).toBe("E_LIMIT");
  });

  test("a warning of the reader is a warning of the output", async () => {
    const { warnings } = await structure(job("graphml", graphml(`<node id="a"/><hyperedge/>`)));
    expect(warnings).toEqual(["line 1: the engine ignores each hyperedge (1 in the file)"]);
  });

  test("an attribute with a name of the prototype is an own property of the output", () => {
    const graph = readGraphml(graphml(`<node id="a"><data key="p">v</data></node>`, `<key id="p" for="node" attr.name="__proto__"/>`));
    const node = networkToGraph(graph, selectLabel(graph)).nodes[0]!;
    expect(Object.getOwnPropertyNames(node.attributes)).toEqual(["__proto__"]);
    expect(Object.getPrototypeOf(node.attributes)).toBe(Object.prototype);
    expect(JSON.parse(JSON.stringify(node)).attributes).toEqual(JSON.parse('{"__proto__":"v"}'));
  });
});

describe("gexf to json", () => {
  test("the output has the source gexf, the fixed attributes and the kind of an edge that differs from the default", async () => {
    const source = gexf(`\n<node id="a" label="Ada"/>\n<node id="b" label=""/>`, `\n<edge source="a" target="b" weight="2" label="knows"/>\n<edge source="b" target="a" type="directed"/>\n<edge source="a" target="a" type="mutual"/>\n<edge source="a" target="a" type="undirected"/>`);
    const { value } = await structure(job("gexf", source));
    expect(value).toEqual({
      schema: "graph",
      version: 1,
      source: "gexf",
      directed: false,
      nodes: [
        { id: "a", label: "Ada", attributes: { label: "Ada" }, line: 2 },
        { id: "b", attributes: { label: "" }, line: 3 },
      ],
      edges: [
        { from: "a", to: "b", label: "knows", attributes: { label: "knows", weight: "2" }, line: 4 },
        { from: "b", to: "a", kind: "directed", line: 5 },
        { from: "a", to: "a", kind: "mutual", line: 6 },
        { from: "a", to: "a", line: 7 },
      ],
      groups: [],
    });
  });

  test("directed is true for the defaults directed and mutual", () => {
    const of = (type: string): boolean => {
      const graph = readGexf(gexf(`<node id="a"/>`, `<edge source="a" target="a"/>`, "", ` defaultedgetype="${type}"`));
      return networkToGraph(graph, undefined).directed;
    };
    expect([of("directed"), of("mutual"), of("undirected")]).toEqual([true, true, false]);
  });

  test("nested nodes give groups with their parents", async () => {
    const { value } = await structure(job("gexf", gexf(`<node id="g" label="G"><nodes><node id="h"><nodes><node id="k"><nodes><node id="x"/></nodes></node></nodes></node></nodes></node>`)));
    expect(value.groups).toEqual([
      { id: "g", label: "G", nodes: ["h", "k", "x"] },
      { id: "h", parent: "g", nodes: ["k", "x"] },
      { id: "k", parent: "h", nodes: ["x"] },
    ]);
  });
});

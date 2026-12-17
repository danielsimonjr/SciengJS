// The json output of the SCXML stage: the graph schema with the states, the initial nodes, the arrows and the groups.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render as scxmlJson } from "../../src/scxml/backend-json.ts";
import { readScxml, SCXML_NAMESPACE } from "../../src/scxml/model.ts";
import { CHART_INITIAL, scxmlToGraph } from "../../src/scxml/structure.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { undeclaredFields, validate, type Schema } from "../support/json-schema.ts";
import { testSettings } from "../support/settings.ts";

const ROOT = join(import.meta.dir, "..", "..");
const SCHEMA = JSON.parse(readFileSync(join(ROOT, "src", "structure", "schemas", "graph.schema.json"), "utf8")) as Schema;
const chart = (body: string, attributes = ""): string => `<scxml xmlns="${SCXML_NAMESPACE}"${attributes}>\n${body}\n</scxml>`;
/** The graph of a chart. A mapper that throws gives a graph with the text of its error as the name, so the assertion of the test fails. */
const graphOf = (body: string, attributes = ""): ReturnType<typeof scxmlToGraph> => {
  try {
    return scxmlToGraph(readScxml(chart(body, attributes)));
  } catch (error) {
    return { schema: "graph", version: 1, source: "scxml", name: `the mapper threw: ${String(error)}`, directed: true, nodes: [], edges: [], groups: [] };
  }
};
const job = (source: string): WorkerJob["request"] => ({ type: "scxml", format: "json", source, options: {}, settings: testSettings() });

describe("the graph structure of a state chart", () => {
  test("a flat chart gives the header, the initial node, the states and the edges", () => {
    expect(graphOf(`<state id="a">\n<transition event="go" cond="x" target="b" type="internal"/>\n</state>\n<final id="b"/>`, ` name="Door"`)).toEqual({
      schema: "graph",
      version: 1,
      source: "scxml",
      name: "Door",
      diagram: "state",
      direction: "TB",
      directed: true,
      nodes: [
        { id: "[chart initial]", kind: "initial" },
        { id: "a", label: "a", kind: "state", line: 2 },
        { id: "b", label: "b", kind: "final", line: 5 },
      ],
      edges: [
        { from: "[chart initial]", to: "a", kind: "initial" },
        { from: "a", to: "b", label: "go [x]", kind: "transition", attributes: { event: "go", cond: "x", type: "internal" }, line: 3 },
      ],
      groups: [],
    });
    expect(CHART_INITIAL).toBe("[chart initial]");
  });

  test("a chart with no name has no name field", () => {
    expect("name" in graphOf(`<state id="a"/>`)).toBe(false);
  });

  test("a compound state is a node and a group, with its initial node and each node inside it", () => {
    const graph = graphOf(`<state id="a" initial="c">\n<state id="b"><state id="c"/></state>\n<parallel id="p"><state id="r"/><history id="h" type="deep"/></parallel>\n</state>\n<state id="z"/>`);
    expect(graph.nodes).toEqual([
      { id: "[chart initial]", kind: "initial" },
      { id: "a", label: "a", kind: "state", line: 2 },
      { id: "[initial] a", kind: "initial" },
      { id: "b", label: "b", kind: "state", line: 3 },
      { id: "[initial] b", kind: "initial" },
      { id: "c", label: "c", kind: "state", line: 3 },
      { id: "p", label: "p", kind: "parallel", line: 4 },
      { id: "r", label: "r", kind: "state", line: 4 },
      { id: "h", label: "h", kind: "history", attributes: { type: "deep" }, line: 4 },
      { id: "z", label: "z", kind: "state", line: 6 },
    ]);
    expect(graph.groups).toEqual([
      { id: "a", nodes: ["[initial] a", "b", "[initial] b", "c", "p", "r", "h"], attributes: { kind: "state" } },
      { id: "b", parent: "a", nodes: ["[initial] b", "c"], attributes: { kind: "state" } },
      { id: "p", parent: "a", nodes: ["r", "h"], attributes: { kind: "parallel" } },
    ]);
    expect(graph.edges).toEqual([
      { from: "[chart initial]", to: "a", kind: "initial" },
      { from: "[initial] a", to: "c", kind: "initial", line: 2 },
      { from: "[initial] b", to: "c", kind: "initial", line: 3 },
    ]);
  });

  test("a history state has its type, and a state with entry or exit content has the attribute", () => {
    const graph = graphOf(`<state id="a"><onentry><script>secret()</script></onentry><history id="h"/></state><final id="f"><onexit/><onentry/></final>`);
    expect(graph.nodes.filter((node) => node.attributes !== undefined).map((node) => [node.id, node.attributes])).toEqual([
      ["a", { entry: "true" }],
      ["h", { type: "shallow" }],
      ["f", { entry: "true", exit: "true" }],
    ]);
    expect(JSON.stringify(graph)).not.toContain("secret");
  });

  test("a state with no id has an id with its number in document order, and no label", () => {
    const graph = graphOf(`<state id="a"/><state><state/><transition target="a"/></state>`);
    expect(graph.nodes.map((node) => [node.id, node.label])).toEqual([
      ["[chart initial]", undefined],
      ["a", "a"],
      ["[state 2]", undefined],
      ["[initial] [state 2]", undefined],
      ["[state 3]", undefined],
    ]);
    expect(graph.groups).toEqual([{ id: "[state 2]", nodes: ["[initial] [state 2]", "[state 3]"], attributes: { kind: "state" } }]);
    expect(graph.edges[2]).toEqual({ from: "[state 2]", to: "a", kind: "transition", line: 2 });
  });

  test("a transition with two targets gives one edge for each target, each with its own attributes object", () => {
    const graph = graphOf(`<state id="a"><transition event="go" target="c b"/></state><state id="b"/><state id="c"/>`);
    const edges = graph.edges.slice(1);
    expect(edges).toEqual([
      { from: "a", to: "c", label: "go", kind: "transition", attributes: { event: "go" }, line: 2 },
      { from: "a", to: "b", label: "go", kind: "transition", attributes: { event: "go" }, line: 2 },
    ]);
    expect(edges[0]!.attributes).not.toBe(edges[1]!.attributes);
  });

  test("a transition with no target is an edge to its own state, with the attribute targetless", () => {
    const graph = graphOf(`<state id="a"><transition cond="n &lt; 3"/><transition target="a"/></state>`);
    expect(graph.edges.slice(1)).toEqual([
      { from: "a", to: "a", label: "[n < 3]", kind: "transition", attributes: { cond: "n < 3", targetless: "true" }, line: 2 },
      { from: "a", to: "a", kind: "transition", line: 2 },
    ]);
  });

  test("a state with history children only is a group with no initial node", () => {
    const graph = graphOf(`<state id="a"><history id="h"/></state>`);
    expect(graph.nodes.map((node) => node.id)).toEqual(["[chart initial]", "a", "h"]);
    expect(graph.groups).toEqual([{ id: "a", nodes: ["h"], attributes: { kind: "state" } }]);
  });
});

describe("scxml to json", () => {
  test("the output agrees with the graph schema, and each edge and each group names a node", async () => {
    const source = readFileSync(join(ROOT, "test", "corpus", "scxml", "targets.scxml"), "utf8");
    const out = await scxmlJson(job(source));
    const text = new TextDecoder("utf-8", { fatal: true }).decode(out.bytes);
    expect(text.startsWith('{\n  "schema": "graph",\n  "version": 1,\n  "source": "scxml",\n')).toBe(true);
    expect(text.endsWith("}\n")).toBe(true);
    const value = JSON.parse(text) as ReturnType<typeof scxmlToGraph>;
    expect(validate(SCHEMA, value)).toEqual([]);
    expect(undeclaredFields(SCHEMA, value)).toEqual([]);
    const ids = value.nodes.map((node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const edge of value.edges) expect(ids).toContain(edge.from), expect(ids).toContain(edge.to);
    for (const group of value.groups) for (const id of group.nodes) expect(ids).toContain(id);
    expect(out.warnings).toEqual(readScxml(source).warnings);
    expect(text).not.toContain("setup()");
    expect(text).not.toContain("/etc/hostname");
  });

  test("a schema with another source rejects the output, so the schema file names scxml", () => {
    const value = graphOf(`<state id="a"/>`);
    expect(validate(SCHEMA, { ...value, source: "scxml2" })).not.toEqual([]);
  });

  test("a source that rejects for svg rejects for json with the same error", async () => {
    let caught: { code?: string; line?: number; column?: number } = {};
    try {
      await scxmlJson(job(chart(`<state id="a"><transition target="b"/></state>`)));
    } catch (error) {
      caught = error as typeof caught;
    }
    expect([caught.code, caught.line, caught.column]).toEqual(["E_INPUT", 2, 15]);
  });
});

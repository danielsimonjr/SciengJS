// The json output of the CMMN stage: the graph schema with the items, the arrows of the sentries and the groups.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render as cmmnJson } from "../../src/cmmn/backend-json.ts";
import { CMMN_NAMESPACE, readCmmn } from "../../src/cmmn/model.ts";
import { cmmnToGraph } from "../../src/cmmn/structure.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { undeclaredFields, validate, type Schema } from "../support/json-schema.ts";
import { testSettings } from "../support/settings.ts";

const ROOT = join(import.meta.dir, "..", "..");
const SCHEMA = JSON.parse(readFileSync(join(ROOT, "src", "structure", "schemas", "graph.schema.json"), "utf8")) as Schema;
const plan = (body: string, attributes = ` id="cpm" name="Plan"`, before = ""): string =>
  `<definitions xmlns="${CMMN_NAMESPACE}">\n<case>\n${before}<casePlanModel${attributes}>\n${body}\n</casePlanModel></case></definitions>`;
/** The graph of a case. A mapper that throws gives a graph with the text of its error as the name, so the assertion of the test fails. */
const graphOf = (body: string, attributes?: string, before?: string): ReturnType<typeof cmmnToGraph> => {
  try {
    return cmmnToGraph(readCmmn(plan(body, attributes, before)));
  } catch (error) {
    return { schema: "graph", version: 1, source: "cmmn", name: `the mapper threw: ${String(error)}`, directed: true, nodes: [], edges: [], groups: [] };
  }
};
const job = (source: string): WorkerJob["request"] => ({ type: "cmmn", format: "json", source, options: {}, settings: testSettings() });

const BODY =
  `<planItem id="ps" definitionRef="s"><exitCriterion sentryRef="y"/></planItem>\n` +
  `<planItem id="pa" definitionRef="a"><itemControl><requiredRule/><repetitionRule/><manualActivationRule/></itemControl>\n<entryCriterion sentryRef="z"/></planItem>\n` +
  `<stage id="s" name="Work" autoComplete="true"><planItem definitionRef="b"/></stage>\n` +
  `<humanTask id="a" name="Review"/><task name="no id" id="b"/>\n` +
  `<sentry id="y"><planItemOnPart sourceRef="pa"><standardEvent>complete</standardEvent></planItemOnPart><ifPart><condition>ok</condition></ifPart></sentry><sentry><ifPart/></sentry><sentry id="z"/>`;

describe("the graph structure of a case", () => {
  test("a case gives the header, the nodes, the edges and the groups", () => {
    expect(graphOf(BODY, undefined, `<caseFileModel><caseFileItem id="f" name="File"/></caseFileModel>\n`)).toEqual({
      schema: "graph",
      version: 1,
      source: "cmmn",
      name: "Plan",
      diagram: "case",
      direction: "TB",
      directed: true,
      nodes: [
        { id: "cpm", label: "Plan", kind: "casePlanModel", line: 4 },
        { id: "f", label: "File", kind: "caseFileItem", line: 3 },
        { id: "ps", label: "Work", kind: "stage", attributes: { autoComplete: "true", definition: "s" }, line: 5 },
        { id: "[item 4]", label: "no id", kind: "task", attributes: { definition: "b" }, line: 8 },
        { id: "pa", label: "Review", kind: "humanTask", attributes: { required: "true", repetition: "true", manualActivation: "true", definition: "a" }, line: 6 },
      ],
      edges: [
        { from: "pa", to: "ps", label: "complete [ok]", kind: "exit", attributes: { event: "complete", condition: "ok", sentry: "y" }, line: 5 },
        { from: "pa", to: "pa", kind: "entry", attributes: { sentry: "z", onPart: "none" }, line: 7 },
      ],
      groups: [
        { id: "cpm", nodes: ["f", "ps", "[item 4]", "pa"] },
        { id: "ps", parent: "cpm", nodes: ["[item 4]"] },
      ],
    });
  });

  test("a case plan model with no id, no name and one marker", () => {
    const graph = graphOf(`<planItem definitionRef="t"/><task id="t"/><exitCriterion sentryRef="y"/><sentry id="y"><ifPart><condition>c</condition></ifPart></sentry>`, ` autoComplete="true"`);
    expect(graph.name).toBeUndefined();
    expect(graph.nodes).toEqual([
      { id: "[item 1]", kind: "casePlanModel", attributes: { autoComplete: "true" }, line: 3 },
      { id: "[item 2]", kind: "task", attributes: { definition: "t" }, line: 4 },
    ]);
    expect(graph.edges).toEqual([{ from: "[item 1]", to: "[item 1]", label: "[c]", kind: "exit", attributes: { condition: "c", sentry: "y", onPart: "none" }, line: 4 }]);
    expect(graph.groups).toEqual([{ id: "[item 1]", nodes: ["[item 2]"] }]);
  });

  test("an edge with no event and no condition has no label, and its attributes hold the sentry only", () => {
    const graph = graphOf(`<planItem id="a" definitionRef="t"><entryCriterion sentryRef="y"/></planItem><task id="t"/><sentry id="y"><planItemOnPart sourceRef="a"/></sentry>`);
    expect(graph.edges).toEqual([{ from: "a", to: "a", kind: "entry", attributes: { sentry: "y" }, line: 4 }]);
  });

  test("a stage with no plan item is a node and no group, and a stage in a stage has its parent", () => {
    const graph = graphOf(`<planItem id="p1" definitionRef="s1"/><stage id="s1"><planItem id="p2" definitionRef="s2"/><planItem id="p4" definitionRef="s3"/></stage><stage id="s2"><planItem id="p3" definitionRef="t"/></stage><stage id="s3"/><task id="t"/>`);
    expect(graph.groups).toEqual([
      { id: "cpm", nodes: ["p1", "p2", "p3", "p4"] },
      { id: "p1", parent: "cpm", nodes: ["p2", "p3", "p4"] },
      { id: "p2", parent: "p1", nodes: ["p3"] },
    ]);
    expect(graph.nodes.map((node) => [node.id, node.kind])).toEqual([["cpm", "casePlanModel"], ["p1", "stage"], ["p2", "stage"], ["p3", "task"], ["p4", "stage"]]);
  });

  test("each output of the corpus-like case validates against the graph schema, with no field outside the schema", () => {
    const graph = graphOf(BODY);
    expect(validate(SCHEMA, graph)).toEqual([]);
    expect(undeclaredFields(SCHEMA, graph)).toEqual([]);
  });

  test("the backend writes the graph as json and keeps the warnings of the mapper", async () => {
    const out = await cmmnJson(job(plan(`${BODY}<planningTable/>`)));
    const value = JSON.parse(new TextDecoder().decode(out.bytes)) as { schema: string; source: string; nodes: unknown[] };
    expect([value.schema, value.source, value.nodes.length]).toEqual(["graph", "cmmn", 4]);
    expect(out.warnings).toEqual(["line 9: the engine does not draw the element planningTable (1 in the case)"]);
  });

  test("the backend rejects a byte source and a bad source", async () => {
    await expect(cmmnJson({ ...job(""), source: new Uint8Array([60]) })).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(cmmnJson(job(plan(`<planItem definitionRef="none"/>`)))).rejects.toMatchObject({ code: "E_INPUT", line: 4, column: 1 });
  });
});

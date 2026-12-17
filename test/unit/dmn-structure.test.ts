// The dmn to json pair: the decision schema of the structure output, its option, its limits and its schema file.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { render as renderJson } from "../../src/dmn/backend-json.ts";
import { DMN_NAMESPACES, MAX_DMN_CELL, MAX_DMN_RULES, readDmn } from "../../src/dmn/model.ts";
import { dmnToStructure } from "../../src/dmn/structure.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { findPair } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { STRUCTURE_SCHEMAS } from "../../src/structure/schemas.ts";
import type { DecisionStructure, DecisionTable } from "../../src/structure/types.ts";
import { writeStructure } from "../../src/structure/write.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { undeclaredFields, validate, type Schema } from "../support/json-schema.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { renderIsolated } from "../support/test-registry.ts";

const NS = DMN_NAMESPACES["1.3"];
const NONE = { allowNetwork: "none" } as const;
const file = (body: string, extra = ""): string => `<definitions xmlns="${NS}"${extra}>${body}</definitions>`;
/** A file with four node kinds, the three kinds of requirement and two decision tables. */
const SOURCE = file(
  `<inputData id="in" name="Order"/><knowledgeSource id="law" name="Law"/><businessKnowledgeModel id="bkm" name="Score model"/>` +
    `<decision id="risk" name="Risk"><informationRequirement><requiredInput href="#in"/></informationRequirement>` +
    `<knowledgeRequirement><requiredKnowledge href="#bkm"/></knowledgeRequirement><authorityRequirement><requiredAuthority href="#law"/></authorityRequirement>` +
    `<decisionTable hitPolicy="COLLECT" aggregation="SUM"><input label="Amount"><inputExpression typeRef="number"><text>order.amount</text></inputExpression></input><input/>` +
    `<output label="Points" name="points" typeRef="integer"/><output/><annotation name="Why"/>` +
    `<rule><inputEntry><text>&gt; 100</text></inputEntry><inputEntry/><outputEntry><text>1 + 1</text></outputEntry><outputEntry><text/></outputEntry><annotationEntry><text>large</text></annotationEntry></rule>` +
    `<rule><inputEntry><text>-</text></inputEntry><inputEntry><text>x</text></inputEntry><outputEntry><text>0</text></outputEntry><outputEntry><text>"a"</text></outputEntry></rule></decisionTable></decision>` +
    `<decision name="Loose"/>` +
    `<decision id="approval" name="Approval"><informationRequirement><requiredDecision href="#risk"/></informationRequirement>` +
    `<decisionTable><output name="ok"/><rule><outputEntry><text>true</text></outputEntry></rule></decisionTable></decision>`,
  ` name="Loan"`,
);
const job = (source: string, options: Record<string, unknown> = {}, maxMemoryMb = 2048): WorkerJob["request"] => ({
  type: "dmn",
  format: "json",
  source,
  options,
  settings: testSettings({ maxMemoryMb }),
});
const parse = (bytes: Uint8Array): DecisionStructure => JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as DecisionStructure;
const schema = STRUCTURE_SCHEMAS.decision as Schema;

const RISK: DecisionTable = {
  node: 3,
  hitPolicy: "COLLECT",
  aggregation: "SUM",
  inputs: [{ label: "Amount", expression: "order.amount", typeRef: "number" }, {}],
  outputs: [{ label: "Points", name: "points", typeRef: "integer" }, {}],
  annotations: ["Why"],
  rules: [
    { inputs: ["> 100", ""], outputs: ["1 + 1", ""], annotations: ["large"] },
    { inputs: ["-", "x"], outputs: ["0", `"a"`], annotations: [] },
  ],
};
const APPROVAL: DecisionTable = { node: 5, hitPolicy: "UNIQUE", inputs: [], outputs: [{ name: "ok" }], annotations: [], rules: [{ inputs: [], outputs: ["true"], annotations: [] }] };
const GRAPH: Pick<DecisionStructure, "nodes" | "edges"> = {
  nodes: [
    { id: "in", name: "Order", kind: "inputData" },
    { id: "law", name: "Law", kind: "knowledgeSource" },
    { id: "bkm", name: "Score model", kind: "businessKnowledgeModel" },
    { id: "risk", name: "Risk", kind: "decision" },
    { name: "Loose", kind: "decision" },
    { id: "approval", name: "Approval", kind: "decision" },
  ],
  edges: [
    { source: 0, target: 3, kind: "information" },
    { source: 2, target: 3, kind: "knowledge" },
    { source: 1, target: 3, kind: "authority" },
    { source: 3, target: 5, kind: "information" },
  ],
};

describe("dmn to json", () => {
  test("the output is the decision schema: the requirements graph and each decision table", async () => {
    const out = await renderJson(job(SOURCE));
    const text = new TextDecoder("utf-8", { fatal: true }).decode(out.bytes);
    expect(text.startsWith('{\n  "schema": "decision",\n  "version": 1,\n  "source": "dmn",\n  "name": "Loan",\n  "nodes": [')).toBe(true);
    expect(text.endsWith("}\n")).toBe(true);
    const value = JSON.parse(text) as unknown;
    expect(value).toEqual({ schema: "decision", version: 1, source: "dmn", name: "Loan", ...GRAPH, tables: [RISK, APPROVAL] });
    expect(Object.keys(value as object)).toEqual(["schema", "version", "source", "name", "nodes", "edges", "tables"]);
    expect(validate(schema, value)).toEqual([]);
    expect(undeclaredFields(schema, value)).toEqual([]);
    expect(out.warnings).toEqual([]);
  });

  test("a FEEL expression is text: the output never holds its value", async () => {
    const expression = `if 1 + 1 = 2 then date("2026-01-01") else sum([1,2,3]) * 0`;
    const source = file(
      `<decision id="d"><decisionTable><input><inputExpression><text>2 * 21</text></inputExpression></input><output name="r"/>` +
        `<rule><inputEntry><text>1 + 1</text></inputEntry><outputEntry><text>${expression}</text></outputEntry></rule></decisionTable></decision>`,
    );
    const out = await renderJson(job(source));
    const table = parse(out.bytes).tables[0]!;
    expect(table.inputs[0]!.expression).toBe("2 * 21");
    expect(table.rules[0]).toEqual({ inputs: ["1 + 1"], outputs: [expression], annotations: [] });
    const text = new TextDecoder().decode(out.bytes);
    expect(text).toContain('"1 + 1"');
    expect(text).not.toContain('"2"');
    expect(text).not.toContain("42");
  });

  test("a field that the file does not give is absent, and an empty entry of a rule stays", () => {
    const structure = dmnToStructure(readDmn(file(`<decision><decisionTable><input label=""/><output/><rule><inputEntry/><outputEntry/></rule></decisionTable></decision>`)));
    expect(Object.hasOwn(structure, "name")).toBe(false);
    expect(Object.keys(structure.nodes[0]!)).toEqual(["name", "kind"]);
    expect(structure.nodes[0]).toEqual({ name: "", kind: "decision" });
    const table = structure.tables[0]!;
    expect(Object.keys(table)).toEqual(["node", "hitPolicy", "inputs", "outputs", "annotations", "rules"]);
    expect([Object.keys(table.inputs[0]!), Object.keys(table.outputs[0]!)]).toEqual([[], []]);
    expect(table.rules).toEqual([{ inputs: [""], outputs: [""], annotations: [] }]);
    expect(validate(schema, structure)).toEqual([]);
  });

  test("a rule with more annotation entries than the table names gives a column with no name", () => {
    const structure = dmnToStructure(readDmn(file(`<decision><decisionTable><output/><annotation name="A"/><rule><outputEntry/><annotationEntry><text>p</text></annotationEntry><annotationEntry><text>q</text></annotationEntry></rule></decisionTable></decision>`)));
    expect(structure.tables[0]!.annotations).toEqual(["A", ""]);
    expect(structure.tables[0]!.rules[0]!.annotations).toEqual(["p", "q"]);
  });

  test("a file with no decision table gives the graph and an empty table list", async () => {
    const out = await renderJson(job(file(`<inputData id="i"/><decision id="d"><informationRequirement><requiredInput href="#i"/></informationRequirement><literalExpression><text>1</text></literalExpression></decision>`)));
    const value = parse(out.bytes);
    expect(value.tables).toEqual([]);
    expect(value.nodes).toEqual([{ id: "i", name: "i", kind: "inputData" }, { id: "d", name: "d", kind: "decision" }]);
    expect(value.edges).toEqual([{ source: 0, target: 1, kind: "information" }]);
    expect(validate(schema, value)).toEqual([]);
    expect(out.warnings).toEqual(["line 1: the engine draws no table for the logic literalExpression (1 in the file)"]);
  });

  test("the option decision gives the option, the table of that decision and the whole graph", async () => {
    const value = parse((await renderJson(job(SOURCE, { decision: "approval" }))).bytes);
    expect(value).toEqual({ schema: "decision", version: 1, source: "dmn", name: "Loan", decision: "approval", ...GRAPH, tables: [APPROVAL] });
    expect(validate(schema, value)).toEqual([]);
    const risk = parse((await renderJson(job(SOURCE, { decision: "risk" }))).bytes);
    expect([risk.decision, risk.tables]).toEqual(["risk", [RISK]]);
    const all = parse((await renderJson(job(SOURCE, { decision: undefined }))).bytes);
    expect([Object.hasOwn(all, "decision"), all.tables.length]).toEqual([false, 2]);
    // A key with the value undefined is an absent option.
    expect(parse((await renderJson(job(SOURCE, { view: undefined, decision: "risk" }))).bytes).tables).toEqual([RISK]);
  });

  test("a bad option rejects with E_INPUT, before the source is read", async () => {
    const bad = "<not xml";
    const of = async (options: Record<string, unknown>, source = bad): Promise<[string | undefined, string]> => {
      const error = await rejectionOf(renderJson(job(source, options)));
      return [error.code, error.message];
    };
    expect(await of({ view: "table" })).toEqual(["E_INPUT", "dmn to json takes no option view"]);
    expect(await of({ scale: 2 })).toEqual(["E_INPUT", "dmn to json takes no option scale"]);
    expect(await of({ decision: "" })).toEqual(["E_INPUT", "option decision must be the id of a decision, as a text of 1 to 256 characters"]);
    expect((await of({ decision: "x".repeat(257) }))[0]).toBe("E_INPUT");
    expect((await of({ decision: 1 }))[0]).toBe("E_INPUT");
    expect((await of({ decision: "x".repeat(256) }, SOURCE))[1]).toStartWith(`the option decision names no decision of the file: "xxx`);
    expect(await of({ decision: "in" }, SOURCE)).toEqual(["E_INPUT", `the option decision names no decision of the file: "in"`]);
    const loose = SOURCE.replace(`<decision name="Loose"/>`, `<decision id="loose"/>`);
    expect(await of({ decision: "loose" }, loose)).toEqual(["E_INPUT", `the decision "loose" has no decision table`]);
  });

  test("a source that rejects for svg rejects with the same error and position", async () => {
    const error = await rejectionOf(renderJson(job(file(`\n<decision id="d"><informationRequirement><requiredInput href="#x"/></informationRequirement></decision>`))));
    expect([error.code, error.message, error.line]).toEqual(["E_INPUT", `line 2: the href "#x" of the requiredInput names no element of the file`, 2]);
    expect((await rejectionOf(renderJson({ ...job(""), source: new Uint8Array([1]) }))).code).toBe("E_INPUT");
  });

  test("the limits of a table apply: the rules and the length of a text", async () => {
    const rule = `<rule><outputEntry><text>1</text></outputEntry></rule>`;
    const table = (inner: string): string => file(`<decision id="d"><decisionTable><output name="r"/>${inner}</decisionTable></decision>`);
    expect(parse((await renderJson(job(table(rule.repeat(MAX_DMN_RULES))))).bytes).tables[0]!.rules.length).toBe(MAX_DMN_RULES);
    expect((await rejectionOf(renderJson(job(table(rule.repeat(MAX_DMN_RULES + 1)))))).code).toBe("E_LIMIT");
    expect((await rejectionOf(renderJson(job(table(rule.replace("1", "x".repeat(MAX_DMN_CELL + 1))))))).code).toBe("E_LIMIT");
  });

  test("the XML reader rejects a character that XML forbids, and the writer has the forbidden-character rule as a second control", async () => {
    const source = (name: string): string => file(`<decision id="d" name="${name}"/>`);
    expect((await rejectionOf(renderJson(job(source("a\uFFFEb"))))).message).toBe("line 1: the character U+FFFE is not permitted in XML 1.0");
    expect((await rejectionOf(renderJson(job(source("a&#1;b"))))).code).toBe("E_INPUT");
    // A model that no source gives: the rule of the writer changes each string of it.
    const model = readDmn(file(`<decision id="d" name="n"><decisionTable><output name="r"/><rule><outputEntry><text>x</text></outputEntry></rule></decisionTable></decision>`));
    model.nodes[0]!.name = "a\uFFFEb";
    model.nodes[0]!.table!.rules[0]!.outputs[0] = "x\uFFFFy";
    const out = writeStructure(dmnToStructure(model), 2048);
    const value = parse(out.bytes);
    expect(value.nodes[0]!.name).toBe("a\uFFFDb");
    expect(value.tables[0]!.rules[0]!.outputs).toEqual(["x\uFFFDy"]);
    expect(out.warnings).toEqual(["each character outside the XML 1.0 range is shown as U+FFFD"]);
  });

  test("an output over maxMemoryMb rejects with E_LIMIT", async () => {
    const size = (await renderJson(job(SOURCE))).bytes.length;
    expect((await renderJson(job(SOURCE, {}, size / 1048576))).bytes.length).toBe(size);
    const error = await rejectionOf(renderJson(job(SOURCE, {}, (size - 1) / 1048576)));
    expect([error.code, error.message]).toEqual(["E_LIMIT", `the json output needs ${size} bytes; the limit of maxMemoryMb is ${size - 1} bytes`]);
  });

  test("the shipped schema file is the schema of the root export, and it rejects a bad output", () => {
    const shipped = JSON.parse(readFileSync(fileURLToPath(new URL("../../src/structure/schemas/decision.schema.json", import.meta.url)), "utf8")) as Schema;
    expect(shipped).toEqual(schema);
    expect(Object.keys(STRUCTURE_SCHEMAS)).toContain("decision");
    const good = dmnToStructure(readDmn(SOURCE));
    expect(validate(schema, good)).toEqual([]);
    const bad = (change: (value: DecisionStructure) => unknown): boolean => {
      const copy = structuredClone(good);
      const changed = change(copy) ?? copy;
      return validate(schema, changed).length > 0;
    };
    expect(bad((v) => ({ ...v, schema: "graph" }))).toBe(true);
    expect(bad((v) => ({ ...v, version: 2 }))).toBe(true);
    expect(bad((v) => ({ ...v, source: "bpmn" }))).toBe(true);
    expect(bad((v) => ({ ...v, name: 1 }))).toBe(true);
    for (const key of ["schema", "version", "source", "nodes", "edges", "tables"] as const) {
      expect([key, bad((v) => { delete (v as Partial<DecisionStructure>)[key]; })]).toEqual([key, true]);
    }
    expect(bad((v) => { v.nodes = []; })).toBe(true);
    expect(bad((v) => { (v.nodes[0] as { kind: string }).kind = "input"; })).toBe(true);
    expect(bad((v) => { delete (v.nodes[0] as Partial<DecisionStructure["nodes"][number]>).name; })).toBe(true);
    expect(bad((v) => { (v.nodes[0] as { id: unknown }).id = 1; })).toBe(true);
    expect(bad((v) => { (v.edges[0] as { kind: string }).kind = "association"; })).toBe(true);
    expect(bad((v) => { v.edges[0]!.source = -1; })).toBe(true);
    expect(bad((v) => { v.edges[0]!.target = 0.5; })).toBe(true);
    expect(bad((v) => { delete (v.edges[0] as Partial<DecisionStructure["edges"][number]>).target; })).toBe(true);
    expect(bad((v) => { v.tables[0]!.node = -1; })).toBe(true);
    expect(bad((v) => { (v.tables[0] as { hitPolicy: string }).hitPolicy = "U"; })).toBe(true);
    expect(bad((v) => { (v.tables[0] as { aggregation: string }).aggregation = "AVG"; })).toBe(true);
    expect(bad((v) => { (v.tables[0]!.inputs[0] as { typeRef: unknown }).typeRef = 1; })).toBe(true);
    expect(bad((v) => { (v.tables[0]!.outputs[0] as { name: unknown }).name = 1; })).toBe(true);
    expect(bad((v) => { (v.tables[0]!.annotations as unknown[])[0] = 1; })).toBe(true);
    expect(bad((v) => { (v.tables[0]!.rules[0]!.inputs as unknown[])[0] = 2; })).toBe(true);
    expect(bad((v) => { delete (v.tables[0]!.rules[0] as Partial<DecisionStructure["tables"][number]["rules"][number]>).outputs; })).toBe(true);
    for (const key of ["node", "hitPolicy", "inputs", "outputs", "annotations", "rules"] as const) {
      expect([key, bad((v) => { delete (v.tables[0] as Partial<DecisionStructure["tables"][number]>)[key]; })]).toEqual([key, true]);
    }
  });

  test("the pair is in the tables: the stage dmn, the backend and the option decision only", async () => {
    expect(findPair("dmn", "json")).toEqual({ type: "dmn", format: "json", stage: "dmn" });
    expect(DEFAULT_REGISTRY["dmn:json"]?.backend).toBe("dmn/structure");
    expect(Object.keys(OPTION_TABLE["dmn:json"])).toEqual(["decision"]);
    const result = await renderIsolated({ type: "dmn", source: SOURCE, format: "json", options: { decision: "risk" } }, NONE);
    expect(result.mime).toBe("application/json");
    expect(result.backend).toBe("dmn/structure");
    expect(parse(result.bytes).tables).toEqual([RISK]);
    const view = await rejectionOf(renderIsolated({ type: "dmn", source: SOURCE, format: "json", options: { view: "table" } as never }, NONE));
    expect(view.code).toBe("E_INPUT");
  });
});

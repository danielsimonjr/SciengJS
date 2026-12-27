import { conformancePaths, containerPaths } from "./conformance-paths.ts";
import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { readModel } from "../../src/model/reader.ts";
import { modelSchema, engineChecks } from "../../src/model/schema.ts";
import { BASE, UNITS, type Vocabulary } from "../../src/model/vocabulary.ts";
import { validate } from "../support/json-schema.ts";

const folder = new URL("../corpus/model/", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, folder), "utf8");
const vocabulary = JSON.parse(read("test-vocabulary.json")) as Vocabulary;
vocabulary.units = new Set<string>(JSON.parse(read("test-units.json")));
const registry = { test: vocabulary };
const schema = modelSchema(registry);
const design = readFileSync(new URL("../../docs/superpowers/specs/2026-11-01-scieng-engine-design.md", import.meta.url), "utf8");

interface Case {
  id: string;
  entry: string;
  results?: Partial<ReturnType<typeof conformancePaths>>;
  path: string;
  error?: string;
  rule?: string;
  engineOnly?: string;
  vector?: string;
  reserved?: string[];
}

test("the core corpus pins its vocabulary and unit table", () => {
  for (const line of read("SHA256SUMS").trim().split("\n")) {
    const [hash, file] = line.split("  ");
    expect(createHash("sha256").update(read(file)).digest("hex")).toBe(hash);
  }
  for (const unit of JSON.parse(read("test-units.json"))) expect(UNITS.has(unit)).toBe(true);
  expect(() => readModel(read("good/empty.json"))).toThrow(expect.objectContaining({ code: "E_UNSUPPORTED" }));
});

const ids = new Set<string>();
for (const name of ["", ...Object.keys(BASE)]) {
  const prefix = name ? "base/" + name + "/" : "";
  const cases: Case[] = JSON.parse(read(prefix + "index.json"));
  test("every conformance file has an index entry for " + (name || "core"), () => {
    const paths = name ? [""] : ["good/", "bad/", "container/"];
    const actual = paths.flatMap(path => readdirSync(new URL(prefix + path, folder))
      .filter(file => file.endsWith(".json") && file !== "index.json").map(file => path + file));
    expect([...new Set(cases.map(item => item.path))].sort()).toEqual(actual.sort());
    for (const item of cases) {
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);
      if (name) expect(Object.hasOwn(BASE[name].kinds, item.entry.slice(name.length + 1))).toBe(true);
      else expect(design.includes("<!-- rule: " + item.entry + " -->")).toBe(true);
      if (item.error) {
        expect(item.rule).toBeTruthy();
        expect(Array.isArray(item.reserved)).toBe(true);
      }
      if (item.vector) {
        const vectors = JSON.parse(read(item.path));
        const vector = vectors.find((v: {name:string}) => v.name === item.vector);
        expect(vector.error).toBe(item.error ?? null);
        if (!item.error) expect(item.results).toEqual(containerPaths(vector.hex));
      }
    }
  });
  for (const item of cases) {
    if (item.vector) continue;
    test("model corpus " + item.id, () => {
      const source = read(prefix + item.path);
      const document = JSON.parse(source);
      const check = () => readModel(source, {}, registry);
      if (item.error) expect(check).toThrow(expect.objectContaining({ code: item.error }));
      else {
        const checked = check();
        expect(checked.model).toEqual(document);
        expect(item.results).toEqual(conformancePaths(checked));
      }
      if (item.engineOnly) expect(Object.hasOwn(engineChecks, item.engineOnly)).toBe(true);
      const failures = validate(schema, document);
      if (item.error && !item.engineOnly) expect(failures.length).toBeGreaterThan(0);
      else expect(failures).toEqual([]);
    });
  }
}

test("schema checks follow deep recursive references without recursion in the test runner", () => {
  let root: object = {};
  for (let i = 0; i < 16000; i++) root = { next: root };
  const link = { $ref: "#/$defs/link" };
  expect(validate({ ...link, $defs: { link: { type: "object", properties: { next: link } } } }, root)).toEqual([]);
});

test("each table column uses the same row axis and length", () => {
  const version = { version: "0.1", minVersion: "0.1" };
  const table = (row: string, second: string, size: number) => JSON.stringify({
    scieng: version,
    vocabularies: { data: { id: "data", required: true, ...version } },
    root: {
      type: "core:table", props: { rowAxis: row },
      children: ["_row", second].map((name, i) => ({
        type: "data:column", props: { values: { shape: [i ? size : 3], dims: [name], dtype: "int32" } },
      })),
    },
  });
  expect(() => readModel(table("_row","_row",3))).not.toThrow();
  for (const bad of [table("_row","_row",4), table("_row","_other",3), table("_other","_row",3)]) {
    expect(() => readModel(bad)).toThrow(expect.objectContaining({ code: "E_INPUT" }));
  }
});

test("a tick requires an explicit vocabulary with the unit code", () => {
  const model = JSON.parse(read("good/axis.json"));
  model.root = { type: "core:axis", props: model.root.children[0].props };
  delete model.vocabularies;
  expect(() => readModel(JSON.stringify(model))).toThrow(expect.objectContaining({ code: "E_INPUT" }));
  model.vocabularies = { unit: { id: "unit", required: true, ...model.scieng } };
  expect(() => readModel(JSON.stringify(model))).not.toThrow();
});

test("a cached level can take only an earlier lowering as its input", () => {
  const model = JSON.parse(read("good/empty.json"));
  const level = (name: string, id: string, input?: string) => ({
    name, input, node: { type: "test:node", id }, origin: "lowering", digest: "sha256:" + "0".repeat(64),
  });
  function check(levels: unknown[]) {
    model.root.levels = levels;
    return readModel(JSON.stringify(model), {}, registry);
  }
  const layout = level("layout","l");
  const drawing = level("drawing","d","l");
  expect(() => check([layout,drawing])).not.toThrow();
  for (const bad of [[drawing,layout],[drawing],[layout,level("drawing","d","d")],[layout,drawing,level("drawing","e")]]) {
    expect(() => check(bad)).toThrow(expect.objectContaining({ code: "E_INPUT" }));
  }
});

test("the schema checks each typed transform and the dimensions of its operands", () => {
  const document = JSON.parse(read("good/definition.json"));
  const use = document.root.children[1];
  for (const [transform, valid] of [
    [[{ type: "translate", value: [1,2] }, {type:"scale",value:[3,2,1]}], true],
    [[{ type: "rotate", value: 30 }], true],
    [[{ type: "matrix", value: Array(16).fill(1) }], true],
    [[{ type: "matrix", value: Array(15).fill(1) }], false],
    [[{ type: "scale", value: [1] }], false],
    [[{ type: "rotate", value: "45" }], false],
    [[{ type: "other", value: 0 }], false],
    [[1,2,3],false],
  ] as const) {
    use.transform = transform;
    expect(validate(schema,document).length === 0).toBe(valid);
    const run = () => readModel(JSON.stringify(document), {}, registry);
    if (valid) expect(run).not.toThrow();
    else expect(run).toThrow(expect.objectContaining({code:"E_INPUT"}));
  }
});

test("the text schema and engine require unambiguous opaque content", () => {
  for (const [props,valid] of [
    [{mediaType:"text/plain",text:"abc"},true],
    [{inputType:"csv",text:"abc"},true],
    [{mediaType:"text/plain",inputType:"dot",text:"abc"},false],
    [{text:"abc"},false],[{inputType:"csv"},false],[undefined,false]
  ] as const) {
    const document = {scieng:{version:"0.1",minVersion:"0.1"},root:{type:"core:opaque",...(props ? {props} : {})}};
    expect(validate(schema,document).length === 0).toBe(valid);
    const read = () => readModel(JSON.stringify(document));
    if (valid) expect(read).not.toThrow();
    else expect(read).toThrow(expect.objectContaining({code:"E_INPUT"}));
  }
});

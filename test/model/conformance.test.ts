import { conformancePaths, containerPaths } from "./conformance-paths.ts";
import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { manifest } from "../../src/model/manifest.ts";
import { readModel, readModelAndDigest, readModelContainer } from "../../src/model/reader.ts";
import { modelSchema, engineChecks } from "../../src/model/schema.ts";
import { BASE, UNITS, type Vocabulary } from "../../src/model/vocabulary.ts";
import { validate } from "../support/json-schema.ts";

const folder = new URL("../corpus/model/", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, folder), "utf8");
const vocabulary = JSON.parse(read("test-vocabulary.json")) as Vocabulary;
vocabulary.units = new Set<string>(JSON.parse(read("test-units.json")));
const registry = { test: vocabulary };
const schema = modelSchema(registry);
const parts = manifest();
const hostileNames = parts.find(part => part.part === "core")!.entries.filter(entry => entry.type === "reserved");

// The corpus rule IDs predate the stable entry links. Several rules can test one field.
const badRules: Record<string, string[]> = {
  "id-grammar": ["f020"], "duplicate-id": ["f020"], "missing-reference": ["check5"],
  "root-only": ["f020"], "closed-object": ["f003"], "property-type": ["f025"],
  "open-key": ["f026"], "missing-ends": ["f023"], "level-origin": ["f036"],
  "array-size": ["f066"], "axis-resolution": ["f067"], "mask-size": ["f069"],
  "array-range": ["f068"], version: ["f008"], rank: ["f066"], period: ["f009"],
  "part-count": ["core-014"], "part-unit": ["core-014"], "tick-unreduced": ["f080"],
  "missing-offset": ["core-011"], "invalid-timescale": ["core-016"], "axis-conflict": ["core-006"],
  "negative-length": ["core-005"], "unit-override": ["f072", "f078"],
  "missing-view": ["f037"], "non-view-target": ["f037"], "missing-loss-level": ["f058"],
  "nested-view": ["f037"], "non-level-target": ["f058"],
};

// Wire rule ids identify individual vectors. Two distinct vectors test the same overlap diagnostic.
const wireErrors: Record<string, string> = {
  "container-vectors-1": "SCNG: invalid JSON region",
  "container-vectors-2": "SCNG: bad JSON padding",
  "container-vectors-5": "SCNG: expected a single run",
  "container-vectors-6": "SCNG: invalid mask tail",
  "container-vectors-7": "SCNG: overlapping record fields",
  "container-vectors-8": "SCNG invalid string bytes",
  "container-records-1": "SCNG: overlapping record fields",
  "container-records-2": "SCNG: invalid record boolean",
};

// Each path selects the actual rejected name. An @ selects a map key.
const nameSlots: Record<string, [string, string]> = {
  "element.id": ["invalid-id", "root.id"],
  "element.type": ["invalid-kind", "root.type"],
  "element.props": ["invalid-property", "root.props.@"],
  "element.data": ["invalid-data", "root.data.@"],
  "document.request": ["invalid-request", "request.@"],
  "document.vocabularies": ["invalid-prefix", "vocabularies.@"],
  "end.role": ["invalid-role", "root.children.0.ends.0.role"],
  "level.name": ["invalid-level", "root.levels.0.name"],
  "array.dims": ["invalid-dim", "root.props.values.dims.0"],
  "core:axis.name": ["invalid-axis", "root.children.0.props.name"],
  "level.view": ["invalid-id", "root.levels.0.view"],
  "level.input": ["invalid-id", "root.levels.1.input"],
  "end.ref": ["invalid-ref", "root.children.0.ends.0.ref"],
  "end.path": ["invalid-id", "root.children.0.ends.0.path.0"],
  "ref.id": ["invalid-ref", "root.children.0.root.props.target.id"],
  "link.id": ["invalid-id", "root.levels.0.node.from.0.id"],
  "loss.level": ["invalid-id", "losses.0.level"],
  "path.id": ["invalid-id", "losses.0.path.id"],
  "core:axis.symbol": ["invalid-axis", "root.children.0.props.symbol"],
  "core:table.rowAxis": ["invalid-axis", "root.props.rowAxis"],
  "core:view.target": ["invalid-ref", "root.children.1.props.target"],
  "reference": ["invalid-ref", "root.props.target"],
};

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
  slot?: string;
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
    const files = actual.flatMap(path => {
      if (!path.startsWith("container/")) return [path];
      const vectors: {name: string}[] = JSON.parse(read(path));
      return vectors.map(vector => path + "#" + vector.name);
    });
    expect(cases.map(item => item.path + (item.vector ? "#" + item.vector : "")).sort()).toEqual(files.sort());
    const covered = new Set<string>();
    for (const item of cases) {
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);
      const part = parts.find(part => part.part === (name || (item.vector ? "container" : "core")))!;
      const entry = part.entries.find(entry => name ? entry.name === item.entry : entry.key === item.entry);
      expect(entry, item.id).toBeDefined();
      if (name) expect(entry!.type).toBe("kind");
      if (item.slot !== undefined) expect(item.slot).toBe(entry!.name);
      if (item.path.startsWith("bad/") || (name && item.path === "bad.json")) expect(item.error).toBeTruthy();
      if (item.error) {
        // P1 has no entries disabled by the freeze. The three forbidden names are permanent.
        expect(item.reserved).toEqual([]);
        if (name) expect(item.rule).toBe("closed-property");
        else if (item.vector) expect(item.rule).toBe(item.id);
        else if (item.rule && Object.hasOwn(badRules, item.rule)) expect(badRules[item.rule]).toContain(item.entry);
        else {
          expect(item.slot).toBe(entry!.name);
          expect(Object.hasOwn(nameSlots, entry!.name), item.id).toBe(true);
          const [rule, path] = nameSlots[entry!.name];
          expect(item.rule).toBe(rule);
          let value = JSON.parse(read(item.path));
          const field = item.path === "bad/axis-root.json" ? "root.props.name" : path;
          for (const key of field.split(".")) value = key === "@" ? Object.keys(value)[0] : value[key];
          const local = ["invalid-kind", "invalid-data", "invalid-request"].includes(rule) ? value.split(":")[1] : value;
          const word = hostileNames.find(entry => entry.name === local);
          expect(word, item.id).toBeDefined();
          covered.add(item.slot + "/" + word!.key);
        }
      }
      if (item.vector) {
        const vectors = JSON.parse(read(item.path));
        const vector = vectors.find((v: {name:string}) => v.name === item.vector);
        expect(vector.error).toBe(item.error ?? null);
        if (item.error) {
          const message = wireErrors[item.rule!];
          expect(message, item.id).toBeDefined();
          expect(() => containerPaths(vector.hex), item.id).toThrow(expect.objectContaining({ code: item.error, message }));
        } else expect(item.results).toEqual(containerPaths(vector.hex));
      }
    }
    if (!name) {
      // A new identifier or reference slot must extend the negative corpus.
      const core = parts.find(part => part.part === "core")!;
      for (const entry of core.entries) {
        if (entry.type === "id" || entry.type === "ref") expect(Object.hasOwn(nameSlots, entry.name), entry.name).toBe(true);
      }
      for (const slot of Object.keys(nameSlots)) {
        for (const word of hostileNames) expect(covered.has(slot + "/" + word.key), slot + "/" + word.name).toBe(true);
      }
      for (const [rule, keys] of Object.entries(badRules)) {
        for (const key of keys) expect(cases.some(item => item.rule === rule && item.entry === key), rule + "/" + key).toBe(true);
      }
    }
  });
  for (const item of cases) {
    if (item.vector) continue;
    test("model corpus " + item.id, () => {
      const source = read(prefix + item.path);
      const document = JSON.parse(source);
      const check = () => readModel(source, {}, registry);
      if (item.error) expect(check).toThrow(expect.objectContaining({ code: item.error, rule: item.rule }));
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

// Derive the next minor from the live manifest so that this test cannot age into a valid case.
for (const { part, version } of parts) {
  const [major, minor] = version.split(".").map(Number);
  if (major !== 0) continue;
  const future = major + "." + (minor + 1);
  const mismatch = expect.objectContaining({
    code: "E_UNSUPPORTED", rule: "version", message: expect.stringContaining(part + " version " + future + ", expected " + version),
  });
  if (part === "container") {
    test("a future container version precedes flags and content", () => {
      const vector = JSON.parse(read("container/vectors.json")).find((v: { name: string }) => v.name === "empty");
      const bytes = Buffer.from(vector.hex, "hex");
      bytes.writeUInt16LE(minor + 1, 10);
      bytes[12] = 1;
      expect(() => readModelContainer(bytes)).toThrow(mismatch);
    });
    continue;
  }
  test("version precedence for " + part, () => {
    const current = parts.find(p => p.part === "core")!.version;
    const core = { version: current, minVersion: current };
    for (const required of part === "core" ? [true] : [true, false]) {
      function doc(minVersion: string) {
        const header = { version: future, minVersion, futureField: 1 };
        const binding = { ...header, id: part, required };
        return JSON.stringify({
          scieng: part === "core" ? header : core,
          vocabularies: part === "core" ? {} : { [part]: binding },
          root: { type: "core:comment" }, futureField: 1,
        });
      }
      for (const reader of [readModel, readModelAndDigest]) {
        expect(() => reader(doc(future))).toThrow(mismatch);
        for (const minimum of [version, major + "." + (minor + 2)]) {
          expect(() => reader(doc(minimum))).toThrow(expect.objectContaining({ code: "E_INPUT", rule: "period" }));
        }
      }
    }
  });
}

test("a current header checks required features before content", () => {
  const current = parts.find(p => p.part === "core")!.version;
  const readFeature = (feature: string) => readModel(JSON.stringify({
    scieng: { version: current, minVersion: current, mustUnderstand: [feature] }, root: { type: "core:comment" },
  }));
  expect(() => readFeature("core:tick.unit")).not.toThrow();
  expect(() => readFeature("core:future")).toThrow(expect.objectContaining({ code: "E_UNSUPPORTED", rule: "feature" }));
});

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

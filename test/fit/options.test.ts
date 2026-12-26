import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { render as plot } from "../../src/plot/backend-json.ts";
import { render as network } from "../../src/network/backend-json.ts";
import { render as mermaid } from "../../src/mermaid/backend-json.ts";
import { render as sysml } from "../../src/sysml/backend-json.ts";
import { STRUCTURE_SCHEMAS } from "../../src/structure/schemas.ts";
import { undeclaredFields, validate as checkSchema, type Schema } from "../support/json-schema.ts";
import { testSettings } from "../support/settings.ts";
import { validate } from "../../trials/t7-universal-fit/core.ts";
import { MAPPINGS } from "../../trials/t7-universal-fit/mappings.ts";
import { VOCABS } from "../../trials/t7-universal-fit/vocab.ts";
import { noCheating } from "../../trials/t7-universal-fit/check.ts";

const backends = { csv: plot, tsv: plot, touchstone: plot, plot, graphml: network, gexf: network, sysml, mermaid };
const file = (path: string) => readFileSync(new URL("../corpus/" + path, import.meta.url), "utf8");

async function run(type: keyof typeof backends, source: string, options: Record<string, unknown>) {
  const result = await backends[type]({ type, format: "json", source, options, settings: testSettings() });
  const json = JSON.parse(new TextDecoder().decode(result.bytes));
  expect(json.version).toBe(1);
  for (const [key, value] of Object.entries(options)) expect(json[key], key).toBe(value);
  const schema = STRUCTURE_SCHEMAS[json.schema as keyof typeof STRUCTURE_SCHEMAS] as Schema;
  expect(checkSchema(schema, json)).toEqual([]);
  expect(undeclaredFields(schema, json)).toEqual([]);
  const mapping = MAPPINGS[json.schema]!;
  const doc = JSON.parse(JSON.stringify(mapping.to(json)));
  expect(validate(doc, VOCABS).errors).toEqual([]);
  expect(mapping.from(doc)).toStrictEqual(json);
  expect(noCheating(json.schema, json, doc).counts.unaccounted).toBe(0);
  return { json, warnings: result.warnings ?? [] };
}

for (const type of ["csv", "tsv"] as const) {
  test(type + " retains explicit fields, including false, without adding defaults", async () => {
    const source = type === "csv" ? "0,2,3\n1,4,5" : "0\t2\t3\n1\t4\t5";
    const options = { x: "1", y: "3,2", header: false, type: "bar", title: "Measures" };
    const out = await run(type, source, options);
    expect(out.json.traces[0].points).toBe(2);
    const plain = await run(type, source, {});
    for (const key of Object.keys(options)) expect(Object.hasOwn(plain.json, key)).toBe(false);
  });
}

test("Touchstone records the quantity, source shape and parameter selection", async () => {
  const source = file("touchstone/antenna.snp");
  const options = { view: "phase", params: "S11", ports: 1, title: "Antenna" };
  await run("touchstone", source, options);
  const plain = await run("touchstone", source, {});
  for (const key of Object.keys(options)) expect(Object.hasOwn(plain.json, key)).toBe(false);
});

for (const type of ["graphml", "gexf"] as const) {
  test(type + " records the label selector even for id", async () => {
    const source = file(type + "/attributes." + type);
    await run(type, source, { label: "id" });
    expect((await run(type, source, {})).json.label).toBeUndefined();
  });
}

for (const [type, source] of [
  ["plot", '{"data":[{"y":[1,2],"bad":1}],"bad":2}'],
  ["mermaid", "classDiagram\nclass B\nunknown one\nunknown two"],
  ["mermaid", "sequenceDiagram\nautonumber\nA->>B: ok\nautonumber"],
  ["sysml", "part def A; action x; action y;"],
] as const) {
  test(type + " counts two skipped constructs in " + source.slice(0, 13), async () => {
    const { warnings } = await run(type, source, { lenient: true });
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toEndWith("(skip 1 of 2)");
    expect(warnings[1]).toEndWith("(skip 2 of 2)");
  });
}

test("explicit strict mode survives, and a Mermaid repair is not a skip", async () => {
  await run("plot", '{"data":[{"y":[1,2]}]}', { lenient: false });
  await run("sysml", "part def S;", { lenient: false });
  await run("mermaid", "stateDiagram-v2\nA --> B", { lenient: false });
  const { warnings } = await run("mermaid", "classDiagram\nunknown line\nclass A {\n +name", { lenient: true });
  expect(warnings[0]).toEndWith("(skip 1 of 1)");
  expect(warnings[1]).not.toContain("(skip");
});

test("the visible skip count includes warnings beyond the stage limit", async () => {
  const unknown = Object.fromEntries(Array.from({ length: 150 }, (_, i) => ["unsupported" + i, i]));
  const { warnings } = await run("plot", JSON.stringify({ data: [{ y: [1, 2] }], ...unknown }), { lenient: true });
  expect(warnings).toHaveLength(101);
  expect(warnings[0]).toEndWith("(skip 1 of 150)");
  expect(warnings[99]).toEndWith("(skip 100 of 150)");
  expect(warnings[100]).toBe("50 more warnings are not shown");
});

import { documents } from "./documents.ts";
import { expect, test } from "bun:test";
import { readModel } from "../../../src/model/reader.ts";
import { encode, decode } from "./mapping.ts";
import { account, scan } from "./audit.ts";
import { fixture, inventory } from "./fixtures.ts";
import { structures } from "./structures.ts";
import { geometry } from "./geometry.ts";
import { science } from "./science.ts";

// Keep duplicate names visible. A spread can silently replace the reader from another group.
const readers = [structures, geometry, science, documents].flatMap(group => Object.entries(group));
test("each fixture belongs to exactly one reader group", () => {
  expect(readers.map(([type]) => type).sort()).toEqual([...inventory.keys()].sort());
});

for (const [type, reader] of readers) {
  test(type + " keeps the native values and their places in a checked P1 model", async () => {
    const bytes = fixture(type);
    const native = await reader(bytes);
    const { doc, registry } = encode(type, bytes.length, native);
    const checked = readModel(JSON.stringify(doc), {}, registry);
    scan(checked);
    const output = decode(checked.model.root);
    expect(account(native, output).leaves).toBeGreaterThan(0);
    expect(output).toStrictEqual(native);
  });
}

test("counts repeated typed leaves and distinguishes signed zero", () => {
  expect(() => account([1,1], [1])).toThrow();
  expect(() => account([0], [-0])).toThrow();
  expect(() => account(["1",1], [1,1])).toThrow();
  const native = [new Float64Array([NaN, Infinity, -Infinity, -0]), null, undefined,
    new Map([["a", new Set([true, false])]]), 42n, ["a", "b"], "Infinity"];
  const { doc, registry } = encode("csv", 100, native);
  const checked = readModel(JSON.stringify(doc), {}, registry);
  expect(decode(checked.model.root)).toStrictEqual(native);
});

test("a domain cannot add a property or hide a reference in a value", async () => {
  const bytes = fixture("dot");
  const { doc, registry } = encode("dot", bytes.length, await structures.dot(bytes));
  doc.root.props = { unregistered: "a" };
  expect(() => readModel(JSON.stringify(doc), {}, registry)).toThrow();
  doc.root.props = { name: "a" };
  expect(() => scan(readModel(JSON.stringify(doc), {}, registry))).toThrow(/reference/);
});

test("YAML mapping keys stay data even when they are not vocabulary names", () => {
  const native = { "lab 2": { "μ/s": true, "a:b": "ok" }, "0": 3 };
  const { doc, registry } = encode("yaml", 42, native);
  const checked = readModel(JSON.stringify(doc), {}, registry);
  scan(checked);
  expect(checked.model.root.props).toBeUndefined();
  expect(decode(checked.model.root)).toStrictEqual(native);
});

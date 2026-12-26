import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { renderWithRegistry } from "../../src/core.ts";
import { type PlySummary, STRUCTURE_SCHEMAS } from "../../src/index.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { validate } from "../support/json-schema.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const examples: Record<string, PlySummary> = {
  "points.ply": { elements: { vertex: 4 }, triangles: 0 },
  "square.ply": { elements: { vertex: 4, face: 1 }, triangles: 2 },
};

for (const [file, expected] of Object.entries(examples)) {
  test("the PLY summary keeps its shape and matches the schema for " + file, async () => {
    const source = readFileSync(new URL("../corpus/ply/" + file, import.meta.url));
    const request = { type: "ply", format: "json", source } as const;
    const result = await renderWithRegistry(request, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    const summary = JSON.parse(new TextDecoder().decode(result.bytes));
    expect(summary).toEqual(expected);
    expect(STRUCTURE_SCHEMAS.ply).toBeDefined();
    expect(validate(STRUCTURE_SCHEMAS.ply, summary)).toEqual([]);
  });
}

test("the PLY schema checks all counts, including custom elements", () => {
  const schema = STRUCTURE_SCHEMAS.ply;
  expect(validate(schema, { elements: { vertex: 1, sample: 0 }, triangles: 0 })).toEqual([]);
  for (const elements of [{}, { vertex: 0 }, { vertex: 1.5 }, { vertex: 1, sample: -1 }, { vertex: 1, face: "2" }]) {
    expect(validate(schema, { elements, triangles: 0 })).not.toEqual([]);
  }
  for (const triangles of [-1, 0.5, null]) {
    expect(validate(schema, { elements: { vertex: 1 }, triangles })).not.toEqual([]);
  }
  expect(validate(schema, { elements: { vertex: 1 } })).not.toEqual([]);
  expect(validate(schema, { triangles: 0 })).not.toEqual([]);
});

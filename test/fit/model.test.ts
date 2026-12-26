import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BINARY_INPUT_TYPES, type InputType } from "../../src/types.ts";
import { render } from "../../src/index.ts";
import { validate } from "./core.ts";
import { MAPPINGS, schemaOf } from "./mappings.ts";
import { VOCABS } from "./vocab.ts";
import { noCheating } from "./check.ts";
import inputs from "./inputs.json" with { type: "json" };

type Sample = (typeof inputs)[number];

async function output({ type, input, options }: Sample) {
  const root = input.startsWith("own-cad/") ? "." : "../..";
  const bytes = readFileSync(resolve(import.meta.dir, root, input));
  const source = BINARY_INPUT_TYPES.includes(type as InputType) || type === "dxf" && bytes.subarray(0,18).toString() === "AutoCAD Binary DXF" ? new Uint8Array(bytes) : bytes.toString("utf8");
  const result = await render({ type, source, format: "json", options } as Parameters<typeof render>[0]);
  return { original:JSON.parse(new TextDecoder().decode(result.bytes)), bytes:bytes.length };
}

test("the R0 sample set covers all 13 views", () => {
  expect(inputs).toHaveLength(177);
  expect(new Set(inputs.map(i => i.schema)).size).toBe(13);
  expect(new Set(inputs.map(i => JSON.stringify(i))).size).toBe(177);
});

for (const [index, sample] of inputs.entries()) {
  test(`fit ${index + 1} of 177 - ${sample.input}`, async () => {
    const {original,bytes} = await output(sample);
    expect(original.schema).toBe(sample.schema);
    const mapping = MAPPINGS[sample.schema]!;
    const document = JSON.parse(JSON.stringify(mapping.to(original)));
    document.source.bytes = bytes;
    expect(validate(document, VOCABS).errors).toEqual([]);
    expect(schemaOf(document)).toBe(sample.schema);
    expect(mapping.from(document)).toStrictEqual(original);
    const walk = noCheating(sample.schema, original, document);
    expect(walk.problems).toEqual([]);
    expect(walk.counts.unaccounted, walk.missing.join(", ")).toBe(0);
  });
}

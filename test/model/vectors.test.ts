import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { modelDigest } from "../../src/model/digest.ts";
import { expandUses } from "../../src/model/expand.ts";
import { readModel, readModelContainer } from "../../src/model/reader.ts";
import type { Vocabulary } from "../../src/model/vocabulary.ts";

const read = (path: string) => JSON.parse(readFileSync(new URL(path,import.meta.url),"utf8"));
const vocabulary: Vocabulary = read("../corpus/model/test-vocabulary.json");
vocabulary.units = new Set(read("../corpus/model/test-units.json"));
const header = read("../corpus/model/good/empty.json");
const checked = (root: unknown) => readModel(JSON.stringify({ ...header, root }), {}, { test: vocabulary });

test("the digest vectors use only the test vocabulary", () => {
  const cases = read("./vectors/digest.json");
  expect(cases.length).toBeGreaterThanOrEqual(5);
  for (const { input, expected } of cases) {
    const model = input.hex ? readModelContainer(Buffer.from(input.hex,"hex")) : input.document ? readModel(JSON.stringify(input.document)) : checked(input);
    expect(modelDigest(model)).toBe(expected);
  }
});

test("the expansion vectors preserve placement order and the scope of each link", () => {
  const cases = read("./vectors/expand.json");
  expect(cases.length).toBeGreaterThanOrEqual(2);
  for (const { input, expected } of cases) {
    const copies = expandUses(checked(input));
    const targets = new Set<string>();
    const actual = copies.map(({ definition, matrix, copy }) => {
      const links: unknown[] = [];
      const first = copy.children?.[0]?.id;
      for (const child of copy.children ?? []) {
        const target = child.props?.target;
        if (target === undefined) continue;
        if (typeof first === "string" && target === first) {
          expect(first).not.toBe("one");
          expect(targets.has(first)).toBe(false);
          targets.add(first);
          links.push("internal");
        } else links.push(target);
      }
      return { definition: definition.id, x: matrix[12], links };
    });
    expect(actual).toEqual(expected);
  }
});

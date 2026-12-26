import { expect, test } from "bun:test";
import { validate } from "./core.ts";
import { MAPPINGS } from "./mappings.ts";
import { VOCABS } from "./vocab.ts";
import { noCheating } from "./check.ts";
import graph from "./graph.json" with { type: "json" };
import original from "./plot.json" with { type: "json" };
import { cases } from "./controls.ts";

for (const [name, reason, mutate] of cases) {
  test(`validator rejects ${name}`, () => {
    const doc = MAPPINGS.graph.to(graph);
    expect(validate(doc, VOCABS).errors).toEqual([]);
    mutate(doc);
    expect(validate(doc, VOCABS).errors).toEqual([expect.stringContaining(reason)]);
  });
}

test("a JSON string in the title evades validation but fails the walk", () => {
  const doc = MAPPINGS.plot.to(original);
  doc.root.props = { title: JSON.stringify(original) };
  delete doc.root.children;
  doc.vocabularies = {chart:doc.vocabularies.chart};
  expect(validate(doc, VOCABS).errors).toEqual([]);
  const walk = noCheating("plot", original, doc);
  expect(walk.problems.join(" ")).toContain("JSON text in a string");
  expect(walk.counts.unaccounted).toBeGreaterThan(0);
  expect(MAPPINGS.plot.from(doc)).not.toStrictEqual(original);
});

test("the walk reports a missing graph label", () => {
  const doc = MAPPINGS.graph.to(graph);
  const node = doc.root.children!.find(child => child.props?.label)!;
  delete node.props!.label;
  expect(noCheating("graph", graph, doc).counts.unaccounted).toBeGreaterThan(0);
  expect(MAPPINGS.graph.from(doc)).not.toStrictEqual(graph);
});

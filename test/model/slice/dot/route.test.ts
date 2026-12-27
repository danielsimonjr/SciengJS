import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dotToGraph, dotToSvg, modelDotToSvg } from "../../../../src/graph/dot.ts";
import { readModel } from "../../../../src/model/reader.ts";
import { dotToModel, registry, writeDot, tokenize } from "./route.ts";

for (const name of ["basic", "styles", "escapes"]) {
  test(name + " keeps the resolved DOT attributes and the complete sanitized drawing", async () => {
    const text = readFileSync(new URL("../../../corpus/dot/" + name + ".dot",import.meta.url),"utf8");
    const doc = await dotToModel(text);
    const checked = readModel(JSON.stringify(doc),{},registry);
    const source = writeDot(checked.model);
    expect(await dotToGraph(source)).toEqual(await dotToGraph(text));
    expect((await modelDotToSvg(source)).svg).toEqual((await dotToSvg(text)).svg);
    const node = checked.model.root.children!.find(n => n.type === "dot:node")!;
    node.props = { ...node.props, label: "Changed" };
    expect((await modelDotToSvg(writeDot(checked.model))).svg).toContain("Changed");
  });
}
test("the scanner keeps comments and accounts for non-ASCII bytes", async () => {
  const input = 'digraph test { /* π */ a -> b; // µ\n }';
  const tokens = tokenize(input);
  expect(tokens.reduce((sum,t) => sum + t.bytes, 0)).toBe(Buffer.byteLength(input));
  expect(tokens.filter(t => t.kind === "comment").length).toBe(2);
  expect((await dotToModel(input)).root.children!.filter(n => n.type === "core:comment")).toHaveLength(2);
  for (const bad of ['"open', '/*', '@']) expect(() => tokenize(bad)).toThrow();
});

test("a name in the header or an attribute cannot supply a node position", async () => {
  const input = "digraph a { rankdir=LR; b -> a; LR; }";
  const doc = await dotToModel(input);
  for (const name of ["a","LR"]) {
    expect(doc.root.children!.find(n => n.key === name)).toHaveProperty("position.start.offset", input.lastIndexOf(name));
  }
});

test("edge positions follow endpoints when Graphviz changes the order", async () => {
  const input = "digraph T { a; b; c; c -> b; a -> c; }";
  const doc = await dotToModel(input);
  const edge = doc.root.children!.find(n => n.ends?.[0].ref === "n0");
  expect(edge).toHaveProperty("position.start.offset", input.lastIndexOf("->"));
});

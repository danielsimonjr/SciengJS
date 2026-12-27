import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dotToModel } from "./dot/route.ts";
import { markdownToModel } from "./markdown/route.ts";
import { dotRanges, pageRanges, type Range } from "./coverage.ts";

function check(source: string, spans: Range[], model: unknown) {
  let offset = 0;
  for (const span of spans) {
    expect(span.start).toBe(offset);
    expect(span.end).toBeGreaterThan(offset);
    offset = span.end;
    if (span.kind === "typed") {
      const field = span.pointer.slice(1).split("/").reduce((o: any, key) => o[key],model);
      expect(field).toBeDefined();
    }
  }
  expect(offset).toBe(Buffer.byteLength(source));
}
for (const name of ["basic","escapes","styles"]) {
  test("every byte of " + name + " DOT has a typed place or is syntax", async () => {
    const src = readFileSync(new URL("../../corpus/dot/" + name + ".dot",import.meta.url),"utf8");
    const model = await dotToModel(src);
    check(src,dotRanges(src,model),model);
    model.root.children![0].key = "shadow";
    expect(() => dotRanges(src,model)).toThrow();
  });
}
test("the Markdown body and DOT fence point into the semantic tree", async () => {
  const src = readFileSync(new URL("../../corpus/markdown/report.md",import.meta.url),"utf8").split("```mermaid")[0];
  const doc = await markdownToModel(src);
  check(src,pageRanges(src,doc),doc);
  expect(() => pageRanges("UNKNOWN" + src,doc)).toThrow();
});
test("a comment is typed and an overwritten label is a gap", async () => {
  const src = 'digraph T { /* π */ a; }';
  const model = await dotToModel(src);
  const ranges = dotRanges(src,model);
  check(src,ranges,model);
  expect(ranges).toContainEqual(expect.objectContaining({ kind: "typed", pointer: "/root/children/1/props/text" }));
  const lost = 'digraph T { a [label="old", label="new"]; }';
  const overwritten = await dotToModel(lost);
  expect(() => dotRanges(lost,overwritten)).toThrow();
});

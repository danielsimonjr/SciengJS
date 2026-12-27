import { expect, test } from "bun:test";
import { dotToModel, tokenize, writeDot } from "./route.ts";

test("DOT token positions count source characters and token sizes count UTF-8 bytes", () => {
  const source = 'α /*x*/ /*y*/\r\n  a->b // --\n "x\\"//z" -.25';
  const tokens = tokenize(source);
  expect(tokens.map(t => t.text).join("")).toBe(source);
  expect(tokens[0]).toMatchObject({ kind: "word", text: "α", bytes: 2 });
  expect(tokens.filter(t => t.kind === "comment").map(t => t.text)).toEqual(["/*x*/", "/*y*/", "// --"]);
  expect(tokens[7]).toEqual({ kind: "syntax", text: "->", bytes: 2, start: { line: 2, column: 4, offset: 18 } });
  expect(tokens[12]).toEqual({ kind: "word", text: '"x\\"//z"', bytes: 8, start: { line: 3, column: 2, offset: 29 } });
  expect(tokens.at(-1)).toMatchObject({ kind: "word", text: "-.25" });
  for (const s of ["a @ b", "a /*unfinished", 'a "bad']) expect(() => tokenize(s)).toThrow();
});

test("the writer selects ends by role, quotes every name and omits comments", async () => {
  const model = await dotToModel('graph Test { rankdir=LR; /*abc*/ a -- b [label="π"]; }');
  const children = model.root.children!;
  const edge = children.find(n => n.type === "dot:edge")!;
  expect(edge.position).toEqual({ start: { line: 1, column: 36, offset: 35 } });
  expect(children.find(n => n.type === "core:comment")).toHaveProperty("props.text", "/*abc*/");
  edge.ends!.reverse();
  children[0].key = 'a"b"c';
  expect(writeDot(model)).toBe([
    'graph "Test" {', 'rankdir="LR";', '"a\\"b\\"c";', '"b";', '"a\\"b\\"c" -- "b" [label="π"];', "}",
  ].join("\n"));
});

test("the writer rejects unsafe quoted values and undeclared slots", async () => {
  const model = await dotToModel("digraph G { a -> b; }");
  const node = model.root.children![0];
  for (const label of ["a\\", "a\nb", "a\rb", "a\0b", 'a\\"b', 2]) {
    node.props = { label };
    expect(() => writeDot(model)).toThrow("invalid DOT string");
  }
  node.props = { href: "outside" };
  expect(() => writeDot(model)).toThrow("unsupported graph slot");
});

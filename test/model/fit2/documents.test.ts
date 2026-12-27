import { expect, test } from "bun:test";
import { documents, documentPositions } from "./documents.ts";
import { fixture } from "./fixtures.ts";

test("formulae retain XML trees and mark positions only for original sources", async () => {
  expect(documentPositions.slice().sort()).toEqual(["html", "lean", "markdown", "mathml", "tikz"]);
  const math = await documents.math(fixture("math"));
  expect(math).toHaveProperty("root.local", "math");
  expect(math).toHaveProperty("root.children.0");
  const xml = await documents.mathml(fixture("mathml"));
  expect(xml).toHaveProperty("root.children.0.local", "semantics");
  expect(xml).toHaveProperty("elements", 44);
  expect(xml).toHaveProperty("textChars", 34);
  expect(xml).not.toHaveProperty("text");
});

test("document readers retain fences, output cells and HTML locations without parent cycles", async () => {
  const md = await documents.markdown(fixture("markdown"));
  expect(md).toHaveProperty("blocks.3.language", "dot");
  expect(md).toHaveProperty("blocks.3.line", 7);
  const notebook = await documents.ipynb(fixture("ipynb"));
  expect(notebook).toHaveProperty("cells.length", 10);
  expect(notebook).toHaveProperty("cells.3.outputs.0.data.image/png");
  const html = await documents.html(fixture("html"));
  expect(html).toHaveProperty("document.childNodes.1.tagName", "html");
  expect(html).toHaveProperty("document.childNodes.1.sourceCodeLocation.startLine", 2);
  expect(() => JSON.stringify(html)).not.toThrow();
});

test("TikZ retains the preamble, bundle decisions and commands with grouped arguments", async () => {
  const picture = await documents.tikz(fixture("tikz"));
  expect(picture).toHaveProperty("libraries", ["calc", "positioning"]);
  expect(picture).toHaveProperty("loaded", ["amsmath"]);
  expect(picture).toHaveProperty("tokens.0.command", "usepackage");
  expect(picture).toHaveProperty("tokens.1.group.0.text", "amsmath");
  expect(picture).toHaveProperty("tokens", expect.arrayContaining([expect.objectContaining({ command: "draw" })]));
  expect(() => documents.tikz(new TextEncoder().encode("\\node{x"))).toThrow();
});

test("Lean declarations keep qualified names and source lines", async () => {
  const outline = await documents.lean(fixture("lean"));
  expect(outline).toEqual({
    imports: ["Std"],
    declarations: [
      { kind: "def", name: "Demo.succOf", line: 6 },
      { kind: "theorem", name: "Demo.succOf_zero", line: 8 },
    ],
  });
});

test("YAML keeps booleans, Unicode, lists and null values", async () => {
  const data = await documents.yaml(fixture("yaml"));
  expect(data).toEqual({
    sensor: "T-07", active: true, unit: "°C",
    samples: [{ time: 0, value: 21.5 }, { time: 1, value: null }],
    limits: [0, 50],
  });
});

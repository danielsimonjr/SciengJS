// The DOT writer of the DMN requirements diagram: one shape for each node kind and one line style for each requirement kind.
import { describe, expect, test } from "bun:test";
import { dmnToDot } from "../../src/dmn/dot.ts";
import { DMN_NAMESPACES, readDmn, type DmnModel } from "../../src/dmn/model.ts";
import { dotToSvg } from "../../src/graph/dot.ts";

const file = (body: string, extra = ""): string => `<definitions xmlns="${DMN_NAMESPACES["1.3"]}"${extra}>${body}</definitions>`;
const HEAD = ["digraph dmn {", "  rankdir=BT;", "  node [fontsize=11];", "  edge [arrowsize=0.8];"];

describe("dmnToDot", () => {
  test("each node kind has its shape and each requirement kind has its line", () => {
    const model = readDmn(
      file(
        `<inputData id="i" name="In"/><knowledgeSource id="s" name="Src"/><businessKnowledgeModel id="b" name="Bkm"/>` +
          `<decision id="d" name="Dec"><informationRequirement><requiredInput href="#i"/></informationRequirement>` +
          `<knowledgeRequirement><requiredKnowledge href="#b"/></knowledgeRequirement>` +
          `<authorityRequirement><requiredAuthority href="#s"/></authorityRequirement></decision>`,
        ` name="Model"`,
      ),
    );
    expect(dmnToDot(model).split("\n")).toEqual([
      ...HEAD,
      `  label="Model";`,
      "  labelloc=t;",
      `  n0 [shape=oval, label="In"];`,
      `  n1 [shape=note, label="Src"];`,
      `  n2 [shape=octagon, label="Bkm"];`,
      `  n3 [shape=box, label="Dec"];`,
      "  n0 -> n3;",
      "  n2 -> n3 [style=dashed, arrowhead=open];",
      "  n1 -> n3 [style=dashed, arrowhead=dot];",
      "}",
      "",
    ]);
  });

  test("a model with no name has no title", () => {
    expect(dmnToDot(readDmn(file(`<decision id="d"/>`))).split("\n")).toEqual([...HEAD, `  n0 [shape=box, label="d"];`, "}", ""]);
  });

  test("a name cannot end its string or add an attribute", () => {
    const model: DmnModel = {
      version: "1.3",
      name: `a"]; x [label="b`,
      nodes: [{ key: 0, kind: "decision", name: `q" shape=star \\ & <b>\r\nnext\tend` }],
      requirements: [],
      warnings: [],
    };
    const lines = dmnToDot(model).split("\n");
    expect(lines[4]).toBe(`  label="a\\"]; x [label=\\"b";`);
    expect(lines[6]).toBe(`  n0 [shape=box, label="q\\" shape=star \\\\ &amp; <b>\\nnext end"];`);
  });

  test("the graph stage draws the DOT with each name", async () => {
    const model = readDmn(file(`<inputData id="i" name="A &amp; B"/><decision id="d" name="&lt;b&gt;Dec&lt;/b&gt;"><informationRequirement><requiredInput href="#i"/></informationRequirement></decision>`));
    const drawn = await dotToSvg(dmnToDot(model));
    expect(drawn.svg).toContain(">A &amp; B</text>");
    expect(drawn.svg).toContain(">&lt;b&gt;Dec&lt;/b&gt;</text>");
    expect(drawn.svg).toContain("<ellipse");
    expect(drawn.warnings).toEqual([]);
  });
});

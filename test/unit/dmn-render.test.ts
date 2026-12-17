// The render of a DMN source: the options decision and view, the choice of the view, and the warnings.
import { describe, expect, test } from "bun:test";
import { DMN_NAMESPACES } from "../../src/dmn/model.ts";
import { DMN_VIEWS, readDmnOptions, renderDmnSvg } from "../../src/dmn/render.ts";
import { rejection, rejectionOf } from "../support/rejections.ts";

const file = (body: string): string => `<definitions xmlns="${DMN_NAMESPACES["1.3"]}" name="Model">${body}</definitions>`;
const TABLE = (output: string): string => `<decisionTable><output name="${output}"/><rule><outputEntry><text>1 + 1</text></outputEntry></rule></decisionTable>`;
const ONE = file(`<inputData id="i" name="Input"/><decision id="d" name="First">${TABLE("alpha")}</decision>`);
const TWO = file(`<decision id="d" name="First">${TABLE("alpha")}</decision><decision id="e" name="Second">${TABLE("beta")}</decision><decision id="f" name="Third"/>`);
const NONE = file(`<inputData id="i" name="Input"/><decision id="f" name="Third"><informationRequirement><requiredInput href="#i"/></informationRequirement></decision>`);

describe("readDmnOptions", () => {
  test("the views are auto, diagram and table, and the default is auto", () => {
    expect(DMN_VIEWS).toEqual(["auto", "diagram", "table"]);
    expect(readDmnOptions({})).toEqual({ view: "auto" });
    expect(readDmnOptions({ view: undefined, decision: undefined })).toEqual({ view: "auto" });
    expect(readDmnOptions({ view: "table", decision: "d" })).toEqual({ view: "table", decision: "d" });
    expect(readDmnOptions({ view: "diagram" })).toEqual({ view: "diagram" });
  });

  test("a bad option rejects with E_INPUT", () => {
    const of = (options: Record<string, unknown>): string[] => {
      const err = rejection(() => readDmnOptions(options));
      return [err.code, err.message];
    };
    expect(of({ view: "tables" })).toEqual(["E_INPUT", "option view must be auto, diagram or table"]);
    expect(of({ view: 1 })).toEqual(["E_INPUT", "option view must be auto, diagram or table"]);
    expect(of({ decision: 1 })).toEqual(["E_INPUT", "option decision must be the id of a decision, as a text of 1 to 256 characters"]);
    expect(of({ decision: "" })).toEqual(["E_INPUT", "option decision must be the id of a decision, as a text of 1 to 256 characters"]);
    expect(of({ decision: "x".repeat(257) })[0]).toBe("E_INPUT");
    expect(readDmnOptions({ decision: "x".repeat(256) }).decision?.length).toBe(256);
    expect(of({ scale: 2 })).toEqual(["E_INPUT", "dmn takes no option scale"]);
    expect(of({ decision: "d", view: "diagram" })).toEqual(["E_INPUT", "the option decision is not for the view diagram"]);
  });
});

describe("renderDmnSvg: the view", () => {
  test("a file with one decision table gives that table", async () => {
    const result = await renderDmnSvg(ONE);
    expect(result.view).toBe("table");
    expect(result.svg).toContain(">First</text>");
    expect(result.svg).toContain(">alpha</text>");
    expect(result.svg).not.toContain("Input");
    expect([result.width, result.height]).toEqual([101, 102]);
    expect(result.warnings).toEqual([]);
  });

  test("a FEEL expression of the file is in the SVG as text, with no evaluation", async () => {
    const result = await renderDmnSvg(ONE);
    expect(result.svg).toContain(">1 + 1</text>");
    expect(result.svg).not.toContain(">2</text>");
  });

  test("a file with two decision tables gives the requirements diagram", async () => {
    const result = await renderDmnSvg(TWO);
    expect(result.view).toBe("diagram");
    expect(result.svg).toContain(">First</text>");
    expect(result.svg).toContain(">Second</text>");
    expect(result.svg).toContain(">Third</text>");
    expect(result.svg).toContain(">Model</text>");
    expect(result.svg).not.toContain("alpha");
    expect(result.width).toBeUndefined();
  });

  test("a file with no decision table gives the requirements diagram", async () => {
    const result = await renderDmnSvg(NONE);
    expect(result.view).toBe("diagram");
    expect(result.svg).toContain("<ellipse");
    expect(result.svg).toContain(">Input</text>");
  });

  test("the option decision selects the table of one decision", async () => {
    const result = await renderDmnSvg(TWO, { decision: "e" });
    expect(result.view).toBe("table");
    expect(result.svg).toContain(">Second</text>");
    expect(result.svg).toContain(">beta</text>");
    expect(result.svg).not.toContain("alpha");
    expect((await renderDmnSvg(TWO, { decision: "d", view: "table" })).svg).toContain(">alpha</text>");
    expect((await renderDmnSvg(TWO, { decision: "d", view: "auto" })).svg).toContain(">alpha</text>");
  });

  test("the view diagram gives the diagram of a file with one table", async () => {
    const result = await renderDmnSvg(ONE, { view: "diagram" });
    expect(result.view).toBe("diagram");
    expect(result.svg).toContain(">Input</text>");
    expect(result.svg).not.toContain("alpha");
  });

  test("the view table gives the one table of the file", async () => {
    expect((await renderDmnSvg(ONE, { view: "table" })).view).toBe("table");
  });

  test("each fault of an option rejects with E_INPUT and no position", async () => {
    const of = async (source: string, options: Record<string, unknown>): Promise<unknown[]> => {
      const err = await rejectionOf(renderDmnSvg(source, options));
      return [err.code, err.message, err.line];
    };
    expect(await of(TWO, { decision: "x" })).toEqual(["E_INPUT", `the option decision names no decision of the file: "x"`, undefined]);
    expect(await of(ONE, { decision: "i" })).toEqual(["E_INPUT", `the option decision names no decision of the file: "i"`, undefined]);
    expect(await of(TWO, { decision: "f" })).toEqual(["E_INPUT", `the decision "f" has no decision table`, undefined]);
    expect(await of(TWO, { view: "table" })).toEqual(["E_INPUT", "the view table needs the option decision, because the file holds 2 decision tables", undefined]);
    expect(await of(NONE, { view: "table" })).toEqual(["E_INPUT", "the view table needs the option decision, because the file holds 0 decision tables", undefined]);
    expect(await of(TWO, { decision: "d", view: "diagram" })).toEqual(["E_INPUT", "the option decision is not for the view diagram", undefined]);
  });

  test("a fault of the source comes before a fault of the option decision", async () => {
    const err = await rejectionOf(renderDmnSvg(TWO.replace(`name="beta"/>`, `name="beta"/><rule/>`), { decision: "x" }));
    expect([err.code, err.line]).toEqual(["E_INPUT", 1]);
  });
});

describe("renderDmnSvg: the warnings", () => {
  test("the warnings of the mapper come first, then the warning of the cut cells", async () => {
    const long = "word ".repeat(100);
    const source = file(`<decision id="d" name="First"><decisionTable preferredOrientation="CrossTable"><output name="o"/><rule><outputEntry><text>${long}</text></outputEntry></rule><rule><outputEntry><text>${long}</text></outputEntry></rule></decisionTable></decision>`);
    const result = await renderDmnSvg(source);
    expect(result.warnings).toEqual(["line 1: the engine draws each rule as a row, not as CrossTable", "the table cuts the text of 2 cells; each cut text ends with ..."]);
    const one = await renderDmnSvg(file(`<decision id="d"><decisionTable><output name="o"/><rule><outputEntry><text>${long}</text></outputEntry></rule></decisionTable></decision>`));
    expect(one.warnings).toEqual(["the table cuts the text of 1 cell; each cut text ends with ..."]);
  });

  test("the diagram keeps the warnings of the mapper", async () => {
    const result = await renderDmnSvg(file(`<decision id="d"/><textAnnotation/>`));
    expect(result.warnings).toEqual(["line 1: the engine does not draw the element textAnnotation (1 in the file)"]);
  });

  test("a markup text in a name or a cell adds no element to the SVG", async () => {
    const attack = `&lt;script&gt;alert(1)&lt;/script&gt;`;
    const source = file(`<decision id="d" name="${attack}"><decisionTable><output name="${attack}"/><rule><outputEntry><text>${attack}</text></outputEntry></rule></decisionTable></decision>`);
    for (const view of ["table", "diagram"]) {
      const result = await renderDmnSvg(source, { view });
      expect(result.svg).not.toContain("<script");
      expect(result.svg).toContain("&lt;script&gt;");
    }
  });
});

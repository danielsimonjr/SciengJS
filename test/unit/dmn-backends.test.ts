// The dmn pairs through the public render: the backends, the options of the table, the positions of an error and the check.
import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { DMN_NAMESPACES } from "../../src/dmn/model.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { rejectionOf } from "../support/rejections.ts";
import { renderIsolated } from "../support/test-registry.ts";

const NS = DMN_NAMESPACES["1.3"];
const TABLE = (output: string, entry = "1 + 1"): string => `<decisionTable><output name="${output}"/><rule><outputEntry><text>${entry}</text></outputEntry></rule></decisionTable>`;
const SOURCE = `<dmn:definitions xmlns:dmn="${NS}" name="Model">\n<dmn:inputData id="i" name="Order data"/><dmn:decision id="d" name="Price check"><dmn:informationRequirement><dmn:requiredInput href="#i"/></dmn:informationRequirement>${TABLE("alpha").replace(/<(\/?)/g, "<$1dmn:")}</dmn:decision><dmn:decision id="e" name="Second">${TABLE("beta").replace(/<(\/?)/g, "<$1dmn:")}</dmn:decision></dmn:definitions>`;
const NONE = { allowNetwork: "none" } as const;
const BROWSER = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = BROWSER !== "" && existsSync(BROWSER);
const scratch = makeScratch("scieng-dmn-png-");
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => removeScratch(scratch));

describe("dmn through render", () => {
  test("svg of a file with two tables is the requirements diagram of the graph stage", async () => {
    const result = await renderIsolated({ type: "dmn", source: SOURCE, format: "svg" }, NONE);
    expect(result.mime).toBe("image/svg+xml");
    expect(result.backend).toBe("dmn/graph");
    const svg = new TextDecoder().decode(result.bytes);
    expect(svg).toContain(">Price check</text>");
    expect(svg).toContain(">Order data</text>");
    expect(svg).toContain(">Model</text>");
    expect(svg).not.toContain("alpha");
    expect(result.warnings).toEqual([]);
  });

  test("the option decision gives the table of that decision, with its expression as text", async () => {
    const result = await renderIsolated({ type: "dmn", source: SOURCE, format: "svg", options: { decision: "e" } }, NONE);
    const svg = new TextDecoder().decode(result.bytes);
    expect(svg).toContain(">Second</text>");
    expect(svg).toContain(">beta</text>");
    expect(svg).toContain(">1 + 1</text>");
    expect(svg).not.toContain(">2</text>");
    expect(svg).not.toContain("alpha");
  });

  test("the option table has decision and view for each dmn pair", () => {
    expect(OPTION_TABLE["dmn:svg"].decision).toEqual({ kind: "string", minLength: 1, maxLength: 256, doc: "The `id` of the decision whose table the engine draws." });
    expect(OPTION_TABLE["dmn:pdf"].view.values).toEqual(["auto", "diagram", "table"]);
    expect(Object.keys(OPTION_TABLE["dmn:jpeg"])).toEqual(["decision", "view", "scale", "quality"]);
  });

  test("a bad option rejects before the source is read", async () => {
    const bad = "<not xml";
    const view = await rejectionOf(renderIsolated({ type: "dmn", source: bad, format: "svg", options: { view: "bdd" } as never }, NONE));
    expect([view.code, view.message.includes("view")]).toEqual(["E_INPUT", true]);
    const long = await rejectionOf(renderIsolated({ type: "dmn", source: bad, format: "svg", options: { decision: "x".repeat(257) } }, NONE));
    expect(long.code).toBe("E_INPUT");
    const scale = await rejectionOf(renderIsolated({ type: "dmn", source: bad, format: "svg", options: { scale: 2 } as never }, NONE));
    expect(scale.message).toContain("takes no option scale");
    const both = await rejectionOf(renderIsolated({ type: "dmn", source: bad, format: "svg", options: { decision: "d", view: "diagram" } }, NONE));
    expect([both.code, both.message]).toEqual(["E_INPUT", "the option decision is not for the view diagram"]);
  });

  test("an option decision that names no decision rejects with E_INPUT", async () => {
    const err = await rejectionOf(renderIsolated({ type: "dmn", source: SOURCE, format: "svg", options: { decision: "i" } }, NONE));
    expect([err.code, err.message, err.line]).toEqual(["E_INPUT", `the option decision names no decision of the file: "i"`, undefined]);
  });

  test("a byte source rejects, because the input type takes text", async () => {
    const err = await rejectionOf(renderIsolated({ type: "dmn", source: new TextEncoder().encode(SOURCE), format: "svg" }, NONE));
    expect([err.code, err.message]).toEqual(["E_INPUT", "dmn takes text, not bytes"]);
  });

  test("png of a table and png of the diagram have the PNG signature", async () => {
    const table = await renderIsolated({ type: "dmn", source: SOURCE, format: "png", options: { decision: "d", scale: 2 } }, { ...NONE, assetsUrl: ASSETS });
    expect([...table.bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(table.backend).toBe("dmn/graph+raster/resvg");
    // The width of the image is in the header. The title has 11 characters of 9 pixels and two margins of 10: 119 CSS pixels, at the scale 2.
    expect(new DataView(table.bytes.buffer, table.bytes.byteOffset).getUint32(16)).toBe(238);
    const diagram = await renderIsolated({ type: "dmn", source: SOURCE, format: "png" }, { ...NONE, assetsUrl: ASSETS });
    expect([...diagram.bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  test("an error of the XML reader keeps its code, its line and its column through the worker", async () => {
    const err = await rejectionOf(renderIsolated({ type: "dmn", source: `<?xml version="1.0"?>\n  <!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/hostname">]>\n${SOURCE}`, format: "svg" }, NONE));
    expect([err.code, err.line, err.column]).toEqual(["E_INPUT", 2, 3]);
    expect(err.message).toBe("line 2: a DOCTYPE declaration is not permitted; the reader reads no DTD and expands no entity");
  });

  test("an href that names no element keeps its position through the worker", async () => {
    const err = await rejectionOf(renderIsolated({ type: "dmn", source: SOURCE.replace(`href="#i"`, `href="#u"`), format: "svg" }, NONE));
    expect([err.code, err.line, err.column]).toEqual(["E_INPUT", 2, 110]);
    expect(err.message).toBe(`line 2: the href "#u" of the requiredInput names no element of the file`);
  });

  test("a limit of a table is E_LIMIT through the worker, also for a table that the render does not draw", async () => {
    const source = SOURCE.replace("beta", "x".repeat(1001));
    const err = await rejectionOf(renderIsolated({ type: "dmn", source, format: "svg", options: { decision: "d" } }, NONE));
    expect([err.code, err.line]).toEqual(["E_LIMIT", 2]);
    expect(err.message).toBe("line 2: the name of the output has 1001 characters; the limit is 1000");
  });

  test("a png scale over the maximum rejects", async () => {
    const scale = await rejectionOf(renderIsolated({ type: "dmn", source: SOURCE, format: "png", options: { scale: 1000 } }, { ...NONE, assetsUrl: ASSETS }));
    expect(scale.code).toBe("E_INPUT");
  });

  test("the pdf of a table over the page limit rejects with E_LIMIT before the browser starts", async () => {
    const rules = `<rule><outputEntry><text>a\nb\nc</text></outputEntry></rule>`.repeat(300);
    const source = `<definitions xmlns="${NS}"><decision id="d"><decisionTable><output name="o"/>${rules}</decisionTable></decision></definitions>`;
    const err = await rejectionOf(renderIsolated({ type: "dmn", source, format: "pdf" }, { ...NONE, browser: "/no/such/browser" }));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("the pdf page of a decision table is at most 16384 CSS pixels on each side; this table has width 87 and height 18074");
  });

  test.skipIf(!haveBrowser)("pdf, webp and jpeg of a table come from the browser stage", async () => {
    const options = { decision: "d" };
    const pdf = await renderIsolated({ type: "dmn", source: SOURCE, format: "pdf", options }, { ...NONE, browser: BROWSER });
    expect(new TextDecoder().decode(pdf.bytes.slice(0, 5))).toBe("%PDF-");
    expect(pdf.backend).toBe("dmn/graph+browser/chromium");
    const webp = await renderIsolated({ type: "dmn", source: SOURCE, format: "webp", options: { ...options, quality: 80 } }, { ...NONE, browser: BROWSER, assetsUrl: ASSETS });
    expect(new TextDecoder().decode(webp.bytes.slice(8, 12))).toBe("WEBP");
    const jpeg = await renderIsolated({ type: "dmn", source: SOURCE, format: "jpeg", options: { view: "diagram" } }, { ...NONE, browser: BROWSER, assetsUrl: ASSETS });
    expect([...jpeg.bytes.slice(0, 2)]).toEqual([0xff, 0xd8]);
  }, 120000);
});

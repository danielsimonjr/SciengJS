import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkSource } from "../../src/check/stages.ts";
import { capabilitiesWithRegistry } from "../../src/core.ts";
import { dxfToDrawing, render as renderJson } from "../../src/dxf/backend-json.ts";
import { render as renderPdf } from "../../src/dxf/backend-pdf.ts";
import { render as renderSvg } from "../../src/dxf/backend-svg.ts";
import { readDxf } from "../../src/dxf/reader.ts";
import { renderDxfSvg } from "../../src/dxf/render.ts";
import { writeDxf } from "../../src/mesh/dxf.ts";
import { findPair, PAIRS } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { STRUCTURE_SCHEMAS } from "../../src/structure/schemas.ts";
import { INPUT_TYPES, OUTPUT_FORMATS } from "../../src/types.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { dxfFile, entities, section } from "../support/dxf.ts";
import { undeclaredFields, validate, type Schema } from "../support/json-schema.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { ISOLATED_CONFIG_DEPS, renderIsolated } from "../support/test-registry.ts";

const SOURCE = entities(0, "LINE", 10, 0, 20, 0, 11, 100, 21, 50);
const NONE = { allowNetwork: "none" } as const;
/** A path with no file. A render that reaches the browser launch rejects with E_STAGE_MISSING and names this path. */
const NO_BROWSER = "C:/scieng-test-no-browser/chrome.exe";
const BROWSER = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = BROWSER !== "" && existsSync(BROWSER);
const scratch = makeScratch("scieng-dxf-png-");
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => removeScratch(scratch));
const LIMITS = { maxMathChars: 20000, maxChemChars: 2000, maxCadNodes: 10000, maxCadFacets: 2000000 };
const job = (format: WorkerJob["request"]["format"], source: string, options: Record<string, unknown> = {}): WorkerJob["request"] => ({
  type: "dxf",
  format,
  source,
  options,
  settings: testSettings({ browser: NO_BROWSER }),
});
const text = (bytes: Uint8Array): string => new TextDecoder("utf-8", { fatal: true }).decode(bytes);

/** The width and the height of a PNG, from its header. */
function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

describe("the name dxf is an input type and an output format", () => {
  test("the two lists hold the name, and no pair goes from dxf to dxf", () => {
    expect(INPUT_TYPES).toContain("dxf");
    expect(OUTPUT_FORMATS).toContain("dxf");
    expect(findPair("dxf", "dxf")).toBeUndefined();
    expect(Object.hasOwn(DEFAULT_REGISTRY, "dxf:dxf")).toBe(false);
  });

  test("the pairs of the input type and the pairs of the output format are two sets", () => {
    expect(PAIRS.filter((pair) => pair.type === "dxf").map((pair) => pair.format)).toEqual(["svg", "png", "webp", "jpeg", "pdf", "json", "scng", "model"]);
    expect(PAIRS.filter((pair) => pair.format === "dxf").map((pair) => pair.type)).toEqual(["step", "iges", "brep", "stl", "glb", "usda", "usdc", "usdz", "obj", "3mf", "cad", "lean", "yaml"]);
  });

  test("a request from dxf to dxf rejects with E_UNSUPPORTED", async () => {
    const err = await rejectionOf(renderIsolated({ type: "dxf", source: SOURCE, format: "dxf" }, NONE));
    expect(err.code).toBe("E_UNSUPPORTED");
  });

  test("the mesh pairs still write a drawing, and the mime type of the output format did not change", async () => {
    const cad = JSON.stringify({ version: 1, model: { type: "cube", size: [10, 20, 30] } });
    const out = await renderIsolated({ type: "cad", source: cad, format: "dxf" }, NONE);
    expect(out.mime).toBe("image/vnd.dxf");
    expect(out.backend).toBe("mesh/manifold+dxf");
    const svg = await renderIsolated({ type: "dxf", source: text(out.bytes), format: "svg" }, NONE);
    expect(svg.mime).toBe("image/svg+xml");
    expect(svg.backend).toBe("dxf/svg");
  });
});

describe("the dxf pairs in the registry", () => {
  test("each pair is built in, and its module file exists", () => {
    const backends = { svg: "dxf/svg", png: "dxf/svg+raster/resvg", pdf: "dxf/svg+browser/chromium", json: "dxf/structure" };
    for (const [format, backend] of Object.entries(backends)) {
      const entry = DEFAULT_REGISTRY[`dxf:${format}`];
      expect(entry?.backend).toBe(backend);
      expect(entry?.moduleUrl).toContain(`/dxf/backend-${format}.`);
      expect(existsSync(fileURLToPath(entry!.moduleUrl))).toBe(true);
    }
    for (const format of ["webp", "jpeg"]) {
      const entry = DEFAULT_REGISTRY[`dxf:${format}`];
      expect(entry?.backend).toBe("dxf/svg+browser/chromium");
      expect(entry?.moduleUrl).toContain("/browser/backend-svg-image.");
    }
  });

  test("svg, png and json need the dxf stage and are ready, and webp, jpeg and pdf need the browser stage", async () => {
    const caps = await capabilitiesWithRegistry({}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    const of = (format: string) => caps.find((c) => c.type === "dxf" && c.format === format);
    for (const format of ["svg", "png", "json"]) expect(of(format)).toMatchObject({ stage: "dxf", ready: true });
    for (const format of ["webp", "jpeg", "pdf"]) expect(of(format)).toMatchObject({ stage: "browser", ready: false });
  });
});

describe("dxf through render", () => {
  test("svg is the drawing of the stage, with the mime type and the backend name", async () => {
    const result = await renderIsolated({ type: "dxf", source: SOURCE, format: "svg" }, NONE);
    expect(result.mime).toBe("image/svg+xml");
    expect(result.backend).toBe("dxf/svg");
    expect(text(result.bytes)).toBe(renderDxfSvg(SOURCE, {}).svg);
    expect(result.warnings).toEqual([]);
  });

  test("the options width, height and layers select the drawing", async () => {
    const options = { width: 300, height: 200, layers: "0" };
    const result = await renderIsolated({ type: "dxf", source: SOURCE, format: "svg", options }, NONE);
    expect(text(result.bytes)).toBe(renderDxfSvg(SOURCE, { width: 300, height: 200, layers: ["0"] }).svg);
    expect(text(result.bytes)).toContain('width="300" height="200"');
  });

  test("the warnings of the reader and of the expansion come through the worker", async () => {
    const source = entities(0, "LINE", 62, 40, 10, 0, 20, 0, 11, 1, 21, 1, 0, "HATCH");
    const result = await renderIsolated({ type: "dxf", source, format: "svg" }, NONE);
    expect(result.warnings).toEqual(["the engine does not draw the entity kind HATCH: 1 skipped", "a colour index outside 1 to 9 draws black: 1 entities"]);
  });

  test("a source with a byte order mark and with CR LF line ends reads", async () => {
    const result = await renderIsolated({ type: "dxf", source: "\uFEFF" + SOURCE.replaceAll("\n", "\r\n"), format: "svg" }, NONE);
    expect(text(result.bytes)).toBe(renderDxfSvg(SOURCE, {}).svg);
  });

  test("png has the size of the page, and the option scale multiplies it", async () => {
    const one = await renderIsolated({ type: "dxf", source: SOURCE, format: "png" }, { ...NONE, assetsUrl: ASSETS });
    expect([...one.bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(one.backend).toBe("dxf/svg+raster/resvg");
    expect(pngSize(one.bytes)).toEqual({ width: 800, height: 416 });
    const two = await renderIsolated({ type: "dxf", source: SOURCE, format: "png", options: { scale: 2, width: 100, height: 80 } }, { ...NONE, assetsUrl: ASSETS });
    expect(pngSize(two.bytes)).toEqual({ width: 200, height: 160 });
  });

  test("png keeps the warnings of the reader", async () => {
    const result = await renderIsolated({ type: "dxf", source: entities(0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1, 0, "HATCH"), format: "png" }, { ...NONE, assetsUrl: ASSETS });
    expect(result.warnings).toEqual(["the engine does not draw the entity kind HATCH: 1 skipped"]);
  });

  test("an option that the pair does not take, and a bad value, reject with E_INPUT", async () => {
    const cases = [
      ["svg", { scale: 2 }],
      ["pdf", { scale: 2 }],
      ["png", { scale: 0 }],
      ["svg", { width: 63 }],
      ["svg", { width: 8193 }],
      ["png", { height: 100.5 }],
      ["pdf", { height: 63 }],
      ["svg", { layers: "" }],
      ["svg", { layers: 5 }],
      ["svg", { layers: "a,,b" }],
      ["svg", { layers: "none" }],
      ["json", { layers: "0" }],
      ["json", { width: 100 }],
      ["webp", { width: 10 }],
      ["jpeg", { quality: 0 }],
    ] as const;
    for (const [format, options] of cases) {
      const err = await rejectionOf(renderIsolated({ type: "dxf", source: SOURCE, format, options }, { ...NONE, assetsUrl: ASSETS, browser: NO_BROWSER }));
      expect([format, JSON.stringify(options), err.code]).toEqual([format, JSON.stringify(options), "E_INPUT"]);
    }
  });

  test("a fault of the source keeps its code, its message and its line through the worker", async () => {
    const err = await rejectionOf(renderIsolated({ type: "dxf", source: entities(0, "CIRCLE", 10, 0, 20, 0, 40, "big"), format: "png" }, { ...NONE, assetsUrl: ASSETS }));
    expect([err.code, err.message, err.line]).toEqual(["E_INPUT", 'line 11: the group 40 must be a finite number, not "big"', 11]);
  });

  test("a source over a limit rejects with E_LIMIT for each output", async () => {
    const bomb = dxfFile(section("BLOCKS", 0, "BLOCK", 2, "b", 0, "LINE", 10, 0, 20, 0, 11, 1, 21, 1, 0, "ENDBLK"), section("ENTITIES", 0, "INSERT", 2, "b", 10, 0, 20, 0, 70, 30000, 71, 30000));
    for (const format of ["svg", "png", "json", "pdf", "webp"] as const) {
      const err = await rejectionOf(renderIsolated({ type: "dxf", source: bomb, format }, { ...NONE, assetsUrl: ASSETS, browser: NO_BROWSER }));
      expect([format, err.code, err.message]).toEqual([format, "E_LIMIT", "the expansion of the drawing is over the limit of 500000"]);
    }
  });

  test("a binary marker in a string rejects with E_UNSUPPORTED for each output", async () => {
    for (const format of ["svg", "json"] as const) {
      const err = await rejectionOf(renderIsolated({ type: "dxf", source: "AutoCAD Binary DXF\r\n\u001a\u0000", format }, NONE));
      expect([format, err.code]).toEqual([format, "E_UNSUPPORTED"]);
    }
  });

  test("pdf, webp and jpeg with no browser path reject with E_STAGE_MISSING", async () => {
    for (const format of ["pdf", "webp", "jpeg"] as const) {
      const err = await rejectionOf(renderIsolated({ type: "dxf", source: SOURCE, format }, NONE));
      expect([format, err.code]).toEqual([format, "E_STAGE_MISSING"]);
    }
  });

  test.skipIf(!haveBrowser)("pdf has the pdf signature", async () => {
    const result = await renderIsolated({ type: "dxf", source: SOURCE, format: "pdf", options: { width: 300 } }, { ...NONE, browser: BROWSER });
    expect(text(result.bytes.slice(0, 5))).toBe("%PDF-");
    expect(result.backend).toBe("dxf/svg+browser/chromium");
  }, 60000);
});

describe("the dxf svg and pdf backends", () => {
  test("the svg backend reads the options and ignores no bad value", async () => {
    const out = await renderSvg(job("svg", SOURCE, { width: 200, layers: "0" }));
    expect(text(out.bytes)).toBe(renderDxfSvg(SOURCE, { width: 200, layers: ["0"] }).svg);
    expect((await rejectionOf(renderSvg(job("svg", SOURCE, { width: 1 })))).code).toBe("E_INPUT");
  });

  test("the pdf backend draws the page of the options and goes to the browser stage", async () => {
    expect((await rejectionOf(renderPdf(job("pdf", SOURCE, { width: 8192, height: 8192 })))).code).toBe("E_STAGE_MISSING");
    expect((await rejectionOf(renderPdf(job("pdf", SOURCE, { layers: "none" })))).code).toBe("E_INPUT");
  });

  test("a bad source rejects with E_INPUT before the browser starts", async () => {
    expect((await rejectionOf(renderPdf(job("pdf", "0\nLINE\n")))).code).toBe("E_INPUT");
  });
});

describe("the round trip through the DXF writer of the mesh stage", () => {
  test("a drawing that the engine writes reads again, with each contour as one closed polyline", () => {
    const written = text(writeDxf([[[0, 0], [40, 0], [40, 30], [0, 30]], [[10, 10], [20, 10], [15, 20]]]));
    const drawing = readDxf(written);
    expect(drawing.warnings).toEqual([]);
    expect(drawing.counts).toEqual([{ kind: "POLYLINE", count: 2 }]);
    expect(drawing.entities).toMatchObject([
      { kind: "POLYLINE", layer: "0", closed: true, vertices: [{ x: 0, y: 0, bulge: 0 }, { x: 40, y: 0, bulge: 0 }, { x: 40, y: 30, bulge: 0 }, { x: 0, y: 30, bulge: 0 }] },
      { kind: "POLYLINE", layer: "0", closed: true, vertices: [{ x: 10, y: 10, bulge: 0 }, { x: 20, y: 10, bulge: 0 }, { x: 15, y: 20, bulge: 0 }] },
    ]);
    const svg = renderDxfSvg(written, { width: 432, height: 332 }).svg;
    // The scale is 10: the outline is at the margins, and the Y axis is flipped.
    expect(svg).toContain('d="M16 316L416 316L416 16L16 16L16 316ZM116 216L216 216L166 116L116 216Z"');
  });

  test("the outline of a box from the cad input reads as a drawing through render", async () => {
    const cad = JSON.stringify({ version: 1, model: { type: "cube", size: [40, 30, 10] } });
    const written = await renderIsolated({ type: "cad", source: cad, format: "dxf" }, NONE);
    const json = await renderIsolated({ type: "dxf", source: text(written.bytes), format: "json" }, NONE);
    const value = JSON.parse(text(json.bytes)) as { entities: unknown; bounds: { min: number[]; max: number[] } };
    expect(value.entities).toEqual([{ kind: "POLYLINE", count: 1 }]);
    expect([value.bounds.max[0]! - value.bounds.min[0]!, value.bounds.max[1]! - value.bounds.min[1]!]).toEqual([40, 30]);
  });
});

describe("dxf to json", () => {
  const schema = STRUCTURE_SCHEMAS.drawing as Schema;
  const FULL = dxfFile(
    section("HEADER", 9, "$INSUNITS", 70, 4, 9, "$EXTMIN", 10, 0, 20, 0, 9, "$EXTMAX", 10, 100, 20, 50),
    section("TABLES", 0, "TABLE", 2, "LAYER", 0, "LAYER", 2, "walls", 62, 1, 0, "LAYER", 2, "hidden", 62, -3, 70, 1, 0, "ENDTAB"),
    section("BLOCKS", 0, "BLOCK", 2, "door", 0, "LINE", 10, 0, 20, 0, 11, 10, 21, 0, 0, "ARC", 10, 0, 20, 0, 40, 10, 50, 0, 51, 90, 0, "ENDBLK", 0, "BLOCK", 2, "none", 0, "ENDBLK"),
    section("ENTITIES", 0, "LINE", 8, "walls", 10, 0, 20, 0, 11, 100, 21, 0, 0, "LINE", 8, "walls", 10, 100, 20, 0, 11, 100, 21, 50, 0, "INSERT", 2, "door", 10, 20, 20, 0, 0, "LINE", 8, "hidden", 10, -5, 20, -5, 11, 0, 21, 0, 0, "HATCH", 0, "HATCH", 0, "DIMENSION"),
  );

  test("the output is the drawing schema: the units, the layers, the blocks, the counts and the box", async () => {
    const out = await renderJson(job("json", FULL));
    const value = JSON.parse(text(out.bytes)) as unknown;
    expect(text(out.bytes).startsWith('{\n  "schema": "drawing",\n  "version": 1,\n  "source": "dxf",\n  "units": {')).toBe(true);
    expect(text(out.bytes).endsWith("}\n")).toBe(true);
    expect(value).toEqual({
      schema: "drawing",
      version: 1,
      source: "dxf",
      units: { code: 4, name: "millimeters" },
      extents: { min: [0, 0], max: [100, 50] },
      layers: [
        { name: "walls", colour: 1, on: true, frozen: false, entities: 2 },
        { name: "hidden", colour: 3, on: false, frozen: true, entities: 1 },
        { name: "0", colour: 7, on: true, frozen: false, entities: 1 },
      ],
      blocks: [
        { name: "door", entities: 2 },
        { name: "none", entities: 0 },
      ],
      entities: [
        { kind: "LINE", count: 3 },
        { kind: "INSERT", count: 1 },
      ],
      skipped: [
        { kind: "HATCH", count: 2 },
        { kind: "DIMENSION", count: 1 },
      ],
      // The box covers each layer, also the layer that is off, and the arc of the insert.
      bounds: { min: [-5, -5], max: [100, 50] },
    });
    expect(validate(schema, value)).toEqual([]);
    expect(undeclaredFields(schema, value)).toEqual([]);
    expect(out.warnings).toEqual(["the engine does not draw the entity kind HATCH: 2 skipped", "the engine does not draw the entity kind DIMENSION: 1 skipped"]);
  });

  test("a drawing with no entity has no box and no header box", async () => {
    const out = await renderJson(job("json", "0\nEOF\n"));
    expect(JSON.parse(text(out.bytes))).toEqual({ schema: "drawing", version: 1, source: "dxf", units: { code: 0, name: "unitless" }, layers: [], blocks: [], entities: [], skipped: [] });
    expect(validate(schema, JSON.parse(text(out.bytes)))).toEqual([]);
  });

  test("the box is the box of the curves, and a unit outside the table has the name unknown", async () => {
    const out = await renderJson(job("json", dxfFile(section("HEADER", 9, "$INSUNITS", 70, 21), section("ENTITIES", 0, "CIRCLE", 10, 5, 20, 5, 40, 2))));
    const value = JSON.parse(text(out.bytes)) as { units: unknown; bounds: { min: number[]; max: number[] } };
    expect(value.units).toEqual({ code: 21, name: "unknown" });
    expect([...value.bounds.min, ...value.bounds.max].map((n) => Math.round(n * 1e6) / 1e6)).toEqual([3, 3, 7, 7]);
  });

  test("the shipped schema file is the schema of the root export, and it rejects a bad output", () => {
    const file = JSON.parse(readFileSync(fileURLToPath(new URL("../../src/structure/schemas/drawing.schema.json", import.meta.url)), "utf8")) as Schema;
    expect(file).toEqual(schema);
    const good = dxfToDrawing(readDxf(FULL));
    expect(validate(schema, good)).toEqual([]);
    expect(validate(schema, { ...good, schema: "tree" })).not.toEqual([]);
    expect(validate(schema, { ...good, version: 2 })).not.toEqual([]);
    expect(validate(schema, { ...good, source: "cad" })).not.toEqual([]);
    expect(validate(schema, { ...good, units: { code: "4", name: "mm" } })).not.toEqual([]);
    expect(validate(schema, { ...good, units: { code: 4 } })).not.toEqual([]);
    expect(validate(schema, { ...good, layers: [{ name: "a" }] })).not.toEqual([]);
    expect(validate(schema, { ...good, layers: [{ name: 1, colour: 1, on: true, frozen: false, entities: 0 }] })).not.toEqual([]);
    expect(validate(schema, { ...good, layers: [{ name: "a", colour: 1.5, on: true, frozen: false, entities: 0 }] })).not.toEqual([]);
    expect(validate(schema, { ...good, layers: [{ name: "a", colour: 1, on: "yes", frozen: false, entities: 0 }] })).not.toEqual([]);
    expect(validate(schema, { ...good, blocks: [{ name: "a" }] })).not.toEqual([]);
    expect(validate(schema, { ...good, entities: [{ kind: "LINE" }] })).not.toEqual([]);
    expect(validate(schema, { ...good, entities: [{ kind: "LINE", count: 0 }] })).not.toEqual([]);
    expect(validate(schema, { ...good, skipped: [{ kind: 1, count: 1 }] })).not.toEqual([]);
    expect(validate(schema, { ...good, bounds: { min: [0], max: [1, 1] } })).not.toEqual([]);
    expect(validate(schema, { ...good, bounds: { min: [0, 0] } })).not.toEqual([]);
    expect(validate(schema, { ...good, extents: { min: [0, "0"], max: [1, 1] } })).not.toEqual([]);
    const { layers: _layers, ...rest } = good;
    expect(validate(schema, rest)).not.toEqual([]);
  });

  test("the output takes the source as the drawing does", async () => {
    expect((await rejectionOf(renderJson(job("json", "0\nLINE\n")))).message).toBe("line 1: a LINE is outside a section");
    const loop = dxfFile(section("BLOCKS", 0, "BLOCK", 2, "a", 0, "INSERT", 2, "a", 10, 0, 20, 0, 0, "ENDBLK"));
    expect((await rejectionOf(renderJson(job("json", loop)))).message).toBe("line 9: the block a inserts itself");
  });

  test("a coordinate that is not finite after the expansion rejects with E_INPUT", async () => {
    const huge = dxfFile(section("BLOCKS", 0, "BLOCK", 2, "b", 0, "LINE", 10, 0, 20, 0, 11, "1e300", 21, 0, 0, "ENDBLK"), section("ENTITIES", 0, "INSERT", 2, "b", 10, 0, 20, 0, 41, "1e300"));
    const err = await rejectionOf(renderJson(job("json", huge)));
    expect([err.code, err.message]).toEqual(["E_INPUT", "a coordinate of the drawing is not a finite number; the scale of an insert is too large"]);
    expect((await rejectionOf(renderSvg(job("svg", huge)))).message).toBe(err.message);
  });

  test("a name with a character that XML forbids shows U+FFFD and gives the warning", async () => {
    const out = await renderJson(job("json", entities(0, "LINE", 8, "a\u0001b", 10, 0, 20, 0, 11, 1, 21, 1)));
    expect((JSON.parse(text(out.bytes)) as { layers: { name: string }[] }).layers[0]?.name).toBe("a\uFFFDb");
    expect(out.warnings).toEqual(["each character outside the XML 1.0 range is shown as U+FFFD"]);
  });

  test("through render, the output has the json mime type and the backend name", async () => {
    const result = await renderIsolated({ type: "dxf", source: SOURCE, format: "json" }, NONE);
    expect(result.mime).toBe("application/json");
    expect(result.backend).toBe("dxf/structure");
    expect((JSON.parse(text(result.bytes)) as { entities: unknown }).entities).toEqual([{ kind: "LINE", count: 1 }]);
  });
});

describe("dxf: the check runs the reader and the block expansion", () => {
  test("a good source gives an empty list", async () => {
    expect(await checkSource("dxf", SOURCE, LIMITS)).toEqual([]);
  });

  test("a drawing with no entity is a good source for the check", async () => {
    expect(await checkSource("dxf", "0\nEOF\n", LIMITS)).toEqual([]);
  });

  test("the warnings of the reader and of the expansion are warning diagnostics", async () => {
    const found = await checkSource("dxf", entities(0, "LINE", 62, 40, 10, 0, 20, 0, 11, 1, 21, 1, 0, "HATCH"), LIMITS);
    expect(found).toEqual([
      { code: "W_STAGE", severity: "warning", message: "the engine does not draw the entity kind HATCH: 1 skipped" },
      { code: "W_STAGE", severity: "warning", message: "a colour index outside 1 to 9 draws black: 1 entities" },
    ]);
  });

  test("a fault gives one error diagnostic with its line", async () => {
    expect(await checkSource("dxf", entities(0, "LINE", 10, 0, 20, 0, 11, 1), LIMITS)).toEqual([{ code: "E_INPUT", severity: "error", message: "line 5: a LINE needs the group 21", line: 5 }]);
    expect(await checkSource("dxf", "0\nSECTION\n2\nENTITIES\nLINE\n", LIMITS)).toEqual([{ code: "E_INPUT", severity: "error", message: 'line 5: a group code must be an integer, not "LINE"', line: 5 }]);
  });

  test("a block that inserts itself gives the line of the insert", async () => {
    const loop = dxfFile(section("BLOCKS", 0, "BLOCK", 2, "a", 0, "INSERT", 2, "a", 10, 0, 20, 0, 0, "ENDBLK"));
    expect(await checkSource("dxf", loop, LIMITS)).toEqual([{ code: "E_INPUT", severity: "error", message: "line 9: the block a inserts itself", line: 9 }]);
  });

  test("a source over a limit gives one E_LIMIT diagnostic", async () => {
    const bomb = dxfFile(section("BLOCKS", 0, "BLOCK", 2, "b", 0, "ENDBLK"), section("ENTITIES", 0, "INSERT", 2, "b", 10, 0, 20, 0, 70, 30000, 71, 30000));
    expect(await checkSource("dxf", bomb, LIMITS)).toEqual([{ code: "E_LIMIT", limit: "unregistered", severity: "error", message: "the expansion of the drawing is over the limit of 500000", line: 17 }]);
  });

  test("a binary marker in a string gives one E_UNSUPPORTED diagnostic", async () => {
    const found = await checkSource("dxf", "AutoCAD Binary DXF\r\n", LIMITS);
    expect(found.map((item) => [item.code, item.severity])).toEqual([["E_UNSUPPORTED", "error"]]);
  });
});

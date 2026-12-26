import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkSource } from "../../src/check/stages.ts";
import { capabilitiesWithRegistry } from "../../src/core.ts";
import { geoJsonToMap, render as renderJson } from "../../src/geojson/backend-json.ts";
import { render as renderPdf } from "../../src/geojson/backend-pdf.ts";
import { render as renderSvg } from "../../src/geojson/backend-svg.ts";
import { readGeoJson } from "../../src/geojson/reader.ts";
import { readMapOptions, renderGeoJsonSvg } from "../../src/geojson/render.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { STRUCTURE_SCHEMAS } from "../../src/structure/schemas.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { undeclaredFields, validate, type Schema } from "../support/json-schema.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { ISOLATED_CONFIG_DEPS, renderIsolated } from "../support/test-registry.ts";

const SOURCE = JSON.stringify({
  type: "FeatureCollection",
  features: [
    { type: "Feature", properties: { name: "Area", fill: "#0a0" }, geometry: { type: "Polygon", coordinates: [[[0, -2.5], [10, -2.5], [10, 2.5], [0, 2.5], [0, -2.5]]] } },
    { type: "Feature", properties: { name: "Site" }, geometry: { type: "MultiPoint", coordinates: [[2, 1], [3, -1]] } },
    { type: "Feature", properties: null, geometry: null },
  ],
});
const BAD = '{"type":"LineString","coordinates":[[0,0],[10,95]]}';
const BAD_MESSAGE = "coordinates[1]: the latitude 95 is outside the range from -90 to 90";
const WIDE = '{"type":"LineString","coordinates":[[-170,0],[170,1]]}';
const WIDE_WARNING = "lines and polygons with a longitude span over 180 degrees: 1; such a shape can cross the antimeridian and then draws as a band across the page";
const NONE = { allowNetwork: "none" } as const;
/** A path with no file. A render that reaches the browser launch rejects with E_STAGE_MISSING and names this path. */
const NO_BROWSER = "C:/scieng-test-no-browser/chrome.exe";
const BROWSER = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = BROWSER !== "" && existsSync(BROWSER);
const scratch = makeScratch("scieng-geojson-png-");
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => removeScratch(scratch));
const LIMITS = { maxMathChars: 20000, maxChemChars: 2000, maxCadNodes: 10000, maxCadFacets: 2000000 };
const job = (format: WorkerJob["request"]["format"], source: string, options: Record<string, unknown> = {}): WorkerJob["request"] => ({
  type: "geojson",
  format,
  source,
  options,
  settings: testSettings({ browser: NO_BROWSER }),
});
const svgOf = (options: Record<string, unknown> = {}): string => renderGeoJsonSvg(SOURCE, readMapOptions(options)).svg;

/** The width and the height of a PNG, from its header. */
function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

describe("the geojson pairs in the registry", () => {
  test("each pair is built in, and its module file exists", () => {
    const backends = { svg: "geojson/svg", png: "geojson/svg+raster/resvg", pdf: "geojson/svg+browser/chromium", json: "geojson/structure" };
    for (const [format, backend] of Object.entries(backends)) {
      const entry = DEFAULT_REGISTRY[`geojson:${format}`];
      expect(entry?.backend).toBe(backend);
      expect(existsSync(fileURLToPath(entry?.moduleUrl ?? ""))).toBe(true);
    }
    for (const format of ["webp", "jpeg"]) expect(DEFAULT_REGISTRY[`geojson:${format}`]?.backend).toBe("geojson/svg+browser/chromium");
  });

  test("svg, png and json need the geojson stage and are ready, and webp, jpeg and pdf need the browser stage", async () => {
    const caps = await capabilitiesWithRegistry({}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    const of = (format: string) => caps.find((c) => c.type === "geojson" && c.format === format);
    for (const format of ["svg", "png", "json"]) expect(of(format)).toMatchObject({ stage: "geojson", ready: true });
    for (const format of ["webp", "jpeg", "pdf"]) expect(of(format)).toMatchObject({ stage: "browser", ready: false });
  });
});

describe("geojson through render", () => {
  test("svg is the drawing of the stage with the default options, with the mime type and the backend name", async () => {
    const result = await renderIsolated({ type: "geojson", source: SOURCE, format: "svg" }, NONE);
    expect(result.mime).toBe("image/svg+xml");
    expect(result.backend).toBe("geojson/svg");
    expect(new TextDecoder().decode(result.bytes)).toBe(svgOf());
    expect(result.warnings).toEqual([]);
  });

  test("each option changes the drawing", async () => {
    const all = { projection: "mercator", width: 400, height: 300, label: "name", graticule: true, scaleBar: true } as const;
    const result = await renderIsolated({ type: "geojson", source: SOURCE, format: "svg", options: all }, NONE);
    expect(new TextDecoder().decode(result.bytes)).toBe(svgOf(all));
    expect(result.warnings).toEqual(["the scale bar needs the projection equirectangular; the map has no scale bar"]);
    const seen = new Set([svgOf()]);
    for (const options of [{ projection: "mercator" }, { width: 400 }, { height: 300 }, { label: "name" }, { graticule: true }, { scaleBar: true }]) {
      const svg = new TextDecoder().decode((await renderSvg(job("svg", SOURCE, options))).bytes);
      expect(svg).toBe(svgOf(options));
      seen.add(svg);
    }
    expect(seen.size).toBe(7);
  });

  test("the warnings of the reader come through the worker", async () => {
    const result = await renderIsolated({ type: "geojson", source: WIDE, format: "svg" }, NONE);
    expect(result.warnings).toEqual([WIDE_WARNING]);
  });

  test("png has the size of the page, and the option scale multiplies it", async () => {
    const one = await renderIsolated({ type: "geojson", source: SOURCE, format: "png" }, { ...NONE, assetsUrl: ASSETS });
    expect([...one.bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(one.backend).toBe("geojson/svg+raster/resvg");
    expect(pngSize(one.bytes)).toEqual({ width: 800, height: 600 });
    const two = await renderIsolated({ type: "geojson", source: SOURCE, format: "png", options: { scale: 2, width: 300, height: 200, label: "name" } }, { ...NONE, assetsUrl: ASSETS });
    expect(pngSize(two.bytes)).toEqual({ width: 600, height: 400 });
  });

  test("png keeps the warnings of the drawing", async () => {
    const result = await renderIsolated({ type: "geojson", source: WIDE, format: "png", options: { projection: "mercator", scaleBar: true } }, { ...NONE, assetsUrl: ASSETS });
    expect(result.warnings).toEqual([WIDE_WARNING, "the scale bar needs the projection equirectangular; the map has no scale bar"]);
  });

  test("an option that the pair does not take, and a bad value, reject with E_INPUT", async () => {
    const cases = [
      ["svg", { scale: 2 }],
      ["pdf", { scale: 2 }],
      ["png", { scale: 0 }],
      ["svg", { projection: "robinson" }],
      ["png", { width: 199 }],
      ["pdf", { height: 4097 }],
      ["svg", { label: "" }],
      ["svg", { graticule: "yes" }],
      ["svg", { scaleBar: 1 }],
      ["json", { graticule: true }],
      ["json", { width: 400 }],
      ["json", { projection: "x" }],
      ["webp", { projection: "x" }],
      ["jpeg", { quality: 0 }],
      ["svg", { layout: "cladogram" }],
    ] as const;
    for (const [format, options] of cases) {
      const err = await rejectionOf(renderIsolated({ type: "geojson", source: SOURCE, format, options }, { ...NONE, assetsUrl: ASSETS, browser: NO_BROWSER }));
      expect([format, options, err.code]).toEqual([format, options, "E_INPUT"]);
    }
    const err = await rejectionOf(renderIsolated({ type: "geojson", source: SOURCE, format: "svg", options: { projection: "robinson" } }, NONE));
    expect(err.message).toBe("option projection must be equirectangular or mercator");
    const side = await rejectionOf(renderIsolated({ type: "geojson", source: SOURCE, format: "svg", options: { width: 100 } }, NONE));
    expect(side.message).toBe("option width must be a whole number from 200 to 4096");
  });

  test("the option table and the readers of the stage reject the same values with the same message", async () => {
    for (const options of [{ projection: "robinson" }, { width: 199 }, { height: 4097 }, { label: "" }, { graticule: "yes" }, { scaleBar: 1 }]) {
      const table = await rejectionOf(renderIsolated({ type: "geojson", source: SOURCE, format: "svg", options }, NONE));
      const reader = await rejectionOf(renderSvg(job("svg", SOURCE, options)));
      expect([options, reader.code, reader.message]).toEqual([options, table.code, table.message]);
    }
  });

  test("a fault of the source keeps its code and its message through the worker, for each output", async () => {
    for (const format of ["svg", "png", "json", "pdf", "webp"] as const) {
      const err = await rejectionOf(renderIsolated({ type: "geojson", source: BAD, format }, { ...NONE, assetsUrl: ASSETS, browser: NO_BROWSER }));
      expect([format, err.code, err.message, err.line]).toEqual([format, "E_INPUT", BAD_MESSAGE, undefined]);
    }
  });

  test("a source over a limit rejects with E_LIMIT for each output", async () => {
    const deep = `{"type":"Point","coordinates":${"[".repeat(100000)}`;
    for (const format of ["svg", "png", "json", "pdf", "webp"] as const) {
      const err = await rejectionOf(renderIsolated({ type: "geojson", source: deep, format }, { ...NONE, assetsUrl: ASSETS, browser: NO_BROWSER }));
      expect([format, err.code, err.message]).toEqual([format, "E_LIMIT", "the GeoJSON source nests deeper than 256 levels"]);
    }
  });

  test("a source with a crs member rejects with E_UNSUPPORTED", async () => {
    const err = await rejectionOf(renderIsolated({ type: "geojson", source: '{"type":"Point","crs":{},"coordinates":[0,0]}', format: "svg" }, NONE));
    expect([err.code, err.message]).toEqual(["E_UNSUPPORTED", "crs: a coordinate reference system is not supported, because RFC 7946 has WGS 84 only"]);
  });

  test("the largest source draws inside the time limit of a test", async () => {
    const ring = Array.from({ length: 19999 }, (_, index) => [Math.cos((index / 19999) * 2 * Math.PI) * 100, Math.sin((index / 19999) * 2 * Math.PI) * 50]);
    ring.push(ring[0] as number[]);
    const source = JSON.stringify({ type: "MultiPolygon", coordinates: [[ring], [ring], [ring], [ring], [ring]] });
    const out = await renderSvg(job("svg", source, { graticule: true, scaleBar: true }));
    expect(out.bytes.length).toBeGreaterThan(1000000);
    expect(readGeoJson(source).positions).toBe(100000);
  });

  test("pdf, webp and jpeg with no browser path reject with E_STAGE_MISSING", async () => {
    for (const format of ["pdf", "webp", "jpeg"] as const) {
      const err = await rejectionOf(renderIsolated({ type: "geojson", source: SOURCE, format }, NONE));
      expect([format, err.code]).toEqual([format, "E_STAGE_MISSING"]);
    }
  });

  test("the pdf backend reads the options and the source before the browser starts", async () => {
    expect((await rejectionOf(renderPdf(job("pdf", SOURCE, { width: 4096, height: 4096 })))).code).toBe("E_STAGE_MISSING");
    expect((await rejectionOf(renderPdf(job("pdf", SOURCE, { width: 4097 })))).code).toBe("E_INPUT");
    expect((await rejectionOf(renderPdf(job("pdf", BAD)))).message).toBe(BAD_MESSAGE);
  });

  test.skipIf(!haveBrowser)("pdf has the pdf signature", async () => {
    const result = await renderIsolated({ type: "geojson", source: SOURCE, format: "pdf", options: { graticule: true, label: "name" } }, { ...NONE, browser: BROWSER });
    expect(new TextDecoder().decode(result.bytes.slice(0, 5))).toBe("%PDF-");
    expect(result.backend).toBe("geojson/svg+browser/chromium");
  }, 60000);
});

describe("geojson to json", () => {
  const schema = STRUCTURE_SCHEMAS.map as Schema;

  test("the output is the map schema: the projection, the bounds and the counts", async () => {
    const out = await renderJson(job("json", SOURCE));
    const text = new TextDecoder("utf-8", { fatal: true }).decode(out.bytes);
    expect(text.startsWith('{\n  "schema": "map",\n  "version": 1,\n  "source": "geojson",\n  "projection": "equirectangular",\n  "bounds": {')).toBe(true);
    expect(text.endsWith("}\n")).toBe(true);
    const value = JSON.parse(text) as unknown;
    expect(value).toEqual({
      schema: "map",
      version: 1,
      source: "geojson",
      projection: "equirectangular",
      bounds: { west: 0, south: -2.5, east: 10, north: 2.5 },
      features: 3,
      positions: 7,
      geometries: { Point: 0, MultiPoint: 1, LineString: 0, MultiLineString: 0, Polygon: 1, MultiPolygon: 0, GeometryCollection: 0 },
    });
    expect(validate(schema, value)).toEqual([]);
    expect(undeclaredFields(schema, value)).toEqual([]);
    expect(out.warnings).toEqual([]);
  });

  test("the option projection is in the output, and a latitude near a pole gives no warning", async () => {
    const out = await renderJson(job("json", '{"type":"Point","coordinates":[0,89]}', { projection: "mercator" }));
    const value = JSON.parse(new TextDecoder().decode(out.bytes)) as { projection: string; bounds: unknown };
    expect(value.projection).toBe("mercator");
    expect(value.bounds).toEqual({ west: 0, south: 89, east: 0, north: 89 });
    expect(out.warnings).toEqual([]);
    expect(validate(schema, value)).toEqual([]);
  });

  test("a source with no position has no bounds and gives the warning of the reader", async () => {
    const out = await renderJson(job("json", '{"type":"FeatureCollection","features":[]}'));
    const value = JSON.parse(new TextDecoder().decode(out.bytes)) as Record<string, unknown>;
    expect("bounds" in value).toBe(false);
    expect(value.features).toBe(0);
    expect(validate(schema, value)).toEqual([]);
    expect(out.warnings).toEqual(["the source has no position; the map is empty"]);
    expect((await renderJson(job("json", WIDE))).warnings).toEqual([WIDE_WARNING]);
  });

  test("the output does not share an object with the data of the reader", () => {
    const data = readGeoJson(SOURCE);
    const map = geoJsonToMap(data, "mercator");
    expect(map.bounds).toEqual(data.bounds);
    expect(map.bounds).not.toBe(data.bounds);
    expect(map.geometries).not.toBe(data.geometries);
  });

  test("the shipped schema file is the schema of the root export, and it rejects a bad output", () => {
    const file = JSON.parse(readFileSync(fileURLToPath(new URL("../../src/structure/schemas/map.schema.json", import.meta.url)), "utf8")) as Schema;
    expect(file).toEqual(schema);
    const good = geoJsonToMap(readGeoJson(SOURCE), "equirectangular");
    expect(validate(schema, good)).toEqual([]);
    expect(validate(schema, { ...good, schema: "tree" })).not.toEqual([]);
    expect(validate(schema, { ...good, version: 2 })).not.toEqual([]);
    expect(validate(schema, { ...good, source: "newick" })).not.toEqual([]);
    expect(validate(schema, { ...good, projection: "robinson" })).not.toEqual([]);
    expect(validate(schema, { ...good, features: -1 })).not.toEqual([]);
    expect(validate(schema, { ...good, features: 1.5 })).not.toEqual([]);
    expect(validate(schema, { ...good, positions: "7" })).not.toEqual([]);
    expect(validate(schema, { ...good, bounds: { west: 0, south: 0, east: 1 } })).not.toEqual([]);
    expect(validate(schema, { ...good, bounds: { west: "0", south: 0, east: 1, north: 1 } })).not.toEqual([]);
    expect(validate(schema, { ...good, geometries: { ...good.geometries, Point: -1 } })).not.toEqual([]);
    const { Polygon: _polygon, ...fewer } = good.geometries;
    expect(validate(schema, { ...good, geometries: fewer })).not.toEqual([]);
    const { geometries: _geometries, ...rest } = good;
    expect(validate(schema, rest)).not.toEqual([]);
  });

  test("a fault of the source rejects as for the drawing", async () => {
    expect((await rejectionOf(renderJson(job("json", BAD)))).message).toBe(BAD_MESSAGE);
    expect((await rejectionOf(renderJson(job("json", SOURCE, { projection: "x" })))).code).toBe("E_INPUT");
  });

  test("through render, the output has the json mime type and the backend name", async () => {
    const result = await renderIsolated({ type: "geojson", source: SOURCE, format: "json", options: { projection: "mercator" } }, NONE);
    expect(result.mime).toBe("application/json");
    expect(result.backend).toBe("geojson/structure");
    expect((JSON.parse(new TextDecoder().decode(result.bytes)) as { projection: string }).projection).toBe("mercator");
  });
});

describe("geojson: the check runs the reader and gives the path of the fault", () => {
  test("a good source gives an empty list, also when the drawing gives a warning", async () => {
    expect(await checkSource("geojson", SOURCE, LIMITS)).toEqual([]);
    const styled = '{"type":"Feature","properties":{"stroke":"red"},"geometry":{"type":"Point","coordinates":[0,89]}}';
    expect(await checkSource("geojson", styled, LIMITS)).toEqual([]);
  });

  test("a fault gives one error diagnostic with the path of the member in its message, and no line", async () => {
    expect(await checkSource("geojson", BAD, LIMITS)).toEqual([{ code: "E_INPUT", severity: "error", message: BAD_MESSAGE }]);
    const second = '{"type":"FeatureCollection","features":[{"type":"Feature","geometry":null},{"type":"Feature","geometry":{"type":"Polygon","coordinates":[[[0,0],[1,0],[1,1],[0,1]]]}}]}';
    expect(await checkSource("geojson", second, LIMITS)).toEqual([
      { code: "E_INPUT", severity: "error", message: "features[1].geometry.coordinates[0]: the first position of a ring must be equal to its last position" },
    ]);
  });

  test("a warning of the reader gives one warning diagnostic", async () => {
    expect(await checkSource("geojson", WIDE, LIMITS)).toEqual([{ code: "W_STAGE", severity: "warning", message: WIDE_WARNING }]);
  });

  test("a source over a limit and a source with a crs member give one diagnostic with the code of the fault", async () => {
    expect(await checkSource("geojson", `{"a":${"[".repeat(300)}`, LIMITS)).toEqual([{ code: "E_LIMIT", limit: "maxNesting", severity: "error", message: "the GeoJSON source nests deeper than 256 levels" }]);
    expect(await checkSource("geojson", '{"type":"Topology"}', LIMITS)).toEqual([
      { code: "E_UNSUPPORTED", severity: "error", message: "type: the source is TopoJSON, and TopoJSON is not GeoJSON" },
    ]);
  });
});

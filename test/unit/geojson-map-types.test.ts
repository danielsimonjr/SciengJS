import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkSource } from "../../src/check/stages.ts";
import { capabilitiesWithRegistry } from "../../src/core.ts";
import { geoJsonToMap, render as renderJson } from "../../src/geojson/backend-json.ts";
import { render as renderPdf } from "../../src/geojson/backend-pdf.ts";
import { render as renderSvg } from "../../src/geojson/backend-svg.ts";
import { readGeoJson } from "../../src/geojson/reader.ts";
import { readMapOptions, renderGeoJsonSvg } from "../../src/geojson/render.ts";
import { MAP_SOURCE_TYPES, mapSourceName, readMapSource } from "../../src/geojson/source.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { PAIRS } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { STRUCTURE_SCHEMAS } from "../../src/structure/schemas.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { MAP_TYPES, MAP_VARIANTS } from "../corpus/regenerate-maps.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { validate, type Schema } from "../support/json-schema.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { ISOLATED_CONFIG_DEPS, renderIsolated } from "../support/test-registry.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

type MapType = "wkt" | "gpx";
const CORPUS = fileURLToPath(new URL("../corpus/", import.meta.url));
const read = (type: MapType, file: string): string => readFileSync(join(CORPUS, type, file), "utf8");
const sourcesOf = (type: MapType, folder = ""): string[] => readdirSync(join(CORPUS, type, folder)).filter((file) => file.endsWith(`.${type}`)).sort();
const NONE = { allowNetwork: "none" } as const;
const NO_BROWSER = "C:/scieng-test-no-browser/chrome.exe";
const BROWSER = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = BROWSER !== "" && existsSync(BROWSER);
const scratch = makeScratch("scieng-map-types-");
const ASSETS = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => removeScratch(scratch));
const LIMITS = { maxMathChars: 20000, maxChemChars: 2000, maxCadNodes: 10000, maxCadFacets: 2000000 };
const FORMATS = ["svg", "png", "webp", "jpeg", "pdf", "json", "scng", "model"] as const;
const WIDE = "lines and polygons with a longitude span over 180 degrees: 1; such a shape can cross the antimeridian and then draws as a band across the page";
const TAGS = "geometries with a Z, M or ZM tag: 4; the reader drops each extra ordinate";
const DROPPED = (count: number): string => `points with an elevation or a time: ${count}; the reader drops each elevation and each time`;
const SHORT = "routes and track segments with fewer than two points: 2; such a line draws nothing";

/** One good source, one bad source with its fault, and the same shapes as a GeoJSON text, for each type. */
const SAMPLE: Record<"wkt" | "gpx", { good: string; bad: string; code: string; message: string; line: number; column: number; geojson: string }> = {
  wkt: {
    good: "POINT (8 47)\nLINESTRING (8 46, 9 47, 10 46)",
    bad: "POINT (8 47)\nLINESTRING (8 46, 9 97)",
    code: "E_INPUT",
    message: "line 2, column 19: the latitude 97 is outside the range from -90 to 90",
    line: 2,
    column: 19,
    geojson: '{"type":"FeatureCollection","features":[{"type":"Feature","properties":null,"geometry":{"type":"Point","coordinates":[8,47]}},{"type":"Feature","properties":null,"geometry":{"type":"LineString","coordinates":[[8,46],[9,47],[10,46]]}}]}',
  },
  gpx: {
    good: '<gpx xmlns="http://www.topografix.com/GPX/1/1"><wpt lat="47" lon="8"><name>Hut</name></wpt><rte><rtept lat="46" lon="8"/><rtept lat="47" lon="9"/><rtept lat="46" lon="10"/></rte></gpx>',
    bad: '<gpx xmlns="http://www.topografix.com/GPX/1/1">\n <wpt lat="97" lon="8"/></gpx>',
    code: "E_INPUT",
    message: "line 2: the latitude 97 is outside the range from -90 to 90",
    line: 2,
    column: 2,
    geojson: '{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"name":"Hut"},"geometry":{"type":"Point","coordinates":[8,47]}},{"type":"Feature","properties":null,"geometry":{"type":"LineString","coordinates":[[8,46],[9,47],[10,46]]}}]}',
  },
};

const job = (type: MapType, format: WorkerJob["request"]["format"], source: string, options: Record<string, unknown> = {}): WorkerJob["request"] => ({
  type,
  format,
  source,
  options,
  settings: testSettings({ browser: NO_BROWSER }),
});

/** The width and the height of a PNG, from its header. */
function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

describe("the map stage reads each of its types", () => {
  test("the types of the stage are geojson, wkt and gpx", () => {
    expect([...MAP_SOURCE_TYPES]).toEqual(["geojson", "wkt", "gpx"]);
    expect([...MAP_TYPES]).toEqual(["wkt", "gpx"]);
    expect(["geojson", "wkt", "gpx", "dot", ""].map(mapSourceName)).toEqual(["geojson", "wkt", "gpx", "geojson", "geojson"]);
  });

  test("each type has its own reader, and a source of another type rejects", () => {
    for (const type of MAP_TYPES) {
      expect([type, readMapSource(type, SAMPLE[type].good).positions]).toEqual([type, 4]);
      expect([type, readMapSource("geojson", SAMPLE[type].geojson).positions]).toEqual([type, 4]);
      expect(() => readMapSource("geojson", SAMPLE[type].good)).toThrow("the geojson source is not a JSON text");
      expect(() => readMapSource(type, SAMPLE[type].geojson)).toThrow();
    }
    expect(() => readMapSource("wkt", SAMPLE.gpx.good)).toThrow("is not part of a WKT token");
    expect(() => readMapSource("gpx", SAMPLE.wkt.good)).toThrow("text is outside the root element");
  });

  test("the model of a source is the model of the same shapes as a GeoJSON text", () => {
    for (const type of MAP_TYPES) {
      expect([type, readMapSource(type, SAMPLE[type].good)]).toEqual([type, readGeoJson(SAMPLE[type].geojson)]);
      for (const options of [{}, { label: "name", graticule: true, scaleBar: true }, { projection: "mercator", width: 300, height: 250 }]) {
        const map = readMapOptions(options);
        expect(renderGeoJsonSvg(SAMPLE[type].good, map, type).svg).toBe(renderGeoJsonSvg(SAMPLE[type].geojson, map).svg);
      }
    }
  });

  test("the render step reads a GeoJSON text when it gets no type", () => {
    const geojson = SAMPLE.wkt.geojson;
    expect(renderGeoJsonSvg(geojson, readMapOptions({})).svg).toBe(renderGeoJsonSvg(geojson, readMapOptions({}), "geojson").svg);
    expect(() => renderGeoJsonSvg(SAMPLE.wkt.good, readMapOptions({}))).toThrow("the geojson source is not a JSON text");
  });
});

describe("the wkt and gpx pairs in the tables", () => {
  test("each type has the eight pairs of geojson, with the same stage and the same options", () => {
    const rows = (type: string): unknown[] => PAIRS.filter((pair) => pair.type === type).map((pair) => [pair.format, pair.stage]);
    for (const type of MAP_TYPES) {
      expect([type, rows(type)]).toEqual([type, rows("geojson")]);
      expect(rows(type)).toHaveLength(FORMATS.length);
      for (const format of FORMATS) {
        expect([type, format, OPTION_TABLE[`${type}:${format}`]]).toEqual([type, format, OPTION_TABLE[`geojson:${format}`]]);
        expect(OPTION_TABLE[`${type}:${format}`]).toBeDefined();
      }
    }
  });

  test("each pair is built in with the backend of the geojson pair, and its module file exists", () => {
    for (const type of MAP_TYPES) {
      for (const format of FORMATS) {
        const entry = DEFAULT_REGISTRY[`${type}:${format}`];
        expect([type, format, entry]).toEqual([type, format, DEFAULT_REGISTRY[`geojson:${format}`]]);
        expect(existsSync(fileURLToPath(entry?.moduleUrl ?? ""))).toBe(true);
      }
    }
  });

  test("svg, png and json need the geojson stage and are ready, and webp, jpeg and pdf need the browser stage", async () => {
    const caps = await capabilitiesWithRegistry({}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    for (const type of MAP_TYPES) {
      const of = (format: string) => caps.find((c) => c.type === type && c.format === format);
      for (const format of ["svg", "png", "json"]) expect(of(format)).toMatchObject({ stage: "geojson", ready: true });
      for (const format of ["scng", "model"]) expect(of(format)).toMatchObject({ stage: "model", ready: true });
      for (const format of ["webp", "jpeg", "pdf"]) expect(of(format)).toMatchObject({ stage: "browser", ready: false });
    }
  });
});

for (const type of MAP_TYPES) {
  const sample = SAMPLE[type];

  describe(`${type} corpus`, () => {
    const sources = sourcesOf(type);

    for (const file of sources) {
      const stem = file.slice(0, -(type.length + 1));
      for (const [ending, options] of Object.entries(MAP_VARIANTS)) {
        test(`${file}: the drawing is byte-exact with ${ending} and is well formed`, () => {
          const svg = renderGeoJsonSvg(read(type, file), readMapOptions(options), type).svg;
          expect(svg).toBe(read(type, stem + ending));
          expect(xmlErrors(svg)).toEqual([]);
        });
      }

      test(`${file}: the json output is byte-exact with its expected json`, async () => {
        const out = await renderJson(job(type, "json", read(type, file)));
        expect(new TextDecoder().decode(out.bytes)).toBe(read(type, `${stem}.expected.json`));
      });
    }

    test("each bad source rejects with the code, the message, the line and the column of the table", () => {
      const table = JSON.parse(read(type, "bad/expected.json")) as Record<string, { code: string; message: string; line: number; column: number }>;
      const bad = sourcesOf(type, "bad");
      expect(Object.keys(table).sort()).toEqual(bad);
      expect(bad.length).toBeGreaterThan(10);
      for (const file of bad) {
        let found: unknown = "accepted";
        try {
          readMapSource(type, read(type, join("bad", file)));
        } catch (error) {
          const e = error as { code?: string; message?: string; line?: number; column?: number };
          found = { code: e.code, line: e.line, column: e.column, message: e.message };
        }
        expect([file, found]).toEqual([file, table[file]]);
      }
    });

    test("each code of a rejection has a bad source", () => {
      const table = JSON.parse(read(type, "bad/expected.json")) as Record<string, { code: string }>;
      const codes = new Set(Object.values(table).map((row) => row.code));
      expect([...codes].sort()).toEqual(type === "wkt" ? ["E_INPUT", "E_LIMIT", "E_UNSUPPORTED"] : ["E_INPUT", "E_UNSUPPORTED"]);
    });
  });

  describe(`${type} through render`, () => {
    test("svg is the drawing of the stage, with the mime type and the backend name of the geojson stage", async () => {
      const result = await renderIsolated({ type, source: sample.good, format: "svg" }, NONE);
      expect(result.mime).toBe("image/svg+xml");
      expect(result.backend).toBe("geojson/svg");
      expect(new TextDecoder().decode(result.bytes)).toBe(renderGeoJsonSvg(sample.geojson, readMapOptions({})).svg);
      expect(result.warnings).toEqual([]);
    });

    test("each option of geojson changes the drawing", async () => {
      const plain = new TextDecoder().decode((await renderIsolated({ type, source: sample.good, format: "svg" }, NONE)).bytes);
      for (const options of [{ projection: "mercator" }, { width: 400 }, { height: 300 }, { graticule: true }, { scaleBar: true }]) {
        const svg = new TextDecoder().decode((await renderIsolated({ type, source: sample.good, format: "svg", options }, NONE)).bytes);
        expect([JSON.stringify(options), svg === plain]).toEqual([JSON.stringify(options), false]);
      }
    });

    test("png has the size of the page, and the option scale multiplies it", async () => {
      const one = await renderIsolated({ type, source: sample.good, format: "png" }, { ...NONE, assetsUrl: ASSETS });
      expect([...one.bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
      expect(one.backend).toBe("geojson/svg+raster/resvg");
      expect(pngSize(one.bytes)).toEqual({ width: 800, height: 600 });
      const two = await renderIsolated({ type, source: sample.good, format: "png", options: { scale: 2, width: 300, height: 200 } }, { ...NONE, assetsUrl: ASSETS });
      expect(pngSize(two.bytes)).toEqual({ width: 600, height: 400 });
    });

    test("json is the map schema with the name of the type in the member source", async () => {
      const result = await renderIsolated({ type, source: sample.good, format: "json", options: { projection: "mercator" } }, NONE);
      expect(result.mime).toBe("application/json");
      expect(result.backend).toBe("geojson/structure");
      const map = JSON.parse(new TextDecoder().decode(result.bytes)) as Record<string, unknown>;
      expect(map).toEqual({ ...geoJsonToMap(readGeoJson(sample.geojson), "mercator"), source: type });
      expect(validate(STRUCTURE_SCHEMAS.map as Schema, map)).toEqual([]);
    });

    test("an option that the pair does not take, and a bad value, reject with E_INPUT", async () => {
      expect((await rejectionOf(renderIsolated({ type, source: sample.good, format: "svg", options: { scale: 2 } as never }, NONE))).code).toBe("E_INPUT");
      expect((await rejectionOf(renderIsolated({ type, source: sample.good, format: "json", options: { graticule: true } as never }, NONE))).code).toBe("E_INPUT");
      expect((await rejectionOf(renderIsolated({ type, source: sample.good, format: "svg", options: { projection: "robinson" } as never }, NONE))).code).toBe("E_INPUT");
      expect((await rejectionOf(renderSvg(job(type, "svg", sample.good, { width: 4097 })))).message).toBe("option width must be a whole number from 200 to 4096");
    });

    test("a fault of the source keeps its code, its message, its line and its column through the worker, for each output", async () => {
      for (const format of ["svg", "png", "json"] as const) {
        const err = await rejectionOf(renderIsolated({ type, source: sample.bad, format }, { ...NONE, assetsUrl: ASSETS }));
        expect([format, err.code, err.message, err.line, err.column]).toEqual([format, sample.code, sample.message, sample.line, sample.column]);
      }
    });

    test("pdf, webp and jpeg with no browser path reject with E_STAGE_MISSING", async () => {
      for (const format of ["pdf", "webp", "jpeg"] as const) {
        const err = await rejectionOf(renderIsolated({ type, source: sample.good, format }, NONE));
        expect([format, err.code]).toEqual([format, "E_STAGE_MISSING"]);
      }
    });

    test("the pdf backend reads the source of its type before the browser starts", async () => {
      expect((await rejectionOf(renderPdf(job(type, "pdf", sample.good)))).code).toBe("E_STAGE_MISSING");
      expect((await rejectionOf(renderPdf(job(type, "pdf", sample.bad)))).message).toBe(sample.message);
      expect((await rejectionOf(renderPdf(job(type, "pdf", sample.geojson)))).code).toBe("E_INPUT");
    });

    test.skipIf(!haveBrowser)("pdf has the pdf signature", async () => {
      const result = await renderIsolated({ type, source: sample.good, format: "pdf", options: { graticule: true, label: "name" } }, { ...NONE, browser: BROWSER });
      expect(new TextDecoder().decode(result.bytes.slice(0, 5))).toBe("%PDF-");
      expect(result.backend).toBe("geojson/svg+browser/chromium");
    }, 60000);
  });

  describe(`${type}: the check runs the reader and gives the line and the column of the fault`, () => {
    test("a good source gives an empty list", async () => {
      expect(await checkSource(type, sample.good, LIMITS)).toEqual([]);
    });

    test("a fault gives one error diagnostic with its line and its column", async () => {
      expect(await checkSource(type, sample.bad, LIMITS)).toEqual([{ code: "E_INPUT", severity: "error", message: sample.message, line: sample.line, column: sample.column }]);
    });

    test("a source of another type gives one error diagnostic", async () => {
      const found = await checkSource(type, sample.geojson, LIMITS);
      expect(found.map((item) => [item.code, item.severity, item.line])).toEqual([["E_INPUT", "error", 1]]);
    });
  });
}

describe("the warnings of the two readers through the stage", () => {
  test("a WKT source with tags and a wide line gives its warnings for the drawing, for the json and for the check", async () => {
    const source = read("wkt", "zm.wkt");
    expect(renderGeoJsonSvg(source, readMapOptions({}), "wkt").warnings).toEqual([TAGS]);
    expect((await renderJson(job("wkt", "json", source))).warnings).toEqual([TAGS]);
    expect(await checkSource("wkt", source, LIMITS)).toEqual([{ code: "W_STAGE", severity: "warning", message: TAGS }]);
    expect(renderGeoJsonSvg(read("wkt", "several.wkt"), readMapOptions({}), "wkt").warnings).toEqual([WIDE]);
  });

  test("a GPX source with short lines gives its warning for the drawing, for the json and for the check", async () => {
    const source = read("gpx", "short.gpx");
    expect(renderGeoJsonSvg(source, readMapOptions({}), "gpx").warnings).toEqual([SHORT]);
    expect((await renderJson(job("gpx", "json", source))).warnings).toEqual([SHORT]);
    expect(await checkSource("gpx", source, LIMITS)).toEqual([{ code: "W_STAGE", severity: "warning", message: SHORT }]);
  });

  test("a GPX source with an elevation or a time gives its warning for the drawing, for the json and for the check", async () => {
    const source = read("gpx", "track.gpx");
    const warnings = [DROPPED(7), "the reader ignores extensions (1 in the file)"];
    expect(renderGeoJsonSvg(source, readMapOptions({}), "gpx").warnings).toEqual(warnings);
    expect((await renderJson(job("gpx", "json", source))).warnings).toEqual(warnings);
    expect(await checkSource("gpx", source, LIMITS)).toEqual(warnings.map((message) => ({ code: "W_STAGE", severity: "warning", message })));
  });

  test("the warnings of each source match the omitted content and drawing limits", () => {
    const expected: Record<string, string[]> = {
      "wkt/zm.wkt": [TAGS],
      "wkt/several.wkt": [WIDE],
      "gpx/short.gpx": [SHORT],
      "gpx/route.gpx": [DROPPED(1), "the reader ignores route point name (2 in the file)"],
      "gpx/mixed.gpx": ["the reader ignores metadata name (1 in the file)", "the reader ignores metadata link (1 in the file)", "the reader ignores metadata time (1 in the file)", "the reader ignores metadata bounds (1 in the file)", "the reader ignores extensions (1 in the file)"],
      "gpx/track.gpx": [DROPPED(7), "the reader ignores extensions (1 in the file)"],
      "gpx/waypoints.gpx": [DROPPED(1)],
    };
    for (const type of MAP_TYPES) {
      for (const file of sourcesOf(type)) {
        const name = `${type}/${file}`;
        expect({ name, warnings: renderGeoJsonSvg(read(type, file), readMapOptions({}), type).warnings }).toEqual({ name, warnings: expected[name] ?? [] });
      }
    }
  });

  test("the name of a GPX feature is its label with the option label, and each label is escaped", () => {
    const full = read("gpx", "mixed.full.svg");
    for (const part of [">Hut</text>", ">Summit &lt;2&gt;</text>", ">Road</text>", ">Ascent</text>"]) expect([part, full.includes(part)]).toEqual([part, true]);
    expect(read("gpx", "mixed.expected.svg")).not.toContain("<text");
    expect(read("gpx", "waypoints.full.svg")).toContain(">Lake &amp; bridge</text>");
    expect(read("gpx", "waypoints.full.svg")).toContain(">Capital</text>");
  });

  test("no output of a GPX source holds an address, an elevation or a time of the source", () => {
    for (const file of sourcesOf("gpx")) {
      const stem = file.slice(0, -4);
      for (const ending of [".expected.svg", ".full.svg", ".expected.json"]) {
        const out = read("gpx", stem + ending);
        for (const part of ["example.invalid", "href", "2026-06", "1200.5", "never-read", "A file name"]) expect([file, ending, part, out.includes(part)]).toEqual([file, ending, part, false]);
      }
    }
  });

  test("the shipped map schema takes the three names of the member source and no other name", () => {
    const schema = STRUCTURE_SCHEMAS.map as Schema;
    const good = geoJsonToMap(readGeoJson(SAMPLE.wkt.geojson), "equirectangular");
    expect(good.source).toBe("geojson");
    for (const source of ["geojson", "wkt", "gpx"] as const) {
      expect(geoJsonToMap(readGeoJson(SAMPLE.wkt.geojson), "equirectangular", source).source).toBe(source);
      expect([source, validate(schema, { ...good, source })]).toEqual([source, []]);
    }
    for (const source of ["kml", "WKT", ""]) expect([source, validate(schema, { ...good, source }).length > 0]).toEqual([source, true]);
  });
});

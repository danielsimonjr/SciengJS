import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { render as renderJson } from "../../src/geojson/backend-json.ts";
import { readGeoJson } from "../../src/geojson/reader.ts";
import { readMapOptions, renderGeoJsonSvg } from "../../src/geojson/render.ts";
import { VARIANTS } from "../corpus/regenerate-geojson.ts";
import { testSettings } from "../support/settings.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

const DIR = fileURLToPath(new URL("../corpus/geojson/", import.meta.url));
const SOURCES = readdirSync(DIR).filter((file) => file.endsWith(".geojson")).sort();
const read = (file: string): string => readFileSync(join(DIR, file), "utf8");
const ANTIMERIDIAN = "lines and polygons with a longitude span over 180 degrees: 1; such a shape can cross the antimeridian and then draws as a band across the page";
const STYLE = (name: string, count: number): string => `features with a value of the style property ${name} outside its pattern: ${count}; the default applies`;
const CUT = "the mercator projection has no value near a pole; each latitude beyond 85.05113 degrees is cut to that value";

describe("geojson corpus", () => {
  test("the corpus has a source for each geometry type, a hole, styles, the antimeridian and a pole", () => {
    expect(SOURCES).toEqual([
      "antimeridian.geojson",
      "collection.geojson",
      "linestring.geojson",
      "multilinestring.geojson",
      "multipoint.geojson",
      "multipolygon.geojson",
      "point.geojson",
      "polar.geojson",
      "polygon-hole.geojson",
      "styles.geojson",
    ]);
  });

  test("the sources of the corpus hold each geometry type", () => {
    const sum: Record<string, number> = {};
    for (const file of SOURCES) {
      for (const [type, count] of Object.entries(readGeoJson(read(file)).geometries)) sum[type] = (sum[type] ?? 0) + count;
    }
    for (const [type, count] of Object.entries(sum)) expect([type, count > 0]).toEqual([type, true]);
    expect(Object.keys(sum)).toHaveLength(7);
  });

  for (const file of SOURCES) {
    for (const [ending, options] of Object.entries(VARIANTS)) {
      test(`${file}: the drawing is byte-exact with ${ending} and is well formed`, () => {
        const svg = renderGeoJsonSvg(read(file), readMapOptions(options)).svg;
        expect(svg).toBe(read(file.replace(/\.geojson$/, ending)));
        expect(xmlErrors(svg)).toEqual([]);
      });
    }

    test(`${file}: the json output is byte-exact with its expected json`, async () => {
      const out = await renderJson({ type: "geojson", format: "json", source: read(file), options: {}, settings: testSettings() });
      expect(new TextDecoder().decode(out.bytes)).toBe(read(file.replace(/\.geojson$/, ".expected.json")));
    });
  }

  test("only three sources give warnings", () => {
    const styles = [STYLE("stroke", 2), STYLE("stroke-width", 2), STYLE("stroke-opacity", 1), STYLE("fill", 2), STYLE("fill-opacity", 1), STYLE("marker-color", 1)];
    for (const file of SOURCES) {
      const plain = file === "antimeridian.geojson" ? [ANTIMERIDIAN] : file === "styles.geojson" ? styles : [];
      expect([file, renderGeoJsonSvg(read(file), readMapOptions({})).warnings]).toEqual([file, plain]);
      const mercator = file === "polar.geojson" ? [CUT] : plain;
      expect([file, renderGeoJsonSvg(read(file), readMapOptions({ projection: "mercator" })).warnings]).toEqual([file, mercator]);
    }
  });

  test("the polygon with a hole has one path with two rings and the even-odd rule", () => {
    const svg = renderGeoJsonSvg(read("polygon-hole.geojson"), readMapOptions({})).svg;
    const path = svg.split("\n").find((line) => line.startsWith("<path")) ?? "";
    expect(path.match(/M/g)).toHaveLength(2);
    expect(path.match(/Z/g)).toHaveLength(2);
    expect(path).toContain('fill-rule="evenodd" fill="#2ca02c" fill-opacity="0.4" stroke="#060"');
  });

  test("the styles source shows each good style value and no bad style value", () => {
    const svg = renderGeoJsonSvg(read("styles.geojson"), readMapOptions({ label: "name" })).svg;
    for (const part of ['fill="#ffcc00" fill-opacity="0.5" stroke="#333" stroke-width="1.5" stroke-opacity="0.8"', 'stroke="#0055aa" stroke-width="4"', 'fill="#d00"', ">Canal &lt;A&amp;B&gt;</text>", ">42</text>"]) {
      expect([part, svg.includes(part)]).toEqual([part, true]);
    }
    for (const part of ["javascript", "url(", "red", "#12345", "#ggg", 'stroke-width="3"', 'stroke-width="-1"', 'opacity="2"', 'opacity="1.5"']) {
      expect([part, svg.includes(part)]).toEqual([part, false]);
    }
  });

  test("the full drawing has a scale bar, and the mercator drawing has none", () => {
    for (const file of SOURCES) {
      expect([file, read(file.replace(/\.geojson$/, ".full.svg")).includes(" km</text>")]).toEqual([file, true]);
      expect([file, read(file.replace(/\.geojson$/, ".mercator.svg")).includes(" km</text>")]).toEqual([file, false]);
      expect([file, read(file.replace(/\.geojson$/, ".expected.svg")).includes("<text")]).toEqual([file, false]);
    }
  });
});

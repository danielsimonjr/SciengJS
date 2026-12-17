import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { render as renderJson } from "../../src/dxf/backend-json.ts";
import { readDxf } from "../../src/dxf/reader.ts";
import { renderDxfSvg, type DxfRenderOptions } from "../../src/dxf/render.ts";
import { testSettings } from "../support/settings.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

const DIR = fileURLToPath(new URL("../corpus/dxf/", import.meta.url));
const SOURCES = readdirSync(DIR).filter((file) => file.endsWith(".dxf")).sort();
const read = (file: string): string => readFileSync(join(DIR, file), "utf8");
const base = (file: string): string => file.slice(0, -".dxf".length);

/** The warnings of each source. */
const WARNINGS: Record<string, string[]> = {
  "blocks.dxf": [],
  "curves.dxf": [],
  "engine-outline.dxf": [],
  "layers.dxf": ["a colour index outside 1 to 9 draws black: 1 entities"],
  "notes.dxf": [
    "the engine does not draw the entity kind DIMENSION: 1 skipped",
    "the engine does not draw the entity kind HATCH: 2 skipped",
    "the engine does not draw the entity kind 3DFACE: 1 skipped",
    "an extrusion direction other than (0, 0, 1) is ignored: 1 entities draw as in the XY plane",
    "a SPLINE draws as straight lines between its points, so the curve is approximate: 2 drawn, 1 through the control points",
  ],
  "plate.dxf": [],
};

/** The sources with a second expected SVG, for the option layers and a page size. */
const SELECTED: Record<string, DxfRenderOptions> = {
  "layers.dxf": { layers: ["off", "frozen", "visible"], width: 400, height: 200 },
  "plate.dxf": { layers: ["holes"], width: 300 },
};

describe("dxf corpus", () => {
  test("the corpus has a drawing for each part of the reader, and one that the engine wrote", () => {
    expect(SOURCES).toEqual(Object.keys(WARNINGS));
  });

  for (const file of SOURCES) {
    test(`${file}: the svg is byte-exact with its expected svg and is well formed`, () => {
      const result = renderDxfSvg(read(file), {});
      expect(result.svg).toBe(read(`${base(file)}.expected.svg`));
      expect(xmlErrors(result.svg)).toEqual([]);
      expect(result.warnings).toEqual(WARNINGS[file] as string[]);
    });

    test(`${file}: the json output is byte-exact with its expected json`, async () => {
      const out = await renderJson({ type: "dxf", format: "json", source: read(file), options: {}, settings: testSettings() });
      expect(new TextDecoder().decode(out.bytes)).toBe(read(`${base(file)}.expected.json`));
    });
  }

  for (const [file, options] of Object.entries(SELECTED)) {
    test(`${file}: the option layers gives the selected svg`, () => {
      const result = renderDxfSvg(read(file), options);
      expect(result.svg).toBe(read(`${base(file)}.selected.svg`));
      expect(result.svg).not.toBe(read(`${base(file)}.expected.svg`));
    });
  }

  test("the drawing with CR LF line ends reads as the same drawing with LF line ends", () => {
    const source = read("curves.dxf");
    expect(source).toContain("\r\n");
    expect(renderDxfSvg(source.replaceAll("\r\n", "\n"), {}).svg).toBe(renderDxfSvg(source, {}).svg);
  });

  test("the drawing of the mesh stage is the outline of the plate and of its bore", () => {
    const drawing = readDxf(read("engine-outline.dxf"));
    expect(drawing.counts).toEqual([{ kind: "POLYLINE", count: 2 }]);
    expect(drawing.entities.every((entity) => entity.kind === "POLYLINE" && entity.closed && entity.layer === "0")).toBe(true);
    const json = JSON.parse(read("engine-outline.expected.json")) as { bounds: { min: number[]; max: number[] } };
    expect([json.bounds.min, json.bounds.max]).toEqual([[-20, -10], [20, 10]]);
  });

  test("the selected layers of the layer drawing hold the layer that is off and the layer that is frozen", () => {
    const svg = read("layers.selected.svg");
    expect(svg.match(/<path /g)?.length).toBe(3);
    expect(read("layers.expected.svg")).not.toContain("#ffff00\" stroke-width=\"1\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n</svg>");
  });
});

describe("dxf corpus: bad sources", () => {
  const dir = join(DIR, "bad");
  const expected = JSON.parse(readFileSync(join(dir, "expected.json"), "utf8")) as Record<string, { code: string; message: string; line?: number }>;

  test("each bad source has an expected error", () => {
    expect(Object.keys(expected).sort()).toEqual(readdirSync(dir).filter((file) => file.endsWith(".dxf")).sort());
  });

  test("the bad sources cover each error code of the stage", () => {
    expect([...new Set(Object.values(expected).map((want) => want.code))].sort()).toEqual(["E_INPUT", "E_LIMIT", "E_UNSUPPORTED"]);
  });

  for (const [file, want] of Object.entries(expected)) {
    test(`${file} rejects with ${want.code}${want.line === undefined ? "" : ` at line ${want.line}`}`, () => {
      let caught: { code?: string; message?: string; line?: number } = {};
      try {
        renderDxfSvg(readFileSync(join(dir, file), "utf8"), {});
      } catch (error) {
        caught = error as typeof caught;
      }
      expect({ code: caught.code, message: caught.message, ...(caught.line === undefined ? {} : { line: caught.line }) }).toEqual(want);
    });
  }
});

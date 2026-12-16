// The pairs step, iges and brep to svg and pdf: the third-angle drawing of a CAD file. The solid is that of the dxf
// output. These tests check the pairs, the views, the option title, the limits, the warnings and the hole callout.

import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { render } from "../../src/index.ts";
import { cadDrawingSvg, render as renderPdf } from "../../src/mesh/backend-pdf.ts";
import { render as renderSvg } from "../../src/mesh/backend-svg.ts";
import { buildCad, drawCadViews, drawMeshViews } from "../../src/mesh/cad-build.ts";
import { parseCadDocument } from "../../src/mesh/cad-document.ts";
import type { CadMesh } from "../../src/mesh/read.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { findPair } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY, registryKey } from "../../src/registry.ts";
import { sanitizeSvg } from "../../src/svg/safe.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { rejectionOf } from "../support/rejections.ts";
import { LIMITS } from "../support/limits.ts";
import { testSettings } from "../support/settings.ts";

const BROWSER = process.env.SCIENG_BROWSER ?? "";
const CORPUS = fileURLToPath(new URL("../corpus/mesh/", import.meta.url));
const corpus = (name: string): Uint8Array => new Uint8Array(readFileSync(CORPUS + name));
const STEP = "red_cube_blue_cylinder.step";
const IGES = "cube-10x10mm.igs";
const BREP = "cylinder1.brep";

type FileType = "step" | "iges" | "brep";

const fileRequest = (type: FileType, bytes: unknown, options: Record<string, unknown> = {}, settings = testSettings(), format = "svg"): WorkerJob["request"] =>
  ({ type, format, source: bytes, options, settings }) as unknown as WorkerJob["request"];

const textOf = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/** The text of the dimension of one group of the drawing. */
function dimension(svg: string, id: string): string {
  const start = svg.indexOf(`<g id="${id}"`);
  expect(start).toBeGreaterThanOrEqual(0);
  return /<text[^>]*>([^<]*)<\/text>/.exec(svg.slice(start, svg.indexOf("</g>", start)))![1]!;
}

/** The three dimensions of a drawing: the width (X), the depth (Y) and the height (Z). */
const dimensions = (svg: string): string[] => ["dim-width", "dim-depth", "dim-height"].map((id) => dimension(svg, id));

/** A 20 x 10 x 2 plate with a through hole of radius 2 at (10, 5). */
const PLATE = {
  version: 1,
  segments: 64,
  model: {
    type: "difference",
    children: [
      { type: "cube", size: [20, 10, 2] },
      { type: "translate", offset: [10, 5, -1], child: { type: "cylinder", radius: 2, height: 4 } },
    ],
  },
};

/** The mesh of a CAD document, in the form that a file reader gives. */
async function meshOf(doc: unknown): Promise<CadMesh> {
  const document = parseCadDocument(JSON.stringify(doc), { maxNodes: 1000, maxFacets: 2000000 }).document;
  return (await buildCad(document, 2000000)).mesh;
}

/** One triangle: a mesh that is not a closed solid. */
const sliver: CadMesh = {
  name: "sliver",
  positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]),
  normals: new Float32Array(9),
  indices: Uint32Array.from([0, 1, 2]),
  faces: [{ first: 0, last: 0, color: null }],
};

describe("step, iges and brep to svg and pdf", () => {
  test("F1 the design lists the six pairs, with a backend module and the option title", () => {
    for (const type of ["step", "iges", "brep"] as const) {
      expect(findPair(type, "svg")?.stage).toBe("mesh");
      expect(findPair(type, "pdf")?.stage).toBe("browser");
      const svg = DEFAULT_REGISTRY[registryKey(type, "svg")];
      const pdf = DEFAULT_REGISTRY[registryKey(type, "pdf")];
      expect(svg?.backend).toBe("mesh/occt+manifold+drawing");
      expect(pdf?.backend).toBe("mesh/occt+manifold+drawing+browser/chromium");
      expect(svg?.moduleUrl).toContain("/mesh/backend-svg.");
      expect(pdf?.moduleUrl).toContain("/mesh/backend-pdf.");
      expect(existsSync(fileURLToPath(svg!.moduleUrl))).toBe(true);
      expect(Object.keys((OPTION_TABLE as Record<string, object>)[`${type}:svg`]!)).toEqual(["title"]);
      expect(Object.keys((OPTION_TABLE as Record<string, object>)[`${type}:pdf`]!)).toEqual(["title"]);
    }
  });

  test("F2 a BREP cylinder of radius 2 and height 10 gives the three views and the dimensions of the mesh", async () => {
    const out = await renderSvg(fileRequest("brep", corpus(BREP)));
    const svg = textOf(out.bytes);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm"')).toBe(true);
    for (const id of ["view-front", "view-top", "view-right", "title-block"]) expect(svg.includes(`<g id="${id}"`)).toBe(true);
    // The facets of the file put no vertex at y = 2 or y = -2, so the depth of the mesh is a little under 4.
    const [width, depth, height] = dimensions(svg).map(Number);
    expect(width).toBe(4);
    expect(depth).toBeGreaterThan(3.98);
    expect(depth).toBeLessThanOrEqual(4);
    expect(height).toBe(10);
    expect(svg.includes(">model<")).toBe(true);
    expect(svg.includes(">units mm<")).toBe(true);
    expect(out.warnings ?? []).toEqual([]);
    const again = sanitizeSvg(svg);
    expect(again.svg === svg).toBe(true);
    expect(again.warnings).toEqual([]);
  });

  test("F3 an IGES cube of 10 mm gives the dimensions 10, 10 and 10", async () => {
    expect(dimensions(textOf((await renderSvg(fileRequest("iges", corpus(IGES)))).bytes))).toEqual(["10", "10", "10"]);
  });

  test("F4 a STEP file with colours draws the union of its two solids and gives the colour warning", async () => {
    const out = await renderSvg(fileRequest("step", corpus(STEP), { title: 'a<b>&"c' }));
    const svg = textOf(out.bytes);
    expect(svg.includes(">a&lt;b&gt;&amp;")).toBe(true);
    expect(svg.includes("<b>")).toBe(false);
    expect(out.warnings).toEqual(["the svg drawing holds no colour; the colours of the model are dropped"]);
    const views = await drawMeshViews(
      await (await import("../../src/mesh/backend-glb.ts")).readMeshes(fileRequest("step", corpus(STEP))),
      2000000,
    );
    expect(dimensions(svg)).toEqual([0, 1, 2].map((i) => String(Number((views.max[i]! - views.min[i]!).toFixed(2)))));
    expect(views.top.length).toBe(2);
    expect(views.colored).toBe(true);
  });

  test("F5 the one option is title: linearUnit, z and a bad title reject with E_INPUT", async () => {
    const unit = await rejectionOf(renderSvg(fileRequest("step", corpus(STEP), { linearUnit: "meter" })));
    expect(unit.code).toBe("E_INPUT");
    expect(unit.message).toBe("step to svg takes no option linearUnit");
    const z = await rejectionOf(cadDrawingSvg(fileRequest("brep", corpus(BREP), { z: 1 }, testSettings(), "pdf")));
    expect(z.message).toBe("brep to pdf takes no option z");
    for (const title of [5, "", "x".repeat(81)]) {
      const err = await rejectionOf(renderSvg(fileRequest("iges", corpus(IGES), { title })));
      expect(err.code).toBe("E_INPUT");
      expect(err.message).toBe("option title must be a string of 1 to 80 characters");
    }
  });

  test("F6 maxDrawingFacets holds for a file: the cube of 12 triangles draws at 12 and rejects at 11", async () => {
    expect(textOf((await renderSvg(fileRequest("iges", corpus(IGES), {}, testSettings({ maxDrawingFacets: 12 })))).bytes).startsWith("<svg")).toBe(true);
    const err = await rejectionOf(renderSvg(fileRequest("iges", corpus(IGES), {}, testSettings({ maxDrawingFacets: 11 }))));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("the solid has 12 triangles; the limit is 11 (maxDrawingFacets, the limit of the drawing)");
    const pdf = await rejectionOf(renderPdf(fileRequest("iges", corpus(IGES), {}, testSettings({ maxDrawingFacets: 11 }), "pdf")));
    expect(pdf.code).toBe("E_LIMIT");
  });

  test("F7 maxCadFacets holds before any solid is built, and maxMemoryMb holds before the writer starts", async () => {
    const facets = await rejectionOf(renderSvg(fileRequest("iges", corpus(IGES), {}, testSettings({ maxCadFacets: 11 }))));
    expect(facets.code).toBe("E_LIMIT");
    expect(facets.message).toBe("the model has 12 facets; the limit is 11");
    const direct = await rejectionOf(drawMeshViews([sliver, sliver], 1));
    expect(direct.message).toBe("the model has 2 facets; the limit is 1");
    const bytes = await rejectionOf(renderSvg(fileRequest("brep", corpus(BREP), {}, testSettings({ maxMemoryMb: 0.0001 }))));
    expect(bytes.code).toBe("E_LIMIT");
    expect(bytes.message).toMatch(/^the svg output needs \d+ bytes; the limit is 104 bytes$/);
  });

  test("F8 a mesh that is not a closed solid, a coordinate that is not finite and a text source reject with E_INPUT", async () => {
    const open = await rejectionOf(renderSvg(fileRequest("step", new Uint8Array([1])), { readCad: async () => [sliver] } as never));
    expect(open.code).toBe("E_INPUT");
    expect(open.message).toContain("is not a closed solid");
    const bad = { ...sliver, positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, NaN, 0]) };
    const nan = await rejectionOf(renderSvg(fileRequest("step", new Uint8Array([1])), { readCad: async () => [bad] } as never));
    expect(nan.code).toBe("E_INPUT");
    expect(nan.message).toContain("has the coordinate NaN at position 7");
    const text = await rejectionOf(renderSvg(fileRequest("step", "ISO-10303-21;")));
    expect(text.code).toBe("E_INPUT");
    expect(text.message).toBe("step takes bytes, not text");
  });

  test("F9 the mesh of a plate with a hole gives the hole callout and the views of the CAD document", async () => {
    const plate = await meshOf(PLATE);
    const readCad = async () => [plate];
    const out = await renderSvg(fileRequest("step", new Uint8Array([1])), { readCad } as never);
    const svg = textOf(out.bytes);
    expect(svg.includes(">Ø4 THRU<")).toBe(true);
    expect(dimensions(svg)).toEqual(["20", "10", "2"]);
    const fromFile = await drawMeshViews([plate], 2000000);
    const document = parseCadDocument(JSON.stringify(PLATE), { maxNodes: 1000, maxFacets: 2000000 }).document;
    const fromCad = await drawCadViews(document, 2000000);
    expect(fromFile.holes).toEqual(fromCad.holes);
    expect(fromFile.top.length).toBe(2);
    expect(fromFile.min).toEqual(fromCad.min);
    expect(fromFile.max).toEqual(fromCad.max);
    expect(fromFile.colored).toBe(false);
    expect(fromFile.edges.front.hidden.length).toBe(fromCad.edges.front.hidden.length);
  });

  test("F10 the pdf path of a file gives the same drawing, and its messages name the pdf output", async () => {
    const pdf = await cadDrawingSvg(fileRequest("brep", corpus(BREP), { title: "rod" }, testSettings(), "pdf"));
    const svg = textOf((await renderSvg(fileRequest("brep", corpus(BREP), { title: "rod" }))).bytes);
    expect(pdf.svg === svg).toBe(true);
    const coloured = await cadDrawingSvg(fileRequest("step", corpus(STEP), {}, testSettings(), "pdf"));
    expect(coloured.warnings).toEqual(["pdf holds no colour; the colours of the model are dropped"]);
    const bytes = await rejectionOf(cadDrawingSvg(fileRequest("brep", corpus(BREP), {}, testSettings({ maxMemoryMb: 0.0001 }), "pdf")));
    expect(bytes.message).toMatch(/^the pdf output needs /);
  });

  test("F11 the public render gives the SVG of a STEP file with no browser, and the same file gives the same bytes", async () => {
    const config = { browser: "/no/such/browser" };
    const first = await render({ type: "step", format: "svg", source: corpus(STEP), options: { title: "part" } }, config);
    const second = await render({ type: "step", format: "svg", source: corpus(STEP), options: { title: "part" } }, config);
    expect(textOf(first.bytes).includes(">part<")).toBe(true);
    expect(textOf(first.bytes) === textOf(second.bytes)).toBe(true);
    await expect(render({ type: "iges", format: "svg", source: corpus(IGES) }, { maxDrawingFacets: 11 })).rejects.toMatchObject({ code: "E_LIMIT" });
    await expect(render({ type: "iges", format: "pdf", source: corpus(IGES) }, { browser: process.execPath, maxDrawingFacets: 11 })).rejects.toMatchObject({ code: "E_LIMIT" });
  });

  test.skipIf(!BROWSER)("F12 integration: the render prints a pdf of the drawing of a BREP file", async () => {
    const out = await renderPdf(fileRequest("brep", corpus(BREP), {}, testSettings({ browser: BROWSER }), "pdf"));
    expect(Buffer.from(out.bytes).subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(out.bytes.length).toBeGreaterThan(1000);
  }, LIMITS.browserTestMs);
});

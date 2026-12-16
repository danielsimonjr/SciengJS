// The pair cad to svg: the third-angle drawing of a CAD document as SVG, with no browser. The drawing is the one of
// the pdf pair. These tests check the pair, the option title, the limits, the warnings and the sanitiser pass.

import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { render } from "../../src/index.ts";
import { cadDrawingSvg } from "../../src/mesh/backend-pdf.ts";
import { render as renderSvg } from "../../src/mesh/backend-svg.ts";
import { drawCadViews } from "../../src/mesh/cad-build.ts";
import { parseCadDocument } from "../../src/mesh/cad-document.ts";
import { writeCadDrawingSvg } from "../../src/mesh/drawing.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { findPair } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { sanitizeSvg } from "../../src/svg/safe.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";

const CUBE = { version: 1, segments: 64, model: { type: "cube", size: [10, 10, 10] } };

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

const request = (doc: unknown, options: Record<string, unknown> = {}, settings = testSettings(), format = "svg"): WorkerJob["request"] =>
  ({ type: "cad", format, source: JSON.stringify(doc), options, settings }) as WorkerJob["request"];

const textOf = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

describe("cad to svg", () => {
  test("S1 the pair is in the table at the mesh stage, with a backend module and the option title", () => {
    expect(findPair("cad", "svg")?.stage).toBe("mesh");
    const entry = DEFAULT_REGISTRY["cad:svg"];
    expect(entry?.backend).toBe("mesh/manifold+drawing");
    expect(entry?.moduleUrl).toContain("/mesh/backend-svg.");
    expect(existsSync(fileURLToPath(entry!.moduleUrl))).toBe(true);
    expect(Object.keys(OPTION_TABLE["cad:svg"])).toEqual(["title"]);
  });

  test("S2 the output is the SVG of the pdf drawing, and the sanitiser keeps each byte of it", async () => {
    const out = await renderSvg(request(PLATE, { title: "plate" }));
    const svg = textOf(out.bytes);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm"')).toBe(true);
    expect(svg).toBe((await cadDrawingSvg(request(PLATE, { title: "plate" }, testSettings(), "pdf"))).svg);
    for (const id of ["view-front", "view-top", "view-right", "title-block"]) expect(svg.includes(`<g id="${id}"`)).toBe(true);
    expect(out.warnings ?? []).toEqual([]);
    const again = sanitizeSvg(svg);
    expect(again.svg).toBe(svg);
    expect(again.warnings).toEqual([]);
  });

  test("S3 the title is escaped, and the default title is the name of the model or model", async () => {
    const hostile = textOf((await renderSvg(request(PLATE, { title: '<script>alert(1)</script>&"' }))).bytes);
    expect(hostile).toContain("&lt;script&gt;alert(1)&lt;/script&gt;&amp;");
    expect(hostile).not.toContain("<script");
    expect(textOf((await renderSvg(request(CUBE))).bytes)).toContain(">model<");
    const named = { ...CUBE, model: { ...CUBE.model, name: "bracket" } };
    expect(textOf((await renderSvg(request(named))).bytes)).toContain(">bracket<");
  });

  test("S4 a title with a character that XML 1.0 forbids shows U+FFFD, with one warning", async () => {
    const bad = String.fromCharCode(1);
    const out = await renderSvg(request(PLATE, { title: `a${bad}b` }));
    expect(textOf(out.bytes)).toContain(`>a${String.fromCharCode(0xfffd)}b<`);
    expect(textOf(out.bytes)).not.toContain(bad);
    expect(out.warnings).toEqual(["each character outside the XML 1.0 range is shown as U+FFFD"]);
  });

  test("S5 an unknown option and a bad title reject with E_INPUT, and the message names the svg pair", async () => {
    const unknown = await rejectionOf(renderSvg(request(PLATE, { foo: 1 })));
    expect(unknown.code).toBe("E_INPUT");
    expect(unknown.message).toBe("cad to svg takes no option foo");
    for (const title of [5, "", "x".repeat(81)]) {
      const err = await rejectionOf(renderSvg(request(PLATE, { title })));
      expect(err.code).toBe("E_INPUT");
      expect(err.message).toBe("option title must be a string of 1 to 80 characters");
    }
    expect(textOf((await renderSvg(request(PLATE, { title: "x".repeat(80) }))).bytes)).toContain("<svg");
  });

  test("S6 maxDrawingFacets holds: a cube draws at the limit 12 and rejects at 11 with E_LIMIT", async () => {
    expect(textOf((await renderSvg(request(CUBE, {}, testSettings({ maxDrawingFacets: 12 })))).bytes)).toContain("<svg");
    const err = await rejectionOf(renderSvg(request(CUBE, {}, testSettings({ maxDrawingFacets: 11 }))));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("the solid has 12 triangles; the limit is 11 (maxDrawingFacets, the limit of the drawing)");
    const first = await rejectionOf(renderSvg(request(CUBE, {}, testSettings({ maxCadFacets: 11 }))));
    expect(first.code).toBe("E_LIMIT");
    expect(first.message).not.toContain("maxDrawingFacets");
  });

  test("S7 an output over maxMemoryMb rejects with E_LIMIT, and the message names the svg output", async () => {
    const err = await rejectionOf(renderSvg(request(PLATE, {}, testSettings({ maxMemoryMb: 0.0001 }))));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toMatch(/^the svg output needs \d+ bytes; the limit is 104 bytes$/);
    const pdf = await rejectionOf(cadDrawingSvg(request(PLATE, {}, testSettings({ maxMemoryMb: 0.0001 }), "pdf")));
    expect(pdf.message).toMatch(/^the pdf output needs \d+ bytes/);
  });

  test("S8 the warnings are those of the pdf drawing: the colour and the sheet", async () => {
    const coloured = { version: 1, segments: 64, model: { type: "cube", size: [1, 1, 1], color: [1, 0, 0] } };
    expect((await renderSvg(request(coloured))).warnings).toEqual(["the svg drawing holds no colour; the colours of the model are dropped"]);
    const huge = { version: 1, segments: 64, model: { type: "cube", size: [90000, 10, 10] } };
    expect((await renderSvg(request(huge))).warnings).toEqual(["the model does not fit the sheet at 1:100"]);
  });

  test("S9 a model with no solid rejects with E_INPUT", async () => {
    const empty = {
      version: 1,
      segments: 64,
      model: {
        type: "intersection",
        children: [
          { type: "cube", size: [1, 1, 1] },
          { type: "translate", offset: [5, 0, 0], child: { type: "cube", size: [1, 1, 1] } },
        ],
      },
    };
    const err = await rejectionOf(renderSvg(request(empty)));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe("the drawing holds no contour");
  });

  test("S10 a number that is not finite rejects, and the message names the svg output", async () => {
    const document = parseCadDocument(JSON.stringify(CUBE), { maxNodes: 1000, maxFacets: 2000000 }).document;
    const views = await drawCadViews(document, 2000000);
    views.min[1] = NaN;
    const message = (format?: "svg" | "pdf"): string => {
      try {
        writeCadDrawingSvg(views, { title: "t", format });
      } catch (error) {
        return (error as Error).message;
      }
      return "";
    };
    expect(message("svg")).toMatch(/^the svg output cannot hold the bounding box minimum\[1\] = NaN/);
    expect(message("pdf")).toMatch(/^the pdf output cannot hold /);
    expect(message()).toMatch(/^the pdf output cannot hold /);
  });

  test("S11 the public render gives the SVG with no browser, and the same model gives the same bytes", async () => {
    const config = { browser: "/no/such/browser" };
    const first = await render({ type: "cad", format: "svg", source: JSON.stringify(PLATE), options: { title: "plate" } }, config);
    const second = await render({ type: "cad", format: "svg", source: JSON.stringify(PLATE), options: { title: "plate" } }, config);
    expect(textOf(first.bytes)).toContain(">plate<");
    expect(textOf(first.bytes)).toBe(textOf(second.bytes));
    await expect(render({ type: "cad", format: "svg", source: JSON.stringify(CUBE) }, { maxDrawingFacets: 11 })).rejects.toMatchObject({ code: "E_LIMIT" });
    await expect(render({ type: "cad", format: "svg", source: JSON.stringify(CUBE), options: { title: 5 as unknown as string } }, {})).rejects.toMatchObject({ code: "E_INPUT" });
  });
});

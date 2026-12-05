/**
 * `cad` to `pdf`: the facet limit of the drawing (`maxDrawingFacets`). The drawing projects the solid, finds the
 * feature edges, hides the covered pieces and looks for round holes. These steps cost time in step with the
 * triangles of the solid and, for some shapes, faster than that. The limit refuses a solid with more triangles than
 * the limit with E_LIMIT, before the drawing starts. The limit is for the pdf drawing only.
 */
import { describe, expect, test } from "bun:test";
import { loadConfig } from "../../src/config.ts";
import { render } from "../../src/index.ts";
import { render as renderDxf } from "../../src/mesh/backend-dxf.ts";
import { cadDrawingSvg } from "../../src/mesh/backend-pdf.ts";
import { buildCad } from "../../src/mesh/cad-build.ts";
import { parseCadDocument } from "../../src/mesh/cad-document.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";

const CUBE = { version: 1, segments: 64, model: { type: "cube", size: [10, 10, 10] } };

/** A plate with a round hole: its triangle count depends on the segments. */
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

const request = (doc: unknown, settings = testSettings(), format = "pdf"): WorkerJob["request"] =>
  ({ type: "cad", format, source: JSON.stringify(doc), options: {}, settings }) as WorkerJob["request"];

/** The triangles of the solid of a document, read from the mesh that the build gives. */
async function trianglesOf(doc: unknown): Promise<number> {
  const document = parseCadDocument(JSON.stringify(doc), { maxNodes: 1000, maxFacets: 2000000 }).document;
  return (await buildCad(document, 2000000)).mesh.indices.length / 3;
}

describe("maxDrawingFacets in the configuration", () => {
  const isolated = (env: Record<string, string>) => ({
    env,
    platform: "linux" as const,
    homedir: "/srv/u",
    readFile: async (): Promise<string> => {
      throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
    },
    engineVersion: "9.8.7",
  });

  test("has one default, an environment name and the range check of the other number keys", async () => {
    expect((await loadConfig({}, isolated({}))).maxDrawingFacets).toBe(100000);
    expect((await loadConfig({}, isolated({ SCIENG_MAX_DRAWING_FACETS: "50" }))).maxDrawingFacets).toBe(50);
    await expect(loadConfig({ maxDrawingFacets: 0 }, isolated({}))).rejects.toMatchObject({ code: "E_CONFIG" });
    await expect(loadConfig({ maxDrawingFacets: 1.5 }, isolated({}))).rejects.toMatchObject({ code: "E_CONFIG" });
  });

  test("a public render of a cad document to pdf reads the configured limit, before any browser starts", async () => {
    await expect(render({ type: "cad", format: "pdf", source: JSON.stringify(CUBE) }, { browser: process.execPath, maxDrawingFacets: 11 })).rejects.toMatchObject({ code: "E_LIMIT" });
  });
});

describe("cad to pdf: the facet limit of the drawing", () => {
  test("a cube has 12 triangles: the limit 12 draws and the limit 11 rejects with E_LIMIT that names the key", async () => {
    expect(await trianglesOf(CUBE)).toBe(12);
    expect((await cadDrawingSvg(request(CUBE, testSettings({ maxDrawingFacets: 12 })))).svg).toContain("<svg");
    const err = await rejectionOf(cadDrawingSvg(request(CUBE, testSettings({ maxDrawingFacets: 11 }))));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain("maxDrawingFacets");
    expect(err.message).toContain("12");
    expect(err.message).toContain("11");
  });

  test("a plate with a round hole draws at the exact limit and rejects one below it", async () => {
    const triangles = await trianglesOf(PLATE);
    expect(triangles).toBeGreaterThan(100);
    expect((await cadDrawingSvg(request(PLATE, testSettings({ maxDrawingFacets: triangles })))).svg).toContain("<svg");
    const err = await rejectionOf(cadDrawingSvg(request(PLATE, testSettings({ maxDrawingFacets: triangles - 1 }))));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain(`${triangles} triangles`);
    expect(err.message).toContain(`the limit is ${triangles - 1}`);
  });

  test("maxCadFacets applies first, with its own message", async () => {
    const err = await rejectionOf(cadDrawingSvg(request(CUBE, testSettings({ maxCadFacets: 11, maxDrawingFacets: 1000 }))));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain("11 facets");
    expect(err.message).not.toContain("maxDrawingFacets");
  });

  test("the limit holds for the pdf drawing only: a dxf drawing of the same solid renders", async () => {
    const out = await renderDxf(request(CUBE, testSettings({ maxDrawingFacets: 1 }), "dxf"));
    expect(out.bytes.length).toBeGreaterThan(0);
  });

  // A twisted extrusion of 256 segments with 40 divisions has about 21500 triangles. The build and the check take a
  // fraction of the time that the drawing takes (3 to 4 s on the measuring host). A check that comes after the drawing
  // takes as long as the drawing. The test compares the two times of one run and reads no fixed time.
  test("a solid over the limit rejects before the views are drawn: the check takes a third of the drawing time or less", async () => {
    const big = { version: 1, segments: 256, model: { type: "extrude", height: 20, twist: 30, divisions: 40, child: { type: "circle", radius: 10 } } };
    await cadDrawingSvg(request(CUBE));
    const start = performance.now();
    const err = await rejectionOf(cadDrawingSvg(request(big, testSettings({ maxDrawingFacets: 1000 }))));
    const rejectMs = performance.now() - start;
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain("maxDrawingFacets");
    const drawStart = performance.now();
    expect((await cadDrawingSvg(request(big))).svg).toContain("<svg");
    const drawMs = performance.now() - drawStart;
    expect(rejectMs).toBeLessThan(drawMs / 3);
  }, 120000);
});

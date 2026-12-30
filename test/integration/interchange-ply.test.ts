// A PLY file can hold a surface or only points. Only the latter needs a viewer image in place of a technical drawing.
import { afterAll, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { packSourceFile, render } from "../../src/index.ts";
import { makeScratch, makeFourJSAssetsFolder, removeScratch } from "../support/assets-fixture.ts";
import { isJpeg, isWebp } from "../support/image-size.ts";
import { LIMITS } from "../support/limits.ts";
import { inspectPdf } from "../support/pdf-inspect.ts";
import { decodePng } from "../support/png-decode.ts";

const browser = process.env.SCIENG_BROWSER;
const haveBrowser = browser !== undefined && existsSync(browser);
if (!haveBrowser && process.env.CI) throw new Error("SCIENG_BROWSER must name an existing browser in CI");
if (!haveBrowser) console.log("PLY viewer tests skipped because SCIENG_BROWSER does not name an existing browser.");

const scratch = makeScratch("scieng-ply-view-");
afterAll(() => removeScratch(scratch));
const config = { browser, assetsUrl: makeFourJSAssetsFolder(scratch), allowNetwork: "none" as const, timeoutMs: LIMITS.browserRenderMs };
const load = (name: string) => readFileSync(new URL(`../corpus/ply/${name}.ply`, import.meta.url));
const cloud = load("points");

test("a PLY surface in a model keeps the native drawing and its title option", async () => {
  const source = packSourceFile("ply", load("tetrahedron")).bytes;
  const result = await render({ type: "scng", source, format: "svg", options: { title: "Solid" } });
  expect(result.backend).toBe("mesh/ply+manifold+drawing");
  expect(new TextDecoder().decode(result.bytes)).toContain("Solid");
}, 30000);

test("a PLY point cloud in a model rejects drawing options for static views", async () => {
  const source = packSourceFile("ply", cloud).bytes;
  for (const format of ["svg", "pdf"] as const) {
    await expect(render({ type: "scng", source, format, options: { title: "Cloud" } })).rejects.toMatchObject({ code: "E_INPUT" });
  }
}, 30000);

for (const [type, format] of [["model", "webp"], ["scng", "jpeg"], ["scng", "svg"], ["model", "pdf"]] as const) {
  test.skipIf(!haveBrowser)(`${type} PLY point cloud to ${format} shows viewer pixels`, async () => {
    const source = packSourceFile("ply", cloud, type).bytes;
    const result = await render({ type, source, format }, config);
    if (format === "webp") expect(isWebp(result.bytes)).toBe(true);
    else if (format === "jpeg") expect(isJpeg(result.bytes)).toBe(true);
    else {
      expect(result.warnings.join(" ")).toContain("raster");
      if (format === "pdf") expect(inspectPdf(result.bytes).images).toBeGreaterThan(0);
      else {
        const image = /data:image\/png;base64,([A-Za-z0-9+/=]+)/.exec(new TextDecoder().decode(result.bytes));
        expect(image).not.toBeNull();
        const { rgba } = decodePng(Buffer.from(image![1]!, "base64"));
        // The fixture has a red point on a grey canvas.
        expect(rgba.some((red, i) => i % 4 === 0 && red > 200 && rgba[i + 1]! < 60 && rgba[i + 2]! < 60)).toBe(true);
      }
    }
  }, LIMITS.browserTestMs);
}

test("an open PLY surface has a model view while its direct solid drawing still rejects", async () => {
  const bytes = load("little");
  await expect(render({ type: "ply", source: bytes, format: "svg" })).rejects.toMatchObject({ code: "E_INPUT" });
  const source = packSourceFile("ply", bytes).bytes;
  const result = await render({ type: "scng", source, format: "svg" });
  const svg = new TextDecoder().decode(result.bytes);
  expect(svg.match(/<path /g)).toHaveLength(2);
  expect(result.warnings.join(" ")).toContain("isometric");
  await expect(render({ type: "scng", source, format: "svg" }, { maxDrawingFacets: 1 }))
    .rejects.toMatchObject({ code: "E_LIMIT", limit: "maxDrawingFacets" });
  const bad = packSourceFile("ply", bytes.slice(0, -1)).bytes;
  await expect(render({ type: "scng", source: bad, format: "svg" })).rejects.toMatchObject({ code: "E_INPUT" });
}, 30000);

test.skipIf(!haveBrowser)("an open mesh in an editable model gives a static PDF", async () => {
  const source = packSourceFile("ply", load("little"), "model").bytes;
  const result = await render({ type: "model", source, format: "pdf" }, config);
  expect(result.warnings.join(" ")).toContain("isometric");
  expect(new TextDecoder().decode(result.bytes.slice(0, 5))).toBe("%PDF-");
}, LIMITS.browserTestMs);

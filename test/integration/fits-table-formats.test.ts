/**
 * The table pairs of fits in the real stages: png through the raster stage, and pdf, webp and jpeg through the browser
 * stage. The pdf test reads the file back: one page of vector paths and real text. The tests build their own assets
 * folder, so they pass before the build.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { render } from "../../src/index.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { GOOD_TABLES } from "../support/fits-table-corpus.ts";
import { isJpeg, isWebp, jpegSize, webpSize } from "../support/image-size.ts";
import { LIMITS } from "../support/limits.ts";
import { hasStrokeColor, inspectPdf, pathOperatorCount, textOperatorCount } from "../support/pdf-inspect.ts";
import { decodePng } from "../support/png-decode.ts";
import { rejectionOf } from "../support/rejections.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);

// CI must name a browser and must never skip these tests. Locally a missing browser skips them with a reason.
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) {
  console.log(`fits table pdf, webp and jpeg tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

// The build fills assets/, and the tests can run before the build. So the tests make one assets folder from the installed packages.
const SCRATCH = makeScratch("sciengjs-fits-table-formats-");
const ASSETS = makeAssetsFolder(SCRATCH, "assets", realFiles());
afterAll(() => removeScratch(SCRATCH));

const CONFIG = { browser: browserPath, timeoutMs: LIMITS.browserRenderMs, assetsUrl: ASSETS };
const TEST_MS = LIMITS.browserTestMs;
const CURVE = GOOD_TABLES["lightcurve.fits"]!.bytes;
const NULLS = GOOD_TABLES["nulls.fits"]!.bytes;
const FIRST_TRACE = "#1f77b4";

describe("a fits table with no browser", () => {
  test("the png of a table comes from the raster stage and has the size of the figure", async () => {
    const svg = await render({ type: "fits", source: CURVE, format: "svg", options: { x: "TIME" } }, { assetsUrl: ASSETS });
    const size = /^<svg[^>]* width="(\d+)" height="(\d+)"/.exec(new TextDecoder().decode(svg.bytes))!;
    const out = await render({ type: "fits", source: CURVE, format: "png", options: { hdu: 2, x: "TIME" } }, { assetsUrl: ASSETS });
    const png = decodePng(out.bytes);
    expect([png.width, png.height, out.backend, out.mime]).toEqual([Number(size[1]), Number(size[2]), "fits/table+plot/svg+raster/resvg", "image/png"]);
    // Without hdu, the file has an image in unit 1, so the png is the grey image of the stage.
    const image = await render({ type: "fits", source: CURVE, format: "png", options: { percentile: 100 } }, { assetsUrl: ASSETS });
    expect(image.backend).toBe("fits/png");
  });
});

describe.skipIf(!haveBrowser)("a fits table through the browser stage", () => {
  test(
    "the pdf has one page of vector paths and real text",
    async () => {
      const out = await render({ type: "fits", source: CURVE, format: "pdf", options: { x: "TIME", title: "Rate" } }, CONFIG);
      expect([out.mime, out.backend, out.warnings]).toEqual(["application/pdf", "fits/table+plot/svg+browser/chromium", []]);
      const info = inspectPdf(out.bytes);
      expect(info.pages).toBe(1);
      expect(pathOperatorCount(info)).toBeGreaterThan(0);
      expect(textOperatorCount(info)).toBeGreaterThan(0);
      expect(hasStrokeColor(info, FIRST_TRACE)).toBe(true);
    },
    TEST_MS,
  );

  test(
    "the pdf of a table with missing values has the warning of the figure",
    async () => {
      const out = await render({ type: "fits", source: NULLS, format: "pdf", options: { x: "TIME" } }, CONFIG);
      expect(out.warnings).toEqual(["4 points have no value and are not in the figure"]);
      expect(inspectPdf(out.bytes).pages).toBe(1);
    },
    TEST_MS,
  );

  test(
    "webp and jpeg of a table have the size of the figure, and quality changes the byte count",
    async () => {
      const svg = await render({ type: "fits", source: CURVE, format: "svg", options: { x: "TIME" } }, CONFIG);
      const size = /^<svg[^>]* width="(\d+)" height="(\d+)"/.exec(new TextDecoder().decode(svg.bytes))!;
      const box = { width: Number(size[1]), height: Number(size[2]) };
      const webp = await render({ type: "fits", source: CURVE, format: "webp", options: { hdu: 2, x: "TIME" } }, CONFIG);
      expect([isWebp(webp.bytes), webp.mime, webp.backend, webp.warnings]).toEqual([true, "image/webp", "fits/table+plot/svg+browser/chromium", []]);
      expect(webpSize(webp.bytes)).toEqual(box);
      const jpeg = await render({ type: "fits", source: CURVE, format: "jpeg", options: { hdu: 2, x: "TIME" } }, CONFIG);
      expect([isJpeg(jpeg.bytes), jpeg.mime, jpeg.backend]).toEqual([true, "image/jpeg", "fits/table+plot/svg+browser/chromium"]);
      expect(jpegSize(jpeg.bytes)).toEqual(box);
      const small = await render({ type: "fits", source: CURVE, format: "jpeg", options: { hdu: 2, x: "TIME", quality: 5 } }, CONFIG);
      expect(small.bytes.byteLength).toBeLessThan(jpeg.bytes.byteLength);
      // Without hdu, the file has an image, so webp shows the image of 2 by 2 pixels.
      const image = await render({ type: "fits", source: CURVE, format: "webp", options: { percentile: 100 } }, CONFIG);
      expect([image.backend, webpSize(image.bytes)]).toEqual(["fits/png+browser/chromium", { width: 2, height: 2 }]);
    },
    TEST_MS,
  );

  test(
    "an image unit rejects for pdf, and an option of an image rejects with a table",
    async () => {
      const image = await rejectionOf(render({ type: "fits", source: CURVE, format: "pdf", options: { hdu: 1 } }, CONFIG));
      expect([image.code, image.message]).toEqual(["E_INPUT", "unit 1 is an image; the format pdf shows a table (the formats png, webp and jpeg show an image)"]);
      const option = await rejectionOf(render({ type: "fits", source: CURVE, format: "jpeg", options: { hdu: 2, stretch: "log" } }, CONFIG));
      expect([option.code, option.message]).toEqual(["E_INPUT", "unit 2 is a table; a figure of a table takes no option stretch"]);
    },
    TEST_MS,
  );
});

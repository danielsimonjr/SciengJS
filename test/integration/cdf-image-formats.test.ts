/**
 * The cdf pairs of the browser stage: webp, jpeg and pdf of a figure. The png pair needs no browser. Each render goes
 * through the public `render` with an assets folder that the test builds from the installed packages.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { render } from "../../src/index.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { GOOD_CDF } from "../support/cdf-corpus.ts";
import { isJpeg, isWebp, jpegSize, webpSize } from "../support/image-size.ts";
import { LIMITS } from "../support/limits.ts";
import { rejectionOf } from "../support/rejections.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);

// CI must name a browser and must never skip these tests. Locally a missing browser skips them with a reason.
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) {
  console.log(`cdf webp, jpeg and pdf tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

// The build fills assets/, and the tests can run before the build. So the tests make one assets folder from the installed packages.
const SCRATCH = makeScratch("sciengjs-cdf-image-formats-");
const ASSETS = makeAssetsFolder(SCRATCH, "assets", realFiles());
afterAll(() => removeScratch(SCRATCH));

const CONFIG = { browser: browserPath, timeoutMs: LIMITS.browserRenderMs, assetsUrl: ASSETS };
const TEST_MS = LIMITS.browserTestMs;
const VECTOR = GOOD_CDF["vector.cdf"]!;

describe("cdf to png with no browser", () => {
  test("the png pair needs no browser", async () => {
    const out = await render({ type: "cdf", source: VECTOR.bytes, format: "png", options: { ...VECTOR.options } }, { assetsUrl: ASSETS });
    const view = new DataView(out.bytes.buffer, out.bytes.byteOffset);
    expect([view.getUint32(16), view.getUint32(20), out.backend, out.mime]).toEqual([700, 450, "plot/svg+raster/resvg", "image/png"]);
    expect(out.warnings).toEqual(["the variable B_gse: 6 value(s) give no point, because they are not finite or are the fill value"]);
  });
  test("the png pair takes the option scale", async () => {
    const out = await render({ type: "cdf", source: VECTOR.bytes, format: "png", options: { ...VECTOR.options, scale: 2 } }, { assetsUrl: ASSETS });
    const view = new DataView(out.bytes.buffer, out.bytes.byteOffset);
    expect([view.getUint32(16), view.getUint32(20)]).toEqual([1400, 900]);
  });
});

describe.skipIf(!haveBrowser)("cdf through the browser stage", () => {
  test(
    "webp and jpeg have the size of the figure times the scale",
    async () => {
      const webp = await render({ type: "cdf", source: VECTOR.bytes, format: "webp", options: { ...VECTOR.options, quality: 80 } }, CONFIG);
      expect([isWebp(webp.bytes), webp.mime, webp.backend]).toEqual([true, "image/webp", "plot/svg+browser/chromium"]);
      expect(webp.warnings).toEqual(["the variable B_gse: 6 value(s) give no point, because they are not finite or are the fill value"]);
      expect(webpSize(webp.bytes)).toEqual({ width: 700, height: 450 });
      const jpeg = await render({ type: "cdf", source: VECTOR.bytes, format: "jpeg", options: { ...VECTOR.options, scale: 2 } }, CONFIG);
      expect([isJpeg(jpeg.bytes), jpeg.mime, jpeg.backend]).toEqual([true, "image/jpeg", "plot/svg+browser/chromium"]);
      expect(jpegSize(jpeg.bytes)).toEqual({ width: 1400, height: 900 });
    },
    TEST_MS,
  );

  test(
    "the pdf pair gives one pdf document",
    async () => {
      const pdf = await render({ type: "cdf", source: VECTOR.bytes, format: "pdf", options: { ...VECTOR.options } }, CONFIG);
      expect([new TextDecoder().decode(pdf.bytes.subarray(0, 5)), pdf.mime, pdf.backend]).toEqual(["%PDF-", "application/pdf", "plot/svg+browser/chromium"]);
    },
    TEST_MS,
  );

  test(
    "a bad file and a bad option reject with the error of the stage",
    async () => {
      const cut = await rejectionOf(render({ type: "cdf", source: VECTOR.bytes.subarray(0, 300), format: "webp", options: { ...VECTOR.options } }, CONFIG));
      expect([cut.code, cut.message]).toEqual(["E_INPUT", "the CDR record at offset 8 has the size 312; the source has 300 bytes"]);
      const none = await rejectionOf(render({ type: "cdf", source: VECTOR.bytes, format: "jpeg", options: { y: "nope" } }, CONFIG));
      expect([none.code, none.message]).toEqual(["E_INPUT", "option y: the file has no variable nope"]);
    },
    TEST_MS,
  );
});

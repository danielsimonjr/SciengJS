/**
 * The fits pairs of the browser stage: webp and jpeg of an image, with the pixel size of the file. A second test
 * gives the PNG of the stage to the PNG decoder of the browser, and compares each pixel of the screenshot with the
 * grey level that the stage wrote. So a reader that the engine did not write reads the PNG writer of the stage.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { render } from "../../src/index.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { GOOD_FITS } from "../support/fits-corpus.ts";
import { decodeGreyPng } from "../support/fits-png.ts";
import { isJpeg, isWebp, jpegSize, webpSize } from "../support/image-size.ts";
import { LIMITS } from "../support/limits.ts";
import { decodePng } from "../support/png-decode.ts";
import { rejectionOf } from "../support/rejections.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);

// CI must name a browser and must never skip these tests. Locally a missing browser skips them with a reason.
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) {
  console.log(`fits webp and jpeg tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

// The build fills assets/, and the tests can run before the build. So the tests make one assets folder from the installed packages.
const SCRATCH = makeScratch("sciengjs-fits-image-formats-");
const ASSETS = makeAssetsFolder(SCRATCH, "assets", realFiles());
afterAll(() => removeScratch(SCRATCH));

const CONFIG = { browser: browserPath, timeoutMs: LIMITS.browserRenderMs, assetsUrl: ASSETS };
const TEST_MS = LIMITS.browserTestMs;
const STAR = GOOD_FITS["star.fits"]!.bytes;

describe("fits to png with no browser", () => {
  test("the png pair needs no browser and no file of the assets folder", async () => {
    const out = await render({ type: "fits", source: STAR, format: "png", options: { stretch: "asinh" } }, { assetsUrl: ASSETS });
    const png = decodeGreyPng(out.bytes);
    expect([png.width, png.height, out.backend, out.mime]).toEqual([64, 48, "fits/png", "image/png"]);
  });
});

describe.skipIf(!haveBrowser)("fits through the browser stage", () => {
  test(
    "webp and jpeg have the pixel size of the image",
    async () => {
      const webp = await render({ type: "fits", source: STAR, format: "webp", options: { stretch: "asinh", quality: 80 } }, CONFIG);
      expect([isWebp(webp.bytes), webp.mime, webp.backend, webp.warnings]).toEqual([true, "image/webp", "fits/png+browser/chromium", ["2 pixels have no value and draw black"]]);
      expect(webpSize(webp.bytes)).toEqual({ width: 64, height: 48 });
      const jpeg = await render({ type: "fits", source: STAR, format: "jpeg", options: { stretch: "asinh" } }, CONFIG);
      expect([isJpeg(jpeg.bytes), jpeg.mime, jpeg.backend]).toEqual([true, "image/jpeg", "fits/png+browser/chromium"]);
      expect(jpegSize(jpeg.bytes)).toEqual({ width: 64, height: 48 });
      const small = await render({ type: "fits", source: STAR, format: "jpeg", options: { stretch: "asinh", quality: 5 } }, CONFIG);
      expect(small.bytes.byteLength).toBeLessThan(jpeg.bytes.byteLength);
    },
    TEST_MS,
  );

  test(
    "a bad file rejects with the error of the reader",
    async () => {
      const err = await rejectionOf(render({ type: "fits", source: STAR.subarray(0, 2880 + 100), format: "webp" }, CONFIG));
      expect([err.code, err.message]).toEqual(["E_INPUT", "unit 0: the data needs 12288 bytes; the file has 100 bytes after the header"]);
    },
    TEST_MS,
  );

  test(
    "the browser decodes the PNG of the stage to the grey levels that the stage wrote",
    async () => {
      const out = await render({ type: "fits", source: STAR, format: "png", options: { stretch: "asinh" } }, CONFIG);
      const grey = decodeGreyPng(out.bytes);
      const data = Buffer.from(out.bytes).toString("base64");
      const page = `<!DOCTYPE html><html><body style="margin:0"><img id="i" width="64" height="48" style="display:block" src="data:image/png;base64,${data}"></body></html>`;
      const shot = await render({ type: "html", source: page, format: "png", options: { width: 64, height: 48, selector: "#i" } }, CONFIG);
      const seen = decodePng(shot.bytes);
      expect([seen.width, seen.height]).toEqual([64, 48]);
      let differ = 0;
      const levels = new Set<number>();
      for (let i = 0; i < grey.pixels.length; i++) {
        const level = grey.pixels[i]!;
        levels.add(level);
        if (seen.rgba[i * 4] !== level || seen.rgba[i * 4 + 1] !== level || seen.rgba[i * 4 + 2] !== level) differ += 1;
      }
      expect(differ).toBe(0);
      expect(levels.size).toBeGreaterThan(100);
    },
    TEST_MS,
  );
});

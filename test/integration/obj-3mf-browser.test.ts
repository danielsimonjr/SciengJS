/**
 * The input types `obj` and `3mf` in the browser stage (design section "OBJ and 3MF"): the png, webp and jpeg of the
 * viewer page, and the pdf of the third-angle drawing. The assets folder comes from the installed packages, so the
 * tests pass before the build.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { render } from "../../src/index.ts";
import { makeAssetsFolder, makeScratch, makeFourJSAssetsFolder, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { isJpeg, isWebp, jpegSize, webpSize } from "../support/image-size.ts";
import { LIMITS } from "../support/limits.ts";
import { objQuads, objVertices } from "../support/obj-files.ts";
import { decodePng } from "../support/png-decode.ts";
import { BOX_MODEL, package3mf } from "../support/threemf-files.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);

// CI must name a browser and must never skip these tests. Locally a missing browser skips them with a reason.
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) {
  console.log(`obj and 3mf browser tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

const SCRATCH = makeScratch("sciengjs-obj-3mf-");
const ASSETS = makeAssetsFolder(SCRATCH, "assets", realFiles());
makeFourJSAssetsFolder(SCRATCH, "assets");
afterAll(() => removeScratch(SCRATCH));

const CONFIG = { browser: browserPath, timeoutMs: LIMITS.browserRenderMs, assetsUrl: ASSETS };
const TEST_MS = LIMITS.browserTestMs;
/** A box of faces with four corners: the reader gives the warning of the fan. */
const OBJ = objVertices([10, 20, 30]) + objQuads();
const FAN = "the obj file has faces with more than 3 vertices; each one became a fan of triangles, which is correct for a convex face only";
/** A package with deflated parts. */
const THREEMF = package3mf(BOX_MODEL, { method: 8 });
const SOURCES = [
  ["obj", OBJ, [FAN]],
  ["3mf", THREEMF, []],
] as const;

/** The number of pixels that are not the colour of the first pixel. */
function foregroundPixels(rgba: Uint8Array): number {
  let count = 0;
  for (let i = 4; i < rgba.length; i += 4) {
    if (rgba[i] !== rgba[0] || rgba[i + 1] !== rgba[1] || rgba[i + 2] !== rgba[2]) count += 1;
  }
  return count;
}

describe.skipIf(!haveBrowser)("obj and 3mf in the browser stage", () => {
  for (const [type, source, warnings] of SOURCES) {
    test(
      `${type} to png shows the model at the requested size, with the warnings of the reader`,
      async () => {
        const out = await render({ type, source, format: "png", options: { width: 320, height: 240 } }, CONFIG);
        expect(out.mime).toBe("image/png");
        expect(out.backend).toBe(`mesh/${type}+viewer+browser/chromium`);
        expect(out.warnings).toEqual([...warnings]);
        const png = decodePng(out.bytes);
        expect([png.width, png.height]).toEqual([320, 240]);
        expect(foregroundPixels(png.rgba)).toBeGreaterThan(500);
      },
      TEST_MS,
    );

    test(
      `${type} to webp and to jpeg give the image at the requested size`,
      async () => {
        const webp = await render({ type, source, format: "webp", options: { width: 320, height: 240, quality: 80 } }, CONFIG);
        expect(webp.mime).toBe("image/webp");
        expect(isWebp(webp.bytes)).toBe(true);
        expect(webpSize(webp.bytes)).toEqual({ width: 320, height: 240 });
        expect(webp.warnings).toEqual([...warnings]);
        const jpeg = await render({ type, source, format: "jpeg", options: { width: 200, height: 150, scale: 2 } }, CONFIG);
        expect(jpeg.mime).toBe("image/jpeg");
        expect(isJpeg(jpeg.bytes)).toBe(true);
        expect(jpegSize(jpeg.bytes)).toEqual({ width: 400, height: 300 });
      },
      2 * TEST_MS,
    );

    test(
      `${type} to pdf gives the third-angle drawing as one page`,
      async () => {
        const out = await render({ type, source, format: "pdf", options: { title: "A box" } }, CONFIG);
        expect(out.mime).toBe("application/pdf");
        expect(out.backend).toBe(`mesh/${type}+manifold+drawing+browser/chromium`);
        expect(out.warnings).toEqual([...warnings]);
        const text = Buffer.from(out.bytes).toString("latin1");
        expect(text.startsWith("%PDF-")).toBe(true);
        expect((text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length).toBe(1);
      },
      TEST_MS,
    );
  }
});

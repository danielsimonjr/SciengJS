/**
 * The picture outputs of a USD source in the headless browser (design section "USD input"): png, webp and jpeg of the
 * viewer page, and the pdf of the third-angle drawing. The tests make their assets folder from the installed
 * packages, so they pass before the build.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { render } from "../../src/index.ts";
import type { RenderRequest } from "../../src/types.ts";
import { makeAssetsFolder, makeScratch, makeFourJSAssetsFolder, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { isJpeg, isWebp, jpegSize, webpSize } from "../support/image-size.ts";
import { LIMITS } from "../support/limits.ts";
import { decodePng } from "../support/png-decode.ts";
import { boxPrim, usdaFile } from "../support/usd-files.ts";
import { zipFile } from "../support/usdz-zip-files.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);

// CI must name a browser and must never skip these tests. Locally a missing browser skips them with a reason.
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) {
  console.log(`USD browser tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

const SCRATCH = makeScratch("sciengjs-usd-browser-");
const ASSETS = makeAssetsFolder(SCRATCH, "assets", realFiles());
makeFourJSAssetsFolder(SCRATCH, "assets");
afterAll(() => removeScratch(SCRATCH));

const CONFIG = { browser: browserPath, timeoutMs: LIMITS.browserRenderMs, assetsUrl: ASSETS };
const TEST_MS = LIMITS.browserTestMs;

/** A red box in metres with the Y axis up, below a transform. */
const RED_BOX = usdaFile(
  `def Xform "part"\n{\n    double3 xformOp:translate = (0.01, 0, 0)\n    uniform token[] xformOpOrder = ["xformOp:translate"]\n${boxPrim("box", [0.02, 0.03, 0.01], ["color3f[] primvars:displayColor = [(1, 0, 0)]"], "    ")}\n}`,
  '(\n    metersPerUnit = 1\n    upAxis = "Y"\n)\n',
);

/** The sources of the tests, by input type. */
const SOURCES: { type: "usda" | "usdz"; source: string | Uint8Array }[] = [
  { type: "usda", source: RED_BOX },
  { type: "usdz", source: zipFile([{ name: "scene.usda", data: new TextEncoder().encode(RED_BOX) }], { align: true }) },
];

/** The count of the pixels that are red: the red channel is far above the green channel and the blue channel. */
function redPixels(rgba: Uint8Array): number {
  let red = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i]! > rgba[i + 1]! + 60 && rgba[i]! > rgba[i + 2]! + 60) red += 1;
  }
  return red;
}

describe.skipIf(!haveBrowser)("the picture outputs of a USD source in the browser", () => {
  for (const { type, source } of SOURCES) {
    const request = (format: RenderRequest["format"], options?: Record<string, unknown>): RenderRequest => ({ type, source, format, options }) as RenderRequest;

    test(`${type} to png shows the red box of the file`, async () => {
      const result = await render(request("png", { width: 320, height: 240 }), CONFIG);
      expect(result.mime).toBe("image/png");
      expect(result.backend).toBe(`mesh/${type}+viewer+browser/chromium`);
      expect(result.warnings).toEqual([]);
      const png = decodePng(result.bytes);
      expect([png.width, png.height]).toEqual([320, 240]);
      expect(redPixels(png.rgba)).toBeGreaterThan(500);
    }, TEST_MS);

    test(`${type} to webp and to jpeg gives an image of the size of the options`, async () => {
      const webp = await render(request("webp", { width: 320, height: 240 }), CONFIG);
      expect(webp.mime).toBe("image/webp");
      expect(isWebp(webp.bytes)).toBe(true);
      expect(webpSize(webp.bytes)).toEqual({ width: 320, height: 240 });
      const jpeg = await render(request("jpeg", { width: 200, height: 150, scale: 2, quality: 80 }), CONFIG);
      expect(jpeg.mime).toBe("image/jpeg");
      expect(isJpeg(jpeg.bytes)).toBe(true);
      expect(jpegSize(jpeg.bytes)).toEqual({ width: 400, height: 300 });
    }, TEST_MS);

    test(`${type} to pdf gives the one-page drawing, with the colour warning`, async () => {
      const result = await render(request("pdf", { title: "a red box" }), CONFIG);
      expect(result.mime).toBe("application/pdf");
      expect(result.backend).toBe(`mesh/${type}+manifold+drawing+browser/chromium`);
      const text = Buffer.from(result.bytes).toString("latin1");
      expect(text.startsWith("%PDF-")).toBe(true);
      expect((text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length).toBe(1);
      expect(result.warnings).toEqual(["pdf holds no colour; the colours of the model are dropped"]);
    }, TEST_MS);
  }

  test("the warnings of the USD reader are in the png output", async () => {
    const result = await render({ type: "usda", source: `${RED_BOX}def Camera "c" {}\n`, format: "png", options: { width: 160, height: 120 } }, CONFIG);
    expect(result.warnings).toEqual(["the reader skips each prim of the type Camera"]);
  }, TEST_MS);
});

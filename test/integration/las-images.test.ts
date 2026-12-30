import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { render } from "../../src/index.ts";
import { makeFourJSAssetsFolder, makeScratch, removeScratch } from "../support/assets-fixture.ts";
import { jpegSize, pngSize, webpSize } from "../support/image-size.ts";
import { tile } from "../support/las.ts";
import { LIMITS } from "../support/limits.ts";

const browser = process.env.SCIENG_BROWSER ?? "";
if (!existsSync(browser)) {
  if (process.env.CI) throw new Error("SCIENG_BROWSER must name an existing browser in CI");
  console.log("LAS image tests skipped because SCIENG_BROWSER does not name a browser");
}
const scratch = makeScratch("sciengjs-las-images-");
const assetsUrl = makeFourJSAssetsFolder(scratch);
afterAll(() => removeScratch(scratch));

describe.skipIf(!existsSync(browser))("LAS viewer images", () => {
  for (const format of ["png", "webp", "jpeg"] as const) {
    test(format, async () => {
      const options = { width: 320, height: 240, color: "rgb" as const, maxPoints: 3 };
      const out = await render({ type: "las", source: tile(), format, options }, { browser, assetsUrl, timeoutMs: LIMITS.browserRenderMs });
      const size = { png: pngSize, webp: webpSize, jpeg: jpegSize }[format];
      expect(size(out.bytes)).toEqual({ width: 320, height: 240 });
      expect(out.warnings).toContain("LAS output keeps 3 of 5 points");
    }, LIMITS.browserTestMs);
  }
});

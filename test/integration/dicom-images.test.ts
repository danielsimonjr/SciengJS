import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { render } from "../../src/index.ts";
import { dicom } from "../support/dicom.ts";
import { jpegSize, webpSize } from "../support/image-size.ts";
import { LIMITS } from "../support/limits.ts";

const browser = process.env.SCIENG_BROWSER ?? "";
if (!existsSync(browser)) {
  if (process.env.CI) throw new Error("SCIENG_BROWSER must name an existing browser in CI");
  console.log("DICOM image tests skipped because SCIENG_BROWSER does not name a browser");
}

describe.skipIf(!existsSync(browser))("DICOM preview", () => {
  for (const format of ["webp", "jpeg"] as const) {
    test(format, async () => {
      const source = dicom({ syntax: "rle", frames: 2, rgb: true });
      const options = { quality: 80, frame: 2 };
      const out = await render({ type: "dicom", source, format, options }, { browser, timeoutMs: LIMITS.browserRenderMs });
      expect(({ webp: webpSize, jpeg: jpegSize })[format](out.bytes)).toEqual({ width: 2, height: 2 });
      expect(out.warnings).toEqual([]);
    }, LIMITS.browserTestMs);
  }
});

import { afterAll, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { packSourceFile, render } from "../../src/index.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { isJpeg, isWebp } from "../support/image-size.ts";
import { LIMITS } from "../support/limits.ts";
import { inspectPdf } from "../support/pdf-inspect.ts";
import { countDarkPixels, decodePng } from "../support/png-decode.ts";

const browser = process.env.SCIENG_BROWSER;
const haveBrowser = browser !== undefined && existsSync(browser);
if (!haveBrowser && process.env.CI) throw new Error("SCIENG_BROWSER must name an existing browser in CI");
if (!haveBrowser) console.log("CDF browser tests skipped because SCIENG_BROWSER does not name an existing browser.");

const scratch = makeScratch("scieng-cdf-model-");
afterAll(() => removeScratch(scratch));
const assetsUrl = makeAssetsFolder(scratch, "assets", realFiles());
const config = { assetsUrl, browser, allowNetwork: "none" as const, timeoutMs: LIMITS.browserRenderMs };
const cdf = readFileSync(new URL("../corpus/cdf/nasa/rebuild.cdf", import.meta.url));

for (const [type, format] of [["scng", "svg"], ["model", "html"], ["model", "png"], ["scng", "webp"], ["model", "jpeg"], ["scng", "pdf"]] as const) {
  const needsBrowser = format === "pdf" || format === "webp" || format === "jpeg";
  test.skipIf(needsBrowser && !haveBrowser)(`${type} renders NASA's CDF series to ${format} without options`, async () => {
    const source = packSourceFile("cdf", cdf, type).bytes;
    const { warnings, bytes } = await render({ type, format, source }, config);
    expect(warnings[0]).toContain("series");
    if (format === "svg" || format === "html") expect(new TextDecoder().decode(bytes)).toContain("series");
    if (format === "png") expect(countDarkPixels(decodePng(bytes), 500)).toBeGreaterThan(10000);
    if (format === "jpeg") expect(isJpeg(bytes)).toBe(true);
    if (format === "webp") expect(isWebp(bytes)).toBe(true);
    if (format === "pdf") expect(inspectPdf(bytes).pages).toBe(1);
  }, LIMITS.browserTestMs);
}

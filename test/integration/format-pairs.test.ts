import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { render } from "../../src/index.ts";
import { makeScratch, makeFourJSAssetsFolder, removeScratch } from "../support/assets-fixture.ts";
import { jpegSize, webpSize } from "../support/image-size.ts";
import { LIMITS } from "../support/limits.ts";

const browser = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browser !== "" && existsSync(browser);
if (process.env.CI && !haveBrowser) throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browser}"`);
if (!haveBrowser) console.log("Lean and YAML browser tests skipped because SCIENG_BROWSER does not name a browser");

const scratch = makeScratch("scieng-outline-browser-");
const assetsUrl = makeFourJSAssetsFolder(scratch);
afterAll(() => removeScratch(scratch));
const config = { browser, assetsUrl, timeoutMs: LIMITS.browserRenderMs };

for (const type of ["lean", "yaml"] as const) {
  const source = readFileSync(new URL(`../corpus/${type}/sample.${type}`, import.meta.url), "utf8");

  describe.skipIf(!haveBrowser)(type + " outline in Chromium", () => {
    for (const format of ["webp", "jpeg"] as const) {
      test(format + " has the pixel size of the approved outline at the given scale", async () => {
        const svg = readFileSync(new URL(`../corpus/${type}/sample.expected.svg`, import.meta.url), "utf8");
        const [width, height] = /<svg[^>]* width="(\d+)" height="(\d+)"/.exec(svg)!.slice(1).map(Number);
        const result = await render({ type, source, format, options: { scale: 0.5, quality: 85 } }, config);
        expect(result.mime).toBe("image/" + format);
        const size = format === "webp" ? webpSize(result.bytes) : jpegSize(result.bytes);
        expect(size).toEqual({ width: width! / 2, height: height! / 2 });
      }, LIMITS.browserTestMs);
    }

    test("PDF prints the complete outline on one page", async () => {
      const result = await render({ type, source, format: "pdf" }, config);
      expect(result.mime).toBe("application/pdf");
      const file = Buffer.from(result.bytes).toString("latin1");
      expect(file.startsWith("%PDF-")).toBe(true);
      expect(file.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
    }, LIMITS.browserTestMs);

    test("PDF3D embeds the selected model and reports the loss of text", async () => {
      const modelFormat = type === "lean" ? "u3d" : "prc";
      const result = await render({ type, source, format: "pdf3d", options: { modelFormat } }, config);
      expect(result.mime).toBe("application/pdf");
      const file = Buffer.from(result.bytes).toString("latin1");
      expect(file.startsWith("%PDF-")).toBe(true);
      expect(file).toContain("/Type /Annot /Subtype /3D");
      expect(file).toContain("/Type /3D /Subtype /" + modelFormat.toUpperCase());
      expect(result.warnings.join(" ")).toContain("cannot recover the source");
    }, LIMITS.browserTestMs);
  });
}

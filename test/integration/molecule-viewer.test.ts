// The molecule input types in the browser: the png, webp and jpeg of the viewer page, and the page checker on the html page.
import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { render } from "../../src/index.ts";
import { pinnedFourJS } from "../../src/mesh/pinned-fourjs.ts";
import type { InputType } from "../../src/types.ts";
import { makeScratch, makeFourJSAssetsFolder, removeScratch } from "../support/assets-fixture.ts";
import { readGlb } from "../support/glb-reader.ts";
import { isJpeg, isWebp, jpegSize, webpSize } from "../support/image-size.ts";
import { LIMITS } from "../support/limits.ts";
import { checkPage } from "../support/page-checker.ts";
import { decodePng } from "../support/png-decode.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);
// The build fills assets/, and the tests can run before the build. So the tests copy the pinned files from the installed package.
const SCRATCH = makeScratch("sciengjs-molecule-");
const ASSETS = makeFourJSAssetsFolder(SCRATCH);
afterAll(() => removeScratch(SCRATCH));
const CORPUS = fileURLToPath(new URL("../corpus/molecule/", import.meta.url));
const CONFIG = { browser: browserPath, assetsUrl: ASSETS, timeoutMs: LIMITS.browserRenderMs };

// CI must name a browser and must never skip these tests. Locally a missing browser skips them with a reason.
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) {
  console.log(`molecule viewer browser tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

/** One sample of each molecule input type, with the options of its picture. */
const SAMPLES: [InputType, string, Record<string, unknown>][] = [
  ["xyz", "water.xyz", { style: "spacefill" }],
  ["pdb", "peptide.pdb", { style: "spacefill", water: true }],
  ["cif", "monoclinic.cif", { style: "spacefill" }],
];

/** The numbers of the pixels that are red and that differ from the first pixel, which is the page background. */
function pixels(rgba: Uint8Array): { red: number; foreground: number } {
  let red = 0;
  let foreground = 0;
  for (let i = 4; i < rgba.length; i += 4) {
    const [r, g, b] = [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!];
    if (r > g + 60 && r > b + 60) red += 1;
    if (Math.abs(r - rgba[0]!) + Math.abs(g - rgba[1]!) + Math.abs(b - rgba[2]!) > 12) foreground += 1;
  }
  return { red, foreground };
}

describe.skipIf(!haveBrowser)("the molecule viewer in the browser", () => {
  for (const [type, file, options] of SAMPLES) {
    const source = readFileSync(CORPUS + file, "utf8");

    test(`${type} renders to a png that shows the atoms in their colours`, async () => {
      const result = await render({ type, source, format: "png", options: { width: 320, height: 240, ...options } } as never, CONFIG);
      expect(result.mime).toBe("image/png");
      const png = decodePng(result.bytes);
      expect([png.width, png.height]).toEqual([320, 240]);
      const count = pixels(png.rgba);
      // Each sample holds an oxygen atom or a chlorine atom next to atoms of another colour.
      expect(count.foreground).toBeGreaterThan(1500);
      expect(count.red).toBeGreaterThan(200);
      expect(count.foreground).toBeGreaterThan(count.red);
    }, LIMITS.browserTestMs);

    test(`${type} renders to webp and to jpeg of the requested size`, async () => {
      const webp = await render({ type, source, format: "webp", options: { width: 200, height: 160, quality: 80 } } as never, CONFIG);
      expect(webp.mime).toBe("image/webp");
      expect(isWebp(webp.bytes)).toBe(true);
      expect(webpSize(webp.bytes)).toEqual({ width: 200, height: 160 });
      const jpeg = await render({ type, source, format: "jpeg", options: { width: 200, height: 160 } } as never, CONFIG);
      expect(jpeg.mime).toBe("image/jpeg");
      expect(isJpeg(jpeg.bytes)).toBe(true);
      expect(jpegSize(jpeg.bytes)).toEqual({ width: 200, height: 160 });
    }, LIMITS.browserTestMs);

    test(`the html page of ${type} passes the page checker with the pinned modules fulfilled`, async () => {
      const dir = mkdtempSync(join(tmpdir(), "sciengjs-molecule-"));
      try {
        const result = await render({ type, source, format: "html", options: {} } as never, {});
        const htmlPath = join(dir, "viewer.html");
        writeFileSync(htmlPath, result.bytes);
        const check = await checkPage({ browserPath, htmlPath, pinned: pinnedFourJS(ASSETS), drawingSelectors: ["#sciengjs-controls"], settleMs: 1500, softwareGl: true });
        expect(check.problems).toEqual([]);
        const text = new TextDecoder().decode(result.bytes);
        const glb = new Uint8Array(Buffer.from(/const GLB_BASE64 = "([^"]+)"/.exec(text)![1]!, "base64"));
        expect(readGlb(glb).primitives.length).toBeGreaterThan(1);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }, 120000);
  }
});

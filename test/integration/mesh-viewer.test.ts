import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { render } from "../../src/index.ts";
import { renderHtmlPage } from "../../src/browser/render.ts";
import { FOURJS_MODULES } from "../../src/browser/pinned.ts";
import { pinnedFourJS } from "../../src/mesh/pinned-fourjs.ts";
import { readCad, writeGlb } from "../../src/mesh/index.ts";
import { viewerPageHtml } from "../../src/mesh/viewer.ts";
import { checkPage } from "../support/page-checker.ts";
import { decodePng } from "../support/png-decode.ts";
import { makeScratch, makeFourJSAssetsFolder, removeScratch } from "../support/assets-fixture.ts";
import { readGlb } from "../support/glb-reader.ts";
import { TEST_PROFILE_REMOVE_MS } from "../support/settings.ts";
import { LIMITS } from "../support/limits.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);
// The build fills assets/, and the tests can run before the build. So the tests copy the pinned files from the installed package.
const SCRATCH = makeScratch("sciengjs-viewer-");
const ASSETS = makeFourJSAssetsFolder(SCRATCH);
afterAll(() => removeScratch(SCRATCH));
const CORPUS = fileURLToPath(new URL("../corpus/mesh/", import.meta.url));
const STEP = new Uint8Array(readFileSync(CORPUS + "red_cube_blue_cylinder.step"));
const BREP = new Uint8Array(readFileSync(CORPUS + "cylinder1.brep"));
const STL = new Uint8Array(readFileSync(CORPUS + "../stl/box-ascii.stl"));
const GLB = new Uint8Array(readFileSync(CORPUS + "../glb/two-nodes.glb"));
const USDA = readFileSync(CORPUS + "../usda/nested-transforms.usda", "utf8");
const USDZ = new Uint8Array(readFileSync(CORPUS + "../usdz/box.usdz"));

// CI must name a browser and must never skip these tests. Locally a missing browser skips them with a reason.
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) {
  console.log(`mesh viewer browser tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

/** The count of pixels that differ from the first pixel, which is the page background. */
function foregroundPixels(rgba: Uint8Array): number {
  let n = 0;
  for (let i = 4; i < rgba.length; i += 4) {
    if (Math.abs(rgba[i]! - rgba[0]!) + Math.abs(rgba[i + 1]! - rgba[1]!) + Math.abs(rgba[i + 2]! - rgba[2]!) > 12) n += 1;
  }
  return n;
}

/** The count of distinct colours of the image, at four bits per channel. */
function distinctColours(rgba: Uint8Array): number {
  const seen = new Set<number>();
  for (let i = 0; i < rgba.length; i += 4) seen.add(((rgba[i]! >> 4) << 8) | ((rgba[i + 1]! >> 4) << 4) | (rgba[i + 2]! >> 4));
  return seen.size;
}

/** Draw the supplied GLB or the STEP sample after a script runs in the viewer module. */
async function drawWith(action: string, model?: Uint8Array): Promise<{ rgba: Uint8Array; blocked: string[] }> {
  const glb = model ?? writeGlb(await readCad("step", STEP, "millimeter"));
  const html = viewerPageHtml(glb, { controls: false }).replace(
    'window.__sciengDone = { ok: true, svg: "" };',
    `${action}; render(); window.__sciengDone = { ok: true, svg: "" };`,
  );
  const out = await renderHtmlPage({
    html,
    format: "png",
    width: 400,
    height: 300,
    scale: 1,
    browser: browserPath,
    timeoutMs: 60000, profileRemoveMs: TEST_PROFILE_REMOVE_MS,
    pinned: pinnedFourJS(ASSETS),
    awaitReady: true,
  });
  return { rgba: decodePng(out.bytes).rgba, blocked: out.blocked };
}

describe.skipIf(!haveBrowser)("mesh viewer in the browser", () => {
  for (const [type, source] of [["step", STEP], ["brep", BREP], ["stl", STL], ["glb", GLB], ["usda", USDA], ["usdz", USDZ]] as const) {
    test(`${type} renders to a png that is valid and not one flat colour`, async () => {
      const result = await render({ type, source, format: "png", options: { width: 320, height: 240 } }, { browser: browserPath, assetsUrl: ASSETS });
      expect(result.mime).toBe("image/png");
      expect(result.warnings).toEqual([]);
      const png = decodePng(result.bytes);
      expect([png.width, png.height]).toEqual([320, 240]);
      expect(distinctColours(png.rgba)).toBeGreaterThan(3);
      expect(foregroundPixels(png.rgba)).toBeGreaterThan(500);
    }, 90000);
  }

  test("a cad document renders to a png that shows the red cube and the blue cut face", async () => {
    const source = JSON.stringify({
      version: 1,
      model: {
        type: "difference",
        children: [
          { type: "cube", size: 2, center: true, color: [1, 0, 0] },
          { type: "cylinder", height: 4, radius: 0.6, center: true, color: [0, 0, 1] },
        ],
      },
    });
    const result = await render({ type: "cad", source, format: "png", options: {} }, { browser: browserPath, assetsUrl: ASSETS });
    expect(result.mime).toBe("image/png");
    const { rgba } = decodePng(result.bytes);
    let red = 0;
    let blue = 0;
    for (let i = 0; i < rgba.length; i += 4) {
      const [r, g, b] = [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!];
      if (r > g + 60 && r > b + 60) red += 1;
      if (b > r + 40 && b > g + 20) blue += 1;
    }
    expect(red).toBeGreaterThan(500);
    expect(blue).toBeGreaterThan(100);
  }, 90000);

  test("the png of the step sample shows the red cube and the blue cylinder", async () => {
    // The step png ended at 60 s once on a loaded machine: the render limit is below the test limit, so the test limit decides.
    const result = await render({ type: "step", source: STEP, format: "png", options: {} }, { browser: browserPath, assetsUrl: ASSETS, timeoutMs: LIMITS.browserRenderMs });
    const { rgba } = decodePng(result.bytes);
    let red = 0;
    let blue = 0;
    for (let i = 0; i < rgba.length; i += 4) {
      const [r, g, b] = [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!];
      if (r > g + 60 && r > b + 60) red += 1;
      if (b > r + 40 && b > g + 20) blue += 1;
    }
    expect(red).toBeGreaterThan(500);
    expect(blue).toBeGreaterThan(500);
  }, LIMITS.browserTestMs);

  test("the render requests no address except the pinned modules", async () => {
    const out = await drawWith("");
    expect(out.blocked).toEqual([]);
  }, 90000);

  test("a distant mesh keeps the same framing when the centre falls between two float32 values", async () => {
    const triangle = (x: number) => writeGlb([{
      name: "triangle", positions: new Float32Array([x, 0, 0, x + 8, 0, 0, x, 8, 0]),
      indices: new Uint32Array([0, 1, 2]), normals: undefined, faces: [],
    }]);
    const near = await drawWith("", triangle(0));
    const far = await drawWith("", triangle(1e8));
    const pixels = foregroundPixels(near.rgba);
    expect(pixels).toBeGreaterThan(500);
    expect(Math.abs(foregroundPixels(far.rgba) - pixels)).toBeLessThan(pixels * 0.01);
  }, 90000);

  test("a surface without normals keeps its lighting at small and large scales", async () => {
    async function brightness(s: number): Promise<number> {
      const quad = writeGlb([{
        name: "surface", positions: new Float32Array([0, 0, 0, s, 0, 0, s, s, 0, 0, s, 0]),
        indices: new Uint32Array([0, 1, 2, 0, 2, 3]), normals: undefined, faces: [],
      }]);
      const { rgba } = await drawWith("", quad);
      // The centre of the image is inside the quad, away from its outline.
      let sum = 0;
      for (let y = 130; y < 170; y++) {
        for (let x = 180; x < 220; x++) sum += rgba[4 * (y * 400 + x)]!;
      }
      return sum / 1600;
    }
    const reference = await brightness(1);
    expect(reference).toBeGreaterThan(30);
    expect(reference).toBeLessThan(230);
    for (const s of [1e-12, 1e12]) expect(Math.abs((await brightness(s)) - reference)).toBeLessThan(3);
  }, 90000);

  test("orbit, pan and zoom change the camera and a released pointer stops turning it", async () => {
    const out = await drawWith(`
      // Synthetic events have no operating system pointer to capture.
      canvas.setPointerCapture = () => {};
      const gesture = (type, x, buttons) => canvas.dispatchEvent(new PointerEvent(type, {
        pointerId: 1, clientX: x, clientY: 50, buttons,
      }));
      const initial = camera.position.clone();
      gesture("pointerdown", 120, 1);
      gesture("pointermove", 150, 1);
      if (camera.position.equals(initial)) throw new Error("orbit did not turn");
      gesture("pointerup", 150, 0);
      const released = camera.position.clone();
      gesture("pointermove", 180, 0);
      if (!camera.position.equals(released)) throw new Error("orbit continued after release");
      const target = camera.target.clone();
      gesture("pointerdown", 150, 2);
      gesture("pointermove", 160, 2);
      gesture("pointerup", 160, 0);
      if (camera.target.equals(target)) throw new Error("pan did not move the target");
      const radius = camera.position.distanceTo(camera.target);
      canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: -50 }));
      if (camera.position.distanceTo(camera.target) >= radius) throw new Error("zoom did not move closer");
    `);
    expect(out.blocked).toEqual([]);
    expect(foregroundPixels(out.rgba)).toBeGreaterThan(500);
  }, 90000);

  test("a section plane removes part of the model", async () => {
    const whole = await drawWith("");
    const cut = await drawWith("window.__sciengViewer.setSection(0, true, 0.3)");
    expect(foregroundPixels(cut.rgba)).toBeLessThan(foregroundPixels(whole.rgba) * 0.9);
    expect(foregroundPixels(cut.rgba)).toBeGreaterThan(100);
  }, 90000);

  test("the exploded view moves the parts apart", async () => {
    const whole = await drawWith("");
    const exploded = await drawWith("window.__sciengViewer.setExplode(1)");
    let differing = 0;
    for (let i = 0; i < whole.rgba.length; i += 4) {
      if (whole.rgba[i] !== exploded.rgba[i] || whole.rgba[i + 2] !== exploded.rgba[i + 2]) differing += 1;
    }
    expect(differing).toBeGreaterThan(500);
  }, 90000);

  test("the html page passes the page checker with the pinned modules fulfilled and the panel in place", async () => {
    const dir = mkdtempSync(join(tmpdir(), "sciengjs-viewer-"));
    try {
      const result = await render({ type: "step", source: STEP, format: "html", options: {} }, {});
      const htmlPath = join(dir, "viewer.html");
      writeFileSync(htmlPath, result.bytes);
      const check = await checkPage({ browserPath, htmlPath, pinned: pinnedFourJS(ASSETS), drawingSelectors: ["#sciengjs-controls"], settleMs: 1500, softwareGl: true });
      expect(check.problems).toEqual([]);
      expect(FOURJS_MODULES.length).toBe(pinnedFourJS(ASSETS).size);
      const text = new TextDecoder().decode(result.bytes);
      const glb = new Uint8Array(Buffer.from(/const GLB_BASE64 = "([^"]+)"/.exec(text)![1]!, "base64"));
      expect(readGlb(glb).primitives.length).toBeGreaterThan(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120000);
});

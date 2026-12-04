/**
 * plot to pdf in the real browser stage. The test prints real pdf files and reads them back: the page count and the
 * page size, the vector content (paths and real text, no image), the content of the drawing, and the equality of
 * two renders. The sysml pdf is the sibling that shows what the browser stage gives for an SVG with text.
 */
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { MAX_SIDE } from "../../src/browser/input.ts";
import { render } from "../../src/index.ts";
import type { RenderRequest } from "../../src/index.ts";
import { hasStrokeColor, inspectPdf, pathOperatorCount, textOperatorCount, withoutDates } from "../support/pdf-inspect.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);

// CI must name a browser and must never skip these tests. Locally a missing browser skips them with a reason.
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) {
  console.log(`plot pdf tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

const TITLE = "Step response";
const FIRST_TRACE = "#1f77b4";
const SECOND_TRACE = "#ff7f0e";

/** A figure with a title, two traces, markers and an axis title. The layout gets the given keys. */
function figure(layout: Record<string, unknown> = {}): string {
  return JSON.stringify({
    data: [
      { type: "scatter", mode: "lines+markers", x: [0, 1, 2, 3, 4], y: [0, 1, 4, 9, 16], name: "alpha" },
      { type: "scatter", mode: "lines", x: [0, 1, 2, 3, 4], y: [16, 9, 4, 1, 0], name: "beta" },
    ],
    layout: { title: { text: TITLE }, xaxis: { title: { text: "time" } }, ...layout },
  });
}

const pdf = (source: string, options: Record<string, unknown> = {}) =>
  render({ type: "plot", format: "pdf", source, options } as RenderRequest, { browser: browserPath });

/** Runs a render once and gives every test the same result, so that the file starts the browser only as often as it must. */
function once<T>(make: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined;
  return () => (pending ??= make());
}

const sized = once(() => pdf(figure({ width: 400, height: 300 })));
const sizedAgain = once(() => pdf(figure({ width: 400, height: 300 })));
const byDefault = once(() => pdf(figure()));
const widest = once(() => pdf(figure({ width: MAX_SIDE, height: 200 })));
const sibling = once(() =>
  render({ type: "sysml", format: "pdf", source: "part def A { part b : B; } part def B;" } as RenderRequest, { browser: browserPath }),
);

describe.skipIf(!haveBrowser)("plot to pdf", () => {
  test("gives one page and names the backend", async () => {
    const out = await sized();
    const info = inspectPdf(out.bytes);
    expect(out.mime).toBe("application/pdf");
    expect(out.backend).toBe("plot/svg+browser/chromium");
    expect(new TextDecoder().decode(out.bytes.slice(0, 5))).toBe("%PDF-");
    expect(info.pages).toBe(1);
    expect(info.boxes.length).toBe(1);
  }, 120000);

  test("the page is the figure size: 400 by 300 CSS pixels are 300 by 225 points", async () => {
    const [box] = inspectPdf((await sized()).bytes).boxes;
    expect(box![0]).toBe(0);
    expect(box![1]).toBe(0);
    expect(Math.abs(box![2]! - 300)).toBeLessThan(0.5);
    expect(Math.abs(box![3]! - 225)).toBeLessThan(0.5);
  }, 120000);

  test("a figure with no size is 700 by 450 CSS pixels, 525 by 337.5 points", async () => {
    const info = inspectPdf((await byDefault()).bytes);
    expect(info.pages).toBe(1);
    expect(Math.abs(info.boxes[0]![2]! - 525)).toBeLessThan(0.5);
    expect(Math.abs(info.boxes[0]![3]! - 337.5)).toBeLessThan(0.5);
  }, 120000);

  test("a figure of the largest side is one page of 12288 points", async () => {
    const info = inspectPdf((await widest()).bytes);
    expect(info.pages).toBe(1);
    expect(Math.abs(info.boxes[0]![2]! - 12288)).toBeLessThan(0.5);
    expect(Math.abs(info.boxes[0]![3]! - 150)).toBeLessThan(0.5);
  }, 120000);

  test("the drawing is vector: paths, no image", async () => {
    const info = inspectPdf((await sized()).bytes);
    expect(info.images).toBe(0);
    // Two traces, five markers, ticks, grid lines and the frame are paths.
    expect(pathOperatorCount(info)).toBeGreaterThan(30);
    expect((info.operators.get("S") ?? 0) + (info.operators.get("f") ?? 0)).toBeGreaterThan(10);
  }, 120000);

  test("the text stays text with an embedded font, as in the sysml pdf", async () => {
    const info = inspectPdf((await sized()).bytes);
    const reference = inspectPdf((await sibling()).bytes);
    expect(info.fonts).toBeGreaterThanOrEqual(1);
    expect(textOperatorCount(info)).toBeGreaterThan(0);
    expect(reference.fonts).toBeGreaterThanOrEqual(1);
    expect(textOperatorCount(reference)).toBeGreaterThan(0);
    expect(reference.images).toBe(0);
    // The font map reaches every character of the title, so a viewer finds and copies the words.
    for (const ch of new Set(TITLE.replace(/ /g, ""))) expect(info.mappedCodePoints.has(ch.codePointAt(0)!)).toBe(true);
  }, 120000);

  test("the page is not blank: each trace colour strokes a path, and the text draws", async () => {
    const info = inspectPdf((await sized()).bytes);
    expect(hasStrokeColor(info, FIRST_TRACE)).toBe(true);
    expect(hasStrokeColor(info, SECOND_TRACE)).toBe(true);
    expect(textOperatorCount(info)).toBeGreaterThanOrEqual(8);
  }, 120000);

  test("two renders of one figure differ only in the creation and modification dates, as two sysml renders do", async () => {
    const first = (await sized()).bytes;
    const second = (await sizedAgain()).bytes;
    expect(Buffer.compare(withoutDates(first), withoutDates(second))).toBe(0);
  }, 120000);

  test("the inspector can fail: a raster pdf shows an image, and a blank pdf shows no path and no trace colour", async () => {
    const dot = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const raster = await render({ type: "html", format: "pdf", source: `<img width="40" height="40" src="data:image/png;base64,${dot}">` } as RenderRequest, {
      browser: browserPath,
    });
    expect(inspectPdf(raster.bytes).images).toBeGreaterThanOrEqual(1);
    const blank = inspectPdf((await render({ type: "html", format: "pdf", source: "<p></p>" } as RenderRequest, { browser: browserPath })).bytes);
    expect(pathOperatorCount(blank)).toBeLessThanOrEqual(1);
    expect(textOperatorCount(blank)).toBe(0);
    expect(hasStrokeColor(blank, FIRST_TRACE)).toBe(false);
  }, 120000);

  test("a lenient figure keeps the reader warnings", async () => {
    const out = await pdf(figure({ margin: { l: 10 } }), { lenient: true });
    expect(out.warnings.some((w) => w.includes("margin"))).toBe(true);
    expect(inspectPdf(out.bytes).pages).toBe(1);
  }, 120000);
});

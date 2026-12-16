/**
 * smiles, mol and sdf to pdf in the real browser stage. The test prints real pdf files and reads them back: one page of the
 * size of the cropped drawing, vector paths and real text, and no image.
 */
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { render } from "../../src/index.ts";
import type { RenderRequest } from "../../src/index.ts";
import { inspectPdf, pathOperatorCount, textOperatorCount } from "../support/pdf-inspect.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);

// CI must name a browser and must never skip these tests. Locally a missing browser skips them with a reason.
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) {
  console.log(`chem pdf tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

const CAFFEINE = "Cn1cnc2c1c(=O)n(C)c(=O)n2C";
const ETHANOL_MOL = readFileSync(fileURLToPath(new URL("../corpus/mol/ethanol.mol", import.meta.url)), "utf8");

const run = (type: "smiles" | "mol", format: "pdf" | "svg", source: string) =>
  render({ type, format, source } as RenderRequest, { browser: browserPath });

describe.skipIf(!haveBrowser)("sdf in the browser stage", () => {
  const THREE = readFileSync(fileURLToPath(new URL("../corpus/sdf/three.sdf", import.meta.url)), "utf8");
  const sdf = (format: "pdf" | "svg" | "webp" | "jpeg", options: Record<string, unknown>) =>
    render({ type: "sdf", format, source: THREE, options } as RenderRequest, { browser: browserPath });

  test("a grid gives one page of the size of the grid, with the labels as real text and no image", async () => {
    const out = await sdf("pdf", { columns: 3, label: "NAME" });
    expect(out.mime).toBe("application/pdf");
    expect(out.backend).toBe("chem/openchemlib+browser/chromium");
    const info = inspectPdf(out.bytes);
    expect(info.pages).toBe(1);
    expect(info.images).toBe(0);
    expect(pathOperatorCount(info)).toBeGreaterThan(10);
    // The labels ethanol, glycine and benzene are real text of the pdf.
    for (const letter of "ethanolgycbz") expect(info.mappedCodePoints.has(letter.codePointAt(0)!)).toBe(true);
    // The grid is 720 by 204 CSS pixels: 540 by 153 points.
    const [box] = info.boxes;
    expect(Math.abs(box![2]! - 540)).toBeLessThan(1.5);
    expect(Math.abs(box![3]! - 153)).toBeLessThan(1.5);
  }, 120000);

  test("one record gives the page of a mol render of its Molfile", async () => {
    const info = inspectPdf((await sdf("pdf", { record: 1 })).bytes);
    const mol = inspectPdf((await run("mol", "pdf", ETHANOL_MOL)).bytes);
    expect(info.boxes).toEqual(mol.boxes);
    expect(info.images).toBe(0);
  }, 120000);

  test("a grid gives a WebP image and a JPEG image of the grid size", async () => {
    const webp = await sdf("webp", { columns: 3 });
    expect(webp.mime).toBe("image/webp");
    expect(webp.backend).toBe("chem/openchemlib+browser/chromium");
    expect(new TextDecoder("latin1").decode(webp.bytes.slice(8, 12))).toBe("WEBP");
    const jpeg = await sdf("jpeg", { columns: 3, label: "NAME", quality: 80, scale: 2 });
    expect(jpeg.mime).toBe("image/jpeg");
    expect([jpeg.bytes[0], jpeg.bytes[1]]).toEqual([0xff, 0xd8]);
    // The frame header of the JPEG holds the height and the width: 204 by 720 CSS pixels at the scale 2.
    const at = jpeg.bytes.findIndex((byte, i) => byte === 0xff && (jpeg.bytes[i + 1] === 0xc0 || jpeg.bytes[i + 1] === 0xc2));
    expect([(jpeg.bytes[at + 5]! << 8) | jpeg.bytes[at + 6]!, (jpeg.bytes[at + 7]! << 8) | jpeg.bytes[at + 8]!]).toEqual([408, 1440]);
  }, 120000);
});

describe.skipIf(!haveBrowser)("smiles and mol to pdf", () => {
  test("caffeine gives one page of the size of the cropped drawing, with paths and text and no image", async () => {
    const out = await run("smiles", "pdf", CAFFEINE);
    expect(out.mime).toBe("application/pdf");
    expect(out.backend).toBe("chem/openchemlib+browser/chromium");
    expect(new TextDecoder().decode(out.bytes.slice(0, 5))).toBe("%PDF-");
    const info = inspectPdf(out.bytes);
    expect(info.pages).toBe(1);
    expect(info.images).toBe(0);
    expect(pathOperatorCount(info)).toBeGreaterThan(14);
    expect(textOperatorCount(info)).toBeGreaterThan(0);
    // The labels N and O are real text of the pdf.
    expect(info.mappedCodePoints.has("N".codePointAt(0)!)).toBe(true);
    expect(info.mappedCodePoints.has("O".codePointAt(0)!)).toBe(true);
    // The page is the SVG size: CSS pixels times 0.75 are points.
    const svg = new TextDecoder().decode((await run("smiles", "svg", CAFFEINE)).bytes);
    const [, width, height] = /width="(\d+)px" height="(\d+)px"/.exec(svg)!;
    const [box] = info.boxes;
    expect(Math.abs(box![2]! - Number(width) * 0.75)).toBeLessThan(1.5);
    expect(Math.abs(box![3]! - Number(height) * 0.75)).toBeLessThan(1.5);
  }, 120000);

  test("smiles to webp gives a WebP image, and mol to jpeg gives a JPEG image", async () => {
    const webp = await render({ type: "smiles", format: "webp", source: CAFFEINE } as RenderRequest, { browser: browserPath });
    expect(webp.mime).toBe("image/webp");
    expect(webp.backend).toBe("chem/openchemlib+browser/chromium");
    expect(new TextDecoder("latin1").decode(webp.bytes.slice(0, 4))).toBe("RIFF");
    expect(new TextDecoder("latin1").decode(webp.bytes.slice(8, 12))).toBe("WEBP");
    const jpeg = await render({ type: "mol", format: "jpeg", source: ETHANOL_MOL, options: { quality: 80 } } as RenderRequest, { browser: browserPath });
    expect(jpeg.mime).toBe("image/jpeg");
    expect([jpeg.bytes[0], jpeg.bytes[1]]).toEqual([0xff, 0xd8]);
  }, 120000);

  test("a Molfile gives a pdf of one page", async () => {
    const info = inspectPdf((await run("mol", "pdf", ETHANOL_MOL)).bytes);
    expect(info.pages).toBe(1);
    expect(info.mappedCodePoints.has("O".codePointAt(0)!)).toBe(true);
  }, 120000);
});

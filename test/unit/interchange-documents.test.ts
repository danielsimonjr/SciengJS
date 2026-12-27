// Document projections of a restored file, including the pixels in the inert HTML and SVG outputs.
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { renderDocument } from "../../src/interchange/documents.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { isJpeg, isWebp } from "../support/image-size.ts";
import { NOTEBOOKS } from "../support/notebook-corpus.ts";
import { countDarkPixels, decodePng } from "../support/png-decode.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";

const browser = process.env.SCIENG_BROWSER;
const haveBrowser = browser !== undefined && existsSync(browser);
if (!haveBrowser && process.env.CI) throw new Error("SCIENG_BROWSER must name an existing browser in CI");
if (!haveBrowser) console.log("Document capture tests skipped because SCIENG_BROWSER does not name an existing browser.");

const markdown = "# Measurements\n\n![chart](chart.png)\n\n" + "Left and right channels.\n\n".repeat(30);
const html =
  '<!doctype html><body style="margin:0"><div style="position:absolute;width:1080px;height:940px;background:#0080ff">Results</div>' +
  '<script>document.body.replaceChildren()</script><img src="https://example.invalid/remote.png" onerror="document.body.remove()">';

function request(source: string, format: WorkerJob["request"]["format"]): WorkerJob["request"] {
  return { type: "html", source, format, options: {}, settings: testSettings({ browser, allowNetwork: "none" }) };
}

function embeddedPng(text: string) {
  const base64 = /data:image\/png;base64,([A-Za-z0-9+/=]+)/.exec(text);
  expect(base64).not.toBeNull();
  return decodePng(Buffer.from(base64![1]!, "base64"));
}

describe("document images from the interchange model", () => {
  test("reports a missing browser stage", async () => {
    const job = request(markdown, "png");
    job.settings.browser = undefined;
    expect((await rejectionOf(renderDocument("markdown", job))).code).toBe("E_STAGE_MISSING");
  });

  test("a malformed notebook still fails the notebook reader", async () => {
    const job = request("{}", "webp");
    job.settings.browser = "unused";
    expect((await rejectionOf(renderDocument("ipynb", job))).code).toBe("E_INPUT");
  });

  for (const format of ["svg", "html"] as const) {
    test.skipIf(!haveBrowser)(`HTML to ${format} keeps the page below the viewport and blocks scripts and remote images`, async () => {
      const output = await renderDocument("html", request(html, format));
      const text = new TextDecoder().decode(output.bytes);
      expect(text).toContain(`<${format}`);
      expect(text).not.toMatch(/<script|onerror=|example\.invalid|<foreignObject/i);
      if (format === "html") expect(text).toContain("default-src 'none'");
      const png = embeddedPng(text);
      expect(png.height).toBeGreaterThanOrEqual(940);
      expect(png.width).toBeGreaterThanOrEqual(1080);
      const offset = (900 * png.width + 1020) * 4;
      expect([...png.rgba.slice(offset, offset + 4)]).toEqual([0, 128, 255, 255]);
      expect(output.warnings?.join(" ")).toContain("PNG");
    }, 60000);
  }

  test.skipIf(!haveBrowser)("refuses an oversized page before capture", async () => {
    const job = request('<div style="height:17000px">Tall page</div>', "svg");
    const err = await rejectionOf(renderDocument("html", job));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain("16384");
  }, 60000);

  test.skipIf(!haveBrowser)("checks the complete page against the pixel memory limit", async () => {
    const job = request(html, "html");
    job.settings.maxMemoryMb = 3;
    expect((await rejectionOf(renderDocument("html", job))).code).toBe("E_LIMIT");
  }, 60000);

  for (const [type, source] of [["markdown", markdown], ["ipynb", NOTEBOOKS["text-only.ipynb"]!]] as const) {
    for (const format of ["png", "svg", "webp", "jpeg"] as const) {
      test.skipIf(!haveBrowser)(`${type} page to ${format}`, async () => {
        const output = await renderDocument(type, request(source, format));
        if (format === "webp") expect(isWebp(output.bytes)).toBe(true);
        else if (format === "jpeg") expect(isJpeg(output.bytes)).toBe(true);
        else {
          const png = format === "png" ? decodePng(output.bytes) : embeddedPng(new TextDecoder().decode(output.bytes));
          if (type === "markdown") expect(png.height).toBeGreaterThan(600);
          expect(countDarkPixels(png)).toBeGreaterThan(100);
        }
        if (type === "markdown") expect(output.warnings?.join(" ")).toContain("alt text");
        expect(output.warnings?.join(" ")).toContain("overflow");
      }, 60000);
    }
  }
});

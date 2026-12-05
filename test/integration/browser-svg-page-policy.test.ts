import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { svgPageHtml, SVG_PAGE_POLICY } from "../../src/browser/page.ts";
import { drawSvgToPdf } from "../../src/mermaid/browser.ts";
import { testSettings } from "../support/settings.ts";
import { inspectPdf, pathOperatorCount } from "../support/pdf-inspect.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}

/** An SVG that holds a script that empties the page and a script that asks for an image. A rect is the drawing. */
const HOSTILE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" viewBox="0 0 200 100">' +
  '<rect x="10" y="10" width="180" height="80" fill="#3366cc"/>' +
  "<script>document.documentElement.innerHTML = '';</script>" +
  '<script>new Image().src = "http://policy.sciengjs.invalid/x.png";</script>' +
  '<image href="http://policy.sciengjs.invalid/y.png" width="10" height="10"/>' +
  "</svg>";

test("the engine svg page carries a policy that blocks script and every load", () => {
  expect(SVG_PAGE_POLICY).toBe("default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:");
  const html = svgPageHtml("<svg></svg>");
  expect(html).toContain(`<meta http-equiv="Content-Security-Policy" content="${SVG_PAGE_POLICY}">`);
  // The policy comes before the SVG, so it applies to the SVG.
  expect(html.indexOf("Content-Security-Policy")).toBeLessThan(html.indexOf("<svg"));
});

describe.skipIf(!haveBrowser)("engine svg page policy in the browser", () => {
  test("a script in the svg does not run and no load is attempted", async () => {
    const settings = testSettings({ browser: browserPath });
    const draw = await drawSvgToPdf(HOSTILE_SVG, settings);
    expect(pathOperatorCount(inspectPdf(draw.bytes))).toBeGreaterThan(0);
    // The policy stops the loads in the page, so the request guard refuses nothing.
    expect(draw.warnings).toEqual([]);
  }, 60000);
});

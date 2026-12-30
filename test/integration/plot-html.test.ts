import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { PLOTLY_CDN_URL } from "../../src/browser/pinned.ts";
import { renderHtmlPage } from "../../src/browser/render.ts";
import { render } from "../../src/index.ts";
import { TEST_PROFILE_REMOVE_MS } from "../support/settings.ts";

const browser = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browser !== "" && existsSync(browser);
if (process.env.CI && !haveBrowser) throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browser}"`);
if (!haveBrowser) console.log("plot HTML test skipped because SCIENG_BROWSER does not name a browser");

// Only the test supplies this script. The published HTML page loads it from the pinned CDN URL with SRI.
test.skipIf(!haveBrowser)("Plotly Basic draws a scatter plot with markers, a line, text and a shape", async () => {
  const source = JSON.stringify({
    data: [
      { type: "scatter", mode: "lines+markers", x: [1, 2, 3], y: [1, 10, 100] },
      { type: "scatter", mode: "text", x: [2], y: [10], text: ["middle"] },
    ],
    layout: {
      yaxis: { type: "log" },
      shapes: [{ type: "rect", x0: 1, y0: 1, x1: 2, y1: 10 }],
    },
  });
  const page = await render({ type: "plot", format: "html", source });
  const bytes = readFileSync(createRequire(import.meta.url).resolve("plotly.js-basic-dist-min"));
  const result = await renderHtmlPage({
    html: new TextDecoder().decode(page.bytes),
    format: "dom",
    browser,
    timeoutMs: 60000,
    profileRemoveMs: TEST_PROFILE_REMOVE_MS,
    pinned: new Map([[PLOTLY_CDN_URL, { bytes, mime: "application/javascript" }]]),
  });
  expect(result.blocked).toEqual([]);
  const dom = new TextDecoder().decode(result.bytes);
  expect(dom).toContain('class="js-line"');
  expect(dom.match(/class="point"/g)).toHaveLength(3);
  expect(dom).toContain(">middle</text>");
  expect(dom).toContain('class="shape-group"');
}, 120000);

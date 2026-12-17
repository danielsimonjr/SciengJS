// The ipynb to pdf pair in a real browser (issue 230): the page prints, a data image draws under the page policy, and
// the page asks for no resource and runs no script.
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { render } from "../../src/index.ts";
import { renderHtmlPage } from "../../src/browser/render.ts";
import { SVG_PAGE_POLICY } from "../../src/browser/page.ts";
import { NOTEBOOKS } from "../support/notebook-corpus.ts";
import { tinyPng } from "../support/notebook-images.ts";
import { decodePng } from "../support/png-decode.ts";
import { inspectPdf, pathOperatorCount, textOperatorCount } from "../support/pdf-inspect.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) console.log("ipynb to pdf browser tests skipped: SCIENG_BROWSER names no browser");

const ANALYSIS = NOTEBOOKS["analysis.ipynb"] as string;
const UNUSED = [
  "1 output is not shown; the engine does not use the type application/vnd.jupyter.widget-view+json",
  "1 output is not shown; the engine does not use the type text/html",
  "1 output is not shown; the engine does not use the type application/javascript",
];

describe.skipIf(!haveBrowser)("ipynb to pdf in the browser", () => {
  test("the corpus notebook prints with text, vector drawings and its one image, and the page asks for nothing", async () => {
    const out = await render({ type: "ipynb", format: "pdf", source: ANALYSIS }, { browser: browserPath });
    expect(out.mime).toBe("application/pdf");
    expect(out.backend).toBe("markdown/notebook+browser/chromium");
    expect(out.warnings).toEqual(UNUSED);
    const info = inspectPdf(out.bytes);
    expect(info.pages).toBeGreaterThanOrEqual(1);
    expect(info.images).toBe(1);
    expect(info.fonts).toBeGreaterThan(0);
    expect(textOperatorCount(info)).toBeGreaterThan(0);
    expect(pathOperatorCount(info)).toBeGreaterThan(20);
  }, 120000);

  test("with outputs false, the pdf holds no image", async () => {
    const out = await render({ type: "ipynb", format: "pdf", source: ANALYSIS, options: { outputs: false } }, { browser: browserPath });
    expect(out.warnings).toEqual([]);
    expect(inspectPdf(out.bytes).images).toBe(0);
  }, 120000);

  test("the page policy permits a data image: the browser decodes it and draws its pixels", async () => {
    const png = Buffer.from(tinyPng(5, 7, [0, 102, 204])).toString("base64");
    const page = `<!DOCTYPE html><html><head><meta http-equiv="Content-Security-Policy" content="${SVG_PAGE_POLICY}"></head><body><img id="i" src="data:image/png;base64,${png}"></body></html>`;
    const shot = await renderHtmlPage({ html: page, policy: SVG_PAGE_POLICY, format: "png", width: 100, height: 100, scale: 1, selector: "#i", browser: browserPath, timeoutMs: 60000 });
    expect(shot.blockedCount).toBe(0);
    const image = decodePng(shot.bytes);
    expect([image.width, image.height]).toEqual([5, 7]);
    for (let at = 0; at < image.rgba.length; at += 4) expect([image.rgba[at], image.rgba[at + 1], image.rgba[at + 2]]).toEqual([0, 102, 204]);
  }, 120000);

  test("the html output loads in the browser with its own policy, asks for nothing and runs no script", async () => {
    const source = JSON.stringify({
      nbformat: 4,
      metadata: {},
      cells: [
        { cell_type: "markdown", source: '<script>document.title = "ran"</script>\n\n<img src="http://nb.sciengjs.invalid/a.png">\n\n![x](http://nb.sciengjs.invalid/b.png)' },
        { cell_type: "raw", source: '<img src="http://nb.sciengjs.invalid/c.png">' },
        {
          cell_type: "code",
          source: "x",
          outputs: [
            { output_type: "display_data", data: { "text/html": '<img src="http://nb.sciengjs.invalid/d.png"><script>document.title = "ran"</script>', "text/plain": "plain" } },
            { output_type: "display_data", data: { "image/svg+xml": '<svg xmlns="http://www.w3.org/2000/svg"><image href="http://nb.sciengjs.invalid/e.png"/><script>document.title = "ran"</script></svg>' } },
            { output_type: "display_data", data: { "image/png": Buffer.from(tinyPng()).toString("base64") } },
          ],
        },
      ],
    });
    const page = await render({ type: "ipynb", format: "html", source });
    const dom = await renderHtmlPage({ html: new TextDecoder().decode(page.bytes), policy: SVG_PAGE_POLICY, format: "dom", browser: browserPath, timeoutMs: 60000 });
    const text = new TextDecoder().decode(dom.bytes);
    expect(dom.blockedCount).toBe(0);
    expect(text).toContain("<title>document</title>");
    expect(text).not.toContain("<script");
    expect(text.match(/<img /g)).toHaveLength(1);
    const pdf = await render({ type: "ipynb", format: "pdf", source }, { browser: browserPath });
    expect(pdf.warnings.filter((warning) => warning.includes("refused"))).toEqual([]);
    expect(inspectPdf(pdf.bytes).images).toBe(1);
  }, 120000);
});

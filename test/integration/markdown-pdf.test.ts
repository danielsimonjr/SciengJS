// The markdown to pdf pair in a real browser (issue 201): the page prints, its text stays text, each diagram is drawn
// as vector paths, and the page asks for no resource.
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "../../src/index.ts";
import { renderHtmlPage } from "../../src/browser/render.ts";
import { SVG_PAGE_POLICY } from "../../src/browser/page.ts";
import { inspectPdf, pathOperatorCount, textOperatorCount } from "../support/pdf-inspect.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) console.log("markdown to pdf browser tests skipped: SCIENG_BROWSER names no browser");

const REPORT = readFileSync(join(import.meta.dir, "..", "corpus", "markdown", "report.md"), "utf8");

describe.skipIf(!haveBrowser)("markdown to pdf in the browser", () => {
  test("the corpus report prints with text and vector diagrams, and the page asks for nothing", async () => {
    const out = await render({ type: "markdown", format: "pdf", source: REPORT }, { browser: browserPath });
    expect(out.mime).toBe("application/pdf");
    expect(out.backend).toBe("markdown/document+browser/chromium");
    expect(out.warnings).toEqual([]);
    const info = inspectPdf(out.bytes);
    expect(info.pages).toBeGreaterThanOrEqual(1);
    expect(info.images).toBe(0);
    expect(info.fonts).toBeGreaterThan(0);
    expect(textOperatorCount(info)).toBeGreaterThan(0);
    expect(pathOperatorCount(info)).toBeGreaterThan(50);
  }, 120000);

  test("raw HTML, a remote image and a hostile link start no request and no script", async () => {
    const source = '<script>document.title = "ran"</script>\n\n<img src="http://md.sciengjs.invalid/a.png">\n\n![x](http://md.sciengjs.invalid/b.png) [y](javascript:alert) [z](http://md.sciengjs.invalid/c)';
    const out = await render({ type: "markdown", format: "pdf", source }, { browser: browserPath });
    expect(out.warnings).toEqual([
      "line 5: an image is not loaded; the page shows its alt text",
      "line 5: a link that is not http, https, mailto or a fragment is shown as text",
    ]);
    expect(inspectPdf(out.bytes).images).toBe(0);
  }, 120000);

  test("the html output loads in the browser with its own policy and asks for nothing", async () => {
    const page = await render({ type: "markdown", format: "html", source: REPORT });
    const dom = await renderHtmlPage({ html: new TextDecoder().decode(page.bytes), policy: SVG_PAGE_POLICY, format: "dom", browser: browserPath, timeoutMs: 60000 });
    const text = new TextDecoder().decode(dom.bytes);
    expect(dom.blockedCount).toBe(0);
    expect(text.match(/<svg /g)?.length).toBe(5);
    expect(text).toContain('<h1 id="report-of-the-pump-unit">');
  }, 120000);
});

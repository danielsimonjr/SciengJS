import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { render } from "../../src/index.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}

describe.skipIf(!haveBrowser)("browser stage: a page that navigates away rejects at once", () => {
  // Each case gives the page and the cause that the message must name.
  const cases: Record<string, [string, string]> = {
    "a script redirect": ['<p>r</p><script>location.href="http://127.0.0.1:9/js"</script>', "by a script or a link"],
    "an auto-submitted form": ['<form id="f" action="http://127.0.0.1:9/form" method="post"></form><script>document.getElementById("f").submit()</script>', "by a form submit"],
    "a meta refresh": ['<meta http-equiv="refresh" content="0;url=http://127.0.0.1:9/meta"><p>m</p>', "by a refresh"],
  };
  for (const [name, [source, cause]] of Object.entries(cases)) {
    test(name, async () => {
      const started = Date.now();
      let error: unknown;
      try {
        await render({ type: "html", format: "png", source }, { browser: browserPath, timeoutMs: 40000 });
      } catch (err) {
        error = err;
      }
      expect(error).toMatchObject({ code: "E_INPUT" });
      expect((error as Error).message).toContain("navigated away");
      expect((error as Error).message).toContain(cause);
      expect(Date.now() - started).toBeLessThan(15000);
    }, 60000);
  }

  test("a navigation inside the document still renders", async () => {
    const source = '<p id="a">a</p><script>location.hash="a";history.pushState({}, "", "#b")</script>';
    const result = await render({ type: "html", format: "png", source }, { browser: browserPath });
    expect(result.mime).toBe("image/png");
  }, 60000);
});

describe.skipIf(!haveBrowser)("browser stage: the diagram crop applies only to engine pages", () => {
  test("a user page with the engine id keeps its page size", async () => {
    const source =
      "<h1>a</h1>" + "<p>line</p>".repeat(100) +
      '<div id="sciengjs-diagram"><svg width="100" height="50"><rect width="100" height="50" fill="red"/></svg></div>';
    const result = await render({ type: "html", format: "pdf", source }, { browser: browserPath });
    const text = Buffer.from(result.bytes).toString("latin1");
    const boxes = [...text.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(boxes.length).toBeGreaterThan(0);
    for (const [w, h] of boxes) {
      expect(w).toBeGreaterThan(500);
      expect(h).toBeGreaterThan(700);
    }
  }, 60000);
});

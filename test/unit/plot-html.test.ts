import { describe, expect, test, setDefaultTimeout } from "bun:test";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { capabilitiesWithRegistry, renderWithRegistry } from "../../src/core.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { PLOTLY_CDN_URL, PLOTLY_SHA256, PLOTLY_SRI, PLOTLY_VERSION } from "../../src/browser/pinned.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { LIMITS } from "../support/limits.ts";

// The limit of each test of this file, in milliseconds. Each render runs in a fresh worker. The longest test took 0.2 s alone and 12.7 s beside 48 busy loops on 12 cores. The bun default of 5 s is less than the loaded time.
setDefaultTimeout(LIMITS.lightFileDefaultMs);

const ROOT = join(import.meta.dir, "..", "..");

function figureWith(label: string): string {
  return JSON.stringify({ data: [{ type: "scatter", mode: "lines", x: [0, 1], y: [0, 1], name: label }], layout: { title: { text: label } } });
}

async function renderHtml(source: string): Promise<string> {
  const result = await renderWithRegistry({ type: "plot", format: "html", source, options: {} }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
  return new TextDecoder().decode(result.bytes);
}

describe("plot to html", () => {
  test("the registry holds plot html and the module file exists", () => {
    const entry = DEFAULT_REGISTRY["plot:html"];
    expect(entry?.backend).toBe("plot/plotly");
    expect(existsSync(fileURLToPath(entry!.moduleUrl))).toBe(true);
  });

  test("capabilities reports plot html as ready", async () => {
    const caps = await capabilitiesWithRegistry({}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    expect(caps.find((c) => c.type === "plot" && c.format === "html")?.ready).toBe(true);
  });

  test("the page names the pinned Plotly URL with its SRI value", async () => {
    const html = await renderHtml(figureWith("a"));
    expect(html).toContain(`src="${PLOTLY_CDN_URL}"`);
    expect(PLOTLY_CDN_URL).toBe(`https://cdn.jsdelivr.net/npm/plotly.js-basic-dist-min@${PLOTLY_VERSION}/plotly-basic.min.js`);
    expect(html).toContain(`integrity="${PLOTLY_SRI}"`);
    expect(html).toContain('crossorigin="anonymous"');
    expect(html).toContain("Plotly.newPlot");
  });

  test("the pinned Plotly version is the exact devDependency and the SRI matches the hash", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { devDependencies: Record<string, string> };
    expect(pkg.devDependencies["plotly.js-basic-dist-min"]).toBe(PLOTLY_VERSION);
    expect(PLOTLY_SRI).toBe(`sha256-${Buffer.from(PLOTLY_SHA256, "hex").toString("base64")}`);
    const file = join(ROOT, "node_modules", "plotly.js-basic-dist-min", "plotly-basic.min.js");
    expect(createHash("sha256").update(readFileSync(file)).digest("hex")).toBe(PLOTLY_SHA256);
  });

  test("the figure round-trips inside the page", async () => {
    const html = await renderHtml(figureWith("round"));
    const match = /const fig = (\{.*\}); Plotly\.newPlot/.exec(html);
    expect(match).not.toBeNull();
    const fig = JSON.parse(match![1]!);
    expect(fig.data[0].name).toBe("round");
    expect(fig.data[0].x).toEqual([0, 1]);
    expect(fig.layout.title.text).toBe("round");
  });

  test("a closing script tag in a text label cannot break out of the script", async () => {
    const hostile = "</script><script>alert(1)</script>";
    const html = await renderHtml(figureWith(hostile));
    expect(html).not.toContain("</script><script>alert");
    expect(html).toContain("\\u003c/script\\u003e\\u003cscript\\u003e");
    const match = /const fig = (\{.*\}); Plotly\.newPlot/.exec(html);
    expect(JSON.parse(match![1]!).layout.title.text).toBe(hostile);
  });
});

describe("the head of the plot page", () => {
  test("the page title is the figure title, escaped", async () => {
    const html = await renderHtml(figureWith("a < b & c"));
    expect(html).toContain("<title>a &lt; b &amp; c</title>");
  });

  test("a character that XML forbids shows as U+FFFD in the page title, with one warning", async () => {
    const out = await renderWithRegistry({ type: "plot", format: "html", source: figureWith("a\u0001b"), options: {} }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    expect(new TextDecoder().decode(out.bytes)).toContain("<title>a\ufffdb</title>");
    expect(out.warnings).toEqual(["each character outside the XML 1.0 range is shown as U+FFFD"]);
  });

  test("a figure with no title gives the page title plot", async () => {
    const html = await renderHtml(JSON.stringify({ data: [], layout: {} }));
    expect(html).toContain("<title>plot</title>");
  });

  test("the page has a viewport meta element", async () => {
    const html = await renderHtml(figureWith("t"));
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1">');
  });
});

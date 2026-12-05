import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { render } from "../../src/index.ts";
import { routesToBrowser } from "../../src/mermaid/common.ts";
import { mermaidAssets } from "../support/assets-fixture.ts";
import { svgLabels } from "../support/svg-labels.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

const CORPUS = fileURLToPath(new URL("../corpus/mermaid-browser", import.meta.url));
const sources = readdirSync(CORPUS).filter((f) => f.endsWith(".mmd")).sort();
const expected = JSON.parse(readFileSync(join(CORPUS, "expected.json"), "utf8")) as Record<string, { labels: string[] }>;

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);

// CI must name a browser and must never skip these tests. Locally a missing browser skips them with a reason.
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) {
  console.log(`mermaid browser corpus tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

describe("the corpus of the Mermaid types that the browser stage draws", () => {
  test("every source has expected labels, and every expected entry has a source", () => {
    expect(Object.keys(expected).sort()).toEqual(sources);
  });

  test("the corpus holds at least six sources", () => {
    expect(sources.length).toBeGreaterThanOrEqual(6);
  });

  test("each source takes the browser route, so the corpus never holds a native type", () => {
    for (const file of sources) {
      expect(routesToBrowser(readFileSync(join(CORPUS, file), "utf8"))).toBe(true);
    }
  });

  test("each entry holds sorted distinct labels, and at least one", () => {
    for (const file of sources) {
      const { labels } = expected[file]!;
      expect(labels.length).toBeGreaterThan(0);
      expect(labels).toEqual([...new Set(labels)].sort());
    }
  });
});

// The browser changes sizes and positions with the fonts of the host, so the check compares the labels of the drawing.
describe.skipIf(!haveBrowser)("the browser stage draws each source with the expected labels", () => {
  const assets = mermaidAssets("sciengjs-mermaid-browser-corpus-");
  beforeAll(() => assets.create());
  afterAll(() => assets.remove());

  for (const file of sources) {
    test(`${file}: the svg is well formed, gives no warning, and shows exactly the expected labels`, async () => {
      const source = readFileSync(join(CORPUS, file), "utf8");
      const result = await render({ type: "mermaid", source, format: "svg" }, { browser: browserPath, assetsUrl: assets.url });
      const svg = new TextDecoder().decode(result.bytes);
      expect(result.backend).toBe("mermaid/browser/chromium");
      expect(result.warnings).toEqual([]);
      expect(xmlErrors(svg)).toEqual([]);
      expect(svgLabels(svg)).toEqual(expected[file]!.labels);
    }, 120000);
  }
});

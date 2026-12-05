/**
 * Writes `expected.json` of the Mermaid browser corpus: the sorted labels of the SVG that the browser stage draws for
 * each source. It needs a browser: set SCIENG_BROWSER to the path of Chrome or Chromium. Run it with bun after a change
 * to the pinned Mermaid build or to a source. Read the labels in the diff, then commit the file.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { render } from "../../src/index.ts";
import { mermaidAssets } from "../support/assets-fixture.ts";
import { svgLabels } from "../support/svg-labels.ts";

const CORPUS = fileURLToPath(new URL("./mermaid-browser", import.meta.url));
const browser = process.env.SCIENG_BROWSER ?? "";
if (browser === "") throw new Error("SCIENG_BROWSER must name Chrome or Chromium");

const assets = mermaidAssets("sciengjs-mermaid-browser-corpus-");
assets.create();
try {
  const expected: Record<string, { labels: string[] }> = {};
  for (const file of readdirSync(CORPUS).filter((f) => f.endsWith(".mmd")).sort()) {
    const source = readFileSync(join(CORPUS, file), "utf8");
    const result = await render({ type: "mermaid", source, format: "svg" }, { browser, assetsUrl: assets.url });
    expected[file] = { labels: svgLabels(new TextDecoder().decode(result.bytes)) };
    console.log(`${file}: ${expected[file].labels.length} label(s), ${result.warnings.length} warning(s)`);
  }
  writeFileSync(join(CORPUS, "expected.json"), JSON.stringify(expected, null, 2) + "\n");
} finally {
  assets.remove();
}

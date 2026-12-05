/**
 * Writes the expected SVG of each math corpus source from the math to svg backend. Run it with bun after a change to
 * the pinned MathJax version, to the math stage or to a corpus source. Read each changed file in the diff, then commit.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { render } from "../../src/math/backend-svg.ts";
import { testSettings } from "../support/settings.ts";

const CORPUS = fileURLToPath(new URL("./math", import.meta.url));

for (const file of readdirSync(CORPUS).filter((f) => f.endsWith(".tex")).sort()) {
  const source = readFileSync(join(CORPUS, file), "utf8");
  const out = await render({ type: "math", format: "svg", source, options: {}, settings: testSettings() });
  const svg = new TextDecoder().decode(out.bytes);
  writeFileSync(join(CORPUS, file.replace(/\.tex$/, ".expected.svg")), svg);
  console.log(`${file}: ${svg.length} characters, ${(out.warnings ?? []).length} warning(s)`);
}

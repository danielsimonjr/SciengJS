/**
 * Writes the expected SVG of each MathML corpus source. Run it with bun after a change to the pinned MathJax version, to
 * the MathML checker or to a corpus source. Then look at each image and commit the files.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { mathmlToSvg } from "../../src/math/mathml-draw.ts";

const corpus = fileURLToPath(new URL("./mathml", import.meta.url));
for (const file of readdirSync(corpus).filter((name) => name.endsWith(".mml")).sort()) {
  const result = mathmlToSvg(readFileSync(join(corpus, file), "utf8"));
  writeFileSync(join(corpus, file.replace(/\.mml$/, ".expected.svg")), result.svg);
  console.log(`mathml/${file}: ${result.svg.length} characters`);
  for (const warning of result.warnings) console.log(`  warning: ${warning}`);
}

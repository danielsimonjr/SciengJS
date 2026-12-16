/**
 * Writes the expected SVG of each WaveDrom corpus source. Run it with bun after a change to the reader, to the
 * drawing or to a corpus source. Then look at each image and commit the files.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderWavedromSvg } from "../../src/wavedrom/render.ts";

const corpus = fileURLToPath(new URL("./wavedrom", import.meta.url));
for (const file of readdirSync(corpus).sort()) {
  if (!file.endsWith(".json")) continue;
  const svg = renderWavedromSvg(readFileSync(join(corpus, file), "utf8")).svg;
  writeFileSync(join(corpus, file.replace(/\.json$/, ".expected.svg")), svg);
  console.log(`wavedrom/${file}: ${svg.length} characters`);
}

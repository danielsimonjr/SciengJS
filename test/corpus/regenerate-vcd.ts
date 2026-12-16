/**
 * Writes the expected SVG of each VCD corpus source. Run it with bun after a change to the reader, to the sampling or
 * to the drawing of the WaveDrom stage. Then read the diff of each file before the commit.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderVcdSvg } from "../../src/vcd/render.ts";

const corpus = fileURLToPath(new URL("./vcd", import.meta.url));
for (const file of readdirSync(corpus).sort()) {
  if (!file.endsWith(".vcd")) continue;
  const svg = renderVcdSvg(readFileSync(join(corpus, file), "utf8"), {}).svg;
  writeFileSync(join(corpus, file.replace(/\.vcd$/, ".expected.svg")), svg);
  console.log(`vcd/${file}: ${svg.length} characters`);
}

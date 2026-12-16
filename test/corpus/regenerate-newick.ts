/**
 * Writes the expected outputs of each Newick corpus source: the SVG of each layout and the json. Run it with bun after
 * a change to the reader, to the drawing or to a corpus source. Then look at each image and commit the files.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { newickToTree } from "../../src/newick/backend-json.ts";
import { readNewick } from "../../src/newick/reader.ts";
import { renderNewickSvg } from "../../src/newick/render.ts";
import { writeStructure } from "../../src/structure/write.ts";

const corpus = fileURLToPath(new URL("./newick", import.meta.url));
for (const file of readdirSync(corpus).sort()) {
  if (!file.endsWith(".nwk")) continue;
  const source = readFileSync(join(corpus, file), "utf8");
  const svg = renderNewickSvg(source, "rectangular").svg;
  writeFileSync(join(corpus, file.replace(/\.nwk$/, ".expected.svg")), svg);
  writeFileSync(join(corpus, file.replace(/\.nwk$/, ".cladogram.svg")), renderNewickSvg(source, "cladogram").svg);
  writeFileSync(join(corpus, file.replace(/\.nwk$/, ".expected.json")), writeStructure(newickToTree(readNewick(source)), 64).bytes);
  console.log(`newick/${file}: ${svg.length} characters`);
}

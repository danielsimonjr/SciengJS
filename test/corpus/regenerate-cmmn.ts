/**
 * Writes the expected SVG of each CMMN corpus source. Run it with bun after a change to the XML reader, to the mapper,
 * to the DOT writer or to a corpus source. Then look at each image and commit the files.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderCmmnSvg } from "../../src/cmmn/render.ts";

const corpus = fileURLToPath(new URL("./cmmn", import.meta.url));
for (const file of readdirSync(corpus).filter((name) => name.endsWith(".cmmn")).sort()) {
  const result = await renderCmmnSvg(readFileSync(join(corpus, file), "utf8"));
  writeFileSync(join(corpus, file.replace(/\.cmmn$/, ".expected.svg")), result.svg);
  console.log(`cmmn/${file}: ${result.svg.length} characters`);
  for (const warning of result.warnings) console.log(`  warning: ${warning}`);
}

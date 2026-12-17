/**
 * Writes the expected SVG of each BPMN corpus source. Run it with bun after a change to the XML reader, to the mapper,
 * to the DOT writer, to the reader of the positions, to the SVG writer or to a corpus source. Then look at each image and commit the files.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderBpmnSvg } from "../../src/bpmn/render.ts";

const corpus = fileURLToPath(new URL("./bpmn", import.meta.url));
for (const file of readdirSync(corpus).filter((name) => name.endsWith(".bpmn")).sort()) {
  const result = await renderBpmnSvg(readFileSync(join(corpus, file), "utf8"));
  writeFileSync(join(corpus, file.replace(/\.bpmn$/, ".expected.svg")), result.svg);
  console.log(`bpmn/${file}: ${result.svg.length} characters`);
  for (const warning of result.warnings) console.log(`  warning: ${warning}`);
}

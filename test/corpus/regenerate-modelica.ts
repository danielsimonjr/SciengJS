/**
 * Writes the expected SVG of each Modelica corpus source, with the options of its entry in approval.json. Run it with
 * bun after a change to the tokenizer, to the parser, to a view, to the DOT writer or to a corpus source. Then look at
 * each image and commit the files.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderModelicaSvg } from "../../src/modelica/render.ts";

const corpus = fileURLToPath(new URL("./modelica", import.meta.url));
const manifest = JSON.parse(readFileSync(join(corpus, "approval.json"), "utf8")) as { entries: { source: string; options: Record<string, unknown> }[] };
for (const entry of manifest.entries) {
  const result = await renderModelicaSvg(readFileSync(join(corpus, entry.source), "utf8"), entry.options);
  writeFileSync(join(corpus, entry.source.replace(/\.mo$/, ".expected.svg")), result.svg);
  console.log(`modelica/${entry.source}: ${result.svg.length} characters`);
  for (const warning of result.warnings) console.log(`  warning: ${warning}`);
}

/**
 * Writes the expected SVG of each Touchstone corpus source, with the options of its entry in approval.json.
 * Run it with bun after a change to the Touchstone reader, to the plotter or to a corpus source. Then look at each
 * image and commit the files.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { plotToSvg } from "../../src/plot/plotter.ts";
import { touchstoneToFigure, type TouchstoneOptions } from "../../src/plot/touchstone.ts";

const corpus = fileURLToPath(new URL("./touchstone", import.meta.url));
const approval = JSON.parse(readFileSync(join(corpus, "approval.json"), "utf8")) as { entries: { source: string; options: TouchstoneOptions }[] };
for (const entry of approval.entries) {
  const source = readFileSync(join(corpus, entry.source), "utf8");
  const svg = plotToSvg(touchstoneToFigure(source, entry.options).figure).svg;
  writeFileSync(join(corpus, entry.source.replace(/\.snp$/, ".expected.svg")), svg);
  console.log(`touchstone/${entry.source}: ${svg.length} characters`);
}

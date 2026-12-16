/**
 * Writes the expected SVG of each CSV and TSV corpus source, with the options of its entry in approval.json.
 * Run it with bun after a change to the table reader, to the plotter or to a corpus source. Then look at each image
 * and commit the files.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { plotToSvg } from "../../src/plot/plotter.ts";
import { tableToFigure, type TableOptions } from "../../src/plot/table.ts";

for (const [folder, separator] of [["csv", ","], ["tsv", "\t"]] as const) {
  const corpus = fileURLToPath(new URL(`./${folder}`, import.meta.url));
  const approval = JSON.parse(readFileSync(join(corpus, "approval.json"), "utf8")) as { entries: { source: string; options: TableOptions }[] };
  for (const entry of approval.entries) {
    const source = readFileSync(join(corpus, entry.source), "utf8");
    const svg = plotToSvg(tableToFigure(source, separator, entry.options)).svg;
    writeFileSync(join(corpus, entry.source.replace(/\.[ct]sv$/, ".expected.svg")), svg);
    console.log(`${folder}/${entry.source}: ${svg.length} characters`);
  }
}

/**
 * Writes the expected SVG of each GraphML and GEXF corpus source, and the file expected.json of each folder. Run it
 * with bun after a change to a reader, to the DOT writer or to a corpus source. Then look at each image, read each
 * count and each warning of expected.json, and commit the files.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { selectLabel } from "../../src/network/labels.ts";
import { readNetwork, renderNetworkSvg } from "../../src/network/render.ts";

for (const format of ["graphml", "gexf"] as const) {
  const corpus = fileURLToPath(new URL(`./${format}`, import.meta.url));
  const expected: Record<string, unknown> = {};
  for (const file of readdirSync(corpus).filter((name) => name.endsWith(`.${format}`)).sort()) {
    const source = readFileSync(join(corpus, file), "utf8");
    const graph = readNetwork(format, source);
    const result = await renderNetworkSvg(format, source);
    writeFileSync(join(corpus, file.replace(/\.[a-z]+$/, ".expected.svg")), result.svg);
    expected[file] = { nodes: graph.nodeCount, edges: graph.edges.length, direction: graph.direction, label: selectLabel(graph) ?? null, warnings: result.warnings };
    console.log(`${format}/${file}: ${result.svg.length} characters`);
    for (const warning of result.warnings) console.log(`  warning: ${warning}`);
  }
  writeFileSync(join(corpus, "expected.json"), `${JSON.stringify(expected, null, 2)}\n`);
}

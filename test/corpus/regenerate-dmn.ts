/**
 * Writes the expected SVG of each DMN corpus source, and of each extra view that `dmn/expected.json` lists. Run it with
 * bun after a change to the XML reader, to the mapper, to the DOT writer, to the table writer or to a corpus source.
 * Then look at each image and commit the files.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderDmnSvg } from "../../src/dmn/render.ts";

const corpus = fileURLToPath(new URL("./dmn", import.meta.url));
const expected = JSON.parse(readFileSync(join(corpus, "expected.json"), "utf8")) as Record<string, { extra?: Record<string, Record<string, unknown>> }>;
for (const [file, entry] of Object.entries(expected)) {
  const source = readFileSync(join(corpus, file), "utf8");
  const views: [string, Record<string, unknown>][] = [[file.replace(/\.dmn$/, ".expected.svg"), {}], ...Object.entries(entry.extra ?? {})];
  for (const [name, options] of views) {
    const result = await renderDmnSvg(source, options);
    writeFileSync(join(corpus, name), result.svg);
    console.log(`dmn/${name}: ${result.view}, ${result.svg.length} characters`);
    for (const warning of result.warnings) console.log(`  warning: ${warning}`);
  }
}

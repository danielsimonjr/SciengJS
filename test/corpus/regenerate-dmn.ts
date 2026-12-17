/**
 * Writes the expected SVG of each DMN corpus source, and of each extra view that `dmn/expected.json` lists. Run it with
 * bun after a change to the XML reader, to the mapper, to the DOT writer, to the table writer or to a corpus source.
 * Then look at each image and commit the files. The script also writes the expected `json` and `md` output of each
 * source, and of each extra view that has the option `decision`. Read each of those files before the commit.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { writeDmnMarkdown } from "../../src/dmn/md.ts";
import { readDmn } from "../../src/dmn/model.ts";
import { renderDmnSvg, selectDmnDecision } from "../../src/dmn/render.ts";
import { dmnToStructure } from "../../src/dmn/structure.ts";
import { writeStructure } from "../../src/structure/write.ts";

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
    if (typeof options.decision !== "string" && Object.keys(options).length > 0) continue;
    const model = readDmn(source);
    const decision = typeof options.decision === "string" ? selectDmnDecision(model, { view: "auto", decision: options.decision }) : undefined;
    writeFileSync(join(corpus, name.replace(/\.svg$/, ".json")), writeStructure(dmnToStructure(model, decision), 2048).bytes);
    writeFileSync(join(corpus, name.replace(/\.svg$/, ".md")), writeDmnMarkdown(model, decision));
  }
}

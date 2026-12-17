/**
 * Writes the JCAMP-DX corpus: each source of test/support/jcamp-corpus.ts, the expected SVG of each good source and
 * the table of the bad sources. Run it with bun after a change to the reader, to the plotter or to the corpus. Then
 * look at each image and commit the files.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { jcampToFigure } from "../../src/plot/jcamp.ts";
import { plotToSvg } from "../../src/plot/plotter.ts";
import { jcampBadCorpus, jcampCorpus } from "../support/jcamp-corpus.ts";

const corpus = fileURLToPath(new URL("./jcamp", import.meta.url));
mkdirSync(join(corpus, "bad"), { recursive: true });
for (const [name, source] of Object.entries(jcampCorpus())) {
  writeFileSync(join(corpus, name), source);
  const svg = plotToSvg(jcampToFigure(source).figure).svg;
  writeFileSync(join(corpus, name.replace(/\.jdx$/, ".expected.svg")), svg);
  console.log(`jcamp/${name}: ${svg.length} characters`);
}
const expected: Record<string, { code: string; line?: number }> = {};
for (const [name, bad] of Object.entries(jcampBadCorpus())) {
  writeFileSync(join(corpus, "bad", name), bad.source);
  expected[name] = bad.line === undefined ? { code: bad.code } : { code: bad.code, line: bad.line };
}
writeFileSync(join(corpus, "bad", "expected.json"), `${JSON.stringify(expected, null, 2)}\n`);

/**
 * Writes the corpus of the USD reader: the files of `usda/`, the bad files of `usda/bad/` with `bad/expected.json`,
 * and `usda/expected.json`. The files come from test/support/usd-corpus.ts. A sample has the summary of its glb
 * output, the summary of its stl output, the number of contours of its dxf output and the warnings of the reader.
 * Run it with bun, read the numbers in the diff, then commit the files.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BAD_USDA, GOOD_USDA } from "../support/usd-corpus.ts";
import { usdSummary } from "../support/usd-summary.ts";

const CORPUS = fileURLToPath(new URL("./", import.meta.url));

const expected: Record<string, unknown> = {};
for (const [name, text] of Object.entries(GOOD_USDA)) {
  writeFileSync(`${CORPUS}usda/${name}`, text);
  expected[name] = await usdSummary("usda", text);
  console.log(`usda/${name}: ${JSON.stringify(expected[name])}`);
}
writeFileSync(`${CORPUS}usda/expected.json`, JSON.stringify(expected, null, 2) + "\n");
const bad: Record<string, unknown> = {};
for (const [name, file] of Object.entries(BAD_USDA)) {
  writeFileSync(`${CORPUS}usda/bad/${name}`, file.text);
  bad[name] = { code: file.code, message: file.message, line: file.line, column: file.column };
}
writeFileSync(`${CORPUS}usda/bad/expected.json`, JSON.stringify(bad, null, 2) + "\n");

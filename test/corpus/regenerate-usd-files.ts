/**
 * Writes the corpus of the USD readers: the files of `usda/` and `usdz/`, the bad files of their `bad/` folders with
 * `bad/expected.json`, and `expected.json` of each folder. The files come from test/support/usd-corpus.ts. A sample has the summary of its glb
 * output, the summary of its stl output, the number of contours of its dxf output and the warnings of the reader.
 * Run it with bun, read the numbers in the diff, then commit the files.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BAD_USDA, BAD_USDZ, GOOD_USDA, GOOD_USDZ } from "../support/usd-corpus.ts";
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

const packages: Record<string, unknown> = {};
for (const [name, bytes] of Object.entries(GOOD_USDZ)) {
  writeFileSync(`${CORPUS}usdz/${name}`, bytes);
  packages[name] = await usdSummary("usdz", bytes);
  console.log(`usdz/${name}: ${JSON.stringify(packages[name])}`);
}
writeFileSync(`${CORPUS}usdz/expected.json`, JSON.stringify(packages, null, 2) + "\n");
const badPackages: Record<string, unknown> = {};
for (const [name, file] of Object.entries(BAD_USDZ)) {
  writeFileSync(`${CORPUS}usdz/bad/${name}`, file.bytes);
  badPackages[name] = { code: file.code, message: file.message, line: file.line, column: file.column };
}
writeFileSync(`${CORPUS}usdz/bad/expected.json`, JSON.stringify(badPackages, null, 2) + "\n");

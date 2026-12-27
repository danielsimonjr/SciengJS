import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { inventory } from "./fixtures.ts";
import { validate, summarize } from "./report.ts";

const worker = fileURLToPath(new URL("sample.ts", import.meta.url));
const expected = JSON.parse(readFileSync(new URL("sizes.json", import.meta.url), "utf8"));
const rows = [];
for (const type of inventory.keys()) {
  const measured = JSON.parse(execFileSync(process.execPath, [worker, type], { encoding: "utf8" }));
  const row = validate(type, measured);
  console.log(type, row.counted ? "counted" : "fixed cap", row.ratio.toFixed(4), measured);
  assert.deepEqual(measured, expected[type], "new measurements for " + type);
  rows.push(row);
}
console.log("Growth over 16", summarize(rows));

// Retain the first observation above. At the end of the slice, DOT uses the positioned reader.
const dotWorker = fileURLToPath(new URL("../slice/dot/size.ts", import.meta.url));
const positioned = JSON.parse(execFileSync(process.execPath, [dotWorker], { encoding: "utf8" }));
assert.deepEqual(positioned, [
  { source: 102323, json: 547880, arrays: 0 },
  { source: 1047453, json: 5526612, arrays: 0 },
]);
const dot = validate("dot", positioned);
console.log("DOT with positions", dot.ratio);
rows[[...inventory.keys()].indexOf("dot")] = dot;
console.log("Growth with positions", summarize(rows));

import { cases } from "./controls.ts";
// Negative controls: each mutation must make at least one check fail.
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { validate } from "./core.ts";
import { MAPPINGS } from "./mappings.ts";
import { VOCABS } from "./vocab.ts";
import { noCheating } from "./check.ts";
const F = import.meta.dir;
const load = (n: string) => JSON.parse(readFileSync(`${F}/samples/${n}`, "utf8"));
const g = load("dot--dot--clusters.dot.json");
const p = load("jcamp--jcamp--infrared-affn.jdx.json");
const clone = (x: any) => JSON.parse(JSON.stringify(x));
const base = MAPPINGS.graph.to(g);
let caught = 0;
for (const [name, mut] of cases) {
  const d = clone(base); mut(d);
  const errs = validate(d, VOCABS).errors;
  console.log(errs.length ? "CAUGHT" : "MISSED", name, "-", errs[0] ?? "");
  if (errs.length) caught++;
}
// a cheat that the validator accepts: the whole figure as one JSON text in the title, no other content
const cheat = MAPPINGS.plot.to(p);
cheat.root.props = { title: JSON.stringify(p) }; delete cheat.root.children; cheat.vocabularies.used = ["chart@1"]; cheat.vocabularies.required = ["chart@1"];
console.log("cheat doc validator errors:", validate(cheat, VOCABS).errors.length, "(the validator alone does not see it)");
const back = MAPPINGS.plot.from(cheat);
const nc = noCheating("plot", p, JSON.parse(JSON.stringify(cheat)));
console.log("cheat doc no-cheat walk:", nc.problems, nc.counts);
// the same walk on a dropped field: delete one label from a real graph core
const drop = clone(base); delete drop.root.children.find((c: any) => c.props?.label).props.label;
console.log("dropped label: unaccounted", noCheating("graph", g, drop).counts.unaccounted, "lossless", isDeepStrictEqual(MAPPINGS.graph.from(drop), g));
console.log("cheat doc lossless:", isDeepStrictEqual(back, p));
console.log(`${caught} of ${cases.length} validator mutations caught`);

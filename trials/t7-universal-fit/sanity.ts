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
const cases: Array<[string, (d: any) => void]> = [
  ["duplicate id", (d) => { d.root.children[1].id = d.root.children[0].id; }],
  ["end names no element", (d) => { const e = d.root.children.find((c: any) => c.type === "graph:edge"); e.props.ends[0].ref = "nope"; }],
  ["type not namespaced", (d) => { d.root.children[0].type = "node"; }],
  ["unknown core field", (d) => { d.root.children[0].extra = 1; }],
  ["prop not in vocabulary", (d) => { d.root.children[0].props = { colour: "red" }; }],
  ["nested object in a prop", (d) => { d.root.props.directed = { a: 1 }; }],
  ["data key of an absent vocabulary", (d) => { d.root.children[0].data = { "zzz:a": "b" }; }],
  ["array count != shape", (d) => { d.root.children.push({ type: "graph:node", id: "zz", props: { members: { dtype: "string", shape: [3], dims: ["member"], values: ["a"] } } }); }],
  ["dims count != rank", (d) => { d.root.children.push({ type: "graph:node", id: "zz", props: { members: { dtype: "string", shape: [1], dims: [], values: ["a"] } } }); }],
  ["wrong role", (d) => { const e = d.root.children.find((c: any) => c.type === "graph:edge"); e.props.ends[0].role = "from"; }],
  ["derived mark names no prop", (d) => { d.root.derived = ["nothing"]; }],
  ["required vocab not used", (d) => { d.vocabularies.required.push("chem@1"); }],
];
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

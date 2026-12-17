import { join } from "node:path";
import { readFileSync, readdirSync } from "node:fs";
const F = import.meta.dir;
const res = JSON.parse(readFileSync(F + "/results.json", "utf8"));
const list = JSON.parse(readFileSync(F + "/sample-list.json", "utf8"));
let groups = 0, collide = 0, attrsEmpty = 0, blocks = 0, msgsInBlocks = 0, inferred = 0, opaque: string[] = [], masks = 0;
const ratio: Record<string, number[]> = {};
for (const r of res) {
  const s = JSON.parse(readFileSync(F + "/samples/" + r.sample, "utf8"));
  const c = JSON.parse(readFileSync(F + "/core/" + r.sample, "utf8"));
  (ratio[r.schema] ??= []).push(r.coreBytes / r.schemaBytes);
  if (s.schema === "graph") {
    const ids = new Set(s.nodes.map((n: any) => n.id));
    for (const g of s.groups) { groups++; if (ids.has(g.id)) collide++; }
    for (const x of [...s.nodes, ...s.edges, ...s.groups]) if (x.attributes && Object.keys(x.attributes).length === 0) attrsEmpty++;
  }
  const walk = (n: any) => { if (n.type === "seq:block") blocks++; if (n.type === "chem:bond" && n.derived) inferred++; for (const v of Object.values(n.props ?? {})) if ((v as any)?.mask) masks++; (n.children ?? []).forEach(walk); };
  walk(c.root);
  if (s.schema === "sequence") msgsInBlocks += s.messages.filter((m: any) => m.blocks).length;
  for (const o of r.cheat.opaque) opaque.push(r.sample + " " + o);
}
console.log({ groups, collide, attrsEmpty, blocks, msgsInBlocks, inferred, masks });
console.log(opaque.join("\n"));
for (const [k, v] of Object.entries(ratio)) console.log(k, Math.min(...v).toFixed(2), Math.max(...v).toFixed(2));
const per: Record<string, string[]> = {};
for (const s of list.filter((x: any) => x.schema)) (per[s.schema] ??= []).push(s.input.replace("test/corpus/", "") + (s.options ? " " + JSON.stringify(s.options) : ""));
for (const [k, v] of Object.entries(per)) console.log(`## ${k} (${v.length}): ${v.join(", ")}`);
const src: Record<string, Set<string>> = {}; for (const s of list.filter((x: any) => x.schema)) (src[s.schema] ??= new Set()).add(s.type);
console.log(Object.fromEntries(Object.entries(src).map(([k, v]) => [k, [...v].join(" ")])));

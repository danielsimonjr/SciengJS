import { join } from "node:path";
import { readdirSync, readFileSync } from "node:fs";
const D = join(import.meta.dir, "samples");
const by: Record<string, Map<string, Set<string>>> = {};
function walk(v: any, p: string, m: Map<string, Set<string>>) {
  const t = Array.isArray(v) ? "array" : v === null ? "null" : typeof v;
  if (!m.has(p)) m.set(p, new Set()); m.get(p)!.add(t);
  if (Array.isArray(v)) v.forEach((x) => walk(x, p + "[]", m));
  else if (t === "object") for (const k of Object.keys(v)) walk(v[k], p + "." + k, m);
}
for (const f of readdirSync(D)) { const o = JSON.parse(readFileSync(D + "/" + f, "utf8")); walk(o, "", (by[o.schema] ??= new Map())); }
for (const [s, m] of Object.entries(by)) { console.log("##", s); for (const [p, t] of m) if (p) console.log(" ", p, [...t].join("|")); }

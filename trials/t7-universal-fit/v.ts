import { join } from "node:path";
import { readFileSync, readdirSync } from "node:fs";
const D = join(import.meta.dir, "core") + "/";
const der = new Set<string>(), str: Record<string, Set<string>> = {}; let withLine = 0;
const res = JSON.parse(readFileSync(D + "../results.json", "utf8"));
for (const r of res) {
  const c = JSON.parse(readFileSync(D + r.sample, "utf8")); let line = false;
  const w = (n: any) => { if (n.derived) der.add(r.schema); if (n.position) line = true;
    for (const v of [...Object.values(n.props ?? {}), ...Object.values(n.data ?? {})]) if ((v as any)?.dtype) (str[(v as any).dtype] ??= new Set()).add(r.schema);
    (n.children ?? []).forEach(w); };
  w(c.root); if (line) withLine++;
}
console.log("derived:", [...der].join(" "), der.size); console.log("withLine", withLine);
for (const [k, v] of Object.entries(str)) console.log(k, [...v].join(" "));

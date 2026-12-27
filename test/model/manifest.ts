import { createHash } from "node:crypto";
import { existsSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { manifest, type Entry } from "../../src/model/manifest.ts";

export function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v) => v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
}

export function lint(versions:Entry[][]) {
  const retired = new Set<string>();
  let previous = new Set<string>();
  for (const entries of versions) {
    const checks = new Set<string>();
    const keys = new Set<string>();
    for (const item of entries) {
      if (!item.key || keys.has(item.key) || retired.has(item.key)) throw new Error("invalid or retired key "+item.key);
      keys.add(item.key);
      if (!item.name || !item.type || typeof item.required !== "boolean" || !item.since ||
          item.default === undefined || item.formula === undefined) throw new Error("incomplete entry "+item.key);
      if (item.type === "check") {
        const signature = canonical(item.facts);
        if (!item.applies?.length || checks.has(signature)) throw new Error("invalid or duplicate check "+item.key);
        checks.add(signature);
      }
    }
    for (const item of entries) {
      for (const key of item.applies ?? []) {
        if (!entries.find(row=>row.key===key)?.checks?.includes(item.key)) throw new Error("unlinked check "+key);
      }
      for (const key of item.checks ?? []) {
        if (!entries.find(row=>row.key===key)?.applies?.includes(item.key)) throw new Error("unlinked field "+key);
      }
    }
    for (const key of previous) if (!keys.has(key)) retired.add(key);
    previous = keys;
  }
}

if (import.meta.main) {
  const dir = new URL("manifests/",import.meta.url);
  const lines = [];
  for (const part of manifest()) {
    lint([part.entries]);
    const {part:name,version} = part;
    const prefix = name === "core" ? "" : name === "container" ? "container/" : "vocab/"+name+"-";
    const path = prefix+version+".json";
    const file = new URL(path,dir);
    mkdirSync(new URL(".",file),{recursive:true});
    const data = JSON.stringify(part,null,2)+"\n";
    if (existsSync(file)) {
      if (readFileSync(file,"utf8") !== data) throw new Error("bump the version of "+name);
      continue;
    }
    writeFileSync(file,data,{flag:"wx"});
    lines.push(createHash("sha256").update(data).digest("hex")+"  "+path);
  }
  if (lines.length) writeFileSync(new URL("SHA256SUMS",dir),lines.sort().join("\n")+"\n",{flag:"a"});
}

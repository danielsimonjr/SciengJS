import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { manifest, type Entry } from "../../src/model/manifest.ts";
import { lint } from "./manifest.ts";

const dir = new URL("manifests/",import.meta.url);
const read = (path:string) => readFileSync(new URL(path,dir),"utf8");
test("every version is pinned and agrees with the live manifest of its part", () => {
  const hashes = new Map(read("SHA256SUMS").trim().split("\n").map(line => {
    const [hash,path] = line.split("  ");
    return [path,hash] as const;
  }));
  const files = readdirSync(dir,{recursive:true,encoding:"utf8"}).filter(f=>f.endsWith(".json")).map(f=>f.replaceAll("\\","/"));
  expect(files.sort()).toEqual([...hashes.keys()].sort());
  const history = new Map<string,Entry[][]>();
  for (const file of files.sort((a,b)=>a.localeCompare(b,"en",{numeric:true}))) {
    const data = read(file);
    expect(createHash("sha256").update(data).digest("hex")).toBe(hashes.get(file)!);
    const {part,entries} = JSON.parse(data);
    if (!history.has(part)) history.set(part,[]);
    history.get(part)!.push(entries);
  }
  const all = manifest();
  expect([...history.keys()].sort()).toEqual(all.map(p=>p.part).sort());
  for (const part of all) {
    const {part:name,version} = part;
    const prefix = name === "core" ? "" : name === "container" ? "container/" : "vocab/"+name+"-";
    expect(JSON.parse(read(prefix+version+".json"))).toEqual(part);
    lint([...history.get(name)!,part.entries]);
  }
  const entries = all.flatMap(p=>p.entries);
  expect(new Set(entries.map(e=>e.key)).size).toBe(entries.length);
  for (const rule of entries.filter(e=>e.type === "vector")) {
    expect(JSON.parse(read("../vectors/"+rule.name+".json")).length).toBeGreaterThan(0);
  }
});
test("duplicate checks and keys and the reuse of removed keys fail", () => {
  const first = manifest()[0].entries;
  const check = first.find(e=>e.type === "check")!;
  expect(()=>lint([[check,check]])).toThrow();
  expect(()=>lint([first,[],first])).toThrow();
  expect(()=>lint([[...first,{...check,key:"new-id"}]])).toThrow();
});
test("the definition language and embedded source range are core fields", () => {
  const rows = manifest()[0].entries;
  expect(rows.filter(r=>r.type==="combinator").map(r=>r.name).sort()).toEqual(["count","implies","refKind","sameLength","together","xor"]);
  expect(rows.some(r=>r.name==="source.range")).toBe(true);
});

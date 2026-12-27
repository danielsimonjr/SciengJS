import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { sections } from "./anchors.ts";
import { canonical } from "./manifest.ts";
import type { Entry, Part } from "../../src/model/manifest.ts";

type Values = Record<string,string>;
type Vector = {input:unknown; expected:unknown};
export interface Snapshot {
  entries: Entry[];
  parts?: Part[];
  indexes?: Record<string,unknown>;
  slice?: unknown;
  results: Record<string,Values>;
  vectors: Record<string,Vector[]>;
}
type Result = {id:string;old:Values;next:Values|null};
interface Diff { units:string[]; adds:string[]; results:Result[] }
type Fix = {anchor:string;hash:string;rule:string;test:string};
export interface Change {
  units:string[]; adds:string[]; results:(Result & {link:string|Fix})[];
  note:string; repairs?:string;
}
const same = (left:unknown,right:unknown)=>canonical(left)===canonical(right);
const keyed = (data:Snapshot)=>new Map(data.entries.map(e=>[e.key,e]));
const empty = (): Snapshot => ({ entries:[],results:Object.create(null),vectors:Object.create(null) });

// Compare each change with the start of its row. A check owns its targets, never the reverse list.
export function changes(before:Snapshot,after:Snapshot,start:Snapshot): Diff {
  const a = keyed(before), b = keyed(after), initial = keyed(start);
  const units = new Set<string>(), adds = new Set<string>();
  // A required prop of a new kind cannot constrain a document of the start tree.
  const newKinds = new Set(after.entries.filter(e=>e.type==="kind" && !initial.has(e.key)).map(e=>e.name));
  for (const key of new Set([...a.keys(),...b.keys()])) {
    const old = a.get(key), next = b.get(key), first = initial.get(key);
    if (next?.type === "vector") {
      const previous = new Set((before.vectors[next.name] ?? []).map(canonical));
      const current = new Set((after.vectors[next.name] ?? []).map(canonical));
      const original = new Set((start.vectors[next.name] ?? []).map(canonical));
      for (const v of previous) if (!current.has(v)) (original.has(v) ? units : adds).add(key);
      if ([...current].some(v=>!previous.has(v)) && !units.has(key)) adds.add(key);
    }
    if (same(old && {...old,checks:undefined},next && {...next,checks:undefined})) continue;
    if (!first) {
      const newProp = next && next.name.includes(".") && newKinds.has(next.name.split(".")[0]);
      const constraint = initial.size && next && ((next.required && !newProp) || next.applies?.some(k=>initial.has(k)));
      (constraint ? units : adds).add(key);
    } else if (old && next && old.type === "limit" &&
       same({...old,default:next.default,facts:next.facts},next)) adds.add(key);
    else if (old && next && old.type === "check" && same({...old,applies:next.applies},next) &&
      old.applies?.every(k=>next.applies?.includes(k)) &&
      next.applies?.every(k=>old.applies?.includes(k) || !initial.has(k))) adds.add(key);
    else units.add(key);
  }
  const results = Object.entries(before.results).filter(([id,value])=>!same(value,after.results[id]))
    .map(([id,old])=>({id,old,next:after.results[id] ?? null}));
  return {units:[...units].sort(),adds:[...adds].sort(),results};
}

export function cover(diff:Diff,records:Change[]) {
  const units = new Set(records.flatMap(r=>r.units));
  const adds = new Set(records.flatMap(r=>r.adds));
  assert.deepEqual([...adds].sort(),diff.adds,"adds differ from the manifest diff");
  for (const key of diff.units) assert(units.has(key),"missing unit "+key);
  for (const record of records) {
    assert(record.note.trim(),"empty change note");
    for (const row of record.results) {
      const {link,...result} = row;
      assert(diff.results.some(r=>same(r,result)),"unexpected result "+row.id);
      if (typeof link === "string") assert(units.has(link) || adds.has(link),"unknown result link "+link);
      else assert(link.rule === "section-sha256-1" && /^[0-9a-f]{64}$/.test(link.hash),"invalid fix");
    }
  }
  for (const row of diff.results) assert(records.some(r=>r.results.some(x=>x.id===row.id)),"missing result "+row.id);
}

export const git = (...args:string[])=>execFileSync("git",args,{encoding:"utf8",maxBuffer:64*1024*1024});
export const lines = (s:string)=>s.trim().split("\n").filter(Boolean);
const files = (commit:string,path:string)=>lines(git("ls-tree","-r","--name-only",commit,"--",path));
export const read = (commit:string,path:string)=>git("show",commit+":"+path);
const root = "test/model/";
const cache = new Map<string,Snapshot>();
export function snapshot(commit:string): Snapshot {
  if (cache.has(commit)) return cache.get(commit)!;
  const data = empty();
  const parts = new Map<string,Part>();
  const paths = files(commit,root+"manifests");
  for (const path of paths.filter(p=>p.endsWith(".json")).sort((a,b)=>a.localeCompare(b,"en",{numeric:true}))) {
    const part:Part = JSON.parse(read(commit,path));
    parts.set(part.part,part);
  }
  data.parts = [...parts.values()].sort((a,b)=>a.part < b.part ? -1 : a.part > b.part ? 1 : 0);
  data.entries = data.parts.flatMap(p=>p.entries);
  data.indexes = {};
  if (files(commit,root+"slice-used.json").length) data.slice = JSON.parse(read(commit,root+"slice-used.json"));
  for (const rule of data.entries.filter(e=>e.type==="vector")) {
    data.vectors[rule.name] = JSON.parse(read(commit,root+"vectors/"+rule.name+".json"));
  }
  for (const path of files(commit,"test/corpus/model").filter(p=>/^test\/corpus\/model\/(?:base\/[^/]+\/)?index\.json$/.test(p))) {
    const index = JSON.parse(read(commit,path));
    data.indexes[path] = index;
    for (const item of index) {
      assert(!Object.hasOwn(data.results,item.id),"duplicate corpus id");
      data.results[item.id] = item.results ?? {error:item.error,rule:item.rule};
    }
  }
  cache.set(commit,data);
  return data;
}

const design = "docs/superpowers/specs/2026-11-01-scieng-engine-design.md";
function check(base:string,head:string,starts:string[]) {
  const old = snapshot(base), next = snapshot(head);
  const changed = lines(git("diff","--no-renames","--name-status",base,head,"--",root+"changes",root+"manifests"));
  const records:Change[] = [];
  for (const line of changed) {
    const [status,path] = line.split("\t");
    if (path.endsWith("/SHA256SUMS")) {
      if (status !== "A") assert(read(head,path).startsWith(read(base,path)),"changed a pinned digest");
    } else assert.equal(status,"A","modified or removed immutable file "+path);
    if (!path.startsWith(root+"changes/")) continue;
    assert(/^test\/model\/changes\/[a-z0-9-]{1,64}\.json$/.test(path),"invalid record name");
    const data:Change = JSON.parse(read(head,path));
    records.push(data);
    for (const row of data.results) {
      const link = row.link;
      if (typeof link === "string") continue;
      assert(/^test\/model\/fixes\/[a-z0-9-]+\.test\.ts$/.test(link.test));
      assert(!files(base,link.test).length && read(head,link.test).includes(link.anchor),"missing fix test");
      for (const at of [base,head,...starts]) assert.equal(sections(read(at,design)).get(link.anchor),link.hash,"changed fix section");
    }
  }
  const initial = starts.length ? snapshot(starts.at(-1)!) : old;
  const first = starts.length > 1 ? snapshot(starts[0]) : initial;
  const isCore = (part:Part)=>part.part === "core" || part.part === "container";
  const starting = {...initial,entries:[
    ...initial.parts!.filter(isCore).flatMap(p=>p.entries),
    ...first.parts!.filter(p=>!isCore(p)).flatMap(p=>p.entries),
  ]};
  const diff = changes(old,next,starting);
  if (diff.adds.length || diff.units.length || diff.results.length) {
    assert.equal(records.filter(r=>!r.repairs).length,1,"expected a change record");
  }
  if (records.some(r=>r.results.some(x=>typeof x.link!=="string"))) {
    assert(!diff.units.length && !diff.adds.length,"a fix cannot also change the contract");
  }
  const known = new Set([...old.entries,...next.entries].map(row=>row.key));
  for (const record of records) {
    assert(record.units.every(k=>known.has(k)),"unknown stable key");
    if (record.repairs) {
      assert(/^(?:[a-z0-9-]{1,64})$/.test(record.repairs));
      assert(files(base,root+"changes/"+record.repairs+".json").length || /^[0-9a-f]{40}$/.test(record.repairs),"unknown repair");
    }
  }
  cover(diff,records);
  console.log(head, diff.units.length,"units,",diff.adds.length,"adds,",diff.results.length,"changed results");
}

// The owner record pins both values. A branch tip must never replace the start tree.
export const interimP1 = {
  commit: "52d1edef7fdc97f888ab4a7ff0aecc69c529868c",
  digest: "c7d7978365ac07f8698f38c476d9e5502fe3955c57219549f17b575a6ddc1699",
} as const;

export function contractDigest(commit: string): string {
  const {parts,indexes,results,vectors,slice} = snapshot(commit);
  const bytes = canonical({parts,indexes,results,vectors,slice});
  return createHash("sha256").update(bytes).digest("hex");
}

// The history is in forward first-parent order. Ranges can start before P1.
export function rowStarts(history: string[], digest: string, tags: {p1?: string; p1b?: string}) {
  const positions = new Map(history.map((sha,i) => [sha,i]));
  function index(sha: string) {
    const i = positions.get(sha);
    assert(i !== undefined, "commit outside first-parent history: " + sha);
    return i;
  }
  const first = index(interimP1.commit);
  assert.equal(digest, interimP1.digest, "P1 contract digest mismatch");
  if (tags.p1) assert.equal(tags.p1, interimP1.commit, "P1 tag conflicts with the interim baseline");
  const second = tags.p1b ? index(tags.p1b) : Infinity;
  assert(second > first, "P1b must follow P1");
  return (base: string): string[] => {
    const i = index(base);
    if (i < first) return [];
    if (tags.p1b && i >= second) return [interimP1.commit, tags.p1b];
    return [interimP1.commit];
  };
}

export function taggedCommit(name: string) {
  const tag = "model-snapshot-" + name;
  if (!git("tag","--list",tag).trim()) return undefined;
  return git("rev-parse","refs/tags/" + tag + "^{commit}").trim();
}

if (import.meta.main) {
  const [mode,from,to] = process.argv.slice(2);
  assert(mode === "--range" || mode === "--check");
  for (const sha of [from,to]) assert(/^[0-9a-f]{40}$/.test(sha),"expected commit id");
  const commits = mode === "--range" ? lines(git("rev-list","--reverse","--first-parent",from+".."+to)) : [to];
  const history = lines(git("rev-list","--reverse","--first-parent",to));
  const starts = rowStarts(history,contractDigest(interimP1.commit),{
    p1:taggedCommit("p1"), p1b:taggedCommit("p1b"),
  });
  console.log("Verified interim P1",interimP1.commit,"sha256:" + interimP1.digest);
  let previous = from;
  for (const head of commits) {
    check(previous,head,starts(previous));
    previous = head;
  }
  assert.equal(previous,to,"incomplete first-parent history");
  console.log("Contract at",to,"sha256:" + contractDigest(to));
}

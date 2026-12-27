import { readFileSync } from "node:fs";
import { expect, test } from "bun:test";
import { changes, cover, interimP1, rowStarts, type Snapshot } from "./history.ts";
import { manifest } from "../../src/model/manifest.ts";

function start(): Snapshot {
  return { entries:manifest().flatMap(p=>p.entries), vectors:{id:[{input:"old",expected:"ok"}]}, results:{a:{model:"one"}} };
}
test("a changed field and a changed vector count once each", () => {
  const before = start(), after = start();
  after.entries[0].required = false;
  after.vectors.id[0].expected = "changed";
  after.results.a.model = "two";
  const diff = changes(before,after,before);
  expect(diff.units.sort()).toEqual(["f001","rule1"]);
  const record = {...diff,note:"update the reference",results:[{id:"a",old:{model:"one"},next:{model:"two"},link:"rule1"}]};
  expect(()=>cover(diff,[record])).not.toThrow();
  expect(()=>cover(diff,[{...record,units:[]}])).toThrow();
  expect(()=>cover(diff,[{...record,results:[]}])).toThrow();
  expect(()=>cover(diff,[{...record,adds:["unknown"]}])).toThrow();
});
test("adds and changed limit defaults are separate from breaks", () => {
  const before = start(), after = start();
  const limit = after.entries.find(e=>e.type==="limit")!;
  limit.default = 99;
  after.entries.push({...before.entries[0],key:"new",required:false});
  after.vectors.id.push({input:"sample",expected:"sample"});
  expect(changes(before,after,before)).toMatchObject({units:[],adds:[limit.key,"new","rule1"].sort()});
  after.entries.at(-1)!.formula = "changed";
  expect(changes(before,after,start()).adds).toContain("new");
});

test("a rule can add targets without charging the old targets a second time", () => {
  const before = start(), after = start();
  const check = after.entries.find(item=>item.key==="check1")!;
  after.entries.push({...after.entries[0],key:"extra-count",required:false,type:"count",checks:["check1"]});
  check.applies!.push("extra-count");
  expect(changes(before,after,before)).toMatchObject({units:[],adds:["check1","extra-count"]});
  const changed = structuredClone(after);
  changed.entries.find(item=>item.key==="check1")!.facts = {kind:"count",params:[0,100]};
  expect(changes(after,changed,before).units).toEqual(["check1"]);
});

test("a change to an earlier add is still an add within the row", () => {
  const first = start(), before = start(), after = start();
  before.entries.push({...before.entries[0],key:"late",required:false});
  after.entries.push({...after.entries[0],key:"late",required:false,name:"changed"});
  expect(changes(before,after,first)).toEqual({units:[],adds:["late"],results:[]});
  after.entries.at(-1)!.required = true;
  expect(changes(before,after,first)).toEqual({units:["late"],adds:[],results:[]});
});

test("records must explain the old and new result of each changed file", () => {
  const before = start(), after = start();
  after.results.a.model = "new";
  const diff = changes(before,after,before);
  const row = {id:"a",old:{model:"one"},next:{model:"new"},link:"rule1"};
  const record = {units:["rule1"],adds:[],results:[row],note:"fix"};
  expect(()=>cover(diff,[record])).not.toThrow();
  expect(()=>cover(diff,[{...record,results:[{...row,link:"missing"}]}])).toThrow();
  expect(()=>cover(diff,[{...record,results:[{...row,next:null}]}])).toThrow();
});

test("the approved commit and contract digest agree with the owner record", () => {
  const record = readFileSync(new URL("../../docs/analysis/universal-model/signatures/interim-p1.md", import.meta.url), "utf8");
  expect(record).toContain("Commit: `" + interimP1.commit + "`");
  expect(record).toContain("Contract SHA-256: `" + interimP1.digest + "`");
});

test("the P1 start stays fixed across later commits and precedes P1b", () => {
  const { commit, digest } = interimP1;
  const history = ["old", commit, "later", "second", "tip"];
  const starts = rowStarts(history, digest, {});
  expect(starts("old")).toEqual([]);
  expect(starts(commit)).toEqual([commit]);
  expect(starts("later")).toEqual([commit]);
  expect(starts("tip")).toEqual([commit]);
  const tagged = rowStarts(history, digest, {p1:commit, p1b:"second"});
  expect(tagged("later")).toEqual([commit]);
  expect(tagged("second")).toEqual([commit,"second"]);
  expect(tagged("tip")).toEqual([commit,"second"]);
  expect(() => starts("unknown")).toThrow();
  expect(() => rowStarts(["unrelated"],digest,{})).toThrow();
  expect(() => rowStarts(history,"0".repeat(64),{})).toThrow();
  expect(() => rowStarts(history,digest,{p1:"later"})).toThrow();
  expect(() => rowStarts(history,digest,{p1b:"old"})).toThrow();
  expect(() => rowStarts(history,digest,{p1b:commit})).toThrow();
});

test("a new required property counts only when its kind belonged to the start tree", () => {
  const first = start();
  const existing = first.entries.find(e => e.type === "kind")!;
  const kind = { ...existing, key:"new-kind", name:"core:new" };
  const before = start();
  before.entries.push(kind);
  const after = structuredClone(before);
  const prop = { ...kind, key:"new-prop", name:kind.name + ".name", type:"text", required:true };
  const oldProp = { ...prop, key:"old-prop", name:existing.name + ".name" };
  after.entries.push(prop, oldProp);
  expect(changes(before, after, first)).toMatchObject({units:[oldProp.key], adds:[prop.key]});
  expect(changes(first, after, first)).toMatchObject({units:[oldProp.key], adds:[kind.key, prop.key]});
});

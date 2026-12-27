import { expect, test } from "bun:test";
import { changes, cover, type Snapshot } from "./history.ts";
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

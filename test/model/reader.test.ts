import { expect, test } from "bun:test";
import { readModel } from "../../src/model/reader.ts";
import { expandUses } from "../../src/model/expand.ts";
import { modelSchema } from "../../src/model/schema.ts";
import { validate } from "../support/json-schema.ts";

const version = { version: "0.1", minVersion: "0.1" };
const graph = { ...version, id: "graph", required: true };
const root = (children: unknown[]) => ({ type: "graph:graph", children });
const a = { type: "graph:node", id: "a" };
const b = { type: "graph:node", id: "b" };
const edge = { type: "graph:edge", ends: [{ role: "tail", ref: "a" }, { role: "head", ref: "b" }] };
function doc(children: unknown[], extra: Record<string, unknown> = {}) {
  return JSON.stringify({ scieng: version, vocabularies: { graph }, root: root(children), ...extra });
}
test("resolution permits forward edges within a scope", () => {
  expect(() => readModel(doc([edge,b,a]))).not.toThrow();
  expect(readModel(doc([edge, b, a])).model.root.children).toEqual([edge, b, a]);
});
for (const [name, children] of Object.entries({
  duplicate: [a, a], dangling: [edge, b], forbidden: [{ ...a, id: "constructor" }],
  unknown: [{ ...a, color: 3 }], prop: [{ ...a, props: { invalid: true } }],
  role: [a,b,{ ...edge, ends: [edge.ends[0], edge.ends[0]] }],
  scope: [a,b,{ ...edge, ends: [{role:"tail",ref:{up:1,id:"a"}},edge.ends[1]] }],
  malformed: [{ type: "graph:node", children: [null] }], nested: [{ ...a, children: [b], data:{ "missing:key":1 } }],
  rank: [{ ...a, props: { members: { dtype:"string",shape:[1],dims:[],values:["x"] } } }],
  extraDimension: [{ ...a, props: { members: { dtype:"string",shape:[1],dims:["_n","_extra"],values:["x"] } } }],
  shape: [{ ...a, props: { members: { dtype:"string",shape:[2],dims:["_i"],values:["x"] } } }],
  axis: [{ ...a, props: { members: { dtype:"string",shape:[1],dims:["typo"],values:["x"] } } }],
  mask: [{ ...a, props: { members: { dtype:"string",shape:[1],dims:["_i"],values:["x"],mask:[1] } } }],
  position: [{ ...a, position:{start:{line:0}} }],
})) {
  test("refuses " + name, () => expect(() => readModel(doc(children))).toThrow(expect.objectContaining({code:"E_INPUT"})));
}
test("source keys remain content, and never grant access to settings", () => {
  expect(readModel(doc([{ ...a,key:"__proto__" }])).model.root.children![0].key).toBe("__proto__");
  expect(() => readModel(doc([], { request: { "graph:allowNetwork":"all" } }))).toThrow();
  expect(() => readModel(doc([], {scieng:{minVersion:"0.2",version:"0.2"}}))).toThrow(expect.objectContaining({code:"E_UNSUPPORTED"}));
  expect(() => readModel(doc([a,b]), { maxModelElements: 2 })).toThrow(expect.objectContaining({limit:"maxModelElements"}));
});
test("an optional vocabulary is opaque, but still occupies ids", () => {
  const extra = { vocabularies:{graph,x:{...graph,id:"org.example.extra",required:false}} };
  const item = { type:"x:item", id:"i", props:{ detail: { arbitrary: 1 } } };
  expect(readModel(doc([item],extra)).model.root.children).toEqual([item]);
  expect(() => readModel(doc([item,item],extra))).toThrow();
});
test("a use cycle fails before expansion, and copies have independent identities", () => {
  const use = {type:"core:use",ends:[{ref:"block",role:"definition"}],repeat:[{count:2,step:3,frame:"x"}]};
  const block = {type:"draw:block",id:"block",children:[{type:"draw:line",id:"line"}]};
  const drawing = (definition: unknown) => doc([], {vocabularies:{draw:{...graph,id:"draw"}},root:{type:"draw:drawing",children:[definition,use]}});
  expect(() => readModel(drawing({...block,children:[use]}))).toThrow(expect.objectContaining({code:"E_INPUT"}));
  expect(() => readModel(drawing(block), {maxExpansion:1})).toThrow(expect.objectContaining({limit:"maxExpansion"}));
  expect(() => expandUses(readModel(drawing(block)))).not.toThrow();
  const copies = expandUses(readModel(drawing(block)));
  expect(copies).toHaveLength(2);
  expect(copies[0].id).not.toBe(copies[1].id);
  expect(copies[1].matrix[12]).toBe(3);
});
test("a 64-bit offset retains the exact FITS bias and scale remains numeric", () => {
  const array = (offset:unknown,scale:unknown = 1) => doc([],{
    vocabularies:{data:{...graph,id:"data"}},
    root:{type:"data:column",props:{values:{dtype:"uint64",shape:[1],dims:["_n"],values:["0"],offset,scale}}}
  });
  for (const x of ["-18446744073709551616","18446744073709551616","-0.25","1e-7"]) {
    expect(() => readModel(array(x))).not.toThrow();
    expect(readModel(array(x)).model.root.props!.values).toMatchObject({offset:x});
  }
  for (const x of ["18446744073709551617","-18446744073709551617","1e+21","2.0","1.20",0]) {
    expect(() => readModel(array(x))).toThrow(expect.objectContaining({code:"E_INPUT"}));
  }
  for (const scale of [0,"1",null]) expect(() => readModel(array("1",scale))).toThrow();
});
test("nested placement order, use inheritance and saturated cost", () => {
  const use = (ref:string) => ({type:"core:use",id:"place-"+ref,ends:[{role:"definition",ref}],repeat:[{count:2,frame:"y",step:2}]});
  const block = {type:"draw:block",id:"b",basePoint:[1,2],children:[
    {type:"draw:line",id:"l",props:{color:{byUse:true}}},
    {type:"core:view",props:{target:"l"}}
  ]};
  const nested = {type:"draw:block",id:"a",children:[{...use("b"),props:{color:"red"}}]};
  const text = doc([],{vocabularies:{draw:{...graph,id:"draw"}},root:{type:"draw:drawing",children:[block,nested,use("a")]}});
  expect(() => readModel(text,{maxExpansion:5})).toThrow(expect.objectContaining({limit:"maxExpansion"}));
  expect(() => expandUses(readModel(text,{maxExpansion:6}))).not.toThrow();
  const placed = expandUses(readModel(text,{maxExpansion:6}));
  expect(placed.map(p=>p.definition.id)).toEqual(["a","b","b","a","b","b"]);
  expect(placed.map(p=>p.matrix[13])).toEqual([0,-2,0,2,0,2]);
  expect(placed[1].copy.children![0].props!.color).toBe("red");
  expect(placed[1].copy.children![1].props!.target).toBe(placed[1].copy.children![0].id);
  expect(placed[1].copy.children![0].id).not.toBe(placed[2].copy.children![0].id);
  expect(placed[1].definition.children![0].props!.color).toEqual({byUse:true});
});
test("each path hop places the definition that contains the next target", () => {
  const registry = { t:{name:"t",kinds:{
    page:{props:{},children:["t:box","t:wire","t:pin","core:use"]},
    box:{props:{},definition:true,children:["t:pin"]},
    pin:{props:{}}, wire:{props:{},relation:{roles:["target"]}},
  }}};
  const pin = {type:"t:pin",id:"pin"};
  const box = {type:"t:box",id:"box",children:[pin]};
  const outside = {...pin,id:"outside"};
  const instance = {type:"core:use",id:"instance",ends:[{ref:"box",role:"definition"}]};
  function route(ref:string,path:string[],port?:string) {
    const wire = {type:"t:wire",ends:[{ref,path,role:"target",port}]};
    return readModel(doc([],{vocabularies:{t:{...graph,id:"t"}},root:{type:"t:page",children:[wire,box,outside,instance]}}),{},registry);
  }
  expect(()=>route("pin",["instance"])).not.toThrow();
  expect(()=>route("outside",["instance"])).toThrow(expect.objectContaining({code:"E_INPUT"}));
  expect(()=>route("pin",["outside"])).toThrow(expect.objectContaining({code:"E_INPUT"}));
  expect(()=>route("pin",["instance"],"imaginary")).toThrow(expect.objectContaining({code:"E_INPUT"}));
});

test("content budget counts open names, text, string values and unit text in UTF-8", () => {
  const values = {dtype:"string",shape:[2],dims:["_n"],values:["é","abc"],unitText:"a"};
  const node = {...a,key:"é",props:{members:values},data:{"extra:é":"xyz"}};
  const text = doc([node],{vocabularies:{graph,extra:{...graph,id:"extra"}}});
  const registry = {extra:{name:"extra",kinds:{},open:"text"}};
  // key 2 + values 5 + unit text 1 + open name 2 + data text 3
  expect(()=>readModel(text,{maxSourceBytes:13},registry)).not.toThrow();
  expect(()=>readModel(text,{maxSourceBytes:12},registry)).toThrow(expect.objectContaining({code:"E_LIMIT",limit:"maxSourceBytes"}));
  expect(()=>readModel(doc([{...a,id:"long_identifier"}]),{maxSourceBytes:1})).not.toThrow();
});

test("opaque content needs one type and one representation", () => {
  const opaque = (props:unknown) => readModel(doc([],{root:{type:"core:opaque",props}}));
  expect(()=>opaque({mediaType:"text/plain",text:"example"})).not.toThrow();
  for (const props of [{text:"x"},{inputType:"csv"},{inputType:"dot",mediaType:"text/plain",text:"x"}]) {
    expect(()=>opaque(props)).toThrow(expect.objectContaining({code:"E_INPUT"}));
  }
});

test("a flattening writer charges each copy before it allocates any placement", () => {
  const block = {type:"draw:block",id:"d",children:[{type:"draw:line",props:{x1:1}}]};
  const use = {type:"core:use",ends:[{ref:"d",role:"definition"}],repeat:[{count:10,step:0,frame:"x"}]};
  const text = doc([],{vocabularies:{draw:{...graph,id:"draw"}},root:{type:"draw:drawing",children:[block,use]}});
  const max = Buffer.byteLength(JSON.stringify(block))*10;
  expect(expandUses(readModel(text,{maxSourceBytes:max}))).toHaveLength(10);
  const small = readModel(text,{maxSourceBytes:max-1});
  expect(()=>expandUses(small)).toThrow(expect.objectContaining({limit:"maxSourceBytes"}));
});

const layout = {
  name: "layout", origin: "lowering", digest: "sha256:" + "0".repeat(64),
  node: { type: "graph:node", id: "layout" },
};
const diagram = { type: "core:view", id: "diagram" };
const loss = { code: "core:partialLayout", kind: "loss", stage: "read", count: 1, detail: {} };
const inputError = expect.objectContaining({ code: "E_INPUT" });

test("each level view names a direct core:view child of the root in its own scope", () => {
  function page(children: unknown[], view: string) {
    return { ...root(children), levels: [{ ...layout, view }] };
  }
  expect(() => readModel(doc([], { root: page([diagram], "diagram") }))).not.toThrow();
  for (const invalid of [
    page([], "missing"), page([a], "a"), page([], "layout"),
    page([{ ...a, children: [diagram] }], "diagram"),
  ]) {
    expect(() => readModel(doc([], { root: invalid }))).toThrow(inputError);
  }
  const embedded = (children: unknown[]) => doc([], {
    vocabularies: { doc: { ...graph, id: "doc" } },
    root: { type: "doc:document", children: [
      diagram, { type: "core:embed", scieng: version, source: { type: "text", bytes: 0 },
        vocabularies: { graph }, root: page(children, "diagram") },
    ] },
  });
  expect(() => readModel(embedded([diagram]))).not.toThrow();
  expect(() => readModel(embedded([]))).toThrow(inputError);
});

test("lowering losses identify the node of a level entry", () => {
  const read = (level: string) => readModel(doc([], {
    root: { ...root([a]), levels: [{ ...layout, node: { ...layout.node, children: [{ type: "core:comment", id: "inside" }] } }] },
    losses: [{ ...loss, stage: "lower", level }],
  }));
  expect(() => read("layout")).not.toThrow();
  for (const level of ["missing", "a", "inside"]) expect(() => read(level)).toThrow(inputError);
});

test("well-formed missing loss and source ids give warnings", () => {
  const read = (id: string) => readModel(doc([], {
    root: { ...root([a]), levels: [{ ...layout, node: { ...layout.node, from: [{ id }] } }] },
    losses: [{ ...loss, path: { id } }],
  }));
  expect(read("a").warnings).toEqual([]);
  expect(read("missing").warnings).toEqual(["unresolved source link", "unresolved loss id"]);
});

test("the schema and reader reject malformed ids in levels, links, loss records and tables", () => {
  const schema = modelSchema();
  for (const id of [7, "", "bad id", "constructor", "prototype", "__proto__", "x".repeat(1025)]) {
    for (const source of [
      doc([], { root: { ...root([diagram]), levels: [{ ...layout, view: id }] } }),
      doc([], { root: { ...root([]), levels: [{ ...layout, input: id }] } }),
      doc([], { root: { ...root([]), levels: [{ ...layout, node: { ...layout.node, from: [{ id }] } }] } }),
      doc([], { losses: [{ ...loss, path: { id } }] }),
      doc([], { losses: [{ ...loss, stage: "lower", level: id }] }),
      doc([], { root: { type: "core:table", props: { rowAxis: id } } }),
      doc([], { vocabularies: { data: { ...graph, id: "data" } }, root: { type: "data:table", props: { rowAxis: id } } }),
    ]) {
      expect(() => readModel(source)).toThrow(inputError);
      expect(validate(schema, JSON.parse(source)).length).toBeGreaterThan(0);
    }
  }
});

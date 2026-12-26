import { readFileSync } from "node:fs";
import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { modelDigest } from "../../src/model/digest.ts";
import { readModel, readModelContainer } from "../../src/model/reader.ts";
import { modelLimits } from "../../src/limits.ts";
import { collectChunkUses, writeContainer } from "../../src/model/container.ts";
import { parseModelJson, writeModelJson } from "../../src/model/json.ts";

const version = { version: "0.1", minVersion: "0.1" };
const graph = { ...version, id: "graph", required: true };
const node = { type: "graph:node", id: "a" };
const document = (root: unknown) => ({ scieng: version, vocabularies: { graph }, root });
const digest = (root: unknown) => modelDigest(readModel(JSON.stringify(document(root))));
const hash = (text: string) => "sha256:" + createHash("sha256").update(text).digest("hex");

test("a scope digest covers vocabulary ids and content, with no unused id or position", () => {
  const expected = hash('{"type":["graph","node"]}');
  expect(digest(node)).toBe(expected);
  expect(digest({ ...node, props: {}, children: [], position: { start: { line: 1 } } })).toBe(expected);
  expect(digest({ ...node, props: { label: "A" }, derived: ["label"] })).toBe(expected);
  expect(digest({ ...node, props: { label: "B" } })).not.toBe(expected);
  const alias = { scieng: version, vocabularies: { g: graph }, root: { type: "g:node" } };
  expect(modelDigest(readModel(JSON.stringify(alias)))).toBe(expected);
});

test("ends retain target ids while cached lowerings stay outside the meaning tree", () => {
  const children = [node, { ...node, id: "b" }, { type: "graph:edge", ends: [{ role: "tail", ref: "a" }, { role: "head", ref: "b" }] }];
  const root = { type: "graph:graph", children };
  const level = { name: "drawing", origin: "lowering", node: { type: "graph:node", id: "c" }, digest: hash("old") };
  expect(digest({ ...root, levels: [level] })).toBe(digest(root));
  expect(digest({ ...root, children: [children[1], node, children[2]] })).not.toBe(digest(root));
  const checked = readModel(JSON.stringify(document({ ...root, levels: [level] })));
  expect(modelDigest(checked, level)).not.toBe(modelDigest(checked, { ...level, options: { layout: "dot" } }));
});

const array = { dtype: "float32", shape: [3], dims: ["_i"] };
const axis = (coordinates: object) => ({ type: "core:axis", props: { name: "axis", length: 3, coordinates } });

test("float32 NaNs, masks and the defaults match the bytes of a repacked container", () => {
  const inline = { ...array, values: [0.1, "NaN", 99], mask: [true, true, false] };
  const expected = digest(axis(inline));
  expect(expected).toMatch(/^sha256:[a-f0-9]{64}$/);
  expect(digest(axis({ ...inline, layout: "dense", scale: 1, offset: 0, values: [0.1, "NaN", 1] }))).toBe(expected);
  expect(digest(axis({ ...inline, mask: [true,true,true], values: [0.1,"NaN",0] }))).not.toBe(expected);
  expect(digest(axis({ ...inline, fill: 5 }))).not.toBe(expected);
  expect(digest(axis({ ...inline, values: [0.1, 1, 99] }))).not.toBe(expected);
  const data = {}, mask = {};
  const binary = document(axis({ ...array, chunks: [data], mask: { chunks: [mask] } }));
  const numbers = new Uint8Array([205,204,204,61, 1,0,192,255, 0,0,0,64]);
  const limits = modelLimits();
  const file = writeContainer(binary, new Map([[mask, Uint8Array.of(3)], [data,numbers]]), limits, text => {
    const model = parseModelJson(text) as typeof binary;
    return { model, uses: collectChunkUses(model,limits) };
  });
  expect(modelDigest(readModelContainer(file))).toBe(expected);
});

test("string arrays use cumulative byte offsets and empty masked strings", () => {
  const members = { dtype: "string", shape: [3], dims: ["_i"], mask: [true, false, true] };
  const key = (values: string[]) => digest({ ...node, props: { members: { ...members, values } } });
  expect(key(["😀","a","bc"])).toBe(key(["😀","","bc"]));
  expect(key(["😀","a","bc"])).not.toBe(key(["😀b","a","c"]));
});

test("a future array layout in optional data gives an unchecked digest", () => {
  const model = { scieng: version, vocabularies: { x: { ...version, id: "org.example", required: false } },
    root: { type: "x:item", props: { detail: { ...array, layout: "future" } } } };
  expect(modelDigest(readModel(JSON.stringify(model)))).toBeUndefined();
});

test("the canonical value stream uses little-endian bytes and a quiet NaN", () => {
  const vector = (dtype: string, values: unknown[], hex: string) => {
    const data = "sha256:" + createHash("sha256").update(Buffer.from(hex,"hex")).digest("hex");
    const fields = { ...array, dtype, values: data, fill: null, layout: "dense", unit: null, mask: null,
      ...(dtype === "bool" ? {} : { scale: 1, offset: dtype === "int64" || dtype === "uint64" ? "0" : 0 }) };
    const expected = { type: ["core","axis"], props: { length: 3, name: "axis", coordinates: fields } };
    expect(digest(axis({ ...array, dtype, values }))).toBe(hash(writeModelJson(expected)));
  };
  vector("bool", [false,true,true], "000101");
  vector("int8", [-1,0,1], "ff0001");
  vector("uint16", [1,256,65535], "01000001ffff");
  vector("int32", [-1,0,1], "ffffffff0000000001000000");
  vector("int64", ["-1","0","1"], "ffffffffffffffff00000000000000000100000000000000");
  vector("uint64", ["0","1","2"], "000000000000000001000000000000000200000000000000");
  vector("float32", ["NaN","-0",1], "0000c07f000000800000803f");
  vector("float64", ["NaN","-0",1], "000000000000f87f0000000000000080000000000000f03f");
});

test("string chunks and masks use the same UTF-8 bytes as a text document", () => {
  const offsets = {}, bytes = {};
  const coordinates = { dtype: "string", shape: [3], dims: ["_i"], mask: [true,false,true] };
  const binary = document(axis({ ...coordinates, chunks: { offsets, bytes } }));
  const limits = modelLimits();
  const chunks = new Map([[offsets, Uint8Array.of(0,0,0,0, 4,0,0,0, 5,0,0,0, 7,0,0,0)], [bytes, new TextEncoder().encode("😀aé")]]);
  const file = writeContainer(binary, chunks, limits, text => {
    const model = parseModelJson(text) as typeof binary;
    return { model, uses: collectChunkUses(model,limits) };
  });
  expect(modelDigest(readModelContainer(file))).toBe(digest(axis({ ...coordinates, values: ["😀","","é"] })));
});

test("embedded sources decide the digest independently of their parsed subtree", () => {
  const embed = (text: string, label: string) => {
    const child = { ...document({ ...node, props: { label } }), type: "core:embed", source: { type: "dot", bytes: text.length, text } };
    return modelDigest(readModel(JSON.stringify({
      scieng: version, vocabularies: { doc: { ...graph, id:"doc" } }, root: { type: "doc:document", children: [child] },
    })));
  };
  expect(embed("x","a")).toBe(embed("x","b"));
  expect(embed("x","a")).not.toBe(embed("y","a"));
});

test("only the digest decodes optional data, within its remaining byte budget", () => {
  const samples = JSON.parse(readFileSync(new URL("./vectors/digest.json",import.meta.url),"utf8"));
  const encoded = samples.filter((sample: {input:{hex?:string}}) => sample.input.hex);
  expect(encoded.length).toBe(3);
  for (const {input,expected} of encoded) {
    const stored = Buffer.from(input.hex,"hex");
    const checked = readModelContainer(stored);
    expect(checked.chunks.size).toBe(0);
    expect(modelDigest(checked)).toBe(expected);
    expect(checked.chunks.size).toBe(0);
    expect(modelDigest({ ...checked, limits: { ...checked.limits, maxArrayBytes: stored.length } })).toBeUndefined();
    const at = stored.indexOf("deflate");
    if (at !== -1) {
      stored.write("future!",at);
      const future = readModelContainer(stored);
      expect(future.chunks.size).toBe(0);
      expect(modelDigest(future)).toBeUndefined();
    }
  }
});

test("record columns use their own byte offsets and strides in the digest", () => {
  const ref = {};
  const header = { scieng: version, vocabularies: { data: { ...graph, id: "data" } } };
  const columns = (binary: boolean) => ["uint8", "bool"].map((dtype, i) => ({
    type: "data:column",
    props: { values: { dtype, dims: ["_i"], shape: [2], ...(binary
      ? { chunks: { record: 0, byteStride: 2, byteOffset: i } }
      : { values: i ? [true,false] : [45,17] }) } },
  }));
  const inline = { ...header, root: { type: "core:table", children: columns(false) } };
  const binary = { ...header, root: { type: "core:table", recordChunks: [ref], children: columns(true) } };
  const limits = modelLimits();
  const packed = writeContainer(binary,new Map([[ref,Uint8Array.of(45,1,17,0)]]),limits,text => {
    const model = parseModelJson(text) as typeof binary;
    return { model, uses: collectChunkUses(model,limits) };
  });
  expect(modelDigest(readModelContainer(packed))).toBe(modelDigest(readModel(JSON.stringify(inline))));
});

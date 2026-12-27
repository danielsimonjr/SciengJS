import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import { modelLimits } from "../../src/limits.ts";
import { collectChunkUses, readContainer, writeContainer } from "../../src/model/container.ts";
import { parseModelJson } from "../../src/model/json.ts";
import { readModelContainer } from "../../src/model/reader.ts";
import vectors from "../corpus/model/container/vectors.json" with { type: "json" };
import records from "../corpus/model/container/records.json" with { type: "json" };

const limits = modelLimits();
function scan(text: string) {
  const model = parseModelJson(text, limits);
  return { model, uses: collectChunkUses(model, limits) };
}
function vector(name: string) {
  return Buffer.from(vectors.find(v => v.name === name)!.hex, "hex");
}
const read = (input: Uint8Array) => readContainer(input, limits, scan);
const inputError = expect.objectContaining({ code: "E_INPUT" });
const unsupported = expect.objectContaining({ code: "E_UNSUPPORTED" });
const limit = (id: string) => expect.objectContaining({ code: "E_LIMIT", limit: id });

for (const { name, error } of vectors) {
  test("independent SCNG bytes: " + name, () => {
    const input = vector(name);
    if (error) expect(() => read(input)).toThrow(inputError);
    else {
      const { chunks, chargedBytes } = read(input);
      expect(chargedBytes).toBe(input.length + (name === "zlib" ? 4 : 0));
      if (name !== "empty") expect([...chunks.values()][0]).toEqual(new Uint8Array([97, 98, 99, 100]));
    }
  });
}

function pack(model: unknown, entries: [object, number[]][]) {
  return writeContainer(model, new Map(entries.map(([ref, data]) => [ref, new Uint8Array(data)])), limits, scan);
}

test("header order, unsigned offsets, padding and malformed UTF-8", () => {
  for (const i of [0, 8, 10, 12, 16, 24, 31, 32, 40, 48, 56, 127]) {
    const input = vector("empty");
    input[i] ^= 1;
    expect(() => read(input)).toThrow(i === 8 || i === 10 ? unsupported : inputError);
  }
  const short = vector("empty").subarray(0, 63);
  expect(() => read(short)).toThrow(inputError);
  const bad = vector("empty");
  bad[64] = 255;
  expect(() => read(bad)).toThrow("offset 64");
  bad.set([239, 187, 191, 123, 125], 64);
  expect(() => read(bad)).toThrow(inputError);
  expect(() => readContainer(vector("empty"), { ...limits, maxModelBytes: 63 }, scan)).toThrow(limit("maxModelBytes"));
  expect(() => writeContainer({}, new Map(), { ...limits, maxModelBytes: 63 }, scan)).toThrow(limit("maxModelBytes"));
  expect(pack({}, [])).toEqual(new Uint8Array(vector("empty")));
});

test("padding, checksums and unknown references", () => {
  const bytes = vector("plain");
  const offset = Number(bytes.readBigUInt64LE(32));
  for (const i of [offset, offset + 4, bytes.length - 1]) {
    const bad = Buffer.from(bytes);
    bad[i] ^= 1;
    expect(() => read(bad)).toThrow(inputError);
  }
  const unknown = vector("zlib");
  const at = unknown.indexOf("deflate");
  unknown.write("future!", at);
  unknown[unknown.length - 64] = 0;
  expect(() => read(unknown)).toThrow(unsupported);
  const opaque = (text: string) => {
    const model = JSON.parse(text);
    return { model, uses: collectChunkUses(model, limits, () => true) };
  };
  expect(readContainer(unknown, limits, opaque).chunks.size).toBe(0);
  unknown.write("999", unknown.indexOf('"offset":') + 9);
  expect(() => readContainer(unknown, limits, opaque)).toThrow(inputError);
});

test("inflate consumes the complete stream and enforces the output bound", () => {
  for (const [actual, expected] of [[3, inputError], [5, limit("maxArrayBytes")]] as const) {
    const input = vector("zlib");
    const raw = Buffer.alloc(actual, 42);
    const compressed = deflateSync(raw);
    const offset = Number(input.readBigUInt64LE(32));
    input.fill(0, offset);
    input.set(compressed, offset);
    input.write(String(compressed.length), input.indexOf('"length":') + 9);
    input.write(createHash("sha256").update(raw).digest("hex"), input.indexOf("sha256:") + 7);
    expect(() => read(input)).toThrow(expected);
  }
  const extra = vector("zlib");
  extra.write("13", extra.indexOf('"length":') + 9);
  expect(() => read(extra)).toThrow(inputError);
});

test("a misaligned big-endian input makes one copy and leaves the source intact", () => {
  const ref = { endian: "big" };
  const input = pack({ dtype: "uint16", shape: [2], chunks: [ref] }, [[ref, [1,2,3,4]]]);
  const data = new Uint8Array(input.length + 1).subarray(1);
  data.set(input);
  const result = read(data);
  expect(result.chargedBytes).toBe(input.length + 4);
  expect([...result.chunks.values()][0]).toEqual(new Uint8Array([2,1,4,3]));
  expect(data).toEqual(new Uint8Array(input));
  const little = {}, plain = pack({ dtype: "uint16", shape: [2], chunks: [little] }, [[little, [1,2,3,4]]]);
  const unaligned = new Uint8Array(plain.length + 1).subarray(1);
  unaligned.set(plain);
  expect(read(unaligned).chargedBytes).toBe(plain.length + 4);
  expect(read(plain).chargedBytes).toBe(plain.length);
});

test("chunk and byte budgets precede any decode", () => {
  const input = vector("zlib");
  const budget = (maxArrayBytes: number) => readContainer(input, { ...limits, maxArrayBytes }, scan);
  expect(budget(input.length + 4).chargedBytes).toBe(input.length + 4);
  input[input.length - 64] = 0;
  expect(() => budget(input.length + 3)).toThrow(limit("maxArrayBytes"));
  expect(() => budget(input.length - 1)).toThrow(limit("maxArrayBytes"));
  const first = {}, second = {};
  const pair = pack({ extra: [first, second] }, [[first, [1]], [second, [2]]]);
  expect(() => readContainer(pair, { ...limits, maxChunks: 1 }, scan)).toThrow(limit("maxChunks"));
  const overlap = Buffer.from(pair);
  const firstOffset = Number(overlap.readBigUInt64LE(32));
  overlap.write(String(firstOffset), overlap.lastIndexOf('"offset":') + 9);
  expect(() => read(overlap)).toThrow(inputError);
  expect(() => writeContainer({}, new Map(), { ...limits, maxArrayBytes: 127 }, scan)).toThrow(limit("maxArrayBytes"));
});

test("string offsets allow empty strings and charge each value", () => {
  const offsets = {}, bytes = {};
  const model = { dtype: "string", shape: [2], chunks: { offsets, bytes } };
  const input = pack(model, [[offsets, [0,0,0,0,0,0,0,0,2,0,0,0]], [bytes, [195,169]]]);
  expect(read(input).chargedBytes).toBe(input.length + 192);
  expect(() => readContainer(input, { ...limits, maxArrayBytes: input.length + 191 }, scan)).toThrow(limit("maxArrayBytes"));
  expect(() => pack(model, [[offsets, [1,0,0,0,1,0,0,0,2,0,0,0]], [bytes, [65,66]]])).toThrow(inputError);
  const empty = pack({ dtype: "string", shape: [2], chunks: { offsets } }, [[offsets, Array(12).fill(0)]]);
  expect(read(empty).chunks.size).toBe(1);
});

test("one record reference serves disjoint fields, including boolean values", () => {
  const ref = { endian: "big" };
  const model = {
    recordChunks: [ref],
    columns: ["bool", "uint16"].map((dtype, i) => ({ dtype, shape: [2], chunks: { record: 0, byteStride: 3, byteOffset: i } })),
  };
  const result = read(pack(model, [[ref, [1,2,3,0,4,5]]]));
  expect([...result.chunks.values()][0]).toEqual(new Uint8Array([1,3,2,0,5,4]));
  expect(() => pack(model, [[ref, [1,2,3,2,4,5]]])).toThrow(inputError);
});

test("dense and mask byte counts, booleans and reserved forms", () => {
  const ref = {}, mask = {};
  const model = { dtype: "bool", shape: [3], chunks: [ref], mask: { chunks: [mask] } };
  expect(read(pack(model, [[ref, [1,0,1]], [mask, [7]]])).chunks.size).toBe(2);
  expect(() => pack(model, [[ref, [1,0,2]], [mask, [7]]])).toThrow(inputError);
  expect(() => pack(model, [[ref, [1,0]], [mask, [7]]])).toThrow(inputError);
  expect(() => pack({ ...model, grid: [] }, [[ref, [1,0,1]], [mask, [7]]])).toThrow(unsupported);
  expect(() => collectChunkUses({ ...model, shape: [0, 2 ** 32] }, limits)).toThrow(limit("maxArrayDim"));
  expect(() => collectChunkUses({ ...model, shape: [65536,65536] }, limits)).toThrow(limit("maxArrayElements"));
});

test("a source-backed embed cannot hide chunks even in an extra key", () => {
  for (const source of [{ text: "" }, { range: [0, 0] }]) {
    const ref = {};
    const embed = { type: "core:embed", source, root: { children: [{ extra: [ref] }] } };
    expect(() => pack(embed, [[ref, [1]]])).toThrow(inputError);
  }
});

test("duplicate references and dense run counts fail independently of coverage", () => {
  const ref = {}, other = {};
  expect(() => pack({ dtype: "uint8", shape: [1], chunks: [ref, other] }, [[ref, [4]], [other, [5]]])).toThrow(inputError);
  expect(() => pack({ old: ref, alias: ref }, [[ref, [1]]])).toThrow(inputError);
});


test("big-endian reads must not write through to a caller's input", () => {
  const ref = { endian: "big" };
  const plain = pack({ dtype: "uint16", shape: [1], chunks: [ref] }, [[ref, [1, 2]]]);
  expect([...plain.subarray(-64, -62)]).toEqual([1, 2]);
});

test("the model reader resolves each data column of a core table against one record", () => {
  const ref = {};
  const scieng = { version: "0.1", minVersion: "0.1" };
  const vocabularies = { data: { ...scieng, id: "data", required: true } };
  const children = ["uint8", "bool"].map((dtype, i) => ({
    type: "data:column",
    props: { values: { dtype, dims: ["_i"], shape: [2], chunks: { record: 0, byteStride: 2, byteOffset: i } } },
  }));
  const model = { scieng, vocabularies, root: { type: "core:table", recordChunks: [ref], children } };
  const result = readModelContainer(pack(model, [[ref, [45,1,17,0]]]));
  expect(result.chunks.size).toBe(1);
});

for (const { name, hex, error } of records) {
  test("independent model container: " + name, () => {
    const bytes = Buffer.from(hex, "hex");
    if (error) expect(() => readModelContainer(bytes)).toThrow(inputError);
    else expect([...readModelContainer(bytes).chunks.values()][0]).toEqual(new Uint8Array([45, 1, 17, 0]));
  });
}

test("a core opaque chunk must name a checked byte range", () => {
  const scieng = { version: "0.1", minVersion: "0.1" };
  const ref = {};
  const model = { scieng, root: { type: "core:opaque", props: { mediaType: "application/octet-stream", chunk: ref } } };
  const malformed = writeContainer(model, new Map(), limits, text => ({ model: JSON.parse(text), uses: new Map() }));
  expect(() => readModelContainer(malformed)).toThrow(inputError);
  const input = Buffer.from(pack(model, [[ref, [4, 5, 6]]]));
  const result = readModelContainer(input);
  expect(result.chunks.get(result.model.root.props!.chunk as object)).toEqual(Uint8Array.of(4, 5, 6));
  expect(result.chargedBytes).toBe(input.length);
  const wrongSize = Buffer.from(input);
  wrongSize.write("4", wrongSize.indexOf('"decodedLength":') + 16);
  expect(() => readModelContainer(wrongSize)).toThrow(inputError);
  input[input.length - 64] ^= 1;
  expect(() => readModelContainer(input)).toThrow(inputError);
});

test("an opaque child of an unknown optional kind needs only physical checks", () => {
  const ref = {};
  const scieng = { version: "0.1", minVersion: "0.1" };
  const child = { type: "core:opaque", props: { mediaType: "application/octet-stream", chunk: ref } };
  const model = { scieng, vocabularies: { x: { ...scieng, id: "org.example.x", required: false } },
    root: { type: "x:opaque", children: [child] } };
  const input = Buffer.from(pack(model, [[ref, [7]]]));
  input[input.length - 64] ^= 1;
  expect(readModelContainer(input).chunks.size).toBe(0);
  input.write("999", input.indexOf('"offset":') + 9);
  expect(() => readModelContainer(input)).toThrow(inputError);
});

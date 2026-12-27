import { expect, test } from "bun:test";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { writeModelJson } from "../../../src/model/json.ts";
import { measure } from "./measure.ts";

const version = { version: "0.1", minVersion: "0.1" };
const registry = { probe: { name: "probe", kinds: { sample: { props: { vector: "array", label: "text" } } } } };
function doc(dtype: string, values: unknown[], shape = [values.length]) {
  return {
    scieng: version,
    vocabularies: { probe: { id: "probe", ...version, required: true } },
    root: { type: "probe:sample", props: {
      label: "µ", vector: { dtype, shape, dims: shape.map((_, i) => "_d" + i), values },
    } },
  };
}

test("short vectors use only their canonical UTF-8 text", () => {
  const model = doc("float64", [1, 2, 3, 4]);
  expect(measure(model, registry)).toEqual({ json: Buffer.byteLength(writeModelJson(model)), arrays: 0 });
});

test("the matrix has one complete descriptor and no inline copy", () => {
  const model = doc("uint8", Array(1200).fill(255), [30, 40]);
  const before = writeModelJson(model);
  const result = measure(model, registry);
  expect(writeModelJson(model)).toBe(before);
  const { values, ...array } = model.root.props.vector;
  const ref = {
    offset: 512, length: values.length, decodedLength: values.length, codecs: [],
    checksum: "sha256:" + createHash("sha256").update(Buffer.alloc(values.length, 255)).digest("hex"),
  };
  const binary = { ...model, root: { ...model.root, props: { label: "µ", vector: { ...array, chunks: [ref] } } } };
  expect(result).toEqual({ json: Buffer.byteLength(writeModelJson(binary)), arrays: 1200 });
});

test("long strings count each UTF-8 byte and the terminal uint32 offset", () => {
  const model = doc("string", ["µ".repeat(530000), ""]);
  expect(measure(model, registry).arrays).toBe(1060000 + 12);
});

test("P1 still rejects invalid values, shapes and unknown kinds after packing", () => {
  const bad = doc("uint8", Array(1000).fill(256));
  const short = doc("bool", Array(1000).fill(true), [1001]);
  const other = doc("int8", Array(1000).fill(-128));
  other.root.type = "probe:other";
  for (const input of [bad, short, other]) {
    expect(() => measure(input, registry)).toThrow(expect.objectContaining({ code: "E_INPUT" }));
  }
});

test("the size includes every dense element with the declared byte width", () => {
  for (const [dtype, sample, width] of [
    ["bool", false, 1], ["int8", -128, 1], ["uint8", 255, 1],
    ["int16", -32768, 2], ["uint16", 65535, 2], ["int32", -2147483648, 4],
    ["uint32", 4294967295, 4], ["float32", 0.00012345, 4], ["float64", Math.PI, 8],
  ] as const) {
    const matrix = doc(dtype, Array(1024).fill(sample), [16, 8, 8]);
    expect(measure(matrix, registry).arrays, dtype).toBe(1024 * width);
  }
});

test("a nested prop includes unaligned mask tails and repeated vectors separately", () => {
  const parent = doc("int8", Array(1025).fill(-8));
  const child = doc("uint16", Array(512).fill(5376));
  const root = { ...parent.root, children: [child.root, child.root] };
  const kinds = { sample: { ...registry.probe.kinds.sample, children: ["probe:sample"] } };
  const vocabulary = { probe: { name: "probe", kinds } };
  Object.assign(root.props.vector, { mask: Array(1025).fill(true) });
  expect(measure({ ...parent, root }, vocabulary).arrays).toBe(1025 + 129 + 2 * 1024);
});

test("a large array without savings must still respect maxInlineBytes", () => {
  const model = doc("float64", Array(524288).fill(0));
  expect(measure(model, registry).arrays).toBe(524288 * 8);
});

test("packing rejects a surrogate split across two string values", () => {
  const model = doc("string", ["a".repeat(1100000), "\ud800", "\udc00"]);
  expect(() => measure(model, registry)).toThrow(expect.objectContaining({ code: "E_INPUT" }));
});

import { expect, test } from "bun:test";
import { readModel } from "../../../src/model/reader.ts";
import { writeModelJson } from "../../../src/model/json.ts";
import { account, scan } from "./audit.ts";
import { documents } from "./documents.ts";
import { decode, encode } from "./mapping.ts";
import { measure } from "./measure.ts";

const tikz = (source: string) => documents.tikz(new TextEncoder().encode(source));

test("TikZ groups preserve escape sequences and offsets across comments", () => {
  expect(tikz("\\node{a{b}\\%}%x\n\\draw z;")).toHaveProperty("tokens", [
    { offset: 0, command: "node" },
    { offset: 5, group: [
      { offset: 6, text: "a" },
      { offset: 7, group: [{ offset: 8, text: "b" }] },
      { offset: 10, command: "%" },
    ] },
    { offset: 16, command: "draw" },
    { offset: 22, text: "z;" },
  ]);
  expect(() => tikz("}")).toThrow("unexpected TeX group end");
  expect(() => tikz("{a{b}")).toThrow("unclosed TeX group");
});

test("the wire representation keeps the sign and width of isolated integers", () => {
  const input = [-(1n << 63n), (1n << 64n) - 1n];
  const { doc, registry } = encode("csv", 40, input);
  const text = writeModelJson(doc);
  expect(doc.root.children).toHaveProperty("0.props.value.dtype", "int64");
  expect(doc.root.children).toHaveProperty("1.props.value.dtype", "uint64");
  expect(decode(readModel(text, {}, registry).model.root)).toStrictEqual(input);
  expect(() => measure(doc, registry)).not.toThrow();
  expect(measure(doc, registry)).toEqual({ json: Buffer.byteLength(text), arrays: 0 });
});

test("matrix and column reconstruction retains row boundaries, missing values and signed zero", () => {
  const rows = Array.from({ length: 8 }, (_, line) => ({ line, fields: ["x" + line, "β"] }));
  const native = [rows, [[1, 2, 3], [4, 5, 6]], [null, undefined], new Float64Array([-0, Infinity])];
  const { doc, registry } = encode("csv", 180, native);
  expect(doc.root.children).toHaveProperty("0.type", "fitcsv:columns");
  expect(doc.root.children).toHaveProperty("1.props.values.shape", [2, 3]);
  expect(doc.root.children).toHaveProperty("3.props.values.values", ["-0", "Infinity"]);
  const parsed = readModel(writeModelJson(doc), {}, registry);
  expect(decode(parsed.model.root)).toStrictEqual(native);
});

test("the walk counts map keys and repeated leaves including a set", () => {
  const native = new Map([["field", new Set([false, true])]]);
  expect(account(native, native).leaves).toBe(3);
  expect(account([1, 1], [1, 1]).leaves).toBe(2);
  expect(() => account([1, 1], [1])).toThrow("missing");
  expect(() => account([1], [1, 1])).toThrow("extra");
  expect(() => account([], [])).toThrow("missing");
  expect(() => account([-0], [0])).toThrow("changed");
});

test("the audit rejects hidden references, skipped data and unregistered fields", () => {
  function checked(value: unknown) {
    const { doc, registry } = encode("csv", 80, value);
    return readModel(writeModelJson(doc), {}, registry);
  }
  expect(() => scan(checked([["#root", "x"]]))).toThrow("hidden reference");
  const data = checked([1, 2]);
  const baseline = scan(data);
  expect(baseline).toContain("f066");
  data.model.losses = [{}];
  expect(() => scan(data)).toThrow("unreviewed loss");
  delete data.model.losses;
  data.model.root.type = "core:opaque";
  expect(() => scan(data)).toThrow("opaque source");
  const altered = checked([1, 2]);
  altered.model.root.extra = "test";
  expect(() => scan(altered)).toThrow("outside manifest");
});

test("packing validates offsets, mask tails and bool values", () => {
  const { doc, registry } = encode("csv", 1000, ["µ".repeat(530000), ""]);
  expect(() => measure(doc, registry)).not.toThrow();
  const mask = encode("csv", 1000, Array(1025).fill(true));
  const vector = mask.doc.root.props!.values as Record<string, unknown>;
  vector.mask = Array(1025).fill(true);
  expect(() => measure(mask.doc, mask.registry)).not.toThrow();
  vector.values = Array(1025).fill(1);
  expect(() => measure(mask.doc, mask.registry)).toThrow(/expected boolean/);
});

test("a text probe must pass the P1 reader before it counts", () => {
  const { doc, registry } = encode("csv", 50, ["sample"]);
  doc.root.type = "fitcsv:unknown";
  expect(() => measure(doc, registry)).toThrow(/unknown kind/);
});

import { expect, test } from "bun:test";
import { parseModelJson, writeModelJson } from "../../src/model/json.ts";
import { equal, equalDerived, numberValue, readNumber } from "../../src/model/numbers.ts";
import { axisName, IdScope, makeId, validFixedName, validId, validOpenName, validPrefix, validVersion } from "../../src/model/names.ts";
import { runVectors } from "../model/json-vectors.ts";

test("the portable JSON, id and float vectors", () => {
  expect(runVectors).not.toThrow();
});

test("the scanner checks decoded keys and the line of the second key", () => {
  expect(() => parseModelJson('{"a":{},\n"b":1,\n"\\u0061":3}')).toThrow(expect.objectContaining({ code: "E_INPUT", line: 3 }));
  expect(parseModelJson('{"a":{"a":0},"\\u00e9":1,"e\\u0301":2}')).toEqual({ a: { a: 0 }, é: 1, "e\u0301": 2 });
  expect(parseModelJson('"\\ud83d\ude00"')).toBe("😀");
  expect(parseModelJson('"\ud83d\\ude00"')).toBe("😀");
  expect(parseModelJson('"\\b\\t\\n\\r\\f\\/\\\\\\""')).toBe('\b\t\n\r\f/\\"');
  expect(parseModelJson('"\\u0000"')).toBe("\0");
  expect(parseModelJson(new TextEncoder().encode('"é"'))).toBe("é");
  for (const source of [new Uint8Array([34, 0xff, 34]), new TextEncoder().encode("\uFEFF{}"), "\uFEFF{}", '"\\uD800"', '"\udfff"', '"\\uD800a"', '"a\u0001"']) {
    expect(() => parseModelJson(source)).toThrow(expect.objectContaining({ code: "E_INPUT" }));
  }
});

test("the scanner counts values, depth and UTF-8 bytes before the parse", () => {
  const source = '{"a":[0,"\\u00e9",null,false,true]}';
  expect(() => parseModelJson(source, { maxJsonValues: 7, maxStringBytes: 2, maxModelBytes: source.length })).not.toThrow();
  expect(parseModelJson(source, { maxJsonValues: 7, maxStringBytes: 2, maxModelBytes: source.length })).toEqual(JSON.parse(source));
  for (const limits of [{ maxJsonValues: 6 }, { maxModelBytes: source.length - 1 }, { maxStringBytes: 1 }]) {
    expect(() => parseModelJson(source, limits)).toThrow(expect.objectContaining({ code: "E_LIMIT", limit: Object.keys(limits)[0] }));
  }
  expect(() => parseModelJson('{"😀":1}', { maxStringBytes: 3 })).toThrow(expect.objectContaining({ code: "E_LIMIT" }));
  expect(() => parseModelJson('["😀"]', { maxStringBytes: 3 })).toThrow(expect.objectContaining({ code: "E_LIMIT", limit: "maxStringBytes" }));
  const deep = "[".repeat(32768) + "]".repeat(32768);
  expect(writeModelJson(parseModelJson(deep))).toBe(deep);
  expect(equal(parseModelJson(deep), parseModelJson(deep))).toBe(true);
  expect(() => parseModelJson("[" + deep + "]")).toThrow(expect.objectContaining({ code: "E_LIMIT", limit: "maxJsonDepth" }));
});

test("canonical JSON keeps hostile keys, UTF-16 sort order and array order", () => {
  const text = '{"\\ue000":1,"😀":true,"__proto__":2,"a":[null,1e+21]}';
  const value = parseModelJson(text);
  expect(writeModelJson(value)).toBe('{"__proto__":2,"a":[null,1e+21],"😀":true,"\ue000":1}');
  expect(equal(parseModelJson(writeModelJson(value, true)), value)).toBe(true);
  expect(equal({ x: 1, y: 2 }, { y: 2, x: 1 })).toBe(true);
  expect(equal({ a: 1 }, { b: 1 })).toBe(false);
  expect(equal([1, 2], [2, 1])).toBe(false);
  expect(equal([], {})).toBe(false);
  const cycle: unknown[] = [];
  cycle.push(cycle);
  for (const bad of [Infinity, NaN, -0, "\ud800", 1n, undefined, cycle]) expect(() => writeModelJson(bad)).toThrow();
});

test("numeric limits, special text and sign", () => {
  for (const type of ["int8", "uint8", "int16", "uint16", "int32", "uint32", "int64", "uint64"] as const) {
    const signed = !type.startsWith("u");
    const bits = BigInt(type.match(/\d+/)![0]);
    const size = 1n << bits;
    const low = signed ? -size / 2n : 0n;
    const high = low + size - 1n;
    const wire = (n: bigint) => bits === 64n ? String(n) : Number(n);
    for (const n of [low, high]) expect(() => readNumber(type, wire(n))).not.toThrow();
    for (const n of [low, high]) expect(numberValue(type, readNumber(type, wire(n)))).toBe(wire(n));
    for (const n of [low - 1n, high + 1n]) expect(() => readNumber(type, wire(n))).toThrow();
  }
  for (const value of [1, "01", "+1", "-0", "-01", "", "1.0"]) expect(() => readNumber("int64", value)).toThrow();
  for (const value of ["1", 1.1, -0, Infinity, NaN]) expect(() => readNumber("int16", value)).toThrow();
  for (const type of ["float32", "float64"] as const) {
    for (const text of ["NaN", "Infinity", "-Infinity", "-0"]) expect(numberValue(type, readNumber(type, text))).toBe(text);
    for (const value of ["1.1", -0, Infinity, NaN]) expect(() => readNumber(type, value)).toThrow();
  }
  expect(equal(0, -0)).toBe(false);
  expect(equal(NaN, NaN)).toBe(true);
  expect(equalDerived(0, 8 * 2 ** -40, 8)).toBe(true);
  expect(equalDerived(0, 9 * 2 ** -40, 8)).toBe(false);
  expect(equalDerived(0, Infinity, 8)).toBe(false);
});

test("the name grammar keeps source keys separate from fixed names", () => {
  for (const name of ["__proto__", "constructor", "prototype"]) {
    expect(validFixedName(name)).toBe(false);
    expect(validId(name)).toBe(false);
    expect(validOpenName(name)).toBe(true);
    expect(axisName(name)).toBe("axis:" + name);
  }
  expect(validId("a".repeat(1024))).toBe(true);
  expect(validId("a".repeat(1025))).toBe(false);
  expect(validId("é")).toBe(false);
  expect(validPrefix("a" + "0".repeat(31))).toBe(true);
  for (const name of ["A", "0a", "a_", "a".repeat(33), "constructor"]) expect(validPrefix(name)).toBe(false);
  expect(validVersion("0.123456")).toBe(true);
  for (const name of ["01.1", "1.01", "1.2.3", "1.1234567", "1x1"]) expect(validVersion(name)).toBe(false);
  expect(validOpenName("😀".repeat(256))).toBe(true);
  for (const name of ["a".repeat(257), "x\u0080", "\u202e", "\u2069", "\ud800", "a\n"]) expect(validOpenName(name)).toBe(false);
  expect(axisName("xyz")).toBe("xyz");
  expect(axisName("a/b#é")).toBe("axis:a%2Fb%23%C3%A9");
});

test("id allocation honours written ids, hidden parents and replacement levels", () => {
  const parts = { parentId: "#root", kind: "test:edge", index: 0 };
  const scope = new IdScope(["test.edge#0", "test.edge#0~1"]);
  const parentId = scope.allocate(parts);
  expect(parentId).toBe("test.edge#0~2");
  expect(scope.allocate({ ...parts, parentId })).toBe("test.edge#0~2/test.edge#0");
  const level = { ...parts, parentId: "a", level: 1 };
  const old = scope.allocate(level);
  scope.release([old]);
  expect(scope.allocate(level)).toBe("a/core.level#1");
  const copy = { ...parts, parentId: "a/core.level#1/use", key: "x", kind: "test:node", keySpace: true, copy: true };
  for (let i = 0; i < 1000; i++) expect(scope.allocate(copy)).toBe("a/core.level#1/use/test.node:x" + (i ? "~" + i : ""));
  const long = { ...parts, key: "s".repeat(1014) };
  const full = makeId(long);
  expect(full.length).toBe(1024);
  const hashed = new IdScope([full]).allocate(long);
  expect(hashed).toMatch(/^h:[a-f0-9]{32}$/);
  expect(new IdScope([full, hashed]).allocate(long)).not.toBe(hashed);
  expect(() => new IdScope(["x", "x"])).toThrow();
  expect(() => new IdScope(["#root"])).toThrow();
});

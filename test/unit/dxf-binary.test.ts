import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { binaryGroups } from "../../src/dxf/binary.ts";
import { readDxf } from "../../src/dxf/reader.ts";

const load = (name: string) => readFileSync(new URL(`../corpus/dxf-binary/${name}.dxf`, import.meta.url));
const start = load("r2007").subarray(0, 32);
const field = (code: number, data: number[]) => Buffer.concat([start, Buffer.from([code & 255, code >> 8, ...data])]);
const read = (file: Uint8Array) => {
  const next = binaryGroups(file, 2);
  expect(next()).toMatchObject({ code: 0, value: "SECTION", line: 22 });
  return next();
};

test("DXF binary groups keep signed values, doubles, booleans, text and chunks", () => {
  const cases: [number, number[], string][] = [
    [5, [65, 0], "A"], [40, [0, 0, 0, 0, 0, 0, 4, 192], "-2.5"],
    [70, [254, 255], "-2"], [90, [255, 255, 255, 255], "-1"],
    [160, [1, 0, 0, 0, 0, 0, 32, 0], "9007199254740993"],
    [290, [1], "1"], [310, [2, 0, 255], "00FF"], [1004, [1, 10], "0A"],
    [1071, [1, 2, 0, 0], "513"], [280, [12, 0], "12"],
  ];
  for (const [code, bytes, value] of cases) {
    const source = field(code, bytes);
    expect(read(source)).toEqual({ code, value, line: 32 });
    for (let i = 33; i < source.length; i++) expect(() => read(source.subarray(0, i))).toThrow(/byte/);
  }
});
test("DXF rejects an invalid signature, code, flag, number or string", () => {
  expect(() => read(new Uint8Array(22))).toThrow(/byte 0/);
  expect(() => read(field(290, [2]))).toThrow(/byte 34/);
  expect(() => read(field(10, Array(8).fill(255)))).toThrow(/byte 34/);
  expect(() => read(field(1, Array(16385).fill(65)))).toThrow(/limit/);
  for (const file of ["missing-nul", "short-double", "bad-code"]) expect(() => readDxf(load(file))).toThrow(/byte/);
  const next = binaryGroups(load("r12"), 1);
  next();
  expect(() => next()).toThrow(/limit/);
});
test("DXF reads both releases and rejects a cut at each byte", () => {
  for (const file of ["r12", "r2007"]) {
    const source = load(file);
    expect(readDxf(source).entities[0]).toMatchObject({ kind: "LINE", x1: -4.25, y2: 3.5 });
    for (let i = 0; i < source.length; i++) expect(() => readDxf(source.subarray(0, i))).toThrow(/byte/);
  }
});

test("DXF text follows the version and the declared length limit", () => {
  for (const [version, data] of [["AC1018", [233]], ["AC1021", [195, 169]]] as const) {
    const bytes = Buffer.concat([start, Buffer.from([9, 0]), Buffer.from("$ACADVER\0"),
      Buffer.from([1, 0]), Buffer.from(version + "\0"), Buffer.from([1, 0, ...data, 0])]);
    const next = binaryGroups(bytes, 4);
    next();
    next();
    next();
    expect(next()?.value).toBe("é");
  }
  expect(() => read(field(1, [...Array(16384).fill(65), 0]))).not.toThrow();
  expect(read(field(1, [...Array(16384).fill(65), 0]))?.value.length).toBe(16384);
  expect(() => read(field(1, [255, 0]))).toThrow(/encoding/);
});

test("a comment consumes one group and gives no field in either code width", () => {
  expect(read(field(999, [65, 0]))).toBeUndefined();
  for (const release of ["r12", "r2007"]) {
    const next = binaryGroups(load(release), 17);
    const codes: number[] = [];
    expect(() => {
      for (let group = next(); group; group = next()) codes.push(group.code);
    }).not.toThrow();
    expect(codes).toEqual([0, 2, 9, 1, 0, 0, 2, 0, 8, 62, 10, 20, 11, 21, 0, 0]);
  }
});

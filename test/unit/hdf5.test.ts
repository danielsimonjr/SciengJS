import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { readHdf5 } from "../../src/hdf5/reader.ts";

const load = (file: string) => readFileSync(new URL(`../corpus/hdf5/${file}`, import.meta.url));
for (const version of [0, 2, 3]) {
  test(`HDF5 v${version} has nested contiguous, compact and compressed data`, () => {
    const file = readHdf5(load(`v${version}.h5`));
    expect(file.version).toBe(version);
    const variable = (name: string) => file.variables.find(v => v.name === "scan/" + name)!;
    expect(variable("line").units).toBe("s");
    expect([0, 1, 2].map(variable("line").value)).toEqual([1, 4, -2]);
    for (const name of ["image", "small"]) {
      expect(variable(name).shape).toEqual([3, 4]);
      expect(Array.from({length: 12}, (_, i) => variable(name).value(i))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    }
  });
}
test("netCDF-4 dimension scales name the axes of the variable", () => {
  const file = readHdf5(load("example.nc"));
  expect(file.variables.map(v => v.name)).toEqual(["temperature"]);
  const variable = file.variables[0];
  expect(variable.dimensions).toEqual(["row", "column"]);
  expect(variable.units).toBe("K");
  expect(variable.value(11)).toBe(11);
});
test("HDF5 rejects cycles, external links, unknown filters and over-budget chunks", () => {
  expect(() => readHdf5(load("cycle.h5"))).toThrow(/object cycle/);
  expect(() => readHdf5(load("external.h5"))).toThrow(/link/);
  expect(() => readHdf5(load("filter.h5"))).toThrow(/filter/);
  expect(() => readHdf5(load("v2.h5"), 0)).toThrow(/limit/);
});
test("HDF5 validates the signature, superblock, addresses and file size", () => {
  const source = load("v3.h5");
  for (const i of [0, 7, 8, 14, 22, 44, 89, source.length - 1]) expect(() => readHdf5(source.subarray(0, i))).toThrow(/HDF5/);
  for (const p of [0, 8, 9, 12, 36, 48]) {
    const bytes = Buffer.from(source);
    bytes[p] = 255;
    expect(() => readHdf5(bytes)).toThrow(/HDF5/);
  }
});

test("HDF5 reads the version 1 superblock and both fixed and single chunk addresses", () => {
  const file = readHdf5(load("v1.h5"));
  expect(file.version).toBe(1);
  expect(file.variables[0].value(7)).toBe(7);
  for (const variable of readHdf5(load("single.h5")).variables) {
    expect(variable.value(0)).toBe(0);
    expect(variable.value(10)).toBe(10);
    expect(() => variable.value(12)).toThrow(/index/);
  }
});

test("HDF5 checks the compressed payload, record offsets and fixed array index", () => {
  const bytes = load("v3.h5");
  const header = bytes.indexOf("FAHD");
  const index = bytes.indexOf("FADB");
  const data = Number(bytes.readBigUInt64LE(index + 14));
  for (const offset of [header, index, index + 6, data]) {
    const bad = Buffer.from(bytes);
    bad[offset] ^= 255;
    expect(() => readHdf5(bad)).toThrow(/HDF5/);
  }
  const legacy = load("v0.h5");
  const tree = legacy.indexOf("TREE");
  legacy[tree + 5] = 1;
  legacy.writeBigUInt64LE(BigInt(tree), tree + 32);
  expect(() => readHdf5(legacy)).toThrow(/cycle/);
});

test("the chunk reader charges all chunks to the same budget", () => {
  const source = load("v2.h5");
  expect(() => readHdf5(source, 15 / 1048576)).toThrow(/limit/);
});

test("the superblock cannot claim more bytes than the file contains", () => {
  const source = load("v2.h5");
  source.writeBigUInt64LE(BigInt(source.length + 1), 28);
  expect(() => readHdf5(source)).toThrow(/file length/);
});

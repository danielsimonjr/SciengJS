import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { readCdf, readValues } from "../../src/cdf/index.ts";
import { expandCdf } from "../../src/cdf/compression.ts";
import { widenFile } from "../../src/cdf/legacy.ts";

const fixture = (name: string) => new Uint8Array(readFileSync(new URL("../corpus/cdf/nasa/" + name + ".cdf", import.meta.url)));
const expected = Array.from({ length: 2048 }, (_, i) => i % 11 === 0 ? i % 29 : 0);

for (const version of [3, 2]) {
  for (const mode of ["var-none", "var-gzip", "var-rle", "var-huff", "var-ahuff", "file-gzip", "file-rle", "file-huff", "file-ahuff"]) {
    const name = "v" + version + "-" + mode;
    test("NASA CDF 3.9.2 " + name, () => {
      const bytes = fixture(name);
      const read = () => {
        const file = readCdf(bytes);
        const data = file.variables[0]!;
        expect(file.version).toBe(version);
        expect(file.attributes[0]?.name).toBe("TITLE");
        expect(data.name).toBe("density");
        expect(data.segments[0]?.compressed).toBe(mode.startsWith("var-") && mode !== "var-none");
        expect(data.attributes[0]?.value).toBe("count");
        return readValues(bytes, file, data);
      };
      expect(read).not.toThrow();
      expect([...read().values.numbers]).toEqual(expected);
    });
  }
}

test("adaptive Huffman rebuilds the tree at the weight limit", () => {
  const bytes = fixture("rebuild");
  const read = () => {
    const file = readCdf(bytes);
    return readValues(bytes, file, file.variables[0]!);
  };
  expect(read).not.toThrow();
  expect([...read().values.numbers]).toEqual(Array.from({ length: 20000 }, (_, i) => i % 19));
});

test("compression rejects truncated data and bounds each output", () => {
  const run = Uint8Array.of(0, 3);
  expect([...expandCdf(run, "rle", 4)]).toEqual([0, 0, 0, 0]);
  for (const size of [0, 3, 5]) expect(() => expandCdf(run, "rle", size)).toThrow(/invalid/);
  for (const method of ["rle", "gzip", "huffman", "adaptive-huffman"]) {
    expect(() => expandCdf(Uint8Array.of(0), method, 4)).toThrow(/invalid/);
    expect(() => expandCdf(run, method, 67108865)).toThrow(/64 MiB/);
  }
  const bytes = fixture("v3-file-gzip");
  new DataView(bytes.buffer).setBigUint64(28, 67108865n);
  expect(() => readCdf(bytes)).toThrow(/64 MiB/);
});

test("version 2 checks record lengths, pointers and counts before widening", () => {
  expect(() => widenFile(fixture("v2-var-none"), 1)).toThrow(/limit/);
  for (const [at, value] of [[8, 47], [16, 11], [20, 1], [8, 99999999]] as const) {
    const bytes = fixture("v2-var-none");
    new DataView(bytes.buffer).setInt32(at, value);
    expect(() => readCdf(bytes)).toThrow(/layout/);
  }
});

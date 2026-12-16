/**
 * The ZIP module of the mesh stage (design sections "CAD" and "USD output"): stored entries, the CRC-32, the fixed date
 * and the alignment of the data. A second ZIP reader (fflate, which three ships) opens each archive.
 */
import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
// @ts-expect-error: three ships fflate as plain JavaScript with no types.
import { gzipSync, unzipSync } from "three/examples/jsm/libs/fflate.module.js";
import { write3mf } from "../../src/mesh/threemf.ts";
import { crc32, writeStoredZip } from "../../src/mesh/zip.ts";

const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);

/** The local headers of an archive, read from the central directory. */
function entriesOf(bytes: Uint8Array): { name: string; local: number; data: number; extra: number; size: number; crc: number }[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = bytes.byteLength - 22;
  expect(view.getUint32(eocd, true)).toBe(0x06054b50);
  let central = view.getUint32(eocd + 16, true);
  const out = [];
  for (let n = 0; n < view.getUint16(eocd + 10, true); n++) {
    expect(view.getUint32(central, true)).toBe(0x02014b50);
    const nameLength = view.getUint16(central + 28, true);
    const local = view.getUint32(central + 42, true);
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    expect(view.getUint16(local + 26, true)).toBe(nameLength);
    expect(view.getUint32(local + 14, true)).toBe(view.getUint32(central + 16, true));
    const extra = view.getUint16(local + 28, true);
    out.push({
      name: new TextDecoder().decode(bytes.subarray(central + 46, central + 46 + nameLength)),
      local,
      data: local + 30 + nameLength + extra,
      extra,
      size: view.getUint32(central + 20, true),
      crc: view.getUint32(central + 16, true),
    });
    central += 46 + nameLength + view.getUint16(central + 30, true);
  }
  expect(central).toBe(eocd);
  return out;
}

describe("the CRC-32", () => {
  test("the values of the known texts", () => {
    expect(crc32(new Uint8Array(0))).toBe(0);
    expect(crc32(bytesOf("123456789"))).toBe(0xcbf43926);
    expect(crc32(bytesOf("The quick brown fox jumps over the lazy dog"))).toBe(0x414fa339);
  });

  test("the value agrees with a second implementation for each byte value", () => {
    const data = Uint8Array.from({ length: 1024 }, (_, n) => (n * 7 + (n >> 3)) & 0xff);
    const gz = gzipSync(data) as Uint8Array;
    expect(crc32(data)).toBe(new DataView(gz.buffer, gz.byteOffset, gz.byteLength).getUint32(gz.byteLength - 8, true));
  });
});

describe("a stored archive with no alignment", () => {
  const entries = [
    { name: "a.txt", data: bytesOf("first") },
    { name: "dir/b.bin", data: new Uint8Array([0, 255, 1, 254]) },
    { name: "empty", data: new Uint8Array(0) },
  ];
  const bytes = writeStoredZip(entries);

  test("a second reader gives the entries, in order", () => {
    const files = unzipSync(bytes) as Record<string, Uint8Array>;
    expect(Object.keys(files)).toEqual(["a.txt", "dir/b.bin", "empty"]);
    for (const entry of entries) expect([...files[entry.name]!]).toEqual([...entry.data]);
  });

  test("the entries follow one another with no extra field", () => {
    const read = entriesOf(bytes);
    expect(read.map((e) => [e.name, e.local, e.data, e.extra, e.size])).toEqual([
      ["a.txt", 0, 35, 0, 5],
      ["dir/b.bin", 40, 79, 0, 4],
      ["empty", 83, 118, 0, 0],
    ]);
    expect(read.map((e) => e.crc)).toEqual(entries.map((e) => crc32(e.data)));
    expect(bytes.byteLength).toBe(118 + (46 + 5) + (46 + 9) + (46 + 5) + 22);
  });

  test("each header has the version 20, no flag, the stored method and the fixed date", () => {
    const view = new DataView(bytes.buffer);
    const u16 = (at: number, count: number): number[] => Array.from({ length: count }, (_, n) => view.getUint16(at + 2 * n, true));
    for (const local of [0, 40, 83]) expect(u16(local + 4, 5)).toEqual([20, 0, 0, 0, 0x21]);
    const central = view.getUint32(bytes.byteLength - 22 + 16, true);
    expect(central).toBe(118);
    for (const at of [central, central + 51, central + 106]) expect(u16(at + 4, 6)).toEqual([20, 20, 0, 0, 0, 0x21]);
    expect(u16(bytes.byteLength - 22 + 4, 4)).toEqual([0, 0, 3, 3]);
    expect(view.getUint16(bytes.byteLength - 2, true)).toBe(0);
    expect(view.getUint32(bytes.byteLength - 22 + 12, true)).toBe(51 + 55 + 51);
  });

  test("the 3mf writer gives the bytes that it gave before the shared module", () => {
    const mesh = {
      name: "part",
      positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]),
      normals: undefined,
      indices: new Uint32Array([0, 2, 1, 0, 1, 3, 1, 2, 3, 0, 3, 2]),
      faces: [{ first: 0, last: 1, color: [1, 0, 0] as [number, number, number], name: "red" }],
    };
    const out = write3mf([mesh]);
    expect(out.byteLength).toBe(1678);
    expect(createHash("sha256").update(out).digest("hex")).toBe("5ef8d0a9cb567831ea6ef89e29a30c89347b1e51daa5ec7649e9f29c4be9a837");
  });

  test("an archive with no entry is the end record only", () => {
    const empty = writeStoredZip([]);
    expect(empty.byteLength).toBe(22);
    expect(new DataView(empty.buffer).getUint32(0, true)).toBe(0x06054b50);
  });
});

describe("a stored archive with the data at a multiple of 64 bytes", () => {
  test("the data of each entry starts at a multiple of 64 bytes, for each name length", () => {
    for (let length = 1; length <= 70; length++) {
      const entries = [
        { name: "n".repeat(length), data: bytesOf("x".repeat(length * 3)) },
        { name: "second.bin", data: new Uint8Array(length) },
        { name: "third", data: bytesOf("end") },
      ];
      const bytes = writeStoredZip(entries, 64);
      const read = entriesOf(bytes);
      expect(read.map((e) => e.data % 64)).toEqual([0, 0, 0]);
      const files = unzipSync(bytes) as Record<string, Uint8Array>;
      for (const entry of entries) expect([...files[entry.name]!]).toEqual([...entry.data]);
      for (const [n, e] of read.entries()) expect([...bytes.subarray(e.data, e.data + e.size)]).toEqual([...entries[n]!.data]);
    }
  });

  test("the extra field is the smallest that holds its four header bytes", () => {
    const extraOf = (nameLength: number): number => entriesOf(writeStoredZip([{ name: "n".repeat(nameLength), data: bytesOf("x") }], 64))[0]!.extra;
    // 30 header bytes and the name: 34 bytes need no padding, 33 bytes need 1 byte, which is too small for a field.
    expect(extraOf(34)).toBe(0);
    expect(extraOf(33)).toBe(65);
    expect(extraOf(32)).toBe(66);
    expect(extraOf(31)).toBe(67);
    expect(extraOf(30)).toBe(4);
    expect(extraOf(10)).toBe(24);
    expect(extraOf(35)).toBe(63);
    // A field of four bytes is its header only: the ID and the length 0.
    const four = writeStoredZip([{ name: "n".repeat(30), data: bytesOf("x") }], 64);
    expect([...four.subarray(60, 65)]).toEqual([0x86, 0x19, 0, 0, 0x78]);
  });

  test("the extra field has the header ID 0x1986, its length and zero bytes", () => {
    const bytes = writeStoredZip([{ name: "ab", data: bytesOf("x") }], 64);
    const view = new DataView(bytes.buffer);
    expect(view.getUint16(28, true)).toBe(32);
    expect(view.getUint16(32, true)).toBe(0x1986);
    expect(view.getUint16(34, true)).toBe(28);
    expect([...bytes.subarray(36, 64)]).toEqual(Array(28).fill(0));
    expect(bytes[64]).toBe(0x78);
  });

  test("the central header has no extra field, and the second entry starts after the data of the first", () => {
    const bytes = writeStoredZip([{ name: "ab", data: bytesOf("xyz") }, { name: "cd", data: bytesOf("w") }], 64);
    const view = new DataView(bytes.buffer);
    const read = entriesOf(bytes);
    expect(read.map((e) => [e.local, e.data])).toEqual([[0, 64], [67, 128]]);
    const central = view.getUint32(bytes.byteLength - 22 + 16, true);
    expect(central).toBe(129);
    expect(view.getUint16(central + 30, true)).toBe(0);
    expect(view.getUint32(bytes.byteLength - 22 + 12, true)).toBe(2 * 48);
  });
});

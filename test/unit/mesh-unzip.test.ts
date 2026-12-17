/**
 * The ZIP reader of the mesh stage (design section "OBJ and 3MF"): the end record, the central directory, the limits,
 * the names, the two methods, the data descriptor, and the size and CRC-32 checks. The archives come from the builder
 * of test/support/zip-files.ts and from the ZIP writer of the engine.
 */
import { describe, expect, test } from "bun:test";
import { deflateRawSync } from "node:zlib";
import { ZIP_LIMITS, readZipDirectory, readZipEntry, type ZipDirectory } from "../../src/mesh/unzip.ts";
import { writeStoredZip } from "../../src/mesh/zip.ts";
import { rejection, returned } from "../support/rejections.ts";
import { extraField, zipCrc, zipFile, type ZipFileOptions, type ZipPart } from "../support/zip-files.ts";

const text = (value: string): Uint8Array => new TextEncoder().encode(value);
const HELLO = text("hello, hello, hello, hello, hello, hello, hello, hello");
const PARTS: ZipPart[] = [
  { name: "a.txt", data: HELLO },
  { name: "dir/b.bin", data: Uint8Array.from([0, 1, 2, 255]), method: 8 },
];
const fault = (fn: () => unknown): string => {
  const err = rejection(fn);
  expect(err.line).toBeUndefined();
  return `${err.code}: ${err.message}`;
};
const directoryFault = (parts: readonly ZipPart[], options?: ZipFileOptions, limits = ZIP_LIMITS): string => fault(() => readZipDirectory(zipFile(parts, options), limits));
/** Reads a directory that the reader must accept. A throw fails as an assertion. */
const dir = (bytes: Uint8Array, limits = ZIP_LIMITS): ZipDirectory => returned(() => readZipDirectory(bytes, limits))!;
/** Reads an entry that the reader must accept. A throw fails as an assertion. */
const entry = (bytes: Uint8Array, directory: ZipDirectory, name: string, maxBytes: number): Uint8Array => returned(() => readZipEntry(bytes, directory, name, maxBytes))!;
/** Reads the one part of an archive. */
const one = (part: ZipPart, maxBytes = 1000): Uint8Array => {
  const bytes = zipFile([part]);
  return entry(bytes, dir(bytes), part.name, maxBytes);
};
const entryFault = (part: ZipPart, maxBytes = 1000): string => {
  const bytes = zipFile([part]);
  return fault(() => readZipEntry(bytes, readZipDirectory(bytes), part.name, maxBytes));
};

describe("the central directory of a ZIP archive", () => {
  test("gives each entry with its method, sizes, CRC-32 and offset", () => {
    const bytes = zipFile(PARTS);
    const directory = dir(bytes);
    expect([...directory.entries.keys()]).toEqual(["a.txt", "dir/b.bin"]);
    const deflated = deflateRawSync(Uint8Array.from([0, 1, 2, 255])).length;
    expect(directory.entries.get("a.txt")).toEqual({ name: "a.txt", method: 0, flags: 0, crc: zipCrc(HELLO), compressedSize: HELLO.length, size: HELLO.length, offset: 0, dataOffset: 30 + 5 });
    expect(directory.entries.get("dir/b.bin")).toEqual({ name: "dir/b.bin", method: 8, flags: 0, crc: zipCrc(Uint8Array.from([0, 1, 2, 255])), compressedSize: deflated, size: 4, offset: 30 + 5 + HELLO.length, dataOffset: 30 + 5 + HELLO.length + 30 + 9 });
    expect(directory.directoryOffset).toBe(30 + 5 + HELLO.length + 30 + 9 + deflated);
  });

  test("an archive of the ZIP writer of the engine is read back", () => {
    const bytes = writeStoredZip([{ name: "model.usda", data: HELLO }, { name: "x/y", data: new Uint8Array(0) }], 64);
    const directory = dir(bytes);
    expect([...entry(bytes, directory, "model.usda", 100)]).toEqual([...HELLO]);
    expect(entry(bytes, directory, "x/y", 0).length).toBe(0);
  });

  test("an archive with no entry rejects", () => {
    expect(directoryFault([])).toBe("E_INPUT: the ZIP archive has no entry");
  });

  test("the limits are 1024 entries, 512 bytes of a name and 1 GiB of declared data", () => {
    expect(ZIP_LIMITS).toEqual({ maxEntries: 1024, maxNameBytes: 512, maxTotalBytes: 1073741824 });
  });

  test("a view into a larger buffer is read from its own start", () => {
    const bytes = zipFile(PARTS);
    const buffer = new Uint8Array(bytes.length + 20);
    buffer.set(bytes, 7);
    const view = buffer.subarray(7, 7 + bytes.length);
    expect([...entry(view, dir(view), "dir/b.bin", 4)]).toEqual([0, 1, 2, 255]);
  });
});

describe("the end record of a ZIP archive", () => {
  test("a file shorter than the record rejects", () => {
    expect(fault(() => readZipDirectory(new Uint8Array(21)))).toBe("E_INPUT: the ZIP archive has 21 bytes; an archive has 22 bytes or more");
    // A record of 22 bytes is read: the archive has no entry.
    expect(directoryFault([])).toBe("E_INPUT: the ZIP archive has no entry");
  });

  test("a file with no end record rejects", () => {
    expect(fault(() => readZipDirectory(new Uint8Array(22)))).toBe("E_INPUT: the ZIP archive has no end record in its last 65557 bytes");
    expect(fault(() => readZipDirectory(text("solid box\n".repeat(10))))).toContain("has no end record");
  });

  test("the comment of the record must end at the end of the file", () => {
    const comment = text("a comment");
    expect(dir(zipFile(PARTS, { comment })).entries.size).toBe(2);
    expect(directoryFault(PARTS, { comment, commentLength: 8 })).toContain("has no end record");
    expect(directoryFault(PARTS, { comment, commentLength: 10 })).toContain("has no end record");
    expect(directoryFault(PARTS, { after: Uint8Array.from([0]) })).toContain("has no end record");
  });

  test("the search reads the last 65557 bytes only", () => {
    const longest = new Uint8Array(65535);
    expect(dir(zipFile(PARTS, { comment: longest })).entries.size).toBe(2);
    // The record says that its comment has 65535 bytes, but one more byte follows, so the record is out of the range.
    expect(directoryFault(PARTS, { comment: longest, after: Uint8Array.from([0]) })).toContain("has no end record");
  });

  test("the reader takes the last record whose comment ends at the end of the file", () => {
    // The comment of the outer record holds a full archive, so two records end at the end of the file. The reader takes
    // the inner record. Its directory offset is from the start of the inner archive, so the directory does not end at
    // the inner record.
    const inner = zipFile([{ name: "inner", data: HELLO }]);
    expect(directoryFault(PARTS, { comment: inner })).toContain("does not end at the end record");
  });

  test("a ZIP64 locator before the record rejects with E_UNSUPPORTED", () => {
    const locator = new Uint8Array(20);
    locator.set([0x50, 0x4b, 0x06, 0x07]);
    expect(directoryFault(PARTS, { beforeEnd: locator })).toBe("E_UNSUPPORTED: the ZIP archive uses ZIP64; the reader reads no ZIP64 archive");
    const other = new Uint8Array(20);
    other.set([0x50, 0x4b, 0x06, 0x06]);
    // Other bytes between the directory and the record reject: the directory must end at the record.
    expect(directoryFault(PARTS, { beforeEnd: other })).toContain("does not end at the end record");
    // A file that ends 19 bytes after its start has no room for a locator.
    expect(directoryFault([])).toBe("E_INPUT: the ZIP archive has no entry");
  });

  test("a ZIP64 marker value in the record rejects with E_UNSUPPORTED", () => {
    const zip64 = "E_UNSUPPORTED: the ZIP archive uses ZIP64; the reader reads no ZIP64 archive";
    expect(directoryFault(PARTS, { entries: 0xffff })).toBe(zip64);
    expect(directoryFault(PARTS, { entriesHere: 0xffff })).toBe(zip64);
    expect(directoryFault(PARTS, { entries: 0xffff, entriesHere: 2 })).toBe(zip64);
    expect(directoryFault(PARTS, { directorySize: 0xffffffff })).toBe(zip64);
    expect(directoryFault(PARTS, { directoryOffset: 0xffffffff })).toBe(zip64);
    expect(directoryFault(PARTS, { disk: 0xffff })).toBe(zip64);
    expect(directoryFault(PARTS, { directoryDisk: 0xffff })).toBe(zip64);
  });

  test("an archive of more than one disk rejects with E_UNSUPPORTED", () => {
    const disks = "E_UNSUPPORTED: the ZIP archive has more than one disk; the reader reads one file only";
    expect(directoryFault(PARTS, { disk: 1 })).toBe(disks);
    expect(directoryFault(PARTS, { directoryDisk: 1 })).toBe(disks);
    expect(directoryFault(PARTS, { entriesHere: 1 })).toBe(disks);
    expect(directoryFault([{ name: "a", data: HELLO, central: { disk: 1 } }])).toBe(disks);
  });

  test("a central directory outside the file rejects", () => {
    const bytes = zipFile(PARTS);
    const { directoryOffset } = dir(bytes);
    const size = bytes.length - 22 - directoryOffset;
    expect(directoryFault(PARTS, { directoryOffset: directoryOffset + 1 })).toBe(
      `E_INPUT: the central directory of the ZIP archive (${size} bytes at the offset ${directoryOffset + 1}) does not end at the end record at the offset ${bytes.length - 22}`,
    );
    expect(directoryFault(PARTS, { directorySize: size + 1 })).toContain("does not end at the end record");
    expect(directoryFault(PARTS, { directorySize: size - 1 })).toContain("does not end at the end record");
    expect(directoryFault(PARTS, { directoryOffset: 0xfffffffe })).toContain("does not end at the end record");
  });

  test("a directory that is too short for its entry count rejects", () => {
    expect(directoryFault(PARTS, { entries: 3 })).toBe("E_INPUT: the central directory of the ZIP archive ends before its entry 3");
    // The name length of the one header is larger than the directory.
    const long = zipFile([{ name: "a", data: HELLO }]);
    new DataView(long.buffer).setUint16(long.length - 22 - 47 + 28, 2, true);
    expect(fault(() => readZipDirectory(long))).toBe("E_INPUT: the central directory of the ZIP archive ends before the name of its entry 1");
  });

  test("bytes after the last entry of the directory reject", () => {
    expect(directoryFault(PARTS, { entries: 1 })).toContain("E_INPUT: the central directory of the ZIP archive has ");
    expect(directoryFault(PARTS, { entries: 1 })).toContain(" bytes after its last entry");
    expect(directoryFault(PARTS, { beforeEnd: new Uint8Array(5) })).toContain("does not end at the end record");
  });

  test("an entry with a wrong signature rejects", () => {
    expect(directoryFault([PARTS[0]!, { name: "b", data: HELLO, central: { signature: 0x02014b51 } }])).toBe("E_INPUT: the entry 2 of the central directory of the ZIP archive has no central header");
  });
});

describe("the limits of the ZIP reader", () => {
  const limits = { maxEntries: 2, maxNameBytes: 5, maxTotalBytes: 100 };

  test("an entry count over the limit rejects with E_LIMIT before the reader reads an entry", () => {
    expect(dir(zipFile(PARTS), { ...limits, maxNameBytes: 9 }).entries.size).toBe(2);
    expect(directoryFault([...PARTS, { name: "c", data: HELLO }], undefined, limits)).toBe("E_LIMIT: the ZIP archive has 3 entries; the limit is 2");
    // The count comes from the end record, so a directory with no entry rejects in the same way.
    expect(directoryFault([], { entries: 3 }, limits)).toBe("E_LIMIT: the ZIP archive has 3 entries; the limit is 2");
  });

  test("a name longer than the limit rejects with E_LIMIT", () => {
    expect(dir(zipFile([{ name: "abcde", data: HELLO }]), limits).entries.size).toBe(1);
    expect(directoryFault([{ name: "abcdef", data: HELLO }], undefined, limits)).toBe("E_LIMIT: the name of the entry 1 of the ZIP archive has 6 bytes; the limit is 5");
  });

  test("the sum of the declared sizes over the limit rejects with E_LIMIT, and nothing is inflated", () => {
    const fifty = new Uint8Array(50);
    expect(dir(zipFile([{ name: "a", data: fifty }, { name: "b", data: fifty, method: 8 }]), limits).entries.size).toBe(2);
    expect(directoryFault([{ name: "a", data: fifty }, { name: "b", data: new Uint8Array(51), method: 8 }], undefined, limits)).toBe(
      "E_LIMIT: the entries of the ZIP archive expand to more than 100 bytes; the limit is 100",
    );
    // A small deflated entry that declares a very large size rejects from the declared size.
    expect(directoryFault([{ name: "a", data: fifty, method: 8, central: { size: 0xfffffffe } }])).toBe("E_LIMIT: the entries of the ZIP archive expand to more than 1073741824 bytes; the limit is 1073741824");
  });

  test("an entry over the limit of the caller rejects with E_LIMIT before the reader inflates it", () => {
    expect(one({ name: "a", data: HELLO, method: 8 }, HELLO.length).length).toBe(HELLO.length);
    expect(entryFault({ name: "a", data: HELLO, method: 8 }, HELLO.length - 1)).toBe(`E_LIMIT: the entry "a" of the ZIP archive expands to ${HELLO.length} bytes; the limit is ${HELLO.length - 1}`);
    expect(entryFault({ name: "a", data: HELLO }, 0)).toContain("E_LIMIT");
  });
});

describe("the entry names of a ZIP archive", () => {
  const named = (name: string): string => directoryFault([{ name, data: HELLO }]);

  test("a name with a .. segment, a leading slash, a backslash, a drive letter or a control character rejects", () => {
    const expected = (name: string, why: string) => `E_INPUT: the entry name ${JSON.stringify(name)} of the ZIP archive ${why}`;
    for (const name of ["../a", "a/../b", "a/..", ".."]) expect(named(name)).toBe(expected(name, "has a .. segment"));
    for (const name of ["/a", "/", "//server/share"]) expect(named(name)).toBe(expected(name, "starts with a slash"));
    for (const name of ["a\\b", "\\a", "..\\a"]) expect(named(name)).toBe(expected(name, "has a backslash"));
    for (const name of ["C:a", "c:/a", "Z:"]) expect(named(name)).toBe(expected(name, "starts with a drive letter"));
    for (const name of ["a\u0000b", "a\nb", "\u001f", "a\u007f"]) expect(named(name)).toBe(expected(name, "has a control character"));
  });

  test("a name with dots that are not a segment is permitted", () => {
    const names = ["a..b", "...", "..a/b", "a/b..", ".rels", "_rels/.rels", "[Content_Types].xml", "1:a", "ab:c", "é/ü.model", "a b"];
    const directory = dir(zipFile(names.map((name) => ({ name, data: HELLO }))));
    expect([...directory.entries.keys()]).toEqual(names);
  });

  test("an empty name and a name that is not UTF-8 reject", () => {
    expect(directoryFault([{ name: "", data: HELLO }])).toBe("E_INPUT: the entry 1 of the ZIP archive has no name");
    expect(directoryFault([{ name: "ab", data: HELLO, central: { name: Uint8Array.from([0x61, 0xff]) } }])).toBe("E_INPUT: the name of the entry 1 of the ZIP archive is not UTF-8 text");
  });

  test("two entries with one name reject", () => {
    expect(directoryFault([PARTS[0]!, PARTS[1]!, PARTS[0]!])).toBe('E_INPUT: the ZIP archive has two entries with the name "a.txt"');
  });

  test("a name of 64 characters is shown in full", () => {
    const name = "../" + "n".repeat(61);
    expect(named(name)).toBe(`E_INPUT: the entry name "${name}" of the ZIP archive has a .. segment`);
  });

  test("a long name is cut in a message", () => {
    expect(named("../" + "n".repeat(100))).toBe(`E_INPUT: the entry name "../${"n".repeat(61)}..." of the ZIP archive has a .. segment`);
  });
});

describe("the entries that the ZIP reader does not read", () => {
  test("an encrypted entry rejects with E_UNSUPPORTED", () => {
    const encrypted = 'E_UNSUPPORTED: the entry "a" of the ZIP archive is encrypted; the reader reads no encrypted entry';
    for (const flags of [0x0001, 0x0041, 0x0040, 0x2000]) expect(directoryFault([{ name: "a", data: HELLO, flags }])).toBe(encrypted);
    // The flags of the local header must be the flags of the central header.
    const differs = 'E_INPUT: the local header of the entry "a" of the ZIP archive does not agree with the central directory';
    expect(entryFault({ name: "a", data: HELLO, local: { flags: 0x0001 } })).toBe(differs);
    expect(entryFault({ name: "a", data: HELLO, local: { flags: 0x0040 } })).toBe(differs);
    expect(entryFault({ name: "a", data: HELLO, local: { flags: 0x2000 } })).toBe(differs);
    // The UTF-8 flag (bit 11) and the deflate option bits (1 and 2) are permitted.
    expect(one({ name: "a", data: HELLO, flags: 0x0806 }).length).toBe(HELLO.length);
  });

  test("a method that is not stored or deflated rejects with E_UNSUPPORTED", () => {
    for (const method of [1, 9, 12, 14, 93, 99]) {
      expect(directoryFault([{ name: "a", data: HELLO, method }])).toBe(`E_UNSUPPORTED: the entry "a" of the ZIP archive has the compression method ${method}; the reader reads stored and deflated entries only`);
    }
  });

  test("a ZIP64 marker value or a ZIP64 field of an entry rejects with E_UNSUPPORTED", () => {
    const zip64 = "E_UNSUPPORTED: the ZIP archive uses ZIP64; the reader reads no ZIP64 archive";
    expect(directoryFault([{ name: "a", data: HELLO, central: { size: 0xffffffff } }])).toBe(zip64);
    expect(directoryFault([{ name: "a", data: HELLO, central: { compressedSize: 0xffffffff } }])).toBe(zip64);
    expect(directoryFault([{ name: "a", data: HELLO, central: { offset: 0xffffffff } }])).toBe(zip64);
    expect(directoryFault([{ name: "a", data: HELLO, central: { disk: 0xffff } }])).toBe(zip64);
    expect(directoryFault([{ name: "a", data: HELLO, central: { extra: extraField(0x0001, [1, 2, 3, 4, 5, 6, 7, 8]) } }])).toBe(zip64);
    const second = new Uint8Array([...extraField(0x5455, [1, 2, 3, 4, 5]), ...extraField(0x0001)]);
    expect(directoryFault([{ name: "a", data: HELLO, central: { extra: second } }])).toBe(zip64);
    // A marker value in the local header only does not agree with the central header.
    const differs = 'E_INPUT: the local header of the entry "a" of the ZIP archive does not agree with the central directory';
    expect(entryFault({ name: "a", data: HELLO, local: { size: 0xffffffff } })).toBe(differs);
    expect(entryFault({ name: "a", data: HELLO, local: { compressedSize: 0xffffffff } })).toBe(differs);
  });

  test("another extra field, a cut extra field and an entry comment are permitted", () => {
    const extra = new Uint8Array([...extraField(0x5455, [1, 0, 0, 0, 0]), ...extraField(0x0100, [1]), 1, 0]);
    const part: ZipPart = { name: "a", data: HELLO, central: { extra, comment: text("note") }, local: { extra: extraField(0x1986, [0, 0, 0]) } };
    expect([...one(part)]).toEqual([...HELLO]);
    // The ID 1 is in the data of a field, and the bytes 1, 0 at the end are not a full field header.
    expect(one({ name: "a", data: HELLO, central: { extra: extraField(0x5455, [1, 0, 0, 0]) } }).length).toBe(HELLO.length);
  });
});

describe("the offsets and the sizes of an entry", () => {
  test("a stored entry with two different sizes rejects", () => {
    expect(directoryFault([{ name: "a", data: HELLO, central: { size: HELLO.length + 1 } }])).toBe(
      `E_INPUT: the stored entry "a" of the ZIP archive has ${HELLO.length} bytes of data and the declared size ${HELLO.length + 1}`,
    );
  });

  test("a local header outside the data of the archive rejects", () => {
    const bytes = zipFile(PARTS);
    const { directoryOffset } = dir(bytes);
    const at = (offset: number) => directoryFault([PARTS[0]!, { ...PARTS[1]!, central: { offset } }]);
    expect(at(directoryOffset)).toBe(`E_INPUT: the entry "dir/b.bin" of the ZIP archive has no local header at the offset ${directoryOffset}`);
    expect(at(directoryOffset - 29)).toBe(`E_INPUT: the entry "dir/b.bin" of the ZIP archive has no local header at the offset ${directoryOffset - 29}`);
    expect(at(30 + 5 + HELLO.length + 1)).toContain("has no local header");
    expect(dir(zipFile([PARTS[0]!, { ...PARTS[1]!, central: { offset: 30 + 5 + HELLO.length } }])).entries.size).toBe(2);
  });

  test("an offset that points to no local header rejects", () => {
    expect(entryFault({ name: "a", data: HELLO, local: { signature: 0x04034b51 } })).toBe('E_INPUT: the entry "a" of the ZIP archive has no local header at the offset 0');
    expect(directoryFault([{ name: "a", data: HELLO, central: { offset: 0xfffffff0 } }])).toBe('E_INPUT: the entry "a" of the ZIP archive has no local header at the offset 4294967280');
    const bytes = zipFile([{ name: "a.txt", data: HELLO }, { name: "b.txt", data: HELLO, central: { offset: 3 } }]);
    expect(fault(() => readZipEntry(bytes, readZipDirectory(bytes), "b.txt", 100))).toBe(`E_INPUT: the entry "b.txt" of the ZIP archive starts at the offset 3, before the end of the entry before it at the offset ${30 + 5 + HELLO.length}`);
  });

  test("a local header with another name rejects", () => {
    const other = 'E_INPUT: the local header of the entry "ab" of the ZIP archive has another name';
    expect(entryFault({ name: "ab", data: HELLO, local: { name: text("ac") } })).toBe(other);
    expect(entryFault({ name: "ab", data: HELLO, local: { name: text("bb") } })).toBe(other);
    const short = zipFile([{ name: "ab", data: HELLO, local: { name: text("a") } }], { gap: new Uint8Array(1) });
    expect(fault(() => readZipEntry(short, readZipDirectory(short), "ab", 100))).toBe(other);
    expect(entryFault({ name: "ab", data: HELLO, local: { name: text("abc") } })).toBe(other);
  });

  test("a local header that does not agree with the central header rejects", () => {
    const differs = 'E_INPUT: the local header of the entry "a" of the ZIP archive does not agree with the central directory';
    expect(entryFault({ name: "a", data: HELLO, local: { crc: 1 } })).toBe(differs);
    // A zero is permitted only with a data descriptor.
    expect(entryFault({ name: "a", data: HELLO, local: { crc: 0 } })).toBe(differs);
    expect(entryFault({ name: "a", data: HELLO, method: 8, local: { size: 0 } })).toBe(differs);
    expect(entryFault({ name: "a", data: HELLO, local: { size: 1 } })).toBe(differs);
    expect(entryFault({ name: "a", data: HELLO, local: { compressedSize: 1 } })).toBe(differs);
    expect(entryFault({ name: "a", data: HELLO, local: { method: 8 } })).toBe(differs);
    expect(entryFault({ name: "a", data: HELLO, method: 8, local: { method: 0 } })).toBe(differs);
  });

  test("data that passes the central directory rejects", () => {
    // The extra field of the local header moves the data, so its end is in the central directory.
    const bytes = zipFile([{ name: "a", data: HELLO, local: { extra: new Uint8Array(0) } }]);
    const view = new DataView(bytes.buffer);
    view.setUint16(28, 1, true);
    expect(fault(() => readZipEntry(bytes, readZipDirectory(bytes), "a", 100))).toBe('E_INPUT: the data of the entry "a" of the ZIP archive is outside the data of the archive');
    expect(one({ name: "a", data: HELLO, local: { extra: extraField(7, [1]) } }).length).toBe(HELLO.length);
  });

  test("a name that the archive does not have rejects", () => {
    const bytes = zipFile(PARTS);
    expect(fault(() => readZipEntry(bytes, readZipDirectory(bytes), "A.txt", 100))).toBe('E_INPUT: the ZIP archive has no entry "A.txt"');
  });
});

describe("the data of an entry", () => {
  const big = new Uint8Array(100000).map((_, i) => (i * 7) % 251);

  test("a stored entry is a view of the file, and a deflated entry is inflated", () => {
    expect([...one({ name: "a", data: HELLO })]).toEqual([...HELLO]);
    expect([...one({ name: "a", data: HELLO, method: 8 })]).toEqual([...HELLO]);
    expect(Buffer.from(one({ name: "a", data: big, method: 8 }, big.length)).equals(Buffer.from(big))).toBe(true);
    expect(one({ name: "a", data: new Uint8Array(0), method: 8 }, 0).length).toBe(0);
    expect(one({ name: "a", data: new Uint8Array(0) }, 0).length).toBe(0);
    const bytes = zipFile([{ name: "a", data: HELLO }]);
    expect(entry(bytes, dir(bytes), "a", 100).buffer).toBe(bytes.buffer);
  });

  test("a wrong CRC-32 rejects, for a stored and for a deflated entry", () => {
    const crc = zipCrc(HELLO);
    const hex = (value: number) => value.toString(16).padStart(8, "0");
    for (const method of [0, 8]) {
      expect(entryFault({ name: "a", data: HELLO, method, central: { crc: crc ^ 1 }, local: { crc: crc ^ 1 } })).toBe(
        `E_INPUT: the data of the entry "a" of the ZIP archive has the CRC-32 ${hex(crc)}; the central directory gives ${hex((crc ^ 1) >>> 0)}`,
      );
    }
    const changed = Uint8Array.from(HELLO);
    changed[3] ^= 0x20;
    expect(entryFault({ name: "a", data: HELLO, payload: changed })).toContain("has the CRC-32");
  });

  test("a deflated entry that expands to more than its declared size rejects, and the reader does not allocate the full size", () => {
    const bomb = new Uint8Array(5000000);
    const payload = new Uint8Array(deflateRawSync(bomb));
    const part: ZipPart = { name: "a", data: bomb, payload, method: 8, central: { size: 1000 }, local: { size: 1000 } };
    expect(entryFault(part, 1000)).toBe('E_INPUT: the deflated entry "a" of the ZIP archive expands to more than its declared size of 1000 bytes');
    expect(entryFault({ ...part, central: { size: 0 }, local: { size: 0 } }, 0)).toBe('E_INPUT: the deflated entry "a" of the ZIP archive expands to more than its declared size of 0 bytes');
  });

  test("a deflated entry that expands to one byte more than its declared size rejects before the reader has that byte", () => {
    const eleven = text("hello world");
    const part: ZipPart = { name: "a", data: eleven, method: 8, central: { size: 10 }, local: { size: 10 } };
    expect(entryFault(part)).toBe('E_INPUT: the deflated entry "a" of the ZIP archive expands to more than its declared size of 10 bytes');
  });

  test("the message of a wrong CRC-32 shows eight hexadecimal digits", () => {
    let n = 0;
    while (zipCrc(text(`data ${n}`)) >= 0x10000000) n += 1;
    const data = text(`data ${n}`);
    const crc = zipCrc(data);
    expect(entryFault({ name: "a", data, central: { crc: 1 }, local: { crc: 1 } })).toBe(
      `E_INPUT: the data of the entry "a" of the ZIP archive has the CRC-32 ${crc.toString(16).padStart(8, "0")}; the central directory gives 00000001`,
    );
    expect(crc.toString(16).length).toBeLessThan(8);
  });

  test("a deflated entry that expands to less than its declared size rejects", () => {
    const part: ZipPart = { name: "a", data: HELLO, method: 8, central: { size: HELLO.length + 1 }, local: { size: HELLO.length + 1 } };
    expect(entryFault(part)).toBe(`E_INPUT: the entry "a" of the ZIP archive has ${HELLO.length} bytes; the central directory gives ${HELLO.length + 1}`);
    const empty: ZipPart = { name: "a", data: new Uint8Array(0), payload: new Uint8Array(deflateRawSync(Uint8Array.from([7]))), method: 8 };
    expect(entryFault(empty)).toBe('E_INPUT: the entry "a" of the ZIP archive has 1 bytes; the central directory gives 0');
  });

  test("damaged deflate data rejects", () => {
    const damaged = 'E_INPUT: the deflate data of the entry "a" of the ZIP archive is damaged';
    expect(entryFault({ name: "a", data: HELLO, method: 8, payload: Uint8Array.from([1, 2, 3, 4, 5]) })).toBe(damaged);
    const cut = new Uint8Array(deflateRawSync(big)).subarray(0, 100);
    expect(entryFault({ name: "a", data: big, method: 8, payload: cut }, big.length)).toBe(damaged);
  });
});

describe("the data descriptor of an entry", () => {
  test("a descriptor with or with no signature that agrees with the central header is permitted", () => {
    for (const method of [0, 8]) {
      expect([...one({ name: "a", data: HELLO, method, descriptor: {} })]).toEqual([...HELLO]);
      expect([...one({ name: "a", data: HELLO, method, descriptor: { signature: false } })]).toEqual([...HELLO]);
    }
    // The local header can also hold the values of the central header.
    const crc = zipCrc(HELLO);
    expect([...one({ name: "a", data: HELLO, descriptor: {}, local: { crc, size: HELLO.length, compressedSize: HELLO.length } })]).toEqual([...HELLO]);
  });

  test("a descriptor that does not agree with the central header rejects", () => {
    const differs = 'E_INPUT: the data descriptor of the entry "a" of the ZIP archive does not agree with the central directory';
    for (const signature of [true, false]) {
      expect(entryFault({ name: "a", data: HELLO, descriptor: { signature, crc: 1 } })).toBe(differs);
      expect(entryFault({ name: "a", data: HELLO, descriptor: { signature, size: 1 } })).toBe(differs);
      expect(entryFault({ name: "a", data: HELLO, descriptor: { signature, compressedSize: 1 } })).toBe(differs);
    }
  });

  test("an entry with the descriptor flag and no descriptor rejects", () => {
    // The 12 bytes after the data are the start of the central directory.
    expect(entryFault({ name: "a", data: HELLO, flags: 8, local: { crc: 0, size: 0, compressedSize: 0 } })).toContain("data descriptor");
    // The central directory starts at once after the data, and the file ends before 12 bytes.
    const bytes = zipFile([{ name: "a", data: HELLO, flags: 8, local: { crc: 0, size: 0, compressedSize: 0 } }]);
    const short = zipFile([{ name: "a", data: HELLO, flags: 8, local: { crc: 0, size: 0, compressedSize: 0 } }], { gap: new Uint8Array(11) });
    expect(fault(() => readZipEntry(short, readZipDirectory(short), "a", 100))).toBe('E_INPUT: the data descriptor of the entry "a" of the ZIP archive is outside the data of the archive');
    expect(fault(() => readZipEntry(bytes, readZipDirectory(bytes), "a", 100))).toBe('E_INPUT: the data descriptor of the entry "a" of the ZIP archive is outside the data of the archive');
  });

  test("a local header with a descriptor holds zeros or the values of the central header", () => {
    const differs = 'E_INPUT: the local header of the entry "a" of the ZIP archive does not agree with the central directory';
    expect(entryFault({ name: "a", data: HELLO, descriptor: {}, local: { crc: 5 } })).toBe(differs);
    expect(entryFault({ name: "a", data: HELLO, descriptor: {}, local: { size: 5 } })).toBe(differs);
    expect(entryFault({ name: "a", data: HELLO, descriptor: {}, local: { compressedSize: 5 } })).toBe(differs);
  });

  test("four bytes that are not the signature before the three values are not a descriptor", () => {
    // After the data come four other bytes and then the three values. The reader reads the descriptor at the end of the data.
    const payload = new Uint8Array([...HELLO, 1, 2, 3, 4]);
    const part: ZipPart = { name: "a", data: HELLO, payload, central: { compressedSize: HELLO.length }, descriptor: { signature: false, compressedSize: HELLO.length } };
    expect(entryFault(part)).toBe('E_INPUT: the data descriptor of the entry "a" of the ZIP archive does not agree with the central directory');
  });

  test("the next entry starts after the descriptor of the entry before it", () => {
    const signed = 30 + 1 + HELLO.length + 16;
    const plain = 30 + 1 + HELLO.length + 12;
    for (const [signature, end] of [[true, signed], [false, plain]] as const) {
      const next = zipFile([{ name: "a", data: HELLO, descriptor: { signature } }, { name: "b", data: HELLO }]);
      expect(dir(next).entries.get("b")!.dataOffset).toBe(end + 30 + 1);
      const inside = zipFile([{ name: "a", data: HELLO, descriptor: { signature } }, { name: "b", data: HELLO, central: { offset: end - 4 } }]);
      expect(fault(() => readZipDirectory(inside))).toBe(`E_INPUT: the entry "b" of the ZIP archive starts at the offset ${end - 4}, before the end of the entry before it at the offset ${end}`);
    }
  });

  test("a signed descriptor that passes the central directory is not read", () => {
    // Twelve bytes of a plain descriptor, then the directory. Read as a signed descriptor, the size is the first four
    // bytes of the directory, the signature of a central header. The entry declares that size.
    const size = 0x02014b50;
    const part: ZipPart = {
      name: "a",
      data: HELLO,
      method: 8,
      payload: Uint8Array.from([1, 2, 3]),
      central: { crc: 0x1234, compressedSize: 3, size },
      descriptor: { signature: false, crc: 0x08074b50, compressedSize: 0x1234, size: 3 },
    };
    expect(directoryFault([part])).toBe('E_INPUT: the data descriptor of the entry "a" of the ZIP archive does not agree with the central directory');
  });

  test("a signed descriptor of 16 bytes at the end of the data is read in full", () => {
    // The plain form of 12 bytes would read the signature as the CRC-32.
    const part: ZipPart = { name: "a", data: HELLO, descriptor: { signature: true } };
    const bytes = zipFile([part]);
    expect(entry(bytes, dir(bytes), "a", 100).length).toBe(HELLO.length);
  });
});

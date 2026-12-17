/** The reader of a USD package (design section "USD input", part "USD packages"): the archive, the first entry and the meshes. */
import { describe, expect, test } from "bun:test";
import type { CadMesh } from "../../src/mesh/read.ts";
import { writeUsdz } from "../../src/mesh/usd.ts";
import { ZIP_LIMITS } from "../../src/mesh/unzip.ts";
import { readUsdz, readUsdzEntries, readUsdzLayer } from "../../src/mesh/usdz-read.ts";
import { writeStoredZip } from "../../src/mesh/zip.ts";
import { bytesOf } from "../support/mesh-files.ts";
import { rejection } from "../support/rejections.ts";
import { boxPrim, usdaFile } from "../support/usd-files.ts";
import { testCrc32, zipFile, type ZipFileEntry, type ZipFileOptions } from "../support/usdz-zip-files.ts";
import { zipFile as zipWithParts } from "../support/zip-files.ts";

const BOX = usdaFile(boxPrim("box", [10, 20, 30]));
const A: ZipFileEntry = { name: "a.usda", data: bytesOf(BOX) };
const B: ZipFileEntry = { name: "textures/b.png", data: Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]) };
/** Other entries with the data of B. The ZIP reader rejects two entries with one name. */
const C: ZipFileEntry = { ...B, name: "textures/c.png" };
const D: ZipFileEntry = { ...B, name: "textures/d.png" };
const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);
/** The code and the message of the error of an archive. An error of the archive has no line. */
function fault(entries: ZipFileEntry[], options?: ZipFileOptions): string {
  const err = rejection(() => readUsdzEntries(zipFile(entries, options)));
  expect([err.line, err.column]).toEqual([undefined, undefined]);
  return `${err.code}: ${err.message}`;
}
const faultOf = (bytes: Uint8Array): string => {
  const err = rejection(() => readUsdzEntries(bytes));
  return `${err.code}: ${err.message}`;
};

describe("the entries of an archive", () => {
  test("each entry has its name, its data and the CRC-32 of the directory, in the sequence of the directory", () => {
    const entries = readUsdzEntries(zipFile([A, B, { name: "empty", data: new Uint8Array(0) }]));
    expect(entries.map((e) => e.name)).toEqual(["a.usda", "textures/b.png", "empty"]);
    expect(text(entries[0]!.data)).toBe(BOX);
    expect(Array.from(entries[1]!.data)).toEqual(Array.from(B.data));
    expect(entries[2]!.data.byteLength).toBe(0);
    expect(entries.map((e) => e.crc)).toEqual([testCrc32(A.data), testCrc32(B.data), 0]);
  });

  test("the data of an entry is a view of the source bytes, also when the source is a part of a larger buffer", () => {
    const zip = zipFile([A, B]);
    const padded = new Uint8Array(zip.length + 20);
    padded.set(zip, 7);
    const source = padded.subarray(7, 7 + zip.length);
    const entries = readUsdzEntries(source);
    expect(entries[0]!.data.buffer).toBe(padded.buffer);
    expect(entries[0]!.data.byteOffset).toBe(7 + 30 + 6);
    expect(text(entries[0]!.data)).toBe(BOX);
    expect(Array.from(entries[1]!.data)).toEqual(Array.from(B.data));
  });

  test("an extra field of a local header, an extra field and a comment of a directory header, and a comment of the archive", () => {
    const entries = readUsdzEntries(zipFile([{ ...A, localExtra: 9, directoryExtra: 5, directoryComment: 3 }, { ...B, directoryExtra: 2 }], { comment: bytesOf("a comment") }));
    expect(entries.map((e) => [e.name, e.data.byteLength])).toEqual([["a.usda", A.data.length], ["textures/b.png", 7]]);
    expect(text(entries[0]!.data)).toBe(BOX);
    const aligned = readUsdzEntries(zipFile([A, B], { align: true }));
    expect(aligned.map((e) => e.data.byteOffset % 64)).toEqual([0, 0]);
    expect(text(aligned[0]!.data)).toBe(BOX);
  });

  test("the archives of the ZIP writer of the engine come back", () => {
    for (const align of [1, 64]) {
      const entries = readUsdzEntries(writeStoredZip([{ name: "model.usda", data: A.data }, { name: "b", data: B.data }], align));
      expect(entries.map((e) => [e.name, text(e.data)])).toEqual([["model.usda", BOX], ["b", text(B.data)]]);
    }
  });

  test("bytes of an end record in the data of an entry or in the comment do not stop the search", () => {
    const fake = Uint8Array.from([0x50, 0x4b, 0x05, 0x06, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 9, 9]);
    expect(readUsdzEntries(zipFile([{ name: "a", data: fake }, B])).length).toBe(2);
    expect(readUsdzEntries(zipFile([A], { comment: fake })).length).toBe(1);
    const longest = new Uint8Array(0xffff).fill(0x20);
    expect(readUsdzEntries(zipFile([A], { comment: longest })).length).toBe(1);
  });

  test("bytes that are not an archive reject with E_INPUT", () => {
    expect(faultOf(new Uint8Array(0))).toBe("E_INPUT: the ZIP archive has 0 bytes; an archive has 22 bytes or more");
    expect(faultOf(new Uint8Array(21))).toBe("E_INPUT: the ZIP archive has 21 bytes; an archive has 22 bytes or more");
    expect(faultOf(new Uint8Array(22))).toBe("E_INPUT: the ZIP archive has no end record in its last 65557 bytes");
    expect(faultOf(bytesOf(BOX))).toBe("E_INPUT: the ZIP archive has no end record in its last 65557 bytes");
    const zip = zipFile([A]);
    expect(faultOf(zip.subarray(0, zip.length - 1))).toBe("E_INPUT: the ZIP archive has no end record in its last 65557 bytes");
    expect(faultOf(Uint8Array.from([...zip, 0]))).toBe("E_INPUT: the ZIP archive has no end record in its last 65557 bytes");
    expect(fault([A], { comment: bytesOf("abc"), commentLength: 2 })).toBe("E_INPUT: the ZIP archive has no end record in its last 65557 bytes");
    expect(fault([A], { commentLength: 1 })).toBe("E_INPUT: the ZIP archive has no end record in its last 65557 bytes");
    // The end record of an empty archive is 22 bytes.
    expect(faultOf(zipFile([]))).toBe("E_INPUT: the ZIP archive has no entry");
    // The search does not read before the longest comment.
    const far = zipFile([A], { comment: new Uint8Array(0xffff + 1), commentLength: 0 });
    expect(faultOf(far)).toBe("E_INPUT: the ZIP archive has no end record in its last 65557 bytes");
  });

  test("a ZIP64 archive rejects with E_UNSUPPORTED", () => {
    const message = "E_UNSUPPORTED: the ZIP archive uses ZIP64; the reader reads no ZIP64 archive";
    expect(fault([A], { zip64Locator: true })).toBe(message);
    expect(fault([A], { count: 0xffff })).toBe(message);
    expect(fault([A], { count: 0xffff, diskCount: 1 })).toBe(message);
    expect(fault([A], { count: 1, diskCount: 0xffff })).toBe(message);
    expect(fault([A], { directorySize: 0xffffffff })).toBe(message);
    expect(fault([A], { directoryOffset: 0xffffffff })).toBe(message);
    expect(fault([{ ...A, size: 0xffffffff }])).toBe(message);
    expect(fault([{ ...A, packedSize: 0xffffffff }])).toBe(message);
    expect(fault([{ ...A, localOffset: 0xffffffff }])).toBe(message);
    // The locator is 20 bytes before the end record: an end record at a smaller offset has none.
    expect(faultOf(zipFile([]))).toBe("E_INPUT: the ZIP archive has no entry");
  });

  test("an archive in two or more parts rejects with E_UNSUPPORTED", () => {
    const message = "E_UNSUPPORTED: the ZIP archive has more than one disk; the reader reads one file only";
    expect(fault([A], { disk: 1 })).toBe(message);
    expect(fault([A], { directoryDisk: 1 })).toBe(message);
    expect(fault([A, B], { count: 2, diskCount: 1 })).toBe(message);
  });

  test("more entries than the limit reject with E_LIMIT before the reader reads an entry", () => {
    expect(ZIP_LIMITS.maxEntries).toBe(1024);
    expect(fault([A], { count: 1025 })).toBe("E_LIMIT: the ZIP archive has 1025 entries; the limit is 1024");
    expect(fault([], { count: 65534 })).toBe("E_LIMIT: the ZIP archive has 65534 entries; the limit is 1024");
    const many = Array.from({ length: 1024 }, (_, n) => ({ name: `f${n}`, data: Uint8Array.from([n & 0xff]) }));
    const entries = readUsdzEntries(zipFile(many));
    expect(entries.length).toBe(1024);
    expect([entries[1023]!.name, entries[1023]!.data[0]]).toEqual(["f1023", 0xff]);
  });

  test("the directory must be in the bytes and must end at the end record", () => {
    const zip = zipFile([A]);
    const end = zip.length - 22;
    const at = end - 46 - 6;
    const directory = (size: number, offset: number): string => `E_INPUT: the central directory of the ZIP archive (${size} bytes at the offset ${offset}) does not end at the end record at the offset ${end}`;
    expect(fault([A], { directorySize: 51 })).toBe(directory(51, at));
    expect(fault([A], { directorySize: 53 })).toBe(directory(53, at));
    expect(fault([A], { directoryOffset: at + 1 })).toBe(directory(52, at + 1));
    expect(fault([A], { directoryOffset: 0xfffffff0 })).toBe(directory(52, 4294967280));
    expect(fault([A], { gap: 5, directoryOffset: at })).toStartWith("E_INPUT: the central directory of the ZIP archive (52 bytes at the offset");
    // A count of two with the directory of one entry.
    expect(fault([A], { count: 2 })).toBe("E_INPUT: the central directory of the ZIP archive ends before its entry 2");
    // A count of one with the directory of two entries.
    expect(fault([A, B], { count: 1 })).toBe("E_INPUT: the central directory of the ZIP archive has 60 bytes after its last entry");
    expect(fault([{ ...A, signature: 0x02014b51 }])).toBe("E_INPUT: the entry 1 of the central directory of the ZIP archive has no central header");
    // A directory of four bytes: the signature of a header, with no room for the header.
    const local = zipFile([{ name: "x", data: new Uint8Array(0) }]).subarray(0, 31);
    const short = Uint8Array.from([...local, 0x50, 0x4b, 0x01, 0x02, 0x50, 0x4b, 0x05, 0x06, 0, 0, 0, 0, 1, 0, 1, 0, 4, 0, 0, 0, 31, 0, 0, 0, 0, 0]);
    expect(faultOf(short)).toBe("E_INPUT: the central directory of the ZIP archive ends before its entry 1");
    expect(fault([A, { ...B, signature: 0x04034b50 }])).toBe("E_INPUT: the entry 2 of the central directory of the ZIP archive has no central header");
  });

  test("a directory header whose fields pass the end of the directory rejects", () => {
    // The name length of the one header is larger than the directory.
    const zip = zipFile([A]);
    const at = zip.length - 22 - 52;
    const view = new DataView(zip.buffer);
    view.setUint16(at + 28, 7, true);
    expect(faultOf(zip)).toBe("E_INPUT: the central directory of the ZIP archive ends before the name of its entry 1");
    view.setUint16(at + 28, 6, true);
    view.setUint16(at + 30, 1, true);
    expect(faultOf(zip)).toBe("E_INPUT: the central directory of the ZIP archive ends before the name of its entry 1");
    view.setUint16(at + 30, 0, true);
    view.setUint16(at + 32, 0xffff, true);
    expect(faultOf(zip)).toBe("E_INPUT: the central directory of the ZIP archive ends before the name of its entry 1");
    view.setUint16(at + 32, 0, true);
    expect(readUsdzEntries(zip).length).toBe(1);
    // A directory that is shorter than one header.
    const cut = zipFile([{ name: "", data: new Uint8Array(0) }], { directorySize: 45 });
    expect(faultOf(Uint8Array.from([...cut.subarray(0, 30 + 45), ...cut.subarray(30 + 46)]))).toStartWith("E_INPUT: the central directory of the ZIP archive ");
  });

  test("an entry name is valid UTF-8 and a safe relative path", () => {
    expect(fault([{ name: Uint8Array.from([0x61, 0xff, 0x62]), data: A.data }])).toBe("E_INPUT: the name of the entry 1 of the ZIP archive is not UTF-8 text");
    expect(fault([A, { name: Uint8Array.from([0xc3]), data: A.data }])).toBe("E_INPUT: the name of the entry 2 of the ZIP archive is not UTF-8 text");
    expect(fault([{ name: "", data: A.data }])).toBe("E_INPUT: the entry 1 of the ZIP archive has no name");
    expect(fault([A, { name: "", data: A.data }])).toBe("E_INPUT: the entry 2 of the ZIP archive has no name");
    const faults: Array<[string, string]> = [
      ["/a.usda", "starts with a slash"],
      ["../a.usda", "has a .. segment"],
      ["a/../../b.usda", "has a .. segment"],
      ["a/..", "has a .. segment"],
      ["..", "has a .. segment"],
      ["a\\b.usda", "has a backslash"],
      ["..\\a", "has a backslash"],
      ["C:a.usda", "starts with a drive letter"],
      ["a\u0000b", "has a control character"],
      ["/", "starts with a slash"],
    ];
    for (const name of ["ab:c.usda", "dir/c:d"]) {
      expect(fault([{ name, data: A.data }])).toBe(`E_INPUT: the usdz file has the entry name ${JSON.stringify(name)}; an entry name of a package has no colon`);
      expect(fault([A, { name, data: A.data }])).toBe(`E_INPUT: the usdz file has the entry name ${JSON.stringify(name)}; an entry name of a package has no colon`);
    }
    for (const [name, reason] of faults) {
      expect(fault([{ name, data: A.data }])).toBe(`E_INPUT: the entry name ${JSON.stringify(name)} of the ZIP archive ${reason}`);
      expect(fault([A, { name, data: A.data }])).toBe(`E_INPUT: the entry name ${JSON.stringify(name)} of the ZIP archive ${reason}`);
    }
    for (const name of ["a/b/c.usda", "..a", "a..", "a/...", ".hidden/x", "a/.b", "\u00e9\u4e2d.usda", "a b.usda", "dir/"]) {
      expect(readUsdzEntries(zipFile([{ name, data: A.data }]))[0]!.name).toBe(name);
    }
    expect(fault([{ name: `/${"n".repeat(100)}`, data: A.data }])).toBe(`E_INPUT: the entry name "/${"n".repeat(63)}..." of the ZIP archive starts with a slash`);
    expect(fault([{ name: `/${"n".repeat(63)}`, data: A.data }])).toBe(`E_INPUT: the entry name "/${"n".repeat(63)}" of the ZIP archive starts with a slash`);
  });

  test("a compressed entry, an encrypted entry and an entry with a data descriptor reject with E_UNSUPPORTED, also when they are not the first entry", () => {
    for (const before of [[], [A]]) {
      expect(fault([...before, { ...B, method: 8 }])).toBe('E_UNSUPPORTED: the usdz file has the entry "textures/b.png" with the compression method 8; a USD package holds stored entries only');
      expect(fault([...before, { ...B, method: 93 }])).toStartWith('E_UNSUPPORTED: the entry "textures/b.png" of the ZIP archive has the compression method 93');
      expect(fault([...before, { ...B, flags: 0x01 }])).toBe('E_UNSUPPORTED: the entry "textures/b.png" of the ZIP archive is encrypted; the reader reads no encrypted entry');
      expect(fault([...before, { ...B, flags: 0x40 }])).toBe('E_UNSUPPORTED: the entry "textures/b.png" of the ZIP archive is encrypted; the reader reads no encrypted entry');
      // The ZIP reader checks the descriptor first. This entry has the flag and no descriptor.
      expect(fault([...before, { ...B, flags: 0x08 }])).toBe('E_INPUT: the data descriptor of the entry "textures/b.png" of the ZIP archive is outside the data of the archive');
      // An entry with a valid data descriptor rejects in a package.
      const parts = [...before, B].map((e) => ({ name: String(e.name), data: e.data }));
      parts[parts.length - 1] = { ...parts[parts.length - 1]!, descriptor: {} } as (typeof parts)[number];
      expect(faultOf(zipWithParts(parts))).toBe('E_UNSUPPORTED: the usdz file has the entry "textures/b.png" with a data descriptor');
    }
    // The other flag bits, for example the UTF-8 bit, are permitted.
    expect(readUsdzEntries(zipFile([{ ...A, flags: 0x0800 }, { ...B, flags: 0x0806 }])).length).toBe(2);
  });

  test("the two sizes of a stored entry are the same", () => {
    expect(fault([{ ...B, packedSize: 3 }])).toBe('E_INPUT: the stored entry "textures/b.png" of the ZIP archive has 3 bytes of data and the declared size 7');
    expect(fault([{ ...B, size: 700 }])).toBe('E_INPUT: the stored entry "textures/b.png" of the ZIP archive has 7 bytes of data and the declared size 700');
  });

  test("the local header and the data of an entry are before the directory", () => {
    const zip = zipFile([B]);
    const directoryAt = zip.length - 22 - 46 - 14;
    expect(directoryAt).toBe(30 + 14 + 7);
    const noHeader = (at: number): string => `E_INPUT: the entry "textures/b.png" of the ZIP archive has no local header at the offset ${at}`;
    expect(fault([{ ...B, localOffset: directoryAt }])).toBe(noHeader(directoryAt));
    expect(fault([{ ...B, localOffset: directoryAt - 29 }])).toBe(noHeader(directoryAt - 29));
    expect(fault([{ ...B, localOffset: 0xfffffff0 }])).toBe(noHeader(4294967280));
    expect(fault([{ ...B, localOffset: 1 }])).toBe(noHeader(1));
    expect(fault([{ ...B, local: { signature: 0x02014b50 } }])).toBe(noHeader(0));
    const outside = 'E_INPUT: the data of the entry "textures/b.png" of the ZIP archive is outside the data of the archive';
    expect(fault([{ ...B, packedSize: 8, size: 8, local: { packedSize: 8, size: 8 } }])).toBe(outside);
    expect(fault([{ ...B, packedSize: 0x3ffffff0, size: 0x3ffffff0, local: { packedSize: 0x3ffffff0, size: 0x3ffffff0 } }])).toBe(outside);
    // A local header of 30 bytes directly before the directory is in the bytes. Its empty name does not agree.
    expect(fault([{ name: "x", data: new Uint8Array(0), local: { name: "" } }])).toBe('E_INPUT: the local header of the entry "x" of the ZIP archive has another name');
    expect(readUsdzEntries(zipFile([{ name: "x", data: new Uint8Array(0) }])).length).toBe(1);
  });

  test("the local header agrees with the directory", () => {
    const message = 'E_INPUT: the local header of the entry "textures/b.png" of the ZIP archive does not agree with the central directory';
    const name = 'E_INPUT: the local header of the entry "textures/b.png" of the ZIP archive has another name';
    expect(fault([{ ...B, local: { name: "textures/c.png" } }])).toBe(name);
    expect(fault([{ ...B, local: { name: "textures/b.pnG" } }])).toBe(name);
    expect(fault([{ ...B, local: { name: "Textures/b.png" } }])).toBe(name);
    expect(fault([{ ...B, local: { flags: 0x0800 } }])).toBe(message);
    expect(fault([{ ...B, local: { method: 8 } }])).toBe(message);
    expect(fault([{ ...B, local: { crc: 1 } }])).toBe(message);
    expect(fault([{ ...B, local: { size: 6 } }])).toBe(message);
    expect(fault([{ ...B, local: { packedSize: 6 } }])).toBe(message);
    // A local name of another length is another name.
    expect(fault([{ ...B, local: { name: "textures/b.pn" } }])).toBe(name);
    expect(fault([{ ...B, local: { name: "textures/b.png2" } }])).toBe(name);
  });

  test("an entry starts at or after the end of the entry before it, so two entries cannot use the same bytes", () => {
    const second = 30 + 6 + A.data.length;
    expect(fault([A, { ...A, name: "c.usda", localOffset: 0 }])).toBe(`E_INPUT: the entry "c.usda" of the ZIP archive starts at the offset 0, before the end of the entry before it at the offset ${second}`);
    expect(fault([A, { ...B, localOffset: second - 1 }])).toBe(`E_INPUT: the entry "textures/b.png" of the ZIP archive starts at the offset ${second - 1}, before the end of the entry before it at the offset ${second}`);
    // Two entries with one name reject.
    expect(fault([A, { ...A }])).toBe('E_INPUT: the ZIP archive has two entries with the name "a.usda"');
    // The directory in the other sequence than the data.
    const zip = zipFile([A, B]);
    const swapped = zipFile([{ ...B, localOffset: second, local: { name: "a.usda", crc: testCrc32(A.data), size: A.data.length, packedSize: A.data.length } }, A]);
    expect(zip.length).toBeGreaterThan(0);
    expect(faultOf(swapped)).toStartWith("E_INPUT: the ");
    // An entry directly after the entry before it is in sequence, and so is an entry after a gap.
    expect(readUsdzEntries(zip).length).toBe(2);
    expect(readUsdzEntries(zipFile([A, B], { gap: 9 })).length).toBe(2);
  });
});

describe("the first entry of a package", () => {
  const layer = (entries: ZipFileEntry[], options?: ZipFileOptions) => readUsdzLayer(zipFile(entries, options));
  const fails = (entries: ZipFileEntry[]): string => {
    const err = rejection(() => layer(entries));
    return `${err.code}: ${err.message}`;
  };
  const USDC = Uint8Array.from([...bytesOf("PXR-USDC"), 0, 8, 0, 0, 0, 0, 0, 0, 1, 2, 3]);

  test("the first entry is read as USD text, and the other entries are counted", () => {
    expect(layer([A])).toEqual({ name: "a.usda", text: BOX, others: 0 });
    expect(layer([A, B, C])).toEqual({ name: "a.usda", text: BOX, others: 2 });
    expect(layer([{ name: "dir/Scene.USDA", data: A.data }]).text).toBe(BOX);
    expect(layer([{ name: "scene.usd", data: A.data }]).text).toBe(BOX);
    expect(layer([{ name: "scene.Usd", data: A.data }]).name).toBe("scene.Usd");
    // A later usda entry is not the root file.
    expect(layer([{ name: "root.usda", data: bytesOf("#usda 1.0\n") }, A])).toEqual({ name: "root.usda", text: "#usda 1.0\n", others: 1 });
  });

  test("a binary first entry rejects with E_UNSUPPORTED, by its name or by its first bytes", () => {
    const message = (name: string): string => `E_UNSUPPORTED: the usdz file has the first entry "${name}", which is a usdc file; the reader does not read the binary form of USD`;
    expect(fails([{ name: "scene.usdc", data: USDC }, B])).toBe(message("scene.usdc"));
    expect(fails([{ name: "scene.USDC", data: A.data }])).toBe(message("scene.USDC"));
    expect(fails([{ name: "scene.usd", data: USDC }])).toBe(message("scene.usd"));
    expect(fails([{ name: "scene.usda", data: USDC }])).toBe(message("scene.usda"));
    expect(fails([{ name: "scene.bin", data: USDC }])).toBe(message("scene.bin"));
    // The first bytes of a binary file, cut, are not the mark of a binary file.
    expect(layer([{ name: "scene.usda", data: bytesOf("PXR-USD") }]).text).toBe("PXR-USD");
    expect(layer([{ name: "scene.usda", data: bytesOf("QXR-USDC") }]).text).toBe("QXR-USDC");
    expect(layer([{ name: "scene.usda", data: bytesOf("PXR-USDc") }]).text).toBe("PXR-USDc");
    // A binary entry after a text entry is not read.
    expect(layer([A, { name: "scene.usdc", data: USDC }]).others).toBe(1);
  });

  test("a first entry that is not a USD file rejects with E_INPUT", () => {
    const message = (name: string): string => `E_INPUT: the usdz file has the first entry "${name}", which is not a USD file; the first entry must be a usda file`;
    expect(fails([B, A])).toBe(message("textures/b.png"));
    expect(fails([{ name: "usda", data: A.data }])).toBe(message("usda"));
    expect(fails([{ name: "a.usda.txt", data: A.data }])).toBe(message("a.usda.txt"));
    expect(fails([{ name: "a.usdz", data: A.data }])).toBe(message("a.usdz"));
    expect(fails([{ name: "dir.usda/", data: new Uint8Array(0) }])).toBe(message("dir.usda/"));
  });

  test("the data of the first entry agrees with the CRC-32 of the directory", () => {
    const crc = testCrc32(A.data);
    const hex = (n: number): string => n.toString(16).padStart(8, "0");
    expect(fails([{ ...A, crc: crc ^ 1 }])).toBe(`E_INPUT: the usdz file has the first entry "a.usda" with the CRC-32 ${hex(crc)}, but the directory gives ${hex((crc ^ 1) >>> 0)}`);
    expect(fails([{ name: "e.usda", data: new Uint8Array(0), crc: 5 }])).toBe('E_INPUT: the usdz file has the first entry "e.usda" with the CRC-32 00000000, but the directory gives 00000005');
    // The CRC-32 of another entry is not read.
    expect(layer([A, { ...B, crc: 7 }]).others).toBe(1);
  });

  test("the text of the first entry is valid UTF-8, and one byte order mark is removed", () => {
    expect(fails([{ name: "a.usda", data: Uint8Array.from([...bytesOf("#usda 1.0\n# "), 0xff, 0x0a]) }])).toBe('E_INPUT: the usdz file has the first entry "a.usda" with text that is not valid UTF-8');
    expect(layer([{ name: "a.usda", data: Uint8Array.from([0xef, 0xbb, 0xbf, ...A.data]) }]).text).toBe(BOX);
    expect(layer([{ name: "a.usda", data: Uint8Array.from([0xef, 0xbb, 0xbf, 0xef, 0xbb, 0xbf, ...A.data]) }]).text).toBe(`\ufeff${BOX}`);
    expect(layer([{ name: "a.usda", data: bytesOf('#usda 1.0\n# \u00e9\u4e2d\n') }]).text).toBe('#usda 1.0\n# \u00e9\u4e2d\n');
    expect(layer([{ name: "a.usda", data: new Uint8Array(0) }]).text).toBe("");
  });
});

describe("the meshes of a package", () => {
  test("the first entry gives the meshes, and the other entries give one warning", () => {
    const one = readUsdz(zipFile([A]), 12);
    expect(one.warnings).toEqual([]);
    expect(one.meshes.map((m) => [m.name, m.indices.length])).toEqual([["box", 36]]);
    expect(readUsdz(zipFile([A, B]), 12).warnings).toEqual(["the package holds 1 other entry; the reader reads the first entry only"]);
    expect(readUsdz(zipFile([A, B, C]), 12).warnings).toEqual(["the package holds 2 other entries; the reader reads the first entry only"]);
    const three = readUsdz(zipFile([{ name: "a.usda", data: bytesOf(`${BOX}def Camera "c" {}\n`) }, B, C, D]), 12);
    expect(three.warnings).toEqual(["the reader skips each prim of the type Camera", "the package holds 3 other entries; the reader reads the first entry only"]);
  });

  test("the limits and the errors of the text reader apply, with the line and the column in the first entry", () => {
    const limit = rejection(() => readUsdz(zipFile([A]), 11));
    expect([limit.code, limit.message, limit.line, limit.column]).toEqual(["E_LIMIT", "line 10: the usda file has more than 11 triangles", 10, 11]);
    const tokens = rejection(() => readUsdz(zipFile([A]), 12, 5));
    expect(tokens.code).toBe("E_LIMIT");
    const arc = rejection(() => readUsdz(zipFile([{ name: "a.usda", data: bytesOf('#usda 1.0\ndef "a" (\n    payload = @b.usdc@\n)\n{\n}\n') }, { name: "b.usdc", data: new Uint8Array(4) }]), 12));
    expect([arc.code, arc.line, arc.column]).toEqual(["E_UNSUPPORTED", 3, 5]);
    expect(rejection(() => readUsdz(zipFile([{ name: "a.usda", data: bytesOf("not usd") }]), 12)).message).toBe('line 1: the file must start with "#usda 1.0"');
  });

  test("a package of the USD writer comes back with the same points, triangles, colours and names", () => {
    const source: CadMesh[] = [
      {
        name: "first mesh",
        positions: Float32Array.from([0.1, 1 / 3, -7.000001, 1e-20, 123456.789, 3.4e38, 5, 6, 7, 8, 9, 10]),
        normals: undefined,
        indices: Uint32Array.from([0, 1, 2, 0, 2, 3]),
        faces: [{ first: 0, last: 0, color: [1, 0.5, 0.25], name: "red" }, { first: 1, last: 1, color: [0, 0, 1] }],
      },
      { name: "second", positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]), normals: undefined, indices: Uint32Array.from([0, 1, 2]), faces: [{ first: 0, last: 0, color: [0.2, 0.4, 0.6] }] },
    ];
    const { meshes, warnings } = readUsdz(writeUsdz(source), 1000);
    expect(warnings).toEqual([]);
    expect(meshes.map((m) => m.name)).toEqual(["first mesh", "second"]);
    for (const [n, mesh] of meshes.entries()) {
      expect(Array.from(mesh.positions)).toEqual(Array.from(source[n]!.positions));
      expect(Array.from(mesh.indices)).toEqual(Array.from(source[n]!.indices));
    }
    expect(meshes[0]!.faces).toEqual([{ first: 0, last: 0, color: [1, 0.5, 0.25] }, { first: 1, last: 1, color: [0, 0, 1] }]);
    expect(meshes[1]!.faces).toEqual([{ first: 0, last: 0, color: [0.2, 0.4, 0.6] }]);
    expect(readUsdzLayer(writeUsdz(source)).name).toBe("model.usda");
  });
});

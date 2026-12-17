/** The record reader of the CDF stage: each record type, the offset checks, the limits and the loop of records. */
import { describe, expect, test } from "bun:test";
import { MAX_ATTRIBUTES, MAX_DIMS, MAX_ENTRY_ELEMENTS, MAX_FILE_RECORDS, MAX_INDEX_DEPTH, MAX_VARIABLES, readCdf } from "../../src/cdf/records.ts";
import {
  buildCdf,
  CDF_BYTE,
  CDF_CHAR,
  CDF_DOUBLE,
  CDF_EPOCH,
  CDF_EPOCH16,
  CDF_FLOAT,
  CDF_INT1,
  CDF_INT2,
  CDF_INT4,
  CDF_INT8,
  CDF_REAL4,
  CDF_REAL8,
  CDF_TIME_TT2000,
  CDF_UCHAR,
  CDF_UINT1,
  CDF_UINT2,
  CDF_UINT4,
  patch32,
  patch64,
  type CdfSpec,
} from "../support/cdf-files.ts";
import { rejection } from "../support/rejections.ts";

const reject = (bytes: Uint8Array) => {
  const err = rejection(() => readCdf(bytes));
  return `${err.code}: ${err.message}`;
};

/** Two variables and two attributes: the file of most tests. */
const SPEC: CdfSpec = {
  attributes: [{ name: "Project", entries: [{ type: CDF_CHAR, value: "test" }, { type: CDF_INT4, value: [7, -8] }] }],
  variables: [
    { name: "Epoch", type: CDF_EPOCH, records: [[1000], [2000], [3000]], attributes: { UNITS: { type: CDF_CHAR, value: "ms" } } },
    { name: "B", type: CDF_REAL4, dims: [3], records: [[1, 2, 3], [4, 5, 6], [7, 8, 9]], attributes: { UNITS: { type: CDF_CHAR, value: "nT" }, FILLVAL: { type: CDF_REAL4, value: [-1e31] } } },
  ],
};
const built = buildCdf(SPEC);

describe("readCdf: the records of a file", () => {
  test("the CDR gives the version, the encoding and the majority", () => {
    const file = readCdf(built.bytes);
    expect(file.warnings).toEqual([]);
    expect({ version: file.version, release: file.release, increment: file.increment, littleEndian: file.littleEndian, rowMajority: file.rowMajority }).toEqual({
      version: 3,
      release: 9,
      increment: 0,
      littleEndian: true,
      rowMajority: true,
    });
    const other = readCdf(buildCdf({ encoding: 1, majority: "column" }).bytes);
    expect([other.littleEndian, other.rowMajority, other.variables, other.attributes]).toEqual([false, false, [], []]);
  });
  test("each big-endian code and each little-endian code gives its byte order", () => {
    for (const code of [1, 2, 5, 7, 9, 11, 12, 18]) expect(readCdf(buildCdf({ encoding: code }).bytes).littleEndian).toBe(false);
    for (const code of [4, 6, 13, 16, 17, 19]) expect(readCdf(buildCdf({ encoding: code }).bytes).littleEndian).toBe(true);
  });
  test("a zVDR gives the variable with its type, its sizes, its index and its attribute entries", () => {
    const file = readCdf(built.bytes);
    expect(file.variables.map((v) => v.name)).toEqual(["Epoch", "B"]);
    const b = file.variables[1]!;
    expect({ ...b, type: b.type.name, segments: b.segments.length }).toEqual({
      name: "B",
      kind: "z",
      number: 1,
      type: "CDF_REAL4",
      elements: 1,
      dims: [3],
      dimVarys: [true],
      records: 3,
      recordVariance: true,
      compression: "none",
      sparse: false,
      segments: 1,
      attributes: [
        { name: "UNITS", type: "CDF_CHAR", value: "nT" },
        { name: "FILLVAL", type: "CDF_REAL4", value: [-9.999999848243207e30] },
      ],
    });
    expect(b.segments[0]).toEqual({ first: 0, last: 2, offset: built.offsets.data.B![0]! + 12, bytes: 36, compressed: false });
    expect(file.variables[0]!.attributes).toEqual([{ name: "UNITS", type: "CDF_CHAR", value: "ms" }]);
  });
  test("an rVDR takes its dimensions from the GDR and its variances from its own record", () => {
    const file = readCdf(
      buildCdf({
        rDims: [2, 3, 2],
        variables: [
          { name: "r1", kind: "r", type: CDF_INT2, dimVarys: [false, false, true], records: [[1, 2]], attributes: { A: { type: CDF_INT2, value: [5] } } },
          { name: "z1", type: CDF_INT2, records: [[1]], attributes: { A: { type: CDF_INT2, value: [6] } } },
        ],
      }).bytes,
    );
    expect(file.variables.map((v) => [v.name, v.kind, v.number, v.dims, v.dimVarys, v.attributes])).toEqual([
      ["r1", "r", 0, [2, 3, 2], [false, false, true], [{ name: "A", type: "CDF_INT2", value: [5] }]],
      ["z1", "z", 0, [], [], [{ name: "A", type: "CDF_INT2", value: [6] }]],
    ]);
  });
  test("an ADR of global scope gives the attribute with each entry", () => {
    const file = readCdf(built.bytes);
    expect(file.attributes).toEqual([
      {
        name: "Project",
        entries: [
          { entry: 0, type: "CDF_CHAR", value: "test" },
          { entry: 1, type: "CDF_INT4", value: [7, -8] },
        ],
      },
    ]);
    const assumed = readCdf(buildCdf({ attributes: [{ name: "G", scope: 3, entries: [{ type: CDF_UINT1, value: [200], entry: 4 }] }] }).bytes);
    expect(assumed.attributes).toEqual([{ name: "G", entries: [{ entry: 4, type: "CDF_UINT1", value: [200] }] }]);
  });
  test("an entry value follows its data type and the byte order of the file", () => {
    for (const encoding of [1, 6]) {
      const entries = [
        { type: CDF_INT1, value: [-128, 127] },
        { type: CDF_INT2, value: [-32768, 258] },
        { type: CDF_INT4, value: [-2147483648, 16909060] },
        { type: CDF_INT8, value: [-9007199254740993n, 5n] },
        { type: CDF_UINT1, value: [255] },
        { type: CDF_UINT2, value: [65535, 258] },
        { type: CDF_UINT4, value: [4294967295, 16909060] },
        { type: CDF_REAL4, value: [1.5, -0.25] },
        { type: CDF_REAL8, value: [Math.PI] },
        { type: CDF_DOUBLE, value: [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY] },
        { type: CDF_EPOCH, value: [63113904000000] },
        { type: CDF_EPOCH16, value: [63113904000, 123456789] },
        { type: CDF_TIME_TT2000, value: [-9223372036854775808n, 1n] },
        { type: CDF_CHAR, value: "caf\u00e9\0\0" },
        { type: CDF_BYTE, value: [-128, 5] },
        { type: CDF_FLOAT, value: [1.5, -0.25] },
        { type: CDF_UCHAR, value: "ab\0\0\0" },
        { type: CDF_CHAR, value: "\0\0" },
      ];
      const file = readCdf(buildCdf({ encoding, attributes: [{ name: "all", entries }] }).bytes);
      expect(file.attributes[0]!.entries.map((entry) => [entry.type, entry.value])).toEqual([
        ["CDF_INT1", [-128, 127]],
        ["CDF_INT2", [-32768, 258]],
        ["CDF_INT4", [-2147483648, 16909060]],
        ["CDF_INT8", ["-9007199254740993", "5"]],
        ["CDF_UINT1", [255]],
        ["CDF_UINT2", [65535, 258]],
        ["CDF_UINT4", [4294967295, 16909060]],
        ["CDF_REAL4", [1.5, -0.25]],
        ["CDF_REAL8", [Math.PI]],
        ["CDF_DOUBLE", ["NaN", "Infinity", "-Infinity"]],
        ["CDF_EPOCH", [63113904000000]],
        ["CDF_EPOCH16", [63113904000, 123456789]],
        ["CDF_TIME_TT2000", ["-9223372036854775808", "1"]],
        ["CDF_CHAR", "caf\u00e9"],
        ["CDF_BYTE", [-128, 5]],
        ["CDF_FLOAT", [1.5, -0.25]],
        ["CDF_UCHAR", "ab"],
        ["CDF_CHAR", ""],
      ]);
    }
  });
  test("a VXR gives one segment for each used entry, and an index of two levels gives the same segments", () => {
    const variable = { name: "v", type: CDF_INT2, records: [[1], [2], [3], [4], [5]], ranges: [[0, 2], [3, 4]] as Array<[number, number]> };
    const flat = buildCdf({ variables: [variable] });
    const deep = buildCdf({ variables: [{ ...variable, levels: true }] });
    const segments = (b: typeof flat) => readCdf(b.bytes).variables[0]!.segments.map((s) => [s.first, s.last, s.bytes, s.offset - b.offsets.data.v![s.first === 0 ? 0 : 1]!]);
    expect(segments(flat)).toEqual([[0, 2, 6, 12], [3, 4, 4, 12]]);
    expect(segments(deep)).toEqual([[0, 2, 6, 12], [3, 4, 4, 12]]);
    // An index record of two entries needs 60 bytes.
    expect(reject(patch64(flat.bytes, flat.offsets.vxr.v![0]!, 59))).toBe(`E_INPUT: the VXR record at offset ${flat.offsets.vxr.v![0]} has the size 59; its fields need 60 bytes`);
    // An entry after the used count is not read.
    const unused = patch32(flat.bytes, flat.offsets.vxr.v![0]! + 24, 1);
    expect(readCdf(unused).variables[0]!.segments.map((s) => [s.first, s.last])).toEqual([[0, 2]]);
    // An index record with no entry has 28 bytes.
    const head = flat.offsets.vxr.v![0]!;
    const none = patch64(patch32(patch32(flat.bytes, head + 20, 0), head + 24, 0), head, 28);
    expect(readCdf(none).variables[0]!.segments).toEqual([]);
    expect(readCdf(patch32(flat.bytes, head + 24, 0)).variables[0]!.segments).toEqual([]);
  });
  test("a compressed variable gives its compression and the compressed size of each CVVR", () => {
    const b = buildCdf({ variables: [{ name: "v", type: CDF_INT4, records: [[1], [2], [3]], compression: 5 }] });
    const v = readCdf(b.bytes).variables[0]!;
    const size = Number(new DataView(b.bytes.buffer).getBigInt64(b.offsets.data.v![0]! + 16));
    expect([v.compression, v.segments]).toEqual(["gzip", [{ first: 0, last: 2, offset: b.offsets.data.v![0]! + 24, bytes: size, compressed: true }]]);
    const kinds = [0, 1, 2, 3, 5, 16, 4].map((compression) => readCdf(buildCdf({ variables: [{ name: "v", type: CDF_INT4, records: [[1]], compression }] }).bytes).variables[0]!.compression);
    expect(kinds).toEqual(["none", "rle", "huffman", "adaptive-huffman", "gzip", "zstd", "unknown"]);
  });
  test("a variable with sparse records, with no record variance or with no record is in the list", () => {
    const file = readCdf(
      buildCdf({
        variables: [
          { name: "s", type: CDF_INT4, records: [[1]], sparse: 16777216 },
          { name: "n", type: CDF_INT4, records: [[1]], recordVariance: false },
          { name: "e", type: CDF_CHAR, elements: 4, records: [] },
        ],
      }).bytes,
    );
    expect(file.variables.map((v) => [v.name, v.sparse, v.recordVariance, v.records, v.elements, v.segments.length])).toEqual([
      ["s", true, true, 1, 1, 1],
      ["n", false, false, 1, 1, 1],
      ["e", false, true, 0, 4, 0],
    ]);
  });
  test("a file with a checksum gives one warning", () => {
    expect(readCdf(buildCdf({ extraFlags: 4 }).bytes).warnings).toEqual(["the file has a checksum; the reader does not check it"]);
  });
  test("an entry of a variable that the file does not have gives one warning", () => {
    const file = readCdf(buildCdf({ variables: [{ name: "v", type: CDF_INT1, records: [[1]], attributes: { A: { type: CDF_INT1, value: [1], entry: 5 }, B: { type: CDF_INT1, value: [1], entry: 6 } } }] }).bytes);
    expect(file.variables[0]!.attributes).toEqual([]);
    expect(file.warnings).toEqual(["2 entries of variable attributes name a variable that the file does not have; the first is an entry of the attribute A for the zVariable 5"]);
    const one = readCdf(buildCdf({ variables: [{ name: "v", kind: "r", type: CDF_INT1, records: [[1]], attributes: { A: { type: CDF_INT1, value: [1], entry: 3 } } }] }).bytes);
    expect(one.warnings).toEqual(["1 entries of variable attributes name a variable that the file does not have; the first is an entry of the attribute A for the rVariable 3"]);
  });
});

describe("readCdf: the start of a file", () => {
  const start = (...bytes: number[]) => {
    const out = built.bytes.slice();
    out.set(bytes);
    return out;
  };
  test("a source that is not a CDF file of version 3 rejects", () => {
    expect(reject(new Uint8Array(7))).toBe("E_INPUT: a CDF file has 8 bytes or more; the source has 7");
    expect(reject(new Uint8Array(8))).toBe("E_INPUT: the source is not a CDF file: it starts with 00000000 00000000");
    expect(reject(built.bytes.subarray(0, 8))).toBe("E_INPUT: the file start: the offset 8 is outside the source of 8 bytes");
    expect(reject(start(0x89, 0x50, 0x4e, 0x47))).toBe("E_INPUT: the source is not a CDF file: it starts with 89504e47 0000ffff");
    expect(reject(start(0xcd, 0xf3, 0, 1, 0, 0, 0xff, 0xfe))).toBe("E_INPUT: the source is not a CDF file: it starts with cdf30001 0000fffe");
    expect(reject(start(0xcd, 0xf3, 0, 1, 0xcc, 0xcc, 0, 1))).toBe("E_UNSUPPORTED: the file has compression of the whole file; the reader reads a file with no such compression");
    expect(reject(start(0xcd, 0xf2, 0x60, 0x02))).toBe("E_UNSUPPORTED: the file is a CDF file of version 2; the reader reads version 3");
    expect(reject(start(0, 0, 0xff, 0xff))).toBe("E_UNSUPPORTED: the file is a CDF file of version 2; the reader reads version 3");
  });
  test("a CDR with a wrong version, a multi-file flag or an unknown encoding rejects", () => {
    expect(reject(patch32(built.bytes, 8 + 20, 4))).toBe("E_UNSUPPORTED: the CDR gives the version 4; the reader reads version 3");
    expect(reject(patch32(built.bytes, 8 + 32, 1))).toBe("E_UNSUPPORTED: the file is a part of a multi-file CDF; the reader reads a CDF in one file");
    for (const code of [3, 14, 15, 20, 21]) expect(reject(patch32(built.bytes, 8 + 28, code))).toBe(`E_UNSUPPORTED: the encoding ${code} uses the VAX number format`);
    for (const code of [0, 8, 10, 22, -1]) expect(reject(patch32(built.bytes, 8 + 28, code))).toBe(`E_INPUT: the CDR gives the unknown encoding ${code}`);
  });
  test("a file that ends in the CDR rejects", () => {
    expect(reject(built.bytes.subarray(0, 19))).toBe("E_INPUT: the file start: the offset 8 is outside the source of 19 bytes");
    expect(reject(built.bytes.subarray(0, 20))).toBe("E_INPUT: the CDR record at offset 8 has the size 312; the source has 20 bytes");
    expect(reject(built.bytes.subarray(0, 100))).toBe("E_INPUT: the CDR record at offset 8 has the size 312; the source has 100 bytes");
    expect(reject(patch64(built.bytes, 8, 55))).toBe("E_INPUT: the CDR record at offset 8 has the size 55; the smallest size is 56");
    expect(reject(patch32(built.bytes, 16, 2))).toBe("E_INPUT: the file start: the record at offset 8 has the type 2 (GDR); the reader needs CDR");
  });
});

describe("readCdf: the offsets", () => {
  const { gdr, vdr, vxr, adr, aedr, data } = built.offsets;
  test("an offset outside the source rejects before a read", () => {
    const size = built.bytes.byteLength;
    expect(reject(patch64(built.bytes, 8 + 12, size))).toBe(`E_INPUT: the CDR: the offset ${size} is outside the source of ${size} bytes`);
    expect(reject(patch64(built.bytes, 8 + 12, size - 11))).toBe(`E_INPUT: the CDR: the offset ${size - 11} is outside the source of ${size} bytes`);
    expect(reject(patch64(built.bytes, 8 + 12, 7))).toBe(`E_INPUT: the CDR: the offset 7 is outside the source of ${size} bytes`);
    expect(reject(patch64(built.bytes, 8 + 12, 8))).toBe("E_INPUT: the CDR: the record at offset 8 comes a second time; the file has a loop of records");
    expect(reject(patch64(built.bytes, 8 + 12, size - 12))).toBe(`E_INPUT: the CDR: the record at offset ${size - 12} has the type 2452; the reader needs GDR`);
    expect(reject(patch64(built.bytes, 8 + 12, -5))).toBe(`E_INPUT: the CDR: the offset -5 is outside the source of ${size} bytes`);
    expect(reject(patch64(built.bytes, 8 + 12, 2n ** 62n))).toBe(`E_INPUT: the CDR: the offset 4611686018427387904 is outside the source of ${size} bytes`);
    expect(reject(patch64(built.bytes, gdr + 20, size + 1))).toBe(`E_INPUT: the GDR: the offset ${size + 1} is outside the source of ${size} bytes`);
    expect(reject(patch64(built.bytes, vdr.Epoch! + 12, 2n ** 53n))).toBe(`E_INPUT: the zVDR at offset ${vdr.Epoch}: the offset 9007199254740992 is outside the source of ${size} bytes`);
    expect(reject(patch64(built.bytes, vdr.B! + 28, size - 3))).toBe(`E_INPUT: the variable B: the offset ${size - 3} is outside the source of ${size} bytes`);
    expect(reject(patch64(built.bytes, vxr.B![0]! + 28 + 8, -1))).toBe(`E_INPUT: the index of the variable B: the offset -1 is outside the source of ${size} bytes`);
    expect(reject(patch64(built.bytes, adr.Project! + 20, size))).toBe(`E_INPUT: the attribute Project: the offset ${size} is outside the source of ${size} bytes`);
    expect(reject(patch64(built.bytes, aedr.Project![0]! + 12, size))).toBe(`E_INPUT: the attribute Project: the offset ${size} is outside the source of ${size} bytes`);
  });
  test("a record that ends after the source, or that is too small for its type, rejects", () => {
    const size = built.bytes.byteLength;
    const last = data.B![0]!;
    expect(reject(patch64(built.bytes, last, size - last + 1))).toBe(`E_INPUT: the VVR record at offset ${last} has the size ${size - last + 1}; the source has ${size} bytes`);
    expect(reject(patch64(built.bytes, last, 2n ** 60n))).toBe(`E_INPUT: the VVR record at offset ${last} has the size 1152921504606846976; the source has ${size} bytes`);
    expect(reject(patch64(built.bytes, last, 11))).toBe(`E_INPUT: the VVR record at offset ${last} has the size 11; the smallest size is 12`);
    expect(reject(patch64(built.bytes, gdr, 83))).toBe(`E_INPUT: the GDR record at offset ${gdr} has the size 83; the smallest size is 84`);
    expect(reject(patch64(built.bytes, vdr.B!, 339))).toBe(`E_INPUT: the zVDR record at offset ${vdr.B} has the size 339; the smallest size is 340`);
    expect(reject(patch64(built.bytes, vdr.B!, 347))).toBe(`E_INPUT: the zVDR record at offset ${vdr.B} has the size 347; its fields need 348 bytes`);
    expect(reject(patch64(built.bytes, vdr.B!, 351))).toBe(`E_INPUT: the zVDR record at offset ${vdr.B} has the size 351; its fields need 352 bytes`);
    expect(reject(patch64(built.bytes, vdr.B!, 343))).toBe(`E_INPUT: the zVDR record at offset ${vdr.B} has the size 343; its fields need 344 bytes`);
    expect(reject(patch64(built.bytes, adr.Project!, 323))).toBe(`E_INPUT: the ADR record at offset ${adr.Project} has the size 323; the smallest size is 324`);
    expect(reject(patch64(built.bytes, aedr.Project![0]!, 59))).toBe(`E_INPUT: the AgrEDR record at offset ${aedr.Project![0]} has the size 59; its fields need 60 bytes`);
    expect(reject(patch64(built.bytes, aedr.Project![0]!, 56))).toBe(`E_INPUT: the AgrEDR record at offset ${aedr.Project![0]} has the size 56; its fields need 60 bytes`);
    expect(reject(patch64(built.bytes, aedr.Project![0]!, 55))).toBe(`E_INPUT: the AgrEDR record at offset ${aedr.Project![0]} has the size 55; the smallest size is 56`);
    expect(reject(patch64(built.bytes, aedr.UNITS![0]!, 56))).toBe(`E_INPUT: the AzEDR record at offset ${aedr.UNITS![0]} has the size 56; its fields need 58 bytes`);
    expect(reject(patch64(built.bytes, aedr.UNITS![0]!, 55))).toBe(`E_INPUT: the AzEDR record at offset ${aedr.UNITS![0]} has the size 55; the smallest size is 56`);
    expect(reject(patch64(built.bytes, vxr.B![0]!, 27))).toBe(`E_INPUT: the VXR record at offset ${vxr.B![0]} has the size 27; the smallest size is 28`);
    expect(reject(patch64(built.bytes, vxr.B![0]!, 43))).toBe(`E_INPUT: the VXR record at offset ${vxr.B![0]} has the size 43; its fields need 44 bytes`);
  });
  test("a record of a wrong type rejects", () => {
    expect(reject(patch64(built.bytes, 8 + 12, vdr.B!))).toBe(`E_INPUT: the CDR: the record at offset ${vdr.B} has the type 8 (zVDR); the reader needs GDR`);
    expect(reject(patch64(built.bytes, gdr + 20, adr.Project!))).toBe(`E_INPUT: the GDR: the record at offset ${adr.Project} has the type 4 (ADR); the reader needs zVDR`);
    expect(reject(patch64(patch32(built.bytes, gdr + 44, 1), gdr + 12, vdr.B!))).toBe(`E_INPUT: the GDR: the record at offset ${vdr.B} has the type 8 (zVDR); the reader needs rVDR`);
    expect(reject(patch32(built.bytes, data.B![0]! + 8, 10))).toBe(`E_INPUT: the index of the variable B: the record at offset ${data.B![0]} has the type 10 (CCR); the reader needs VXR, VVR or CVVR`);
    expect(reject(patch32(built.bytes, data.B![0]! + 8, 3))).toBe(`E_INPUT: the index of the variable B: the record at offset ${data.B![0]} has the type 3 (rVDR); the reader needs VXR, VVR or CVVR`);
    expect(reject(patch32(built.bytes, data.B![0]! + 8, 99))).toBe(`E_INPUT: the index of the variable B: the record at offset ${data.B![0]} has the type 99; the reader needs VXR, VVR or CVVR`);
    expect(reject(patch32(built.bytes, aedr.UNITS![0]! + 8, 5))).toBe(`E_INPUT: the attribute UNITS: the record at offset ${aedr.UNITS![0]} has the type 5 (AgrEDR); the reader needs AzEDR`);
  });
  test("a loop of records rejects", () => {
    expect(reject(patch64(built.bytes, vdr.B! + 12, vdr.Epoch!))).toBe(`E_INPUT: the zVDR at offset ${vdr.B}: the record at offset ${vdr.Epoch} comes a second time; the file has a loop of records`);
    expect(reject(patch64(built.bytes, vdr.B! + 12, vdr.B!))).toBe(`E_INPUT: the zVDR at offset ${vdr.B}: the record at offset ${vdr.B} comes a second time; the file has a loop of records`);
    expect(reject(patch64(built.bytes, vxr.B![0]! + 12, vxr.B![0]!))).toBe(`E_INPUT: the index of the variable B: the record at offset ${vxr.B![0]} comes a second time; the file has a loop of records`);
    expect(reject(patch64(built.bytes, vxr.B![0]! + 28 + 8, vxr.B![0]!))).toBe(`E_INPUT: the index of the variable B: the record at offset ${vxr.B![0]} comes a second time; the file has a loop of records`);
    expect(reject(patch64(built.bytes, aedr.Project![1]! + 12, aedr.Project![0]!))).toBe(`E_INPUT: the attribute Project: the record at offset ${aedr.Project![0]} comes a second time; the file has a loop of records`);
    expect(reject(patch64(built.bytes, adr.FILLVAL! + 12, adr.Project!))).toBe(`E_INPUT: the ADR at offset ${adr.FILLVAL}: the record at offset ${adr.Project} comes a second time; the file has a loop of records`);
    // Two variables that share one data record.
    expect(reject(patch64(built.bytes, vxr.B![0]! + 28 + 8, data.Epoch![0]!))).toBe(`E_INPUT: the index of the variable B: the record at offset ${data.Epoch![0]} comes a second time; the file has a loop of records`);
  });
});

describe("readCdf: the fields of a record", () => {
  const { gdr, vdr, vxr, adr, aedr, data } = built.offsets;
  test("the counts of the GDR must agree with the lists", () => {
    expect(reject(patch32(built.bytes, gdr + 60, 1))).toBe("E_INPUT: the list of the zVDR records has more than 1 record(s), the count of the GDR");
    expect(reject(patch32(built.bytes, gdr + 60, 3))).toBe("E_INPUT: the list of the zVDR records has 2 record(s); the GDR gives the count 3");
    expect(reject(patch32(built.bytes, gdr + 48, 2))).toBe("E_INPUT: the list of the ADR records has more than 2 record(s), the count of the GDR");
    expect(reject(patch32(built.bytes, gdr + 48, 4))).toBe("E_INPUT: the list of the ADR records has 3 record(s); the GDR gives the count 4");
    expect(reject(patch32(built.bytes, gdr + 44, 1))).toBe("E_INPUT: the list of the rVDR records has 0 record(s); the GDR gives the count 1");
    expect(reject(patch32(built.bytes, gdr + 44, -1))).toBe("E_INPUT: the GDR gives the count -1 of rVariables");
    expect(reject(patch32(built.bytes, gdr + 48, -1))).toBe("E_INPUT: the GDR gives the count -1 of attributes");
    expect(reject(patch32(built.bytes, gdr + 60, -2))).toBe("E_INPUT: the GDR gives the count -2 of zVariables");
  });
  test("the limits of the counts reject with E_LIMIT", () => {
    expect([MAX_VARIABLES, MAX_ATTRIBUTES, MAX_DIMS, MAX_INDEX_DEPTH, MAX_ENTRY_ELEMENTS, MAX_FILE_RECORDS]).toEqual([4096, 4096, 10, 8, 65536, 100000]);
    expect(reject(patch32(built.bytes, gdr + 60, 4097))).toBe("E_LIMIT: the GDR gives 4097 zVariables; the limit is 4096 variables");
    // A count at the limit passes the limit check, and the list then has too few records.
    expect(reject(patch32(built.bytes, gdr + 60, 4096))).toBe("E_INPUT: the list of the zVDR records has 2 record(s); the GDR gives the count 4096");
    expect(reject(patch32(patch32(built.bytes, gdr + 60, 0), gdr + 44, 4096))).toBe("E_INPUT: the list of the rVDR records has 0 record(s); the GDR gives the count 4096");
    expect(reject(patch32(patch32(built.bytes, gdr + 60, 0), gdr + 44, 4097))).toBe("E_LIMIT: the GDR gives 4097 rVariables; the limit is 4096 variables");
    expect(reject(patch32(built.bytes, gdr + 48, 4096))).toBe("E_INPUT: the list of the ADR records has 3 record(s); the GDR gives the count 4096");
    expect(reject(patch32(built.bytes, gdr + 56, 10))).toBe(`E_INPUT: the GDR record at offset ${gdr} has the size 84; its fields need 124 bytes`);
    expect(reject(patch32(built.bytes, aedr.Project![0]! + 32, 65536))).toBe(`E_INPUT: the AgrEDR record at offset ${aedr.Project![0]} has the size 60; its fields need 65592 bytes`);
    expect(reject(patch32(built.bytes, gdr + 44, 4095))).toBe("E_LIMIT: the GDR gives 4097 variables; the limit is 4096 variables");
    expect(reject(patch32(built.bytes, gdr + 48, 4097))).toBe("E_LIMIT: the GDR gives 4097 attributes; the limit is 4096");
    expect(reject(patch32(built.bytes, gdr + 56, 11))).toBe("E_LIMIT: the GDR gives 11 dimensions; the limit is 10");
    expect(reject(patch32(built.bytes, gdr + 56, -1))).toBe("E_INPUT: the GDR gives the dimension count -1");
    expect(reject(patch32(built.bytes, gdr + 56, 1))).toBe(`E_INPUT: the GDR record at offset ${gdr} has the size 84; its fields need 88 bytes`);
    expect(reject(patch32(built.bytes, vdr.B! + 340, 11))).toBe("E_LIMIT: the zVDR at offset " + vdr.B + " gives 11 dimensions; the limit is 10");
    expect(reject(patch32(built.bytes, vdr.B! + 340, -1))).toBe("E_INPUT: the zVDR at offset " + vdr.B + " gives the dimension count -1");
    expect(reject(patch32(built.bytes, aedr.Project![0]! + 32, 65537))).toBe("E_LIMIT: an entry of the attribute Project has 65537 elements; the limit is 65536");
  });
  test("an index of more than eight levels rejects with E_LIMIT", () => {
    // Nine index records, each with one entry that points to the next record: the last one points to the data.
    const b = buildCdf({ variables: [{ name: "v", type: CDF_INT1, records: [[1]] }] });
    const head = b.offsets.vxr.v![0]!;
    const record = b.bytes.slice(head, head + 44);
    const build = (levels: number) => {
      const out = new Uint8Array(b.bytes.byteLength + (levels - 1) * 44);
      out.set(b.bytes);
      const view = new DataView(out.buffer);
      for (let k = 1; k < levels; k++) {
        const at = b.bytes.byteLength + (k - 1) * 44;
        out.set(record, at);
        view.setBigInt64((k === 1 ? head : at - 44) + 36, BigInt(at));
      }
      return out;
    };
    expect(readCdf(build(8)).variables[0]!.segments).toHaveLength(1);
    expect(reject(build(9))).toBe("E_LIMIT: the index of the variable v has more than 8 levels");
  });
  test("a file of more than 100000 records rejects with E_LIMIT", () => {
    // A list of entries of 56 bytes: each entry is a record.
    const b = buildCdf({ attributes: [{ name: "A", entries: [{ type: CDF_INT1, value: [1] }] }] });
    const first = b.offsets.aedr.A![0]!;
    const entry = b.bytes.slice(first, first + 57);
    const build = (entries: number) => {
      const out = new Uint8Array(b.bytes.byteLength + (entries - 1) * 57);
      out.set(b.bytes);
      const view = new DataView(out.buffer);
      for (let k = 1; k < entries; k++) {
        const at = b.bytes.byteLength + (k - 1) * 57;
        out.set(entry, at);
        view.setBigInt64((k === 1 ? first : at - 57) + 12, BigInt(at));
      }
      return out;
    };
    // The CDR, the GDR and the ADR are three records.
    expect(readCdf(build(MAX_FILE_RECORDS - 3)).attributes[0]!.entries).toHaveLength(MAX_FILE_RECORDS - 3);
    expect(reject(build(MAX_FILE_RECORDS - 2))).toBe("E_LIMIT: the file has more than 100000 records");
  });
  test("a bad field of a VDR rejects", () => {
    const at = vdr.B!;
    expect(reject(patch32(built.bytes, at + 20, 3))).toBe(`E_INPUT: the zVDR at offset ${at} gives the unknown data type 3`);
    expect(reject(patch32(built.bytes, at + 24, -2))).toBe(`E_INPUT: the zVDR at offset ${at} gives the last record -2`);
    expect(reject(patch32(built.bytes, at + 64, 0))).toBe(`E_INPUT: the zVDR at offset ${at} gives the element count 0`);
    expect(reject(patch32(built.bytes, at + 68, -1))).toBe(`E_INPUT: the zVDR at offset ${at} gives the variable number -1`);
    expect(reject(patch32(built.bytes, at + 68, 0))).toBe(`E_INPUT: the zVDR at offset ${at} gives the variable number 0 a second time`);
    expect(reject(patch32(built.bytes, at + 344, 0))).toBe(`E_INPUT: the zVDR at offset ${at} gives the dimension size 0`);
    expect(reject(patch32(built.bytes, at + 84, 0))).toBe(`E_INPUT: the zVDR at offset ${at} has a name with no character`);
    expect(reject(patch32(built.bytes, at + 84, 0x42074200))).toBe(`E_INPUT: the zVDR at offset ${at} has a name with a control character`);
    expect(reject(patch32(built.bytes, at + 84, 0x427f0000))).toBe(`E_INPUT: the zVDR at offset ${at} has a name with a control character`);
    const twice = buildCdf({ variables: [{ name: "a", kind: "r", type: CDF_INT1, records: [] }, { name: "a", type: CDF_INT1, records: [] }] });
    expect(reject(twice.bytes)).toBe(`E_INPUT: the zVDR at offset ${twice.offsets.vdr.a} gives the name a, which another variable has`);
    const rdim = buildCdf({ rDims: [2] });
    expect(reject(patch32(rdim.bytes, rdim.offsets.gdr + 84, -3))).toBe("E_INPUT: the GDR gives the dimension size -3");
  });
  test("a name of 256 bytes with no zero byte is read to its end", () => {
    const name = "n".repeat(256);
    expect(readCdf(buildCdf({ variables: [{ name, type: CDF_INT1, records: [] }] }).bytes).variables[0]!.name).toBe(name);
    // The bytes after the name of an rVDR are a variance field, which is not zero.
    expect(readCdf(buildCdf({ rDims: [1], variables: [{ name, kind: "r", type: CDF_INT1, records: [] }] }).bytes).variables[0]!).toMatchObject({ name, dims: [1], dimVarys: [true] });
  });
  test("a compressed variable needs a CPR, and a variable with sparse records can have an SPR", () => {
    const b = buildCdf({ variables: [{ name: "v", type: CDF_INT4, records: [[1]], compression: 5 }] });
    const size = b.bytes.byteLength;
    expect(reject(patch64(b.bytes, b.offsets.vdr.v! + 72, -1))).toBe(`E_INPUT: the variable v: the offset -1 is outside the source of ${size} bytes`);
    expect(reject(patch64(b.bytes, b.offsets.vdr.v! + 72, b.offsets.data.v![0]!))).toBe(`E_INPUT: the variable v: the record at offset ${b.offsets.data.v![0]} has the type 13 (CVVR); the reader needs CPR`);
    expect(reject(patch64(b.bytes, b.offsets.cpr.v!, 15))).toBe(`E_INPUT: the CPR record at offset ${b.offsets.cpr.v} has the size 15; the smallest size is 16`);
    // The sparse records field makes the same record an SPR for the reader: the type 11 is then wrong.
    const sparse = patch32(patch32(b.bytes, b.offsets.vdr.v! + 44, 1), b.offsets.vdr.v! + 48, 2);
    expect(reject(sparse)).toBe(`E_INPUT: the variable v: the record at offset ${b.offsets.cpr.v} has the type 11 (CPR); the reader needs SPR`);
    expect(readCdf(patch32(sparse, b.offsets.cpr.v! + 8, 12)).variables[0]!.sparse).toBe(true);
    // With no offset, the reader reads no SPR.
    expect(readCdf(patch64(sparse, b.offsets.vdr.v! + 72, 0)).variables[0]!.sparse).toBe(true);
    expect(readCdf(patch64(sparse, b.offsets.vdr.v! + 72, -1)).variables[0]!.sparse).toBe(true);
    expect(reject(patch64(sparse, b.offsets.vdr.v! + 72, 2n ** 55n))).toBe(`E_INPUT: the variable v: the offset 36028797018963968 is outside the source of ${size} bytes`);
    // An SPR of 12 bytes is the last record of the source.
    const last = new Uint8Array(size + 12);
    last.set(patch64(sparse, b.offsets.vdr.v! + 72, size));
    new DataView(last.buffer).setBigInt64(size, 12n);
    new DataView(last.buffer).setInt32(size + 8, 12);
    expect(readCdf(last).variables[0]!.sparse).toBe(true);
    expect(reject(last.subarray(0, size + 11))).toBe(`E_INPUT: the variable v: the offset ${size} is outside the source of ${size + 11} bytes`);
  });
  test("a bad field of a VXR rejects", () => {
    const at = vxr.B![0]!;
    const from = "the index of the variable B";
    expect(reject(patch32(built.bytes, at + 20, -1))).toBe(`E_INPUT: ${from}: the VXR at offset ${at} gives the entry count -1`);
    expect(reject(patch32(built.bytes, at + 24, 2))).toBe(`E_INPUT: ${from}: the VXR at offset ${at} gives 2 used entries of 1`);
    expect(reject(patch32(built.bytes, at + 24, -1))).toBe(`E_INPUT: ${from}: the VXR at offset ${at} gives -1 used entries of 1`);
    expect(reject(patch32(built.bytes, at + 28, -1))).toBe(`E_INPUT: ${from}: the VXR at offset ${at} gives the records -1 to 2; the variable has the records 0 to 2`);
    expect(reject(patch32(built.bytes, at + 28, 3))).toBe(`E_INPUT: ${from}: the VXR at offset ${at} gives the records 3 to 2; the variable has the records 0 to 2`);
    expect(reject(patch32(built.bytes, at + 32, 3))).toBe(`E_INPUT: ${from}: the VXR at offset ${at} gives the records 0 to 3; the variable has the records 0 to 2`);
    expect(readCdf(patch32(built.bytes, at + 28, 2)).variables[1]!.segments[0]!.first).toBe(2);
    const b = buildCdf({ variables: [{ name: "v", type: CDF_INT4, records: [[1]], compression: 5 }] });
    const cvvr = b.offsets.data.v![0]!;
    const room = Number(new DataView(b.bytes.buffer).getBigInt64(cvvr)) - 24;
    expect(reject(patch64(b.bytes, cvvr + 16, room + 1))).toBe(`E_INPUT: the CVVR at offset ${cvvr} gives the compressed size ${room + 1}; the record has room for ${room} bytes`);
    expect(reject(patch64(b.bytes, cvvr + 16, -1))).toBe(`E_INPUT: the CVVR at offset ${cvvr} gives the compressed size -1; the record has room for ${room} bytes`);
    expect(readCdf(patch64(b.bytes, cvvr + 16, 0)).variables[0]!.segments[0]!.bytes).toBe(0);
    expect(readCdf(patch64(b.bytes, cvvr + 16, room)).variables[0]!.segments[0]!.bytes).toBe(room);
    expect(reject(patch64(b.bytes, cvvr, 23))).toBe(`E_INPUT: the CVVR record at offset ${cvvr} has the size 23; the smallest size is 24`);
    expect(data.B).toHaveLength(1);
  });
  test("a bad field of an ADR or of an AEDR rejects", () => {
    const at = adr.Project!;
    expect(reject(patch32(built.bytes, at + 28, 5))).toBe(`E_INPUT: the ADR at offset ${at} gives the unknown scope 5`);
    expect(reject(patch32(built.bytes, at + 28, 0))).toBe(`E_INPUT: the ADR at offset ${at} gives the unknown scope 0`);
    expect(reject(patch32(built.bytes, at + 68, 0))).toBe(`E_INPUT: the ADR at offset ${at} has a name with no character`);
    const entry = aedr.Project![1]!;
    expect(reject(patch32(built.bytes, entry + 24, 99))).toBe("E_INPUT: an entry of the attribute Project gives the unknown data type 99");
    expect(reject(patch32(built.bytes, entry + 32, 0))).toBe("E_INPUT: an entry of the attribute Project gives the element count 0");
    expect(reject(patch32(built.bytes, entry + 32, 3))).toBe(`E_INPUT: the AgrEDR record at offset ${entry} has the size 64; its fields need 68 bytes`);
    expect(readCdf(patch32(built.bytes, entry + 32, 1)).attributes[0]!.entries[1]!.value).toEqual([7]);
    // A variable attribute of the assumed scope 4 is a variable attribute.
    expect(readCdf(patch32(built.bytes, adr.UNITS! + 28, 4)).variables[1]!.attributes[0]!.name).toBe("UNITS");
    // The entries of a global attribute in its second list come after the entries of its first list.
    const moved = patch32(built.bytes, adr.UNITS! + 28, 1);
    expect(readCdf(moved).attributes[1]).toEqual({ name: "UNITS", entries: [{ entry: 0, type: "CDF_CHAR", value: "ms" }, { entry: 1, type: "CDF_CHAR", value: "nT" }] });
  });
});

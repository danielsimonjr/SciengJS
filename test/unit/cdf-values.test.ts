/** The value reader of the CDF stage: each number type, the two byte orders, the two majorities, the index and gzip. */
import { describe, expect, test } from "bun:test";
import { gzipSync } from "node:zlib";
import { readCdf } from "../../src/cdf/records.ts";
import { MAX_VALUE_BYTES, readValues, rowPositions, valuesInRecord } from "../../src/cdf/values.ts";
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
  CDF_UINT1,
  CDF_UINT2,
  CDF_UINT4,
  patch32,
  patch64,
  type CdfSpec,
  type VariableSpec,
} from "../support/cdf-files.ts";
import { rejection } from "../support/rejections.ts";

const read = (bytes: Uint8Array, name = "v") => {
  const file = readCdf(bytes);
  return readValues(bytes, file, file.variables.find((variable) => variable.name === name)!);
};
const numbers = (spec: CdfSpec, name = "v") => [...read(buildCdf(spec).bytes, name).values.numbers];
const reject = (bytes: Uint8Array, name = "v") => {
  const err = rejection(() => read(bytes, name));
  return `${err.code}: ${err.message}`;
};
const one = (variable: Partial<VariableSpec> & Pick<VariableSpec, "type" | "records">, more: Partial<CdfSpec> = {}): CdfSpec => ({ ...more, variables: [{ name: "v", ...variable }] });

describe("readValues: the data types", () => {
  for (const encoding of [1, 6]) {
    test(`each number type gives its values in the encoding ${encoding}`, () => {
      const cases: Array<[number, number[]]> = [
        [CDF_INT1, [-128, -1, 127]],
        [CDF_BYTE, [-128, 5, 127]],
        [CDF_INT2, [-32768, 258, 32767]],
        [CDF_INT4, [-2147483648, 16909060, 2147483647]],
        [CDF_UINT1, [0, 128, 255]],
        [CDF_UINT2, [0, 258, 65535]],
        [CDF_UINT4, [0, 16909060, 4294967295]],
        [CDF_REAL4, [1.5, -0.25, 3.0e10]],
        [CDF_FLOAT, [1.5, -0.25, 16777216]],
        [CDF_REAL8, [Math.PI, -1e-300, 1e300]],
        [CDF_DOUBLE, [Math.E, 0, -2.5]],
        [CDF_EPOCH, [63113904000000, 63113904000001.5, 0]],
      ];
      for (const [type, values] of cases) {
        const out = read(buildCdf(one({ type, records: values.map((value) => [value]) }, { encoding })).bytes);
        const column = one({ type, dims: [2, 2], records: [[values[0]!, values[2]!, values[1]!, 0]] }, { encoding, majority: "column" });
        expect(numbers(column)).toEqual([...out.values.numbers, 0]);
        expect([type, ...out.values.numbers]).toEqual([type, ...values.map((value) => (type === CDF_REAL4 ? Math.fround(value) : value))]);
        expect([out.warnings, out.values.records, out.values.perRecord, out.values.missing, out.values.exact, out.values.pico]).toEqual([[], 3, 1, 0, undefined, undefined]);
      }
    });
    test(`a whole number of 64 bits keeps each digit in the encoding ${encoding}`, () => {
      for (const type of [CDF_INT8, CDF_TIME_TT2000]) {
        const out = read(buildCdf(one({ type, records: [[-9223372036854775808n], [9007199254740993n], [-7n]] }, { encoding })).bytes).values;
        expect([...out.exact!]).toEqual([-9223372036854775808n, 9007199254740993n, -7n]);
        expect([...out.numbers]).toEqual([-9223372036854775808, 9007199254740992, -7]);
      }
    });
    test(`an EPOCH16 value gives its seconds and its picoseconds in the encoding ${encoding}`, () => {
      const out = read(buildCdf(one({ type: CDF_EPOCH16, records: [[63113904000, 5e11], [63113904001, 25]] }, { encoding })).bytes).values;
      expect([[...out.numbers], [...out.pico!], out.exact]).toEqual([[63113904000, 63113904001], [5e11, 25], undefined]);
    });
  }
  test("a string variable rejects", () => {
    expect(reject(buildCdf(one({ type: CDF_CHAR, elements: 2, records: ["ab"] })).bytes)).toBe("E_INPUT: the variable v has the string type CDF_CHAR; the value reader reads the number types and the time types");
  });
  test("a value of more than one element gives each element", () => {
    expect(numbers(one({ type: CDF_INT2, elements: 2, dims: [2], records: [[1, 2, 3, 4], [5, 6, 7, 8]] }))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe("readValues: the dimensions and the majority", () => {
  test("the count of values in a record is the product of the dimensions that have variance", () => {
    const sizes = (dims: number[], dimVarys?: boolean[]) => valuesInRecord(readCdf(buildCdf(one({ type: CDF_INT1, dims, ...(dimVarys === undefined ? {} : { dimVarys }), records: [] })).bytes).variables[0]!);
    expect([sizes([]), sizes([3]), sizes([2, 3]), sizes([2, 3, 4]), sizes([2, 3, 4], [true, false, true]), sizes([2, 3], [false, false])]).toEqual([1, 3, 6, 24, 8, 1]);
  });
  test("the row position of each value of a record in column order", () => {
    // Two rows and three columns: the positions in the file are (0,0), (1,0), (0,1), (1,1), (0,2) and (1,2).
    expect([...rowPositions([2, 3])]).toEqual([0, 3, 1, 4, 2, 5]);
    expect([...rowPositions([3, 2])]).toEqual([0, 2, 4, 1, 3, 5]);
    expect([...rowPositions([4])]).toEqual([0, 1, 2, 3]);
    expect([...rowPositions([])]).toEqual([0]);
    expect([...rowPositions([2, 1, 2])]).toEqual([0, 2, 1, 3]);
  });
  test("a file of row majority gives the values in the order of the file", () => {
    expect(numbers(one({ type: CDF_INT2, dims: [2, 3], records: [[0, 1, 2, 10, 11, 12], [100, 101, 102, 110, 111, 112]] }))).toEqual([0, 1, 2, 10, 11, 12, 100, 101, 102, 110, 111, 112]);
  });
  test("a file of column majority gives the values in row order", () => {
    // The value at the indexes i and j is 10 i + j. In the file, the first index changes fastest.
    expect(numbers(one({ type: CDF_INT2, dims: [2, 3], records: [[0, 10, 1, 11, 2, 12], [100, 110, 101, 111, 102, 112]] }, { majority: "column" }))).toEqual([0, 1, 2, 10, 11, 12, 100, 101, 102, 110, 111, 112]);
    // Three dimensions of 2, 3 and 2: the value is 100 i + 10 j + k.
    const column: number[] = [];
    for (let k = 0; k < 2; k++) for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) column.push(100 * i + 10 * j + k);
    const row: number[] = [];
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 2; k++) row.push(100 * i + 10 * j + k);
    expect(numbers(one({ type: CDF_INT2, dims: [2, 3, 2], records: [column] }, { majority: "column" }))).toEqual(row);
    // The elements of one value stay together.
    expect(numbers(one({ type: CDF_INT2, elements: 2, dims: [2, 2], records: [[1, 2, 5, 6, 3, 4, 7, 8]] }, { majority: "column" }))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
  test("a dimension with no variance holds one value, in each majority", () => {
    for (const majority of ["row", "column"] as const) {
      const out = read(buildCdf(one({ type: CDF_INT2, dims: [2, 3], dimVarys: [false, true], records: [[7, 8, 9]] }, { majority })).bytes).values;
      expect([out.perRecord, ...out.numbers]).toEqual([3, 7, 8, 9]);
    }
    expect(numbers(one({ type: CDF_INT2, dims: [2, 3, 2], dimVarys: [true, false, true], records: [[0, 100, 1, 101]] }, { majority: "column" }))).toEqual([0, 1, 100, 101]);
  });
  test("an rVariable uses the dimensions of the GDR", () => {
    expect(numbers({ majority: "column", rDims: [2, 2], variables: [{ name: "v", kind: "r", type: CDF_REAL8, records: [[1, 3, 2, 4]] }] })).toEqual([1, 2, 3, 4]);
  });
  test("a variable with no record variance holds one record", () => {
    const out = read(buildCdf(one({ type: CDF_INT4, recordVariance: false, dims: [2], records: [[5, 6]] })).bytes).values;
    expect([out.records, ...out.numbers]).toEqual([1, 5, 6]);
    const two = buildCdf(one({ type: CDF_INT4, recordVariance: false, records: [[5], [6]] }));
    expect(reject(two.bytes)).toBe("E_INPUT: the index of the variable v gives the record 1; a variable with no record variance has one record");
    expect(read(buildCdf(one({ type: CDF_INT4, recordVariance: false, records: [] })).bytes).values.records).toBe(0);
  });
});

describe("readValues: the index", () => {
  const records = [[1], [2], [3], [4], [5], [6]];
  test("the rows of records of two or more entries give one list, in each order of the entries", () => {
    expect(numbers(one({ type: CDF_INT2, records, ranges: [[0, 1], [2, 4], [5, 5]] }))).toEqual([1, 2, 3, 4, 5, 6]);
    expect(numbers(one({ type: CDF_INT2, records, ranges: [[5, 5], [0, 1], [2, 4]] }))).toEqual([1, 2, 3, 4, 5, 6]);
    expect(numbers(one({ type: CDF_INT2, records, ranges: [[3, 5], [0, 2]], levels: true }))).toEqual([1, 2, 3, 4, 5, 6]);
  });
  test("a record that no entry gives has no value, with one warning", () => {
    const out = read(buildCdf(one({ type: CDF_INT2, records, ranges: [[1, 2], [5, 5]] })).bytes);
    expect([...out.values.numbers]).toEqual([Number.NaN, 2, 3, Number.NaN, Number.NaN, 6]);
    expect([out.values.missing, out.warnings]).toEqual([3, ["the variable v has no stored value for 3 of its 6 records"]]);
    const single = read(buildCdf(one({ type: CDF_INT2, records: [[1], [2]], ranges: [[0, 0]] })).bytes);
    expect([[...single.values.numbers], single.warnings]).toEqual([[1, Number.NaN], ["the variable v has no stored value for 1 of its 2 records"]]);
    const exact = read(buildCdf(one({ type: CDF_INT8, records: [[1n], [2n]], ranges: [[1, 1]] })).bytes).values;
    expect([[...exact.numbers], [...exact.exact!]]).toEqual([[Number.NaN, 2], [0n, 2n]]);
    const none = read(buildCdf(one({ type: CDF_EPOCH16, records: [], maxRec: 1 })).bytes);
    expect([[...none.values.numbers], [...none.values.pico!], none.warnings]).toEqual([[Number.NaN, Number.NaN], [Number.NaN, Number.NaN], ["the variable v has no stored value for 2 of its 2 records"]]);
  });
  test("a record that two entries give rejects", () => {
    expect(reject(buildCdf(one({ type: CDF_INT2, records, ranges: [[0, 2], [2, 5]] })).bytes)).toBe("E_INPUT: the index of the variable v gives the record 2 two times");
    expect(reject(buildCdf(one({ type: CDF_INT2, records, ranges: [[3, 5], [0, 4]] })).bytes)).toBe("E_INPUT: the index of the variable v gives the record 3 two times");
  });
  test("a VVR that is too short for its records rejects, and a longer VVR is read", () => {
    const b = buildCdf(one({ type: CDF_INT4, records: [[1], [2]] }));
    const more = patch32(patch32(b.bytes, b.offsets.vdr.v! + 24, 2), b.offsets.vxr.v![0]! + 32, 2);
    expect(reject(more)).toBe("E_INPUT: the VVR of the records 0 to 2 of the variable v has 8 bytes; the records need 12");
    const fewer = patch32(patch32(b.bytes, b.offsets.vdr.v! + 24, 0), b.offsets.vxr.v![0]! + 32, 0);
    expect([...read(fewer).values.numbers]).toEqual([1]);
  });
  test("the stored size has a limit, and the check comes before an array", () => {
    expect(MAX_VALUE_BYTES).toBe(16777216);
    expect(read(buildCdf(one({ type: CDF_REAL8, dims: [1024, 2048], records: [], maxRec: 0 })).bytes).values.numbers).toHaveLength(2097152);
    expect(reject(buildCdf(one({ type: CDF_REAL8, dims: [1024, 2049], records: [], maxRec: 0 })).bytes)).toBe("E_LIMIT: the variable v stores 16785408 bytes; the limit is 16777216");
    expect(reject(buildCdf(one({ type: CDF_INT1, records: [], maxRec: 16777216 })).bytes)).toBe("E_LIMIT: the variable v stores 16777217 bytes; the limit is 16777216");
    expect(reject(buildCdf(one({ type: CDF_INT1, elements: 16777217, records: [], maxRec: 0 })).bytes)).toBe("E_LIMIT: the variable v stores 16777217 bytes; the limit is 16777216");
    const huge = buildCdf(one({ type: CDF_EPOCH16, elements: 2147483647, dims: new Array(10).fill(2147483647), records: [], maxRec: 2147483646 }));
    expect(reject(huge.bytes)).toBe("E_LIMIT: the variable v stores 1.5391408584460395e+113 bytes; the limit is 16777216");
  });
  test("a variable with sparse records rejects", () => {
    expect(reject(buildCdf(one({ type: CDF_INT4, records: [[1]], sparse: 1 })).bytes)).toBe("E_UNSUPPORTED: the variable v has sparse records; the reader does not read them");
  });
});

describe("readValues: gzip", () => {
  const records = Array.from({ length: 400 }, (_, k) => [k * 0.5, -k]);
  test("a gzip variable gives the values of its CVVR records", () => {
    for (const encoding of [1, 6]) {
      const out = read(buildCdf(one({ type: CDF_REAL8, dims: [2], records, compression: 5, ranges: [[0, 99], [100, 399]] }, { encoding })).bytes);
      expect(out.warnings).toEqual([]);
      expect([...out.values.numbers]).toEqual(records.flat());
    }
  });
  test("a gzip variable can hold a VVR", () => {
    expect(numbers(one({ type: CDF_REAL8, dims: [2], records, compression: 5, ranges: [[0, 99], [100, 399]], plain: [1] }))).toEqual(records.flat());
  });
  test("an unsupported compression rejects with its name", () => {
    const names = [16, 9].map((compression) => reject(buildCdf(one({ type: CDF_INT4, records: [[1]], compression })).bytes));
    expect(names).toEqual(["zstd", "unknown"].map((name) => `E_UNSUPPORTED: the variable v has the compression ${name}; the reader reads RLE, Huffman, adaptive Huffman and gzip`));
    // The compression type 0 in a CPR is no compression: the VVR is read.
    expect(numbers(one({ type: CDF_INT4, records: [[1]], compression: 0 }))).toEqual([1]);
  });
  test("a CVVR in a variable with no gzip compression rejects", () => {
    const b = buildCdf(one({ type: CDF_INT4, records: [[1]], compression: 5 }));
    expect(reject(patch32(b.bytes, b.offsets.vdr.v! + 44, 1))).toBe("E_INPUT: the variable v has a CVVR and no gzip compression");
    expect(reject(patch32(b.bytes, b.offsets.cpr.v! + 12, 0))).toBe("E_INPUT: the variable v has a CVVR and no gzip compression");
  });
  test("a stream with a wrong expanded size rejects", () => {
    const three = buildCdf(one({ type: CDF_INT4, records: [[1], [2], [3]], compression: 5 }));
    const message = (first: number, last: number, need: number) => `E_INPUT: the gzip stream of the records ${first} to ${last} of the variable v does not expand to the ${need} bytes of its records`;
    // The stream holds 12 bytes, and the entry gives two records.
    expect(reject(patch32(three.bytes, three.offsets.vxr.v![0]! + 32, 1))).toBe(message(0, 1, 8));
    // The stream holds 12 bytes, and the entry gives four records.
    expect(reject(patch32(patch32(three.bytes, three.offsets.vdr.v! + 24, 3), three.offsets.vxr.v![0]! + 32, 3))).toBe(message(0, 3, 16));
  });
  test("a stream that is not gzip rejects", () => {
    const b = buildCdf(one({ type: CDF_INT4, records: [[1], [2], [3]], compression: 5 }));
    const at = b.offsets.data.v![0]! + 24;
    const bad = b.bytes.slice();
    bad[at] = 0x78;
    expect(reject(bad)).toBe("E_INPUT: the gzip stream of the records 0 to 2 of the variable v does not expand to the 12 bytes of its records");
    // A stream with a wrong check value.
    const size = Number(new DataView(b.bytes.buffer).getBigInt64(b.offsets.data.v![0]! + 16));
    const crc = b.bytes.slice();
    crc[at + size - 8] = crc[at + size - 8]! ^ 0xff;
    expect(reject(crc)).toBe("E_INPUT: the gzip stream of the records 0 to 2 of the variable v does not expand to the 12 bytes of its records");
    // A compressed size of zero.
    expect(reject(patch64(b.bytes, b.offsets.data.v![0]! + 16, 0))).toBe("E_INPUT: the gzip stream of the records 0 to 2 of the variable v does not expand to the 12 bytes of its records");
  });
  test("a stream that expands to much more than its records rejects with no large array", () => {
    // 64 MiB of zero bytes in about 65 kB. The records of the variable need 4 bytes.
    const bomb = new Uint8Array(gzipSync(new Uint8Array(64 * 1024 * 1024)));
    const b = buildCdf(one({ type: CDF_INT4, records: [[1]], compression: 5 }));
    const cvvr = b.offsets.data.v![0]!;
    const out = new Uint8Array(b.bytes.byteLength + 24 + bomb.length);
    out.set(b.bytes);
    const at = b.bytes.byteLength;
    const view = new DataView(out.buffer);
    view.setBigInt64(at, BigInt(24 + bomb.length));
    view.setInt32(at + 8, 13);
    view.setBigInt64(at + 16, BigInt(bomb.length));
    out.set(bomb, at + 24);
    view.setBigInt64(b.offsets.vxr.v![0]! + 36, BigInt(at));
    expect(cvvr).toBeLessThan(at);
    const before = process.memoryUsage().arrayBuffers;
    expect(reject(out)).toBe("E_INPUT: the gzip stream of the records 0 to 0 of the variable v does not expand to the 4 bytes of its records");
    expect(process.memoryUsage().arrayBuffers - before).toBeLessThan(8 * 1024 * 1024);
  });
});

test("an empty column-major variable needs no row map", () => {
  const { bytes } = buildCdf(one({ type: CDF_INT1, dims: [2, 2], records: [] }, { majority: "column" }));
  const file = readCdf(bytes);
  const variable = { ...file.variables[0]!, dims: [4096, 4097] };
  expect(readValues(bytes, file, variable).values.numbers.byteLength).toBe(0);
});

test("the CDF row map rejects a record over the value limit", () => {
  expect(() => rowPositions([4096, 4097])).toThrow(expect.objectContaining({ code: "E_LIMIT" }));
});

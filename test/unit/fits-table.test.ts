/** The table reader of the FITS stage: the TFORM values, the table keywords, and the values of a column against bytes computed by hand. */
import { describe, expect, test } from "bun:test";
import { readFits } from "../../src/fits/reader.ts";
import { describeTable, ELEMENT_BYTES, isDrawable, MAX_FIELDS, readAsciiFormat, readAsciiNumber, readBinaryFormat, readColumn } from "../../src/fits/table.ts";
import { ascii, card, extensionCards, join, primaryCards, rawCard, unit } from "../support/fits-files.ts";
import { asciiTable, binaryTable } from "../support/fits-table-files.ts";
import { rejection } from "../support/rejections.ts";

const empty = unit(primaryCards(8, []));
const NAN = Number.NaN;
const fault = (fn: () => unknown) => {
  const err = rejection(fn);
  return `${err.code}: ${err.message}`;
};
/** The table of unit 1 of a file with an empty primary unit. */
const table = (extension: Uint8Array) => describeTable(readFits(join(empty, extension)).units[1]!);
/** The values of one column of unit 1, by its number from 1. */
const column = (extension: Uint8Array, number = 1): number[] => {
  const bytes = join(empty, extension);
  const read = readFits(bytes).units[1]!;
  const described = describeTable(read);
  return [...readColumn(bytes, read, described, described.columns[number - 1]!)];
};
/** A binary table from its cards after TFIELDS and its raw data bytes. */
const raw = (rowBytes: number, rows: number, fields: number, cards: string[], data: number[], pcount = 0) =>
  unit([...extensionCards("BINTABLE", 8, [rowBytes, rows], pcount), card("TFIELDS", fields), ...cards], new Uint8Array(data));
/** An ASCII table from its cards after TFIELDS and its text. */
const text = (rowBytes: number, rows: number, fields: number, cards: string[], data: string) =>
  unit([...extensionCards("TABLE", 8, [rowBytes, rows]), card("TFIELDS", fields), ...cards], ascii(data));

describe("readBinaryFormat", () => {
  test("a format is an optional repeat count and one type letter", () => {
    expect(readBinaryFormat("E")).toEqual({ repeat: 1, letter: "E", bytes: 4 });
    expect(readBinaryFormat("1D")).toEqual({ repeat: 1, letter: "D", bytes: 8 });
    expect(readBinaryFormat("3J")).toEqual({ repeat: 3, letter: "J", bytes: 12 });
    expect(readBinaryFormat("0I")).toEqual({ repeat: 0, letter: "I", bytes: 0 });
    expect(readBinaryFormat("12A  ")).toEqual({ repeat: 12, letter: "A", bytes: 12 });
  });
  test("each letter has its byte count", () => {
    expect(ELEMENT_BYTES).toEqual({ L: 1, X: 1, B: 1, I: 2, J: 4, K: 8, A: 1, E: 4, D: 8, C: 8, M: 16, P: 8, Q: 16 });
    expect("LXBIJKAEDCMPQ".split("").map((letter) => readBinaryFormat(`2${letter}`)?.bytes)).toEqual([2, 1, 2, 4, 8, 16, 2, 8, 16, 16, 32, undefined, undefined]);
  });
  test("a field of X has one byte for each 8 bits", () => {
    expect([0, 1, 8, 9, 16, 17].map((bits) => readBinaryFormat(`${bits}X`)!.bytes)).toEqual([0, 1, 1, 2, 2, 3]);
  });
  test("P and Q take the repeat count 0 or 1, and text after the letter", () => {
    expect(readBinaryFormat("1PE(100)")).toEqual({ repeat: 1, letter: "P", bytes: 8 });
    expect(readBinaryFormat("PJ")).toEqual({ repeat: 1, letter: "P", bytes: 8 });
    expect(readBinaryFormat("0QD")).toEqual({ repeat: 0, letter: "Q", bytes: 0 });
    expect(readBinaryFormat("1QD(5)")).toEqual({ repeat: 1, letter: "Q", bytes: 16 });
    expect(readBinaryFormat("2PE")).toBeUndefined();
  });
  test("text after the letter is permitted for A only, with P and Q", () => {
    expect(readBinaryFormat("20A10")).toEqual({ repeat: 20, letter: "A", bytes: 20 });
    for (const bad of ["1E5", "EE", "", "1", "e", "1 E", "-1E", "1.5E", "Z", "1F", " 1E", "1234567890E"]) expect(readBinaryFormat(bad)).toBeUndefined();
    expect(readBinaryFormat("123456789B")).toEqual({ repeat: 123456789, letter: "B", bytes: 123456789 });
  });
});

describe("readAsciiFormat", () => {
  test("the forms are Aw, Iw, Fw.d, Ew.d and Dw.d", () => {
    expect(readAsciiFormat("A8")).toEqual({ letter: "A", width: 8, decimals: 0 });
    expect(readAsciiFormat("I10 ")).toEqual({ letter: "I", width: 10, decimals: 0 });
    expect(readAsciiFormat("F10.3")).toEqual({ letter: "F", width: 10, decimals: 3 });
    expect(readAsciiFormat("E15.7")).toEqual({ letter: "E", width: 15, decimals: 7 });
    expect(readAsciiFormat("D25.17")).toEqual({ letter: "D", width: 25, decimals: 17 });
    expect(readAsciiFormat("F5.0")).toEqual({ letter: "F", width: 5, decimals: 0 });
  });
  test("another form is no format", () => {
    for (const bad of ["", "A", "I", "F10", "E8", "D8", "A8.2", "I4.1", "F0.0", "A0", "f8.3", "G10.3", "F8.", "F.3", "F8.3x", " F8.3", "8F", "F-8.3", "F1234567890.1", "F8.1234567890"]) {
      expect(readAsciiFormat(bad)).toBeUndefined();
    }
  });
});

describe("readAsciiNumber", () => {
  test("an integer field", () => {
    expect(["12", "  -7 ", "+3", "007"].map((field) => readAsciiNumber(field, "I", 0))).toEqual([12, -7, 3, 7]);
    expect(["1.5", "1E3", "1 2", "-", "abc", "0x10"].map((field) => readAsciiNumber(field, "I", 0))).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
  });
  test("a real field with a decimal point", () => {
    expect(["12.5", " -0.25", "+.5", "3.", "1.5E3", "1.5E+3", "25.0E-1", "1.5D3", "2.5d-1", "1.e2"].map((field) => readAsciiNumber(field, "F", 3))).toEqual([12.5, -0.25, 0.5, 3, 1500, 1500, 2.5, 1500, 0.25, 100]);
  });
  test("a real field with no decimal point has an implied point", () => {
    expect(readAsciiNumber("12345", "F", 3)).toBe(12.345);
    expect(readAsciiNumber("-5", "F", 2)).toBe(-0.05);
    expect(readAsciiNumber("12345", "F", 0)).toBe(12345);
    expect(readAsciiNumber("125E2", "E", 1)).toBe(1250);
    expect(readAsciiNumber("125D-1", "D", 1)).toBe(1.25);
    expect(readAsciiNumber("12345", "I", 0)).toBe(12345);
  });
  test("a blank field has no value, and a text that is not a number is a fault", () => {
    expect(readAsciiNumber("     ", "F", 3)).toBeNaN();
    expect(readAsciiNumber("", "I", 0)).toBeNaN();
    expect(["1.2.3", ".", "E5", "1E", "1.5E3.0", "1 .5", "NaN", "Infinity", "--1", "1.5F3", "+", "1e+"].map((field) => readAsciiNumber(field, "E", 2))).toEqual(new Array(12).fill(undefined));
    expect(readAsciiNumber("\t1.5", "F", 1)).toBeUndefined();
    // An exponent needs its letter: the standard gives no form with a sign only.
    expect(["1.5+3", "1.5-3", "15-3"].map((field) => readAsciiNumber(field, "E", 1))).toEqual([undefined, undefined, undefined]);
  });
  test("a number over the range of a double is infinite", () => {
    expect(readAsciiNumber("1.0E999", "E", 1)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("describeTable", () => {
  test("a binary table gives each column with its position", () => {
    const described = table(
      binaryTable([
        { form: "1E", name: "TIME", unit: "s", values: [1] },
        { form: "D", name: "FLUX", values: [2], more: [["TSCAL#", 2], ["TZERO#", 10]] },
        { form: "8A", values: ["abcdefgh"] },
        { form: "I", name: "N", values: [3], more: [["TNULL#", -99]] },
      ]),
    );
    expect(described).toEqual({
      unit: 1,
      ascii: false,
      rowBytes: 22,
      rows: 1,
      columns: [
        { number: 1, name: "TIME", format: "1E", unit: "s", letter: "E", repeat: 1, offset: 0, width: 4, decimals: 0, scale: 1, zero: 0 },
        { number: 2, name: "FLUX", format: "D", letter: "D", repeat: 1, offset: 4, width: 8, decimals: 0, scale: 2, zero: 10 },
        { number: 3, format: "8A", letter: "A", repeat: 8, offset: 12, width: 8, decimals: 0, scale: 1, zero: 0 },
        { number: 4, name: "N", format: "I", letter: "I", repeat: 1, offset: 20, width: 2, decimals: 0, scale: 1, zero: 0, nullValue: -99 },
      ],
    });
  });
  test("an ASCII table gives each column with its position", () => {
    const described = table(asciiTable([{ form: "F8.3", name: "MAG", unit: "mag", fields: ["12.5"] }, { form: "I4", fields: ["7"], more: [["TNULL#", "-99"]] }, { form: "A3", name: "ID", fields: ["abc"] }]));
    expect(described).toEqual({
      unit: 1,
      ascii: true,
      rowBytes: 17,
      rows: 1,
      columns: [
        { number: 1, name: "MAG", format: "F8.3", unit: "mag", letter: "F", repeat: 1, offset: 0, width: 8, decimals: 3, scale: 1, zero: 0 },
        { number: 2, format: "I4", letter: "I", repeat: 1, offset: 9, width: 4, decimals: 0, scale: 1, zero: 0, nullValue: "-99" },
        { number: 3, name: "ID", format: "A3", letter: "A", repeat: 1, offset: 14, width: 3, decimals: 0, scale: 1, zero: 0 },
      ],
    });
  });
  test("a table with no column and a table with a heap are good", () => {
    expect(table(raw(0, 0, 0, [], [])).columns).toEqual([]);
    expect(table(raw(8, 1, 1, [card("TFORM1", "1PE(3)")], new Array(20).fill(0), 12)).columns[0]).toMatchObject({ letter: "P", width: 8 });
    expect(MAX_FIELDS).toBe(999);
    // The first card of a keyword is the card of the reader, as in each other part of the stage.
    expect(table(raw(4, 0, 1, [card("TFORM1", "J"), card("TFORM1", "D"), card("TTYPE1", "A"), card("TTYPE1", "B")], [])).columns[0]).toMatchObject({ format: "J", name: "A" });
  });
  test("the shape keywords of a table", () => {
    const cards = (bitpix: number, axes: number[], pcount = 0, gcount = 1, kind = "BINTABLE") => unit([...extensionCards(kind, bitpix, axes, pcount, gcount), card("TFIELDS", 0)]);
    expect(fault(() => table(cards(16, [0, 0])))).toBe("E_INPUT: unit 1: BITPIX of a table must be 8; it is 16");
    expect(fault(() => table(cards(8, [0])))).toBe("E_INPUT: unit 1: NAXIS of a table must be 2; it is 1");
    expect(fault(() => table(cards(8, [0, 0, 0])))).toBe("E_INPUT: unit 1: NAXIS of a table must be 2; it is 3");
    expect(fault(() => table(cards(8, [0, 0], 0, 0)))).toBe("E_INPUT: unit 1: GCOUNT of a table must be 1; it is 0");
    expect(fault(() => table(cards(8, [0, 0], 0, 2)))).toBe("E_INPUT: unit 1: GCOUNT of a table must be 1; it is 2");
    expect(fault(() => table(unit([...extensionCards("TABLE", 8, [1, 1], 1), card("TFIELDS", 0)], new Uint8Array(2))))).toBe("E_INPUT: unit 1: PCOUNT of an ASCII table must be 0; it is 1");
    expect(fault(() => describeTable(readFits(empty).units[0]!))).toBe("E_INPUT: unit 0 is an image unit, not a table");
  });
  test("TFIELDS is an integer from 0 to 999", () => {
    const fields = (value: string | number | boolean | undefined) => unit([...extensionCards("BINTABLE", 8, [0, 0]), ...(value === undefined ? [] : [card("TFIELDS", value)])]);
    expect(fault(() => table(fields(undefined)))).toBe("E_INPUT: unit 1: TFIELDS must be an integer from 0 to 999; the header has no such card");
    expect(fault(() => table(fields(-1)))).toBe("E_INPUT: unit 1: TFIELDS must be an integer from 0 to 999; it is -1");
    expect(fault(() => table(fields(1000)))).toBe("E_INPUT: unit 1: TFIELDS must be an integer from 0 to 999; it is 1000");
    expect(fault(() => table(fields(1.5)))).toBe("E_INPUT: unit 1: TFIELDS must be an integer from 0 to 999; it is 1.5");
    expect(fault(() => table(fields("2")))).toBe('E_INPUT: unit 1: TFIELDS must be an integer from 0 to 999; it is "2"');
    const wide = unit([...extensionCards("BINTABLE", 8, [999, 0]), card("TFIELDS", 999), ...Array.from({ length: 999 }, (_unused, i) => card(`TFORM${i + 1}`, "B"))]);
    expect(table(wide).columns.length).toBe(999);
    expect(table(wide).columns[998]).toMatchObject({ number: 999, offset: 998 });
  });
  test("TFORMn of a binary table", () => {
    expect(fault(() => table(raw(4, 0, 1, [], [])))).toBe("E_INPUT: unit 1: TFORM1 must be a string; the header has no such card");
    expect(fault(() => table(raw(4, 0, 1, [card("TFORM1", 4)], [])))).toBe("E_INPUT: unit 1: TFORM1 must be a string; it is 4");
    expect(fault(() => table(raw(4, 0, 2, [card("TFORM1", "E"), card("TFORM2", "1G")], [])))).toBe('E_INPUT: unit 1: TFORM2 is "1G"; the format of a binary table is a repeat count and one of the letters L, X, B, I, J, K, A, E, D, C, M, P, Q');
    expect(fault(() => table(raw(4, 0, 1, [card("TFORM1", "F8.3")], [])))).toContain("E_INPUT: unit 1: TFORM1 is \"F8.3\"; the format of a binary table");
  });
  test("the sum of the field widths of a binary table must be NAXIS1", () => {
    expect(fault(() => table(raw(11, 0, 2, [card("TFORM1", "E"), card("TFORM2", "D")], [])))).toBe("E_INPUT: unit 1: NAXIS1 is 11; the fields of the table have 12 bytes");
    expect(fault(() => table(raw(13, 0, 2, [card("TFORM1", "E"), card("TFORM2", "D")], [])))).toBe("E_INPUT: unit 1: NAXIS1 is 13; the fields of the table have 12 bytes");
    expect(table(raw(12, 0, 2, [card("TFORM1", "E"), card("TFORM2", "D")], [])).rowBytes).toBe(12);
  });
  test("TFORMn and TBCOLn of an ASCII table", () => {
    expect(fault(() => table(text(8, 0, 1, [card("TBCOL1", 1), card("TFORM1", "1E")], "")))).toBe('E_INPUT: unit 1: TFORM1 is "1E"; the format of an ASCII table is Aw, Iw, Fw.d, Ew.d or Dw.d');
    expect(fault(() => table(text(8, 0, 1, [card("TFORM1", "F8.3")], "")))).toBe("E_INPUT: unit 1: TBCOL1 must be an integer of 1 or more; the header has no such card");
    expect(fault(() => table(text(8, 0, 1, [card("TBCOL1", 0), card("TFORM1", "F8.3")], "")))).toBe("E_INPUT: unit 1: TBCOL1 must be an integer of 1 or more; it is 0");
    expect(fault(() => table(text(8, 0, 1, [card("TBCOL1", 1.5), card("TFORM1", "F8.3")], "")))).toBe("E_INPUT: unit 1: TBCOL1 must be an integer of 1 or more; it is 1.5");
    expect(fault(() => table(text(8, 0, 1, [card("TBCOL1", 2), card("TFORM1", "F8.3")], "")))).toBe("E_INPUT: unit 1: the field of column 1 ends at character 9; NAXIS1 is 8");
    expect(table(text(9, 0, 1, [card("TBCOL1", 2), card("TFORM1", "F8.3")], "")).columns[0]).toMatchObject({ offset: 1, width: 8 });
    expect(table(text(8, 0, 1, [card("TBCOL1", 1), card("TFORM1", "F8.3")], "")).columns[0]).toMatchObject({ offset: 0, width: 8 });
  });
  test("the other keywords of a column", () => {
    const one = (...cards: string[]) => () => table(raw(4, 0, 1, [card("TFORM1", "J"), ...cards], []));
    expect(fault(one(card("TTYPE1", 5)))).toBe("E_INPUT: unit 1: TTYPE1 must be a string; it is 5");
    expect(fault(one(card("TUNIT1", true)))).toBe("E_INPUT: unit 1: TUNIT1 must be a string; it is true");
    expect(fault(one(card("TSCAL1", 0)))).toBe("E_INPUT: unit 1: TSCAL1 must be a number that is not 0; it is 0");
    expect(fault(one(card("TSCAL1", "2")))).toBe('E_INPUT: unit 1: TSCAL1 must be a number that is not 0; it is "2"');
    expect(fault(one(card("TZERO1", "0")))).toBe('E_INPUT: unit 1: TZERO1 must be a number; it is "0"');
    expect(fault(one(card("TNULL1", 1.5)))).toBe("E_INPUT: unit 1: TNULL1 of a binary table must be an integer; it is 1.5");
    expect(fault(one(card("TNULL1", "x")))).toBe('E_INPUT: unit 1: TNULL1 of a binary table must be an integer; it is "x"');
    expect(fault(() => table(text(4, 0, 1, [card("TBCOL1", 1), card("TFORM1", "I4"), card("TNULL1", -99)], "")))).toBe("E_INPUT: unit 1: TNULL1 of an ASCII table must be a string; it is -99");
    expect(table(raw(4, 0, 1, [card("TFORM1", "J"), card("TSCAL1", -0.5), card("TZERO1", 0)], [])).columns[0]).toMatchObject({ scale: -0.5, zero: 0 });
    expect(table(raw(4, 0, 1, [card("TFORM1", "J"), card("TTYPE1", "A B  "), card("TUNIT1", "")], [])).columns[0]).toMatchObject({ name: "A B", unit: "" });
  });
});

describe("readColumn of a binary table", () => {
  test("B is an unsigned byte", () => {
    expect(column(raw(1, 4, 1, [card("TFORM1", "B")], [0x00, 0x7f, 0x80, 0xff]))).toEqual([0, 127, 128, 255]);
  });
  test("I is a signed integer of 16 bits, big-endian", () => {
    expect(column(raw(2, 4, 1, [card("TFORM1", "I")], [0x01, 0x02, 0xff, 0xfe, 0x80, 0x00, 0x7f, 0xff]))).toEqual([258, -2, -32768, 32767]);
  });
  test("J is a signed integer of 32 bits, big-endian", () => {
    expect(column(raw(4, 3, 1, [card("TFORM1", "1J")], [0x00, 0x01, 0x00, 0x02, 0xff, 0xff, 0xff, 0xfd, 0x80, 0x00, 0x00, 0x00]))).toEqual([65538, -3, -2147483648]);
  });
  test("K is a signed integer of 64 bits, when each value is a safe integer", () => {
    const data = [0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x02, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xfb, 0x00, 0x1f, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xe0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01];
    expect(column(raw(8, 4, 1, [card("TFORM1", "K")], data))).toEqual([4294967298, -5, 9007199254740991, -9007199254740991]);
    const over = [0, 0, 0, 0, 0, 0, 0, 1, 0x00, 0x20, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
    expect(fault(() => column(raw(8, 2, 1, [card("TFORM1", "K"), card("TTYPE1", "ID")], over)))).toBe('E_UNSUPPORTED: unit 1, row 2: the column "ID" holds an integer of 64 bits that is not a safe integer');
    const under = [0xff, 0xe0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
    expect(fault(() => column(raw(8, 1, 1, [card("TFORM1", "K")], under)))).toBe("E_UNSUPPORTED: unit 1, row 1: the column 1 holds an integer of 64 bits that is not a safe integer");
  });
  test("E is a floating point number of 32 bits, big-endian", () => {
    // 40490fdb is the nearest value to pi, c0200000 is -2.5, 7fc00000 is a NaN, 7f800000 is infinite.
    const data = [0x40, 0x49, 0x0f, 0xdb, 0xc0, 0x20, 0x00, 0x00, 0x7f, 0xc0, 0x00, 0x00, 0x7f, 0x80, 0x00, 0x00, 0x3f, 0x80, 0x00, 0x00];
    expect(column(raw(4, 5, 1, [card("TFORM1", "E")], data))).toEqual([3.1415927410125732, -2.5, NAN, NAN, 1]);
  });
  test("D is a floating point number of 64 bits, big-endian", () => {
    // 400921fb54442d18 is pi, bfb999999999999a is -0.1, fff0000000000000 is infinite.
    const data = [0x40, 0x09, 0x21, 0xfb, 0x54, 0x44, 0x2d, 0x18, 0xbf, 0xb9, 0x99, 0x99, 0x99, 0x99, 0x99, 0x9a, 0xff, 0xf0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
    expect(column(raw(8, 3, 1, [card("TFORM1", "D")], data))).toEqual([Math.PI, -0.1, NAN]);
  });
  test("a column starts at the sum of the widths before it, in each row", () => {
    const data = [0x09, 0x00, 0x05, 0x41, 0x20, 0x00, 0x00, 0x08, 0xff, 0xfb, 0xc1, 0x20, 0x00, 0x00];
    const cards = [card("TFORM1", "B"), card("TFORM2", "I"), card("TFORM3", "E")];
    expect(column(raw(7, 2, 3, cards, data), 1)).toEqual([9, 8]);
    expect(column(raw(7, 2, 3, cards, data), 2)).toEqual([5, -5]);
    expect(column(raw(7, 2, 3, cards, data), 3)).toEqual([10, -10]);
  });
  test("the value is TZERO plus TSCAL times the stored value", () => {
    expect(column(raw(2, 2, 1, [card("TFORM1", "I"), card("TZERO1", 32768)], [0x80, 0x00, 0x7f, 0xff]))).toEqual([0, 65535]);
    expect(column(raw(2, 2, 1, [card("TFORM1", "I"), card("TSCAL1", 0.5), card("TZERO1", 10)], [0x00, 0x03, 0xff, 0xfc]))).toEqual([11.5, 8]);
    expect(column(raw(4, 1, 1, [card("TFORM1", "E"), card("TSCAL1", 4), card("TZERO1", -1)], [0x3f, 0x80, 0x00, 0x00]))).toEqual([3]);
    expect(column(raw(1, 2, 1, [card("TFORM1", "B"), card("TSCAL1", 1e308)], [0, 100]))).toEqual([0, NAN]);
  });
  test("a stored integer equal to TNULL has no value", () => {
    expect(column(raw(1, 3, 1, [card("TFORM1", "B"), card("TNULL1", 255), card("TZERO1", 1)], [0, 255, 254]))).toEqual([1, NAN, 255]);
    expect(column(raw(2, 2, 1, [card("TFORM1", "I"), card("TNULL1", -1)], [0xff, 0xff, 0x00, 0x01]))).toEqual([NAN, 1]);
    expect(column(raw(4, 2, 1, [card("TFORM1", "J"), card("TNULL1", -2147483648)], [0x80, 0, 0, 0, 0, 0, 0, 0]))).toEqual([NAN, 0]);
    expect(column(raw(8, 2, 1, [card("TFORM1", "K"), card("TNULL1", 7)], [0, 0, 0, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 0, 0, 8]))).toEqual([NAN, 8]);
    // TNULL has no effect on a floating point column: 40e00000 is 7.
    expect(column(raw(4, 1, 1, [card("TFORM1", "E"), card("TNULL1", 7)], [0x40, 0xe0, 0x00, 0x00]))).toEqual([7]);
    // An integer over the safe range stays as text in the card: 8000000000000000 is the least integer of 64 bits.
    const least = rawCard("TNULL1  = -9223372036854775808");
    expect(column(raw(8, 2, 1, [card("TFORM1", "K"), least], [0x80, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 9]))).toEqual([NAN, 9]);
  });
  test("the rows start at the data of the unit, after the units before it", () => {
    const bytes = join(empty, unit([...extensionCards("IMAGE", 8, [2, 2])], new Uint8Array([9, 9, 9, 9])), raw(1, 2, 1, [card("TFORM1", "B")], [4, 5]));
    const file = readFits(bytes);
    const described = describeTable(file.units[2]!);
    expect([...readColumn(bytes, file.units[2]!, described, described.columns[0]!)]).toEqual([4, 5]);
    const moved = new Uint8Array(bytes.byteLength + 3);
    moved.set(bytes, 3);
    expect([...readColumn(moved.subarray(3), file.units[2]!, described, described.columns[0]!)]).toEqual([4, 5]);
  });
  test("a column of another type, and another repeat count, cannot be drawn", () => {
    const one = (form: string, bytes: number, more: string[] = []) => () => column(raw(bytes, 1, 1, [card("TFORM1", form), ...more], new Array(bytes).fill(0)));
    expect(fault(one("8A", 8, [card("TTYPE1", "NAME")]))).toBe('E_INPUT: unit 1: the column "NAME" has the format "8A"; a figure shows a number column of the type B, I, J, K, E or D with the repeat count 1');
    expect(fault(one("2E", 8))).toBe('E_INPUT: unit 1: the column 1 has the format "2E"; a figure shows a number column of the type B, I, J, K, E or D with the repeat count 1');
    expect(fault(one("0J", 0))).toContain('the column 1 has the format "0J"');
    for (const form of ["L", "X", "A", "C", "M"]) expect(fault(one(form, ELEMENT_BYTES[form]!))).toContain(`E_INPUT: unit 1: the column 1 has the format "${form}"`);
    expect(fault(one("1PE(4)", 8, [card("TTYPE1", "SPEC")]))).toBe('E_UNSUPPORTED: unit 1: the column "SPEC" has the format "1PE(4)"; the engine does not read a variable-length array');
    expect(fault(one("QD", 16))).toBe('E_UNSUPPORTED: unit 1: the column 1 has the format "QD"; the engine does not read a variable-length array');
  });
  test("isDrawable is true for the number types with the repeat count 1", () => {
    const described = table(binaryTable(["B", "I", "J", "K", "E", "D", "1E", "2E", "A", "L", "X", "C", "M", "PE", "0D"].map((form) => ({ form, values: [] }))));
    expect(described.columns.map((item) => isDrawable(described, item))).toEqual([true, true, true, true, true, true, true, false, false, false, false, false, false, false, false]);
    const asciiColumns = table(asciiTable(["I4", "F8.3", "E12.5", "D12.5", "A4"].map((form) => ({ form, fields: [] }))));
    expect(asciiColumns.columns.map((item) => isDrawable(asciiColumns, item))).toEqual([true, true, true, true, false]);
  });
});

describe("readColumn of an ASCII table", () => {
  test("each number form reads its field", () => {
    const file = asciiTable([
      { form: "I5", fields: ["  12", "-7"] },
      { form: "F8.3", fields: ["12.5", "-0.125"] },
      { form: "E10.3", fields: ["1.5E3", "2.5E-1"] },
      { form: "D10.3", fields: ["1.5D3", "-2.0D0"] },
    ]);
    expect(column(file, 1)).toEqual([12, -7]);
    expect(column(file, 2)).toEqual([12.5, -0.125]);
    expect(column(file, 3)).toEqual([1500, 0.25]);
    expect(column(file, 4)).toEqual([1500, -2]);
  });
  test("a field starts at TBCOL, in each row", () => {
    const cards = [card("TBCOL1", 2), card("TFORM1", "I2"), card("TBCOL2", 5), card("TFORM2", "F3.1")];
    expect(column(text(8, 2, 2, cards, "x12y3.5zx34y4.5z"), 1)).toEqual([12, 34]);
    expect(column(text(8, 2, 2, cards, "x12y3.5zx34y4.5z"), 2)).toEqual([3.5, 4.5]);
  });
  test("the scaling and the implied point apply", () => {
    expect(column(asciiTable([{ form: "F6.2", fields: ["1234", "5"], more: [["TSCAL#", 2], ["TZERO#", 1]] }]))).toEqual([25.68, 1.1]);
  });
  test("a blank field and a field equal to TNULL have no value", () => {
    expect(column(asciiTable([{ form: "F6.2", fields: ["1.5", "", "2.5"] }]))).toEqual([1.5, NAN, 2.5]);
    expect(column(asciiTable([{ form: "I5", fields: ["1", "-99", "3"], more: [["TNULL#", " -99 "]] }]))).toEqual([1, NAN, 3]);
    expect(column(asciiTable([{ form: "I5", fields: ["1", "***", "3"], more: [["TNULL#", "***"]] }]))).toEqual([1, NAN, 3]);
    expect(column(asciiTable([{ form: "E8.1", fields: ["1.0E999"] }]))).toEqual([NAN]);
  });
  test("a field that is not a number rejects with its row and its column", () => {
    expect(fault(() => column(asciiTable([{ form: "F6.2", name: "MAG", fields: ["1.5", "1.5x"] }])))).toBe('E_INPUT: unit 1, row 2: the field "  1.5x" of the column "MAG" is not a number of the format F6.2');
    expect(fault(() => column(asciiTable([{ form: "I3", fields: ["1.5"] }])))).toBe('E_INPUT: unit 1, row 1: the field "1.5" of the column 1 is not a number of the format I3');
    expect(fault(() => column(asciiTable([{ form: "A3", name: "ID", fields: ["abc"] }])))).toBe('E_INPUT: unit 1: the column "ID" has the format "A3"; a figure shows a number column of the type I, F, E or D');
  });
});

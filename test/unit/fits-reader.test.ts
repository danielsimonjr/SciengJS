/** The reader of the FITS stage: the units of a file, the mandatory cards and the size checks of the data. */
import { describe, expect, test } from "bun:test";
import { MAX_UNITS, readFits } from "../../src/fits/reader.ts";
import { arrayData, ascii, BLOCK, card, extensionCards, header, imageFile, join, primaryCards, rawCard, unit } from "../support/fits-files.ts";
import { rejection } from "../support/rejections.ts";

const reject = (bytes: Uint8Array) => {
  const err = rejection(() => readFits(bytes));
  return `${err.code}: ${err.message}`;
};
const empty = unit(primaryCards(8, []));

describe("readFits: the units", () => {
  test("a primary image gives one unit with its shape and its cards", () => {
    const file = readFits(imageFile(16, [4, 3], new Array(12).fill(1), [card("OBJECT", "M 31")]));
    expect(file.warnings).toEqual([]);
    expect(file.units).toHaveLength(1);
    const first = file.units[0]!;
    expect({ ...first, cards: first.cards.length }).toEqual({ index: 0, kind: "image", bitpix: 16, axes: [4, 3], pcount: 0, gcount: 1, dataOffset: BLOCK, dataBytes: 24, cards: 6 });
    expect(first.cards[5]).toEqual({ keyword: "OBJECT", value: "M 31" });
    expect(first.cards[0]).toEqual({ keyword: "SIMPLE", value: true, comment: "file conforms to the standard" });
  });
  test("each extension follows the padded data of the unit before it", () => {
    const bytes = join(
      empty,
      unit([...extensionCards("IMAGE", -32, [2, 2]), card("EXTNAME", "SCI")], arrayData(-32, [1, 2, 3, 4])),
      unit(extensionCards("BINTABLE", 8, [12, 3], 7), new Uint8Array(43)),
      unit(extensionCards("TABLE", 8, [10, 2]), ascii("0123456789abcdefghij")),
      unit(extensionCards("FOREIGN", 8, [])),
    );
    const file = readFits(bytes);
    expect(file.warnings).toEqual([]);
    expect(file.units.map((u) => [u.index, u.kind, u.name, u.bitpix, u.axes, u.pcount, u.gcount, u.dataOffset, u.dataBytes])).toEqual([
      [0, "image", undefined, 8, [], 0, 1, BLOCK, 0],
      [1, "image", "SCI", -32, [2, 2], 0, 1, 2 * BLOCK, 16],
      [2, "bintable", undefined, 8, [12, 3], 7, 1, 4 * BLOCK, 43],
      [3, "table", undefined, 8, [10, 2], 0, 1, 6 * BLOCK, 20],
      [4, "other", undefined, 8, [], 0, 1, 8 * BLOCK, 0],
    ]);
  });
  test("the byte count is the value size times GCOUNT times the sum of PCOUNT and the product of the axes", () => {
    const bytes = join(empty, unit(extensionCards("OTHER", 16, [3, 5], 4, 2), new Uint8Array(76)));
    expect(readFits(bytes).units[1]!.dataBytes).toBe(2 * 2 * (4 + 15));
    const none = join(empty, unit(extensionCards("OTHER", 16, [], 4, 2)));
    expect(readFits(none).units[1]!.dataBytes).toBe(0);
  });
  test("a header of more than one block puts the data at the next block", () => {
    const many = Array.from({ length: 40 }, (_, i) => card(`KEY${i}`, i));
    const file = readFits(unit([...primaryCards(8, [2, 1]), ...many], arrayData(8, [1, 2])));
    expect(file.units[0]!.dataOffset).toBe(2 * BLOCK);
    expect(file.units[0]!.cards).toHaveLength(45);
  });
  test("an END card in the last place of a block ends the header at that block", () => {
    const many = Array.from({ length: 30 }, (_, i) => card(`KEY${i}`, i));
    const file = readFits(unit([...primaryCards(8, [2, 1]), ...many], arrayData(8, [1, 2])));
    expect(file.units[0]!.dataOffset).toBe(BLOCK);
  });
  test("an END card in the first place of a block puts the data after that block", () => {
    const many = Array.from({ length: 31 }, (_, i) => card(`KEY${i}`, i));
    const file = readFits(unit([...primaryCards(8, [2, 1]), ...many], arrayData(8, [1, 2])));
    expect(file.units[0]!.dataOffset).toBe(2 * BLOCK);
    expect(file.units[0]!.cards).toHaveLength(36);
  });
  test("a keyword that starts with END is a card of the header", () => {
    const file = readFits(unit([...primaryCards(8, []), card("ENDTIME", 5), rawCard("END-OBS = 6")]));
    expect(file.units[0]!.cards.slice(3)).toEqual([{ keyword: "ENDTIME", value: 5 }, { keyword: "END-OBS", value: 6 }]);
  });
  test("each BITPIX gives the bytes of one value", () => {
    for (const bitpix of [8, 16, 32, 64, -32, -64]) {
      const first = readFits(unit(primaryCards(bitpix, [3]), new Uint8Array(3 * Math.abs(bitpix) / 8))).units[0]!;
      expect([first.bitpix, first.dataBytes]).toEqual([bitpix, (3 * Math.abs(bitpix)) / 8]);
    }
  });
  test("random groups leave NAXIS1 out of the size and read PCOUNT and GCOUNT", () => {
    const cards = [...primaryCards(-32, [0, 3, 2]), card("GROUPS", true), card("PCOUNT", 4), card("GCOUNT", 5)];
    const first = readFits(unit(cards, new Uint8Array(200))).units[0]!;
    expect([first.kind, first.pcount, first.gcount, first.dataBytes]).toEqual(["groups", 4, 5, 4 * 5 * (4 + 6)]);
  });
  test("a primary unit with no GROUPS card reads no PCOUNT, and a zero axis gives no data", () => {
    const first = readFits(unit([...primaryCards(-32, [0, 3]), card("PCOUNT", 4), card("GCOUNT", 5)])).units[0]!;
    expect([first.kind, first.pcount, first.gcount, first.dataBytes]).toEqual(["image", 0, 1, 0]);
    const off = readFits(unit([...primaryCards(-32, [0, 3]), card("GROUPS", false), card("PCOUNT", 4)])).units[0]!;
    expect([off.kind, off.dataBytes]).toEqual(["image", 0]);
    const full = readFits(unit([...primaryCards(8, [2, 3]), card("GROUPS", true), card("PCOUNT", 4)], new Uint8Array(6))).units[0]!;
    expect([full.kind, full.pcount, full.dataBytes]).toEqual(["image", 0, 6]);
  });
  test("a CONTINUE card joins the string of the card before it", () => {
    const cards = [...primaryCards(8, []), rawCard("LONG    = 'abc&' / one"), rawCard("CONTINUE  'def' / two"), rawCard("CONTINUE  'ghi'")];
    const first = readFits(unit(cards)).units[0]!;
    expect(first.cards.slice(3)).toEqual([{ keyword: "LONG", value: "abcdef", comment: "one two" }, { keyword: "CONTINUE", comment: "'ghi'" }]);
  });
  test("the name of a unit needs a string", () => {
    const file = readFits(join(empty, unit([...extensionCards("IMAGE", 8, []), card("EXTNAME", 5)])));
    expect(file.units[1]!.name).toBeUndefined();
    expect("name" in file.units[1]!).toBe(false);
  });
  test("a value with no known form gives one warning for the file", () => {
    const cards = [...primaryCards(8, []), rawCard("Z       = (1, 2)"), rawCard("Y       = 1.2.3")];
    const file = readFits(unit(cards));
    expect(file.warnings).toEqual(["2 cards hold a value that the reader does not know; each value stays as text (the first is Z of unit 0)"]);
    expect(file.units[0]!.cards[3]).toEqual({ keyword: "Z", value: "(1, 2)" });
    const one = readFits(unit([...primaryCards(8, []), rawCard("Z       = (1, 2)")]));
    expect(one.warnings).toEqual(["1 card holds a value that the reader does not know; each value stays as text (the first is Z of unit 0)"]);
  });
});

describe("readFits: the end of the file", () => {
  test("data that ends before the end of its block gives a warning", () => {
    const bytes = imageFile(8, [3, 1], [1, 2, 3]).subarray(0, BLOCK + 3);
    const file = readFits(bytes);
    expect(file.units[0]!.dataBytes).toBe(3);
    expect(file.warnings).toEqual(["the last unit does not fill its last block of 2880 bytes"]);
  });
  test("a header with no data that ends before its block gives the same warning", () => {
    const bytes = join(empty, unit(extensionCards("IMAGE", 8, [])).subarray(0, 80 * 6));
    expect(readFits(bytes).warnings).toEqual(["the last unit does not fill its last block of 2880 bytes"]);
    expect(readFits(bytes).units).toHaveLength(2);
  });
  test("bytes after the last unit that are no extension give a warning", () => {
    const file = readFits(join(empty, new Uint8Array(100)));
    expect(file.units).toHaveLength(1);
    expect(file.warnings).toEqual(["100 bytes after unit 0 do not start with XTENSION and are not read"]);
    expect(readFits(join(empty, ascii("XTENSIO"))).warnings).toEqual(["7 bytes after unit 0 do not start with XTENSION and are not read"]);
    expect(readFits(join(empty, ascii("xtension= 'IMAGE   '"))).warnings).toHaveLength(1);
  });
  test("the unit limit rejects before the next unit is read", () => {
    const ext = unit(extensionCards("IMAGE", 8, []));
    const parts = [empty];
    for (let i = 1; i < MAX_UNITS; i++) parts.push(ext);
    expect(readFits(join(...parts)).units).toHaveLength(MAX_UNITS);
    parts.push(ext);
    expect(reject(join(...parts))).toBe("E_LIMIT: the file has more than 1000 units");
  });
});

describe("readFits: the rejections", () => {
  test("a short file and a file with another first card", () => {
    expect(reject(new Uint8Array(BLOCK - 1))).toBe("E_INPUT: a FITS file has 2880 bytes or more; the source has 2879");
    expect(reject(new Uint8Array(BLOCK).fill(0x20))).toBe("E_INPUT: the source is not a FITS file: the first card does not start with SIMPLE  =");
    expect(reject(header([rawCard("SIMPLE   = T")]))).toBe("E_INPUT: the source is not a FITS file: the first card does not start with SIMPLE  =");
  });
  test("SIMPLE must be a logical value, and false is not supported", () => {
    expect(reject(header([rawCard("SIMPLE  = 1")]))).toBe("E_INPUT: unit 0, card 1: SIMPLE must be T or F");
    expect(reject(header([card("SIMPLE", false)]))).toBe("E_UNSUPPORTED: unit 0: the file does not conform to the FITS standard (SIMPLE is F)");
  });
  test("a header byte outside 32 to 126 names its card and its column", () => {
    const bytes = imageFile(8, [], [], [rawCard("COMMENT abc")]);
    bytes[80 * 3 + 4] = 9;
    expect(reject(bytes)).toBe("E_INPUT: unit 0, card 4: the byte 9 at column 5 is not a printable ASCII character");
    bytes[80 * 3 + 4] = 127;
    expect(reject(bytes)).toBe("E_INPUT: unit 0, card 4: the byte 127 at column 5 is not a printable ASCII character");
    bytes[80 * 3 + 4] = 31;
    expect(reject(bytes)).toContain("the byte 31");
    bytes[80 * 3 + 4] = 126;
    expect(readFits(bytes).units).toHaveLength(1);
  });
  test("a header with no END card", () => {
    const bytes = header(primaryCards(8, []));
    bytes.fill(0x20, 80 * 3, 80 * 4);
    expect(reject(bytes)).toBe("E_INPUT: unit 0: the header has no END card before the end of the file");
    const cut = join(empty, header(extensionCards("IMAGE", 8, [])).subarray(0, 80 * 5 + 79));
    expect(reject(cut)).toBe("E_INPUT: unit 1: the header has no END card before the end of the file");
  });
  test("the mandatory cards have a fixed order", () => {
    expect(reject(header([card("SIMPLE", true), card("NAXIS", 0), card("BITPIX", 8)]))).toBe("E_INPUT: unit 0, card 2: the card must be BITPIX; it is NAXIS");
    expect(reject(header([card("SIMPLE", true), card("BITPIX", 8)]))).toBe("E_INPUT: unit 0, card 3: the card must be NAXIS; the header ends");
    expect(reject(header([card("SIMPLE", true), card("BITPIX", 8), card("NAXIS", 2), card("NAXIS2", 1), card("NAXIS1", 1)]))).toBe("E_INPUT: unit 0, card 4: the card must be NAXIS1; it is NAXIS2");
    expect(reject(header([card("SIMPLE", true), card("BITPIX", 8), card("NAXIS", 2), card("NAXIS1", 1)]))).toBe("E_INPUT: unit 0, card 5: the card must be NAXIS2; the header ends");
  });
  test("BITPIX, NAXIS and NAXISn have their values", () => {
    expect(reject(header([card("SIMPLE", true), card("BITPIX", 24), card("NAXIS", 0)]))).toBe("E_INPUT: unit 0, card 2: BITPIX must be 8, 16, 32, 64, -32 or -64; it is 24");
    expect(reject(header([card("SIMPLE", true), card("BITPIX", "8"), card("NAXIS", 0)]))).toBe('E_INPUT: unit 0, card 2: BITPIX must be 8, 16, 32, 64, -32 or -64; it is "8"');
    expect(reject(header([card("SIMPLE", true), rawCard("BITPIX  ="), card("NAXIS", 0)]))).toBe("E_INPUT: unit 0, card 2: BITPIX must be 8, 16, 32, 64, -32 or -64; it has no value");
    expect(reject(header([card("SIMPLE", true), card("BITPIX", 8), card("NAXIS", 1000)]))).toBe("E_INPUT: unit 0, card 3: NAXIS must be an integer from 0 to 999; it is 1000");
    expect(reject(header([card("SIMPLE", true), card("BITPIX", 8), card("NAXIS", -1)]))).toBe("E_INPUT: unit 0, card 3: NAXIS must be an integer from 0 to 999; it is -1");
    expect(reject(header([card("SIMPLE", true), card("BITPIX", 8), card("NAXIS", 1.5)]))).toBe("E_INPUT: unit 0, card 3: NAXIS must be an integer from 0 to 999; it is 1.5");
    expect(reject(header([...primaryCards(8, [-1])]))).toBe("E_INPUT: unit 0, card 4: NAXIS1 must be an integer that is not negative; it is -1");
    expect(reject(header([...primaryCards(8, [2.5])]))).toBe("E_INPUT: unit 0, card 4: NAXIS1 must be an integer that is not negative; it is 2.5");
  });
  test("NAXIS of 999 is in the range", () => {
    const axes = new Array(999).fill(1);
    const file = readFits(unit(primaryCards(8, axes), new Uint8Array(1)));
    expect(file.units[0]!.axes).toHaveLength(999);
    expect(file.units[0]!.dataBytes).toBe(1);
  });
  test("an extension needs XTENSION with a string, and good PCOUNT and GCOUNT", () => {
    expect(reject(join(empty, header([card("XTENSION", 5), card("BITPIX", 8), card("NAXIS", 0)])))).toBe("E_INPUT: unit 1, card 1: XTENSION must be a string; it is 5");
    expect(reject(join(empty, header([...extensionCards("IMAGE", 8, [], -1)])))).toBe("E_INPUT: unit 1: PCOUNT must be an integer that is not negative; it is -1");
    expect(reject(join(empty, header([...extensionCards("IMAGE", 8, [], 0, 1.5)])))).toBe("E_INPUT: unit 1: GCOUNT must be an integer that is not negative; it is 1.5");
    const noCounts = readFits(join(empty, unit([card("XTENSION", "IMAGE"), card("BITPIX", 8), card("NAXIS", 1), card("NAXIS1", 3)], new Uint8Array(3))));
    expect([noCounts.units[1]!.pcount, noCounts.units[1]!.gcount, noCounts.units[1]!.dataBytes]).toEqual([0, 1, 3]);
  });
  test("data larger than the rest of the file rejects before an array exists", () => {
    expect(reject(header(primaryCards(8, [10000000, 10000000])))).toBe("E_INPUT: unit 0: the data needs 100000000000000 bytes; the file has 0 bytes after the header");
    const bytes = imageFile(16, [4, 3], new Array(12).fill(0)).subarray(0, BLOCK + 23);
    expect(reject(bytes)).toBe("E_INPUT: unit 0: the data needs 24 bytes; the file has 23 bytes after the header");
    expect(readFits(imageFile(16, [4, 3], new Array(12).fill(0)).subarray(0, BLOCK + 24)).units[0]!.dataBytes).toBe(24);
  });
  test("a byte count that is not a safe integer rejects at each step", () => {
    const message = "E_INPUT: unit 0: the byte count of the data is not a safe integer";
    expect(reject(header(primaryCards(8, [3000000000, 3000000000])))).toBe(message);
    expect(reject(header(primaryCards(-64, [3000000000, 3000000])))).toBe(message);
    expect(reject(join(empty, header(extensionCards("X", 8, [3000000000, 3000000], 0, 2))))).toBe("E_INPUT: unit 1: the byte count of the data is not a safe integer");
    expect(reject(join(empty, header(extensionCards("X", 8, [1], 9007199254740991, 1))))).toBe("E_INPUT: unit 1: the byte count of the data is not a safe integer");
    expect(reject(join(empty, header(extensionCards("X", 8, [1], 9007199254740991, 0))))).toBe("E_INPUT: unit 1: the byte count of the data is not a safe integer");
    expect(reject(header(primaryCards(8, [3000000000, 3000000000, 0])))).toBe(message);
  });
  test("the scaling cards of an image must be good numbers", () => {
    expect(reject(header([...primaryCards(8, []), card("BSCALE", 0)]))).toBe("E_INPUT: unit 0: BSCALE must be a number that is not 0; it is 0");
    expect(reject(header([...primaryCards(8, []), card("BSCALE", "2")]))).toBe('E_INPUT: unit 0: BSCALE must be a number that is not 0; it is "2"');
    expect(reject(header([...primaryCards(8, []), card("BZERO", true)]))).toBe("E_INPUT: unit 0: BZERO must be a number; it is true");
    expect(reject(header([...primaryCards(8, []), card("BLANK", 1.5)]))).toBe("E_INPUT: unit 0: BLANK must be an integer; it is 1.5");
    expect(readFits(unit([...primaryCards(-32, []), card("BLANK", 1.5)])).units).toHaveLength(1);
    const table = join(empty, unit([...extensionCards("BINTABLE", 8, []), card("BSCALE", 0)]));
    expect(readFits(table).units).toHaveLength(2);
  });
});

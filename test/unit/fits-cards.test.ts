/** The card reader of the FITS stage: each value form, the comment, and the CONTINUE convention. */
import { describe, expect, test } from "bun:test";
import { continueString, MAX_STRING_CHARS, readCard } from "../../src/fits/cards.ts";
import { card, rawCard } from "../support/fits-files.ts";
import { rejection } from "../support/rejections.ts";

const read = (text: string) => readCard(rawCard(text), "unit 0, card 1");

describe("readCard", () => {
  test("a fixed-format string gives its text with no blanks at the end", () => {
    expect(readCard(card("OBJECT", "M 31", "the target"), "w")).toEqual({ keyword: "OBJECT", value: "M 31", comment: "the target", quoted: true });
  });
  test("blanks at the start of a string stay", () => {
    expect(read("NAME    = '  ab  '").value).toBe("  ab");
  });
  test("two quotes in a row are one quote", () => {
    expect(read("NAME    = 'O''HARA' / it''s").value).toBe("O'HARA");
    expect(read("NAME    = 'O''HARA' / it''s").comment).toBe("it''s");
    expect(read("NAME    = ''''").value).toBe("'");
  });
  test("an empty string is a value", () => {
    expect(read("NAME    = ''")).toEqual({ keyword: "NAME", value: "", quoted: true });
  });
  test("a slash in a string does not start the comment", () => {
    expect(read("PATH    = 'a/b' / c")).toEqual({ keyword: "PATH", value: "a/b", comment: "c", quoted: true });
  });
  test("a string with no closing quote rejects, also when it ends with a doubled quote", () => {
    const err = rejection(() => read("NAME    = 'abc"));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe("unit 0, card 1: the string of NAME has no closing quote");
    expect(rejection(() => readCard(`NAME    = '${"x".repeat(67)}''`, "w")).code).toBe("E_INPUT");
  });
  test("a string can end at column 80", () => {
    expect(readCard(`NAME    = '${"x".repeat(68)}'`, "w").value).toBe("x".repeat(68));
  });
  test("T and F give a logical value, in the fixed and in the free format", () => {
    expect(readCard(card("SIMPLE", true), "w")).toEqual({ keyword: "SIMPLE", value: true });
    expect(read("FLAG    = F / off")).toEqual({ keyword: "FLAG", value: false, comment: "off" });
  });
  test("an integer keeps its sign", () => {
    expect(readCard(card("BITPIX", -32), "w").value).toBe(-32);
    expect(read("N       = +7").value).toBe(7);
    expect(read("N       = 007").value).toBe(7);
  });
  test("a real number takes a decimal point and an exponent of E or D", () => {
    expect(read("X       = 1.5").value).toBe(1.5);
    expect(read("X       = -.5").value).toBe(-0.5);
    expect(read("X       = 3.").value).toBe(3);
    expect(read("X       = 1.25E2").value).toBe(125);
    expect(read("X       = 1.25D-2").value).toBe(0.0125);
    expect(read("X       = 2E3").value).toBe(2000);
    expect(read("X       = 2d+1").value).toBe(20);
  });
  test("a blank value field gives no value", () => {
    expect(read("EMPTY   =")).toEqual({ keyword: "EMPTY" });
    expect(read("EMPTY   =            / none")).toEqual({ keyword: "EMPTY", comment: "none" });
    expect(read("EMPTY   = / none")).toEqual({ keyword: "EMPTY", comment: "none" });
  });
  test("the first slash after a value starts the comment", () => {
    expect(read("N       = 5 / a / b")).toEqual({ keyword: "N", value: 5, comment: "a / b" });
    expect(read("N       = 5 /")).toEqual({ keyword: "N", value: 5 });
  });
  test("a value with no known form stays as text and is marked", () => {
    expect(read("Z       = (1.0, 2.0) / complex")).toEqual({ keyword: "Z", value: "(1.0, 2.0)", comment: "complex", unread: true });
    expect(read("Z       = 1.2.3").unread).toBe(true);
    expect(read("Z       = TRUE").value).toBe("TRUE");
    expect(read("Z       = 1E").unread).toBe(true);
    expect(read("Z       = -").unread).toBe(true);
    expect(read("Z       = .").unread).toBe(true);
  });
  test("an integer that is not safe and a real that is not finite stay as text", () => {
    expect(read("BIG     = 9007199254740993")).toEqual({ keyword: "BIG", value: "9007199254740993", unread: true });
    expect(read("BIG     = 9007199254740991").value).toBe(9007199254740991);
    expect(read("BIG     = 1E999")).toEqual({ keyword: "BIG", value: "1E999", unread: true });
  });
  test("COMMENT, HISTORY and a blank keyword give a comment card, also with an equals sign", () => {
    expect(read("COMMENT = 5")).toEqual({ keyword: "COMMENT", comment: "= 5" });
    expect(read("HISTORY   made by a test  ")).toEqual({ keyword: "HISTORY", comment: "made by a test" });
    expect(read("HISTORY = x")).toEqual({ keyword: "HISTORY", comment: "= x" });
    expect(read("        = 5")).toEqual({ keyword: "", comment: "= 5" });
    expect(read("")).toEqual({ keyword: "" });
  });
  test("a card with no value indicator is a comment card", () => {
    expect(read("HIERARCH ESO DET CHIP = 3")).toEqual({ keyword: "HIERARCH", comment: "ESO DET CHIP = 3" });
    expect(read("KEY     =5")).toEqual({ keyword: "KEY", comment: "=5" });
    expect(read("KEY      = 5")).toEqual({ keyword: "KEY", comment: "= 5" });
  });
});

describe("continueString", () => {
  test("a CONTINUE card adds its string to a string that ends with an ampersand", () => {
    const first = read("LONG    = 'abc&' / one");
    expect(continueString(first, rawCard("CONTINUE  'def&' / two"), "w")).toBe(true);
    expect(continueString(first, rawCard("CONTINUE  'g''h'"), "w")).toBe(true);
    expect(first).toEqual({ keyword: "LONG", value: "abcdefg'h", comment: "one two", quoted: true });
  });
  test("a comment of the CONTINUE card alone becomes the comment", () => {
    const first = read("LONG    = 'abc&'");
    expect(continueString(first, rawCard("CONTINUE  'def' / two"), "w")).toBe(true);
    expect(first).toEqual({ keyword: "LONG", value: "abcdef", comment: "two", quoted: true });
  });
  test("a card that continues no string is not joined", () => {
    expect(continueString(read("LONG    = 'abc'"), rawCard("CONTINUE  'def'"), "w")).toBe(false);
    expect(continueString(read("N       = 5"), rawCard("CONTINUE  'def'"), "w")).toBe(false);
    expect(continueString(read("COMMENT abc&"), rawCard("CONTINUE  'def'"), "w")).toBe(false);
    expect(continueString(read("LONG    = 'abc&'"), rawCard("CONTINUE  def"), "w")).toBe(false);
    expect(continueString(read("LONG    = 'abc&'"), rawCard("CONTINU   'def'"), "w")).toBe(false);
    expect(continueString(undefined, rawCard("CONTINUE  'def'"), "w")).toBe(false);
  });
  test("a CONTINUE string with no closing quote rejects", () => {
    const err = rejection(() => continueString(read("LONG    = 'abc&'"), rawCard("CONTINUE  'def"), "unit 0, card 5"));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe("unit 0, card 5: the string of CONTINUE has no closing quote");
  });
  test("a text value that was not a string is not continued", () => {
    expect(continueString(read("Z       = AB&"), rawCard("CONTINUE  'def'"), "w")).toBe(false);
  });
  test("a joined string over the limit rejects", () => {
    const first = read("LONG    = 'a&'");
    first.value = "a".repeat(MAX_STRING_CHARS - 1) + "&";
    expect(continueString(first, rawCard("CONTINUE  'b'"), "w")).toBe(true);
    expect((first.value as string).length).toBe(MAX_STRING_CHARS);
    first.value = "a".repeat(MAX_STRING_CHARS - 1) + "&";
    const err = rejection(() => continueString(first, rawCard("CONTINUE  'bc'"), "unit 2, card 9"));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("unit 2, card 9: the string of LONG has more than 65536 characters");
  });
});

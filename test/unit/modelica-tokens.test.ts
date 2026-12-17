import { describe, expect, test } from "bun:test";
import { rejection } from "../support/rejections.ts";
import { MAX_NESTING } from "../../src/nesting.ts";
import { MAX_MODELICA_NAME, MAX_MODELICA_TOKENS, stringValue, tokenize, type Token } from "../../src/modelica/tokens.ts";

const texts = (source: string): string[] => tokenize(source).map((t) => t.text);
const kinds = (source: string): string[] => tokenize(source).map((t) => t.kind);
const at = (t: Token): [number, number] => [t.line, t.column];

/** Asserts a rejection with its code, its line, its column and a part of its message. */
function rejects(source: string, code: string, line: number, column: number, part: string): void {
  const err = rejection(() => tokenize(source));
  const got: unknown[] = [err.code, err.line, err.column];
  expect(got).toEqual([code, line, column]);
  expect(err.message).toContain(part);
}

describe("modelica tokens: names, keywords and quoted identifiers", () => {
  test("a name is letters, digits and the underscore, and a keyword has its own kind", () => {
    expect(tokenize("model _a1 B_2 end").map((t) => [t.kind, t.text])).toEqual([
      ["keyword", "model"],
      ["name", "_a1"],
      ["name", "B_2"],
      ["keyword", "end"],
    ]);
  });

  test("each word of the keyword list is a keyword, and a word near one is a name", () => {
    const words = "algorithm and annotation block break class connect connector constant constrainedby der discrete each else elseif elsewhen encapsulated end enumeration equation expandable extends external false final flow for function if import impure in initial inner input loop model not operator or outer output package parameter partial protected public pure record redeclare replaceable return stream then true type when while within";
    expect(new Set(kinds(words))).toEqual(new Set(["keyword"]));
    expect(words.split(" ")).toHaveLength(59);
    expect(kinds("models Model end_ connects")).toEqual(["name", "name", "name", "name"]);
  });

  test("a quoted identifier keeps its quotes and is not a keyword", () => {
    expect(tokenize("'model' 'a b' 'x\\'y' 'p\\\\q' '\"'").map((t) => [t.kind, t.text])).toEqual([
      ["quoted", "'model'"],
      ["quoted", "'a b'"],
      ["quoted", "'x\\'y'"],
      ["quoted", "'p\\\\q'"],
      ["quoted", "'\"'"],
    ]);
  });

  test("a quoted identifier that is not closed, or empty, or with a bad character rejects at its start", () => {
    rejects("a\n  'bc", "E_INPUT", 2, 3, "the quoted identifier is not closed");
    rejects("'bc\n'", "E_INPUT", 1, 1, "the quoted identifier is not closed");
    rejects(" ''", "E_INPUT", 1, 2, "the quoted identifier is empty");
    rejects("'a\tb'", "E_INPUT", 1, 1, "a quoted identifier holds printable ASCII characters only");
    rejects("'a\u00e9'", "E_INPUT", 1, 1, "a quoted identifier holds printable ASCII characters only");
    rejects("'a\u007fb'", "E_INPUT", 1, 1, "a quoted identifier holds printable ASCII characters only");
    rejects("'a\\nb'", "E_INPUT", 1, 1, "the escape \\n is not permitted in a quoted identifier");
    rejects("'a\\", "E_INPUT", 1, 1, "the quoted identifier is not closed");
  });

  test("the first and the last printable ASCII characters are permitted in a quoted identifier", () => {
    expect(texts("' ~'")).toEqual(["' ~'"]);
  });
});

describe("modelica tokens: comments and white space", () => {
  test("a line comment ends at the line end, and the next token has the next line", () => {
    const tokens = tokenize("a // b c \"\n  d");
    expect(tokens.map((t) => t.text)).toEqual(["a", "d"]);
    expect(at(tokens[1]!)).toEqual([2, 3]);
  });

  test("a line comment at the end of the source ends the token list", () => {
    expect(texts("a // b")).toEqual(["a"]);
  });

  test("a block comment can hold lines, and the token after it has the correct line and column", () => {
    const tokens = tokenize("a /* x\n y\n */ b\nc");
    expect(tokens.map((t) => [t.text, t.line, t.column])).toEqual([
      ["a", 1, 1],
      ["b", 3, 5],
      ["c", 4, 1],
    ]);
  });

  test("a block comment does not nest and can hold a quote", () => {
    expect(texts("/* /* ' \" */ a")).toEqual(["a"]);
  });

  test("a block comment that is not closed rejects at its start", () => {
    rejects("a\n /* b\n c", "E_INPUT", 2, 2, "the comment is not closed by */");
    rejects("/*/", "E_INPUT", 1, 1, "the comment is not closed by */");
  });

  test("a tab and a carriage return are white space and each counts one column", () => {
    const tokens = tokenize("\ta\r\n\t\tb");
    expect(tokens.map(at)).toEqual([
      [1, 2],
      [2, 3],
    ]);
  });

  test("a division sign is a symbol and not a comment", () => {
    expect(texts("a / b ./ c")).toEqual(["a", "/", "b", "./", "c"]);
  });
});

describe("modelica tokens: strings", () => {
  test("a string keeps its raw text, and its value has each escape decoded", () => {
    const [token] = tokenize('"a\\"b\\\\c\\n\\t\\\'\\?"');
    expect(token!.kind).toBe("string");
    expect(token!.text).toBe('"a\\"b\\\\c\\n\\t\\\'\\?"');
    expect(stringValue(token!)).toBe("a\"b\\c\n\t'?");
  });

  test("the value of each control escape is its control character", () => {
    expect(stringValue(tokenize('"\\a\\b\\f\\r\\v"')[0]!)).toBe("\u0007\b\f\r\v");
  });

  test("a string can hold line ends, a comment start and a non-ASCII character", () => {
    const tokens = tokenize('"x // y\n /* z \u00e9" b');
    expect(tokens.map((t) => [t.kind, t.line, t.column])).toEqual([
      ["string", 1, 1],
      ["name", 2, 10],
    ]);
    expect(stringValue(tokens[0]!)).toBe("x // y\n /* z \u00e9");
  });

  test("a line end directly after a string or a block comment counts one line", () => {
    expect(tokenize('"a"\nb').map(at)).toEqual([
      [1, 1],
      [2, 1],
    ]);
    expect(tokenize("/* c */\nb").map(at)).toEqual([[2, 1]]);
  });

  test("a token has the offset of its first character", () => {
    expect(tokenize('ab  "c"\n d').map((t) => t.offset)).toEqual([0, 4, 9]);
  });

  test("an empty string is a token", () => {
    expect(tokenize('""').map((t) => [t.kind, stringValue(t)])).toEqual([["string", ""]]);
  });

  test("a string that is not closed rejects at its start", () => {
    rejects('a\n "b\nc', "E_INPUT", 2, 2, "the string is not closed by a double quote");
    rejects('"b\\"', "E_INPUT", 1, 1, "the string is not closed by a double quote");
    rejects('"b\\', "E_INPUT", 1, 1, "the string is not closed by a double quote");
  });

  test("an escape outside the list rejects at the start of the string", () => {
    rejects(' "a\\qb"', "E_INPUT", 1, 2, "the escape \\q is not permitted in a string");
    rejects('"\\x41"', "E_INPUT", 1, 1, "the escape \\x is not permitted in a string");
  });
});

describe("modelica tokens: numbers and symbols", () => {
  test("a number has an optional fraction and an optional exponent", () => {
    expect(tokenize("1 12. 1.5 .5 1e3 1.5E-3 2.e+10 .5e1").map((t) => [t.kind, t.text])).toEqual([
      ["number", "1"],
      ["number", "12."],
      ["number", "1.5"],
      ["number", ".5"],
      ["number", "1e3"],
      ["number", "1.5E-3"],
      ["number", "2.e+10"],
      ["number", ".5e1"],
    ]);
  });

  test("an exponent with no digit rejects at the start of the number", () => {
    rejects(" 1e", "E_INPUT", 1, 2, "the exponent of the number has no digit");
    rejects("1.5e+", "E_INPUT", 1, 1, "the exponent of the number has no digit");
    rejects("2E-x", "E_INPUT", 1, 1, "the exponent of the number has no digit");
  });

  test("a point with no digit after it is a symbol", () => {
    expect(texts("a.b a[1].p")).toEqual(["a", ".", "b", "a", "[", "1", "]", ".", "p"]);
  });

  test("the longest symbol wins", () => {
    expect(texts("a:=b==c<>d<=e>=f")).toEqual(["a", ":=", "b", "==", "c", "<>", "d", "<=", "e", ">=", "f"]);
    expect(texts("a.+b.-c.*d./e.^f")).toEqual(["a", ".+", "b", ".-", "c", ".*", "d", "./", "e", ".^", "f"]);
    expect(texts("(){}[];:,.=+-*/^< >")).toEqual(["(", ")", "{", "}", "[", "]", ";", ":", ",", ".", "=", "+", "-", "*", "/", "^", "<", ">"]);
    expect(new Set(kinds("; := .^ >"))).toEqual(new Set(["symbol"]));
  });

  test("a character outside the token set rejects with its position", () => {
    rejects("a\n b # c", "E_INPUT", 2, 4, 'the character "#" is outside the subset');
    rejects("a \u00e9", "E_INPUT", 1, 3, 'the character "\u00e9" is outside the subset');
    rejects("a \ud83d\ude00", "E_INPUT", 1, 3, 'the character "\ud83d\ude00" is outside the subset');
    rejects("a ! b", "E_INPUT", 1, 3, 'the character "!" is outside the subset');
  });
});

describe("modelica tokens: brackets", () => {
  test("balanced brackets of the three kinds are accepted", () => {
    expect(texts("f({[1]}, [2])")).toHaveLength(12);
  });

  test("a closing bracket with no opening bracket rejects at the closing bracket", () => {
    rejects("a )", "E_INPUT", 1, 3, 'the bracket ")" has no opening bracket');
    rejects("( ) ]", "E_INPUT", 1, 5, 'the bracket "]" has no opening bracket');
  });

  test("a closing bracket of another kind rejects at the closing bracket", () => {
    rejects("(\n a ]", "E_INPUT", 2, 4, 'the bracket "]" does not close the bracket "(" of line 1');
    rejects("{\n ( }", "E_INPUT", 2, 4, 'the bracket "}" does not close the bracket "(" of line 2');
    rejects("[ }", "E_INPUT", 1, 3, 'the bracket "}" does not close the bracket "[" of line 1');
  });

  test("an opening bracket that is not closed rejects at the opening bracket", () => {
    rejects("a\n ( b [ c ]", "E_INPUT", 2, 2, 'the bracket "(" is not closed');
    rejects("( {", "E_INPUT", 1, 3, 'the bracket "{" is not closed');
  });

  test("the depth limit of the brackets is MAX_NESTING, with the position of the bracket past it", () => {
    expect(tokenize("(".repeat(MAX_NESTING) + ")".repeat(MAX_NESTING))).toHaveLength(2 * MAX_NESTING);
    const err = rejection(() => tokenize("\n " + "[".repeat(MAX_NESTING + 1) + "]".repeat(MAX_NESTING + 1)));
    expect([err.code, err.line, err.column]).toEqual(["E_LIMIT", 2, MAX_NESTING + 2]);
    expect(err.message).toBe(`the Modelica brackets nests deeper than ${MAX_NESTING} levels`);
  });
});

describe("modelica tokens: the limits", () => {
  test("the limit of the tokens rejects at the first token past the limit", () => {
    expect(MAX_MODELICA_TOKENS).toBe(200_000);
    expect(tokenize("a b c", 3)).toHaveLength(3);
    const err = rejection(() => tokenize("a b\n c d", 3));
    expect([err.code, err.line, err.column]).toEqual(["E_LIMIT", 2, 4]);
    expect(err.message).toBe("the source holds more than 3 tokens");
  });

  test("the default limit of the tokens is MAX_MODELICA_TOKENS", () => {
    expect(tokenize("a ".repeat(MAX_MODELICA_TOKENS))).toHaveLength(MAX_MODELICA_TOKENS);
    const err = rejection(() => tokenize("a ".repeat(MAX_MODELICA_TOKENS + 1)));
    expect([err.code, err.line, err.column]).toEqual(["E_LIMIT", 1, 2 * MAX_MODELICA_TOKENS + 1]);
  });

  test("the limit of an identifier rejects at the identifier", () => {
    expect(MAX_MODELICA_NAME).toBe(256);
    expect(texts("a".repeat(256))).toHaveLength(1);
    const err = rejection(() => tokenize(" " + "a".repeat(257)));
    expect([err.code, err.line, err.column]).toEqual(["E_LIMIT", 1, 2]);
    expect(err.message).toBe("an identifier is longer than 256 characters");
    expect(texts("'" + "a".repeat(254) + "'")).toHaveLength(1);
    expect(rejection(() => tokenize("'" + "a".repeat(255) + "'")).code).toBe("E_LIMIT");
  });

  test("an empty source and a source of white space give no token", () => {
    expect(tokenize("")).toEqual([]);
    expect(tokenize(" \n\t\r\n")).toEqual([]);
  });
});

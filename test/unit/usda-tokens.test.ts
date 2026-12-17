/** The tokenizer of the USD text reader (design section "USD text tokens"). */
import { describe, expect, test } from "bun:test";
import type { RenderError } from "../../src/errors.ts";
import { rejection } from "../support/rejections.ts";
import { MAX_USDA_TOKENS, decodeUsdaString, nextToken, usdaScanner, type UsdaToken } from "../../src/mesh/usda-tokens.ts";

const HEAD = "#usda 1.0\n";

/** All tokens of a text after the header line, without the end token. */
function tokens(body: string, maxTokens?: number): UsdaToken[] {
  const scan = usdaScanner(HEAD + body, maxTokens);
  const out: UsdaToken[] = [];
  for (let token = nextToken(scan); token.kind !== "end"; token = nextToken(scan)) out.push(token);
  return out;
}

/** The kind and the text of each token, as one string. */
const brief = (body: string): string => tokens(body).map((t) => `${t.kind}:${t.text}`).join(" ");

/** The error of a text that must reject. */
function fault(text: string, maxTokens?: number): RenderError {
  return rejection(() => {
    const scan = usdaScanner(text, maxTokens);
    while (nextToken(scan).kind !== "end");
  });
}

describe("the header of a usda file", () => {
  test("the file starts with #usda 1.0 and a blank or a line end", () => {
    for (const text of ["#usda 1.0", "#usda 1.0\n", "#usda 1.0\r\ndef", "#usda 1.0 extra words", "#usda 1.0\t"]) {
      expect(() => usdaScanner(text)).not.toThrow();
    }
  });

  test("any other start rejects with E_INPUT at line 1, column 1", () => {
    for (const text of ["", "#usda 1.1\n", "#usda 1.00\n", " #usda 1.0\n", "#USDA 1.0\n", "PXR-USDC", "def Xform \"a\" {}", "#usda 1.0x"]) {
      const err = fault(text);
      expect(err.code).toBe("E_INPUT");
      expect(err.message).toBe('line 1: the file must start with "#usda 1.0"');
      expect([err.line, err.column]).toEqual([1, 1]);
    }
  });

  test("the rest of the header line is a comment", () => {
    expect(tokens("")).toEqual([]);
    const scan = usdaScanner("#usda 1.0 ( not a token\nx");
    expect(nextToken(scan)).toMatchObject({ kind: "ident", text: "x", line: 2, column: 1 });
  });
});

describe("the blanks, the comments and the positions", () => {
  test("a comment goes to the end of its line", () => {
    expect(brief("a # b c\n# whole line\nd#e")).toBe("ident:a ident:d");
    expect(brief("a # no line end")).toBe("ident:a");
  });

  test("a line ends with LF, CR or CR LF, and each one is one line", () => {
    const found = tokens("a\nb\r\nc\rd\n\n  e\t f").map((t) => [t.text, t.line, t.column]);
    expect(found).toEqual([["a", 2, 1], ["b", 3, 1], ["c", 4, 1], ["d", 5, 1], ["e", 7, 3], ["f", 7, 6]]);
  });

  test("a comment line with CR LF is one line", () => {
    expect(tokens("# x\r\n# y\ra").map((t) => [t.line, t.column])).toEqual([[4, 1]]);
  });

  test("the end token has the position of the end of the text", () => {
    const scan = usdaScanner(HEAD + "ab\n  ");
    nextToken(scan);
    expect(nextToken(scan)).toMatchObject({ kind: "end", line: 3, column: 3 });
    expect(nextToken(scan)).toMatchObject({ kind: "end", line: 3, column: 3 });
  });

  test("the forms // and /* */ and each other character reject with the line and the column", () => {
    for (const [body, column, shown] of [["a // b", 3, "/"], ["  /* x */", 3, "/"], ["a ~", 3, "~"], ["\u00e9", 1, "\u00e9"], ["a \u{1F600}", 3, "\u{1F600}"], ["a\u000cb", 2, "\\f"], ["a . b", 3, "."], ["!x", 1, "!"]] as const) {
      const err = fault(HEAD + body);
      expect(err.code).toBe("E_INPUT");
      expect(err.message).toBe(`line 2: the character ${JSON.stringify(body.includes("\u000c") ? "\u000c" : shown)} is not in the USD text subset`);
      expect([err.line, err.column]).toEqual([2, column]);
    }
  });
});

describe("the punctuation and the identifiers", () => {
  test("each punctuation character is one token", () => {
    expect(brief("( ) [ ] { } = , ; :")).toBe("punct:( punct:) punct:[ punct:] punct:{ punct:} punct:= punct:, punct:; punct::");
    expect(brief("[(1,2)]")).toBe("punct:[ punct:( number:1 punct:, number:2 punct:) punct:]");
  });

  test("an identifier holds ASCII letters, digits and underscores, and does not start with a digit", () => {
    expect(brief("def _a Z9_ point3f[]")).toBe("ident:def ident:_a ident:Z9_ ident:point3f punct:[ punct:]");
    expect(brief("A Z a z _ aAzZ_09")).toBe("ident:A ident:Z ident:a ident:z ident:_ ident:aAzZ_09");
    expect(fault(HEAD + "@x").message).toContain("the asset path");
    expect(fault(HEAD + "`").message).toContain("the character");
    expect(fault(HEAD + "{|}").message).toContain('the character "|"');
  });

  test("a colon or a full stop continues an identifier when a letter or an underscore follows", () => {
    expect(brief("xformOp:translate:pivot outputs:surface.connect points.timeSamples a:_b")).toBe(
      "ident:xformOp:translate:pivot ident:outputs:surface.connect ident:points.timeSamples ident:a:_b",
    );
    expect(brief("a: b")).toBe("ident:a punct:: ident:b");
    expect(brief("a:1")).toBe("ident:a punct:: number:1");
    expect(brief("a::b")).toBe("ident:a punct:: punct:: ident:b");
    expect(fault(HEAD + "a.").message).toContain('the character "."');
    expect(brief("a.1")).toBe("ident:a number:.1");
  });
});

describe("the numbers", () => {
  test("a decimal number has an optional sign, fraction and exponent", () => {
    const found = tokens("0 12 -3 +4 1.5 -0.25 .5 5. 1e3 1E-2 -2.5e+2 6.02e23").map((t) => [t.kind, t.value, t.integer]);
    expect(found).toEqual([
      ["number", 0, true], ["number", 12, true], ["number", -3, true], ["number", 4, true], ["number", 1.5, false], ["number", -0.25, false],
      ["number", 0.5, false], ["number", 5, false], ["number", 1000, false], ["number", 0.01, false], ["number", -250, false], ["number", 6.02e23, false],
    ]);
    expect(tokens("-12.5e1")[0]).toMatchObject({ text: "-12.5e1", line: 2, column: 1 });
  });

  test("a number that is too large is a number token with an infinite value", () => {
    expect(tokens("1e999")[0]).toMatchObject({ kind: "number", value: Infinity });
  });

  test("inf and nan, with or without a sign, are identifiers", () => {
    expect(brief("inf -inf +inf nan -nan")).toBe("ident:inf ident:-inf ident:+inf ident:nan ident:-nan");
    expect(tokens("inf")[0]!.value).toBeNaN();
  });

  test("a bad number rejects with the line and the column of its start", () => {
    for (const [body, message] of [
      ["1.2.3", "a letter, a digit, an underscore or a full stop follows the number 1.2"],
      ["12abc", "a letter, a digit, an underscore or a full stop follows the number 12"],
      ["0x1F", "a letter, a digit, an underscore or a full stop follows the number 0"],
      ["1_000", "a letter, a digit, an underscore or a full stop follows the number 1"],
      ["1e", "the exponent of a number has no digit"],
      ["1e+", "the exponent of a number has no digit"],
      ["2E-x", "the exponent of a number has no digit"],
      ["-", "a sign has no number after it"],
      ["+ 1", "a sign has no number after it"],
      ["-.", "a sign has no number after it"],
      ["-abc", "a sign has no number after it"],
      ["-infx", "a sign has no number after it"],
      ["-inf:a", "a sign has no number after it"],
    ] as const) {
      const err = fault(`${HEAD}  ${body}`);
      expect(err.code).toBe("E_INPUT");
      expect(err.message).toBe(`line 2: ${message}`);
      expect([err.line, err.column]).toEqual([2, 3]);
    }
  });
});

describe("the strings", () => {
  test("a string is in double quotes or in single quotes, and the token text is the raw content", () => {
    expect(tokens(`"a b" 'c "d"' "" "e\\"f" 'g\\'h' "#no comment"`).map((t) => [t.kind, t.text])).toEqual([
      ["string", "a b"], ["string", 'c "d"'], ["string", ""], ["string", 'e\\"f'], ["string", "g\\'h"], ["string", "#no comment"],
    ]);
  });

  test("a string in three quotes can continue over lines, and the lines count", () => {
    const found = tokens(`"""a\n"b" ""\r\nc""" x '''d\n''' y """"""`);
    expect(found.map((t) => [t.kind, t.text, t.line, t.column])).toEqual([
      ["string", 'a\n"b" ""\r\nc', 2, 1], ["ident", "x", 4, 6], ["string", "d\n", 4, 8], ["ident", "y", 5, 5], ["string", "", 5, 7],
    ]);
  });

  test("a backslash takes the next character with it, also a quote at the end", () => {
    expect(tokens(`"a\\\\" b`).map((t) => t.text)).toEqual(["a\\\\", "b"]);
    expect(tokens(`"""a\\"""b"""`).map((t) => t.text)).toEqual(['a\\"""b']);
  });

  test("a string that does not end rejects at its start", () => {
    for (const [body, message] of [
      ['"abc', "the string does not end"],
      ['"abc\\', "the string does not end"],
      ["'abc\ndef'", "the string does not end on its line"],
      ['"abc\rdef"', "the string does not end on its line"],
      ['"""abc""', "the string does not end"],
      ["'''abc\n\n", "the string does not end"],
    ] as const) {
      const err = fault(`${HEAD} ${body}`);
      expect(err.code).toBe("E_INPUT");
      expect(err.message).toBe(`line 2: ${message}`);
      expect([err.line, err.column]).toEqual([2, 2]);
    }
  });

  test("the text of a name reads the escapes", () => {
    expect(decodeUsdaString("plain")).toBe("plain");
    expect(decodeUsdaString('a\\n\\r\\t\\\\\\"\\\'b')).toBe("a\n\r\t\\\"'b");
    expect(decodeUsdaString("\\x41\\x7f\\x0a\\xE9")).toBe("A\u007f\n\u00e9");
    expect(decodeUsdaString("\\q\\0\\x4\\xZZ\\")).toBe("q0x4xZZ");
    expect(decodeUsdaString("\\x4")).toBe("x4");
    expect(decodeUsdaString("\\xZ1\\x1Z")).toBe("xZ1x1Z");
    expect(decodeUsdaString("\\xaf\\xAF\\x09")).toBe("\u00af\u00af\t");
    expect(decodeUsdaString("\\x40\\x00")).toBe("@\u0000");
    expect(decodeUsdaString("\\xg0\\x`0\\xG0\\x@0\\x/0\\x:0")).toBe("xg0x`0xG0x@0x/0x:0");
  });
});

describe("the asset paths and the scene paths", () => {
  test("an asset path is between @ characters, and the scanner counts the asset paths", () => {
    const scan = usdaScanner(`${HEAD}@./a b.png@ @@ @@@c@d@@@ x`);
    const found: string[] = [];
    for (let token = nextToken(scan); token.kind !== "end"; token = nextToken(scan)) found.push(`${token.kind}:${token.text}`);
    expect(found).toEqual(["asset:./a b.png", "asset:", "asset:c@d", "ident:x"]);
    expect(scan.assets).toBe(3);
  });

  test("an asset path in a string or in a comment is not counted", () => {
    const scan = usdaScanner(`${HEAD}"@a@" # @b@\n`);
    while (nextToken(scan).kind !== "end");
    expect(scan.assets).toBe(0);
  });

  test("a scene path is between < and >", () => {
    expect(brief("</root/Looks/m.outputs:surface> <> <a>")).toBe("path:/root/Looks/m.outputs:surface path: path:a");
  });

  test("an asset path or a scene path that does not end on its line rejects at its start", () => {
    for (const [body, message] of [
      ["@abc", "the asset path does not end on its line"],
      ["@abc\n@", "the asset path does not end on its line"],
      ["@@@abc@@", "the asset path does not end on its line"],
      ["@@@abc\n@@@", "the asset path does not end on its line"],
      ["</a", "the scene path does not end on its line"],
      ["</a\r>", "the scene path does not end on its line"],
    ] as const) {
      const err = fault(`${HEAD}x ${body}`);
      expect(err.code).toBe("E_INPUT");
      expect(err.message).toBe(`line 2: ${message}`);
      expect([err.line, err.column]).toEqual([2, 3]);
    }
  });
});

describe("the token limit", () => {
  test("the default limit is 16000000 tokens", () => {
    expect(MAX_USDA_TOKENS).toBe(16000000);
    expect(usdaScanner(HEAD).maxTokens).toBe(16000000);
  });

  test("a file with one token more than the limit rejects with E_LIMIT at that token", () => {
    expect(tokens("a b c", 3).length).toBe(3);
    const err = fault(`${HEAD}a b c\n d`, 3);
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("line 3: the usda file has more than 3 tokens");
    expect([err.line, err.column]).toEqual([3, 2]);
  });

  test("the end of the text is not a token of the count", () => {
    const scan = usdaScanner(`${HEAD}a`, 1);
    nextToken(scan);
    expect(nextToken(scan).kind).toBe("end");
    expect(scan.tokens).toBe(1);
  });
});

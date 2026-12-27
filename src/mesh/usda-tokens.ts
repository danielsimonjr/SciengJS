/**
 * The tokenizer of the USD text reader (design section "USD text tokens"). It reads each character one time, from left
 * to right, and uses no regular expression on the text. Each token has the line and the column of its first character.
 */
import { RenderError, inputError } from "../errors.ts";

/** The largest number of tokens of one file. */
export const MAX_USDA_TOKENS = 16000000;

/** The first characters of a USD text file. */
const HEADER = "#usda 1.0";

/** The kind of a token. The kind "end" is the end of the text. */
export type UsdaTokenKind = "punct" | "number" | "string" | "ident" | "asset" | "path" | "end";

/** One token of a USD text file. */
export interface UsdaToken {
  kind: UsdaTokenKind;
  /** The characters of the token. A string, an asset path and a scene path have their content, without the quotes. */
  text: string;
  /** The value of a number token. Each other token has NaN. */
  value: number;
  /** Whether a number token has no fraction and no exponent. */
  integer: boolean;
  /** The line of the first character, from 1. */
  line: number;
  /** The column of the first character, from 1. */
  column: number;
}

/** The state of the tokenizer of one text. */
export interface UsdaScanner {
  text: string;
  /** The index of the next character. */
  at: number;
  /** The line of the next character, from 1. */
  line: number;
  /** The index of the first character of that line. */
  lineStart: number;
  /** The number of tokens that the scanner gave. */
  tokens: number;
  maxTokens: number;
  /** The number of asset paths that the scanner gave. */
  assets: number;
}

const TAB = 9;
const LF = 10;
const CR = 13;
const SPACE = 32;
const DOUBLE_QUOTE = 34;
const HASH = 35;
const SINGLE_QUOTE = 39;
const PLUS = 43;
const MINUS = 45;
const FULL_STOP = 46;
const COLON = 58;
const LESS = 60;
const GREATER = 62;
const AT = 64;
const BACKSLASH = 92;
const UNDERSCORE = 95;

/** The punctuation characters. Each one is one token. */
const PUNCTUATION = "()[]{}=,;:";

/** Whether the character code is a decimal digit. */
function isDigit(c: number): boolean {
  return c >= 48 && c <= 57;
}

/** Whether the character code can start an identifier: an ASCII letter or an underscore. */
function isIdentStart(c: number): boolean {
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === UNDERSCORE;
}

/** Whether the character code can continue an identifier: an ASCII letter, a digit or an underscore. */
function isIdentPart(c: number): boolean {
  return isIdentStart(c) || isDigit(c);
}

/** Whether the character code ends a line. */
function isLineEnd(c: number): boolean {
  return c === LF || c === CR;
}

/**
 * Starts the tokenizer of a text. The text must start with `#usda 1.0` and a blank or a line end, or the function
 * rejects with E_INPUT. The rest of the first line is a comment.
 */
export function usdaScanner(text: string, maxTokens: number = MAX_USDA_TOKENS): UsdaScanner {
  const after = text.charCodeAt(HEADER.length);
  if (!text.startsWith(HEADER) || !(Number.isNaN(after) || after === SPACE || after === TAB || isLineEnd(after))) {
    throw inputError(1, `the file must start with "${HEADER}"`, 1);
  }
  return { text, at: 0, line: 1, lineStart: 0, tokens: 0, maxTokens, assets: 0 };
}

/** Moves the scanner past one line end at the index `at`, which holds LF or CR. A CR LF pair is one line end. Returns the next index. */
function passLineEnd(scan: UsdaScanner, at: number): number {
  const next = scan.text.charCodeAt(at) === CR && scan.text.charCodeAt(at + 1) === LF ? at + 2 : at + 1;
  scan.line++;
  scan.lineStart = next;
  return next;
}

/** Moves the scanner past the blanks, the line ends and the comments. */
function skipBlanks(scan: UsdaScanner): void {
  const { text } = scan;
  let at = scan.at;
  while (at < text.length) {
    const c = text.charCodeAt(at);
    if (c === SPACE || c === TAB) at++;
    else if (isLineEnd(c)) at = passLineEnd(scan, at);
    else if (c === HASH) {
      while (at < text.length && !isLineEnd(text.charCodeAt(at))) at++;
    } else break;
  }
  scan.at = at;
}

/** The index after the identifier that starts at `at`. A colon or a full stop continues it when a letter or an underscore follows. */
function identEnd(text: string, at: number): number {
  let i = at + 1;
  for (;;) {
    const c = text.charCodeAt(i);
    if (isIdentPart(c)) i++;
    else if ((c === COLON || c === FULL_STOP) && isIdentStart(text.charCodeAt(i + 1))) i += 2;
    else return i;
  }
}

/** The index after the digits that start at `at`. */
function digitsEnd(text: string, at: number): number {
  let i = at;
  while (isDigit(text.charCodeAt(i))) i++;
  return i;
}

/** Whether a number can start at `at`: a digit, or a full stop and a digit. */
function startsNumber(text: string, at: number): boolean {
  const c = text.charCodeAt(at);
  return isDigit(c) || (c === FULL_STOP && isDigit(text.charCodeAt(at + 1)));
}

/**
 * Reads the next token, or the end token at the end of the text. A character outside the subset, a bad number and a
 * string or a path that does not end reject with E_INPUT. One token more than the limit rejects with E_LIMIT.
 */
export function nextToken(scan: UsdaScanner): UsdaToken {
  skipBlanks(scan);
  const { text } = scan;
  const at = scan.at;
  const line = scan.line;
  const column = at - scan.lineStart + 1;
  const token = (kind: UsdaTokenKind, content: string, end: number, value = NaN, integer = false): UsdaToken => {
    scan.at = end;
    return { kind, text: content, value, integer, line, column };
  };
  if (at >= text.length) return token("end", "", at);
  if (scan.tokens >= scan.maxTokens) {
    throw new RenderError("E_LIMIT", `line ${line}: the usda file has more than ${scan.maxTokens} tokens`, { limit: "unregistered", line, column });
  }
  scan.tokens++;
  const fail = (message: string): RenderError => inputError(line, message, column);
  const c = text.charCodeAt(at);

  if (c === DOUBLE_QUOTE || c === SINGLE_QUOTE) {
    const triple = text.charCodeAt(at + 1) === c && text.charCodeAt(at + 2) === c;
    const from = triple ? at + 3 : at + 1;
    let i = from;
    for (;;) {
      if (i >= text.length) throw fail("the string does not end");
      const d = text.charCodeAt(i);
      if (d === BACKSLASH) i += 2;
      else if (isLineEnd(d)) {
        if (!triple) throw fail("the string does not end on its line");
        i = passLineEnd(scan, i);
      } else if (d === c && (!triple || (text.charCodeAt(i + 1) === c && text.charCodeAt(i + 2) === c))) break;
      else i++;
    }
    return token("string", text.slice(from, i), triple ? i + 3 : i + 1);
  }

  if (c === AT) {
    const triple = text.charCodeAt(at + 1) === AT && text.charCodeAt(at + 2) === AT;
    const from = triple ? at + 3 : at + 1;
    let i = from;
    for (;;) {
      const d = text.charCodeAt(i);
      if (i >= text.length || isLineEnd(d)) throw fail("the asset path does not end on its line");
      if (d === AT && (!triple || (text.charCodeAt(i + 1) === AT && text.charCodeAt(i + 2) === AT))) break;
      i++;
    }
    scan.assets++;
    return token("asset", text.slice(from, i), triple ? i + 3 : i + 1);
  }

  if (c === LESS) {
    let i = at + 1;
    for (;;) {
      const d = text.charCodeAt(i);
      if (i >= text.length || isLineEnd(d)) throw fail("the scene path does not end on its line");
      if (d === GREATER) break;
      i++;
    }
    return token("path", text.slice(at + 1, i), i + 1);
  }

  if (isIdentStart(c)) {
    const end = identEnd(text, at);
    return token("ident", text.slice(at, end), end);
  }

  const signed = c === PLUS || c === MINUS;
  const first = signed ? at + 1 : at;
  if (startsNumber(text, first)) {
    let i = digitsEnd(text, first);
    let integer = true;
    if (text.charCodeAt(i) === FULL_STOP) {
      integer = false;
      i = digitsEnd(text, i + 1);
    }
    const e = text.charCodeAt(i);
    if (e === 69 || e === 101) {
      integer = false;
      const sign = text.charCodeAt(i + 1);
      const digits = sign === PLUS || sign === MINUS ? i + 2 : i + 1;
      i = digitsEnd(text, digits);
      if (i === digits) throw fail("the exponent of a number has no digit");
    }
    const after = text.charCodeAt(i);
    if (isIdentPart(after) || after === FULL_STOP) {
      throw fail(`a letter, a digit, an underscore or a full stop follows the number ${text.slice(at, i)}`);
    }
    const content = text.slice(at, i);
    return token("number", content, i, Number(content), integer);
  }
  if (signed) {
    const end = isIdentStart(text.charCodeAt(first)) ? identEnd(text, first) : first;
    const word = text.slice(first, end);
    if (word !== "inf" && word !== "nan") throw fail("a sign has no number after it");
    return token("ident", text.slice(at, end), end);
  }

  if (PUNCTUATION.includes(text[at]!)) return token("punct", text[at]!, at + 1);
  throw fail(`the character ${JSON.stringify(String.fromCodePoint(text.codePointAt(at)!))} is not in the USD text subset`);
}

/** The value of a hexadecimal digit, or -1 for each other character code. */
function hexValue(c: number): number {
  if (isDigit(c)) return c - 48;
  const lower = c | 32;
  return lower >= 97 && lower <= 102 ? lower - 87 : -1;
}

/**
 * The text of the raw content of a string token. The function reads `\n`, `\r`, `\t` and `\x` with two hexadecimal
 * digits. Each other escaped character stands for itself. A backslash at the end gives no character.
 */
export function decodeUsdaString(raw: string): string {
  if (!raw.includes("\\")) return raw;
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    if (raw.charCodeAt(i) !== BACKSLASH) {
      out += raw[i];
      continue;
    }
    i++;
    if (i >= raw.length) break;
    const c = raw[i]!;
    const high = hexValue(raw.charCodeAt(i + 1));
    const low = hexValue(raw.charCodeAt(i + 2));
    if (c === "n") out += "\n";
    else if (c === "r") out += "\r";
    else if (c === "t") out += "\t";
    else if (c === "x" && high >= 0 && low >= 0) {
      out += String.fromCharCode(high * 16 + low);
      i += 2;
    } else out += c;
  }
  return out;
}

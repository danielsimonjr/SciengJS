/**
 * The tokenizer of the USD text reader (design section "USD text tokens"). It reads each character one time, from left
 * to right, and uses no regular expression on the text. Each token has the line and the column of its first character.
 */
import { RenderError, inputError } from "../errors.ts";
import { parseStringFloat } from "./ascii-number.ts";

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

/** Pre-indexed single-character punctuation strings for O(1) lookup without allocation. */
const PUNCT_BY_CODE: (string | undefined)[] = new Array(128);
for (const ch of "()[]{}=,;:") PUNCT_BY_CODE[ch.charCodeAt(0)] = ch;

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
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === UNDERSCORE;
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
export function skipUsdaBlanks(scan: UsdaScanner): void {
  const text = scan.text;
  const len = text.length;
  let at = scan.at;
  while (at < len) {
    const c = text.charCodeAt(at);
    if (c === SPACE || c === TAB) at++;
    else if (c === LF) {
      at++;
      scan.line++;
      scan.lineStart = at;
    } else if (c === CR) {
      at = text.charCodeAt(at + 1) === LF ? at + 2 : at + 1;
      scan.line++;
      scan.lineStart = at;
    } else if (c === HASH) {
      while (at < len) {
        const d = text.charCodeAt(at);
        if (d === LF || d === CR) break;
        at++;
      }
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
  return (c >= 48 && c <= 57) || (c === FULL_STOP && isDigit(text.charCodeAt(at + 1)));
}

/**
 * Reads the next token, or the end token at the end of the text. A character outside the subset, a bad number and a
 * string or a path that does not end reject with E_INPUT. One token more than the limit rejects with E_LIMIT.
 */
export function nextToken(scan: UsdaScanner): UsdaToken {
  skipUsdaBlanks(scan);
  const text = scan.text;
  const len = text.length;
  const at = scan.at;
  const line = scan.line;
  const column = at - scan.lineStart + 1;
  if (at >= len) return { kind: "end", text: "", value: NaN, integer: false, line, column };
  if (scan.tokens >= scan.maxTokens) {
    throw new RenderError("E_LIMIT", `line ${line}: the usda file has more than ${scan.maxTokens} tokens`, { limit: "unregistered", line, column });
  }
  scan.tokens++;
  const c = text.charCodeAt(at);

  if (c < 128) {
    const punct = PUNCT_BY_CODE[c];
    if (punct !== undefined) {
      scan.at = at + 1;
      return { kind: "punct", text: punct, value: NaN, integer: false, line, column };
    }
  }

  if (c === DOUBLE_QUOTE || c === SINGLE_QUOTE) {
    const triple = text.charCodeAt(at + 1) === c && text.charCodeAt(at + 2) === c;
    const from = triple ? at + 3 : at + 1;
    let i = from;
    for (;;) {
      if (i >= len) throw inputError(line, "the string does not end", column);
      const d = text.charCodeAt(i);
      if (d === BACKSLASH) i += 2;
      else if (d === LF || d === CR) {
        if (!triple) throw inputError(line, "the string does not end on its line", column);
        i = passLineEnd(scan, i);
      } else if (d === c && (!triple || (text.charCodeAt(i + 1) === c && text.charCodeAt(i + 2) === c))) break;
      else i++;
    }
    scan.at = triple ? i + 3 : i + 1;
    return { kind: "string", text: text.slice(from, i), value: NaN, integer: false, line, column };
  }

  if (c === AT) {
    const triple = text.charCodeAt(at + 1) === AT && text.charCodeAt(at + 2) === AT;
    const from = triple ? at + 3 : at + 1;
    let i = from;
    for (;;) {
      const d = text.charCodeAt(i);
      if (i >= len || d === LF || d === CR) throw inputError(line, "the asset path does not end on its line", column);
      if (d === AT && (!triple || (text.charCodeAt(i + 1) === AT && text.charCodeAt(i + 2) === AT))) break;
      i++;
    }
    scan.assets++;
    scan.at = triple ? i + 3 : i + 1;
    return { kind: "asset", text: text.slice(from, i), value: NaN, integer: false, line, column };
  }

  if (c === LESS) {
    let i = at + 1;
    for (;;) {
      const d = text.charCodeAt(i);
      if (i >= len || d === LF || d === CR) throw inputError(line, "the scene path does not end on its line", column);
      if (d === GREATER) break;
      i++;
    }
    scan.at = i + 1;
    return { kind: "path", text: text.slice(at + 1, i), value: NaN, integer: false, line, column };
  }

  if (isIdentStart(c)) {
    const end = identEnd(text, at);
    scan.at = end;
    return { kind: "ident", text: text.slice(at, end), value: NaN, integer: false, line, column };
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
      if (i === digits) throw inputError(line, "the exponent of a number has no digit", column);
    }
    const after = text.charCodeAt(i);
    if (isIdentPart(after) || after === FULL_STOP) {
      throw inputError(line, `a letter, a digit, an underscore or a full stop follows the number ${text.slice(at, i)}`, column);
    }
    const value = parseStringFloat(text, at, i);
    scan.at = i;
    return { kind: "number", text: text.slice(at, i), value, integer, line, column };
  }
  if (signed) {
    const end = isIdentStart(text.charCodeAt(first)) ? identEnd(text, first) : first;
    const word = text.slice(first, end);
    if (word !== "inf" && word !== "nan") throw inputError(line, "a sign has no number after it", column);
    scan.at = end;
    return { kind: "ident", text: text.slice(at, end), value: NaN, integer: false, line, column };
  }

  throw inputError(line, `the character ${JSON.stringify(String.fromCodePoint(text.codePointAt(at)!))} is not in the USD text subset`, column);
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

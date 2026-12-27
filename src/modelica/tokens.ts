/**
 * The tokenizer of the Modelica stage. It reads the source one time. It checks that the brackets are balanced, so the
 * parser can skip a bracketed text with a loop. It evaluates nothing: a number and a string stay text.
 */
import { inputError, RenderError } from "../errors.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";

/** The kind of a Modelica token. A `quoted` token is an identifier in single quotes. */
export type TokenKind = "name" | "keyword" | "quoted" | "number" | "string" | "symbol";

/** One token of a Modelica source, with its raw text, its one-based line and its one-based column. */
export interface Token {
  readonly kind: TokenKind;
  /** The text of the source. A string and a quoted identifier keep their quotes and their escapes. */
  readonly text: string;
  readonly line: number;
  readonly column: number;
  /** The position of the first character of the token in the source. */
  readonly offset: number;
}

/** The most tokens of one source. */
export const MAX_MODELICA_TOKENS = 200_000;
/** The most characters of one identifier. The quotes of a quoted identifier count. */
export const MAX_MODELICA_NAME = 256;

/** The keywords of Modelica 3.6. A keyword is never an identifier. */
export const KEYWORDS: ReadonlySet<string> = new Set(
  (
    "algorithm and annotation block break class connect connector constant constrainedby der discrete each else elseif " +
    "elsewhen encapsulated end enumeration equation expandable extends external false final flow for function if import " +
    "impure in initial inner input loop model not operator or outer output package parameter partial protected public " +
    "pure record redeclare replaceable return stream then true type when while within"
  ).split(" "),
);

/** The symbols with two characters. The tokenizer tries them before the symbols with one character. */
const LONG_SYMBOLS = [":=", "==", "<>", "<=", ">=", ".+", ".-", ".*", "./", ".^"] as const;
/** The symbols with one character. */
const SHORT_SYMBOLS = "(){}[];:,.=+-*/^<>";
/** The closing bracket of each opening bracket. */
const CLOSER: Readonly<Record<string, string>> = { "(": ")", "[": "]", "{": "}" };
/** The escapes of a string and the character of each. */
const STRING_ESCAPES: Readonly<Record<string, string>> = {
  "'": "'",
  '"': '"',
  "?": "?",
  "\\": "\\",
  a: "\u0007",
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
  v: "\v",
};

const NAME = /[A-Za-z_][A-Za-z0-9_]*/y;
/** Digits with an optional fraction, or a point and digits. The exponent is read after it. */
const MANTISSA = /(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)/y;
const EXPONENT = /[eE][+-]?[0-9]+/y;

/** The text of a sticky pattern at a position, or undefined. */
function match(pattern: RegExp, source: string, at: number): string | undefined {
  pattern.lastIndex = at;
  return pattern.exec(source)?.[0];
}

/** The value of a string token: the text between its quotes, with each escape as its character. */
export function stringValue(token: Token): string {
  return token.text.slice(1, -1).replace(/\\(.)/g, (_all, c: string) => STRING_ESCAPES[c]!);
}

/**
 * Splits a Modelica source into tokens. The function skips comments and white space. A comment, a string or a quoted
 * identifier that is not closed rejects with E_INPUT, and so does a bad escape, a character outside the token set and a
 * bracket with no partner. More tokens than `maxTokens`, a long identifier and deep brackets reject with E_LIMIT. Each
 * rejection has a line and a column.
 */
export function tokenize(source: string, maxTokens: number = MAX_MODELICA_TOKENS): Token[] {
  const tokens: Token[] = [];
  /** The opening brackets that are not closed yet. */
  const open: Token[] = [];
  let at = 0;
  let line = 1;
  let lineStart = 0;

  /** Moves the line count over the text from `from` up to `to`. */
  const countLines = (from: number, to: number): void => {
    for (let k = source.indexOf("\n", from); k >= 0 && k < to; k = source.indexOf("\n", k + 1)) {
      line += 1;
      lineStart = k + 1;
    }
  };

  while (at < source.length) {
    const ch = source[at]!;
    if (ch === "\n") {
      at += 1;
      line += 1;
      lineStart = at;
      continue;
    }
    if (ch === " " || ch === "\t" || ch === "\r") {
      at += 1;
      continue;
    }
    if (source.startsWith("//", at)) {
      const end = source.indexOf("\n", at);
      at = end < 0 ? source.length : end;
      continue;
    }
    const column = at - lineStart + 1;
    if (source.startsWith("/*", at)) {
      const end = source.indexOf("*/", at + 2);
      if (end < 0) throw inputError(line, "the comment is not closed by */", column);
      countLines(at, end);
      at = end + 2;
      continue;
    }
    if (tokens.length >= maxTokens) throw new RenderError("E_LIMIT", `the source holds more than ${maxTokens} tokens`, { limit: "unregistered", line, column });
    let kind: TokenKind;
    let end: number;
    if (ch === '"') {
      end = stringEnd(source, at, line, column);
      kind = "string";
    } else if (ch === "'") {
      end = quotedEnd(source, at, line, column);
      kind = "quoted";
    } else {
      const word = match(NAME, source, at);
      const mantissa = word === undefined ? match(MANTISSA, source, at) : undefined;
      if (word !== undefined) {
        end = at + word.length;
        kind = KEYWORDS.has(word) ? "keyword" : "name";
      } else if (mantissa !== undefined) {
        end = at + mantissa.length;
        if (source[end] === "e" || source[end] === "E") {
          const exponent = match(EXPONENT, source, end);
          if (exponent === undefined) throw inputError(line, "the exponent of the number has no digit", column);
          end += exponent.length;
        }
        kind = "number";
      } else {
        const symbol = LONG_SYMBOLS.find((s) => source.startsWith(s, at)) ?? (SHORT_SYMBOLS.includes(ch) ? ch : undefined);
        if (symbol === undefined) {
          throw inputError(line, `the character "${String.fromCodePoint(source.codePointAt(at)!)}" is outside the subset`, column);
        }
        end = at + symbol.length;
        kind = "symbol";
      }
    }
    if ((kind === "name" || kind === "quoted") && end - at > MAX_MODELICA_NAME) {
      throw new RenderError("E_LIMIT", `an identifier is longer than ${MAX_MODELICA_NAME} characters`, { limit: "unregistered", line, column });
    }
    const token: Token = { kind, text: source.slice(at, end), line, column, offset: at };
    if (kind === "symbol") checkBracket(token, open);
    tokens.push(token);
    if (kind === "string") countLines(at, end);
    at = end;
  }
  const last = open[open.length - 1];
  if (last !== undefined) throw inputError(last.line, `the bracket "${last.text}" is not closed`, last.column);
  return tokens;
}

/** Keeps the stack of the open brackets. A closing bracket must close the last opening bracket. */
function checkBracket(token: Token, open: Token[]): void {
  if (CLOSER[token.text] !== undefined) {
    if (open.length >= MAX_NESTING) throw nestingError("Modelica brackets", token.line, token.column);
    open.push(token);
    return;
  }
  if (token.text !== ")" && token.text !== "]" && token.text !== "}") return;
  const opener = open.pop();
  if (opener === undefined) throw inputError(token.line, `the bracket "${token.text}" has no opening bracket`, token.column);
  if (CLOSER[opener.text] !== token.text) {
    throw inputError(token.line, `the bracket "${token.text}" does not close the bracket "${opener.text}" of line ${opener.line}`, token.column);
  }
}

/** The position after the closing quote of the string that starts at `at`. */
function stringEnd(source: string, at: number, line: number, column: number): number {
  for (let k = at + 1; k < source.length; k += 1) {
    const c = source[k]!;
    if (c === '"') return k + 1;
    if (c !== "\\") continue;
    const escaped = source[k + 1];
    if (escaped === undefined) break;
    if (STRING_ESCAPES[escaped] === undefined) throw inputError(line, `the escape \\${escaped} is not permitted in a string`, column);
    k += 1;
  }
  throw inputError(line, "the string is not closed by a double quote", column);
}

/** The position after the closing quote of the quoted identifier that starts at `at`. */
function quotedEnd(source: string, at: number, line: number, column: number): number {
  for (let k = at + 1; k < source.length; k += 1) {
    const c = source[k]!;
    if (c === "'") {
      if (k === at + 1) throw inputError(line, "the quoted identifier is empty", column);
      return k + 1;
    }
    if (c === "\n") break;
    if (c < " " || c > "~") throw inputError(line, "a quoted identifier holds printable ASCII characters only", column);
    if (c !== "\\") continue;
    const escaped = source[k + 1];
    if (escaped === undefined) break;
    if (escaped !== "'" && escaped !== "\\") throw inputError(line, `the escape \\${escaped} is not permitted in a quoted identifier`, column);
    k += 1;
  }
  throw inputError(line, "the quoted identifier is not closed", column);
}

import { count } from "../scan-work.ts";

/**
 * A forward-only reader of one content line. Each method reads characters from the position `at` and never moves
 * back, so the work of one line is linear in its length. Each character that a method reads adds one to the
 * scan-work count. The parsers of the native Mermaid layouts read their lines with it, so that no run of blanks
 * can make a regular expression try each way to split the run.
 */
export class LineReader {
  /** The position of the next character to read. */
  at = 0;

  /** The line that the reader reads. */
  readonly text: string;

  /** Makes a reader at the start of `text`. */
  constructor(text: string) {
    this.text = text;
  }

  /** True when the reader is at the end of the line. */
  atEnd(): boolean {
    return this.at >= this.text.length;
  }

  private advance(n: number): void {
    count(n);
    this.at += n;
  }

  /** Reads a run of spaces and tabs (only spaces when `spacesOnly`). Returns the length of the run. */
  blanks(spacesOnly = false): number {
    const start = this.at;
    while (this.at < this.text.length && isBlank(this.text.charCodeAt(this.at), spacesOnly)) this.advance(1);
    return this.at - start;
  }

  /** Reads `word` when the line holds it at the position. Returns true when it read the word. */
  literal(word: string): boolean {
    if (!this.text.startsWith(word, this.at)) return false;
    this.advance(word.length);
    return true;
  }

  /** Reads the first word of `words` that the line holds at the position. List a longer word before its prefix. */
  oneOf<T extends string>(words: readonly T[]): T | undefined {
    for (const word of words) if (this.literal(word)) return word;
    return undefined;
  }

  /**
   * Reads an identifier: a letter or an underscore, then letters, digits and underscores. With `hyphens`, a hyphen
   * that a letter, a digit or an underscore follows is part of the identifier too. Returns undefined, and reads
   * nothing, when no identifier starts at the position.
   */
  id(hyphens: boolean): string | undefined {
    const start = this.at;
    if (!isIdStart(this.text.charCodeAt(this.at))) return undefined;
    this.advance(1);
    for (;;) {
      while (isIdPart(this.text.charCodeAt(this.at))) this.advance(1);
      if (!hyphens || this.text[this.at] !== "-" || !isIdPart(this.text.charCodeAt(this.at + 1))) break;
      this.advance(1);
    }
    return this.text.slice(start, this.at);
  }

  /**
   * Reads the rest of the line and returns it. Returns undefined when the rest holds a line terminator (CR, LF,
   * U+2028 or U+2029), which the `.` of a regular expression does not match, so a line keeps the result that the
   * grammar gave it before.
   */
  rest(): string | undefined {
    const start = this.at;
    while (this.at < this.text.length) {
      const code = this.text.charCodeAt(this.at);
      if (code === 0x0a || code === 0x0d || code === 0x2028 || code === 0x2029) return undefined;
      this.advance(1);
    }
    return this.text.slice(start);
  }
}

function isBlank(code: number, spacesOnly: boolean): boolean {
  return code === 0x20 || (!spacesOnly && code === 0x09);
}

function isIdStart(code: number): boolean {
  return (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a) || code === 0x5f;
}

function isIdPart(code: number): boolean {
  return isIdStart(code) || (code >= 0x30 && code <= 0x39);
}

/**
 * Reads a line of the form `keyword [blanks text]`, as in `loop retry` or `end`. Returns the keyword and the text
 * after the blanks (empty when the line holds only the keyword), or undefined for any other line.
 */
export function readKeywordLine<T extends string>(text: string, words: readonly T[]): { word: T; rest: string } | undefined {
  const r = new LineReader(text);
  const word = r.oneOf(words);
  if (word === undefined) return undefined;
  if (r.atEnd()) return { word, rest: "" };
  if (r.blanks() === 0) return undefined;
  const rest = r.rest();
  return rest === undefined ? undefined : { word, rest };
}

/**
 * Reads `[blanks] : [blanks] text` up to the end of the line, with at least `minBlanks` blanks on each side of the
 * colon. Returns the text, or undefined when the line does not have this form or the text is empty.
 */
export function readLabel(r: LineReader, minBlanks: number, spacesOnly = false): string | undefined {
  if (r.blanks(spacesOnly) < minBlanks || !r.literal(":") || r.blanks(spacesOnly) < minBlanks) return undefined;
  const rest = r.rest();
  return rest === undefined || rest === "" ? undefined : rest;
}

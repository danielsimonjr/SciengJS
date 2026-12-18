/**
 * The nesting scan of a DOT source (design section "The nesting limit of a DOT source"). Graphviz WASM has a small
 * stack, and a deep nest breaks the memory of its module. The scan reads the text that Graphviz reads, in one linear
 * pass, and rejects a deep source with E_LIMIT before Graphviz runs.
 */
import { nestingError } from "../nesting.ts";

/**
 * The deepest nesting of the subgraphs and of the elements of HTML strings of a DOT source, in levels. The lowest
 * measured failure was 204 levels: `fdp` with nested clusters that each have an HTML label.
 */
export const DOT_MAX_NESTING = 100;

/** The deepest nesting of the fields of one record label, in levels. The lowest measured failure was 2031 levels. */
export const DOT_MAX_RECORD_NESTING = 1000;

/**
 * The deepest nesting of the subgraphs and of the HTML elements of the DOT text that a stage writes from its model, in
 * levels. The lowest measured failure of nested clusters was 204 levels.
 */
export const MODEL_DOT_MAX_NESTING = 128;

/** The bound of the subgraph levels, and the error of a text that passes a bound. */
interface Limits {
  readonly bound: number;
  /** The E_LIMIT error of a construct that passes its bound, at a line and a column. */
  readonly error: (record: boolean, line: number, column: number) => Error;
}

/** The limits of a DOT source of the caller. The error names the construct and gives its position. */
const SOURCE_LIMITS: Limits = {
  bound: DOT_MAX_NESTING,
  error: (record, line, column) =>
    record ? nestingError("DOT record label", line, column, DOT_MAX_RECORD_NESTING) : nestingError("DOT source", line, column, DOT_MAX_NESTING),
};

/** The limits of the DOT text of a model. The error names the drawing and gives no position, because the caller did not write the text. */
const MODEL_LIMITS: Limits = {
  bound: MODEL_DOT_MAX_NESTING,
  error: () => nestingError("drawing", undefined, undefined, MODEL_DOT_MAX_NESTING),
};

/** A position in a text. The position counts the lines that it passes. */
class Position {
  index = 0;
  line = 1;
  /** The index of the first character of the line. */
  private lineStart = 0;
  private readonly text: string;

  constructor(text: string) {
    this.text = text;
  }

  /** Moves forward to an index, and counts each line feed on the way. */
  moveTo(index: number): void {
    const end = Math.min(index, this.text.length);
    for (; this.index < end; this.index++) {
      if (this.text[this.index] === "\n") {
        this.line++;
        this.lineStart = this.index + 1;
      }
    }
  }

  /** The column of the position, one-based, in UTF-16 code units. */
  column(): number {
    return this.index - this.lineStart + 1;
  }
}

/** The index after the first occurrence of a mark at or after `from` and before `end`, or `end` when the mark is not there. */
function after(text: string, mark: string, from: number, end: number): number {
  for (let i = from; i + mark.length <= end; i++) if (text.startsWith(mark, i)) return i + mark.length;
  return end;
}

/** The index after the `>` that closes the `<` at `start`, as the lexer of Graphviz counts the angle brackets, or the end of the text. */
function htmlEnd(text: string, start: number): number {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === "<") depth++;
    else if (text[i] === ">" && --depth === 0) return i + 1;
  }
  return text.length;
}

/** The index after the `>` that ends the tag at `from`, or `end`. A `>` in a quoted attribute value does not end the tag. */
function tagEnd(text: string, from: number, end: number): number {
  for (let i = from; i < end; i++) {
    const c = text[i];
    if (c === ">") return i + 1;
    if (c === '"' || c === "'") {
      const quote = text.indexOf(c, i + 1);
      if (quote === -1) return end;
      i = quote;
    }
  }
  return end;
}

/**
 * Counts the record fields of the text from `from` to `end`, from the given level, and returns the open braces at the
 * end. Each `{` adds one level and each `}` gives one back. A backslash makes the next character text.
 */
function recordLevels(text: string, at: Position, from: number, end: number, level: number, limits: Limits): number {
  let depth = level;
  for (let i = from; i < end; i++) {
    const c = text[i];
    if (c === "\\") {
      i++;
    } else if (c === "{") {
      if (++depth > DOT_MAX_RECORD_NESTING) {
        at.moveTo(i);
        throw limits.error(true, at.line, at.column());
      }
    } else if (c === "}" && depth > 0) {
      depth--;
    }
  }
  return depth;
}

/**
 * Moves past an HTML string and returns the open record braces at its end. Each open element adds one level to the
 * levels of the subgraphs around the string, and an end tag gives one level back. A self-closing element, a comment, a
 * CDATA section and a processing instruction add no level. The text of a comment, a CDATA section or a processing
 * instruction closes no element. Graphviz reads the HTML string of a record shape as a record label, so each brace of
 * the string also counts as a record field, from the given level.
 */
function scanHtml(text: string, at: Position, base: number, level: number, limits: Limits): number {
  const end = htmlEnd(text, at.index);
  const record = recordLevels(text, at, at.index + 1, end - 1, level, limits);
  let depth = 0;
  let i = at.index + 1;
  while (i < end) {
    if (text[i] !== "<") {
      i++;
    } else if (text.startsWith("<!--", i)) {
      i = after(text, "-->", i + 4, end);
    } else if (text.startsWith("<![CDATA[", i)) {
      i = after(text, "]]>", i + 9, end);
    } else if (text.startsWith("<?", i)) {
      i = after(text, "?>", i + 2, end);
    } else if (text[i + 1] === "!") {
      i = after(text, ">", i + 2, end);
    } else if (text[i + 1] === "/") {
      if (depth > 0) depth--;
      i = after(text, ">", i + 2, end);
    } else {
      const close = tagEnd(text, i + 1, end);
      if (text[close - 2] !== "/") {
        depth++;
        if (base + depth > limits.bound) {
          at.moveTo(i);
          throw limits.error(false, at.line, at.column());
        }
      }
      i = close;
    }
  }
  at.moveTo(end);
  return record;
}

/**
 * Moves past a quoted string and returns the open braces at its end. Each `{` adds one level of a record label, from
 * the given level, and each `}` gives one back. A backslash makes the next character a part of the string, so `\"`
 * does not end the string and `\{` adds no level.
 */
function scanQuoted(text: string, at: Position, level: number, limits: Limits): number {
  let i = at.index + 1;
  while (i < text.length && text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
  const depth = recordLevels(text, at, at.index + 1, i, level, limits);
  at.moveTo(i + 1);
  return depth;
}

/** Whether a character is a blank of the lexer of Graphviz. */
const isBlank = (c: string): boolean => c === " " || c === "\t" || c === "\n" || c === "\r" || c === "\f" || c === "\v" || c === "\uFEFF";

/**
 * Rejects with E_LIMIT a DOT text that nests deeper than its bounds, and gives the line and the column of the `{` or
 * the `<` that passes the bound. The scan reads the text as the lexer of Graphviz reads it:
 *
 * - Each `{` in the body of a graph adds one level of the subgraphs, and each `}` gives one back. Each open element of
 *   an HTML string adds one level to them. The bound of these levels is DOT_MAX_NESTING.
 * - Each `{` of a quoted string or of an HTML string adds one level of a record label. Strings that `+` joins are one
 *   label. The bound of these levels is DOT_MAX_RECORD_NESTING.
 * - A comment starts with `/*`, `//` or `#`. The text of a comment adds no level.
 */
export function scanDotNesting(text: string): void {
  scan(text, SOURCE_LIMITS);
}

/**
 * Rejects with E_LIMIT the DOT text that a stage writes from its model, when the text nests deeper than
 * MODEL_DOT_MAX_NESTING levels of subgraphs and HTML elements, or deeper than DOT_MAX_RECORD_NESTING record levels.
 */
export function scanModelDotNesting(text: string): void {
  scan(text, MODEL_LIMITS);
}

/** The scan of `scanDotNesting`, with the given limits. */
function scan(text: string, limits: Limits): void {
  const at = new Position(text);
  let braces = 0;
  // The record levels at the end of the last quoted or HTML string, and whether a `+` after that string joins the next one.
  let carry = 0;
  let afterString = false;
  let joined = false;
  while (at.index < text.length) {
    const c = text[at.index]!;
    const next = text[at.index + 1];
    if (c === '"') {
      carry = scanQuoted(text, at, joined ? carry : 0, limits);
      afterString = true;
      joined = false;
    } else if (c === "<") {
      carry = scanHtml(text, at, Math.max(0, braces - 1), joined ? carry : 0, limits);
      afterString = true;
      joined = false;
    } else if (c === "#" || (c === "/" && next === "/")) {
      const feed = text.indexOf("\n", at.index);
      at.moveTo(feed === -1 ? text.length : feed);
    } else if (c === "/" && next === "*") {
      const close = text.indexOf("*/", at.index + 2);
      at.moveTo(close === -1 ? text.length : close + 2);
    } else if (isBlank(c)) {
      at.moveTo(at.index + 1);
    } else if (c === "+" && afterString) {
      joined = true;
      afterString = false;
      at.moveTo(at.index + 1);
    } else {
      afterString = false;
      joined = false;
      if (c === "{") {
        braces++;
        // The body of the graph is level 0, so a brace at the depth braces adds the level braces - 1.
        if (braces - 1 > limits.bound) throw limits.error(false, at.line, at.column());
      } else if (c === "}" && braces > 0) {
        braces--;
      }
      at.moveTo(at.index + 1);
    }
  }
}

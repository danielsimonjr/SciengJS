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

/** Computes one-based line and UTF-16 column for an offset. Called only on the error path. */
function positionAt(text: string, offset: number): { line: number; column: number } {
  const end = Math.min(offset, text.length);
  let line = 1;
  let lineStart = 0;
  let nl = text.indexOf("\n", 0);
  while (nl !== -1 && nl < end) {
    line++;
    lineStart = nl + 1;
    nl = text.indexOf("\n", lineStart);
  }
  return { line, column: end - lineStart + 1 };
}

/** The index after the first occurrence of a mark at or after `from` and before `end`, or `end` when the mark is not there. */
function after(text: string, mark: string, from: number, end: number): number {
  const idx = text.indexOf(mark, from);
  return idx === -1 || idx + mark.length > end ? end : idx + mark.length;
}

/** The index after the `>` that closes the `<` at `start`, as the lexer of Graphviz counts the angle brackets, or the end of the text. */
function htmlEnd(text: string, start: number): number {
  const len = text.length;
  let depth = 0;
  for (let i = start; i < len; i++) {
    const c = text.charCodeAt(i);
    if (c === 60 /* < */) depth++;
    else if (c === 62 /* > */ && --depth === 0) return i + 1;
  }
  return len;
}

/** The index after the `>` that ends the tag at `from`, or `end`. A `>` in a quoted attribute value does not end the tag. */
function tagEnd(text: string, from: number, end: number): number {
  for (let i = from; i < end; i++) {
    const c = text.charCodeAt(i);
    if (c === 62 /* > */) return i + 1;
    if (c === 34 /* " */ || c === 39 /* ' */) {
      const quote = text.indexOf(c === 34 ? '"' : "'", i + 1);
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
function recordLevels(text: string, from: number, end: number, level: number, limits: Limits): number {
  let depth = level;
  for (let i = from; i < end; i++) {
    const c = text.charCodeAt(i);
    if (c === 92 /* \ */) {
      i++;
    } else if (c === 123 /* { */) {
      if (++depth > DOT_MAX_RECORD_NESTING) {
        const pos = positionAt(text, i);
        throw limits.error(true, pos.line, pos.column);
      }
    } else if (c === 125 /* } */ && depth > 0) {
      depth--;
    }
  }
  return depth;
}

/**
 * Moves past an HTML string and returns its end index and open record braces. Each open element adds one level to the
 * levels of the subgraphs around the string, and an end tag gives one level back. A self-closing element, a comment, a
 * CDATA section and a processing instruction add no level. The text of a comment, a CDATA section or a processing
 * instruction closes no element. Graphviz reads the HTML string of a record shape as a record label, so each brace of
 * the string also counts as a record field, from the given level.
 */
function scanHtml(text: string, start: number, base: number, level: number, limits: Limits): { end: number; record: number } {
  const end = htmlEnd(text, start);
  const record = recordLevels(text, start + 1, end - 1, level, limits);
  let depth = 0;
  let i = start + 1;
  while (i < end) {
    const lt = text.indexOf("<", i);
    if (lt === -1 || lt >= end) break;
    i = lt;
    const next = text.charCodeAt(i + 1);
    if (next === 33 /* ! */) {
      if (text.startsWith("<!--", i)) {
        i = after(text, "-->", i + 4, end);
      } else if (text.startsWith("<![CDATA[", i)) {
        i = after(text, "]]>", i + 9, end);
      } else {
        i = after(text, ">", i + 2, end);
      }
    } else if (next === 63 /* ? */) {
      i = after(text, "?>", i + 2, end);
    } else if (next === 47 /* / */) {
      if (depth > 0) depth--;
      i = after(text, ">", i + 2, end);
    } else {
      const close = tagEnd(text, i + 1, end);
      if (text.charCodeAt(close - 2) !== 47 /* / */) {
        depth++;
        if (base + depth > limits.bound) {
          const pos = positionAt(text, i);
          throw limits.error(false, pos.line, pos.column);
        }
      }
      i = close;
    }
  }
  return { end, record };
}

/** Whether a UTF-16 code unit is a blank of the lexer of Graphviz. */
function isBlankCode(c: number): boolean {
  return c === 32 || (c >= 9 && c <= 13) || c === 0xfeff;
}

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
  const len = text.length;
  let i = 0;
  let braces = 0;
  // The record levels at the end of the last quoted or HTML string, and whether a `+` after that string joins the next one.
  let carry = 0;
  let afterString = false;
  let joined = false;
  while (i < len) {
    const c = text.charCodeAt(i);
    if (c === 34 /* " */) {
      let depth = joined ? carry : 0;
      i++;
      while (i < len) {
        const ch = text.charCodeAt(i);
        if (ch === 34 /* " */) {
          i++;
          break;
        }
        if (ch === 92 /* \ */) {
          i += 2;
          continue;
        }
        if (ch === 123 /* { */) {
          if (++depth > DOT_MAX_RECORD_NESTING) {
            const pos = positionAt(text, i);
            throw limits.error(true, pos.line, pos.column);
          }
        } else if (ch === 125 /* } */ && depth > 0) {
          depth--;
        }
        i++;
      }
      carry = depth;
      afterString = true;
      joined = false;
    } else if (c === 60 /* < */) {
      const html = scanHtml(text, i, braces > 1 ? braces - 1 : 0, joined ? carry : 0, limits);
      i = html.end;
      carry = html.record;
      afterString = true;
      joined = false;
    } else if (c === 35 /* # */) {
      const feed = text.indexOf("\n", i);
      i = feed === -1 ? len : feed;
    } else if (c === 47 /* / */) {
      const next = text.charCodeAt(i + 1);
      if (next === 47 /* / */) {
        const feed = text.indexOf("\n", i);
        i = feed === -1 ? len : feed;
      } else if (next === 42 /* * */) {
        const close = text.indexOf("*/", i + 2);
        i = close === -1 ? len : close + 2;
      } else {
        afterString = false;
        joined = false;
        i++;
      }
    } else if (isBlankCode(c)) {
      i++;
    } else if (c === 43 /* + */ && afterString) {
      joined = true;
      afterString = false;
      i++;
    } else {
      afterString = false;
      joined = false;
      if (c === 123 /* { */) {
        braces++;
        // The body of the graph is level 0, so a brace at the depth braces adds the level braces - 1.
        if (braces - 1 > limits.bound) {
          const pos = positionAt(text, i);
          throw limits.error(false, pos.line, pos.column);
        }
      } else if (c === 125 /* } */ && braces > 0) {
        braces--;
      }
      i++;
    }
  }
}

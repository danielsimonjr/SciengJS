/** The characters of a font name that the graph stage keeps: letters, digits, space, comma, period, underscore, plus and hyphen. */
const FONT_NAME = /^[\p{L}\p{N} ,._+-]*$/u;

/** The FACE attribute of an HTML-like label, with its quoted value. */
const FACE_ATTRIBUTE = /\bFACE\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;

/** Quick case-insensitive guard before scanning an HTML label for FACE attributes. */
const HAS_FACE = /face/i;

/** Checks whether a font name holds only characters permitted by FONT_NAME, with an ASCII fast path. */
function isSafeFontName(name: string): boolean {
  for (let i = 0; i < name.length; i++) {
    const c = name.charCodeAt(i);
    if (c >= 0x80) return FONT_NAME.test(name);
    if (
      !(
        (c >= 97 && c <= 122) ||
        (c >= 65 && c <= 90) ||
        (c >= 48 && c <= 57) ||
        c === 32 ||
        c === 44 ||
        c === 46 ||
        c === 95 ||
        c === 43 ||
        c === 45
      )
    ) {
      return false;
    }
  }
  return true;
}

/** The XML references that an HTML-like label decodes. */
function decodeHtmlLabel(text: string): string {
  if (!text.includes("&")) return text;
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (_all, ref: string) => {
    if (ref[0] === "#") {
      const cp = ref[1] === "x" || ref[1] === "X" ? Number.parseInt(ref.slice(2), 16) : Number.parseInt(ref.slice(1), 10);
      return cp > 0x10ffff ? "\u{FFFD}" : String.fromCodePoint(cp);
    }
    // An unknown name decodes to a character that FONT_NAME refuses, so the check fails closed.
    return ({ quot: '"', amp: "&", lt: "<", gt: ">", apos: "'" } as Record<string, string>)[ref.toLowerCase()] ?? "&";
  });
}

/** One attribute that the scanner removed: its key, the line of the key and the text of its value. */
export interface ImageRemoval {
  key: string;
  line: number;
  file: string;
}

/** The source without its external-resource attributes, and the removals when no callback receives them. */
export interface StripResult {
  source: string;
  removed: ImageRemoval[];
}

interface Span {
  start: number;
  end: number;
}

interface ValueToken {
  kind: "ident" | "string" | "html";
  text: string;
  end: number;
}

function isSpaceCode(c: number): boolean {
  return c === 32 || (c >= 9 && c <= 13);
}

// DOT identifiers take every byte from 0x80 upward, so every non-ASCII character counts as a letter.
function isWordCode(c: number): boolean {
  return (
    (c >= 97 && c <= 122) ||
    (c >= 65 && c <= 90) ||
    (c >= 48 && c <= 57) ||
    c === 46 ||
    c === 95 ||
    c >= 0x80
  );
}

/** Skips whitespace and all DOT comments (//, /* ... * /, and #). */
function skipAllTrivia(source: string, from: number): number {
  const len = source.length;
  let i = from;
  while (i < len) {
    const c = source.charCodeAt(i);
    if (isSpaceCode(c)) {
      i++;
      continue;
    }
    if (c === 47 /* / */) {
      const next = source.charCodeAt(i + 1);
      if (next === 47 /* / */) {
        const nl = source.indexOf("\n", i + 2);
        i = nl === -1 ? len : nl;
        continue;
      }
      if (next === 42 /* * */) {
        const close = source.indexOf("*/", i + 2);
        i = close === -1 ? len : close + 2;
        continue;
      }
    }
    // The lexer of Graphviz reads a # anywhere outside a string as a comment to the end of the line.
    if (c === 35 /* # */) {
      const nl = source.indexOf("\n", i + 1);
      i = nl === -1 ? len : nl;
      continue;
    }
    break;
  }
  return i;
}

/** Skips whitespace and C/C++ comments between a value and its optional ',' or ';' separator. */
function skipSeparatorTrivia(source: string, from: number): number {
  const len = source.length;
  let j = from;
  while (j < len) {
    const c = source.charCodeAt(j);
    if (isSpaceCode(c)) {
      j++;
      continue;
    }
    if (c === 47 /* / */) {
      const next = source.charCodeAt(j + 1);
      if (next === 47 /* / */) {
        const nl = source.indexOf("\n", j + 2);
        j = nl === -1 ? len : nl;
        continue;
      }
      if (next === 42 /* * */) {
        const close = source.indexOf("*/", j + 2);
        j = close === -1 ? len : close + 2;
        continue;
      }
    }
    break;
  }
  return j;
}

/** Decodes one quoted string segment starting at `start` (which points to `"`). */
function readStringSegment(
  source: string,
  start: number,
  keepName: boolean,
): { text: string; name: string | undefined; end: number; hasBackslash: boolean } {
  const len = source.length;
  let i = start + 1;
  let hasBackslash = false;
  while (i < len) {
    const c = source.charCodeAt(i);
    if (c === 92 /* \ */) {
      hasBackslash = true;
      i += i + 1 < len ? 2 : 1;
      continue;
    }
    if (c === 34 /* " */) {
      i++;
      break;
    }
    i++;
  }
  const end = i;
  const contentEnd = end > start + 1 && source.charCodeAt(end - 1) === 34 ? end - 1 : end;
  if (!hasBackslash) {
    return { text: source.slice(start + 1, contentEnd), name: undefined, end, hasBackslash: false };
  }
  const parts: string[] = [];
  let segStart = start + 1;
  let j = start + 1;
  while (j < contentEnd) {
    if (source.charCodeAt(j) === 92 /* \ */ && j + 1 < len) {
      if (j > segStart) parts.push(source.slice(segStart, j));
      parts.push(source[j + 1]!);
      j += 2;
      segStart = j;
      continue;
    }
    j++;
  }
  if (j > segStart) parts.push(source.slice(segStart, j));
  const text = parts.join("");
  // DOT removes a continued newline and the backslash of an escaped quote.
  // The resource scanner deliberately removes more escapes than DOT does.
  let name: string | undefined;
  if (keepName && end - start !== text.length + 2) {
    name = source.slice(start + 1, end - 1).replace(/\\(["\\\n])/g, (pair, ch) => (ch === "\n" ? "" : ch === '"' ? ch : pair));
  }
  return { text, name, end, hasBackslash: true };
}

/** Reads a quoted string together with any `+`-joined string continuations. */
function readJoinedString(
  source: string,
  start: number,
  keepName: boolean,
): { text: string; name: string | undefined; end: number } {
  const first = readStringSegment(source, start, keepName);
  let text = first.text;
  let name = first.name;
  let end = first.end;
  while (true) {
    const plus = skipAllTrivia(source, end);
    if (plus >= source.length || source.charCodeAt(plus) !== 43 /* + */) break;
    const nextStr = skipAllTrivia(source, plus + 1);
    if (nextStr >= source.length || source.charCodeAt(nextStr) !== 34 /* " */) break;
    const seg = readStringSegment(source, nextStr, keepName);
    if (name !== undefined || seg.name !== undefined) {
      name = (name ?? text) + (seg.name ?? seg.text);
    }
    text += seg.text;
    end = seg.end;
  }
  return { text, name, end };
}

/** Scans an HTML string starting at `<` and returns the index right after the matching `>` (or EOF). */
function scanHtmlEnd(source: string, start: number): { end: number; contentEnd: number } {
  const len = source.length;
  let i = start + 1;
  let depth = 1;
  while (i < len && depth > 0) {
    const c = source.charCodeAt(i);
    if (c === 60 /* < */) {
      depth++;
    } else if (c === 62 /* > */) {
      depth--;
      if (depth === 0) {
        return { end: i + 1, contentEnd: i };
      }
    }
    i++;
  }
  return { end: i, contentEnd: i };
}

/** Reads an attribute value token (ident, joined string, or HTML string) starting at `from`. */
function readValueToken(source: string, from: number): ValueToken | undefined {
  const len = source.length;
  if (from >= len) return undefined;
  const c = source.charCodeAt(from);
  if (c === 34 /* " */) {
    const s = readJoinedString(source, from, false);
    return { kind: "string", text: s.text, end: s.end };
  }
  if (c === 60 /* < */) {
    const h = scanHtmlEnd(source, from);
    return { kind: "html", text: source.slice(from + 1, h.contentEnd), end: h.end };
  }
  if (isWordCode(c)) {
    let i = from + 1;
    while (i < len && isWordCode(source.charCodeAt(i))) i++;
    return { kind: "ident", text: source.slice(from, i), end: i };
  }
  return undefined;
}

/** Counts the lines from a known position, so that a scan with many hits reads the source once. */
class LineCounter {
  private nextLine: number;
  private line = 1;

  private readonly source: string;

  constructor(source: string) {
    this.source = source;
    this.nextLine = source.indexOf("\n");
  }

  /** The line of an index. The indexes of the calls must not decrease. */
  at(index: number): number {
    let nl = this.nextLine;
    while (nl !== -1 && nl < index) {
      this.line++;
      nl = this.source.indexOf("\n", nl + 1);
    }
    this.nextLine = nl;
    return this.line;
  }
}

/** Replaces each non-overlapping sorted range in `source` with spaces, keeping every newline intact. */
function applyRemovals(source: string, ranges: readonly Span[]): string {
  const parts: string[] = [];
  let cursor = 0;
  let nl = 0;
  for (let r = 0; r < ranges.length; r++) {
    const { start, end } = ranges[r]!;
    if (start > cursor) parts.push(source.slice(cursor, start));
    if (r === 0 || (nl !== -1 && nl < start)) nl = source.indexOf("\n", start);
    if (nl === -1 || nl >= end) {
      parts.push(" ".repeat(end - start));
    } else {
      let p = start;
      while (nl !== -1 && nl < end) {
        if (nl > p) parts.push(" ".repeat(nl - p));
        parts.push("\n");
        p = nl + 1;
        nl = source.indexOf("\n", p);
      }
      if (end > p) parts.push(" ".repeat(end - p));
    }
    cursor = end;
  }
  if (cursor < source.length) parts.push(source.slice(cursor));
  return parts.join("");
}

function classifyKey(text: string): 0 | 1 | 2 {
  if (text === "image" || text === "stylesheet") return 1;
  if (text === "fontname" || text === "labelfontname") return 2;
  return 0;
}

/**
 * Removes each image and stylesheet attribute of a DOT source, each font name with a character outside FONT_NAME and
 * each such FACE attribute of an HTML-like label, and reports its key, line and value. Comments, quoted strings and
 * the rest of each HTML string keep their text. With a callback the scanner reports each removal at once and stores none.
 * The graph JSON reader also requests a report of the assignments that its projection omits by name.
 */
export function stripImageAttributes(
  source: string,
  report?: (item: ImageRemoval) => void,
  omitted?: (name: string, line: number) => void,
): StripResult {
  const len = source.length;
  const keepNames = omitted !== undefined;
  const removed: ImageRemoval[] = [];
  let spans: Span[] | undefined;
  let lines: LineCounter | undefined;

  const lineAt = (index: number): number => {
    lines ??= new LineCounter(source);
    return lines.at(index);
  };

  const recordRemoval = (start: number, end: number, key: string, file: string): void => {
    spans ??= [];
    spans.push({ start, end });
    const item = { key, line: lineAt(start), file };
    if (report === undefined) removed.push(item);
    else report(item);
  };

  let pos = 0;
  while (pos < len) {
    pos = skipAllTrivia(source, pos);
    if (pos >= len) break;
    const start = pos;
    const c = source.charCodeAt(pos);

    if (c === 60 /* < */) {
      const h = scanHtmlEnd(source, start);
      pos = h.end;
      if (keepNames && h.contentEnd > start + 1 && source.charCodeAt(start + 1) === 95 /* _ */) {
        const eqPos = skipAllTrivia(source, pos);
        if (eqPos < len && source.charCodeAt(eqPos) === 61 /* = */) {
          omitted!(source.slice(start + 1, h.contentEnd), lineAt(start));
        }
      }
      if (h.contentEnd - (start + 1) >= 7) {
        const htmlText = source.slice(start + 1, h.contentEnd);
        if (HAS_FACE.test(htmlText)) {
          for (const m of htmlText.matchAll(FACE_ATTRIBUTE)) {
            const face = decodeHtmlLabel(m[1] ?? m[2] ?? "");
            if (!isSafeFontName(face)) {
              const mStart = start + 1 + m.index;
              recordRemoval(mStart, mStart + m[0].length, "FACE", face);
            }
          }
        }
      }
      continue;
    }

    let keyText: string | undefined;
    let keyKind: 0 | 1 | 2 = 0;
    let keyName: string | undefined;

    if (c === 34 /* " */) {
      // Fast-scan the first quoted segment; only allocate slices when needed.
      let i = start + 1;
      let hasBackslash = false;
      while (i < len) {
        const ch = source.charCodeAt(i);
        if (ch === 92 /* \ */) {
          hasBackslash = true;
          i += i + 1 < len ? 2 : 1;
          continue;
        }
        if (ch === 34 /* " */) {
          i++;
          break;
        }
        i++;
      }
      const afterFirst = skipAllTrivia(source, i);
      let hasPlus = false;
      if (afterFirst < len && source.charCodeAt(afterFirst) === 43 /* + */) {
        const afterPlus = skipAllTrivia(source, afterFirst + 1);
        hasPlus = afterPlus < len && source.charCodeAt(afterPlus) === 34 /* " */;
      }

      if (!hasBackslash && !hasPlus) {
        pos = afterFirst;
        const contentEnd = i > start + 1 && source.charCodeAt(i - 1) === 34 ? i - 1 : i;
        const contentLen = contentEnd - (start + 1);
        const startsUnderscore = keepNames && contentLen > 0 && source.charCodeAt(start + 1) === 95;
        if (contentLen === 5 && source.startsWith("image", start + 1)) {
          keyText = "image";
          keyKind = 1;
        } else if (contentLen === 10 && source.startsWith("stylesheet", start + 1)) {
          keyText = "stylesheet";
          keyKind = 1;
        } else if (contentLen === 8 && source.startsWith("fontname", start + 1)) {
          keyText = "fontname";
          keyKind = 2;
        } else if (contentLen === 13 && source.startsWith("labelfontname", start + 1)) {
          keyText = "labelfontname";
          keyKind = 2;
        } else if (startsUnderscore) {
          keyName = source.slice(start + 1, contentEnd);
        } else {
          continue;
        }
      } else {
        const joined = readJoinedString(source, start, keepNames);
        pos = joined.end;
        keyText = joined.text;
        keyName = joined.name ?? joined.text;
        keyKind = classifyKey(keyText);
      }
    } else if (isWordCode(c)) {
      let i = start + 1;
      while (i < len && isWordCode(source.charCodeAt(i))) i++;
      pos = i;
      const identLen = i - start;
      if (identLen === 5 && source.startsWith("image", start)) {
        keyText = "image";
        keyKind = 1;
      } else if (identLen === 10 && source.startsWith("stylesheet", start)) {
        keyText = "stylesheet";
        keyKind = 1;
      } else if (identLen === 8 && source.startsWith("fontname", start)) {
        keyText = "fontname";
        keyKind = 2;
      } else if (identLen === 13 && source.startsWith("labelfontname", start)) {
        keyText = "labelfontname";
        keyKind = 2;
      } else if (keepNames && c === 95 /* _ */) {
        keyName = source.slice(start, i);
      } else {
        continue;
      }
    } else {
      pos++;
      continue;
    }

    if (keepNames && keyName !== undefined && keyName.charCodeAt(0) === 95 /* _ */) {
      const eqPos = skipAllTrivia(source, pos);
      if (eqPos < len && source.charCodeAt(eqPos) === 61 /* = */) {
        omitted!(keyName, lineAt(start));
      }
    }

    if (keyKind === 0) continue;

    const eqPos = skipAllTrivia(source, pos);
    if (eqPos >= len || source.charCodeAt(eqPos) !== 61 /* = */) continue;
    const valPos = skipAllTrivia(source, eqPos + 1);
    const value = readValueToken(source, valPos);
    if (value === undefined) continue;

    pos = value.end;
    if (keyKind === 2 && isSafeFontName(value.kind === "html" ? decodeHtmlLabel(value.text) : value.text)) {
      continue;
    }
    let end = value.end;
    const sep = skipSeparatorTrivia(source, value.end);
    if (sep < len) {
      const sepCode = source.charCodeAt(sep);
      if (sepCode === 44 /* , */ || sepCode === 59 /* ; */) {
        end = sep + 1;
      }
    }
    recordRemoval(start, end, keyText!, value.text);
  }

  return { source: spans === undefined ? source : applyRemovals(source, spans), removed };
}

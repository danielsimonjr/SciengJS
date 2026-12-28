/** The attribute keys that name an external resource. The scanner removes each of them. */
const EXTERNAL_KEYS: readonly string[] = ["image", "stylesheet"];

/**
 * The attribute keys of a font name. Graphviz writes a font name into the SVG with no escape, so the scanner removes
 * each font name that holds a character outside FONT_NAME.
 */
const FONT_KEYS: readonly string[] = ["fontname", "labelfontname"];

/** The characters of a font name that the graph stage keeps: letters, digits, space, comma, period, underscore, plus and hyphen. */
const FONT_NAME = /^[\p{L}\p{N} ,._+-]*$/u;

/** The FACE attribute of an HTML-like label, with its quoted value. */
const FACE_ATTRIBUTE = /\bFACE\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;

/** The XML references that an HTML-like label decodes. */
function decodeHtmlLabel(text: string): string {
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

type TokenKind = "ident" | "string" | "html" | "char";

interface Token {
  kind: TokenKind;
  /** The DOT spelling when backslashes differ from the resource scanner text. */
  name?: string;
  text: string;
  start: number;
  end: number;
}

interface Range {
  start: number;
  end: number;
  key: string;
  line: number;
  file: string;
}

function isSpace(c: string): boolean {
  return c === " " || c === "\t" || c === "\r" || c === "\n" || c === "\f" || c === "\v";
}

// DOT identifiers take every byte from 0x80 upward, so every non-ASCII character counts as a letter.
function isWordChar(c: string): boolean {
  return (
    (c >= "a" && c <= "z") ||
    (c >= "A" && c <= "Z") ||
    (c >= "0" && c <= "9") ||
    c === "." ||
    c === "_" ||
    c >= "\u0080"
  );
}

function tokenize(source: string, keepNames: boolean): Token[] {
  const tokens: Token[] = [];
  const len = source.length;
  let i = 0;
  while (i < len) {
    const c = source[i];
    if (isSpace(c)) {
      i++;
      continue;
    }
    if (c === "/" && source[i + 1] === "/") {
      i += 2;
      while (i < len && source[i] !== "\n") {
        i++;
      }
      continue;
    }
    if (c === "/" && source[i + 1] === "*") {
      i += 2;
      while (i < len && !(source[i] === "*" && source[i + 1] === "/")) {
        i++;
      }
      if (i < len) {
        i += 2;
      }
      continue;
    }
    // The lexer of Graphviz reads a # anywhere outside a string as a comment to the end of the line.
    if (c === "#") {
      while (i < len && source[i] !== "\n") {
        i++;
      }
      continue;
    }
    if (c === '"') {
      const start = i;
      i++;
      let text = "";
      while (i < len) {
        const ch = source[i];
        if (ch === "\\" && i + 1 < len) {
          text += source[i + 1];
          i += 2;
          continue;
        }
        if (ch === '"') {
          i++;
          break;
        }
        text += ch;
        i++;
      }
      const token: Token = { kind: "string", text, start, end: i };
      // DOT removes a continued newline and the backslash of an escaped quote.
      // The resource scanner deliberately removes more escapes than DOT does.
      if (keepNames && i - start !== text.length + 2) {
        token.name = source.slice(start + 1, i - 1).replace(/\\(["\\\n])/g, (pair, ch) => ch === "\n" ? "" : ch === '"' ? ch : pair);
      }
      tokens.push(token);
      continue;
    }
    if (c === "<") {
      const start = i;
      i++;
      let text = "";
      let depth = 1;
      while (i < len && depth > 0) {
        const ch = source[i];
        if (ch === "<") {
          depth++;
        } else if (ch === ">") {
          depth--;
          if (depth === 0) {
            i++;
            break;
          }
        }
        text += ch;
        i++;
      }
      tokens.push({ kind: "html", text, start, end: i });
      continue;
    }
    if (isWordChar(c)) {
      const start = i;
      let text = "";
      while (i < len && isWordChar(source[i])) {
        text += source[i];
        i++;
      }
      tokens.push({ kind: "ident", text, start, end: i });
      continue;
    }
    tokens.push({ kind: "char", text: c, start: i, end: i + 1 });
    i++;
  }
  return joinConcatenations(tokens);
}

// DOT joins quoted strings with "+". The joined text is one string token.
function joinConcatenations(tokens: Token[]): Token[] {
  const joined: Token[] = [];
  for (const token of tokens) {
    const last = joined[joined.length - 1];
    const prior = joined[joined.length - 2];
    if (token.kind === "string" && last?.kind === "char" && last.text === "+" && prior?.kind === "string") {
      joined.length -= 2;
      const merged: Token = { kind: "string", text: prior.text + token.text, start: prior.start, end: token.end };
      if (prior.name !== undefined || token.name !== undefined) merged.name = (prior.name ?? prior.text) + (token.name ?? token.text);
      joined.push(merged);
      continue;
    }
    joined.push(token);
  }
  return joined;
}

function skipTrivia(source: string, from: number): number {
  const len = source.length;
  let j = from;
  while (j < len) {
    const c = source[j];
    if (isSpace(c)) {
      j++;
      continue;
    }
    if (c === "/" && source[j + 1] === "/") {
      j += 2;
      while (j < len && source[j] !== "\n") {
        j++;
      }
      continue;
    }
    if (c === "/" && source[j + 1] === "*") {
      j += 2;
      while (j < len && !(source[j] === "*" && source[j + 1] === "/")) {
        j++;
      }
      if (j < len) {
        j += 2;
      }
      continue;
    }
    break;
  }
  return j;
}

/** Counts the lines from a known position, so that a scan with many hits reads the source once. */
class LineCounter {
  private index = 0;
  private line = 1;

  private readonly source: string;

  constructor(source: string) {
    this.source = source;
  }

  /** The line of an index. The indexes of the calls must not decrease. */
  at(index: number): number {
    for (; this.index < index; this.index++) {
      if (this.source[this.index] === "\n") {
        this.line++;
      }
    }
    return this.line;
  }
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
  const tokens = tokenize(source, omitted !== undefined);
  let chars: string[] | undefined;
  const removed: ImageRemoval[] = [];
  const remove = ({ start, end, key, line, file }: Range): void => {
    chars ??= source.split("");
    for (let k = start; k < end; k++) chars[k] = source[k] === "\n" ? "\n" : " ";
    if (report === undefined) removed.push({ key, line, file });
    else report({ key, line, file });
  };
  const lines = new LineCounter(source);
  for (let i = 0; i < tokens.length; i++) {
    const key = tokens[i];
    const name = key.name ?? key.text;
    if (omitted && name.startsWith("_") && tokens[i + 1]?.kind === "char" && tokens[i + 1].text === "=") {
      omitted(name, lines.at(key.start));
    }
    if (key.kind === "html") {
      for (const m of key.text.matchAll(FACE_ATTRIBUTE)) {
        const face = decodeHtmlLabel(m[1] ?? m[2] ?? "");
        if (!FONT_NAME.test(face)) {
          const start = key.start + 1 + m.index;
          remove({ start, end: start + m[0].length, key: "FACE", line: lines.at(start), file: face });
        }
      }
      continue;
    }
    const isWordKey = key.kind === "ident" || key.kind === "string";
    const isExternal = isWordKey && EXTERNAL_KEYS.includes(key.text);
    const isFont = isWordKey && FONT_KEYS.includes(key.text);
    if (!isExternal && !isFont) {
      continue;
    }
    const eq = tokens[i + 1];
    if (!eq || eq.kind !== "char" || eq.text !== "=") {
      continue;
    }
    const value = tokens[i + 2];
    if (!value || (value.kind !== "ident" && value.kind !== "string" && value.kind !== "html")) {
      continue;
    }
    if (isFont && FONT_NAME.test(value.kind === "html" ? decodeHtmlLabel(value.text) : value.text)) {
      i += 2;
      continue;
    }
    let end = value.end;
    const sep = skipTrivia(source, value.end);
    if (sep < source.length && (source[sep] === "," || source[sep] === ";")) {
      end = sep + 1;
    }
    remove({ start: key.start, end, key: key.text, line: lines.at(key.start), file: value.text });
    i += 2;
  }
  return { source: chars === undefined ? source : chars.join(""), removed };
}

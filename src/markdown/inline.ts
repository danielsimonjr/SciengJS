/** One inline node of a Markdown text. */
export type Inline =
  | { kind: "text"; text: string }
  | { kind: "code"; text: string }
  | { kind: "image"; text: string; src: string }
  | { kind: "break" }
  | { kind: "em" | "strong"; children: Inline[] }
  | { kind: "link"; url: string; children: Inline[] };

/** An offline document can supply a checked image from its own files. Only fragment links stay active. */
export interface OfflineMedia {
  image(url: string, alt: string, warn: (message: string) => void): Extract<Inline, { kind: "image" }> | undefined;
  references?: ReadonlyMap<string, string>;
}

/** Reduce whitespace and case differences in the label of a reference-style image. */
export function referenceLabel(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

/** The warning for an image without a local resource. */
export const IMAGE_WARNING = "an image is not loaded; the page shows its alt text";

/** The warning of a link whose URL is not on the allow-list. */
export const LINK_WARNING = "a link that is not http, https, mailto or a fragment is shown as text";

/** A plain character: a marker can start here. */
const PLAIN = 0;
/** The backslash of an escape. The output does not hold it. */
const SKIP = 1;
/** An escaped character. The output holds it as text, and no marker starts here. */
const LITERAL = 2;
/** A character of an inline code span, with its backticks. */
const CODE = 3;

const PUNCTUATION = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~";
const WHITESPACE = /\s/;
const WORD = /[\p{L}\p{N}]/u;
/** Characters that can start or affect an inline Markdown construct. */
const INLINE_SPECIAL = /[*_`[!\\\n]/;

function isSpaceAt(text: string, index: number): boolean {
  const c = text.charCodeAt(index);
  if (c < 128) return c === 32 || c === 9 || c === 10 || c === 13 || c === 11 || c === 12;
  return WHITESPACE.test(text[index]!);
}

/** True when the URL of a link may become a hyperlink: http, https, mailto or a fragment. */
export function linkAllowed(url: string): boolean {
  return /^(?:https?:\/\/|mailto:|#)/i.test(url);
}

/**
 * The positions of a text that pass one test, in rising order. The list is built on the first question, in one pass.
 * Each question is then a binary search, so the questions of one text cost no more than a linear pass in total.
 */
class Positions {
  private list: number[] | undefined;
  private readonly length: number;
  private readonly test: (index: number) => boolean;
  private scanText: string | undefined;
  private scanChar: string | undefined;

  constructor(length: number, test: (index: number) => boolean) {
    this.length = length;
    this.test = test;
  }

  /** Restricts the scan to positions where `text` holds `ch`, using native `indexOf`. */
  only(text: string, ch: string): void {
    this.scanText = text;
    this.scanChar = ch;
  }

  private all(): number[] {
    if (this.list === undefined) {
      this.list = [];
      if (this.scanText !== undefined && this.scanChar !== undefined) {
        for (let i = this.scanText.indexOf(this.scanChar); i !== -1; i = this.scanText.indexOf(this.scanChar, i + 1)) {
          if (this.test(i)) this.list.push(i);
        }
      } else {
        for (let i = 0; i < this.length; i++) if (this.test(i)) this.list.push(i);
      }
    }
    return this.list;
  }

  /** The number of positions before `index`. */
  before(index: number): number {
    const list = this.all();
    let low = 0;
    let high = list.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((list[middle] as number) < index) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  /** The first position at or after `index`, or the length of the text when there is none. */
  next(index: number): number {
    const list = this.all();
    const at = this.before(index);
    return at < list.length ? (list[at] as number) : this.length;
  }
}

/**
 * Reads one inline text. The text is the lines of a paragraph, a heading, a list item or a table cell, joined with
 * line feeds. `firstLine` is the document line of the first line. `warn` gets each warning with its document line.
 *
 * The work is linear in the length of the text, apart from a logarithmic factor. One pass marks the escapes and the
 * code spans. Each closing marker has a fixed test that does not depend on its opening marker, so a sorted list of the
 * positions answers each search. A span of one marker holds no closing position of that marker, so the same marker
 * cannot open in it: the depth of the walk is at most the number of marker kinds.
 */
export function readInline(text: string, firstLine: number, warn: (line: number, message: string) => void, media?: OfflineMedia): Inline[] {
  const n = text.length;
  if (n === 0) return [];
  if (!INLINE_SPECIAL.test(text)) return [{ kind: "text", text }];
  const mask = new Uint8Array(n);
  const codeAt = new Map<number, { end: number; text: string }>();
  if (text.includes("\\") || text.includes("`")) {
    markEscapesAndCode(text, mask, codeAt);
  }

  const plain = (i: number, ch: string): boolean => i >= 0 && i < n && text.charCodeAt(i) === ch.charCodeAt(0) && mask[i] === PLAIN;
  const afterText = (i: number): boolean => i > 0 && !isSpaceAt(text, i - 1);
  const beforeWord = (i: number): boolean => i < n && WORD.test(text[i] as string);
  const closers = {
    star1: new Positions(n, (i) => plain(i, "*") && !plain(i - 1, "*") && !plain(i + 1, "*") && afterText(i)),
    star2: new Positions(n, (i) => plain(i, "*") && plain(i + 1, "*") && afterText(i)),
    star3: new Positions(n, (i) => plain(i, "*") && plain(i + 1, "*") && plain(i + 2, "*") && afterText(i)),
    under1: new Positions(n, (i) => plain(i, "_") && !plain(i - 1, "_") && !plain(i + 1, "_") && afterText(i) && !beforeWord(i + 1)),
    under2: new Positions(n, (i) => plain(i, "_") && plain(i + 1, "_") && afterText(i) && !beforeWord(i + 2)),
  };
  closers.star1.only(text, "*");
  closers.star2.only(text, "*");
  closers.star3.only(text, "*");
  closers.under1.only(text, "_");
  closers.under2.only(text, "_");
  const lineFeeds = new Positions(n, (i) => text.charCodeAt(i) === 10);
  lineFeeds.only(text, "\n");
  let brackets: Map<number, number> | undefined;

  /** The closing bracket of the opening bracket at `open`, from one pass with a stack over the plain brackets. */
  const closingBracket = (open: number): number | undefined => {
    if (brackets === undefined) {
      brackets = new Map();
      const stack: number[] = [];
      for (let i = 0; i < n; i++) {
        const c = text.charCodeAt(i);
        if (c !== 91 && c !== 93) continue;
        if (plain(i, "[")) stack.push(i);
        else if (plain(i, "]") && stack.length > 0) brackets.set(stack.pop() as number, i);
      }
    }
    return brackets.get(open);
  };

  /** The text between two positions with each escape resolved. */
  const unescaped = (from: number, to: number): string => {
    let hasSkip = false;
    for (let i = from; i < to; i++) {
      if (mask[i] === SKIP) {
        hasSkip = true;
        break;
      }
    }
    if (!hasSkip) return text.slice(from, to);
    let out = "";
    for (let i = from; i < to; i++) if (mask[i] !== SKIP) out += text[i];
    return out;
  };

  /**
   * The target of a link or an image whose opening bracket is at `open`: the closing bracket and the closing parenthesis.
   * The parenthesis must be in the span that ends at `end`. The bracket is before it, so the bracket is in the span also.
   */
  const target = (open: number, end: number): { close: number; paren: number } | undefined => {
    const close = closingBracket(open);
    if (close === undefined || !plain(close + 1, "(")) return undefined;
    let paren = close + 2;
    while (paren < end) {
      const c = text.charCodeAt(paren);
      if (isSpaceAt(text, paren) || ((c === 40 || c === 41) && mask[paren] === PLAIN)) break;
      paren++;
    }
    if (paren >= end || text[paren] !== ")") return undefined;
    return { close, paren };
  };

  /** An offline image may use a full, collapsed or shortcut reference. Bound the label before copying its text. */
  const imageTarget = (open: number, end: number): { close: number; paren: number; url: string } | undefined => {
    const direct = target(open, end);
    if (direct) return { ...direct, url: text.slice(direct.close + 2, direct.paren) };
    if (!media?.references?.size) return undefined;
    const close = closingBracket(open);
    if (close === undefined || close >= end || plain(close + 1, "(")) return undefined;
    const paren = plain(close + 1, "[") ? closingBracket(close + 1) : close;
    if (paren === undefined || paren >= end) return undefined;
    const [from, to] = paren > close + 2 ? [close + 2, paren] : [open + 1, close];
    if (to - from > 999) return undefined;
    const url = media.references.get(referenceLabel(unescaped(from, to)));
    return url ? { close, paren, url } : undefined;
  };

  const walk = (start: number, end: number, links: boolean): Inline[] => {
    const out: Inline[] = [];
    let buffer = "";
    const flush = (): void => {
      if (buffer !== "") out.push({ kind: "text", text: buffer });
      buffer = "";
    };
    /** Reads the span of an emphasis marker of `size` characters at `i`. Returns the position after the span, or -1. */
    const span = (i: number, size: number, list: Positions, wrap: (children: Inline[]) => Inline): number => {
      const close = list.next(i + size + 1);
      if (close + size > end) return -1;
      flush();
      out.push(wrap(walk(i + size, close, links)));
      return close + size;
    };
    let i = start;
    while (i < end) {
      const state = mask[i];
      const ch = text[i] as string;
      if (state === SKIP) {
        i++;
      } else if (state === LITERAL) {
        buffer += ch;
        i++;
      } else if (state === CODE) {
        const code = codeAt.get(i) as { end: number; text: string };
        flush();
        out.push({ kind: "code", text: code.text });
        i = code.end;
      } else if (ch === "\n") {
        const backslash = i > start && mask[i - 1] === PLAIN && text[i - 1] === "\\";
        const spaces = buffer.endsWith("  ");
        buffer = backslash ? buffer.slice(0, -1) : buffer.replace(/[ \t]+$/, "");
        if (backslash || spaces) {
          flush();
          out.push({ kind: "break" });
        } else {
          buffer += "\n";
        }
        i++;
      } else if (ch === "*" || ch === "_") {
        let run = 1;
        const most = ch === "*" ? 3 : 2;
        while (run < most && i + run < end && plain(i + run, ch)) run++;
        const opens = i + run < end && !WHITESPACE.test(text[i + run] as string) && (ch === "*" || i === 0 || !WORD.test(text[i - 1] as string));
        let next = -1;
        if (opens && ch === "*" && run === 3) next = span(i, 3, closers.star3, (c) => ({ kind: "strong", children: [{ kind: "em", children: c }] }));
        else if (opens && run === 2) next = span(i, 2, ch === "*" ? closers.star2 : closers.under2, (c) => ({ kind: "strong", children: c }));
        else if (opens) next = span(i, 1, ch === "*" ? closers.star1 : closers.under1, (c) => ({ kind: "em", children: c }));
        if (next === -1) {
          buffer += ch;
          i++;
        } else {
          i = next;
        }
      } else if (ch === "[" && links) {
        const found = target(i, end);
        if (found === undefined) {
          buffer += ch;
          i++;
          continue;
        }
        const url = unescaped(found.close + 2, found.paren);
        const children = walk(i + 1, found.close, false);
        flush();
        if (media ? url.startsWith("#") : linkAllowed(url)) {
          out.push({ kind: "link", url, children });
        } else {
          for (const child of children) out.push(child);
          if (media) warn(firstLine + lineFeeds.before(i), "an offline document shows a non-fragment link as text");
          else warn(firstLine + lineFeeds.before(i), LINK_WARNING);
        }
        i = found.paren + 1;
      } else if (ch === "!" && plain(i + 1, "[")) {
        const found = imageTarget(i + 1, end);
        if (found === undefined) {
          buffer += ch;
          i++;
          continue;
        }
        const alt = unescaped(i + 2, found.close);
        const image = media?.image(found.url, alt, (message) => warn(firstLine + lineFeeds.before(i), message));
        if (image) {
          flush();
          out.push(image);
        } else {
          buffer += alt;
          warn(firstLine + lineFeeds.before(i), IMAGE_WARNING);
        }
        i = found.paren + 1;
      } else {
        const segStart = i;
        i++;
        while (i < end && mask[i] === PLAIN) {
          const c = text.charCodeAt(i);
          if (c === 10 || c === 42 || c === 95 || c === 91 || c === 33) break;
          i++;
        }
        buffer += text.slice(segStart, i);
      }
    }
    flush();
    return out;
  };
  return walk(0, n, true);
}

/**
 * Marks the escapes and the inline code spans of a text, in one pass from the left. A backslash before an ASCII
 * punctuation character is an escape. A run of backticks opens a code span when a later run has the same length. One
 * pass first records the last run of each length, so a run with no closing run costs one look-up.
 */
function markEscapesAndCode(text: string, mask: Uint8Array, codeAt: Map<number, { end: number; text: string }>): void {
  const n = text.length;
  const runLength = (from: number): number => {
    let to = from;
    while (to < n && text[to] === "`") to++;
    return to - from;
  };
  let lastRun: Map<number, number> | undefined;
  const lastRunOf = (length: number): number => {
    if (lastRun === undefined) {
      lastRun = new Map();
      for (let i = text.indexOf("`"); i !== -1; ) {
        const length = runLength(i);
        lastRun.set(length, i);
        i = text.indexOf("`", i + length);
      }
    }
    return lastRun.get(length) ?? -1;
  };
  let i = 0;
  while (i < n) {
    const ch = text[i];
    if (ch === "\\" && i + 1 < n && PUNCTUATION.includes(text[i + 1] as string)) {
      mask[i] = SKIP;
      mask[i + 1] = LITERAL;
      i += 2;
    } else if (ch === "`") {
      const length = runLength(i);
      const from = i + length;
      if (lastRunOf(length) < from) {
        i = from;
        continue;
      }
      let close = text.indexOf("`", from);
      for (let found = runLength(close); found !== length; found = runLength(close)) close = text.indexOf("`", close + found);
      mask.fill(CODE, i, close + length);
      codeAt.set(i, { end: close + length, text: codeText(text.slice(from, close)) });
      i = close + length;
    } else {
      i++;
    }
  }
}

/** The text of a code span: a line end is a space, and one space at each end goes when both ends have one. */
function codeText(raw: string): string {
  const text = raw.replace(/\n/g, " ");
  if (text.length >= 2 && text.startsWith(" ") && text.endsWith(" ") && text.trim() !== "") return text.slice(1, -1);
  return text;
}

import { inputError } from "../errors.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";

const modifiers = new Set(["public", "private", "protected", "meta", "noncomputable", "unsafe", "partial", "nonrec", "local", "scoped"]);
const close = new Map([["(", ")"], ["[", "]"], ["{", "}"]]);
const part = /[\p{L}_][\p{L}\p{M}\p{N}_!?']*|«[^»\n]+»/uy;
const raw = /r#*"/y;

/**
 * Reads up to four words of each command line outside groups. That covers a keyword, a second
 * keyword such as the all of import all, a name and any extra token. An empty word marks a symbol or literal.
 * Keep no tokens of a declaration body. Comments nest, and a raw string needs its own closing hashes.
 */
export function* headers(source: string): Generator<{ line: number; words: string[] }> {
  const groups: { end: string; line: number }[] = [];
  let at = 0;
  let line = 1;
  let start = 1;
  let words: string[] = [];

  function advance(): void {
    if (source[at++] === "\n") line++;
  }

  function comment(): void {
    const from = line;
    at += 2;
    let depth = 1;
    while (at < source.length) {
      if (source.startsWith("/-", at)) {
        if (++depth > MAX_NESTING) throw nestingError("Lean comment", line);
        at += 2;
      } else if (source.startsWith("-/", at)) {
        at += 2;
        if (--depth === 0) return;
      } else advance();
    }
    throw inputError(from, "unclosed Lean comment");
  }

  function literal(quote: string, hashes?: number): void {
    const from = line;
    at += hashes === undefined ? 1 : hashes + 2;
    while (at < source.length) {
      if (source[at] === quote) {
        at++;
        if (hashes === undefined) return;
        const end = at + hashes;
        while (at < end && source[at] === "#") at++;
        if (at === end) return;
      } else if (hashes === undefined && source[at] === "\\") {
        at++;
        if (at < source.length) advance();
      } else advance();
    }
    throw inputError(from, "unclosed Lean literal");
  }

  while (at < source.length) {
    const ch = source[at]!;
    if (/\s/.test(ch)) { advance(); continue; }
    if (source.startsWith("--", at)) {
      while (at < source.length && source[at] !== "\n") at++;
      continue;
    }
    if (source.startsWith("/-", at)) { comment(); continue; }

    if (words.length > 0 && line !== start) {
      yield { line: start, words };
      words = [];
    }
    const keep = groups.length === 0 && words.length < 4;
    const tokenLine = line;
    const attribute = source.startsWith("@[", at);
    const end = close.get(attribute ? "[" : ch);
    let word = "";
    raw.lastIndex = at;
    const openRaw = ch === "r" ? raw.exec(source) : null;
    if (openRaw) literal('"', openRaw[0].length - 2);
    else if (ch === '"' || ch === "'") literal(ch);
    else if (end) {
      if (groups.length === MAX_NESTING) throw nestingError("Lean group", line);
      groups.push({ end, line });
      at += attribute ? 2 : 1;
      // Attributes can precede a command. An instance can give a priority before its name.
      if (attribute || (ch === "(" && words.length === 1 && words[0] === "instance")) continue;
    } else if (")]}".includes(ch)) {
      if (groups.pop()?.end !== ch) throw inputError(line, "unmatched Lean closing bracket");
      at++;
    } else {
      const begin = at;
      for (;;) {
        part.lastIndex = at;
        if (!part.test(source)) {
          if (source[at] === "«") throw inputError(line, "expected a closed Lean identifier");
          if (at > begin) at--; // The last dot is punctuation, for example in f.{u}.
          break;
        }
        at = part.lastIndex;
        if (source[at] !== ".") break;
        at++;
      }
      if (at === begin) at++;
      else if (keep) word = source.slice(begin, at);
    }
    if (!keep || (words.length === 0 && modifiers.has(word))) continue;
    if (words.length === 0) start = tokenLine;
    words.push(word);
  }
  if (groups.length) throw inputError(groups.at(-1)!.line, "unclosed Lean group");
  if (words.length) yield { line: start, words };
}

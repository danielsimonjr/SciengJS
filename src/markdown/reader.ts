import { MAX_NESTING, nestingError } from "../nesting.ts";
import { readInline, referenceLabel, type Inline, type OfflineMedia } from "./inline.ts";

/** The most warnings that one document gives. One more line then gives the number of the warnings that are not shown. */
export const MAX_DOCUMENT_WARNINGS = 100;

/** A fenced code block. `line` is the document line of its opening fence. `language` is the first word of the info string. */
export interface CodeBlock {
  kind: "code";
  language: string;
  text: string;
  line: number;
  /** A literal fence holds source or cached data, even when its language names a diagram. */
  literal?: boolean;
}

/** Optional support for the media and block directives of an offline document. */
export interface OfflineDocument extends OfflineMedia {
  /** Account for all cells, including empty cells, before expanding the rows. */
  table(count: number, line: number): void;
  directive(text: string, warn: (message: string) => void): { inline?: Inline; literalNext?: boolean };
}

/** One item of a list: its text and, at the first level, one nested list. */
export interface ListItem {
  inlines: Inline[];
  list?: ListBlock;
}

/** A list. An ordered list keeps the number of its first item. */
export interface ListBlock {
  kind: "list";
  ordered: boolean;
  start: number;
  items: ListItem[];
}

/** The alignment of one table column. The empty text is no alignment. */
export type Alignment = "" | "left" | "center" | "right";

/** One block of a Markdown document. */
export type Block =
  | { kind: "heading"; level: number; inlines: Inline[] }
  | { kind: "paragraph"; inlines: Inline[] }
  | CodeBlock
  | { kind: "quote"; blocks: Block[] }
  | ListBlock
  | { kind: "rule" }
  | { kind: "table"; align: Alignment[]; head: Inline[][]; rows: Inline[][][] };

/** A document that the reader read. */
export interface MarkdownDocument {
  blocks: Block[];
  /** The first `MAX_DOCUMENT_WARNINGS` warnings, each with its line. */
  warnings: string[];
  /** The number of the warnings after the first `MAX_DOCUMENT_WARNINGS`. */
  hidden: number;
}

/** One line of the source with its one-based number in the document. */
interface Line {
  text: string;
  line: number;
}

/** The marker of a list item. */
interface Marker {
  ordered: boolean;
  start: number;
  /** The text of the item after the marker. */
  text: string;
}

/** An opening fence. */
interface Fence {
  char: string;
  length: number;
  indent: number;
  language: string;
}

/** The number of spaces before the first other character. A tab counts as 4 spaces. */
function indentOf(text: string): number {
  let indent = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === " ") indent++;
    else if (text[i] === "\t") indent += 4;
    else break;
  }
  return indent;
}

/** The text of a block start: the line with its indent removed, or undefined when the indent is 4 spaces or more. */
function blockText(text: string): string | undefined {
  return indentOf(text) <= 3 ? text.trimStart() : undefined;
}

function isBlank(text: string): boolean {
  return text.trim() === "";
}

/** Reads an ATX heading: 1 to 6 number signs, then a space or the end of the line. A closing sequence goes. */
function headingOf(text: string): { level: number; text: string } | undefined {
  const rest = blockText(text);
  if (rest === undefined) return undefined;
  let level = 0;
  while (rest[level] === "#") level++;
  if (level < 1 || level > 6) return undefined;
  if (level < rest.length && rest[level] !== " " && rest[level] !== "\t") return undefined;
  let content = rest.slice(level).trim();
  let end = content.length;
  while (end > 0 && content[end - 1] === "#") end--;
  if (end === 0 || content[end - 1] === " " || content[end - 1] === "\t") content = content.slice(0, end).trim();
  return { level, text: content };
}

/** Reads an opening fence: 3 or more backticks or tildes. The info string of a backtick fence holds no backtick. */
function fenceOf(text: string): Fence | undefined {
  const rest = blockText(text);
  if (rest === undefined) return undefined;
  const char = rest[0];
  if (char !== "`" && char !== "~") return undefined;
  let length = 0;
  while (rest[length] === char) length++;
  if (length < 3) return undefined;
  const info = rest.slice(length).trim();
  if (char === "`" && info.includes("`")) return undefined;
  return { char, length, indent: indentOf(text), language: info.split(/[ \t]/, 1)[0] as string };
}

/** True when the line closes the fence: the same character, at least the same length, and no other text. */
function closesFence(text: string, fence: Fence): boolean {
  const rest = blockText(text);
  if (rest === undefined) return false;
  let length = 0;
  while (rest[length] === fence.char) length++;
  return length >= fence.length && rest.slice(length).trim() === "";
}

/** Collect top-level definitions of image references. Preserve line numbers and literal text in fenced code. */
function imageReferences(lines: Line[]): Map<string, string> {
  const references = new Map<string, string>();
  let fence: Fence | undefined;
  for (const line of lines) {
    if (fence) {
      if (closesFence(line.text, fence)) fence = undefined;
      continue;
    }
    fence = fenceOf(line.text);
    if (fence) continue;
    const match = /^ {0,3}\[([^\[\]]{1,999})\]:\s*(?:<([^<>]+)>|(\S+))(?:\s+(?:"[^"]*"|'[^']*'))?\s*$/.exec(line.text);
    if (!match) continue;
    const label = referenceLabel(match[1]);
    if (!references.has(label)) references.set(label, match[2] ?? match[3]);
    line.text = "";
  }
  return references;
}

/** True when the line is a thematic break: 3 or more of one of the characters `*`, `-` and `_`, with optional spaces. */
function isRule(text: string): boolean {
  const rest = blockText(text);
  if (rest === undefined) return false;
  const char = rest[0];
  if (char !== "*" && char !== "-" && char !== "_") return false;
  let count = 0;
  for (const ch of rest) {
    if (ch === char) count++;
    else if (ch !== " " && ch !== "\t") return false;
  }
  return count >= 3;
}

function isQuote(text: string): boolean {
  return blockText(text)?.startsWith(">") === true;
}

/** Reads the marker of a list item. The marker needs a space and text after it. An ordered marker has 1 to 9 digits. */
function markerOf(text: string): Marker | undefined {
  const rest = text.trimStart();
  let at = 0;
  let ordered = false;
  let start = 1;
  if (rest[0] === "-" || rest[0] === "*" || rest[0] === "+") {
    at = 1;
  } else {
    while (at < 10 && rest.charCodeAt(at) >= 48 && rest.charCodeAt(at) <= 57) at++;
    if (at < 1 || at > 9 || (rest[at] !== "." && rest[at] !== ")")) return undefined;
    ordered = true;
    start = Number(rest.slice(0, at));
    at++;
  }
  if (rest[at] !== " " && rest[at] !== "\t") return undefined;
  const content = rest.slice(at).trim();
  return content === "" ? undefined : { ordered, start, text: content };
}

/** Splits a table row at each pipe that has no backslash before it. The outer pipes are optional. */
function cellsOf(text: string): string[] {
  let row = text.trim();
  if (row.charCodeAt(0) === 124) row = row.slice(1);
  const cells: string[] = [];
  let pipe = row.indexOf("|");
  if (pipe === -1) {
    const trimmed = row.trim();
    if (trimmed !== "") cells.push(trimmed);
    return cells;
  }
  let start = 0;
  let cell = "";
  while (pipe !== -1) {
    if (pipe > start && row.charCodeAt(pipe - 1) === 92) {
      cell += row.slice(start, pipe - 1) + "|";
      start = pipe + 1;
    } else {
      const part = cell === "" ? row.slice(start, pipe) : cell + row.slice(start, pipe);
      cells.push(part.trim());
      cell = "";
      start = pipe + 1;
    }
    pipe = row.indexOf("|", start);
  }
  const tail = cell === "" ? row.slice(start) : cell + row.slice(start);
  const trimmed = tail.trim();
  if (trimmed !== "") cells.push(trimmed);
  return cells;
}

/** Reads a delimiter row: each cell is hyphens with an optional colon at each end. */
function alignmentOf(text: string): Alignment[] | undefined {
  if (!text.includes("-")) return undefined;
  const cells = cellsOf(text);
  const align: Alignment[] = [];
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i]!;
    if (!/^:?-+:?$/.test(cell)) return undefined;
    const left = cell.charCodeAt(0) === 58;
    const right = cell.charCodeAt(cell.length - 1) === 58;
    align.push(left && right ? "center" : left ? "left" : right ? "right" : "");
  }
  return align.length === 0 ? undefined : align;
}

/** The alignment of the table that starts at the line `at`: a header row with a pipe, then a delimiter row of the same size. */
function tableAt(lines: readonly Line[], at: number): Alignment[] | undefined {
  const header = lines[at] as Line;
  const delimiter = lines[at + 1];
  if (delimiter === undefined || !header.text.includes("|")) return undefined;
  const align = alignmentOf(delimiter.text);
  return align !== undefined && align.length === cellsOf(header.text).length ? align : undefined;
}

/**
 * Reads a Markdown source. The reader takes the subset of the design section "Markdown documents". Each construct
 * outside the subset stays text. A block quote that nests deeper than `MAX_NESTING` rejects with E_LIMIT.
 */
export function readMarkdown(source: string, offline?: OfflineDocument): MarkdownDocument {
  const normalized = source.includes("\r") ? source.replace(/\r\n?/g, "\n") : source;
  const rawLines = normalized.split("\n");
  const lines: Line[] = new Array<Line>(rawLines.length);
  for (let i = 0; i < rawLines.length; i++) lines[i] = { text: rawLines[i]!, line: i + 1 };
  const media = offline && source.includes("![") && source.includes("]:") ? { ...offline, references: imageReferences(lines) } : offline;
  const warnings: string[] = [];
  let hidden = 0;
  const warn = (line: number, message: string): void => {
    if (warnings.length < MAX_DOCUMENT_WARNINGS) warnings.push(`line ${line}: ${message}`);
    else hidden++;
  };
  const inline = (text: string, line: number): Inline[] => readInline(text, line, warn, media);
  const isDirective = (text: string): boolean => offline !== undefined && blockText(text)?.startsWith("::") === true;
  const startsOtherBlock = (text: string): boolean => {
    const rest = blockText(text);
    if (rest === undefined || rest.length === 0) return false;
    const c0 = rest.charCodeAt(0);
    if (c0 === 35) return headingOf(text) !== undefined;
    if (c0 === 96 || c0 === 126) return fenceOf(text) !== undefined;
    if (c0 === 42 || c0 === 45 || c0 === 95) return isRule(text);
    if (c0 === 62) return true;
    if (c0 === 58) return offline !== undefined && rest.charCodeAt(1) === 58;
    return false;
  };

  const readList = (lines: readonly Line[], from: number, first: Marker): { block: ListBlock; next: number } => {
    const block: ListBlock = { kind: "list", ordered: first.ordered, start: first.start, items: [] };
    /** The open item of each level, with its lines. The reader reads the inline text when the item is complete. */
    const open: { item: ListItem; texts: string[]; line: number }[] = [];
    const close = (level: number): void => {
      while (open.length > level) {
        const done = open.pop() as { item: ListItem; texts: string[]; line: number };
        done.item.inlines = inline(done.texts.join("\n"), done.line);
      }
    };
    const add = (list: ListBlock, level: number, marker: Marker, line: number): void => {
      close(level);
      const item: ListItem = { inlines: [] };
      list.items.push(item);
      open.push({ item, texts: [marker.text], line });
    };
    let i = from;
    let afterBlank = false;
    for (; i < lines.length; i++) {
      const { text, line } = lines[i] as Line;
      if (isBlank(text)) {
        afterBlank = true;
        continue;
      }
      const marker = isRule(text) ? undefined : markerOf(text);
      if (marker !== undefined && indentOf(text) >= 2 && open.length > 0) {
        const parent = (open[0] as { item: ListItem }).item;
        parent.list ??= { kind: "list", ordered: marker.ordered, start: marker.start, items: [] };
        add(parent.list, 1, marker, line);
      } else if (marker !== undefined && marker.ordered === block.ordered) {
        add(block, 0, marker, line);
      } else if (marker !== undefined || afterBlank || startsOtherBlock(text)) {
        break;
      } else {
        (open[open.length - 1] as { texts: string[] }).texts.push(text.trim());
      }
      afterBlank = false;
    }
    close(0);
    // The blank lines before the line that ended the list belong to no item. The caller skips them.
    return { block, next: i };
  };

  const readBlocks = (lines: readonly Line[], depth: number): Block[] => {
    const blocks: Block[] = [];
    let literalNext = false;
    let i = 0;
    while (i < lines.length) {
      const { text, line } = lines[i] as Line;
      if (isBlank(text)) {
        i++;
        continue;
      }
      const literal = literalNext;
      literalNext = false;
      if (offline && isDirective(text)) {
        const directive = offline.directive(text.trim(), (message) => warn(line, message));
        if (directive.inline) blocks.push({ kind: "paragraph", inlines: [directive.inline] });
        literalNext = directive.literalNext === true;
        i++;
        continue;
      }
      const heading = headingOf(text);
      if (heading !== undefined) {
        blocks.push({ kind: "heading", level: heading.level, inlines: inline(heading.text, line) });
        i++;
        continue;
      }
      const fence = fenceOf(text);
      if (fence !== undefined) {
        let body = "";
        for (i++; i < lines.length && !closesFence((lines[i] as Line).text, fence); i++) {
          const raw = (lines[i] as Line).text;
          let cut = 0;
          while (cut < fence.indent && raw[cut] === " ") cut++;
          body += raw.slice(cut) + "\n";
        }
        i++;
        const block: CodeBlock = { kind: "code", language: fence.language, text: body, line };
        if (literal) block.literal = true;
        blocks.push(block);
        continue;
      }
      if (isRule(text)) {
        blocks.push({ kind: "rule" });
        i++;
        continue;
      }
      if (isQuote(text)) {
        if (depth >= MAX_NESTING) throw nestingError("block quote", line);
        const inner: Line[] = [];
        for (; i < lines.length && isQuote((lines[i] as Line).text); i++) {
          const rest = (lines[i] as Line).text.trimStart().slice(1);
          inner.push({ text: rest.startsWith(" ") ? rest.slice(1) : rest, line: (lines[i] as Line).line });
        }
        blocks.push({ kind: "quote", blocks: readBlocks(inner, depth + 1) });
        continue;
      }
      const align = tableAt(lines, i);
      if (align !== undefined) {
        if (offline) {
          let end = i + 2;
          while (end < lines.length && !isBlank(lines[end].text)) end++;
          offline.table(align.length * (end - i - 1), line);
        }
        const row = (at: number): Inline[][] => {
          const cells = cellsOf((lines[at] as Line).text);
          return align.map((_, column) => inline(cells[column] ?? "", (lines[at] as Line).line));
        };
        const head = row(i);
        const rows: Inline[][][] = [];
        for (i += 2; i < lines.length && !isBlank((lines[i] as Line).text); i++) rows.push(row(i));
        blocks.push({ kind: "table", align, head, rows });
        continue;
      }
      const marker = indentOf(text) <= 3 ? markerOf(text) : undefined;
      if (marker !== undefined) {
        const list = readList(lines, i, marker);
        blocks.push(list.block);
        i = list.next;
        continue;
      }
      const texts = [text.trimStart()];
      for (i++; i < lines.length; i++) {
        const next = (lines[i] as Line).text;
        if (isBlank(next) || startsOtherBlock(next) || tableAt(lines, i) !== undefined) break;
        const item = indentOf(next) <= 3 ? markerOf(next) : undefined;
        if (item !== undefined && (!item.ordered || item.start === 1)) break;
        texts.push(next.trimStart());
      }
      blocks.push({ kind: "paragraph", inlines: inline(texts.join("\n").trimEnd(), line) });
    }
    return blocks;
  };

  return { blocks: readBlocks(lines, 0), warnings, hidden };
}

/**
 * The reader of the Newick grammar of the design section "Newick". The reader is one loop with its own stack of the
 * open groups, so a deep tree cannot fill the call stack. It checks each limit before the layout runs.
 */
import { inputError, RenderError } from "../errors.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";

/** The most leaves of a tree. */
export const MAX_NEWICK_LEAVES = 2000;
/** The most nodes of a tree. The limit stops a source of many groups with one child each. */
export const MAX_NEWICK_NODES = 8000;
/** The most characters of one name, in UTF-16 code units. */
export const MAX_NAME_CHARS = 256;

/** One node of a tree. A field that the source does not give is absent. */
export interface NewickNode {
  /** The position of the parent in the node list. The root has -1. */
  parent: number;
  /** The positions of the children in the node list, in the sequence of the source. A leaf has none. */
  children: number[];
  name?: string;
  /** The branch length of the source. The number can be negative. */
  length?: number;
  /** The support value of a group: its name, when the name has no quotes and is a number. */
  support?: number;
}

/** One tree. The node list is flat: the root is first, and a parent is before its children. */
export interface NewickTree {
  nodes: NewickNode[];
  /** The number of the leaves. */
  leaves: number;
}

/** ASCII table: 1 = blank (' ', '\t', '\n', '\r'), 2 = delimiter mark "()[]':;,". */
const CHAR_KIND = new Uint8Array(128);
CHAR_KIND[32] = 1;
CHAR_KIND[9] = 1;
CHAR_KIND[10] = 1;
CHAR_KIND[13] = 1;
for (const ch of "()[]':;,") CHAR_KIND[ch.charCodeAt(0)] = 2;

/** Scans a decimal number starting at `start` (`[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?`) and returns its end index, or -1 if none. */
function scanDecimalEnd(source: string, start: number, end: number): number {
  let i = start;
  if (i >= end) return -1;
  let c = source.charCodeAt(i);
  if (c === 43 /* + */ || c === 45 /* - */) {
    i++;
    if (i >= end) return -1;
    c = source.charCodeAt(i);
  }
  let digits = 0;
  while (i < end) {
    c = source.charCodeAt(i);
    if (c >= 48 && c <= 57) {
      digits++;
      i++;
    } else {
      break;
    }
  }
  if (i < end && source.charCodeAt(i) === 46 /* . */) {
    i++;
    while (i < end) {
      c = source.charCodeAt(i);
      if (c >= 48 && c <= 57) {
        digits++;
        i++;
      } else {
        break;
      }
    }
  }
  if (digits === 0) return -1;
  if (i < end) {
    c = source.charCodeAt(i);
    if (c === 101 /* e */ || c === 69 /* E */) {
      const expMark = i;
      i++;
      if (i < end) {
        const s = source.charCodeAt(i);
        if (s === 43 || s === 45) i++;
      }
      const expDigitsStart = i;
      while (i < end) {
        const d = source.charCodeAt(i);
        if (d >= 48 && d <= 57) i++;
        else break;
      }
      if (i === expDigitsStart) i = expMark;
    }
  }
  return i;
}

/** Reads one Newick tree. A fault of the source rejects with E_INPUT and its position, and a limit with E_LIMIT. */
export function readNewick(source: string): NewickTree {
  const nodes: NewickNode[] = [];
  /** The positions of the open groups in the node list. */
  const open: number[] = [];
  const end = source.length;
  let leaves = 0;
  let at = 0;

  /** The one-based line and column of an index of the source. */
  const where = (index: number): { line: number; column: number } => {
    let line = 1;
    let start = 0;
    for (let next = source.indexOf("\n"); next !== -1 && next < index; next = source.indexOf("\n", next + 1)) {
      line += 1;
      start = next + 1;
    }
    return { line, column: index - start + 1 };
  };
  const fault = (index: number, message: string): RenderError => {
    const { line, column } = where(index);
    return inputError(line, message, column);
  };
  const limit = (index: number, message: string): RenderError => new RenderError("E_LIMIT", message, { ...where(index), limit: "unregistered" });

  /** Moves past whitespace and comments. A comment can hold a comment. */
  const skip = (): void => {
    while (at < end) {
      const c = source.charCodeAt(at);
      if (c < 128 && CHAR_KIND[c] === 1) {
        at += 1;
      } else if (c === 91 /* [ */) {
        const start = at;
        let depth = 0;
        do {
          if (at >= end) throw fault(start, 'a comment has no closing "]"');
          const ch = source.charCodeAt(at);
          if (ch === 91) depth += 1;
          else if (ch === 93) depth -= 1;
          at += 1;
        } while (depth > 0);
      } else {
        return;
      }
    }
  };

  /** Adds a node as a child of the innermost open group, and returns its position. */
  const add = (): number => {
    if (nodes.length >= MAX_NEWICK_NODES) throw limit(at, `the tree has more than ${MAX_NEWICK_NODES} nodes`);
    const parent = open.length === 0 ? -1 : open[open.length - 1]!;
    const place = nodes.push({ parent, children: [] }) - 1;
    if (parent !== -1) nodes[parent]!.children.push(place);
    return place;
  };

  /** Reads a name in quotes. `at` is on the opening quote. Two quotes in the name give one quote. */
  const quoted = (): string => {
    const start = at;
    at += 1;
    let segStart = at;
    let name = "";
    let hasDoubled = false;
    let chars = 0;
    for (;;) {
      const quoteIdx = source.indexOf("'", at);
      if (quoteIdx === -1) {
        if (chars + (end - at) > MAX_NAME_CHARS) throw limit(start, `a name has more than ${MAX_NAME_CHARS} characters`);
        throw fault(start, "a name in quotes has no closing quote");
      }
      chars += quoteIdx - at;
      if (chars > MAX_NAME_CHARS) throw limit(start, `a name has more than ${MAX_NAME_CHARS} characters`);
      at = quoteIdx + 1;
      if (at < end && source.charCodeAt(at) === 39 /* ' */) {
        chars += 1;
        if (chars > MAX_NAME_CHARS) throw limit(start, `a name has more than ${MAX_NAME_CHARS} characters`);
        name += source.slice(segStart, quoteIdx + 1);
        hasDoubled = true;
        at += 1;
        segStart = at;
        continue;
      }
      return hasDoubled ? name + source.slice(segStart, quoteIdx) : source.slice(segStart, quoteIdx);
    }
  };

  /** Reads the optional name and the optional length that follow a node. */
  const label = (node: NewickNode, group: boolean): void => {
    skip();
    if (at < end && source.charCodeAt(at) === 39 /* ' */) {
      const name = quoted();
      if (name !== "") node.name = name;
    } else {
      const start = at;
      let hasUnderscore = false;
      while (at < end) {
        const c = source.charCodeAt(at);
        if (c < 128 && CHAR_KIND[c] !== 0) break;
        if (c === 95 /* _ */) hasUnderscore = true;
        if (at - start >= MAX_NAME_CHARS) throw limit(start, `a name has more than ${MAX_NAME_CHARS} characters`);
        at += 1;
      }
      if (at > start) {
        const text = source.slice(start, at);
        if (group && scanDecimalEnd(source, start, at) === at) {
          const value = Number(text);
          if (Number.isFinite(value)) node.support = value;
          else node.name = hasUnderscore ? text.replace(/_/g, " ") : text;
        } else {
          node.name = hasUnderscore ? text.replace(/_/g, " ") : text;
        }
      }
    }
    skip();
    if (at >= end || source.charCodeAt(at) !== 58 /* : */) return;
    at += 1;
    skip();
    const numEnd = scanDecimalEnd(source, at, end);
    if (numEnd === -1) throw fault(at, 'a ":" needs a branch length, a decimal number');
    const raw = source.slice(at, numEnd);
    const length = Number(raw);
    if (!Number.isFinite(length)) throw fault(at, `the branch length ${raw} is not a finite number`);
    node.length = length;
    at = numEnd;
  };

  /** True when a node must start at the position: at the start of the tree, after a "(" and after a ",". */
  let wantNode = true;
  for (;;) {
    skip();
    if (wantNode) {
      if (at < end && source.charCodeAt(at) === 40 /* ( */) {
        if (open.length >= MAX_NESTING) {
          const { line, column } = where(at);
          throw nestingError("Newick tree", line, column);
        }
        open.push(add());
        at += 1;
        continue;
      }
      if (leaves >= MAX_NEWICK_LEAVES) throw limit(at, `the tree has more than ${MAX_NEWICK_LEAVES} leaves`);
      leaves += 1;
      label(nodes[add()]!, false);
      wantNode = false;
      continue;
    }
    if (at >= end) throw fault(at, 'the tree does not end with ";"');
    const code = source.charCodeAt(at);
    if (code === 44 /* , */) {
      if (open.length === 0) throw fault(at, '"," outside a group');
      at += 1;
      wantNode = true;
    } else if (code === 41 /* ) */) {
      const group = open.pop();
      if (group === undefined) throw fault(at, '")" with no open group');
      at += 1;
      label(nodes[group]!, true);
    } else if (code === 59 /* ; */) {
      if (open.length > 0) throw fault(at, 'a group is not closed at ";"');
      at += 1;
      break;
    } else {
      throw fault(at, `unexpected "${source[at]}" after a node; a ",", a ")" or a ";" must follow`);
    }
  }
  while (at < end) {
    const c = source.charCodeAt(at);
    if (c < 128 && CHAR_KIND[c] === 1) at += 1;
    else break;
  }
  if (at < end) throw fault(at, 'text after the ";" of the tree; a source holds one tree');
  return { nodes, leaves };
}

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

/** A decimal number at one position: an optional sign, digits with an optional fraction, and an optional exponent. */
const NUMBER_AT = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
/** A text that is a decimal number and nothing else. */
const NUMBER_ONLY = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
/** The characters that end a name with no quotes, with whitespace. */
const MARKS = "()[]':;,";

const isBlank = (char: string): boolean => char === " " || char === "\t" || char === "\n" || char === "\r";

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
    for (;;) {
      const char = source[at] as string;
      if (at < end && isBlank(char)) {
        at += 1;
      } else if (char === "[") {
        const start = at;
        let depth = 0;
        do {
          if (at >= end) throw fault(start, 'a comment has no closing "]"');
          if (source[at] === "[") depth += 1;
          else if (source[at] === "]") depth -= 1;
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
    const parent = open.length === 0 ? -1 : (open[open.length - 1] as number);
    const place = nodes.push({ parent, children: [] }) - 1;
    if (parent !== -1) (nodes[parent] as NewickNode).children.push(place);
    return place;
  };

  /** Reads a name in quotes. `at` is on the opening quote. Two quotes in the name give one quote. */
  const quoted = (): string => {
    const start = at;
    let name = "";
    at += 1;
    for (;;) {
      if (at >= end) throw fault(start, "a name in quotes has no closing quote");
      const char = source[at] as string;
      at += 1;
      if (char === "'") {
        if (source[at] !== "'") return name;
        at += 1;
      }
      if (name.length >= MAX_NAME_CHARS) throw limit(start, `a name has more than ${MAX_NAME_CHARS} characters`);
      name += char;
    }
  };

  /** Reads the optional name and the optional length that follow a node. */
  const label = (node: NewickNode, group: boolean): void => {
    skip();
    if (source[at] === "'") {
      const name = quoted();
      if (name !== "") node.name = name;
    } else {
      const start = at;
      while (at < end && !isBlank(source[at] as string) && !MARKS.includes(source[at] as string)) {
        if (at - start >= MAX_NAME_CHARS) throw limit(start, `a name has more than ${MAX_NAME_CHARS} characters`);
        at += 1;
      }
      const text = source.slice(start, at);
      const value = group && NUMBER_ONLY.test(text) ? Number(text) : Number.NaN;
      if (Number.isFinite(value)) node.support = value;
      else if (text !== "") node.name = text.replace(/_/g, " ");
    }
    skip();
    if (source[at] !== ":") return;
    at += 1;
    skip();
    NUMBER_AT.lastIndex = at;
    const match = NUMBER_AT.exec(source);
    if (match === null) throw fault(at, 'a ":" needs a branch length, a decimal number');
    const length = Number(match[0]);
    if (!Number.isFinite(length)) throw fault(at, `the branch length ${match[0]} is not a finite number`);
    node.length = length;
    at += match[0].length;
  };

  /** True when a node must start at the position: at the start of the tree, after a "(" and after a ",". */
  let wantNode = true;
  for (;;) {
    skip();
    if (wantNode) {
      if (source[at] === "(") {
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
      label(nodes[add()] as NewickNode, false);
      wantNode = false;
      continue;
    }
    if (at >= end) throw fault(at, 'the tree does not end with ";"');
    const char = source[at] as string;
    if (char === ",") {
      if (open.length === 0) throw fault(at, '"," outside a group');
      at += 1;
      wantNode = true;
    } else if (char === ")") {
      const group = open.pop();
      if (group === undefined) throw fault(at, '")" with no open group');
      at += 1;
      label(nodes[group] as NewickNode, true);
    } else if (char === ";") {
      if (open.length > 0) throw fault(at, 'a group is not closed at ";"');
      at += 1;
      break;
    } else {
      throw fault(at, `unexpected "${char}" after a node; a ",", a ")" or a ";" must follow`);
    }
  }
  while (at < end && isBlank(source[at] as string)) at += 1;
  if (at < end) throw fault(at, 'text after the ";" of the tree; a source holds one tree');
  return { nodes, leaves };
}

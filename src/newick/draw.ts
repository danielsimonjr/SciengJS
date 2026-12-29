/**
 * The layout and the SVG writer of a Newick tree. Each step is a loop across the flat node list, with no recursion: a
 * parent is before its children in the list. Each text goes through `escapeXml`. The work is linear in the nodes.
 */
import { RenderError } from "../errors.ts";
import type { NEWICK_LAYOUTS } from "../options.ts";
import { escapeXml } from "../svg/safe.ts";
import type { NewickNode, NewickTree } from "./reader.ts";

/** One layout of a tree. */
export type NewickLayout = (typeof NEWICK_LAYOUTS)[number];

/** The space around the drawing. */
const MARGIN = 10;
/** The height of the row of one leaf. */
const ROW = 18;
/** The width of the tree part: the longest path from the root fills it. */
const TREE_WIDTH = 480;
/** The space between a leaf and its name. */
const NAME_GAP = 6;
/** The width of one character of a leaf name, as the layout estimates it. */
const CHAR_WIDTH = 7;
const NAME_SIZE = 12;
/** The width of one character of a group text and of the scale text, as the layout estimates it. */
const LABEL_CHAR = 6;
const LABEL_SIZE = 10;
/** The distance from the line of a leaf to the baseline of its name. */
const BASELINE = 4;
/** The distance from a group node to the start of its text, to the right. */
const LABEL_SHIFT_X = 3;
/** The distance from the line of a group node down to the baseline of its text. The text is then between two rows. */
const LABEL_BASELINE = 3.5;
/** The height that the scale bar adds below the rows. */
const BAR_SPACE = 30;
/** The distance from the last row to the scale bar. */
const BAR_DROP = 12;
/** The half height of an end mark of the scale bar. */
const BAR_TICK = 4;
/** The distance from the scale bar to the baseline of its text. */
const BAR_TEXT_DROP = 16;
const INK = "#000";

/** The positions of the nodes of one tree, before the scale of the drawing. */
export interface TreeLayout {
  /** The horizontal position of each node: a sum of lengths for `rectangular`, a count of steps for `cladogram`. */
  x: number[];
  /** The row of each node, from 0. A group is at the middle between its first child and its last child. */
  row: number[];
  /** The largest horizontal position. */
  span: number;
  /** True when the horizontal positions are lengths of the source, so that a scale bar has a meaning. */
  scaled: boolean;
  warnings: string[];
}

/** The SVG of one tree with its size in CSS pixels and the warnings of the layout. */
export interface NewickDrawing {
  svg: string;
  width: number;
  height: number;
  warnings: string[];
}

/**
 * Gives each node its position. `rectangular` adds the branch lengths from the root. When no branch has a length,
 * each branch counts as 1. In a tree with lengths, a branch with no length counts as 0 and a negative length draws
 * as 0, each with one warning. `cladogram` ignores the lengths and puts each leaf at the same position.
 */
export function layoutTree(tree: NewickTree, layout: NewickLayout): TreeLayout {
  const nodes = tree.nodes;
  const count = nodes.length;
  const x = new Array<number>(count).fill(0);
  const row = new Array<number>(count).fill(0);
  const warnings: string[] = [];
  let scaled = false;

  let leaf = 0;
  for (let index = 0; index < count; index += 1) {
    if (nodes[index]!.children.length === 0) {
      row[index] = leaf;
      leaf += 1;
    }
  }
  for (let index = count - 1; index >= 0; index -= 1) {
    const children = nodes[index]!.children;
    if (children.length > 0) {
      row[index] = (row[children[0]!]! + row[children[children.length - 1]!]!) * 0.5;
    }
  }

  if (layout === "cladogram") {
    // The height of a node is the number of steps to its farthest leaf. A child is after its parent in the list.
    const height = new Int32Array(count);
    for (let index = count - 1; index >= 1; index -= 1) {
      const parent = nodes[index]!.parent;
      const h = height[index]! + 1;
      if (h > height[parent]!) height[parent] = h;
    }
    const rootHeight = height[0]!;
    for (let index = 0; index < count; index += 1) x[index] = rootHeight - height[index]!;
  } else {
    // The length of the root is not a branch of the drawing: the root has no parent.
    for (let index = 1; index < count; index += 1) {
      if (nodes[index]!.length !== undefined) {
        scaled = true;
        break;
      }
    }
    let absent = 0;
    let negative = 0;
    for (let index = 1; index < count; index += 1) {
      const node = nodes[index]!;
      let length = node.length ?? (scaled ? 0 : 1);
      if (node.length === undefined && scaled) absent += 1;
      if (length < 0) {
        negative += 1;
        length = 0;
      }
      x[index] = x[node.parent]! + length;
    }
    if (absent > 0) warnings.push(`branches with no length: ${absent}; each of them counts as 0`);
    if (negative > 0) warnings.push(`branches with a negative length: ${negative}; each of them draws as 0`);
  }

  let span = 0;
  for (let i = 0; i < count; i++) {
    const value = x[i]!;
    if (value > span || Number.isNaN(value)) span = value;
  }
  if (!Number.isFinite(span)) throw new RenderError("E_INPUT", "the sum of the branch lengths is not a finite number");
  return { x, row, span, scaled: scaled && span > 0, warnings };
}

/**
 * The length of the scale bar of a tree: the largest of 1, 2 and 5 times a power of 10 that is not more than a quarter
 * of the span. The function returns 0 when the quarter of the span is not above 0.
 */
export function scaleBarLength(span: number): number {
  const target = span / 4;
  if (!(target > 0)) return 0;
  // The exponent form gives the power of 10 as exact text. A logarithm can be wrong by one unit at a power of 10.
  const [lead, power] = target.toExponential().split("e") as [string, string];
  const first = Number(lead);
  const digit = first >= 5 ? 5 : first >= 2 ? 2 : 1;
  return Number(`${digit}e${power}`);
}

/** Writes a number with at most 2 decimals. */
function fmt(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function escapeXmlFast(value: string): string {
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    if (c === 38 || c === 60 || c === 62 || c === 34 || c === 39) return escapeXml(value);
  }
  return value;
}

const text = (x: number, y: number, anchor: string, size: number, value: string): string =>
  `<text x="${fmt(x)}" y="${fmt(y)}" text-anchor="${anchor}" font-family="sans-serif" font-size="${size}" fill="${INK}">${escapeXmlFast(value)}</text>`;

/** The text of a group at its node: the name, or the support value. A group with none has an empty text. */
function groupText(node: NewickNode): string {
  return node.name ?? (node.support === undefined ? "" : String(node.support));
}

/** Draws one tree that the reader accepted. The same tree and layout give the same SVG text. */
export function drawNewickTree(tree: NewickTree, layout: NewickLayout): NewickDrawing {
  const nodes = tree.nodes;
  const count = nodes.length;
  const placed = layoutTree(tree, layout);
  const placedX = placed.x;
  const placedRow = placed.row;
  const unit = placed.span > 0 ? TREE_WIDTH / placed.span : 0;
  const bar = placed.scaled ? scaleBarLength(placed.span) : 0;

  let lines = "";
  let joins = "";
  const texts: string[] = [];
  let right = 0;
  for (let index = 0; index < count; index += 1) {
    const node = nodes[index]!;
    const x = MARGIN + placedX[index]! * unit;
    const y = MARGIN + (placedRow[index]! + 0.5) * ROW;
    if (index > 0) {
      const parentX = MARGIN + placedX[node.parent]! * unit;
      lines += `M${Math.round(parentX * 100) / 100} ${Math.round(y * 100) / 100}H${Math.round(x * 100) / 100}`;
    }
    let end = x;
    const children = node.children;
    if (children.length === 0) {
      const name = node.name;
      if (name !== undefined) {
        texts.push(text(x + NAME_GAP, y + BASELINE, "start", NAME_SIZE, name));
        end = x + NAME_GAP + name.length * CHAR_WIDTH;
      }
    } else {
      const first = children[0]!;
      const last = children[children.length - 1]!;
      if (first !== last) {
        const yFirst = MARGIN + (placedRow[first]! + 0.5) * ROW;
        const yLast = MARGIN + (placedRow[last]! + 0.5) * ROW;
        joins += `M${Math.round(x * 100) / 100} ${Math.round(yFirst * 100) / 100}V${Math.round(yLast * 100) / 100}`;
      }
      const label = groupText(node);
      if (label !== "") {
        texts.push(text(x + LABEL_SHIFT_X, y + LABEL_BASELINE, "start", LABEL_SIZE, label));
        end = x + LABEL_SHIFT_X + label.length * LABEL_CHAR;
      }
    }
    if (end > right) right = end;
  }

  const rows = MARGIN + tree.leaves * ROW;
  const width = right + MARGIN;
  const height = rows + (bar > 0 ? BAR_SPACE : 0) + MARGIN;
  const wStr = fmt(width);
  const hStr = fmt(height);
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${wStr}" height="${hStr}" viewBox="0 0 ${wStr} ${hStr}">`,
    `<rect width="${wStr}" height="${hStr}" fill="#fff"/>`,
  ];
  if (lines !== "") {
    out.push(`<path d="${lines}${joins}" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="square"/>`);
  }
  for (let i = 0; i < texts.length; i++) out.push(texts[i]!);
  if (bar > 0) {
    const y = rows + BAR_DROP;
    const x1 = MARGIN + bar * unit;
    const ticks = `V${fmt(y + BAR_TICK)}`;
    out.push(
      `<path d="M${MARGIN} ${fmt(y)}H${fmt(x1)}M${MARGIN} ${fmt(y - BAR_TICK)}${ticks}M${fmt(x1)} ${fmt(y - BAR_TICK)}${ticks}" fill="none" stroke="${INK}" stroke-width="1.5"/>`,
    );
    out.push(text((MARGIN + x1) / 2, y + BAR_TEXT_DROP, "middle", LABEL_SIZE, String(bar)));
  }
  out.push("</svg>");
  return { svg: out.join("\n") + "\n", width, height, warnings: placed.warnings };
}

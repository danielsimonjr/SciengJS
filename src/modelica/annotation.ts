/**
 * The bounded reader of the placement of a component. It reads the tokens of one annotation and takes number literals
 * only. It evaluates no expression: an expression in the place of a number makes the placement unreadable.
 */
import type { Token } from "./tokens.ts";

/** The placement of a component in the units of the source: the centre and the size of its extent. */
export interface Placement {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The largest absolute value of a number of a placement. */
export const MAX_PLACEMENT_VALUE = 1_000_000;

/** The marker of an annotation that holds a `Placement` that the reader cannot read. */
export const UNREADABLE = "unreadable";

/** A range of tokens: from `from` up to, but not including, `to`. */
type Range = readonly [from: number, to: number];

const isOpen = (t: Token): boolean => t.kind === "symbol" && (t.text === "(" || t.text === "[" || t.text === "{");
const isClose = (t: Token): boolean => t.kind === "symbol" && (t.text === ")" || t.text === "]" || t.text === "}");

/**
 * Finds the argument `name` of a range, outside each bracket of the range, when the token `next` follows the name.
 * Returns the position after `next`, or -1. The first argument with the name wins.
 */
function argument(tokens: readonly Token[], [from, to]: Range, name: string, next: string): number {
  let depth = 0;
  for (let i = from; i < to; i += 1) {
    const t = tokens[i]!;
    if (isOpen(t)) depth += 1;
    else if (isClose(t)) depth -= 1;
    else if (depth === 0 && t.kind === "name" && t.text === name && i + 1 < to && tokens[i + 1]!.text === next) return i + 2;
  }
  return -1;
}

/** The content of the round brackets of the argument `name(...)` of a range, or undefined. */
function group(tokens: readonly Token[], range: Range, name: string): Range | undefined {
  const from = argument(tokens, range, name, "(");
  if (from < 0) return undefined;
  let depth = 1;
  let to = from;
  for (; depth > 0; to += 1) {
    if (isOpen(tokens[to]!)) depth += 1;
    else if (isClose(tokens[to]!)) depth -= 1;
  }
  return [from, to - 1];
}

/**
 * Reads a list of number literals with a fixed shape at a position. The shape is a text of `{`, `}`, `,` and `n`, where
 * `n` is a number with an optional sign. The token after the shape must be a comma or the end of the range. Returns
 * the numbers, or undefined when the tokens do not have the shape.
 */
function literals(tokens: readonly Token[], at: number, to: number, shape: string): number[] | undefined {
  const out: number[] = [];
  let i = at;
  for (const part of shape) {
    let t = tokens[i];
    if (part !== "n") {
      if (i >= to || t!.text !== part) return undefined;
      i += 1;
      continue;
    }
    let sign = 1;
    if (i < to && (t!.text === "-" || t!.text === "+")) {
      if (t!.text === "-") sign = -1;
      i += 1;
      t = tokens[i];
    }
    if (i >= to || t!.kind !== "number") return undefined;
    const value = sign * Number(t!.text);
    if (!(Math.abs(value) <= MAX_PLACEMENT_VALUE)) return undefined;
    out.push(value);
    i += 1;
  }
  if (i < to && tokens[i]!.text !== ",") return undefined;
  return out;
}

/**
 * Reads the placement of an annotation. The range is the content of the brackets of the annotation. The reader takes
 * `Placement(transformation(extent = {{x1, y1}, {x2, y2}}, origin = {x, y}))`, and the origin is optional. An annotation
 * with no `Placement` gives undefined. A `Placement` that the reader cannot read gives the marker `UNREADABLE`.
 */
export function readPlacement(tokens: readonly Token[], from: number, to: number): Placement | typeof UNREADABLE | undefined {
  const placement = group(tokens, [from, to], "Placement");
  if (placement === undefined) return undefined;
  const transformation = group(tokens, placement, "transformation");
  if (transformation === undefined) return UNREADABLE;
  const extentAt = argument(tokens, transformation, "extent", "=");
  if (extentAt < 0) return UNREADABLE;
  const extent = literals(tokens, extentAt, transformation[1], "{{n,n},{n,n}}");
  if (extent === undefined) return UNREADABLE;
  const originAt = argument(tokens, transformation, "origin", "=");
  const origin = originAt < 0 ? [0, 0] : literals(tokens, originAt, transformation[1], "{n,n}");
  if (origin === undefined) return UNREADABLE;
  const [x1, y1, x2, y2] = extent as [number, number, number, number];
  return { x: origin[0]! + (x1 + x2) / 2, y: origin[1]! + (y1 + y2) / 2, width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
}

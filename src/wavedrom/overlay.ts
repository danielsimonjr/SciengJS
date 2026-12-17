/**
 * The drawing of the annotations of a timing diagram: the title, the caption and the column numbers of the head and
 * the foot, the edges between the nodes, and the labels of the nodes and the edges. Each text goes through
 * `escapeXml`. The work is linear in the columns and in the edges.
 */
import { escapeXml } from "../svg/safe.ts";
import type { EdgeLine, WaveCaption, WaveEdge } from "./annotations.ts";

/** The height that a title or a caption takes. */
const TEXT_BAND = 24;
/** The height that a line of column numbers takes. */
const NUMBER_BAND = 16;
const TITLE_SIZE = 14;
const SMALL_SIZE = 11;
/** The width of one character of a title, as the layout estimates it. */
const TITLE_CHAR = 8;
/** The width of one character of an edge label, as the layout estimates it. */
const SMALL_CHAR = 6.5;
/** The space on the left and on the right of an edge label in its box, together. */
const BOX_PAD = 6;
const BOX_HEIGHT = 15;
/** The distance from the mid line of a text to its baseline. */
const BASELINE = 4;
/** The length of an arrowhead along its line. */
const ARROW_LENGTH = 8;
/** The half width of an arrowhead. */
const ARROW_HALF = 3.5;
const INK = "#000";
/** The color of the edges. */
const EDGE_INK = "#0041c4";

/** One point of the drawing. */
export type Point = readonly [number, number];

/** Writes a number with at most 2 decimals. */
function fmt(value: number): string {
  return String(Math.round(value * 100) / 100);
}

const at = ([x, y]: Point): string => `${fmt(x)} ${fmt(y)}`;

const text = (x: number, y: number, anchor: string, size: number, value: string): string =>
  `<text x="${fmt(x)}" y="${fmt(y)}" text-anchor="${anchor}" font-family="sans-serif" font-size="${size}" fill="${INK}">${escapeXml(value)}</text>`;

/** The heights that a head or a foot takes: the band of its text and the band of its numbers. A band that draws nothing has 0. */
export function captionBands(caption: WaveCaption | undefined): { text: number; numbers: number } {
  if (caption === undefined) return { text: 0, numbers: 0 };
  const numbers = caption.tick !== undefined || caption.tock !== undefined;
  return { text: caption.text === "" ? 0 : TEXT_BAND, numbers: numbers ? NUMBER_BAND : 0 };
}

/** The width of the text of a head or a foot, as the layout estimates it. */
export function captionWidth(caption: WaveCaption | undefined): number {
  return caption === undefined ? 0 : caption.text.length * TITLE_CHAR;
}

/** The place of the waves: the x of the first column, the width of a column, the count of the columns and the width of the diagram. */
export interface Frame {
  laneX: number;
  column: number;
  columns: number;
  width: number;
}

/**
 * Draws a head or a foot. `textY` is the baseline of the text, and `numberY` is the baseline of the numbers.
 * The text is at the center of the diagram. `tick` numbers the borders of the columns and `tock` numbers their middles.
 */
export function drawCaption(caption: WaveCaption, textY: number, numberY: number, frame: Frame, out: string[]): void {
  if (caption.text !== "") out.push(text(frame.width / 2, textY, "middle", TITLE_SIZE, caption.text));
  if (caption.tick !== undefined) {
    for (let index = 0; index <= frame.columns; index += caption.every) {
      out.push(text(frame.laneX + index * frame.column, numberY, "middle", SMALL_SIZE, String(caption.tick + index)));
    }
  }
  if (caption.tock !== undefined) {
    for (let index = 0; index < frame.columns; index += caption.every) {
      out.push(text(frame.laneX + (index + 0.5) * frame.column, numberY, "middle", SMALL_SIZE, String(caption.tock + index)));
    }
  }
}

/** The label of a node: its name above the wave, on the right of the node. `top` is the high level of the row. */
export function nodeLabel(name: string, [x]: Point, top: number): string {
  return text(x + 4, top - 1, "start", SMALL_SIZE, name);
}

/** The line of one edge: its points, and true when the four points are the control points of one cubic curve. */
interface Trace {
  curve: boolean;
  points: readonly Point[];
}

/** The points of the line of a shape from `a` to `b`. Each list starts with `a` and ends with `b`. */
function traceOf(line: EdgeLine, a: Point, b: Point): Trace {
  const [ax, ay] = a;
  const [bx, by] = b;
  const dx = bx - ax;
  if (line === "curve") return { curve: true, points: [a, [ax + 0.7 * dx, ay], [ax + 0.3 * dx, by], b] };
  if (line === "lineCurve") return { curve: true, points: [a, [ax + 0.7 * dx, ay], b, b] };
  if (line === "curveLine") return { curve: true, points: [a, a, [ax + 0.3 * dx, by], b] };
  if (line === "stepEnd") return { curve: false, points: [a, [bx, ay], b] };
  if (line === "stepStart") return { curve: false, points: [a, [ax, by], b] };
  if (line === "stepMiddle") return { curve: false, points: [a, [ax + dx / 2, ay], [ax + dx / 2, by], b] };
  return { curve: false, points: [a, b] };
}

const same = (a: Point, b: Point): boolean => a[0] === b[0] && a[1] === b[1];

/** The path data of a trace. A point of a step line that is the point before it is written once. */
function pathOf(trace: Trace): string {
  const points = trace.points;
  if (trace.curve) return `M${at(points[0] as Point)}C${at(points[1] as Point)} ${at(points[2] as Point)} ${at(points[3] as Point)}`;
  let d = "";
  points.forEach((point, index) => {
    if (index > 0 && same(point, points[index - 1] as Point)) return;
    d += (d === "" ? "M" : "L") + at(point);
  });
  return d;
}

/** The point at the middle of a trace: the point of a curve at the half of its parameter, or the half of the length of a step line. */
function middleOf(trace: Trace): Point {
  const points = trace.points;
  if (trace.curve) {
    const [p0, p1, p2, p3] = points as readonly [Point, Point, Point, Point];
    return [(p0[0] + 3 * p1[0] + 3 * p2[0] + p3[0]) / 8, (p0[1] + 3 * p1[1] + 3 * p2[1] + p3[1]) / 8];
  }
  const lengths = points.slice(1).map((point, index) => Math.hypot(point[0] - (points[index] as Point)[0], point[1] - (points[index] as Point)[1]));
  let rest = lengths.reduce((sum, length) => sum + length, 0) / 2;
  for (let index = 0; index < lengths.length; index += 1) {
    const length = lengths[index] as number;
    const from = points[index] as Point;
    const to = points[index + 1] as Point;
    if (rest <= length) return [from[0] + ((to[0] - from[0]) * rest) / length, from[1] + ((to[1] - from[1]) * rest) / length];
    rest -= length;
  }
  return points[points.length - 1] as Point;
}

/**
 * The arrowhead at one end of a trace: a triangle with its point on the node. The direction comes from the nearest
 * point of the trace that is not the node. The two nodes of an edge are different points, so that point exists.
 */
function arrowhead(points: readonly Point[], atEnd: boolean): string {
  const list = atEnd ? [...points].reverse() : points;
  const tip = list[0] as Point;
  const before = list.find((point) => !same(point, tip)) as Point;
  const length = Math.hypot(tip[0] - before[0], tip[1] - before[1]);
  const ux = (tip[0] - before[0]) / length;
  const uy = (tip[1] - before[1]) / length;
  const baseX = tip[0] - ARROW_LENGTH * ux;
  const baseY = tip[1] - ARROW_LENGTH * uy;
  const corners: Point[] = [tip, [baseX - ARROW_HALF * uy, baseY + ARROW_HALF * ux], [baseX + ARROW_HALF * uy, baseY - ARROW_HALF * ux]];
  return `<polygon points="${corners.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(" ")}" fill="${EDGE_INK}"/>`;
}

/**
 * Draws the edges. `nodes` gives the point of each node by its name. The reader accepted the edges, so each name has a
 * point. The lines and the arrowheads go to `out`. The labels go to `labels`, each on a white box, so that the caller
 * can draw them above each line.
 */
export function drawEdges(edges: readonly WaveEdge[], nodes: ReadonlyMap<string, Point>, out: string[], labels: string[]): void {
  for (const edge of edges) {
    const trace = traceOf(edge.line, nodes.get(edge.from) as Point, nodes.get(edge.to) as Point);
    out.push(`<path d="${pathOf(trace)}" fill="none" stroke="${EDGE_INK}"/>`);
    if (edge.startArrow) out.push(arrowhead(trace.points, false));
    if (edge.endArrow) out.push(arrowhead(trace.points, true));
    if (edge.label === "") continue;
    const [x, y] = middleOf(trace);
    const width = edge.label.length * SMALL_CHAR + BOX_PAD;
    labels.push(`<rect x="${fmt(x - width / 2)}" y="${fmt(y - BOX_HEIGHT / 2)}" width="${fmt(width)}" height="${BOX_HEIGHT}" fill="#fff"/>`);
    labels.push(text(x, y + BASELINE, "middle", SMALL_SIZE, edge.label));
  }
}

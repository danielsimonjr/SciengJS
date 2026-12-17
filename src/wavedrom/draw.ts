/**
 * The layout and the SVG writer of a timing diagram. The layout is a grid: one row for each signal and one column for
 * each cell of period 1. Each text goes through `escapeXml`. The work is linear in the cells of the diagram.
 */
import { escapeXml } from "../svg/safe.ts";
import { captionBands, captionWidth, drawCaption, drawEdges, nodeLabel, type Frame } from "./overlay.ts";
import type { SignalRow, WaveDiagram, WaveKind, WaveRow, WaveRun } from "./reader.ts";

/** The space around the diagram. */
const MARGIN = 10;
/** The height of one row. */
const ROW = 40;
/** The width of one column: a cell of period 1. */
const COLUMN = 40;
/** The distance from the top of a row to the high level, and from the low level to the bottom of the row. */
const WAVE_INSET = 10;
/** The half width of a slope between two levels. */
const SLOPE = 3;
/** The width that each level of groups takes on the left of the names. */
const GUTTER = 22;
/** The space between the names and the waves. */
const NAME_GAP = 10;
/** The width of one character of a name, as the layout estimates it. */
const CHAR_WIDTH = 7.5;
/** The width of one character of a bus label, as the layout estimates it. */
const LABEL_CHAR = 6.5;
const NAME_SIZE = 13;
const LABEL_SIZE = 12;
/** The distance from the mid line of a row to the baseline of its text. */
const BASELINE = 4;
const INK = "#000";
const GRID = "#ccc";
/** The fill color of the bus values 2 to 9, by the fill number less 2. */
const FILLS: readonly string[] = ["#fff", "#fff3b0", "#ffd6a5", "#bde0fe", "#c8f7c5", "#e0c3fc", "#ffc8dd", "#d9d9d9"];
const HATCH =
  '<pattern id="wd-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
  '<rect width="6" height="6" fill="#fff"/><path d="M3 0V6" stroke="#888" stroke-width="1.5"/></pattern>';

/** One point of the drawing. */
type Point = readonly [number, number];

/** The SVG of one diagram with its size in CSS pixels. */
export interface WaveDrawing {
  svg: string;
  width: number;
  height: number;
}

/** One bracket of a group: its level from 0, its first and last signal row, and its name. */
interface Bracket {
  level: number;
  first: number;
  last: number;
  name: string;
}

/** Writes a number with at most 2 decimals. */
function fmt(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** The path data of one line through the points. The same point twice in sequence is written once. */
function pathOf(points: readonly Point[]): string {
  let d = "";
  let last = "";
  for (const [x, y] of points) {
    const text = `${fmt(x)} ${fmt(y)}`;
    if (text === last) continue;
    d += (d === "" ? "M" : "L") + text;
    last = text;
  }
  return d;
}

const pointsOf = (points: readonly Point[]): string => points.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(" ");

const isBox = (kind: WaveKind): boolean => kind === "bus" || kind === "unknown";
/** True for a kind that changes with a vertical edge. */
const isSharp = (kind: WaveKind): boolean => kind === "lowSharp" || kind === "highSharp" || kind === "clockPos" || kind === "clockNeg";
const isClock = (kind: WaveKind): boolean => kind === "clockPos" || kind === "clockNeg";
const isDashed = (kind: WaveKind): boolean => kind === "pullUp" || kind === "pullDown";

/** The y coordinates of one row. */
interface Lane {
  top: number;
  mid: number;
  bottom: number;
}

/** The level at which a run that is a line starts and ends. A clock starts and ends at the level before its first edge. */
function levelOf(kind: WaveKind, lane: Lane): number {
  if (kind === "high" || kind === "highSharp" || kind === "pullUp" || kind === "clockNeg") return lane.top;
  if (kind === "highZ") return lane.mid;
  return lane.bottom;
}

/** The half width of the change between two runs. The start and the end of a wave have no change. */
function slopeBetween(a: WaveRun | undefined, b: WaveRun | undefined, slope: number): number {
  if (a === undefined || b === undefined) return 0;
  if (isBox(a.kind) || isBox(b.kind)) return slope;
  return isSharp(a.kind) || isSharp(b.kind) ? 0 : slope;
}

const text = (x: number, y: number, anchor: string, size: number, value: string, extra = ""): string =>
  `<text${extra} x="${fmt(x)}" y="${fmt(y)}" text-anchor="${anchor}" font-family="sans-serif" font-size="${size}" fill="${INK}">${escapeXml(value)}</text>`;

const stroke = (d: string, dashed = false): string =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="1.5"${dashed ? ' stroke-dasharray="4 3"' : ""}/>`;

/**
 * The part of a bus label that fits in `room` pixels. A label that is too wide keeps its first characters and ends
 * with the character U+2026. With room for less than 2 characters, a label that is too wide gives an empty text.
 */
function fitLabel(label: string, room: number): string {
  const chars = [...label];
  const most = Math.floor(room / LABEL_CHAR);
  if (chars.length <= most) return label;
  return most < 2 ? "" : chars.slice(0, most - 1).join("") + "\u2026";
}

/**
 * Draws the wave of one signal: each run, then the gap marks, which cover the runs. `column` is the width of one
 * column. The arrow of a clock edge on the left border of the waves goes to `over`: the caller draws it outside the
 * clip, so that the clip does not cut its left half.
 */
function drawSignal(row: SignalRow, laneX: number, column: number, lane: Lane, out: string[], over: string[]): void {
  const cell = row.period * column;
  const slope = Math.min(SLOPE, cell / 4);
  const xOf = (index: number): number => laneX + (index * row.period - row.phase) * column;
  const gaps: number[] = [];
  row.runs.forEach((run, index) => {
    const prev = row.runs[index - 1];
    const next = row.runs[index + 1];
    const x0 = xOf(run.start);
    const x1 = xOf(run.start + run.length);
    const left = slopeBetween(prev, run, slope);
    const right = slopeBetween(run, next, slope);
    gaps.push(...run.gaps);
    if (isBox(run.kind)) {
      const upper: Point[] = [];
      const lower: Point[] = [];
      if (prev === undefined) {
        upper.push([x0, lane.top]);
        lower.push([x0, lane.bottom]);
      } else {
        const tip: Point = isBox(prev.kind) ? [x0, lane.mid] : [x0 - left, levelOf(prev.kind, lane)];
        upper.push(tip, [x0 + left, lane.top]);
        lower.push(tip, [x0 + left, lane.bottom]);
      }
      if (next === undefined) {
        upper.push([x1, lane.top]);
        lower.push([x1, lane.bottom]);
      } else {
        const tip: Point = isBox(next.kind) ? [x1, lane.mid] : [x1 + right, levelOf(next.kind, lane)];
        upper.push([x1 - right, lane.top], tip);
        lower.push([x1 - right, lane.bottom], tip);
      }
      const back = lower.slice(prev === undefined ? 0 : 1, next === undefined ? lower.length : -1).reverse();
      const fill = run.kind === "unknown" ? "url(#wd-hatch)" : (FILLS[run.fill - 2] ?? "#fff");
      out.push(`<polygon points="${pointsOf([...upper, ...back])}" fill="${fill}"/>`);
      out.push(stroke(pathOf(upper) + pathOf(lower)));
      const label = run.label === undefined ? "" : fitLabel(run.label, x1 - x0 - 2 * slope);
      if (label !== "") out.push(text((x0 + x1) / 2, lane.mid + BASELINE, "middle", LABEL_SIZE, label));
      return;
    }
    const start = x0 + left;
    const end = x1 - right;
    const level = levelOf(run.kind, lane);
    const points: Point[] = [];
    if (prev !== undefined && !isBox(prev.kind)) points.push([x0 - left, levelOf(prev.kind, lane)]);
    points.push([start, level]);
    if (isClock(run.kind)) {
      const other = run.kind === "clockPos" ? lane.top : lane.bottom;
      // An edge before the start of the run moves to the start. No edge is after the end: the slope is at most a quarter of a cell.
      const clamp = (x: number): number => Math.max(x, start);
      for (let step = 0; step < run.length; step += 1) {
        const edge = clamp(x0 + step * cell);
        const half = clamp(x0 + (step + 0.5) * cell);
        points.push([edge, level], [edge, other], [half, other], [half, level]);
        if (run.arrow) {
          const head = run.kind === "clockPos" ? -1 : 1;
          const tail = lane.mid - 3 * head;
          const arrow = `<polygon points="${pointsOf([[edge - 4, tail], [edge + 4, tail], [edge, lane.mid + 5 * head]])}" fill="${INK}"/>`;
          (edge === laneX ? over : out).push(arrow);
        }
      }
    }
    points.push([end, level]);
    out.push(stroke(pathOf(points), isDashed(run.kind)));
  });
  for (const gap of gaps) {
    const x = xOf(gap + 0.5);
    const low = lane.bottom + 4;
    const high = lane.top - 4;
    out.push(`<polygon points="${pointsOf([[x - 6, low], [x, high], [x + 6, high], [x, low]])}" fill="#fff"/>`);
    out.push(stroke(pathOf([[x - 6, low], [x, high]]) + pathOf([[x, low], [x + 6, high]])));
  }
}

/** Lists the signals of the rows in drawing sequence, and the bracket of each group that holds a signal. */
function flatten(rows: readonly WaveRow[], level: number, signals: SignalRow[], brackets: Bracket[]): void {
  for (const row of rows) {
    if (row.type === "signal") {
      signals.push(row);
      continue;
    }
    const first = signals.length;
    const bracket: Bracket = { level, first, last: first, name: row.name };
    const place = brackets.push(bracket) - 1;
    flatten(row.rows, level + 1, signals, brackets);
    if (signals.length === first) brackets.splice(place, 1);
    else bracket.last = signals.length - 1;
  }
}

/** Draws one diagram that the reader accepted. The same diagram gives the same SVG text. */
export function drawWaveDiagram(diagram: WaveDiagram): WaveDrawing {
  const signals: SignalRow[] = [];
  const brackets: Bracket[] = [];
  flatten(diagram.rows, 0, signals, brackets);

  const nameWidth = signals.reduce((widest, row) => Math.max(widest, row.name.length), 0) * CHAR_WIDTH;
  const laneX = MARGIN + diagram.groupDepth * GUTTER + (nameWidth > 0 ? nameWidth + NAME_GAP : 0);
  const column = COLUMN * (diagram.hscale ?? 1);
  const waveWidth = diagram.columns * column;
  const head = captionBands(diagram.head);
  const foot = captionBands(diagram.foot);
  const top = MARGIN + head.text + head.numbers;
  const rowsBottom = top + Math.max(signals.length, 1) * ROW;
  const width = Math.max(laneX + waveWidth, captionWidth(diagram.head) + MARGIN, captionWidth(diagram.foot) + MARGIN) + MARGIN;
  const height = rowsBottom + foot.numbers + foot.text + MARGIN;
  const frame: Frame = { laneX, column, columns: diagram.columns, width };
  const hatched = signals.some((row) => row.runs.some((run) => run.kind === "unknown"));

  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(width)}" height="${fmt(height)}" viewBox="0 0 ${fmt(width)} ${fmt(height)}">`);
  out.push(`<rect width="${fmt(width)}" height="${fmt(height)}" fill="#fff"/>`);
  out.push(`<defs><clipPath id="wd-clip"><rect x="${fmt(laneX)}" y="0" width="${fmt(waveWidth)}" height="${fmt(height)}"/></clipPath>${hatched ? HATCH : ""}</defs>`);

  let grid = "";
  for (let index = 0; index <= diagram.columns; index += 1) {
    grid += `M${fmt(laneX + index * column)} ${top}V${rowsBottom}`;
  }
  out.push(`<path d="${grid}" fill="none" stroke="${GRID}" stroke-dasharray="2 3"/>`);

  for (const bracket of brackets) {
    const x = MARGIN + bracket.level * GUTTER + 16;
    const high = top + bracket.first * ROW + 5;
    const low = top + (bracket.last + 1) * ROW - 5;
    out.push(`<path d="M${x + 5} ${high}H${x}V${low}H${x + 5}" fill="none" stroke="${INK}"/>`);
    if (bracket.name !== "") {
      const middle = (high + low) / 2;
      out.push(text(x - 4, middle, "middle", LABEL_SIZE, bracket.name, ` transform="rotate(-90 ${x - 4} ${fmt(middle)})"`));
    }
  }

  const lanes = signals.map((_, index): Lane => {
    const y = top + index * ROW;
    return { top: y + WAVE_INSET, mid: y + ROW / 2, bottom: y + ROW - WAVE_INSET };
  });
  signals.forEach((row, index) => {
    const lane = lanes[index] as Lane;
    if (row.name !== "") out.push(text(laneX - NAME_GAP, lane.mid + BASELINE, "end", NAME_SIZE, row.name));
  });
  if (diagram.head !== undefined) drawCaption(diagram.head, MARGIN + 16, top - 5, frame, out);
  if (diagram.foot !== undefined) drawCaption(diagram.foot, rowsBottom + foot.numbers + 18, rowsBottom + 12, frame, out);
  const over: string[] = [];
  out.push('<g clip-path="url(#wd-clip)">');
  signals.forEach((row, index) => drawSignal(row, laneX, column, lanes[index] as Lane, out, over));
  out.push("</g>");
  out.push(...over);

  const nodes = new Map<string, Point>();
  const labels: string[] = [];
  signals.forEach((row, index) => {
    const lane = lanes[index] as Lane;
    for (const node of row.nodes ?? []) {
      const point: Point = [laneX + (node.cell * row.period - row.phase) * column, lane.mid];
      nodes.set(node.name, point);
      if (node.label) labels.push(nodeLabel(node.name, point, lane.top));
    }
  });
  if (diagram.edges !== undefined) drawEdges(diagram.edges, nodes, out, labels);
  out.push(...labels);
  out.push("</svg>");
  return { svg: out.join("\n") + "\n", width, height };
}

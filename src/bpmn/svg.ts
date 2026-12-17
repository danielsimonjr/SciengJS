/**
 * The SVG writer of the BPMN stage. It draws a model at the positions of its file, so the graph stage does not run.
 * One unit of the file is one CSS pixel. The writer does not measure text: it estimates the width of a character, as
 * the table writer of the DMN stage does. Each name goes through `escapeXml`, and each number of the SVG is a finite
 * number with two decimals at most. The work is linear in the elements and the text of the model.
 */
import { textUnits, wrapCell } from "../dmn/table.ts";
import { escapeXml } from "../svg/safe.ts";
import type { BpmnBounds, BpmnDiagram, BpmnEdge, BpmnPoint } from "./di.ts";
import type { BpmnFlow, BpmnFrame, BpmnModel, BpmnNode } from "./model.ts";

/** The space around the page. */
const MARGIN = 20;
/** The font size of a name. */
const FONT = 11;
/** The width of one character of a name, as the writer estimates it. */
const UNIT = 6;
/** The distance between the baselines of two lines of a name. */
const LINE = 14;
/** The space between the border of a box and its text. */
const PAD = 6;
/** The font size of the title. */
const TITLE_FONT = 14;
/** The width of one character of the title, as the writer estimates it. */
const TITLE_UNIT = 8;
/** The height of the title with the space below it. */
const TITLE_HEIGHT = 24;
/** The widest line of the title, in characters. */
const TITLE_CAP = 120;
/** The widest line of a name next to an event, a gateway or a flow, in characters. */
const LABEL_CAP = 24;
/** The largest number of lines of such a name. */
const LABEL_LINES = 3;
/** The distance from the middle of a box to the baseline of a text in the middle of the box. */
const BASELINE = 4;
/** The radius of the corner of a box. */
const CORNER = 10;
/** The length of an arrowhead. */
const ARROW_LENGTH = 10;
/** The half of the width of an arrowhead. */
const ARROW_HALF = 4;
/** The distance from the left side of a pool or a lane to the middle of its name. */
const FRAME_LABEL = 14;
/** The distance between the two borders of an intermediate event. */
const DOUBLE_GAP = 3;
/** The radius of the circle at the start of a message flow. */
const MESSAGE_START = 3.5;
/** The distance between a flow and the baseline of its name. */
const FLOW_GAP = 4;
const INK = "#000";
const PAPER = "#fff";

/** The SVG of one drawing, its size in CSS pixels and the number of the names that the drawing cuts. */
export interface BpmnDrawing {
  svg: string;
  width: number;
  height: number;
  cut: number;
}

/** Writes a number with at most 2 decimals. */
function fmt(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/**
 * The three corners of the arrowhead at the end of a flow: the tip, then the two corners of the base. The head points
 * along the line from the last point that is not at the end. A flow with no length has no head.
 */
export function arrowHead(points: readonly BpmnPoint[]): BpmnPoint[] | undefined {
  const tip = points[points.length - 1]!;
  for (let index = points.length - 2; index >= 0; index--) {
    const from = points[index]!;
    const length = Math.hypot(tip.x - from.x, tip.y - from.y);
    if (length === 0) continue;
    const ux = (tip.x - from.x) / length;
    const uy = (tip.y - from.y) / length;
    const baseX = tip.x - ux * ARROW_LENGTH;
    const baseY = tip.y - uy * ARROW_LENGTH;
    return [tip, { x: baseX - uy * ARROW_HALF, y: baseY + ux * ARROW_HALF }, { x: baseX + uy * ARROW_HALF, y: baseY - ux * ARROW_HALF }];
  }
  return undefined;
}

/** The place of the name of a flow with no label bounds: the middle of the middle segment of its waypoints. */
export function labelAnchor(points: readonly BpmnPoint[]): BpmnPoint {
  const index = Math.floor((points.length - 1) / 2);
  const from = points[index]!;
  const to = points[index + 1]!;
  return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
}

/** Draws one model at the positions of its file. The model must have a diagram. */
export function drawBpmn(model: BpmnModel): BpmnDrawing {
  const diagram: BpmnDiagram = model.diagram!;
  const shapes: string[] = [];
  const edges: string[] = [];
  const labels: string[] = [];
  let cut = 0;
  let left = diagram.page.x;
  let top = diagram.page.y;
  let right = diagram.page.x + diagram.page.width;
  let bottom = diagram.page.y + diagram.page.height;

  /** The lines of a name in `cap` characters and `maxLines` lines at most. A name that is too long is cut. */
  const wrap = (name: string, cap: number, maxLines: number): string[] => {
    const wrapped = wrapCell(name, Math.max(1, cap), Math.max(1, maxLines));
    if (wrapped.cut) cut += 1;
    return wrapped.lines;
  };
  const text = (out: string[], x: number, y: number, value: string, attributes = ' text-anchor="middle"'): void => {
    out.push(`<text x="${fmt(x)}" y="${fmt(y)}"${attributes}>${escapeXml(value)}</text>`);
  };
  /** Writes a name out of its shape, with its middle at `x` and its first baseline at `baseline`. The page grows around the name. */
  const outside = (name: string, x: number, baseline: number): void => {
    wrap(name, LABEL_CAP, LABEL_LINES).forEach((line, index) => {
      const half = (textUnits(line) * UNIT) / 2;
      const y = baseline + index * LINE;
      text(labels, x, y, line);
      left = Math.min(left, x - half);
      right = Math.max(right, x + half);
      top = Math.min(top, y - FONT);
      bottom = Math.max(bottom, y + LINE - FONT);
    });
  };
  /** Writes a name next to an event or a gateway: in the bounds of its label, or below the shape. An empty name has no line. */
  const beside = (name: string, box: BpmnBounds, label: BpmnBounds | undefined): void => {
    if (label !== undefined) outside(name, label.x + label.width / 2, label.y + FONT);
    else outside(name, box.x + box.width / 2, box.y + box.height + 2 + FONT);
  };
  const stroke = (width: number): string => `stroke="${INK}" stroke-width="${width}"`;
  const rect = (box: BpmnBounds, more: string): string => `<rect x="${fmt(box.x)}" y="${fmt(box.y)}" width="${fmt(box.width)}" height="${fmt(box.height)}" ${more}/>`;

  /** Draws the pools and the lanes, each before the frames in it. The XML reader bounds the depth of this walk. */
  const drawFrames = (frames: readonly BpmnFrame[]): void => {
    for (const frame of frames) {
      const shape = diagram.shapes[frame.key]!;
      const box = shape.bounds;
      shapes.push(rect(box, `fill="${frame.kind === "pool" ? PAPER : "none"}" ${stroke(1)}`));
      // A frame with no name has no line of text.
      if (shape.horizontal) {
        const x = box.x + FRAME_LABEL;
        const y = box.y + box.height / 2;
        for (const line of wrap(frame.name, Math.floor((box.height - 2 * BASELINE) / UNIT), 1)) {
          text(shapes, x, y, line, ` text-anchor="middle" transform="rotate(-90 ${fmt(x)} ${fmt(y)})"`);
        }
      } else {
        for (const line of wrap(frame.name, Math.floor((box.width - 2 * BASELINE) / UNIT), 1)) text(shapes, box.x + box.width / 2, box.y + BASELINE + FONT, line);
      }
      drawFrames(frame.frames);
    }
  };

  /** Draws the elements of one container, each sub-process before the elements in it. */
  const drawNodes = (nodes: readonly BpmnNode[]): void => {
    for (const node of nodes) {
      // The walk does not go into a closed sub-process, so each element here has a shape.
      const shape = diagram.shapes[node.key]!;
      const box = shape.bounds;
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      if (node.kind === "task" || node.kind === "call" || node.kind === "subprocess") {
        shapes.push(rect(box, `rx="${CORNER}" fill="${PAPER}" ${stroke(node.kind === "call" ? 3 : 1)}`));
        if (node.kind === "subprocess" && shape.expanded) {
          for (const line of wrap(node.name, Math.floor((box.width - 2 * BASELINE * 2) / UNIT), 1)) text(shapes, box.x + 2 * BASELINE, box.y + BASELINE + FONT, line, "");
          drawNodes(node.nodes ?? []);
          continue;
        }
        const closed = node.kind === "subprocess";
        const lines = wrap(node.name, Math.floor((box.width - 2 * PAD) / UNIT), Math.floor((box.height - 2 * PAD) / LINE) - (closed ? 1 : 0));
        lines.forEach((line, index) => text(shapes, cx, cy - ((lines.length - 1) * LINE) / 2 + BASELINE + index * LINE, line));
        if (closed) text(shapes, cx, box.y + box.height - BASELINE - 1, "[+]");
      } else if (node.kind === "gateway") {
        shapes.push(
          `<polygon points="${fmt(cx)},${fmt(box.y)} ${fmt(box.x + box.width)},${fmt(cy)} ${fmt(cx)},${fmt(box.y + box.height)} ${fmt(box.x)},${fmt(cy)}" fill="${PAPER}" ${stroke(1)}/>`,
        );
        text(shapes, cx, cy + BASELINE + 1, node.marker ?? "", ` text-anchor="middle" font-size="${TITLE_FONT}"`);
        beside(node.name, box, shape.label);
      } else {
        const radius = Math.min(box.width, box.height) / 2;
        shapes.push(`<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(radius)}" fill="${PAPER}" ${stroke(node.kind === "end" ? 3 : 1)}/>`);
        if (node.kind === "intermediate" && radius > DOUBLE_GAP) shapes.push(`<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(radius - DOUBLE_GAP)}" fill="none" ${stroke(1)}/>`);
        beside(node.name, box, shape.label);
      }
    }
  };

  /** Draws the flows of one list. A message flow is dashed, with an open head and a small circle at its start. */
  const drawFlows = (flows: readonly BpmnFlow[], positions: readonly (BpmnEdge | undefined)[], message: boolean): void => {
    flows.forEach((flow, index) => {
      const edge = positions[index];
      if (edge === undefined) return;
      const path = edge.points.map((point, at) => `${at === 0 ? "M" : "L"}${fmt(point.x)} ${fmt(point.y)}`).join("");
      edges.push(`<path d="${path}" fill="none" ${stroke(1)}${message ? ' stroke-dasharray="6 4"' : ""}/>`);
      const first = edge.points[0]!;
      if (message) edges.push(`<circle cx="${fmt(first.x)}" cy="${fmt(first.y)}" r="${MESSAGE_START}" fill="${PAPER}" ${stroke(1)}/>`);
      const head = arrowHead(edge.points);
      if (head !== undefined) edges.push(`<polygon points="${head.map((point) => `${fmt(point.x)},${fmt(point.y)}`).join(" ")}" fill="${message ? PAPER : INK}" ${stroke(1)}/>`);
      if (edge.label !== undefined) outside(flow.name, edge.label.x + edge.label.width / 2, edge.label.y + FONT);
      else {
        const anchor = labelAnchor(edge.points);
        outside(flow.name, anchor.x, anchor.y - FLOW_GAP);
      }
    });
  };

  drawFrames(model.frames ?? []);
  drawNodes(model.nodes);
  drawFlows(model.flows, diagram.flows, false);
  drawFlows(model.messages ?? [], diagram.messages, true);

  const title = wrapCell(model.name, TITLE_CAP, 1);
  if (title.cut) cut += 1;
  const titleHeight = title.lines.length === 0 ? 0 : TITLE_HEIGHT;
  const titleWidth = title.lines.length === 0 ? 0 : textUnits(title.lines[0]!) * TITLE_UNIT;
  const width = Math.max(right - left, titleWidth) + 2 * MARGIN;
  const height = bottom - top + 2 * MARGIN + titleHeight;

  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(width)}" height="${fmt(height)}" viewBox="0 0 ${fmt(width)} ${fmt(height)}">`);
  out.push(`<rect width="${fmt(width)}" height="${fmt(height)}" fill="${PAPER}"/>`);
  for (const line of title.lines) {
    out.push(`<text x="${MARGIN}" y="${MARGIN + TITLE_FONT}" font-family="sans-serif" font-size="${TITLE_FONT}" fill="${INK}">${escapeXml(line)}</text>`);
  }
  out.push(`<g transform="translate(${fmt(MARGIN - left)} ${fmt(MARGIN + titleHeight - top)})" font-family="sans-serif" font-size="${FONT}" fill="${INK}">`);
  out.push(...shapes, ...edges, ...labels);
  out.push("</g>", "</svg>");
  return { svg: out.join(""), width, height, cut };
}

import { MAX_BPMN_COORDINATE, MAX_BPMN_PAGE, readDecimal, type BpmnBounds, type BpmnPoint } from "../bpmn/di.ts";
import { escapeXml, sanitizeSvg } from "../svg/safe.ts";
import { xmlAttribute, type XmlElement } from "../xml/strict.ts";
import { arrowLabel, markerRow } from "./dot.ts";
import type { CmmnModel, CmmnItem } from "./model.ts";

const BASE = "http://www.omg.org/spec/CMMN/20151109/";
const di = (e: XmlElement, name: string) => e.namespace === BASE + "CMMNDI" && e.local === name;
type Fault = (e: XmlElement, message: string) => never;

/** The first complete CMMN drawing, with each position in the units of the file. */
export interface Layout {
  shapes: BpmnBounds[];
  edges: BpmnPoint[][];
  page: BpmnBounds;
}

/** Read the first diagram. The model has no layout if an item or an arrow has no position. */
export function readLayout(root: XmlElement, model: CmmnModel, parts: string[], fail: Fault, limit: Fault): void {
  const container = root.children.find(e => di(e, "CMMNDI"));
  const diagram = container?.children.find(e => di(e, "CMMNDiagram"));
  if (!diagram) return;
  const items = new Map<string, number>();
  const visit = (item: CmmnItem) => {
    if (item.id) items.set(item.id, item.key);
    item.children.forEach(visit);
  };
  visit(model.plan);
  const targets = new Map<string, number>();
  model.arrows.forEach((arrow, index) => {
    for (const id of [parts[index], arrow.sentry]) if (id) targets.set(id, targets.has(id) ? -1 : index);
  });
  const shapes: BpmnBounds[] = [];
  const edges: BpmnPoint[][] = [];
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  let count = 0, points = 0;
  const number = (e: XmlElement, key: string) => {
    const n = readDecimal(xmlAttribute(e, key) ?? "") ?? fail(e, `invalid diagram number ${key}`);
    if (Math.abs(n) > MAX_BPMN_COORDINATE) limit(e, "diagram coordinate outside the range");
    return n;
  };
  const include = (x: number, y: number) => {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  };
  for (const e of diagram.children) {
    const ref = xmlAttribute(e, "cmmnElementRef") ?? "";
    if (di(e, "CMMNShape")) {
      const key = items.get(ref) ?? fail(e, "the shape names no item");
      if (shapes[key]) fail(e, "two shapes name one item");
      const bounds = e.children.filter(c => c.namespace === BASE + "DC" && c.local === "Bounds");
      if (bounds.length !== 1) fail(e, "a shape needs one Bounds element");
      const b = bounds[0]!;
      const x = number(b, "x"), y = number(b, "y"), width = number(b, "width"), height = number(b, "height");
      if (width <= 0 || height <= 0) fail(b, "the size of the shape must be positive");
      include(x, y);
      include(x + width, y + height);
      shapes[key] = { x, y, width, height };
      count++;
    } else if (di(e, "CMMNEdge")) {
      const index = targets.get(ref) ?? fail(e, "the edge names no arrow");
      if (index < 0 || edges[index]) fail(e, "the edge needs one distinct arrow");
      const line: BpmnPoint[] = [];
      for (const p of e.children) {
        if (p.namespace !== BASE + "DI" || p.local !== "waypoint") continue;
        if (++points > 20000 || line.length >= 1000) limit(p, "too many diagram points");
        const x = number(p, "x"), y = number(p, "y");
        include(x, y);
        line.push({ x, y });
      }
      if (line.length < 2) fail(e, "an edge needs at least two points");
      edges[index] = line;
      count++;
    }
  }
  const width = right - left, height = bottom - top;
  if (width > MAX_BPMN_PAGE || height > MAX_BPMN_PAGE) limit(diagram, "diagram page over the size limit");
  if (count !== model.plan.last + 1 + model.arrows.length) {
    model.warnings.push("the CMMN diagram has incomplete positions; the graph stage sets the layout");
    return;
  }
  model.layout = { shapes, edges, page: { x: left, y: top, width, height } };
}

/** Draw the model at the positions of the file and check the complete SVG. */
export function drawLayout(model: CmmnModel, layout: Layout) {
  const { x, y, width, height } = layout.page;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${width+16}" height="${height+16}" viewBox="${x-8} ${y-8} ${width+16} ${height+16}">`];
  const label = (x: number, y: number, text: string) => {
    if (text) out.push(`<text x="${x}" y="${y}" font-family="sans-serif" font-size="12" text-anchor="middle">${escapeXml(text)}</text>`);
  };
  const draw = (item: CmmnItem) => {
    const b = layout.shapes[item.key]!;
    const cx = b.x+b.width/2, cy = b.y+b.height/2;
    const style = 'stroke="#25364a" fill="white"';
    if (item.kind === "milestone" || item.kind.endsWith("Listener")) {
      out.push(`<ellipse cx="${cx}" cy="${cy}" rx="${b.width/2}" ry="${b.height/2}" ${style}/>`);
    } else {
      out.push(`<rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" ${style}/>`);
    }
    label(cx, item.children.length ? b.y+15 : cy+4, [item.name || item.kind, markerRow(item)].filter(Boolean).join(" "));
    item.children.forEach(draw);
  };
  draw(model.plan);
  layout.edges.forEach((line, i) => {
    const arrow = model.arrows[i]!;
    const stroke = arrow.exit ? "#a32b25" : "#25364a";
    out.push(`<polyline points="${line.map(p => p.x+","+p.y).join(" ")}" stroke="${stroke}" fill="none" stroke-dasharray="5 3"/>`);
    const last = line.at(-1)!, before = line.at(-2)!;
    const angle = Math.atan2(last.y-before.y, last.x-before.x)*180/Math.PI;
    out.push(`<path d="M-8 -4 L0 0 L-8 4 Z" transform="translate(${last.x} ${last.y}) rotate(${angle})" fill="${stroke}"/>`);
    label((last.x+before.x)/2, (last.y+before.y)/2-5, arrowLabel(arrow.event, arrow.condition));
  });
  out.push("</svg>");
  const clean = sanitizeSvg(out.join(""));
  return { svg: clean.svg, warnings: [...model.warnings, ...clean.warnings] };
}

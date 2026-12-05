import { countSteps } from "../scan-work.ts";

/** An axis-aligned box. A point is a box with equal minimum and maximum. */
export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** The box of a list of polygons. A list with no point gives a box with an empty range. */
export function boxOfPolygons(polygons: readonly (readonly (readonly number[])[])[]): Box {
  const box: Box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const polygon of polygons) {
    for (const [x, y] of polygon) {
      box.minX = Math.min(box.minX, x!);
      box.maxX = Math.max(box.maxX, x!);
      box.minY = Math.min(box.minY, y!);
      box.maxY = Math.max(box.maxY, y!);
    }
  }
  return box;
}

/** The largest number of grid lines on each axis. */
const MAX_LINES = 256;

/** A box that spans more cells than this goes to the list that each query reads. */
const MAX_CELLS_PER_BOX = 16;

/**
 * A grid over a list of boxes. A query gives the index of each box that meets the query box, in ascending order. The
 * grid has about one cell for each two boxes, so a query reads the boxes near the query box and not the whole list.
 * A box that spans many cells goes to a short list that each query reads, so one long box does not fill the grid.
 * Each query adds its candidates to the steps of the scan work.
 */
export class BoxIndex {
  private readonly boxes: readonly Box[];
  private readonly lines: number;
  private readonly x0: number;
  private readonly y0: number;
  private readonly width: number;
  private readonly height: number;
  private readonly start: Int32Array;
  private readonly cells: Int32Array;
  private readonly wide: number[] = [];
  private readonly seen: Int32Array;
  private stamp = 0;

  constructor(boxes: readonly Box[]) {
    this.boxes = boxes;
    this.lines = Math.max(1, Math.min(MAX_LINES, Math.ceil(Math.sqrt(boxes.length / 2))));
    let maxX = -Infinity;
    let maxY = -Infinity;
    let x0 = Infinity;
    let y0 = Infinity;
    for (const b of boxes) {
      x0 = Math.min(x0, b.minX);
      y0 = Math.min(y0, b.minY);
      maxX = Math.max(maxX, b.maxX);
      maxY = Math.max(maxY, b.maxY);
    }
    this.x0 = Number.isFinite(x0) ? x0 : 0;
    this.y0 = Number.isFinite(y0) ? y0 : 0;
    this.width = Number.isFinite(maxX) && maxX > this.x0 ? (maxX - this.x0) / this.lines : 1;
    this.height = Number.isFinite(maxY) && maxY > this.y0 ? (maxY - this.y0) / this.lines : 1;
    this.seen = new Int32Array(boxes.length);
    const total = this.lines * this.lines;
    const counts = new Int32Array(total + 1);
    const spans: number[] = [];
    boxes.forEach((b, i) => {
      const [c0, r0, c1, r1] = this.range(b);
      if ((c1 - c0 + 1) * (r1 - r0 + 1) > MAX_CELLS_PER_BOX) {
        this.wide.push(i);
        spans.push(-1);
        return;
      }
      spans.push(c0 + this.lines * r0);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) counts[c + this.lines * r + 1]!++;
    });
    for (let c = 0; c < total; c++) counts[c + 1]! += counts[c]!;
    this.start = counts.slice();
    this.cells = new Int32Array(counts[total]!);
    const fill = counts.slice(0, total);
    boxes.forEach((b, i) => {
      if (spans[i]! < 0) return;
      const [c0, r0, c1, r1] = this.range(b);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.cells[fill[c + this.lines * r]!++] = i;
    });
    countSteps(boxes.length);
  }

  /** The first and last column and row that a box meets. A box outside the grid meets the nearest cells. */
  private range(b: Box): [number, number, number, number] {
    const clamp = (n: number): number => Math.max(0, Math.min(this.lines - 1, n));
    return [
      clamp(Math.floor((b.minX - this.x0) / this.width)),
      clamp(Math.floor((b.minY - this.y0) / this.height)),
      clamp(Math.floor((b.maxX - this.x0) / this.width)),
      clamp(Math.floor((b.maxY - this.y0) / this.height)),
    ];
  }

  /** The index of each box that meets the query box, ascending. Boxes that only touch the query box meet it. */
  query(q: Box): number[] {
    const found: number[] = [];
    if (this.boxes.length === 0 || !(q.minX <= q.maxX && q.minY <= q.maxY)) return found;
    this.stamp += 1;
    let read = 1;
    const visit = (i: number): void => {
      read += 1;
      if (this.seen[i] === this.stamp) return;
      this.seen[i] = this.stamp;
      const b = this.boxes[i]!;
      if (b.minX <= q.maxX && b.maxX >= q.minX && b.minY <= q.maxY && b.maxY >= q.minY) found.push(i);
    };
    const [c0, r0, c1, r1] = this.range(q);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const cell = c + this.lines * r;
        for (let k = this.start[cell]!; k < this.start[cell + 1]!; k++) visit(this.cells[k]!);
      }
    }
    for (const i of this.wide) visit(i);
    countSteps(read);
    return found.sort((a, b) => a - b);
  }
}

/** The grid of a Manifold cross section: each coordinate is a multiple of 2^-27 after a boolean operation. */
const GRID = 2 ** 27;

/** A coordinate on the grid of the cross sections, in grid units. A tie rounds away from zero, as the cross sections do. */
const snap = (x: number): number => (x < 0 ? -Math.round(-x * GRID) : Math.round(x * GRID));

/**
 * The depth in grid units that an edge must reach into a square to share an area with it. An intersection rounds the
 * points that it makes to the grid, so a sliver that is narrower than the grid goes away. A test of 14400 and then
 * 36000 squares against the intersection, with edges that lean by 0 to 1e-6 and squares that touch the part at a
 * vertex, gave 325, 56, 18, 0 and 1 different answers for a depth of 0, 0.5, 1, 1.5 and 2 grid units.
 */
const SLIVER = 1.5;

/**
 * The edges of a part, for the question that a Manifold intersection answers one square at a time: does a small
 * square share an area with the part? The intersection reads each edge of the part for each square, so the cost of
 * all squares is the square of the edges. This index reads only the edges near the square. The part is a region
 * to the left of each of its contours, with no overlap, as the cross sections give it. The coordinates go to the grid
 * of the cross sections first, so a part that only touches a square at the grid gives the same answer as the intersection.
 */
export class PartEdges {
  private readonly x1: Float64Array;
  private readonly y1: Float64Array;
  private readonly x2: Float64Array;
  private readonly y2: Float64Array;
  private readonly index: BoxIndex;
  private readonly right: number;

  constructor(polygons: readonly (readonly (readonly number[])[])[]) {
    const edges: number[][] = [];
    for (const polygon of polygons) {
      const n = polygon.length;
      for (let i = 0; i < n; i++) {
        const a = polygon[i]!;
        const b = polygon[(i + 1) % n]!;
        const edge = [snap(a[0]!), snap(a[1]!), snap(b[0]!), snap(b[1]!)];
        if (edge[0] !== edge[2] || edge[1] !== edge[3]) edges.push(edge);
      }
    }
    this.x1 = Float64Array.from(edges, (e) => e[0]!);
    this.y1 = Float64Array.from(edges, (e) => e[1]!);
    this.x2 = Float64Array.from(edges, (e) => e[2]!);
    this.y2 = Float64Array.from(edges, (e) => e[3]!);
    const boxes = edges.map(([ax, ay, bx, by]): Box => ({ minX: Math.min(ax!, bx!), minY: Math.min(ay!, by!), maxX: Math.max(ax!, bx!), maxY: Math.max(ay!, by!) }));
    this.index = new BoxIndex(boxes);
    this.right = boxes.reduce((m, b) => Math.max(m, b.maxX), -Infinity);
  }

  /** True when the part and the open square around (x, y) with half side h share an area. */
  meetsSquare(x: number, y: number, h: number): boolean {
    const left = snap(x - h);
    const rightSide = snap(x + h);
    const bottom = snap(y - h);
    const top = snap(y + h);
    if (!(left < rightSide && bottom < top)) return false;
    for (const i of this.index.query({ minX: left, minY: bottom, maxX: rightSide, maxY: top })) {
      if (this.crossesSquare(i, left + SLIVER, bottom + SLIVER, rightSide - SLIVER, top - SLIVER)) return true;
    }
    // No edge goes through the square, so the square is inside the part or outside it. A ray from its centre decides.
    const cx = (left + rightSide) / 2;
    const cy = (bottom + top) / 2;
    let inside = false;
    for (const i of this.index.query({ minX: cx, minY: cy, maxX: this.right, maxY: cy })) {
      const ay = this.y1[i]!;
      const by = this.y2[i]!;
      if (ay > cy === by > cy) continue;
      const crossing = this.x1[i]! + ((cy - ay) * (this.x2[i]! - this.x1[i]!)) / (by - ay);
      if (crossing > cx) inside = !inside;
    }
    return inside;
  }

  /** True when the edge goes through the inside of the square. An edge that lies on the side of the square does not. */
  private crossesSquare(i: number, left: number, bottom: number, right: number, top: number): boolean {
    const ax = this.x1[i]!;
    const ay = this.y1[i]!;
    const dx = this.x2[i]! - ax;
    const dy = this.y2[i]! - ay;
    let from = 0;
    let to = 1;
    for (const [p, q] of [[-dx, ax - left], [dx, right - ax], [-dy, ay - bottom], [dy, top - ay]] as const) {
      if (p === 0) {
        if (q < 0) return false;
        continue;
      }
      const r = q / p;
      if (p < 0) from = Math.max(from, r);
      else to = Math.min(to, r);
      if (from > to) return false;
    }
    const t = (from + to) / 2;
    const x = ax + t * dx;
    const y = ay + t * dy;
    return x > left && x < right && y > bottom && y < top;
  }
}

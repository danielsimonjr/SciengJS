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
  private readonly count: number;
  private readonly bMinX: Float64Array;
  private readonly bMinY: Float64Array;
  private readonly bMaxX: Float64Array;
  private readonly bMaxY: Float64Array;
  private readonly lines: number;
  private readonly maxLine: number;
  private readonly x0: number;
  private readonly y0: number;
  private readonly width: number;
  private readonly height: number;
  private readonly start: Int32Array;
  private readonly cells: Int32Array;
  private readonly wide: Int32Array;
  private readonly seen: Int32Array;
  private stamp = 0;

  constructor(boxes: readonly Box[]) {
    const n = boxes.length;
    this.count = n;
    this.lines = Math.max(1, Math.min(MAX_LINES, Math.ceil(Math.sqrt(n / 2))));
    this.maxLine = this.lines - 1;
    const bMinX = new Float64Array(n);
    const bMinY = new Float64Array(n);
    const bMaxX = new Float64Array(n);
    const bMaxY = new Float64Array(n);
    let maxX = -Infinity;
    let maxY = -Infinity;
    let x0 = Infinity;
    let y0 = Infinity;
    for (let i = 0; i < n; i++) {
      const b = boxes[i]!;
      const loX = b.minX, loY = b.minY, hiX = b.maxX, hiY = b.maxY;
      bMinX[i] = loX;
      bMinY[i] = loY;
      bMaxX[i] = hiX;
      bMaxY[i] = hiY;
      if (loX < x0) x0 = loX;
      if (loY < y0) y0 = loY;
      if (hiX > maxX) maxX = hiX;
      if (hiY > maxY) maxY = hiY;
    }
    this.bMinX = bMinX;
    this.bMinY = bMinY;
    this.bMaxX = bMaxX;
    this.bMaxY = bMaxY;
    this.x0 = Number.isFinite(x0) ? x0 : 0;
    this.y0 = Number.isFinite(y0) ? y0 : 0;
    this.width = Number.isFinite(maxX) && maxX > this.x0 ? (maxX - this.x0) / this.lines : 1;
    this.height = Number.isFinite(maxY) && maxY > this.y0 ? (maxY - this.y0) / this.lines : 1;
    this.seen = new Int32Array(n);
    const lines = this.lines;
    const maxLine = this.maxLine;
    const total = lines * lines;
    const counts = new Int32Array(total + 1);
    const ranges = new Int32Array(n * 4);
    const wideList: number[] = [];
    const rx0 = this.x0;
    const ry0 = this.y0;
    const w = this.width;
    const h = this.height;
    for (let i = 0; i < n; i++) {
      let c0 = Math.floor((bMinX[i]! - rx0) / w);
      let r0 = Math.floor((bMinY[i]! - ry0) / h);
      let c1 = Math.floor((bMaxX[i]! - rx0) / w);
      let r1 = Math.floor((bMaxY[i]! - ry0) / h);
      if (c0 < 0) c0 = 0; else if (c0 > maxLine) c0 = maxLine;
      if (r0 < 0) r0 = 0; else if (r0 > maxLine) r0 = maxLine;
      if (c1 < 0) c1 = 0; else if (c1 > maxLine) c1 = maxLine;
      if (r1 < 0) r1 = 0; else if (r1 > maxLine) r1 = maxLine;
      if ((c1 - c0 + 1) * (r1 - r0 + 1) > MAX_CELLS_PER_BOX) {
        wideList.push(i);
        ranges[i * 4] = -1;
        continue;
      }
      ranges[i * 4] = c0;
      ranges[i * 4 + 1] = r0;
      ranges[i * 4 + 2] = c1;
      ranges[i * 4 + 3] = r1;
      for (let r = r0; r <= r1; r++) {
        const base = lines * r + 1;
        for (let c = c0; c <= c1; c++) counts[c + base]!++;
      }
    }
    this.wide = Int32Array.from(wideList);
    for (let c = 0; c < total; c++) counts[c + 1]! += counts[c]!;
    this.start = counts.slice();
    this.cells = new Int32Array(counts[total]!);
    const cells = this.cells;
    for (let i = 0; i < n; i++) {
      const c0 = ranges[i * 4]!;
      if (c0 < 0) continue;
      const r0 = ranges[i * 4 + 1]!;
      const c1 = ranges[i * 4 + 2]!;
      const r1 = ranges[i * 4 + 3]!;
      for (let r = r0; r <= r1; r++) {
        const base = lines * r;
        for (let c = c0; c <= c1; c++) cells[counts[c + base]!++] = i;
      }
    }
    countSteps(n);
  }

  /** The index of each box that meets the query box, ascending. Boxes that only touch the query box meet it. */
  query(q: Box): number[] {
    const found: number[] = [];
    if (this.count === 0 || !(q.minX <= q.maxX && q.minY <= q.maxY)) return found;
    const stamp = ++this.stamp;
    const seen = this.seen;
    const bMinX = this.bMinX, bMinY = this.bMinY, bMaxX = this.bMaxX, bMaxY = this.bMaxY;
    const qMinX = q.minX, qMinY = q.minY, qMaxX = q.maxX, qMaxY = q.maxY;
    const lines = this.lines;
    const maxLine = this.maxLine;
    let c0 = Math.floor((qMinX - this.x0) / this.width);
    let r0 = Math.floor((qMinY - this.y0) / this.height);
    let c1 = Math.floor((qMaxX - this.x0) / this.width);
    let r1 = Math.floor((qMaxY - this.y0) / this.height);
    if (c0 < 0) c0 = 0; else if (c0 > maxLine) c0 = maxLine;
    if (r0 < 0) r0 = 0; else if (r0 > maxLine) r0 = maxLine;
    if (c1 < 0) c1 = 0; else if (c1 > maxLine) c1 = maxLine;
    if (r1 < 0) r1 = 0; else if (r1 > maxLine) r1 = maxLine;
    const start = this.start;
    const cells = this.cells;
    let read = 1;
    for (let r = r0; r <= r1; r++) {
      const row = lines * r;
      for (let c = c0; c <= c1; c++) {
        const cell = c + row;
        const end = start[cell + 1]!;
        for (let k = start[cell]!; k < end; k++) {
          read++;
          const i = cells[k]!;
          if (seen[i] === stamp) continue;
          seen[i] = stamp;
          if (bMinX[i]! <= qMaxX && bMaxX[i]! >= qMinX && bMinY[i]! <= qMaxY && bMaxY[i]! >= qMinY) found.push(i);
        }
      }
    }
    const wide = this.wide;
    for (let w = 0; w < wide.length; w++) {
      read++;
      const i = wide[w]!;
      if (seen[i] === stamp) continue;
      seen[i] = stamp;
      if (bMinX[i]! <= qMaxX && bMaxX[i]! >= qMinX && bMinY[i]! <= qMaxY && bMaxY[i]! >= qMinY) found.push(i);
    }
    countSteps(read);
    return found.sort((a, b) => a - b);
  }

  /**
   * Visits each box overlapping `[qMinX, qMaxX] x [qMinY, qMaxY]` without allocating or sorting a result list.
   * Returns true if `visitor(i)` returned true for any box.
   */
  anyMatch(qMinX: number, qMinY: number, qMaxX: number, qMaxY: number, visitor: (i: number) => boolean): boolean {
    if (this.count === 0 || !(qMinX <= qMaxX && qMinY <= qMaxY)) return false;
    const stamp = ++this.stamp;
    const seen = this.seen;
    const bMinX = this.bMinX, bMinY = this.bMinY, bMaxX = this.bMaxX, bMaxY = this.bMaxY;
    const lines = this.lines;
    const maxLine = this.maxLine;
    let c0 = Math.floor((qMinX - this.x0) / this.width);
    let r0 = Math.floor((qMinY - this.y0) / this.height);
    let c1 = Math.floor((qMaxX - this.x0) / this.width);
    let r1 = Math.floor((qMaxY - this.y0) / this.height);
    if (c0 < 0) c0 = 0; else if (c0 > maxLine) c0 = maxLine;
    if (r0 < 0) r0 = 0; else if (r0 > maxLine) r0 = maxLine;
    if (c1 < 0) c1 = 0; else if (c1 > maxLine) c1 = maxLine;
    if (r1 < 0) r1 = 0; else if (r1 > maxLine) r1 = maxLine;
    const start = this.start;
    const cells = this.cells;
    let read = 1;
    let matched = false;
    for (let r = r0; r <= r1; r++) {
      const row = lines * r;
      for (let c = c0; c <= c1; c++) {
        const cell = c + row;
        const end = start[cell + 1]!;
        read += end - start[cell]!;
        if (matched) continue;
        for (let k = start[cell]!; k < end; k++) {
          const i = cells[k]!;
          if (seen[i] === stamp) continue;
          seen[i] = stamp;
          if (bMinX[i]! <= qMaxX && bMaxX[i]! >= qMinX && bMinY[i]! <= qMaxY && bMaxY[i]! >= qMinY) {
            if (visitor(i)) {
              matched = true;
              break;
            }
          }
        }
      }
    }
    const wide = this.wide;
    read += wide.length;
    if (!matched) {
      for (let w = 0; w < wide.length; w++) {
        const i = wide[w]!;
        if (seen[i] === stamp) continue;
        seen[i] = stamp;
        if (bMinX[i]! <= qMaxX && bMaxX[i]! >= qMinX && bMinY[i]! <= qMaxY && bMaxY[i]! >= qMinY) {
          if (visitor(i)) {
            matched = true;
            break;
          }
        }
      }
    }
    countSteps(read);
    return matched;
  }
}

/** The grid of the square check: each coordinate rounds to a multiple of 2^-27. */
const GRID = 2 ** 27;

/** A coordinate on the grid, in grid units. A tie rounds away from zero. */
const snap = (x: number): number => (x < 0 ? -Math.round(-x * GRID) : Math.round(x * GRID));

/**
 * The depth in grid units that an edge must reach into a square to share an area with it. An edge that reaches less
 * deep is numeric noise. A manifold-3d intersection keeps such a sliver.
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
    let maxEdges = 0;
    for (let p = 0; p < polygons.length; p++) maxEdges += polygons[p]!.length;
    const x1 = new Float64Array(maxEdges);
    const y1 = new Float64Array(maxEdges);
    const x2 = new Float64Array(maxEdges);
    const y2 = new Float64Array(maxEdges);
    const boxes: Box[] = [];
    let count = 0;
    let right = -Infinity;
    for (let p = 0; p < polygons.length; p++) {
      const polygon = polygons[p]!;
      const n = polygon.length;
      if (n === 0) continue;
      let prevX = snap(polygon[0]![0]!);
      let prevY = snap(polygon[0]![1]!);
      const firstX = prevX;
      const firstY = prevY;
      for (let i = 0; i < n; i++) {
        const nextX = i + 1 < n ? snap(polygon[i + 1]![0]!) : firstX;
        const nextY = i + 1 < n ? snap(polygon[i + 1]![1]!) : firstY;
        if (prevX !== nextX || prevY !== nextY) {
          x1[count] = prevX;
          y1[count] = prevY;
          x2[count] = nextX;
          y2[count] = nextY;
          const maxX = prevX > nextX ? prevX : nextX;
          boxes.push({
            minX: prevX < nextX ? prevX : nextX,
            minY: prevY < nextY ? prevY : nextY,
            maxX,
            maxY: prevY > nextY ? prevY : nextY,
          });
          if (maxX > right) right = maxX;
          count++;
        }
        prevX = nextX;
        prevY = nextY;
      }
    }
    this.x1 = count === maxEdges ? x1 : x1.subarray(0, count);
    this.y1 = count === maxEdges ? y1 : y1.subarray(0, count);
    this.x2 = count === maxEdges ? x2 : x2.subarray(0, count);
    this.y2 = count === maxEdges ? y2 : y2.subarray(0, count);
    this.index = new BoxIndex(boxes);
    this.right = right;
  }

  /** True when the part and the open square around (x, y) with half side h share an area. */
  meetsSquare(x: number, y: number, h: number): boolean {
    const left = snap(x - h);
    const rightSide = snap(x + h);
    const bottom = snap(y - h);
    const top = snap(y + h);
    if (!(left < rightSide && bottom < top)) return false;
    const innerLeft = left + SLIVER;
    const innerBottom = bottom + SLIVER;
    const innerRight = rightSide - SLIVER;
    const innerTop = top - SLIVER;
    if (this.index.anyMatch(left, bottom, rightSide, top, (i) => this.crossesSquare(i, innerLeft, innerBottom, innerRight, innerTop))) {
      return true;
    }
    // No edge goes through the square, so the square is inside the part or outside it. A ray from its centre decides.
    const cx = (left + rightSide) * 0.5;
    const cy = (bottom + top) * 0.5;
    const x1 = this.x1, y1 = this.y1, x2 = this.x2, y2 = this.y2;
    let inside = false;
    this.index.anyMatch(cx, cy, this.right, cy, (i) => {
      const ay = y1[i]!;
      const by = y2[i]!;
      if ((ay > cy) !== (by > cy)) {
        const crossing = x1[i]! + ((cy - ay) * (x2[i]! - x1[i]!)) / (by - ay);
        if (crossing > cx) inside = !inside;
      }
      return false;
    });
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

    // Clip against x >= left (-dx * t <= ax - left) and x <= right (dx * t <= right - ax)
    if (dx === 0) {
      if (ax < left || ax > right) return false;
    } else if (dx > 0) {
      const r0 = (left - ax) / dx;
      if (r0 > from) from = r0;
      const r1 = (right - ax) / dx;
      if (r1 < to) to = r1;
      if (from > to) return false;
    } else {
      const r0 = (right - ax) / dx;
      if (r0 > from) from = r0;
      const r1 = (left - ax) / dx;
      if (r1 < to) to = r1;
      if (from > to) return false;
    }

    // Clip against y >= bottom (-dy * t <= ay - bottom) and y <= top (dy * t <= top - ay)
    if (dy === 0) {
      if (ay < bottom || ay > top) return false;
    } else if (dy > 0) {
      const r0 = (bottom - ay) / dy;
      if (r0 > from) from = r0;
      const r1 = (top - ay) / dy;
      if (r1 < to) to = r1;
      if (from > to) return false;
    } else {
      const r0 = (top - ay) / dy;
      if (r0 > from) from = r0;
      const r1 = (bottom - ay) / dy;
      if (r1 < to) to = r1;
      if (from > to) return false;
    }

    const t = (from + to) * 0.5;
    const x = ax + t * dx;
    const y = ay + t * dy;
    return x > left && x < right && y > bottom && y < top;
  }
}

/**
 * The geometry of the DXF stage: the arc of a bulge, the cubic curves of an arc of an ellipse, the box of a cubic
 * curve and the matrix of an insert. Each routine is a closed formula on finite numbers.
 */

/** One arc of a circle. The angles are in radians. A positive sweep goes counter-clockwise. */
export interface Arc {
  cx: number;
  cy: number;
  r: number;
  start: number;
  sweep: number;
}

/**
 * The arc of a bulge between two vertices. The included angle is 4 atan(bulge), and a positive bulge goes
 * counter-clockwise. The bulge is not 0, and the two vertices are not the same point.
 */
export function bulgeArc(x1: number, y1: number, x2: number, y2: number, bulge: number): Arc {
  const dx = x2 - x1;
  const dy = y2 - y1;
  // The centre is on the line through the middle of the chord, at a right angle to the chord.
  const offset = (1 - bulge * bulge) / (4 * bulge);
  const cx = (x1 + x2) / 2 - dy * offset;
  const cy = (y1 + y2) / 2 + dx * offset;
  return { cx, cy, r: Math.hypot(x1 - cx, y1 - cy), start: Math.atan2(y1 - cy, x1 - cx), sweep: 4 * Math.atan(bulge) };
}

/**
 * The sweep from a start angle to an end angle, counter-clockwise, in the range above 0 to `turn`. `turn` is one full
 * turn in the unit of the angles. The same start and end give one full turn.
 */
export function sweepBetween(start: number, end: number, turn: number): number {
  const sweep = (((end - start) % turn) + turn) % turn;
  return sweep === 0 ? turn : sweep;
}

/**
 * The cubic curves of an arc of an ellipse. A point of the ellipse is c + u cos(t) + v sin(t). The arc goes from the
 * parameter `start` across `sweep`. Each curve covers a quarter turn at most. The result holds one row for each
 * curve: the two control points, then the end point. The first curve starts at the point of `start`.
 */
export function ellipseCubics(cx: number, cy: number, ux: number, uy: number, vx: number, vy: number, start: number, sweep: number): number[][] {
  const pieces = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-9));
  const step = sweep / pieces;
  const k = (4 / 3) * Math.tan(step / 4);
  const curves: number[][] = [];
  for (let piece = 0; piece < pieces; piece += 1) {
    const t0 = start + piece * step;
    const t1 = t0 + step;
    const c0 = Math.cos(t0);
    const s0 = Math.sin(t0);
    const c1 = Math.cos(t1);
    const s1 = Math.sin(t1);
    const x0 = cx + ux * c0 + vx * s0;
    const y0 = cy + uy * c0 + vy * s0;
    const x3 = cx + ux * c1 + vx * s1;
    const y3 = cy + uy * c1 + vy * s1;
    curves.push([x0 + k * (vx * c0 - ux * s0), y0 + k * (vy * c0 - uy * s0), x3 - k * (vx * c1 - ux * s1), y3 - k * (vy * c1 - uy * s1), x3, y3]);
  }
  return curves;
}

/** The least and the greatest value of one coordinate of a cubic curve with the four control values. */
export function cubicRange(p0: number, p1: number, p2: number, p3: number): [number, number] {
  let low = Math.min(p0, p3);
  let high = Math.max(p0, p3);
  // The derivative is 3 (a t^2 + b t + c). A root between 0 and 1 is a turning point of the curve.
  const a = p3 - 3 * p2 + 3 * p1 - p0;
  const b = 2 * (p2 - 2 * p1 + p0);
  const c = p1 - p0;
  const roots: number[] = [];
  if (a === 0) {
    if (b !== 0) roots.push(-c / b);
  } else {
    const root = Math.sqrt(b * b - 4 * a * c);
    roots.push((-b + root) / (2 * a), (-b - root) / (2 * a));
  }
  for (const t of roots) {
    if (t > 0 && t < 1) {
      const u = 1 - t;
      const value = u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
  }
  return [low, high];
}

/** A matrix of the plane: a point (x, y) goes to (a x + c y + e, b x + d y + f). The six numbers are a, b, c, d, e, f. */
export type Matrix = readonly [number, number, number, number, number, number];

/** The matrix that changes no point. */
export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** The product of two matrices: the result applies `inner` first, then `outer`. */
export function multiply(outer: Matrix, inner: Matrix): Matrix {
  const [a, b, c, d, e, f] = outer;
  const [p, q, r, s, t, u] = inner;
  return [a * p + c * q, b * p + d * q, a * r + c * s, b * r + d * s, a * t + c * u + e, b * t + d * u + f];
}

/**
 * The matrix of one copy of an insert. A point of the block moves by the negative base point, then by the cell of the
 * grid, takes the scale, turns by the rotation in degrees, and moves to the insert point.
 */
export function insertMatrix(x: number, y: number, sx: number, sy: number, degrees: number, baseX: number, baseY: number, cellX: number, cellY: number): Matrix {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const a = cos * sx;
  const b = sin * sx;
  const c = -sin * sy;
  const d = cos * sy;
  return [a, b, c, d, x + cos * cellX - sin * cellY - a * baseX - c * baseY, y + sin * cellX + cos * cellY - b * baseX - d * baseY];
}

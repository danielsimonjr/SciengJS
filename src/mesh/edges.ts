/**
 * The feature edges of a triangle mesh and their visibility in one view of a drawing. A feature edge is an edge with
 * one triangle (an open border) or an edge whose two triangles meet at an angle above FEATURE_ANGLE. An edge between
 * two triangles of one plane is not a feature edge.
 *
 * Each feature edge is cut into pieces, at most EDGE_PIECES. A piece is hidden when a triangle that does not hold the edge
 * covers the midpoint of the piece and is nearer to the viewer. A piece that lies on a piece already drawn is not
 * drawn again: a visible piece wins over a hidden piece, as on a drawing a visible line covers a hidden line. The
 * test for a piece already drawn is geometric, so two collinear edges with different end points still cover each
 * other. A grid of the drawn pieces keeps the test linear in the number of pieces.
 */

/** A triangle mesh: x, y and z of each vertex, and three vertex indices for each triangle. */
export interface EdgeMesh {
  positions: ArrayLike<number>;
  triangles: ArrayLike<number>;
}

/** A view maps a model point to the two coordinates of the view and a depth. A larger depth is nearer to the viewer. */
export type View = (x: number, y: number, z: number) => [number, number, number];

/**
 * The three views of the drawing, with the same coordinates as the contours of CadViews. The top view looks down
 * the Z axis. The front view looks along +Y with Z up. The right view looks along -X with Y to the right and Z up.
 */
export const VIEWS = {
  top: (x: number, y: number, z: number): [number, number, number] => [x, y, z],
  front: (x: number, y: number, z: number): [number, number, number] => [x, z, -y],
  right: (x: number, y: number, z: number): [number, number, number] => [y, z, x],
} as const;

/** The visible and the hidden segments of one view. Each segment is two points in view coordinates. */
export interface ViewEdges {
  visible: number[][][];
  hidden: number[][][];
}

/** Two triangles that meet at more than this angle in degrees make a feature edge. */
export const FEATURE_ANGLE = 30;

/** The largest number of pieces of one edge for the visibility test. */
export const EDGE_PIECES = 32;

/** The pieces of an edge are at least this fraction of the diagonal of the view, so a short edge has few pieces. */
const PIECE_FRACTION = 1 / 256;

/** The distance in model units below which two points, or a point and a line, are one. */
const EPSILON = 1e-6;

/** A feature edge: the indices of its two vertices and of the triangles that hold it. */
export interface FeatureEdge {
  a: number;
  b: number;
  faces: number[];
}

/** The unit normal of triangle t, or null for a triangle with no area. */
export function triangleNormal(mesh: EdgeMesh, t: number): [number, number, number] | null {
  const p = mesh.positions;
  const i = mesh.triangles[3 * t]! * 3;
  const j = mesh.triangles[3 * t + 1]! * 3;
  const k = mesh.triangles[3 * t + 2]! * 3;
  const ux = p[j]! - p[i]!, uy = p[j + 1]! - p[i + 1]!, uz = p[j + 2]! - p[i + 2]!;
  const vx = p[k]! - p[i]!, vy = p[k + 1]! - p[i + 1]!, vz = p[k + 2]! - p[i + 2]!;
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const n = Math.hypot(nx, ny, nz);
  return n < EPSILON * EPSILON ? null : [nx / n, ny / n, nz / n];
}

/**
 * The feature edges of a mesh. With a view, the silhouette edges of that view are feature edges too, so the
 * sides of a round hole show in a view across its axis. Vertices at one position are one vertex, so a mesh that repeats a vertex for each
 * face gives the same edges as a welded mesh.
 */
export function featureEdges(mesh: EdgeMesh, angle = FEATURE_ANGLE, silhouette?: View): FeatureEdge[] {
  const p = mesh.positions;
  const ids = new Map<string, number>();
  const weld: number[] = [];
  for (let v = 0; v < p.length / 3; v++) {
    const key = `${Math.round(p[3 * v]! / EPSILON)},${Math.round(p[3 * v + 1]! / EPSILON)},${Math.round(p[3 * v + 2]! / EPSILON)}`;
    if (!ids.has(key)) ids.set(key, v);
    weld.push(ids.get(key)!);
  }
  const edges = new Map<string, FeatureEdge>();
  for (let t = 0; t < mesh.triangles.length / 3; t++) {
    for (let e = 0; e < 3; e++) {
      const a = weld[mesh.triangles[3 * t + e]!]!;
      const b = weld[mesh.triangles[3 * t + ((e + 1) % 3)]!]!;
      if (a === b) continue;
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      const edge = edges.get(key) ?? { a: Math.min(a, b), b: Math.max(a, b), faces: [] };
      edge.faces.push(t);
      edges.set(key, edge);
    }
  }
  const limit = Math.cos((angle * Math.PI) / 180);
  return [...edges.values()].filter((edge) => {
    if (edge.faces.length !== 2) return true;
    const n1 = triangleNormal(mesh, edge.faces[0]!);
    const n2 = triangleNormal(mesh, edge.faces[1]!);
    if (!n1 || !n2) return false;
    if (n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2] < limit) return true;
    if (!silhouette) return false;
    // A silhouette edge: one face turns to the viewer and the other face turns away. The views are linear, so
    // the depth of a normal is its component along the direction to the viewer.
    return silhouette(...n1)[2] * silhouette(...n2)[2] < 0;
  });
}

/** A triangle in view coordinates, with its bounding box. */
interface ViewTriangle {
  index: number;
  p: [number, number, number][];
  minU: number;
  maxU: number;
  minV: number;
  maxV: number;
  area: number;
}

/** The depth of the triangle at (u, v), or null when (u, v) is outside it. A point on its border is inside. */
function depthAt(t: ViewTriangle, u: number, v: number): number | null {
  const [a, b, c] = t.p as [[number, number, number], [number, number, number], [number, number, number]];
  const w1 = ((b[0] - u) * (c[1] - v) - (c[0] - u) * (b[1] - v)) / t.area;
  const w2 = ((c[0] - u) * (a[1] - v) - (a[0] - u) * (c[1] - v)) / t.area;
  const w3 = 1 - w1 - w2;
  const tolerance = -1e-9;
  if (w1 < tolerance || w2 < tolerance || w3 < tolerance) return null;
  return w1 * a[2] + w2 * b[2] + w3 * c[2];
}

/** A uniform grid over the view: each cell lists the triangles whose bounding box meets the cell. */
function triangleGrid(triangles: ViewTriangle[]) {
  // A loop, not a spread: a spread of a large mesh overflows the call stack.
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const t of triangles) {
    minU = Math.min(minU, t.minU);
    maxU = Math.max(maxU, t.maxU);
    minV = Math.min(minV, t.minV);
    maxV = Math.max(maxV, t.maxV);
  }
  if (triangles.length === 0) minU = maxU = minV = maxV = 0;
  const side = Math.max(1, Math.ceil(Math.sqrt(triangles.length)));
  const du = (maxU - minU) / side || 1;
  const dv = (maxV - minV) / side || 1;
  const cell = (value: number, min: number, step: number) => Math.min(side - 1, Math.max(0, Math.floor((value - min) / step)));
  const cells: ViewTriangle[][] = Array.from({ length: side * side }, () => []);
  for (const t of triangles) {
    for (let i = cell(t.minU, minU, du); i <= cell(t.maxU, minU, du); i++) {
      for (let j = cell(t.minV, minV, dv); j <= cell(t.maxV, minV, dv); j++) cells[i * side + j]!.push(t);
    }
  }
  return { minU, maxU, minV, maxV, at: (u: number, v: number) => cells[cell(u, minU, du) * side + cell(v, minV, dv)]! };
}

/** True when point q lies on segment s, within EPSILON. */
export function onSegment(q: number[], s: number[][]): boolean {
  const [x1, y1] = s[0] as [number, number];
  const [x2, y2] = s[1] as [number, number];
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(q[0]! - x1, q[1]! - y1) < EPSILON;
  const k = ((q[0]! - x1) * dx + (q[1]! - y1) * dy) / len2;
  if (k < -EPSILON || k > 1 + EPSILON) return false;
  return Math.hypot(q[0]! - (x1 + k * dx), q[1]! - (y1 + k * dy)) < COVER_DISTANCE;
}

/** Joins the pieces of one edge that follow one another into one segment. */
function joinPieces(pieces: number[][][]): number[][][] {
  const out: number[][][] = [];
  for (const piece of pieces) {
    const last = out[out.length - 1];
    if (last && Math.hypot(last[1]![0]! - piece[0]![0]!, last[1]![1]! - piece[0]![1]!) < EPSILON) last[1] = piece[1]!;
    else out.push([piece[0]!, piece[1]!]);
  }
  return out;
}

/** One piece of a feature edge in view coordinates, with the number of its edge and its visibility. */
export interface EdgePiece {
  edge: number;
  seg: number[][];
  hidden: boolean;
}

/**
 * The pieces of the feature edges of a mesh in one view. An edge seen end on is a point and gives no piece. Each piece
 * is marked hidden when a nearer triangle covers its midpoint.
 */
export function edgePieces(mesh: EdgeMesh, view: View): EdgePiece[] {
  const p = mesh.positions;
  const at = (v: number) => view(p[3 * v]!, p[3 * v + 1]!, p[3 * v + 2]!);
  const triangles: ViewTriangle[] = [];
  for (let t = 0; t < mesh.triangles.length / 3; t++) {
    const q = [at(mesh.triangles[3 * t]!), at(mesh.triangles[3 * t + 1]!), at(mesh.triangles[3 * t + 2]!)];
    const area = (q[1]![0] - q[0]![0]) * (q[2]![1] - q[0]![1]) - (q[2]![0] - q[0]![0]) * (q[1]![1] - q[0]![1]);
    // A triangle seen edge on covers nothing.
    if (Math.abs(area) < EPSILON * EPSILON) continue;
    const us = q.map((r) => r[0]);
    const vs = q.map((r) => r[1]);
    triangles.push({ index: t, p: q, minU: Math.min(...us), maxU: Math.max(...us), minV: Math.min(...vs), maxV: Math.max(...vs), area });
  }
  const grid = triangleGrid(triangles);
  const diagonal = Math.hypot(grid.maxU - grid.minU, grid.maxV - grid.minV);
  const pieces: EdgePiece[] = [];
  featureEdges(mesh, FEATURE_ANGLE, view).forEach((edge, n) => {
    const a = at(edge.a);
    const b = at(edge.b);
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < EPSILON) return;
    const own = new Set(edge.faces);
    const count = Math.max(1, Math.min(EDGE_PIECES, Math.ceil(length / (diagonal * PIECE_FRACTION))));
    for (let i = 0; i < count; i++) {
      const point = (k: number) => a.map((c, j) => c + (b[j]! - c) * k) as [number, number, number];
      const start = point(i / count);
      const end = point((i + 1) / count);
      const mid = point((i + 0.5) / count);
      const hidden = grid.at(mid[0], mid[1]).some((t) => {
        if (own.has(t.index) || mid[0] < t.minU || mid[0] > t.maxU || mid[1] < t.minV || mid[1] > t.maxV) return false;
        const depth = depthAt(t, mid[0], mid[1]);
        return depth !== null && depth > mid[2] + EPSILON * 1000;
      });
      pieces.push({ edge: n, seg: [[start[0], start[1]], [end[0], end[1]]], hidden });
    }
  });
  return pieces;
}

/** The distance in view units within which the midpoint of a piece lies on a piece already drawn. */
const COVER_DISTANCE = EPSILON * 1000;

/** The most cells that the grid of drawn pieces has on one side. */
const GRID_SIDE = 4096;

/** The count of the tests of one pass: each test compares the midpoint of a piece with one piece already drawn. */
export interface CoverStats {
  tests: number;
}

/**
 * The pieces that stay on the drawing, in drawing order. A visible piece comes first, so a hidden piece under a visible
 * piece is dropped. A piece is dropped when its midpoint lies on a piece already kept (see onSegment). A uniform grid
 * holds the kept pieces: each piece is entered in every cell that its box, widened by the test distance, meets. The
 * midpoint of a new piece meets only the pieces of its own cell, so the pass is linear in the number of pieces for a
 * drawing with a bounded density. The result is the result of a test of the midpoint against every kept piece. The
 * counter in stats gets the number of tests.
 */
export function keepUncoveredPieces(pieces: EdgePiece[], stats?: CoverStats): EdgePiece[] {
  const ordered = [...pieces.filter((x) => !x.hidden), ...pieces.filter((x) => x.hidden)];
  if (ordered.length === 0) return [];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, total = 0, longest = 0;
  for (const { seg } of ordered) {
    const length = Math.hypot(seg[1]![0]! - seg[0]![0]!, seg[1]![1]! - seg[0]![1]!);
    total += length;
    longest = Math.max(longest, length);
    for (const [x, y] of seg) {
      minX = Math.min(minX, x!);
      maxX = Math.max(maxX, x!);
      minY = Math.min(minY, y!);
      maxY = Math.max(maxY, y!);
    }
  }
  // The widening of a box: the test distance, and the slack of the parameter along the piece.
  const widening = (length: number): number => 2 * COVER_DISTANCE + 2 * EPSILON * length;
  const side = Math.max(total / ordered.length, 4 * widening(0), (Math.max(maxX - minX, maxY - minY) + 2 * widening(longest)) / GRID_SIDE);
  const originX = minX - widening(longest);
  const originY = minY - widening(longest);
  const cellOf = (value: number, origin: number): number => Math.floor((value - origin) / side);
  const stride = GRID_SIDE + 8;
  const cells = new Map<number, EdgePiece[]>();
  const kept: EdgePiece[] = [];
  for (const piece of ordered) {
    const [[x1, y1], [x2, y2]] = piece.seg as [[number, number], [number, number]];
    const mid = [(x1 + x2) / 2, (y1 + y2) / 2];
    const near = cells.get(cellOf(mid[0]!, originX) * stride + cellOf(mid[1]!, originY));
    if (near?.some((k) => {
      if (stats !== undefined) stats.tests++;
      return onSegment(mid, k.seg);
    })) {
      continue;
    }
    kept.push(piece);
    const pad = widening(Math.hypot(x2 - x1, y2 - y1));
    for (let i = cellOf(Math.min(x1, x2) - pad, originX); i <= cellOf(Math.max(x1, x2) + pad, originX); i++) {
      for (let j = cellOf(Math.min(y1, y2) - pad, originY); j <= cellOf(Math.max(y1, y2) + pad, originY); j++) {
        const key = i * stride + j;
        const list = cells.get(key);
        if (list === undefined) cells.set(key, [piece]);
        else list.push(piece);
      }
    }
  }
  return kept;
}

/** The visible and the hidden feature edges of a mesh in one view. An edge seen end on is a point and is dropped. */
export function viewEdges(mesh: EdgeMesh, view: View): ViewEdges {
  const kept = keepUncoveredPieces(edgePieces(mesh, view));
  const collect = (hidden: boolean) => {
    const byEdge = new Map<number, number[][][]>();
    for (const piece of kept) {
      if (piece.hidden !== hidden) continue;
      const list = byEdge.get(piece.edge);
      if (list === undefined) byEdge.set(piece.edge, [piece.seg]);
      else list.push(piece.seg);
    }
    return [...byEdge.values()].flatMap((list) => joinPieces(list));
  };
  return { visible: collect(false), hidden: collect(true) };
}

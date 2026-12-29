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
const EPSILON_SQ = EPSILON * EPSILON;
/** The distance in view units within which the midpoint of a piece lies on a piece already drawn. */
const COVER_DISTANCE = EPSILON * 1000;
const COVER_DISTANCE_SQ = COVER_DISTANCE * COVER_DISTANCE;
/** The most cells that the grid of drawn pieces has on one side. */
const GRID_SIDE = 4096;

/** A feature edge: the indices of its two vertices and of the triangles that hold it. */
export interface FeatureEdge {
  a: number;
  b: number;
  faces: number[];
}

/** The unit normal of triangle t, or null for a triangle with no area. */
export function triangleNormal(mesh: EdgeMesh, t: number): [number, number, number] | null {
  const p = mesh.positions;
  const tris = mesh.triangles;
  const i = tris[3 * t]! * 3;
  const j = tris[3 * t + 1]! * 3;
  const k = tris[3 * t + 2]! * 3;
  const ux = p[j]! - p[i]!, uy = p[j + 1]! - p[i + 1]!, uz = p[j + 2]! - p[i + 2]!;
  const vx = p[k]! - p[i]!, vy = p[k + 1]! - p[i + 1]!, vz = p[k + 2]! - p[i + 2]!;
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const n = Math.sqrt(nx * nx + ny * ny + nz * nz);
  return n < EPSILON_SQ ? null : [nx / n, ny / n, nz / n];
}

/**
 * The feature edges of a mesh. With a view, the silhouette edges of that view are feature edges too, so the
 * sides of a round hole show in a view across its axis. Vertices at one position are one vertex, so a mesh that repeats a vertex for each
 * face gives the same edges as a welded mesh.
 */
export function featureEdges(mesh: EdgeMesh, angle = FEATURE_ANGLE, silhouette?: View): FeatureEdge[] {
  const p = mesh.positions;
  const tris = mesh.triangles;
  const vCount = p.length / 3;
  const tCount = tris.length / 3;
  const ids = new Map<string, number>();
  const weld = new Int32Array(vCount);
  for (let v = 0; v < vCount; v++) {
    const v3 = 3 * v;
    const key = `${Math.round(p[v3]! / EPSILON)},${Math.round(p[v3 + 1]! / EPSILON)},${Math.round(p[v3 + 2]! / EPSILON)}`;
    let id = ids.get(key);
    if (id === undefined) {
      id = v;
      ids.set(key, v);
    }
    weld[v] = id;
  }
  const stride = vCount > 0 ? vCount : 1;
  const edges = new Map<number, FeatureEdge>();
  for (let t = 0; t < tCount; t++) {
    const t3 = 3 * t;
    const w0 = weld[tris[t3]!]!;
    const w1 = weld[tris[t3 + 1]!]!;
    const w2 = weld[tris[t3 + 2]!]!;
    if (w0 !== w1) {
      const lo = w0 < w1 ? w0 : w1;
      const hi = w0 < w1 ? w1 : w0;
      const key = lo * stride + hi;
      let edge = edges.get(key);
      if (edge === undefined) {
        edge = { a: lo, b: hi, faces: [t] };
        edges.set(key, edge);
      } else {
        edge.faces.push(t);
      }
    }
    if (w1 !== w2) {
      const lo = w1 < w2 ? w1 : w2;
      const hi = w1 < w2 ? w2 : w1;
      const key = lo * stride + hi;
      let edge = edges.get(key);
      if (edge === undefined) {
        edge = { a: lo, b: hi, faces: [t] };
        edges.set(key, edge);
      } else {
        edge.faces.push(t);
      }
    }
    if (w2 !== w0) {
      const lo = w2 < w0 ? w2 : w0;
      const hi = w2 < w0 ? w0 : w2;
      const key = lo * stride + hi;
      let edge = edges.get(key);
      if (edge === undefined) {
        edge = { a: lo, b: hi, faces: [t] };
        edges.set(key, edge);
      } else {
        edge.faces.push(t);
      }
    }
  }

  // Precompute triangle unit normals once in a flat typed array (0 = uncomputed, 1 = valid, 2 = degenerate).
  const normals = new Float64Array(tCount * 3);
  const normState = new Uint8Array(tCount);
  const ensureNormal = (t: number): boolean => {
    const st = normState[t]!;
    if (st !== 0) return st === 1;
    const t3 = 3 * t;
    const i = tris[t3]! * 3;
    const j = tris[t3 + 1]! * 3;
    const k = tris[t3 + 2]! * 3;
    const ux = p[j]! - p[i]!, uy = p[j + 1]! - p[i + 1]!, uz = p[j + 2]! - p[i + 2]!;
    const vx = p[k]! - p[i]!, vy = p[k + 1]! - p[i + 1]!, vz = p[k + 2]! - p[i + 2]!;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const n = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (n < EPSILON_SQ) {
      normState[t] = 2;
      return false;
    }
    normals[t3] = nx / n;
    normals[t3 + 1] = ny / n;
    normals[t3 + 2] = nz / n;
    normState[t] = 1;
    return true;
  };

  const limit = Math.cos((angle * Math.PI) / 180);
  const silKind = silhouette === undefined ? 0 : silhouette === VIEWS.top ? 1 : silhouette === VIEWS.front ? 2 : silhouette === VIEWS.right ? 3 : 4;
  const out: FeatureEdge[] = [];
  for (const edge of edges.values()) {
    if (edge.faces.length !== 2) {
      out.push(edge);
      continue;
    }
    const f0 = edge.faces[0]!;
    const f1 = edge.faces[1]!;
    if (!ensureNormal(f0) || !ensureNormal(f1)) continue;
    const o1 = 3 * f0;
    const o2 = 3 * f1;
    const n1x = normals[o1]!, n1y = normals[o1 + 1]!, n1z = normals[o1 + 2]!;
    const n2x = normals[o2]!, n2y = normals[o2 + 1]!, n2z = normals[o2 + 2]!;
    if (n1x * n2x + n1y * n2y + n1z * n2z < limit) {
      out.push(edge);
      continue;
    }
    if (silKind === 0) continue;
    let d1: number;
    let d2: number;
    if (silKind === 1) {
      d1 = n1z;
      d2 = n2z;
    } else if (silKind === 2) {
      d1 = -n1y;
      d2 = -n2y;
    } else if (silKind === 3) {
      d1 = n1x;
      d2 = n2x;
    } else {
      d1 = silhouette!(n1x, n1y, n1z)[2];
      d2 = silhouette!(n2x, n2y, n2z)[2];
    }
    if (d1 * d2 < 0) out.push(edge);
  }
  return out;
}

/** A triangle in view coordinates, stored flat for fast depth queries and maxZ pruning. */
interface ViewTriangle {
  index: number;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  cx: number;
  cy: number;
  cz: number;
  minU: number;
  maxU: number;
  minV: number;
  maxV: number;
  maxZ: number;
  area: number;
}

/** A uniform grid over the view: each cell lists the triangles whose bounding box meets the cell, lazily sorted by maxZ descending. */
function triangleGrid(triangles: ViewTriangle[]) {
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  const count = triangles.length;
  for (let i = 0; i < count; i++) {
    const t = triangles[i]!;
    if (t.minU < minU) minU = t.minU;
    if (t.maxU > maxU) maxU = t.maxU;
    if (t.minV < minV) minV = t.minV;
    if (t.maxV > maxV) maxV = t.maxV;
    const tMinZ = t.az < t.bz ? (t.az < t.cz ? t.az : t.cz) : (t.bz < t.cz ? t.bz : t.cz);
    if (tMinZ < minZ) minZ = tMinZ;
    if (t.maxZ > maxZ) maxZ = t.maxZ;
  }
  if (count === 0) minU = maxU = minV = maxV = minZ = maxZ = 0;
  const side = Math.max(1, Math.ceil(Math.sqrt(count)));
  const du = (maxU - minU) / side || 1;
  const dv = (maxV - minV) / side || 1;
  const maxIdx = side - 1;
  const totalCells = side * side;
  const cells: ViewTriangle[][] = new Array(totalCells);
  for (let i = 0; i < totalCells; i++) cells[i] = [];
  const sorted = new Uint8Array(totalCells);
  for (let k = 0; k < count; k++) {
    const t = triangles[k]!;
    let i0 = Math.floor((t.minU - minU) / du);
    let i1 = Math.floor((t.maxU - minU) / du);
    let j0 = Math.floor((t.minV - minV) / dv);
    let j1 = Math.floor((t.maxV - minV) / dv);
    if (i0 < 0) i0 = 0; else if (i0 > maxIdx) i0 = maxIdx;
    if (i1 < 0) i1 = 0; else if (i1 > maxIdx) i1 = maxIdx;
    if (j0 < 0) j0 = 0; else if (j0 > maxIdx) j0 = maxIdx;
    if (j1 < 0) j1 = 0; else if (j1 > maxIdx) j1 = maxIdx;
    for (let i = i0; i <= i1; i++) {
      const row = i * side;
      for (let j = j0; j <= j1; j++) cells[row + j]!.push(t);
    }
  }
  const zSlack = 1e-6 * (maxZ - minZ);
  return {
    minU,
    maxU,
    minV,
    maxV,
    zSlack,
    at(u: number, v: number): ViewTriangle[] {
      let i = Math.floor((u - minU) / du);
      let j = Math.floor((v - minV) / dv);
      if (i < 0) i = 0; else if (i > maxIdx) i = maxIdx;
      if (j < 0) j = 0; else if (j > maxIdx) j = maxIdx;
      const idx = i * side + j;
      const list = cells[idx]!;
      if (sorted[idx] === 0) {
        sorted[idx] = 1;
        if (list.length > 1) list.sort((a, b) => b.maxZ - a.maxZ);
      }
      return list;
    },
  };
}

/** True when point q lies on segment s, within EPSILON. */
export function onSegment(q: number[], s: number[][]): boolean {
  const p0 = s[0]!;
  const p1 = s[1]!;
  const x1 = p0[0]!, y1 = p0[1]!;
  const dx = p1[0]! - x1, dy = p1[1]! - y1;
  const qx = q[0]!, qy = q[1]!;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) {
    const ex = qx - x1, ey = qy - y1;
    return ex * ex + ey * ey < EPSILON_SQ;
  }
  const k = ((qx - x1) * dx + (qy - y1) * dy) / len2;
  if (k < -EPSILON || k > 1 + EPSILON) return false;
  const ex = qx - (x1 + k * dx), ey = qy - (y1 + k * dy);
  return ex * ex + ey * ey < COVER_DISTANCE_SQ;
}

/** Joins the pieces of one edge that follow one another into one segment. */
function joinPieces(pieces: number[][][]): number[][][] {
  const out: number[][][] = [];
  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i]!;
    const last = out[out.length - 1];
    if (last !== undefined) {
      const dx = last[1]![0]! - piece[0]![0]!;
      const dy = last[1]![1]! - piece[0]![1]!;
      if (dx * dx + dy * dy < EPSILON_SQ) {
        last[1] = piece[1]!;
        continue;
      }
    }
    out.push([piece[0]!, piece[1]!]);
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
  const tris = mesh.triangles;
  const tCount = tris.length / 3;
  const viewKind = view === VIEWS.top ? 1 : view === VIEWS.front ? 2 : view === VIEWS.right ? 3 : 0;
  const triangles: ViewTriangle[] = [];
  for (let t = 0; t < tCount; t++) {
    const t3 = 3 * t;
    const i0 = tris[t3]! * 3;
    const i1 = tris[t3 + 1]! * 3;
    const i2 = tris[t3 + 2]! * 3;
    let ax: number, ay: number, az: number;
    let bx: number, by: number, bz: number;
    let cx: number, cy: number, cz: number;
    if (viewKind === 1) {
      ax = p[i0]!; ay = p[i0 + 1]!; az = p[i0 + 2]!;
      bx = p[i1]!; by = p[i1 + 1]!; bz = p[i1 + 2]!;
      cx = p[i2]!; cy = p[i2 + 1]!; cz = p[i2 + 2]!;
    } else if (viewKind === 2) {
      ax = p[i0]!; ay = p[i0 + 2]!; az = -p[i0 + 1]!;
      bx = p[i1]!; by = p[i1 + 2]!; bz = -p[i1 + 1]!;
      cx = p[i2]!; cy = p[i2 + 2]!; cz = -p[i2 + 1]!;
    } else if (viewKind === 3) {
      ax = p[i0 + 1]!; ay = p[i0 + 2]!; az = p[i0]!;
      bx = p[i1 + 1]!; by = p[i1 + 2]!; bz = p[i1]!;
      cx = p[i2 + 1]!; cy = p[i2 + 2]!; cz = p[i2]!;
    } else {
      const qa = view(p[i0]!, p[i0 + 1]!, p[i0 + 2]!);
      const qb = view(p[i1]!, p[i1 + 1]!, p[i1 + 2]!);
      const qc = view(p[i2]!, p[i2 + 1]!, p[i2 + 2]!);
      ax = qa[0]; ay = qa[1]; az = qa[2];
      bx = qb[0]; by = qb[1]; bz = qb[2];
      cx = qc[0]; cy = qc[1]; cz = qc[2];
    }
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    // A triangle seen edge on covers nothing.
    if (Math.abs(area) < EPSILON_SQ) continue;
    const minU = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx);
    const maxU = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx);
    const minV = ay < by ? (ay < cy ? ay : cy) : (by < cy ? by : cy);
    const maxV = ay > by ? (ay > cy ? ay : cy) : (by > cy ? by : cy);
    const maxZ = az > bz ? (az > cz ? az : cz) : (bz > cz ? bz : cz);
    triangles.push({ index: t, ax, ay, az, bx, by, bz, cx, cy, cz, minU, maxU, minV, maxV, maxZ, area });
  }
  const grid = triangleGrid(triangles);
  const zSlack = grid.zSlack;
  const diagonal = Math.hypot(grid.maxU - grid.minU, grid.maxV - grid.minV);
  const pieceStep = diagonal * PIECE_FRACTION;
  const pieces: EdgePiece[] = [];
  const fEdges = featureEdges(mesh, FEATURE_ANGLE, view);
  const depthBias = EPSILON * 1000;
  const baryTol = -1e-9;

  for (let n = 0; n < fEdges.length; n++) {
    const edge = fEdges[n]!;
    const ia = edge.a * 3;
    const ib = edge.b * 3;
    let ax: number, ay: number, az: number;
    let bx: number, by: number, bz: number;
    if (viewKind === 1) {
      ax = p[ia]!; ay = p[ia + 1]!; az = p[ia + 2]!;
      bx = p[ib]!; by = p[ib + 1]!; bz = p[ib + 2]!;
    } else if (viewKind === 2) {
      ax = p[ia]!; ay = p[ia + 2]!; az = -p[ia + 1]!;
      bx = p[ib]!; by = p[ib + 2]!; bz = -p[ib + 1]!;
    } else if (viewKind === 3) {
      ax = p[ia + 1]!; ay = p[ia + 2]!; az = p[ia]!;
      bx = p[ib + 1]!; by = p[ib + 2]!; bz = p[ib]!;
    } else {
      const qa = view(p[ia]!, p[ia + 1]!, p[ia + 2]!);
      const qb = view(p[ib]!, p[ib + 1]!, p[ib + 2]!);
      ax = qa[0]; ay = qa[1]; az = qa[2];
      bx = qb[0]; by = qb[1]; bz = qb[2];
    }
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const length = Math.hypot(dx, dy);
    if (length < EPSILON) continue;
    const faces = edge.faces;
    const ownSet = faces.length > 2 ? new Set(faces) : null;
    const f0 = faces.length > 0 ? faces[0]! : -1;
    const f1 = faces.length > 1 ? faces[1]! : -1;
    const count = Math.max(1, Math.min(EDGE_PIECES, Math.ceil(length / pieceStep)));
    for (let i = 0; i < count; i++) {
      const k0 = i / count;
      const k1 = (i + 1) / count;
      const km = (i + 0.5) / count;
      const mu = ax + dx * km;
      const mv = ay + dy * km;
      const threshold = az + dz * km + depthBias;
      const cellTris = grid.at(mu, mv);
      let hidden = false;
      for (let j = 0; j < cellTris.length; j++) {
        const t = cellTris[j]!;
        if (t.maxZ + zSlack <= threshold) break;
        if (mu < t.minU || mu > t.maxU || mv < t.minV || mv > t.maxV) continue;
        if (ownSet !== null ? ownSet.has(t.index) : (t.index === f0 || t.index === f1)) continue;
        const w1 = ((t.bx - mu) * (t.cy - mv) - (t.cx - mu) * (t.by - mv)) / t.area;
        if (w1 < baryTol) continue;
        const w2 = ((t.cx - mu) * (t.ay - mv) - (t.ax - mu) * (t.cy - mv)) / t.area;
        if (w2 < baryTol) continue;
        const w3 = 1 - w1 - w2;
        if (w3 < baryTol) continue;
        if (w1 * t.az + w2 * t.bz + w3 * t.cz > threshold) {
          hidden = true;
          break;
        }
      }
      pieces.push({
        edge: n,
        seg: [[ax + dx * k0, ay + dy * k0], [ax + dx * k1, ay + dy * k1]],
        hidden,
      });
    }
  }
  return pieces;
}

/** The count of the tests of one pass: each test compares the midpoint of a piece with one piece already drawn. */
export interface CoverStats {
  tests: number;
}

/** Kept segment fields unpacked for fast inline `onSegment` tests in `keepUncoveredPieces`. */
interface KeptSeg {
  x1: number;
  y1: number;
  dx: number;
  dy: number;
  len2: number;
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
  const n = pieces.length;
  if (n === 0) return [];
  const ordered = new Array<EdgePiece>(n);
  let outIdx = 0;
  for (let i = 0; i < n; i++) if (!pieces[i]!.hidden) ordered[outIdx++] = pieces[i]!;
  for (let i = 0; i < n; i++) if (pieces[i]!.hidden) ordered[outIdx++] = pieces[i]!;

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, total = 0, longest = 0;
  for (let i = 0; i < n; i++) {
    const seg = ordered[i]!.seg;
    const p0 = seg[0]!, p1 = seg[1]!;
    const x1 = p0[0]!, y1 = p0[1]!;
    const x2 = p1[0]!, y2 = p1[1]!;
    const length = Math.hypot(x2 - x1, y2 - y1);
    total += length;
    if (length > longest) longest = length;
    if (x1 < minX) minX = x1;
    if (x1 > maxX) maxX = x1;
    if (x2 < minX) minX = x2;
    if (x2 > maxX) maxX = x2;
    if (y1 < minY) minY = y1;
    if (y1 > maxY) maxY = y1;
    if (y2 < minY) minY = y2;
    if (y2 > maxY) maxY = y2;
  }
  const baseWiden = 2 * COVER_DISTANCE;
  const maxWiden = baseWiden + 2 * EPSILON * longest;
  const side = Math.max(total / n, 4 * baseWiden, (Math.max(maxX - minX, maxY - minY) + 2 * maxWiden) / GRID_SIDE);
  const originX = minX - maxWiden;
  const originY = minY - maxWiden;
  const stride = GRID_SIDE + 8;
  const cells = new Map<number, KeptSeg[]>();
  const kept: EdgePiece[] = [];
  const hasStats = stats !== undefined;

  for (let pIdx = 0; pIdx < n; pIdx++) {
    const piece = ordered[pIdx]!;
    const seg = piece.seg;
    const p0 = seg[0]!, p1 = seg[1]!;
    const x1 = p0[0]!, y1 = p0[1]!;
    const x2 = p1[0]!, y2 = p1[1]!;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const near = cells.get(Math.floor((mx - originX) / side) * stride + Math.floor((my - originY) / side));
    if (near !== undefined) {
      let covered = false;
      for (let j = 0; j < near.length; j++) {
        if (hasStats) stats!.tests++;
        const s = near[j]!;
        if (s.len2 === 0) {
          const ex = mx - s.x1, ey = my - s.y1;
          if (ex * ex + ey * ey < EPSILON_SQ) {
            covered = true;
            break;
          }
        } else {
          const k = ((mx - s.x1) * s.dx + (my - s.y1) * s.dy) / s.len2;
          if (k >= -EPSILON && k <= 1 + EPSILON) {
            const ex = mx - (s.x1 + k * s.dx);
            const ey = my - (s.y1 + k * s.dy);
            if (ex * ex + ey * ey < COVER_DISTANCE_SQ) {
              covered = true;
              break;
            }
          }
        }
      }
      if (covered) continue;
    }
    kept.push(piece);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    const entry: KeptSeg = { x1, y1, dx, dy, len2 };
    const pad = baseWiden + 2 * EPSILON * Math.sqrt(len2);
    const loX = x1 < x2 ? x1 : x2;
    const hiX = x1 > x2 ? x1 : x2;
    const loY = y1 < y2 ? y1 : y2;
    const hiY = y1 > y2 ? y1 : y2;
    const i0 = Math.floor((loX - pad - originX) / side);
    const i1 = Math.floor((hiX + pad - originX) / side);
    const j0 = Math.floor((loY - pad - originY) / side);
    const j1 = Math.floor((hiY + pad - originY) / side);
    for (let i = i0; i <= i1; i++) {
      const row = i * stride;
      for (let j = j0; j <= j1; j++) {
        const key = row + j;
        const list = cells.get(key);
        if (list === undefined) cells.set(key, [entry]);
        else list.push(entry);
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

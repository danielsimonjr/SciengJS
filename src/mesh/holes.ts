/**
 * The round holes of a triangle mesh whose axis is the X, the Y or the Z axis. A hole is a closed ring of wall
 * triangles that are parallel to the axis, with their vertices on one circle and their normals toward the axis.
 * A hole is through when no triangle closes either end of the ring, and blind when one end has a floor. A hole
 * with its axis off the three axes, a square pocket and a pin are not holes.
 */
import type { EdgeMesh } from "./edges.ts";

/** One round hole. The centre holds the two coordinates across the axis: Y and Z for axis 0, X and Z for axis 1, X and Y for axis 2. */
export interface Hole {
  axis: 0 | 1 | 2;
  centre: [number, number];
  /** The diameter in millimetres, rounded to two decimals. */
  diameter: number;
  through: boolean;
  /** The length of the wall along the axis, from the floor or one opening to the other opening, rounded to two decimals. */
  depth: number;
}

/** A wall triangle has a normal with a component along the axis below this value. */
const WALL_NORMAL = 1e-3;

/** The largest deviation of a vertex from the fitted circle, as a fraction of the radius, and the smallest ring. */
const CIRCLE_TOLERANCE = 0.01;
const MIN_RING_VERTICES = 6;

/**
 * The largest angle between two neighbouring vertices of a closed ring, in radians: the gap of an octagon. A ring with a
 * larger gap is an arc or a polygon of fewer than 8 sides, such as the 4 corners of a square pocket.
 */
const MAX_RING_GAP = Math.PI / 4 + 1e-6;

/** Positions that are closer than this share a vertex. */
const WELD = 1e-4;

/** A fraction of the radius: a triangle of the face around an opening lies outside the circle, a triangle of a floor inside it. */
const FLOOR_FRACTION = 0.999;

const round2 = (value: number): number => Number(value.toFixed(2));

/** The (u, v) axes of the plane across each axis. */
const ACROSS: Record<number, [number, number]> = { 0: [1, 2], 1: [0, 2], 2: [0, 1] };

/** The union-find root of a vertex. */
function find(parent: Int32Array, i: number): number {
  while (parent[i] !== i) {
    parent[i] = parent[parent[i]!]!;
    i = parent[i]!;
  }
  return i;
}

/** Welds the vertices by position: the weld index of each vertex of the mesh and the welded count. */
function weld(positions: ArrayLike<number>): { ids: Int32Array; count: number } {
  const vCount = positions.length / 3;
  const seen = new Map<string, number>();
  const ids = new Int32Array(vCount);
  const invWeld = 1 / WELD;
  for (let v = 0; v < vCount; v++) {
    const v3 = v * 3;
    const key = `${Math.round(positions[v3]! * invWeld)},${Math.round(positions[v3 + 1]! * invWeld)},${Math.round(positions[v3 + 2]! * invWeld)}`;
    let id = seen.get(key);
    if (id === undefined) {
      id = seen.size;
      seen.set(key, id);
    }
    ids[v] = id;
  }
  return { ids, count: seen.size };
}

/** Precomputed per-mesh geometry tables shared across the three axis passes of `findHoles`. */
interface HoleIndex {
  normals: Float64Array;
  valid: Uint8Array;
  ids: Int32Array;
  weldedCount: number;
  /** CSR adjacency from welded vertex ID to incident triangle indices. */
  vertHead: Int32Array;
  vertTris: Int32Array;
}

/** Builds unit normals and CSR vertex-to-triangle adjacency once for all three axis passes. */
function buildHoleIndex(mesh: EdgeMesh): HoleIndex {
  const pos = mesh.positions;
  const tris = mesh.triangles;
  const triCount = tris.length / 3;
  const { ids, count: weldedCount } = weld(pos);
  const normals = new Float64Array(triCount * 3);
  const valid = new Uint8Array(triCount);
  const counts = new Int32Array(weldedCount + 1);

  for (let t = 0; t < triCount; t++) {
    const t3 = t * 3;
    const v0 = tris[t3]!;
    const v1 = tris[t3 + 1]!;
    const v2 = tris[t3 + 2]!;
    const w0 = ids[v0]!;
    const w1 = ids[v1]!;
    const w2 = ids[v2]!;
    counts[w0 + 1]!++;
    if (w1 !== w0) counts[w1 + 1]!++;
    if (w2 !== w0 && w2 !== w1) counts[w2 + 1]!++;

    const a = v0 * 3;
    const b = v1 * 3;
    const c = v2 * 3;
    const e1x = pos[b]! - pos[a]!, e1y = pos[b + 1]! - pos[a + 1]!, e1z = pos[b + 2]! - pos[a + 2]!;
    const e2x = pos[c]! - pos[a]!, e2y = pos[c + 1]! - pos[a + 1]!, e2z = pos[c + 2]! - pos[a + 2]!;
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    const length = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (length >= 1e-12) {
      normals[t3] = nx / length;
      normals[t3 + 1] = ny / length;
      normals[t3 + 2] = nz / length;
      valid[t] = 1;
    }
  }

  for (let i = 0; i < weldedCount; i++) counts[i + 1]! += counts[i]!;
  const vertHead = counts.slice();
  const vertTris = new Int32Array(counts[weldedCount]!);
  for (let t = 0; t < triCount; t++) {
    const t3 = t * 3;
    const w0 = ids[tris[t3]!]!;
    const w1 = ids[tris[t3 + 1]!]!;
    const w2 = ids[tris[t3 + 2]!]!;
    vertTris[counts[w0]!++] = t;
    if (w1 !== w0) vertTris[counts[w1]!++] = t;
    if (w2 !== w0 && w2 !== w1) vertTris[counts[w2]!++] = t;
  }
  return { normals, valid, ids, weldedCount, vertHead, vertTris };
}

/** The round holes of the mesh along the axis, as holes. */
function holesAlong(
  mesh: EdgeMesh,
  axis: 0 | 1 | 2,
  idx: HoleIndex,
  parent: Int32Array,
  wallStamp: Int32Array,
  ringStamp: Int32Array,
  stampRef: { value: number },
): Hole[] {
  const [u, v] = ACROSS[axis]!;
  const pos = mesh.positions;
  const tris = mesh.triangles;
  const triangleCount = tris.length / 3;
  const { normals, valid, ids, weldedCount, vertHead, vertTris } = idx;

  // The wall triangles, and the components of the wall triangles that share a vertex.
  const walls: number[] = [];
  for (let t = 0; t < triangleCount; t++) {
    if (valid[t] === 1 && Math.abs(normals[t * 3 + axis]!) < WALL_NORMAL) walls.push(t);
  }
  if (walls.length === 0) return [];
  for (let i = 0; i < weldedCount; i++) parent[i] = i;
  for (let wi = 0; wi < walls.length; wi++) {
    const t3 = walls[wi]! * 3;
    const r0 = find(parent, ids[tris[t3]!]!);
    parent[find(parent, ids[tris[t3 + 1]!]!)] = r0;
    parent[find(parent, ids[tris[t3 + 2]!]!)] = r0;
  }
  const components = new Map<number, number[]>();
  for (let wi = 0; wi < walls.length; wi++) {
    const t = walls[wi]!;
    const root = find(parent, ids[tris[t * 3]!]!);
    let comp = components.get(root);
    if (comp === undefined) {
      comp = [t];
      components.set(root, comp);
    } else {
      comp.push(t);
    }
  }

  const endTol = WELD * 10;
  const holes: Hole[] = [];
  for (const triangles of components.values()) {
    const vertices = new Map<number, number>();
    for (let ti = 0; ti < triangles.length; ti++) {
      const t3 = triangles[ti]! * 3;
      const v0 = tris[t3]!;
      const v1 = tris[t3 + 1]!;
      const v2 = tris[t3 + 2]!;
      vertices.set(ids[v0]!, v0);
      vertices.set(ids[v1]!, v1);
      vertices.set(ids[v2]!, v2);
    }
    if (vertices.size < MIN_RING_VERTICES) continue;

    // The circle: the centre of the box of the points across the axis, and the mean distance as the radius.
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    let lo = Infinity, hi = -Infinity;
    const pCount = vertices.size;
    const points = new Int32Array(pCount);
    const ringIds = new Int32Array(pCount);
    let pi = 0;
    for (const [wid, vert] of vertices) {
      ringIds[pi] = wid;
      points[pi] = vert;
      pi++;
      const pu = pos[vert * 3 + u]!;
      const pv = pos[vert * 3 + v]!;
      const pa = pos[vert * 3 + axis]!;
      if (pu < minU) minU = pu;
      if (pu > maxU) maxU = pu;
      if (pv < minV) minV = pv;
      if (pv > maxV) maxV = pv;
      if (pa < lo) lo = pa;
      if (pa > hi) hi = pa;
    }
    const cu = (minU + maxU) * 0.5;
    const cv = (minV + maxV) * 0.5;
    const distances = new Float64Array(pCount);
    let distSum = 0;
    for (let i = 0; i < pCount; i++) {
      const vert = points[i]!;
      const d = Math.hypot(pos[vert * 3 + u]! - cu, pos[vert * 3 + v]! - cv);
      distances[i] = d;
      distSum += d;
    }
    const radius = distSum / pCount;
    if (radius <= 0) continue;
    const radTol = CIRCLE_TOLERANCE * radius + WELD;
    let circular = true;
    for (let i = 0; i < pCount; i++) {
      if (Math.abs(distances[i]! - radius) > radTol) {
        circular = false;
        break;
      }
    }
    if (!circular) continue;

    // The ring is closed: no gap between neighbouring angles of more than MAX_RING_GAP.
    const angles = new Float64Array(pCount);
    for (let i = 0; i < pCount; i++) {
      const vert = points[i]!;
      angles[i] = Math.atan2(pos[vert * 3 + v]! - cv, pos[vert * 3 + u]! - cu);
    }
    angles.sort();
    let gap = angles[0]! + 2 * Math.PI - angles[pCount - 1]!;
    for (let i = 1; i < pCount; i++) {
      const g = angles[i]! - angles[i - 1]!;
      if (g > gap) gap = g;
    }
    if (gap > MAX_RING_GAP) continue;

    // A hole: every wall normal points toward the axis. A pin has normals that point away.
    let towardAxis = true;
    for (let ti = 0; ti < triangles.length; ti++) {
      const t = triangles[ti]!;
      const t3 = t * 3;
      const v0 = tris[t3]! * 3;
      const v1 = tris[t3 + 1]! * 3;
      const v2 = tris[t3 + 2]! * 3;
      const tu = (pos[v0 + u]! + pos[v1 + u]! + pos[v2 + u]!) / 3;
      const tv = (pos[v0 + v]! + pos[v1 + v]! + pos[v2 + v]!) / 3;
      if (normals[t3 + u]! * (cu - tu) + normals[t3 + v]! * (cv - tv) <= 0) {
        towardAxis = false;
        break;
      }
    }
    if (!towardAxis) continue;

    // The ends. An end has a floor when a non-wall triangle incident to the ring touches the end and lies inside the circle.
    const stamp = ++stampRef.value;
    for (let ti = 0; ti < triangles.length; ti++) wallStamp[triangles[ti]!] = stamp;
    for (let i = 0; i < pCount; i++) ringStamp[ringIds[i]!] = stamp;
    const floorRadius = radius * FLOOR_FRACTION;
    let floors = 0;
    for (let eIdx = 0; eIdx < 2; eIdx++) {
      const end = eIdx === 0 ? lo : hi;
      let floor = false;
      for (let i = 0; i < pCount && !floor; i++) {
        const wid = ringIds[i]!;
        const start = vertHead[wid]!;
        const stop = vertHead[wid + 1]!;
        for (let k = start; k < stop; k++) {
          const t = vertTris[k]!;
          if (wallStamp[t] === stamp) continue;
          const t3 = t * 3;
          const v0 = tris[t3]!;
          const v1 = tris[t3 + 1]!;
          const v2 = tris[t3 + 2]!;
          const touches =
            (ringStamp[ids[v0]!] === stamp && Math.abs(pos[v0 * 3 + axis]! - end) < endTol) ||
            (ringStamp[ids[v1]!] === stamp && Math.abs(pos[v1 * 3 + axis]! - end) < endTol) ||
            (ringStamp[ids[v2]!] === stamp && Math.abs(pos[v2 * 3 + axis]! - end) < endTol);
          if (!touches) continue;
          const tu = (pos[v0 * 3 + u]! + pos[v1 * 3 + u]! + pos[v2 * 3 + u]!) / 3;
          const tv = (pos[v0 * 3 + v]! + pos[v1 * 3 + v]! + pos[v2 * 3 + v]!) / 3;
          if (Math.hypot(tu - cu, tv - cv) < floorRadius) {
            floor = true;
            break;
          }
        }
      }
      if (floor) floors++;
    }
    if (floors === 2) continue; // a closed cavity, not a hole
    holes.push({ axis, centre: [cu, cv], diameter: round2(2 * radius), through: floors === 0, depth: round2(hi - lo) });
  }
  return holes;
}

/** The round holes of the mesh whose axis is the X, the Y or the Z axis, ordered by axis, then by position. */
export function findHoles(mesh: EdgeMesh): Hole[] {
  const idx = buildHoleIndex(mesh);
  const parent = new Int32Array(idx.weldedCount);
  const wallStamp = new Int32Array(mesh.triangles.length / 3);
  const ringStamp = new Int32Array(idx.weldedCount);
  const stampRef = { value: 0 };
  const holes = [
    ...holesAlong(mesh, 0, idx, parent, wallStamp, ringStamp, stampRef),
    ...holesAlong(mesh, 1, idx, parent, wallStamp, ringStamp, stampRef),
    ...holesAlong(mesh, 2, idx, parent, wallStamp, ringStamp, stampRef),
  ];
  return holes.sort((a, b) => a.axis - b.axis || a.centre[1] - b.centre[1] || a.centre[0] - b.centre[0]);
}

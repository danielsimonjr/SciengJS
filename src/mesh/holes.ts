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
function find(parent: number[], i: number): number {
  while (parent[i] !== i) {
    parent[i] = parent[parent[i]!]!;
    i = parent[i]!;
  }
  return i;
}

/** Welds the vertices by position: the weld index of each vertex of the mesh. */
function weld(positions: ArrayLike<number>): number[] {
  const seen = new Map<string, number>();
  const ids: number[] = [];
  for (let v = 0; v < positions.length / 3; v++) {
    const key = [0, 1, 2].map((c) => Math.round(positions[v * 3 + c]! / WELD)).join(",");
    if (!seen.has(key)) seen.set(key, seen.size);
    ids.push(seen.get(key)!);
  }
  return ids;
}

/** The unit normal of triangle t, from its vertex order, or null for a triangle with no area. */
function normalOf(mesh: EdgeMesh, t: number): number[] | null {
  const p = (k: number): number[] => [0, 1, 2].map((c) => mesh.positions[mesh.triangles[t * 3 + k]! * 3 + c]!);
  const [a, b, c] = [p(0), p(1), p(2)] as [number[], number[], number[]];
  const e1 = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
  const e2 = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!];
  const n = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
  const length = Math.hypot(n[0]!, n[1]!, n[2]!);
  return length < 1e-12 ? null : n.map((x) => x / length);
}

/** The round holes of the mesh along the axis, as holes. */
function holesAlong(mesh: EdgeMesh, axis: 0 | 1 | 2, ids: number[]): Hole[] {
  const [u, v] = ACROSS[axis]!;
  const triangleCount = mesh.triangles.length / 3;
  const vertexAt = (t: number, k: number): number => mesh.triangles[t * 3 + k]!;
  const coordinate = (vertex: number, c: number): number => mesh.positions[vertex * 3 + c]!;
  /** The centroid of triangle t across the axis. */
  const centroidOf = (t: number): [number, number] => {
    let cu = 0;
    let cv = 0;
    for (let k = 0; k < 3; k++) {
      cu += coordinate(vertexAt(t, k), u) / 3;
      cv += coordinate(vertexAt(t, k), v) / 3;
    }
    return [cu, cv];
  };

  // The wall triangles, and the components of the wall triangles that share a vertex.
  const walls: number[] = [];
  const normals = new Map<number, number[]>();
  for (let t = 0; t < triangleCount; t++) {
    const n = normalOf(mesh, t);
    if (n && Math.abs(n[axis]!) < WALL_NORMAL) {
      walls.push(t);
      normals.set(t, n);
    }
  }
  const parent = ids.map((_, i) => i);
  for (const t of walls) {
    for (let k = 1; k < 3; k++) parent[find(parent, ids[vertexAt(t, k)]!)] = find(parent, ids[vertexAt(t, 0)]!);
  }
  const components = new Map<number, number[]>();
  for (const t of walls) {
    const root = find(parent, ids[vertexAt(t, 0)]!);
    (components.get(root) ?? components.set(root, []).get(root)!).push(t);
  }

  const holes: Hole[] = [];
  for (const triangles of components.values()) {
    const vertices = new Map<number, number>();
    for (const t of triangles) for (let k = 0; k < 3; k++) vertices.set(ids[vertexAt(t, k)]!, vertexAt(t, k));
    if (vertices.size < MIN_RING_VERTICES) continue;
    const points = [...vertices.values()];

    // The circle: the centre of the box of the points across the axis, and the mean distance as the radius.
    const us = points.map((p) => coordinate(p, u));
    const vs = points.map((p) => coordinate(p, v));
    const cu = (Math.min(...us) + Math.max(...us)) / 2;
    const cv = (Math.min(...vs) + Math.max(...vs)) / 2;
    const distances = points.map((_, i) => Math.hypot(us[i]! - cu, vs[i]! - cv));
    const radius = distances.reduce((a, b) => a + b, 0) / distances.length;
    if (radius <= 0 || distances.some((d) => Math.abs(d - radius) > CIRCLE_TOLERANCE * radius + WELD)) continue;

    // The ring is closed: no gap between neighbouring angles of more than MAX_RING_GAP.
    const angles = points.map((_, i) => Math.atan2(vs[i]! - cv, us[i]! - cu)).sort((a, b) => a - b);
    let gap = angles[0]! + 2 * Math.PI - angles[angles.length - 1]!;
    for (let i = 1; i < angles.length; i++) gap = Math.max(gap, angles[i]! - angles[i - 1]!);
    if (gap > MAX_RING_GAP) continue;

    // A hole: every wall normal points toward the axis. A pin has normals that point away.
    const towardAxis = triangles.every((t) => {
      const n = normals.get(t)!;
      const [tu, tv] = centroidOf(t);
      return n[u]! * (cu - tu) + n[v]! * (cv - tv) > 0;
    });
    if (!towardAxis) continue;

    // The ends. An end has a floor when a triangle that is not part of the wall touches the end ring and lies inside the circle.
    const along = points.map((p) => coordinate(p, axis));
    const lo = Math.min(...along);
    const hi = Math.max(...along);
    const ring = new Set(points.map((p) => ids[p]!));
    const wall = new Set(triangles);
    let floors = 0;
    for (const end of [lo, hi]) {
      let floor = false;
      for (let t = 0; t < triangleCount && !floor; t++) {
        if (wall.has(t)) continue;
        const touches = [0, 1, 2].some((k) => ring.has(ids[vertexAt(t, k)]!) && Math.abs(coordinate(vertexAt(t, k), axis) - end) < WELD * 10);
        if (!touches) continue;
        const [tu, tv] = centroidOf(t);
        floor = Math.hypot(tu - cu, tv - cv) < radius * FLOOR_FRACTION;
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
  const ids = weld(mesh.positions);
  const holes = ([0, 1, 2] as const).flatMap((axis) => holesAlong(mesh, axis, ids));
  return holes.sort((a, b) => a.axis - b.axis || a.centre[1] - b.centre[1] || a.centre[0] - b.centre[0]);
}

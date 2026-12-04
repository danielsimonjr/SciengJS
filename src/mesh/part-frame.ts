import type { EdgeMesh } from "./edges.ts";

/**
 * The frame of a part: three orthogonal unit axes, one row each. The wall check and the gap check cut the sections
 * along these axes, so that the verdict does not depend on how the part is turned.
 */
export type PartAxes = [number[], number[], number[]];

/** The largest angle in radians between two normals of one flat face. Float32 noise is about 1e-6; the facets of a 1024-gon are 6e-3 apart. */
export const FACE_TOLERANCE = 1e-3;

/** Two neighbor triangles that meet at less than this angle (in radians, 30 degrees) are facets of one curved face. */
const CURVED_ANGLE = Math.PI / 6;

/** The world axes. */
export const PART_WORLD: PartAxes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const WORLD = PART_WORLD;

const dot = (a: number[], b: number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross = (a: number[], b: number[]): number[] => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const unit = (a: number[]): number[] => {
  const n = Math.hypot(a[0]!, a[1]!, a[2]!);
  return a.map((c) => c / n);
};

/** A group of flat triangles with one normal line (a normal and its opposite), and the total area. */
interface Cluster {
  sum: number[];
  axis: number[];
  area: number;
}

/**
 * The axes of the part frame. The frame comes from the flat faces of the mesh. A triangle is on a curved face when a
 * neighbor triangle meets it at an angle larger than FACE_TOLERANCE and smaller than 30 degrees. The flat triangles
 * group by their normal line, weighted by area. The first axis is the normal line of the largest group. The second
 * axis is the largest group perpendicular to the first; with no such group, it is the normal of the largest triangle
 * perpendicular to the first axis, flat or curved. A part with no flat face keeps the world axes. When each axis is
 * within FACE_TOLERANCE of a world axis, the frame is the world frame. Otherwise each axis goes to the world axis that
 * it is nearest to, and points to the positive side of that axis. The work is linear in the number of triangles.
 */
export function partAxes(mesh: EdgeMesh): PartAxes {
  const p = mesh.positions;
  const tri = mesh.triangles;
  const count = tri.length / 3;
  const normals: number[][] = [];
  const areas: number[] = [];
  for (let t = 0; t < count; t++) {
    const i = tri[3 * t]! * 3, j = tri[3 * t + 1]! * 3, k = tri[3 * t + 2]! * 3;
    const u = [p[j]! - p[i]!, p[j + 1]! - p[i + 1]!, p[j + 2]! - p[i + 2]!];
    const v = [p[k]! - p[i]!, p[k + 1]! - p[i + 1]!, p[k + 2]! - p[i + 2]!];
    const n = cross(u, v);
    const length = Math.hypot(n[0]!, n[1]!, n[2]!);
    areas.push(length / 2);
    normals.push(length > 0 ? n.map((c) => c / length) : [0, 0, 0]);
  }
  const curved = curvedTriangles(tri, normals);
  const order = [...areas.keys()].filter((t) => areas[t]! > 0 && !curved[t]).sort((a, b) => areas[b]! - areas[a]! || a - b);
  const clusters: Cluster[] = [];
  const near = Math.cos(FACE_TOLERANCE);
  for (const t of order) {
    const n = normals[t]!;
    const found = clusters.find((c) => Math.abs(dot(c.axis, n)) >= near);
    if (found) {
      const sign = dot(found.axis, n) < 0 ? -1 : 1;
      for (let c = 0; c < 3; c++) found.sum[c]! += sign * areas[t]! * n[c]!;
      found.area += areas[t]!;
    } else {
      clusters.push({ sum: n.map((c) => c * areas[t]!), axis: n, area: areas[t]! });
    }
  }
  if (clusters.length === 0) return WORLD;
  for (const c of clusters) c.axis = unit(c.sum);
  clusters.sort((a, b) => b.area - a.area);
  const first = clusters[0]!.axis;
  const across = Math.sin(FACE_TOLERANCE);
  const found = clusters.find((c) => Math.abs(dot(c.axis, first)) <= across)?.axis;
  if (!found) return toWorldOrder(tiltedWorld(first));
  const second = unit(found.map((c, i) => c - dot(found, first) * first[i]!));
  return toWorldOrder([first, second, unit(cross(first, second))]);
}

/**
 * The world axes turned by the smallest rotation that takes the nearest world axis to the given axis. A part with one
 * flat direction has no second direction, so the frame keeps the turn about that axis that the world axes give.
 */
function tiltedWorld(axis: number[]): number[][] {
  const nearest = WORLD.reduce((a, b) => (Math.abs(dot(b, axis)) > Math.abs(dot(a, axis)) ? b : a));
  const w = dot(nearest, axis) < 0 ? nearest.map((c) => -c) : nearest;
  const k = cross(w, axis);
  const c = dot(w, axis);
  return WORLD.map((v) => {
    const kv = cross(k, v);
    const f = dot(k, v) / (1 + c);
    return unit(v.map((x, i) => x * c + kv[i]! + k[i]! * f));
  });
}

/** True for each triangle that meets a neighbor at an angle between FACE_TOLERANCE and CURVED_ANGLE. */
function curvedTriangles(tri: ArrayLike<number>, normals: number[][]): boolean[] {
  const count = tri.length / 3;
  let vertices = 0;
  for (let i = 0; i < tri.length; i++) vertices = Math.max(vertices, tri[i]! + 1);
  const owner = new Map<number, number>();
  const curved = new Array<boolean>(count).fill(false);
  const flat = Math.cos(FACE_TOLERANCE);
  const smooth = Math.cos(CURVED_ANGLE);
  for (let t = 0; t < count; t++) {
    for (let e = 0; e < 3; e++) {
      const a = tri[3 * t + e]!;
      const b = tri[3 * t + ((e + 1) % 3)]!;
      const key = Math.min(a, b) * vertices + Math.max(a, b);
      const other = owner.get(key);
      if (other === undefined) {
        owner.set(key, t);
        continue;
      }
      const cos = dot(normals[t]!, normals[other]!);
      if (cos < flat && cos > smooth) curved[t] = curved[other] = true;
    }
  }
  return curved;
}

/**
 * Orders the axes by the world axis that each is nearest to, points each to the positive side of that world axis,
 * and keeps a right-handed frame. Axes within FACE_TOLERANCE of the world axes give the world frame.
 */
function toWorldOrder(axes: number[][]): PartAxes {
  const near = Math.cos(FACE_TOLERANCE);
  if (axes.every((a) => WORLD.some((w) => Math.abs(dot(a, w)) >= near))) return WORLD;
  const pairs: [number, number, number][] = [];
  for (let i = 0; i < 3; i++) for (let w = 0; w < 3; w++) pairs.push([Math.abs(dot(axes[i]!, WORLD[w]!)), i, w]);
  pairs.sort((a, b) => b[0] - a[0] || a[1] - b[1] || a[2] - b[2]);
  const out: number[][] = [];
  const used = new Set<number>();
  for (const [, i, w] of pairs) {
    if (used.has(i) || out[w]) continue;
    used.add(i);
    out[w] = dot(axes[i]!, WORLD[w]!) < 0 ? axes[i]!.map((c) => -c) : axes[i]!;
  }
  if (dot(cross(out[0]!, out[1]!), out[2]!) < 0) out[2] = out[2]!.map((c) => -c);
  return out as PartAxes;
}

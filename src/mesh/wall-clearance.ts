import type { SolidNode, Vec3 } from "./cad-document.ts";
import { triangleNormal } from "./edges.ts";
import type { EdgeMesh } from "./edges.ts";

/** The direction of an axis and the planes from lower and upper faces along that axis. */
interface WallAxis {
  direction: Vec3;
  lower: Set<number>;
  upper: Set<number>;
}

/** The maximum difference between two parallel unit normals and the maximum dot product of perpendicular normals. */
const NORMAL_TOLERANCE = 1e-6;

/** The maximum number of plane positions to store and sort for one axis. */
const MAX_PLANES_PER_AXIS = 8192;

const dot = ([ax, ay, az]: Vec3, [bx, by, bz]: Vec3): number => ax * bx + ay * by + az * bz;

/** True when the two unit vectors are parallel to within the tolerance. */
function parallel(a: Vec3, b: Vec3): boolean {
  const sign = dot(a, b) < 0 ? -1 : 1;
  return Math.hypot(a[0] - sign * b[0], a[1] - sign * b[1], a[2] - sign * b[2]) <= NORMAL_TOLERANCE;
}

/** An interval on a frame axis where there can be a thin wall. */
interface WallInterval {
  min: number;
  max: number;
}

/** An axis direction and the intervals where there can be thin walls. */
export interface WallProjection {
  direction: Vec3;
  intervals: WallInterval[];
}

/**
 * The possible thin-wall intervals of a solid with three common orthogonal face directions. A lower and upper face
 * can bound a solid interval along their common axis. The test includes pairs of faces that do not overlap across
 * the axis. If the directions or the distances are uncertain, return null and use the section check.
 */
export function possibleWallIntervals(mesh: EdgeMesh, min: number[], max: number[], minWall: number): WallProjection[] | null {
  const scale = Math.max(minWall, ...min.map(Math.abs), ...max.map(Math.abs));
  // A plane can drift along its axis by at most the diameter times the normal tolerance. The margin
  // covers that drift for both faces and the rounding of the single-precision mesh coordinates.
  const margin = 8 * scale * NORMAL_TOLERANCE;
  if (!(margin < minWall / 8)) return null;

  const axes: WallAxis[] = [];
  for (let t = 0; t < mesh.triangles.length / 3; t++) {
    const normal = triangleNormal(mesh, t);
    if (!normal || !normal.every(Number.isFinite)) return null;
    let axis = axes.find(({ direction }) => parallel(direction, normal));
    if (!axis) {
      if (axes.length === 3 || axes.some(({ direction }) => Math.abs(dot(direction, normal)) > NORMAL_TOLERANCE)) return null;
      axis = { direction: normal, lower: new Set(), upper: new Set() };
      axes.push(axis);
    }
    const i = mesh.triangles[3 * t]! * 3;
    const plane = dot(axis.direction, [mesh.positions[i]!, mesh.positions[i + 1]!, mesh.positions[i + 2]!]);
    const faces = dot(axis.direction, normal) < 0 ? axis.lower : axis.upper;
    faces.add(plane);
    if (axis.lower.size + axis.upper.size > MAX_PLANES_PER_AXIS) return null;
  }

  if (axes.length !== 3) return null;
  return axes.map((axis) => ({
    direction: axis.direction,
    intervals: wallIntervals(axis, minWall, margin),
  })).filter((axis) => axis.intervals.length > 0);
}

/** The union of the intervals between close opposing faces. The lowest eligible lower face covers all later choices. */
function wallIntervals(axis: WallAxis, minWall: number, margin: number): WallInterval[] {
  const lower = [...axis.lower].sort((a, b) => a - b);
  const upper = [...axis.upper].sort((a, b) => a - b);
  const intervals: WallInterval[] = [];
  let i = 0;
  for (const plane of upper) {
    while (i < lower.length && lower[i]! < plane - minWall - margin) i++;
    const face = lower[i];
    if (face === undefined || face > plane + margin) continue;
    const min = Math.min(face, plane) - margin;
    const max = Math.max(face, plane) + margin;
    const last = intervals.at(-1);
    if (last && min <= last.max) last.max = Math.max(last.max, max);
    else intervals.push({ min, max });
  }
  return intervals;
}

/** True when a projection of the region meets a possible thin-wall interval. */
export function intersectsWallIntervals(axes: WallProjection[], points: Vec3[]): boolean {
  return axes.some(({ direction, intervals }) => {
    let min = Infinity;
    let max = -Infinity;
    for (const point of points) {
      const distance = dot(direction, point);
      if (!Number.isFinite(distance)) return true;
      min = Math.min(min, distance);
      max = Math.max(max, distance);
    }
    return intervals.some((interval) => min <= interval.max && max >= interval.min);
  });
}

/** A flat-sided solid whose profile is constant between its bottom and top. */
interface UprightPrism {
  type: "cube" | "cylinder";
  bottom: number;
  top: number;
}

/** The height range of an upright box or straight cylinder. */
function uprightPrism(node: SolidNode): UprightPrism | null {
  let z = 0;
  while (node.type === "translate") {
    z += node.offset[2];
    node = node.child;
  }
  let height: number;
  switch (node.type) {
    case "cube":
      height = typeof node.size === "number" ? node.size : node.size[2];
      break;
    case "cylinder":
      if ((node.radius ?? node.radius1) !== (node.radius ?? node.radius2)) return null;
      height = node.height;
      break;
    default:
      return null;
  }
  const bottom = node.center ? z - height / 2 : z;
  return { type: node.type, bottom, top: bottom + height };
}

/** An unturned model and one section height for each of its constant profiles. */
export interface CurvedNotchProfiles {
  model: SolidNode;
  heights: number[];
}

/** The maximum number of cuts to check in the unturned model. */
const MAX_PROFILE_CUTS = 32;

/**
 * Find the constant profiles of a turned straight cylinder with upright cuts that continue to its top.
 * The floor below each cut must be thicker than the minimum wall. If it is not, use the original sections.
 */
export function curvedNotchProfiles(node: SolidNode, minWall: number): CurvedNotchProfiles | null {
  let turned = false;
  while (node.type === "translate" || node.type === "rotate") {
    if (node.type === "rotate") turned = true;
    node = node.child;
  }
  if (!turned || node.type !== "difference" || node.children.length > MAX_PROFILE_CUTS + 1) return null;

  const [stock, ...cuts] = node.children;
  if (!stock || cuts.length === 0) return null;
  const span = uprightPrism(stock);
  if (span?.type !== "cylinder") return null;
  const { bottom, top } = span;
  const tolerance = NORMAL_TOLERANCE * Math.max(minWall, Math.abs(bottom), Math.abs(top));
  const requiredWall = minWall + tolerance;
  if (!(top - bottom > requiredWall)) return null;
  const levels = new Set([bottom, top]);
  for (const cutter of cuts) {
    const cut = uprightPrism(cutter);
    if (!cut || cut.top < top) return null;
    if (cut.bottom <= bottom || cut.bottom >= top) continue;
    if (cut.bottom - bottom <= requiredWall) return null;
    levels.add(cut.bottom);
  }
  const sorted = [...levels].sort((a, b) => a - b);
  const heights: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const lo = sorted[i - 1]!;
    const width = sorted[i]! - lo;
    if (!(width > 2 * tolerance)) return null;
    heights.push(lo + width / 2);
  }
  return { model: node, heights };
}

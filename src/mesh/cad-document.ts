import { RenderError } from "../errors.ts";

/** A point or a size in 2D. */
export type Vec2 = [number, number];
/** A point, a size or a direction in 3D. */
export type Vec3 = [number, number, number];
/** A colour: red, green and blue, each from 0 to 1. */
export type Rgb = [number, number, number];

/** The keys that every node can carry. */
export interface CadStyle {
  name?: string;
  color?: Rgb;
}

/** A box with one corner at the origin, or centred on the origin. */
export interface CubeNode extends CadStyle {
  type: "cube";
  size: number | Vec3;
  center?: boolean;
}

/** A cylinder or a cone along the z axis. Give `radius`, or `radius1` (bottom) and `radius2` (top). */
export interface CylinderNode extends CadStyle {
  type: "cylinder";
  height: number;
  radius?: number;
  radius1?: number;
  radius2?: number;
  center?: boolean;
  segments?: number;
}

/** A sphere centred on the origin. */
export interface SphereNode extends CadStyle {
  type: "sphere";
  radius: number;
  segments?: number;
}

/** A closed solid from points and faces. Each face is convex and counter-clockwise, seen from outside. */
export interface PolyhedronNode extends CadStyle {
  type: "polyhedron";
  points: Vec3[];
  faces: number[][];
}

/** A rectangle with one corner at the origin, or centred on the origin. */
export interface RectangleNode extends CadStyle {
  type: "rectangle";
  size: number | Vec2;
  center?: boolean;
}

/** A circle centred on the origin. */
export interface CircleNode extends CadStyle {
  type: "circle";
  radius: number;
  segments?: number;
}

/** A simple polygon, counter-clockwise. */
export interface PolygonNode extends CadStyle {
  type: "polygon";
  points: Vec2[];
}

/** A 2D profile. Use a profile only as the child of extrude or revolve. */
export type ProfileNode = RectangleNode | CircleNode | PolygonNode;

/** A profile pulled along the z axis. */
export interface ExtrudeNode extends CadStyle {
  type: "extrude";
  height: number;
  child: ProfileNode;
  /** The twist of the top against the bottom, in degrees. */
  twist?: number;
  /** The scale of the top against the bottom. */
  scale?: number | Vec2;
  /** The number of extra layers between the bottom and the top. */
  divisions?: number;
  center?: boolean;
}

/** A profile turned around the y axis of the profile, which becomes the z axis of the solid. */
export interface RevolveNode extends CadStyle {
  type: "revolve";
  child: ProfileNode;
  degrees?: number;
  segments?: number;
}

/** A boolean operation. `difference` subtracts the second and later children from the first. */
export interface BooleanNode extends CadStyle {
  type: "union" | "difference" | "intersection";
  children: SolidNode[];
}

/** A move of a solid by an offset. */
export interface TranslateNode extends CadStyle {
  type: "translate";
  offset: Vec3;
  child: SolidNode;
}

/** A rotation about x, then y, then z, in degrees. */
export interface RotateNode extends CadStyle {
  type: "rotate";
  angles: Vec3;
  child: SolidNode;
}

/** A scale of a solid: one factor, or one factor per axis. */
export interface ScaleNode extends CadStyle {
  type: "scale";
  factor: number | Vec3;
  child: SolidNode;
}

/** A reflection through the plane through the origin with this normal. */
export interface MirrorNode extends CadStyle {
  type: "mirror";
  normal: Vec3;
  child: SolidNode;
}

/** A 3D node. */
export type SolidNode =
  | CubeNode
  | CylinderNode
  | SphereNode
  | PolyhedronNode
  | ExtrudeNode
  | RevolveNode
  | BooleanNode
  | TranslateNode
  | RotateNode
  | ScaleNode
  | MirrorNode;

/** Any node of a CAD document. */
export type CadNode = SolidNode | ProfileNode;

/** A CAD document: data only. The engine executes no code from the document. */
export interface CadDocument {
  version: 1;
  model: SolidNode;
  /** The default number of segments of a full circle. */
  segments?: number;
}

/** The limits of one document. */
export interface CadLimits {
  maxNodes: number;
  maxFacets: number;
}

/** A checked document with its node count and its facet estimate. */
export interface CheckedCadDocument {
  document: CadDocument;
  nodes: number;
  facetEstimate: number;
}

/** The default number of segments of a full circle. */
export const DEFAULT_SEGMENTS = 32;
/** The range of a segments value. */
export const MIN_SEGMENTS = 3;
/** The largest segments value of a CAD document. */
export const MAX_SEGMENTS = 1024;

type Json = Record<string, unknown>;

const STYLE_KEYS = ["type", "name", "color"];

/** The keys of each node type, after the style keys. */
const NODE_KEYS: Record<CadNode["type"], readonly string[]> = {
  cube: ["size", "center"],
  cylinder: ["height", "radius", "radius1", "radius2", "center", "segments"],
  sphere: ["radius", "segments"],
  polyhedron: ["points", "faces"],
  rectangle: ["size", "center"],
  circle: ["radius", "segments"],
  polygon: ["points"],
  extrude: ["height", "child", "twist", "scale", "divisions", "center"],
  revolve: ["child", "degrees", "segments"],
  union: ["children"],
  difference: ["children"],
  intersection: ["children"],
  translate: ["offset", "child"],
  rotate: ["angles", "child"],
  scale: ["factor", "child"],
  mirror: ["normal", "child"],
};

const PROFILE_TYPES: readonly string[] = ["rectangle", "circle", "polygon"];

/** The largest number of extrude divisions. */
const MAX_DIVISIONS = 1024;

/**
 * The largest absolute value of a length, and the largest reach of a model, in millimetres. A single-precision
 * number holds a position of this size with a step of 0.06 mm, so a larger value gives no precise output.
 */
export const MAX_LENGTH = 1e6;

/** The most characters of the name of a node. */
export const MAX_NAME = 256;
/** The smallest positive length, in millimetres, after all scale factors. A smaller solid has no usable normals. */
export const MIN_LENGTH = 1e-6;
/** The range of the length of a mirror normal. The squared length of such a vector is a number that a double holds. */
const MIN_NORMAL = 1e-100;
const MAX_NORMAL = 1e100;

const fail = (path: string, why: string): never => {
  throw new RenderError("E_INPUT", `${path} ${why}`);
};

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finite(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fail(path, "must be a finite number");
  return value;
}

function positive(value: unknown, path: string): number {
  const n = finite(value, path);
  if (n <= 0) fail(path, "must be greater than 0");
  return n;
}

function nonNegative(value: unknown, path: string): number {
  const n = finite(value, path);
  if (n < 0) fail(path, "must not be negative");
  return n;
}

/** A length that is larger than 0: from MIN_LENGTH to MAX_LENGTH. */
function positiveLength(value: unknown, path: string): number {
  const n = positive(value, path);
  if (n < MIN_LENGTH) fail(path, `must not be less than ${MIN_LENGTH}`);
  if (n > MAX_LENGTH) fail(path, `must not be more than ${MAX_LENGTH}`);
  return n;
}

/** A length that is 0, or from MIN_LENGTH to MAX_LENGTH. */
function nonNegativeLength(value: unknown, path: string): number {
  const n = nonNegative(value, path);
  if (n !== 0 && n < MIN_LENGTH) fail(path, `must be 0 or at least ${MIN_LENGTH}`);
  if (n > MAX_LENGTH) fail(path, `must not be more than ${MAX_LENGTH}`);
  return n;
}

/** A coordinate: any sign, an absolute value of MAX_LENGTH or less. */
function coordinate(value: unknown, path: string): number {
  const n = finite(value, path);
  if (Math.abs(n) > MAX_LENGTH) fail(path, `must not be more than ${MAX_LENGTH} in absolute value`);
  return n;
}

function vector(value: unknown, length: number, path: string, check: (v: unknown, p: string) => number = finite): number[] {
  if (!Array.isArray(value) || value.length !== length) return fail(path, `must be a list of ${length} numbers`);
  return value.map((v, i) => check(v, `${path}[${i}]`));
}

/** The sizes of a cube or a rectangle: one number for each axis. One number is the size of each axis. */
function sizeOf(value: unknown, length: number, path: string): number[] {
  if (typeof value === "number") return new Array<number>(length).fill(positiveLength(value, path));
  return vector(value, length, path, positiveLength);
}

function bool(value: unknown, path: string): void {
  if (typeof value !== "boolean") fail(path, "must be true or false");
}

function segmentsOf(value: unknown, path: string): number {
  const n = finite(value, path);
  if (!Number.isInteger(n) || n < MIN_SEGMENTS || n > MAX_SEGMENTS) {
    fail(path, `must be a whole number from ${MIN_SEGMENTS} to ${MAX_SEGMENTS}`);
  }
  return n;
}

function list(value: unknown, path: string, min: number): unknown[] {
  if (!Array.isArray(value) || value.length < min) return fail(path, `must be a list of ${min} or more items`);
  return value;
}

/** The walk state: the node count, the facet estimate and the limits. */
interface Walk {
  nodes: number;
  facets: number;
  limits: CadLimits;
  segments: number;
}

function countNode(walk: Walk): void {
  walk.nodes += 1;
  if (walk.nodes > walk.limits.maxNodes) {
    throw new RenderError("E_LIMIT", `the document has more than ${walk.limits.maxNodes} nodes`, { limit: "maxCadNodes" });
  }
}

function addFacets(walk: Walk, facets: number): void {
  walk.facets += facets;
  if (walk.facets > walk.limits.maxFacets) {
    throw new RenderError("E_LIMIT", `the model needs more than ${walk.limits.maxFacets} facets`, { limit: "maxCadFacets" });
  }
}

/** The facets of a sphere: the engine refines an octahedron, so the segments round up to a multiple of 4. */
export function sphereFacets(segments: number): number {
  const k = Math.ceil(segments / 4);
  return 8 * k * k;
}

function checkStyle(node: Json, path: string): void {
  if (node.name !== undefined && typeof node.name !== "string") fail(`${path}.name`, "must be a string");
  if (typeof node.name === "string" && node.name.length > MAX_NAME) fail(`${path}.name`, `must have ${MAX_NAME} characters or fewer`);
  if (node.color !== undefined) {
    vector(node.color, 3, `${path}.color`, (v, p) => {
      const n = finite(v, p);
      if (n < 0 || n > 1) fail(p, "must be from 0 to 1");
      return n;
    });
  }
}

function checkKeys(node: Json, type: CadNode["type"], path: string): void {
  const allowed = [...STYLE_KEYS, ...NODE_KEYS[type]];
  for (const key of Object.keys(node)) {
    if (!allowed.includes(key)) fail(`${path}.${key}`, `is not a key of ${type}`);
  }
}

function required(node: Json, key: string, path: string): unknown {
  if (node[key] === undefined) fail(`${path}.${key}`, "is missing");
  return node[key];
}

function nodeSegments(node: Json, path: string, walk: Walk): number {
  return node.segments === undefined ? walk.segments : segmentsOf(node.segments, `${path}.segments`);
}

/**
 * The size of a checked node, from the numbers of the document alone. `edges` is the number of edges of a profile.
 * `reach` is an upper bound of the distance from the origin to each point of the node. `grain` is a lower bound of
 * the smallest length of the node before the scale factors above it, or Infinity when the node fixes none.
 */
interface Measured {
  edges: number;
  reach: number;
  grain: number;
}

/** The reach of a list of points: the largest distance from the origin. */
const reachOfPoints = (points: number[][]): number => points.reduce((r, p) => Math.max(r, Math.hypot(...p)), 0);

/** Rejects a node with a reach over MAX_LENGTH. The message gives the path of the node. */
function checkReach(reach: number, path: string): number {
  if (reach > MAX_LENGTH) fail(path, `reaches ${reach.toExponential(2)} mm from the origin; the limit is ${MAX_LENGTH} mm`);
  return reach;
}

/** Rejects a node that the scale factors above it shrink below MIN_LENGTH. `shrink` is the product of the smallest factors. */
function checkGrain(grain: number, shrink: number, path: string): void {
  const scaled = grain * shrink;
  if (scaled < MIN_LENGTH) fail(path, `is scaled to ${scaled} mm; the minimum is ${MIN_LENGTH} mm`);
}

/** Checks one profile and returns its number of edges, its reach and its grain. */
function checkProfile(value: unknown, path: string, walk: Walk): Measured {
  if (!isObject(value)) return fail(path, "must be an object");
  const type = value.type;
  if (typeof type !== "string" || !PROFILE_TYPES.includes(type)) {
    return fail(`${path}.type`, "must be a 2D profile: rectangle, circle or polygon");
  }
  countNode(walk);
  checkKeys(value, type as ProfileNode["type"], path);
  checkStyle(value, path);
  switch (type) {
    case "rectangle": {
      const size = sizeOf(required(value, "size", path), 2, `${path}.size`);
      if (value.center !== undefined) bool(value.center, `${path}.center`);
      return { edges: 4, reach: Math.hypot(...size), grain: Math.min(...size) };
    }
    case "circle": {
      const radius = positiveLength(required(value, "radius", path), `${path}.radius`);
      return { edges: nodeSegments(value, path, walk), reach: radius, grain: radius };
    }
    default: {
      const points = list(required(value, "points", path), `${path}.points`, 3);
      const checked = points.map((p, i) => vector(p, 2, `${path}.points[${i}]`, coordinate));
      return { edges: points.length, reach: reachOfPoints(checked), grain: Infinity };
    }
  }
}

/** The node types with one 3D child and no other child. A chain of these nodes is checked in a loop, not by recursion. */
const UNARY_TYPES = ["translate", "rotate", "scale", "mirror"];

/** What is checked of a node with one child before the child, and how the measure of the node follows from the measure of its child. */
interface UnaryStep {
  child: unknown;
  shrink: number;
  finish: (child: Measured) => Measured;
}

/** Checks the number fields of a translate, rotate, scale or mirror node. `shrink` is the product of the scale factors above the node. */
function unaryStep(value: Json, type: string, path: string, shrink: number): UnaryStep {
  switch (type) {
    case "translate": {
      const offset = vector(required(value, "offset", path), 3, `${path}.offset`, coordinate);
      return { child: required(value, "child", path), shrink, finish: (child) => ({ ...child, reach: checkReach(child.reach + Math.hypot(...offset), path) }) };
    }
    case "rotate": {
      vector(required(value, "angles", path), 3, `${path}.angles`);
      return { child: required(value, "child", path), shrink, finish: (child) => child };
    }
    case "scale": {
      const factor = required(value, "factor", path);
      const factors = typeof factor === "number" ? [positive(factor, `${path}.factor`)] : vector(factor, 3, `${path}.factor`, positive);
      const smallest = Math.min(...factors);
      const largest = Math.max(...factors);
      return {
        child: required(value, "child", path),
        shrink: shrink * smallest,
        finish: (child) => ({ ...child, reach: checkReach(child.reach * largest, path), grain: child.grain * smallest }),
      };
    }
    default: {
      const n = vector(required(value, "normal", path), 3, `${path}.normal`);
      const length = Math.hypot(...n);
      if (length === 0) fail(`${path}.normal`, "must not be the zero vector");
      if (length < MIN_NORMAL || length > MAX_NORMAL) fail(`${path}.normal`, `must have a length from ${MIN_NORMAL} to ${MAX_NORMAL}`);
      return { child: required(value, "child", path), shrink, finish: (child) => child };
    }
  }
}

/** The node types with a `children` list: the boolean operations. */
const BOOLEAN_TYPES = ["union", "difference", "intersection"];

/** A boolean node whose children are being checked, with the chain of one-child nodes above it. */
interface BooleanFrame {
  path: string;
  /** The product of the smallest scale factors above the node. Each child starts with this value. */
  shrink: number;
  /** The `finish` functions of the chain of one-child nodes that ends at this node, outermost first. */
  finishes: UnaryStep["finish"][];
  children: unknown[];
  /** The measures of the children that are checked. */
  measured: Measured[];
}

/** The measure of a node from the measure of its chain of one-child nodes: the innermost finish runs first. */
function finishChain(finishes: UnaryStep["finish"][], measured: Measured): Measured {
  let result = measured;
  for (let i = finishes.length - 1; i >= 0; i--) result = finishes[i]!(result);
  return result;
}

/** The measure of a boolean node from the measures of all its children. */
function joinChildren(frame: BooleanFrame): Measured {
  let reach = 0;
  let grain = Infinity;
  for (const m of frame.measured) {
    reach = Math.max(reach, m.reach);
    grain = Math.min(grain, m.grain);
  }
  return { edges: 0, reach: checkReach(reach, frame.path), grain };
}

/**
 * Checks one 3D node and its subtree, and returns its measure. `shrink` is the product of the smallest scale factors
 * above the node. The walk keeps its own stack of boolean nodes and a loop for each chain of nodes with one child, so
 * the depth of a document, for example 10000 nested translations or 5000 nested unions, never uses the call stack.
 * The nodes are counted and checked in document order, the parent before its children and the first child first.
 */
function checkSolid(value: unknown, path: string, walk: Walk, shrink: number): Measured {
  const frames: BooleanFrame[] = [];
  let finishes: UnaryStep["finish"][] = [];
  let node = value;
  let nodePath = path;
  let nodeShrink = shrink;
  for (;;) {
    const checked = checkHeader(node, nodePath, walk);
    if (UNARY_TYPES.includes(checked.type)) {
      const step = unaryStep(checked.value, checked.type, nodePath, nodeShrink);
      finishes.push(step.finish);
      node = step.child;
      nodePath = `${nodePath}.child`;
      nodeShrink = step.shrink;
      continue;
    }
    if (BOOLEAN_TYPES.includes(checked.type)) {
      const children = list(required(checked.value, "children", nodePath), `${nodePath}.children`, 1);
      frames.push({ path: nodePath, shrink: nodeShrink, finishes, children, measured: [] });
      finishes = [];
      node = children[0];
      nodePath = `${nodePath}.children[0]`;
      continue;
    }
    let measured = finishChain(finishes, checkSolidBody(checked.value, checked.type, nodePath, walk, nodeShrink));
    // Return the measure up the stack, until a boolean node has a child that is not checked.
    for (;;) {
      const frame = frames[frames.length - 1];
      if (frame === undefined) return measured;
      frame.measured.push(measured);
      const next = frame.measured.length;
      if (next < frame.children.length) {
        finishes = [];
        node = frame.children[next];
        nodePath = `${frame.path}.children[${next}]`;
        nodeShrink = frame.shrink;
        break;
      }
      frames.pop();
      measured = finishChain(frame.finishes, joinChildren(frame));
    }
  }
}

/** Checks the type, the keys and the style of a 3D node, and counts the node. */
function checkHeader(value: unknown, path: string, walk: Walk): { value: Json; type: string } {
  if (!isObject(value)) return fail(path, "must be an object");
  const type = value.type;
  if (typeof type !== "string" || !Object.hasOwn(NODE_KEYS, type)) return fail(`${path}.type`, "is not a node type");
  if (PROFILE_TYPES.includes(type)) return fail(`${path}.type`, `${type} is a 2D profile; use it as the child of extrude or revolve`);
  countNode(walk);
  checkKeys(value, type as CadNode["type"], path);
  checkStyle(value, path);
  return { value, type };
}

/** Checks a 3D node that has no 3D child: a primitive, an extrude or a revolve. The walk of checkSolid handles the other nodes. */
function checkSolidBody(value: Json, type: string, path: string, walk: Walk, shrink: number): Measured {
  /** The measure of a primitive: its reach and its grain, checked against the limits. */
  const primitive = (reach: number, grain: number): Measured => {
    checkGrain(grain, shrink, path);
    return { edges: 0, reach: checkReach(reach, path), grain };
  };
  switch (type) {
    case "cube": {
      const size = sizeOf(required(value, "size", path), 3, `${path}.size`);
      if (value.center !== undefined) bool(value.center, `${path}.center`);
      addFacets(walk, 12);
      return primitive(Math.hypot(...size), Math.min(...size));
    }
    case "cylinder": {
      const height = positiveLength(required(value, "height", path), `${path}.height`);
      let radii: number[];
      if (value.radius !== undefined) {
        if (value.radius1 !== undefined || value.radius2 !== undefined) fail(`${path}.radius`, "excludes radius1 and radius2");
        radii = [positiveLength(value.radius, `${path}.radius`)];
      } else {
        const r1 = nonNegativeLength(required(value, "radius1", path), `${path}.radius1`);
        const r2 = nonNegativeLength(required(value, "radius2", path), `${path}.radius2`);
        if (r1 === 0 && r2 === 0) fail(`${path}.radius1`, "and radius2 must not both be 0");
        radii = [r1, r2];
      }
      if (value.center !== undefined) bool(value.center, `${path}.center`);
      addFacets(walk, 4 * nodeSegments(value, path, walk));
      return primitive(Math.hypot(height, Math.max(...radii)), Math.min(height, ...radii.filter((r) => r > 0)));
    }
    case "sphere": {
      const radius = positiveLength(required(value, "radius", path), `${path}.radius`);
      addFacets(walk, sphereFacets(nodeSegments(value, path, walk)));
      return primitive(radius, radius);
    }
    case "polyhedron": {
      const points = list(required(value, "points", path), `${path}.points`, 4);
      const checked = points.map((p, i) => vector(p, 3, `${path}.points[${i}]`, coordinate));
      const faces = list(required(value, "faces", path), `${path}.faces`, 4);
      let facets = 0;
      faces.forEach((f, i) => {
        const face = list(f, `${path}.faces[${i}]`, 3);
        face.forEach((v, j) => {
          if (!Number.isInteger(v) || (v as number) < 0 || (v as number) >= points.length) {
            fail(`${path}.faces[${i}][${j}]`, `must be a point index from 0 to ${points.length - 1}`);
          }
        });
        facets += face.length - 2;
      });
      addFacets(walk, facets);
      return primitive(reachOfPoints(checked), Infinity);
    }
    case "extrude": {
      const height = positiveLength(required(value, "height", path), `${path}.height`);
      if (value.twist !== undefined) finite(value.twist, `${path}.twist`);
      let top = 1;
      if (value.scale !== undefined) {
        const scale = typeof value.scale === "number" ? [nonNegativeLength(value.scale, `${path}.scale`)] : vector(value.scale, 2, `${path}.scale`, nonNegativeLength);
        top = Math.max(1, ...scale);
      }
      let divisions = 0;
      if (value.divisions !== undefined) {
        divisions = finite(value.divisions, `${path}.divisions`);
        if (!Number.isInteger(divisions) || divisions < 0 || divisions > MAX_DIVISIONS) {
          fail(`${path}.divisions`, `must be a whole number from 0 to ${MAX_DIVISIONS}`);
        }
      }
      if (value.center !== undefined) bool(value.center, `${path}.center`);
      const profile = checkProfile(required(value, "child", path), `${path}.child`, walk);
      addFacets(walk, 2 * profile.edges * (divisions + 1) + 2 * profile.edges);
      return primitive(Math.hypot(height, profile.reach * top), Math.min(height, profile.grain));
    }
    case "revolve": {
      if (value.degrees !== undefined) {
        const d = positive(value.degrees, `${path}.degrees`);
        if (d > 360) fail(`${path}.degrees`, "must not be more than 360");
      }
      const segments = nodeSegments(value, path, walk);
      const profile = checkProfile(required(value, "child", path), `${path}.child`, walk);
      addFacets(walk, 2 * profile.edges * segments + 2 * profile.edges);
      return primitive(profile.reach, profile.grain);
    }
    default:
      return fail(`${path}.type`, "is not a node type");
  }
}

/** Checks a parsed document. The function rejects with E_INPUT on a bad value and with E_LIMIT over a limit. */
export function checkCadDocument(value: unknown, limits: CadLimits): CheckedCadDocument {
  if (!isObject(value)) return fail("document", "must be an object");
  for (const key of Object.keys(value)) {
    if (!["version", "model", "segments"].includes(key)) fail(key, "is not a key of the document");
  }
  if (value.version !== 1) fail("version", "must be 1");
  const walk: Walk = { nodes: 0, facets: 0, limits, segments: DEFAULT_SEGMENTS };
  if (value.segments !== undefined) walk.segments = segmentsOf(value.segments, "segments");
  checkSolid(required(value, "model", "document"), "model", walk, 1);
  return { document: value as unknown as CadDocument, nodes: walk.nodes, facetEstimate: walk.facets };
}

/** Parses and checks the JSON text of a CAD document. Text that is not JSON rejects with E_INPUT. */
export function parseCadDocument(text: string, limits: CadLimits): CheckedCadDocument {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new RenderError("E_INPUT", `the CAD document is not JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  return checkCadDocument(value, limits);
}

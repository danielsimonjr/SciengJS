import { RenderError } from "../errors.ts";
import type { BooleanNode, CadDocument, ProfileNode, Rgb, SolidNode, Vec3 } from "./cad-document.ts";
import { DEFAULT_SEGMENTS, MAX_LENGTH } from "./cad-document.ts";
import type { CadFace, CadMesh } from "./read.ts";
import { VIEWS, viewEdges } from "./edges.ts";
import type { EdgeMesh, ViewEdges } from "./edges.ts";
import { findHoles } from "./holes.ts";
import type { Hole } from "./holes.ts";
import { curvedNotchProfiles, possibleWallIntervals, intersectsWallIntervals } from "./wall-clearance.ts";
import type { WallProjection } from "./wall-clearance.ts";
import { PART_WORLD, partAxes } from "./part-frame.ts";
import { countSection, countSteps } from "../scan-work.ts";
import { BoxIndex, PartEdges, boxOfPolygons } from "./section-index.ts";
import type { Box } from "./section-index.ts";

/** The parts of the manifold-3d module that the build uses. */
interface ManifoldModule {
  Manifold: ManifoldStatic;
  CrossSection: CrossSectionStatic;
  /** A quality that gives exactly `divisions` divisions over a sweep of `degrees`. */
  forDivisions(divisions: number, degrees: number): CircularQuality;
  /** The error that a call of the module throws for an input it cannot use. */
  ManifoldError: new (code: string) => Error;
  setup(): void;
}

interface Solid {
  translate(v: number[]): Solid;
  rotate(v: number[]): Solid;
  /** Applies a 4 x 4 matrix in column-major order. */
  transform(m: number[]): Solid;
  scale(v: number[] | number): Solid;
  mirror(v: number[]): Solid;
  asOriginal(): Solid;
  originalID(): number;
  calculateNormals(minSharpAngle: number): Solid;
  getMesh(): ManifoldMesh;
  removeDegenerates(): Solid;
  numTri(): number;
  volume(): number;
  surfaceArea(): number;
  boundingBox(): { min: number[]; max: number[] };
  status(): string;
  slice(height: number): Section;
  project(): Section;
  delete(): void;
}

/** A planar section of a solid. Each polygon is a closed contour of [x, y] points. */
interface Section {
  toPolygons(): number[][][];
  offset(delta: number, joinType: "Round", miterLimit: number, circularSegments: number): Section;
  numVert(): number;
  bounds(): { min: number[]; max: number[] };
  subtract(other: Section): Section;
  intersect(other: Section): Section;
  translate(v: number[]): Section;
  simplify(epsilon: number): Section;
  decompose(): Section[];
  area(): number;
  delete(): void;
}

interface Profile {
  extrude(height: number, divisions: number, twist: number, scaleTop: number[], center: boolean): Solid;
  revolve(quality: CircularQuality, degrees: number): Solid;
  delete(): void;
}

/** The segment count rule of manifold-3d for one call. forDivisions of the module makes it. */
type CircularQuality = object;

interface ManifoldStatic {
  /** Imports a mesh. A mesh that is not a closed solid throws. Degenerate triangles stay. */
  new (mesh: unknown): Solid;
  cube(size: number[] | number, center: boolean): Solid;
  cylinder(height: number, radiusLow: number, radiusHigh: number, segments: number, center: boolean): Solid;
  sphere(radius: number, segments: number): Solid;
  union(list: Solid[]): Solid;
  difference(list: Solid[]): Solid;
  intersection(list: Solid[]): Solid;
}

interface CrossSectionStatic {
  square(size: number[] | number, center: boolean): Profile & Section;
  circle(radius: number, segments: number): Profile;
  new (contours: number[][][]): Profile;
}

interface ManifoldMesh {
  numProp: number;
  vertProperties: Float32Array;
  triVerts: Uint32Array;
  runIndex?: Uint32Array;
  runOriginalID?: Uint32Array;
}

/** A manifold-3d Mesh input. merge() gives a copy with the vertices that share a position welded. */
interface MeshInput {
  merge(): MeshInput;
}

/** The constructor of a manifold-3d Mesh. */
type MeshCtor = new (options: { numProp: number; vertProperties: Float32Array; triVerts: Uint32Array }) => MeshInput;

/** The one WASM module of this process. The module loads once, and every build shares the module. */
let manifoldPromise: Promise<ManifoldModule & { Mesh: MeshCtor }> | undefined;

/** Loads the WASM module once. A failed load clears the cache so that a later build tries again. */
export function loadManifold(): Promise<ManifoldModule & { Mesh: MeshCtor }> {
  if (manifoldPromise === undefined) {
    const started = import("manifold-3d").then(async (mod) => {
      const wasm = (await (mod.default as () => Promise<unknown>)()) as ManifoldModule & { Mesh: MeshCtor };
      wasm.setup();
      return wasm;
    });
    manifoldPromise = started;
    started.catch(() => {
      if (manifoldPromise === started) manifoldPromise = undefined;
    });
  }
  return manifoldPromise;
}

/** The angle in degrees above which the build keeps an edge sharp in the normals. */
const SHARP_ANGLE = 60;

/** The property index of the first normal component in the output mesh. manifold-3d puts the normals after x, y and z. */
const NORMAL_OFFSET = 3;

const vec3 = (v: number | number[]): number[] => (typeof v === "number" ? [v, v, v] : v);

/** A transform node: it has one 3D child. */
type TransformNode = Extract<SolidNode, { type: "translate" | "rotate" | "scale" | "mirror" }>;

const isBoolean = (node: SolidNode): node is BooleanNode => node.type === "union" || node.type === "difference" || node.type === "intersection";

/** A node with 3D children while the children are built: the solids that are ready, and the colour and the name for the children. */
interface BuildFrame {
  node: BooleanNode | TransformNode;
  children: SolidNode[];
  parts: Solid[];
  color: Rgb | null;
  name: string | null;
}

/** The build state: the module, the default segments, the colour and the name of each original solid and every live object. */
class Build {
  readonly colors = new Map<number, Rgb | null>();
  readonly names = new Map<number, string | null>();
  /** The root node of the model. Its name is the name of the mesh and not the name of a face group. */
  private root: SolidNode | undefined;
  private readonly live: { delete(): void }[] = [];

  readonly m: ManifoldModule & { Mesh: MeshCtor };
  readonly segments: number;
  readonly maxFacets: number;

  constructor(m: ManifoldModule & { Mesh: MeshCtor }, segments: number, maxFacets: number) {
    this.m = m;
    this.segments = segments;
    this.maxFacets = maxFacets;
  }

  /** Rejects with E_LIMIT when a solid has more facets than the limit. An operation can add facets. */
  checkFacets(solid: Solid): Solid {
    const facets = solid.numTri();
    if (facets > this.maxFacets) {
      throw new RenderError("E_LIMIT", `the model has ${facets} facets; the limit is ${this.maxFacets}`, { limit: "maxCadFacets" });
    }
    return solid;
  }

  /** Keeps an object for the final clean-up and returns it. */
  keep<T extends { delete(): void }>(value: T): T {
    this.live.push(value);
    return value;
  }

  /** Frees every WASM object of the build. */
  free(): void {
    for (const value of this.live) value.delete();
    this.live.length = 0;
  }

  /** Marks a primitive as an original solid with a colour and a name, so the faces of the result keep both. */
  primitive(solid: Solid, color: Rgb | null, name: string | null): Solid {
    const original = this.keep(solid.asOriginal());
    this.colors.set(original.originalID(), color);
    this.names.set(original.originalID(), name);
    return original;
  }

  /** Builds the model of a document. The name of the root node is not the name of a face group. */
  model(node: SolidNode): Solid {
    this.root = node;
    return this.solid(node, null);
  }

  profile(node: ProfileNode): Profile {
    const { CrossSection } = this.m;
    switch (node.type) {
      case "rectangle":
        return this.keep(CrossSection.square(typeof node.size === "number" ? [node.size, node.size] : node.size, node.center ?? false));
      case "circle":
        return this.keep(CrossSection.circle(node.radius, node.segments ?? this.segments));
      default:
        return this.keep(new CrossSection([node.points]));
    }
  }

  /**
   * Builds a node. A node with no colour or no name takes the colour or the name of the nearest node above it. The
   * walk keeps its own stack of the nodes with a child, so the depth of the document never uses the call stack. The
   * children are built in document order, the first child first, and each operation runs after its last child.
   */
  solid(root: SolidNode, inherited: Rgb | null, inheritedName: string | null = null): Solid {
    const stack: BuildFrame[] = [];
    let node = root;
    let color = inherited;
    let name = inheritedName;
    for (;;) {
      const ownColor = node.color ?? color;
      const ownName = this.nameOf(node, name);
      if (isBoolean(node)) {
        stack.push({ node, children: node.children, parts: [], color: ownColor, name: ownName });
        node = node.children[0]!;
        color = ownColor;
        name = ownName;
        continue;
      }
      if (node.type === "translate" || node.type === "rotate" || node.type === "scale" || node.type === "mirror") {
        stack.push({ node, children: [node.child], parts: [], color: ownColor, name: ownName });
        node = node.child;
        color = ownColor;
        name = ownName;
        continue;
      }
      let built = this.leaf(node, ownColor, ownName);
      // Return the solid up the stack, until a node has a child that is not built.
      for (;;) {
        const frame = stack[stack.length - 1];
        if (frame === undefined) return built;
        frame.parts.push(built);
        if (frame.parts.length < frame.children.length) {
          node = frame.children[frame.parts.length]!;
          color = frame.color;
          name = frame.name;
          break;
        }
        stack.pop();
        built = this.combine(frame.node, frame.parts);
      }
    }
  }

  /** Builds a node that has no 3D child: a primitive, an extrude or a revolve. `color` and `name` are the values of the node. */
  private leaf(node: Exclude<SolidNode, BooleanNode | TransformNode>, color: Rgb | null, name: string | null): Solid {
    const { Manifold } = this.m;
    switch (node.type) {
      case "cube":
        return this.primitive(this.keep(Manifold.cube(vec3(node.size), node.center ?? false)), color, name);
      case "cylinder": {
        const low = node.radius ?? node.radius1!;
        const high = node.radius ?? node.radius2!;
        const segments = node.segments ?? this.segments;
        const center = node.center ?? false;
        if (low === 0) {
          // manifold-3d 3.2.1 rejects a cone with its apex at the bottom. Build the cone with its apex at the top, then turn it over.
          const cone = this.keep(Manifold.cylinder(node.height, high, 0, segments, center));
          const turned = this.keep(cone.mirror([0, 0, 1]));
          return this.primitive(center ? turned : this.keep(turned.translate([0, 0, node.height])), color, name);
        }
        return this.primitive(this.keep(Manifold.cylinder(node.height, low, high, segments, center)), color, name);
      }
      case "sphere":
        return this.primitive(this.keep(Manifold.sphere(node.radius, node.segments ?? this.segments)), color, name);
      case "polyhedron":
        return this.primitive(this.polyhedron(node.points, node.faces), color, name);
      case "extrude": {
        const profileColor = node.child.color ?? color;
        const profileName = this.nameOf(node.child, name);
        // manifold-3d 3.2.1 reads a number scaleTop as [n, 0]: always pass both components.
        const scale = typeof node.scale === "number" ? [node.scale, node.scale] : (node.scale ?? [1, 1]);
        const solid = this.profile(node.child).extrude(node.height, node.divisions ?? 0, node.twist ?? 0, scale, node.center ?? false);
        return this.primitive(this.swept(solid), profileColor, profileName);
      }
      case "revolve": {
        const degrees = node.degrees ?? 360;
        // segments is the number of divisions of the sweep, also for a partial revolve.
        const quality = this.m.forDivisions(node.segments ?? this.segments, degrees);
        const solid = this.profile(node.child).revolve(quality, degrees);
        return this.primitive(this.swept(solid), node.child.color ?? color, this.nameOf(node.child, name));
      }
    }
  }

  /** Applies a boolean operation or a transform to the solids of its children. */
  private combine(node: BooleanNode | TransformNode, parts: Solid[]): Solid {
    switch (node.type) {
      case "union":
      case "difference":
      case "intersection":
        if (parts.length === 1) return parts[0]!;
        return this.checkFacets(this.keep(this.m.Manifold[node.type](parts)));
      case "translate":
        return this.keep(parts[0]!.translate(node.offset));
      case "rotate":
        return this.keep(parts[0]!.rotate(node.angles));
      case "scale":
        return this.keep(parts[0]!.scale(vec3(node.factor)));
      default:
        return this.keep(parts[0]!.mirror(node.normal));
    }
  }

  /**
   * The name that a node gives to the primitives under it: its own name, else the name above. An empty name is no
   * name. The root node gives no name, because its name is the name of the mesh.
   */
  private nameOf(node: { name?: string }, inherited: string | null): string | null {
    if (node === this.root) return inherited;
    return node.name === undefined || node.name === "" ? inherited : node.name;
  }

  /** The solid of an extrude or a revolve. manifold-3d gives an empty solid for a profile with no area to sweep. */
  private swept(solid: Solid): Solid {
    this.keep(solid);
    if (solid.numTri() === 0) {
      throw new RenderError("E_INPUT", "the profile gives no solid; give polygon points counter-clockwise, and give a revolved profile points with x > 0");
    }
    return solid;
  }

  /** Builds a polyhedron. The build splits each face into a fan of triangles. */
  private polyhedron(points: number[][], faces: number[][]): Solid {
    const triVerts: number[] = [];
    for (const face of faces) {
      for (let i = 1; i + 1 < face.length; i++) triVerts.push(face[0]!, face[i]!, face[i + 1]!);
    }
    const mesh = new this.m.Mesh({ numProp: 3, vertProperties: Float32Array.from(points.flat()), triVerts: Uint32Array.from(triVerts) });
    let solid: Solid;
    try {
      solid = this.keep(this.keep(new this.m.Manifold(mesh)).removeDegenerates());
    } catch (error) {
      throw new RenderError("E_INPUT", `the polyhedron is not a closed solid: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (solid.volume() < 0) {
      throw new RenderError("E_INPUT", "the polyhedron faces turn inward; give each face counter-clockwise, seen from outside");
    }
    return solid;
  }
}

/** The result of a build: the mesh for the writers, and the volume of the solid. */
export interface CadBuildResult {
  mesh: CadMesh;
  volume: number;
}

/**
 * Builds the solid of a checked document and returns one mesh with flat normals at sharp edges.
 * The faces carry the colours of the primitives. A result over maxFacets rejects with E_LIMIT.
 */
export function buildCad(document: CadDocument, maxFacets: number): Promise<CadBuildResult> {
  return withSolid(document, maxFacets, (solid, build) => {
    const shaded = build.keep(solid.calculateNormals(SHARP_ANGLE));
    const out = shaded.getMesh();
    return { mesh: toCadMesh(out, build.colors, build.names, document.model.name ?? "model"), volume: solid.volume() };
  });
}

/** The result of a drawing: the closed contours in the X-Y plane, and whether the model has a colour. */
export interface CadDrawing {
  contours: number[][][];
  colored: boolean;
}

/**
 * Draws a checked document in the X-Y plane. With no height, the drawing is the outline of the solid seen from
 * above. With a height, the drawing is the section of the solid at that height. A result over maxFacets rejects
 * with E_LIMIT.
 */
export function drawCad(document: CadDocument, maxFacets: number, z?: number): Promise<CadDrawing> {
  return withSolid(document, maxFacets, (solid, build) => {
    const colored = [...build.colors.values()].some((c) => c !== null);
    return { contours: contoursAt(solid, build, z), colored };
  });
}

/** The closed contours of the outline (no height) or of the section at a height, in the X-Y plane. */
function contoursAt(solid: Solid, build: Build, z?: number): number[][][] {
  return build.keep(z === undefined ? solid.project() : solid.slice(z)).toPolygons();
}

/**
 * Draws the solid of imported meshes (STEP, IGES or BREP) in the X-Y plane, as drawCad does for a CAD document. Each
 * mesh is welded, read as a closed solid and joined by a union. The triangle count of all meshes is checked before
 * any WASM call. A mesh that is not a closed solid rejects with E_INPUT. A count or a result over maxFacets rejects
 * with E_LIMIT. Every error is a rejection of the returned promise.
 */
export async function drawMeshes(meshes: CadMesh[], maxFacets: number, z?: number): Promise<CadDrawing> {
  const colored = checkImported(meshes, maxFacets);
  return withSolidOf(
    DEFAULT_SEGMENTS,
    maxFacets,
    (build) => importedSolid(build, meshes),
    (solid, build) => ({ contours: contoursAt(solid, build, z), colored }),
  );
}

/**
 * Checks imported meshes before any WASM call, and tells if a face has a colour. A triangle count of all meshes over
 * maxFacets rejects with E_LIMIT. A coordinate outside the numeric contract rejects with E_INPUT.
 */
function checkImported(meshes: CadMesh[], maxFacets: number): boolean {
  const triangles = meshes.reduce((n, mesh) => n + mesh.indices.length / 3, 0);
  if (triangles > maxFacets) {
    throw new RenderError("E_LIMIT", `the model has ${triangles} facets; the limit is ${maxFacets}`, { limit: "maxCadFacets" });
  }
  checkMeshExtent(meshes);
  return meshes.some((mesh) => mesh.colors !== undefined || mesh.faces.some((face) => face.color !== null));
}

/** The name of an imported mesh in a message: the name in quotes, or the index when the name is empty. */
const meshLabel = (mesh: CadMesh, index: number): string => (mesh.name === "" ? String(index) : JSON.stringify(mesh.name));

/**
 * Rejects a mesh with a coordinate that is not finite, or that is over MAX_LENGTH in absolute value, with E_INPUT. This
 * is the numeric contract of a CAD document, applied to the vertices of an imported file before the solid is built.
 */
function checkMeshExtent(meshes: CadMesh[]): void {
  meshes.forEach((mesh, index) => {
    for (let i = 0; i < mesh.positions.length; i++) {
      const value = mesh.positions[i]!;
      if (!Number.isFinite(value) || Math.abs(value) > MAX_LENGTH) {
        throw new RenderError(
          "E_INPUT",
          `mesh ${meshLabel(mesh, index)} has the coordinate ${value} at position ${i}; a coordinate is a finite number of ${MAX_LENGTH} mm or less in absolute value`,
        );
      }
    }
  });
}

/** A valid surface that cannot supply the closed volume of a technical drawing. */
export class OpenMeshError extends RenderError {}

/**
 * Reads each mesh as a closed solid and joins the solids by a union. A mesh with no closed volume rejects with E_INPUT.
 * The Manifold constructor throws on a mesh that is no closed solid. withSolidOf checks the status and the facets of the union.
 */
function importedSolid(build: Build, meshes: CadMesh[]): Solid {
  const { Manifold, Mesh } = build.m;
  const parts = meshes.map((mesh, index) => {
    const name = meshLabel(mesh, index);
    const input = new Mesh({ numProp: 3, vertProperties: mesh.positions, triVerts: mesh.indices });
    const welded = input.merge();
    let solid: Solid;
    try {
      solid = build.keep(build.keep(new Manifold(welded)).removeDegenerates());
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      const Failure = error instanceof build.m.ManifoldError && "code" in error && error.code === "NotManifold"
        ? OpenMeshError : RenderError;
      throw new Failure("E_INPUT", `mesh ${name} is not a closed solid: its vertices could not be welded into a closed solid (${reason})`);
    }
    if (solid.volume() < 0) throw new OpenMeshError("E_INPUT", `mesh ${name} is not a closed solid: its faces turn inward`);
    return solid;
  });
  if (parts.length === 1) return parts[0]!;
  return build.keep(Manifold.union(parts));
}

/**
 * The three views of a drawing: the top view (X and Y), the front view (X and Z) and the right view (Y and Z), each
 * a list of closed contours. The bounding box of the solid is min and max. The views are one build of the solid.
 */
export interface CadViews {
  top: number[][][];
  front: number[][][];
  right: number[][][];
  min: number[];
  max: number[];
  colored: boolean;
  /** The feature edges of each view: the visible edges and the hidden edges, as segments in view coordinates. */
  edges: { top: ViewEdges; front: ViewEdges; right: ViewEdges };
  /** The round holes along the X, the Y or the Z axis, found from the mesh of the solid. */
  holes: Hole[];
}

/** The x, y and z of each vertex of the mesh of a solid, and its triangles. */
function positionsOf(solid: Solid): { positions: Float32Array; triangles: ArrayLike<number> } {
  const mesh = solid.getMesh();
  const positions = new Float32Array((mesh.vertProperties.length / mesh.numProp) * 3);
  for (let v = 0; v < positions.length / 3; v++) {
    for (let c = 0; c < 3; c++) positions[v * 3 + c] = mesh.vertProperties[v * mesh.numProp + c]!;
  }
  return { positions, triangles: mesh.triVerts };
}

/** Drops the contours with no area. A contour with no area is an artefact of the projection. */
function contoursWithArea(contours: number[][][]): number[][][] {
  return contours.filter((c) => Math.abs(shoelace(c)) >= 1e-6);
}

/** The signed area of a closed contour by the shoelace formula. */
function shoelace(points: number[][]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i]!;
    const [x2, y2] = points[(i + 1) % points.length]!;
    sum += x1! * y2! - x2! * y1!;
  }
  return sum / 2;
}

/**
 * Gives the reader that draws the three views of a built solid. The front view projects the solid turned by -90 degrees
 * about X, so that Z is up in the view. The right view turns the solid by -90 degrees about Z, then by -90 degrees
 * about X, so that Y is to the right. A solid over maxDrawingFacets triangles rejects with E_LIMIT, before the views
 * are drawn, because the drawing costs time in step with the triangles. The function colored tells if the model has
 * a colour.
 */
function viewsReader(maxDrawingFacets: number, colored: (build: Build) => boolean): (solid: Solid, build: Build) => CadViews {
  return (solid, build) => {
    const triangles = solid.numTri();
    if (triangles > maxDrawingFacets) {
      throw new RenderError("E_LIMIT", `the solid has ${triangles} triangles; the limit is ${maxDrawingFacets} (maxDrawingFacets, the limit of the drawing)`, { limit: "maxDrawingFacets" });
    }
    const { min, max } = solid.boundingBox();
    const top = contoursWithArea(build.keep(solid.project()).toPolygons());
    const front = contoursWithArea(build.keep(build.keep(solid.rotate([-90, 0, 0])).project()).toPolygons());
    const turned = build.keep(solid.rotate([0, 0, -90]));
    const right = contoursWithArea(build.keep(build.keep(turned.rotate([-90, 0, 0])).project()).toPolygons());
    const mesh = positionsOf(solid);
    const edges = { top: viewEdges(mesh, VIEWS.top), front: viewEdges(mesh, VIEWS.front), right: viewEdges(mesh, VIEWS.right) };
    return { top, front, right, min: [...min], max: [...max], colored: colored(build), edges, holes: findHoles(mesh) };
  };
}

/**
 * Draws the three views of a checked document in one build. A result over maxFacets rejects with E_LIMIT. A result
 * over maxDrawingFacets triangles also rejects with E_LIMIT, before the views are drawn. The limit of the drawing is
 * the limit of the build when the caller gives none.
 */
export function drawCadViews(document: CadDocument, maxFacets: number, maxDrawingFacets: number = maxFacets): Promise<CadViews> {
  return withSolid(document, maxFacets, viewsReader(maxDrawingFacets, (build) => [...build.colors.values()].some((c) => c !== null)));
}

/**
 * Draws the three views of the solid of imported meshes (STEP, IGES or BREP), as drawCadViews does for a CAD document.
 * The meshes become one solid as in drawMeshes: each mesh is welded, read as a closed solid and joined by a union.
 * The triangle count of all meshes is checked before any WASM call. A mesh that is not a closed solid rejects with
 * E_INPUT. A count or a result over maxFacets rejects with E_LIMIT. A solid over maxDrawingFacets triangles also
 * rejects with E_LIMIT, before the views are drawn.
 */
export async function drawMeshViews(meshes: CadMesh[], maxFacets: number, maxDrawingFacets: number = maxFacets): Promise<CadViews> {
  const colored = checkImported(meshes, maxFacets);
  return withSolidOf(DEFAULT_SEGMENTS, maxFacets, (build) => importedSolid(build, meshes), viewsReader(maxDrawingFacets, () => colored));
}

/**
 * The section axes and the transforms between model and section coordinates. A rotation turns each axis into
 * the Z axis for a slice. The inverse transform gives the model coordinates of a point in that slice.
 */
const SECTION_AXES = [
  { axis: "X", index: 0, angles: [0, -90, 0], toModel: (u: number, v: number, at: number): Vec3 => [at, v, -u] },
  { axis: "Y", index: 1, angles: [90, 0, 0], toModel: (u: number, v: number, at: number): Vec3 => [u, at, -v] },
  { axis: "Z", index: 2, angles: [0, 0, 0], toModel: (u: number, v: number, at: number): Vec3 => [u, v, at] },
] as const;

/** The segments of a full circle in the round joins of the wall check and the gap check. The joins change only the corners of a section. */
const OFFSET_SEGMENTS = 32;

/** The number of sections of the wall check on each axis. */
export const WALL_SECTIONS = 32;

/** A section of the wall check or the gap check with a found region: the axis, the position on the axis and the area. */
export interface ThinSection {
  axis: "X" | "Y" | "Z";
  at: number;
  area: number;
}

/** The measures of a solid for the report of the design for manufacture. */
export interface CadMeasures {
  min: number[];
  max: number[];
  volume: number;
  area: number;
  /** The vertex positions (x, y, z) and the triangles (three vertex indices each) of the solid. */
  positions: Float32Array;
  triangles: Uint32Array;
  thin: ThinSection[];
  narrow: ThinSection[];
}

/**
 * Measures a checked document for the report of the design for manufacture. The wall check cuts WALL_SECTIONS
 * sections on each axis. An opening of each section by minWall removes each wall thinner than minWall. A model
 * with no solid rejects with E_INPUT. A closing of each section by minGap fills each gap narrower than minGap.
 */
export function measureCad(document: CadDocument, maxFacets: number, minWall: number, minGap: number): Promise<CadMeasures> {
  return withSolid(document, maxFacets, (solid, build) => {
    if (solid.numTri() === 0) throw new RenderError("E_INPUT", "the model holds no solid");
    const { min, max } = solid.boundingBox();
    const mesh = positionsOf(solid);
    const part = inPartFrame(build, solid, mesh);
    const local = part.solid;
    const size = part.size;
    const localMesh = positionsOf(local);
    // A section cuts across each frame axis but its own. A solid thinner than the minimum wall on such an axis is a
    // thin wall in that section, whatever the size of the section. This keeps the verdict monotonic in the size.
    const thinAcross = (index: number): boolean => size.some((extent, j) => j !== index && extent < minWall * (1 - 1e-6));
    let frame: WallFrame | null | undefined;
    const thin: ThinSection[] = [];
    const narrow: ThinSection[] = [];
    for (const { axis, index, angles, toModel } of SECTION_AXES) {
      const turned = index === 2 ? local : build.keep(local.rotate([...angles]));
      const step = size[index]! / WALL_SECTIONS;
      const origin = part.origin[index]!;
      for (let i = 0; i < WALL_SECTIONS; i++) {
        const at = (i + 0.5) * step;
        const section = sliceOf(build, turned, at);
        if (thinAcross(index)) {
          thin.push({ axis, at: origin + at, area: section.area() });
        } else if (frame?.axes.length !== 0) {
          const thinAt = thinPieces(build, section, minWall).pieces;
          let walls = persistentWalls(build, turned, at, thinAt, minWall);
          if (walls.length > 0) {
            if (frame === undefined) {
              frame = wallFrame(build, local, localMesh, [0, 0, 0], size, minWall);
              if (frame === null && curvedNotchWallsAreWide(build, document.model, minWall)) frame = { axes: [], origin: [0, 0, 0] };
            }
            if (frame !== null) walls = wallRegionsInFrame(walls, frame, at, toModel);
            if (walls.length > 0) thin.push({ axis, at: origin + at, area: areaOf(walls) });
          }
        }
        const gapAt = gapPieces(build, section, minGap).pieces;
        if (gapAt.length > 0 && persists(build, turned, at, gapAt, minGap, gapPieces)) narrow.push({ axis, at: origin + at, area: areaOf(gapAt) });
      }
    }
    return {
      min: [...min],
      max: [...max],
      volume: solid.volume(),
      area: solid.surfaceArea(),
      positions: mesh.positions,
      triangles: Uint32Array.from(mesh.triangles),
      thin,
      narrow,
    };
  });
}

/** The size of a built solid: the corners of its bounding box, its volume and its surface area. */
export interface CadSize {
  min: number[];
  max: number[];
  volume: number;
  area: number;
}

/**
 * Builds the solid of a checked document and returns its size. The function cuts no section and reads no mesh, so its
 * cost is the cost of the build. A model with no solid rejects with E_INPUT.
 */
export function sizeCad(document: CadDocument, maxFacets: number): Promise<CadSize> {
  return withSolid(document, maxFacets, (solid) => {
    const triangles = solid.numTri();
    if (triangles < 1) throw new RenderError("E_INPUT", "the model holds no solid");
    const { min, max } = solid.boundingBox();
    return { min: [...min], max: [...max], volume: solid.volume(), area: solid.surfaceArea() };
  });
}

/**
 * A solid in its part frame: the solid turned to the axes of partAxes and moved so that its bounding box starts at
 * the origin. The size is the size of the box on the frame axes. The origin is the start of the box in the frame
 * coordinates before the move, so a position in the section list is a position on a frame axis. In the world frame,
 * that position is the model coordinate. The turn and the move happen in double precision, before any mesh read.
 */
interface PartFrame {
  solid: Solid;
  size: number[];
  origin: number[];
}

function inPartFrame(build: Build, solid: Solid, mesh: EdgeMesh): PartFrame {
  const axes = partAxes(mesh);
  const matrix = [0, 1, 2, 3].flatMap((c) => [0, 1, 2].map((r) => (c < 3 ? axes[r]![c]! : 0)).concat(c < 3 ? 0 : 1));
  const turned = axes === PART_WORLD ? solid : build.keep(solid.transform(matrix));
  const { min, max } = turned.boundingBox();
  const moved = build.keep(turned.translate(min.map((lo) => -lo)));
  return { solid: moved, size: max.map((hi, i) => hi - min[i]!), origin: [...min] };
}

/** The possible wall intervals of the mesh and the origin of its coordinates in the model. */
interface WallFrame {
  axes: WallProjection[];
  origin: Vec3;
}

/**
 * The frame of the possible wall intervals, or null when the mesh cannot give the intervals. Use local coordinates
 * for a solid far from the origin, because the mesh rounds the coordinates to single precision.
 */
function wallFrame(build: Build, solid: Solid, mesh: EdgeMesh, min: number[], max: number[], minWall: number): WallFrame | null {
  const size = max.map((hi, i) => hi - min[i]!);
  if (!min.some((lo, i) => Math.abs(lo) > size[i]!)) {
    const axes = possibleWallIntervals(mesh, min, max, minWall);
    return axes && { axes, origin: [0, 0, 0] };
  }
  const local = build.keep(solid.translate(min.map((lo) => -lo)));
  const axes = possibleWallIntervals(positionsOf(local), [0, 0, 0], size, minWall);
  return axes && { axes, origin: [min[0]!, min[1]!, min[2]!] };
}

/** The regions that meet a possible wall interval after a move from the section to the frame. */
function wallRegionsInFrame(
  pieces: Section[],
  { axes, origin }: WallFrame,
  at: number,
  toModel: (u: number, v: number, at: number) => Vec3,
): Section[] {
  if (axes.length === 0) return [];
  return pieces.filter((piece) => {
    const points = piece.toPolygons().flatMap((polygon) => polygon.map(([u, v]): Vec3 => {
      const [x, y, z] = toModel(u!, v!, at);
      return [x - origin[0], y - origin[1], z - origin[2]];
    }));
    return intersectsWallIntervals(axes, points);
  });
}

/** True when the axial floors and each constant profile of the curved stock pass the wall check. */
function curvedNotchWallsAreWide(build: Build, model: SolidNode, minWall: number): boolean {
  const profiles = curvedNotchProfiles(model, minWall);
  if (!profiles) return false;
  try {
    const stock = build.solid(profiles.model, null);
    return stock.status() === "NoError"
      && profiles.heights.every((at) => profileLosesOnlyCorners(build, build.keep(stock.slice(at)), minWall));
  } catch {
    return false;
  }
}

/** True when the opening removes only separate convex corners from the profile. */
function profileLosesOnlyCorners(build: Build, profile: Section, minWall: number): boolean {
  const vertices = sectionVertices(build, profile, minWall);
  const opened = wallOpening(build, profile, minWall);
  const removed = simplified(build, build.keep(profile.subtract(opened)), minWall);
  const pieces = removed.decompose().map((piece) => build.keep(piece));
  return pieces.every((piece) => {
    if (piece.area() === 0) return true;
    const held = heldVertices(piece.toPolygons(), vertices, minWall);
    return held.length === 1 && held[0]!.convex;
  });
}

/** The section of a solid at a height. The count of the scan work adds the section and its vertices. */
function sliceOf(build: Build, solid: Solid, height: number): Section {
  const section = build.keep(solid.slice(height));
  countSection();
  countSteps(section.numVert());
  return section;
}

/** An opening of the section that keeps a wall equal to the minimum wall. */
function wallOpening(build: Build, section: Section, minWall: number): Section {
  countSteps(section.numVert());
  const half = (minWall / 2) * (1 - 1e-6);
  return build.keep(build.keep(section.offset(-half, "Round", 2, OFFSET_SEGMENTS)).offset(half, "Round", 2, OFFSET_SEGMENTS));
}

/**
 * The thin pieces of a section: the regions that an opening by minWall removes, and that count. The opening shrinks
 * the section by a little less than half of minWall, so that a wall equal to minWall stays.
 */
function thinPieces(build: Build, section: Section, minWall: number): Found {
  const opened = wallOpening(build, section, minWall);
  const wideIn = (shape: Section): number => (countSteps(shape.numVert() + opened.numVert()), build.keep(shape.intersect(opened)).area());
  return { pieces: countedPieces(build, section, build.keep(section.subtract(opened)), minWall, wideIn, true), wideIn };
}

/**
 * The narrow pieces of a section: the regions that a closing by minGap fills, and that count. The closing grows the
 * section by a little less than half of minGap, so that a slot equal to minGap stays open.
 */
function gapPieces(build: Build, section: Section, minGap: number): Found {
  countSteps(section.numVert());
  const segments = OFFSET_SEGMENTS;
  const half = (minGap / 2) * (1 - 1e-6);
  const closed = build.keep(build.keep(section.offset(half, "Round", 2, segments)).offset(-half, "Round", 2, segments));
  const wideIn = (shape: Section): number => (countSteps(shape.numVert() + closed.numVert()), build.keep(shape.subtract(closed)).area());
  return { pieces: countedPieces(build, section, build.keep(closed.subtract(section)), minGap, wideIn, false), wideIn };
}

/**
 * The pieces that a check finds in a section, and a test against the section. The test gives the area of a piece
 * that the section holds as a wide region. The wide region is wide solid for the wall check and wide space for the
 * gap check.
 */
interface Found {
  pieces: Section[];
  wideIn(piece: Section): number;
}

/** A vertex of a section. A convex vertex turns left, seen along the contour. */
interface SectionVertex {
  x: number;
  y: number;
  convex: boolean;
}

/**
 * The pieces of a removed region that count. An opening of min/200 splits the removed region into parts. A part that
 * holds one vertex of the section is a corner of the opening, at any angle. A part can hold two or more convex
 * vertices and be not longer than 2 min on each axis. Such a part is the region near a vertex of the solid when it
 * also touches the wide region of the section. A separate body or a pin cut on its own does not touch the wide
 * region. A piece with no other part does not count. A piece counts when a part is longer than 0.75 min, or when the
 * piece holds a disc of radius min/8. First, the simplify step removes the slivers of zero width with a reversed
 * winding. A shrink grows such a sliver, so the slivers must go before the tests.
 */
function countedPieces(build: Build, section: Section, removed: Section, min: number, wideIn: (shape: Section) => number, opening: boolean): Section[] {
  const segments = OFFSET_SEGMENTS;
  const vertices = sectionVertices(build, section, min);
  const cleaned = simplified(build, removed, min);
  const pieces: Section[] = [];
  for (const piece of cleaned.decompose()) {
    build.keep(piece);
    let longest = 0;
    let wall = false;
    for (const part of openedParts(build, piece, min)) {
      const polygons = part.toPolygons();
      const held = heldVertices(polygons, vertices, min);
      if (held.length === 1 || (opening && held.filter((v) => v.convex).length === 1)) continue;
      const side = longestSide(polygons);
      if (held.length >= 2 && held.every((v) => v.convex) && side <= 2 * min && bordersWide(build, part, min, wideIn)) continue;
      wall = true;
      longest = Math.max(longest, side);
    }
    if (!wall) continue;
    if (longest > 0.75 * min || build.keep(piece.offset(-min / 8, "Round", 2, segments)).area() > 0) pieces.push(piece);
  }
  return pieces;
}

/** True when a part touches the wide region of its section. A separate body or a pin cut on its own does not touch the wide region. */
function bordersWide(build: Build, part: Section, min: number, wideIn: (shape: Section) => number): boolean {
  return wideIn(build.keep(part.offset(min / 100, "Round", 2, OFFSET_SEGMENTS))) > 0;
}

/** A section or a region with the points of min/1000 removed. */
function simplified(build: Build, shape: Section, min: number): Section {
  countSteps(shape.numVert());
  return build.keep(shape.simplify(min / 1000));
}

/** The vertices of a section, with a grid over their positions, so that a part reads only the vertices near it. */
class SectionVertices {
  private readonly list: readonly SectionVertex[];
  private readonly index: BoxIndex;

  constructor(list: readonly SectionVertex[]) {
    this.list = list;
    this.index = new BoxIndex(list.map((v): Box => ({ minX: v.x, minY: v.y, maxX: v.x, maxY: v.y })));
  }

  /** The vertices in the box, in the order of the list. A vertex on the border of the box is in the box. */
  near(box: Box): SectionVertex[] {
    return this.index.query(box).map((i) => this.list[i]!);
  }
}

/** The vertices of a section, each with the sign of its turn. A Manifold contour keeps the region to its left. */
function sectionVertices(build: Build, section: Section, min: number): SectionVertices {
  const out: SectionVertex[] = [];
  for (const polygon of simplified(build, section, min).toPolygons()) {
    const n = polygon.length;
    for (let i = 0; i < n; i++) {
      const a = polygon[(i + n - 1) % n]!;
      const b = polygon[i]!;
      const c = polygon[(i + 1) % n]!;
      const cross = (b[0]! - a[0]!) * (c[1]! - b[1]!) - (b[1]! - a[1]!) * (c[0]! - b[0]!);
      out.push({ x: b[0]!, y: b[1]!, convex: cross > 0 });
    }
  }
  return new SectionVertices(out);
}

/**
 * The vertices of the section that a small square centred on the vertex meets in the part, given as the polygons of
 * the part. The square has side min/4. A vertex out of the bounding box of the part, grown by min/8, cannot meet the
 * part, so the grid of the vertices does not give it. The edges of the part answer for each square that the grid gives,
 * without a Manifold intersection, which reads each edge of the part for each square.
 */
function heldVertices(polygons: number[][][], vertices: SectionVertices, min: number): SectionVertex[] {
  const box = boxOfPolygons(polygons);
  const reach = min / 8;
  const near = vertices.near({ minX: box.minX - reach, minY: box.minY - reach, maxX: box.maxX + reach, maxY: box.maxY + reach });
  if (near.length === 0) return [];
  const edges = new PartEdges(polygons);
  return near.filter((v) => edges.meetsSquare(v.x, v.y, reach));
}

/** The parts of a piece after an opening by min/200. The opening removes the bridges of zero width and the slivers. */
function openedParts(build: Build, piece: Section, min: number): Section[] {
  const e = min / 200;
  countSteps(piece.numVert());
  const opened = build.keep(build.keep(piece.offset(-e, "Round", 2, OFFSET_SEGMENTS)).offset(e, "Round", 2, OFFSET_SEGMENTS));
  return opened.decompose().map((part) => build.keep(part));
}

/** The bounding box of a section from its bounds. An empty section gives a box with an empty range. */
function boxOfSection(section: Section): Box {
  const { min, max } = section.bounds();
  return { minX: min[0]!, minY: min[1]!, maxX: max[0]!, maxY: max[1]! };
}

/**
 * True when the shape shares an area with a listed section. A section whose box does not meet the box of the shape
 * shares no area with it, so only the sections that the grid gives meet the shape in a Manifold intersection.
 */
function sharesArea(build: Build, index: BoxIndex, list: Section[], shape: Section): boolean {
  for (const i of index.query(boxOfSection(shape))) {
    countSteps(list[i]!.numVert() + shape.numVert());
    if (build.keep(list[i]!.intersect(shape)).area() > 0) return true;
  }
  return false;
}

/** The longest bounding box side of the polygons of a part. */
function longestSide(polygons: number[][][]): number {
  const { minX, minY, maxX, maxY } = boxOfPolygons(polygons);
  return Math.max(0, maxX - minX, maxY - minY);
}

/** The total area of a list of pieces. The pieces are disjoint. */
function areaOf(pieces: Section[]): number {
  return pieces.reduce((sum, piece) => sum + piece.area(), 0);
}

/** The wall regions that the neighboring sections confirm or do not hold mostly as wide solid. */
function persistentWalls(build: Build, turned: Solid, at: number, pieces: Section[], minWall: number): Section[] {
  if (pieces.length === 0) return pieces;

  const neighbors = [at - minWall / 2, at + minWall / 2]
    .map((position) => sliceOf(build, turned, position))
    .filter((section) => section.area() > 0)
    .map((section) => thinPieces(build, section, minWall));
  const nearby = neighbors.flatMap(({ pieces }) => pieces);
  const nearbyIndex = new BoxIndex(nearby.map(boxOfSection));
  return pieces.filter((piece) => {
    const area = piece.area();
    const wideArea = Math.max(0, ...neighbors.map((neighbor) => neighbor.wideIn(piece)));
    if (wideArea <= area / 2) return true;
    const near = build.keep(piece.offset(minWall / 2, "Round", 2, OFFSET_SEGMENTS));
    return sharesArea(build, nearbyIndex, nearby, near);
  });
}

/**
 * True when a piece of the section is a narrow gap. The test looks at the sections at min/2 before and after. A piece
 * is a slant cut when one of these sections holds more than half of the piece as wide space and neither section has
 * a narrow gap within min/2 of the piece.
 */
function persists(
  build: Build,
  turned: Solid,
  at: number,
  pieces: Section[],
  min: number,
  find: (build: Build, section: Section, min: number) => Found,
): boolean {
  const near = pieces.map((piece) => build.keep(piece.offset(min / 2, "Round", 2, OFFSET_SEGMENTS)));
  const covered = pieces.map(() => false);
  for (const other of [at - min / 2, at + min / 2]) {
    const section = sliceOf(build, turned, other);
    if (section.area() === 0) continue;
    const found = find(build, section, min);
    const foundIndex = new BoxIndex(found.pieces.map(boxOfSection));
    for (let i = 0; i < pieces.length; i++) {
      if (sharesArea(build, foundIndex, found.pieces, near[i]!)) return true;
      if (found.wideIn(pieces[i]!) > pieces[i]!.area() / 2) covered[i] = true;
    }
  }
  return covered.some((c) => !c);
}

/**
 * Builds the solid of a checked document and gives the solid to the reader. The build frees every WASM object
 * after the reader returns. A failed operation rejects with E_INPUT. A solid over maxFacets rejects with E_LIMIT.
 */
function withSolid<T>(document: CadDocument, maxFacets: number, read: (solid: Solid, build: Build) => T): Promise<T> {
  return withSolidOf(document.segments ?? DEFAULT_SEGMENTS, maxFacets, (build) => build.model(document.model), read);
}

/**
 * Builds a solid with make and gives the solid to the reader. The build frees every WASM object after the reader
 * returns. A failed operation, in make or in the reader, rejects with E_INPUT. A solid over maxFacets rejects with
 * E_LIMIT. An error of the reader that is not a WASM failure passes through: it is a defect, not a bad input.
 */
async function withSolidOf<T>(
  segments: number,
  maxFacets: number,
  make: (build: Build) => Solid,
  read: (solid: Solid, build: Build) => T,
): Promise<T> {
  const m = await loadManifold();
  const build = new Build(m, segments, maxFacets);
  try {
    let solid: Solid;
    try {
      solid = make(build);
    } catch (error) {
      if (error instanceof RenderError) throw error;
      throw new RenderError("E_INPUT", `the solid operations failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    const status = solid.status();
    if (status !== "NoError") {
      throw new RenderError("E_INPUT", `the solid operations failed: ${String(status)}`);
    }
    build.checkFacets(solid);
    try {
      return read(solid, build);
    } catch (error) {
      // The WASM engine throws a bare number or a ManifoldError. Each is a failure of the solid operations on this model.
      if (typeof error === "number") throw new RenderError("E_INPUT", `the solid operations failed: the solid engine stopped with code ${error}`);
      if (error instanceof build.m.ManifoldError) throw new RenderError("E_INPUT", `the solid operations failed: ${error.message}`);
      throw error;
    }
  } finally {
    build.free();
  }
}

/** Converts the output mesh to flat arrays. Each run of triangles from one original solid becomes one face. */
function toCadMesh(out: ManifoldMesh, colors: Map<number, Rgb | null>, names: Map<number, string | null>, name: string): CadMesh {
  const stride = out.numProp;
  const count = out.vertProperties.length / stride;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  for (let v = 0; v < count; v++) {
    for (let c = 0; c < 3; c++) {
      positions[v * 3 + c] = out.vertProperties[v * stride + c]!;
      normals[v * 3 + c] = out.vertProperties[v * stride + NORMAL_OFFSET + c]!;
    }
  }
  const faces: CadFace[] = [];
  const runIndex = out.runIndex ?? Uint32Array.from([0, out.triVerts.length]);
  const runIds = out.runOriginalID ?? new Uint32Array(runIndex.length - 1);
  for (let r = 0; r + 1 < runIndex.length; r++) {
    const first = runIndex[r]! / 3;
    const last = runIndex[r + 1]! / 3 - 1;
    if (last < first) continue;
    const faceName = names.get(runIds[r]!) ?? null;
    faces.push(faceName === null ? { first, last, color: colors.get(runIds[r]!) ?? null } : { first, last, color: colors.get(runIds[r]!) ?? null, name: faceName });
  }
  return { name, positions, normals, indices: Uint32Array.from(out.triVerts), faces };
}

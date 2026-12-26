/** The mesh builder of the design section "The molecule mesh": one unit sphere and one unit cylinder, copied with transforms. */
import { RenderError } from "../errors.ts";
import type { CadFace, CadMesh } from "../mesh/read.ts";
import { elementData } from "./elements.ts";
import type { Molecule, MoleculeType } from "./model.ts";
import { DETAIL_LEVELS, unitCylinder, unitSphere, type UnitShape } from "./shapes.ts";

import { MOLECULE_STYLES } from "../options.ts";

export { MOLECULE_STYLES };
/** One style of a molecule drawing. */
export type MoleculeStyle = (typeof MOLECULE_STYLES)[number];

/** The options of a molecule drawing, after the check. */
export interface MoleculeOptions {
  /** The style. With no style, the atom count selects `ball-stick` or `stick`. */
  style?: MoleculeStyle;
  /** Whether the hydrogen atoms show. */
  hydrogens: boolean;
  /** Whether the atoms of a residue `HOH` show. */
  water: boolean;
}

/** The most triangles of a mesh at a level finer than the coarsest level. */
export const DETAIL_BUDGET = 400000;
/** With no style, a source of more shown atoms than this count draws as `stick`. */
export const AUTO_STICK_ATOMS = 2000;
/** The radius of a sphere of the style `ball-stick`, as a factor of the display radius. */
export const BALL_FACTOR = 0.25;
/** The radius of a bond of the style `ball-stick`, in angstrom. */
export const BALL_BOND_RADIUS = 0.1;
/** The radius of an atom and of a bond of the style `stick`, in angstrom. */
export const STICK_RADIUS = 0.15;
/** The radius of an edge of the unit cell, in angstrom. */
export const CELL_EDGE_RADIUS = 0.04;
/** The colour of the edges of the unit cell: a dark grey. */
export const CELL_COLOR: [number, number, number] = [0.35, 0.35, 0.35];
/** The residue name of a water molecule in a PDB file. */
const WATER = "HOH";

/**
 * Checks the options of a molecule drawing. An unknown key or a bad value rejects with E_INPUT. Only `pdb` takes
 * `water`. A key with the value undefined counts as absent.
 */
export function readMoleculeOptions(type: MoleculeType, options: Record<string, unknown>): MoleculeOptions {
  const out: MoleculeOptions = { hydrogens: true, water: false };
  for (const [key, value] of Object.entries(options)) {
    if (key === "style") {
      if (value === undefined) continue;
      if (!(MOLECULE_STYLES as readonly unknown[]).includes(value)) throw new RenderError("E_INPUT", "option style must be ball-stick, spacefill or stick");
      out.style = value as MoleculeStyle;
    } else if (key === "hydrogens" || (key === "water" && type === "pdb")) {
      if (value === undefined) continue;
      if (typeof value !== "boolean") throw new RenderError("E_INPUT", `option ${key} must be true or false`);
      out[key] = value;
    } else {
      throw new RenderError("E_INPUT", `${type} takes no option ${key}`);
    }
  }
  return out;
}

/**
 * Selects the level of detail of a mesh of the given numbers of spheres and of cylinders. The result is the finest
 * level whose triangle count is not over the budget and not over the facet limit. When no level meets that rule, the
 * result is the coarsest level, if its count is not over the facet limit. In each other case, the call rejects with E_LIMIT.
 */
export function chooseDetail(spheres: number, cylinders: number, maxFacets: number): number {
  const coarsest = DETAIL_LEVELS.length - 1;
  for (let level = 0; level <= coarsest; level++) {
    const triangles = spheres * DETAIL_LEVELS[level]!.sphere + cylinders * DETAIL_LEVELS[level]!.cylinder;
    if (triangles <= maxFacets && (triangles <= DETAIL_BUDGET || level === coarsest)) return level;
    if (level === coarsest) {
      throw new RenderError("E_LIMIT", `the molecule mesh needs ${triangles} triangles at the coarsest detail; the limit maxCadFacets is ${maxFacets}`, { limit: "maxCadFacets" });
    }
  }
  return coarsest;
}

/** The result of the mesh builder. */
export interface MoleculeMesh {
  mesh: CadMesh;
  warnings: string[];
  /** The level of detail of the mesh. Level 0 is the finest. */
  detail: number;
  /** The style of the drawing. */
  style: MoleculeStyle;
}

type Vec = readonly [number, number, number];

/** The writer of the output arrays: it copies a unit shape with a transform. */
interface Writer {
  positions: Float32Array;
  indices: Uint32Array;
  vertex: number;
  index: number;
}

/** Copies the unit sphere to the centre with the radius. */
function putSphere(out: Writer, shape: UnitShape, centre: Vec, radius: number): void {
  const base = out.vertex;
  for (let i = 0; i < shape.positions.length; i += 3) {
    out.positions[3 * out.vertex] = centre[0] + radius * shape.positions[i]!;
    out.positions[3 * out.vertex + 1] = centre[1] + radius * shape.positions[i + 1]!;
    out.positions[3 * out.vertex + 2] = centre[2] + radius * shape.positions[i + 2]!;
    out.vertex += 1;
  }
  for (let i = 0; i < shape.indices.length; i++) out.indices[out.index++] = base + shape.indices[i]!;
}

/** Copies the unit cylinder so that its axis goes from `from` to `to`, with the radius. Two equal points give a ring. */
function putCylinder(out: Writer, shape: UnitShape, from: Vec, to: Vec, radius: number): void {
  let wx = to[0] - from[0];
  let wy = to[1] - from[1];
  let wz = to[2] - from[2];
  const length = Math.hypot(wx, wy, wz);
  if (length > 1e-9) {
    wx /= length;
    wy /= length;
    wz /= length;
  } else {
    wx = 0;
    wy = 0;
    wz = 1;
  }
  // The first side axis is at a right angle to the axis: the cross product of a helper axis and the axis.
  const helper: Vec = Math.abs(wx) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  let ux = helper[1] * wz - helper[2] * wy;
  let uy = helper[2] * wx - helper[0] * wz;
  let uz = helper[0] * wy - helper[1] * wx;
  const side = Math.hypot(ux, uy, uz);
  ux /= side;
  uy /= side;
  uz /= side;
  // The second side axis is the cross product of the axis and the first side axis, so the three make a right-handed set.
  const vx = wy * uz - wz * uy;
  const vy = wz * ux - wx * uz;
  const vz = wx * uy - wy * ux;
  const base = out.vertex;
  for (let i = 0; i < shape.positions.length; i += 3) {
    const x = radius * shape.positions[i]!;
    const y = radius * shape.positions[i + 1]!;
    const z = length * shape.positions[i + 2]!;
    out.positions[3 * out.vertex] = from[0] + x * ux + y * vx + z * wx;
    out.positions[3 * out.vertex + 1] = from[1] + x * uy + y * vy + z * wy;
    out.positions[3 * out.vertex + 2] = from[2] + x * uz + y * vz + z * wz;
    out.vertex += 1;
  }
  for (let i = 0; i < shape.indices.length; i++) out.indices[out.index++] = base + shape.indices[i]!;
}

/** The 12 edges of a unit cell, as pairs of corners. */
function cellEdges(vectors: readonly [Vec, Vec, Vec]): [Vec, Vec][] {
  const corner = (i: number, j: number, k: number): Vec => [
    i * vectors[0][0] + j * vectors[1][0] + k * vectors[2][0],
    i * vectors[0][1] + j * vectors[1][1] + k * vectors[2][1],
    i * vectors[0][2] + j * vectors[1][2] + k * vectors[2][2],
  ];
  const edges: [Vec, Vec][] = [];
  for (const p of [0, 1]) {
    for (const q of [0, 1]) {
      edges.push([corner(0, p, q), corner(1, p, q)], [corner(p, 0, q), corner(p, 1, q)], [corner(p, q, 0), corner(p, q, 1)]);
    }
  }
  return edges;
}

/**
 * Builds the mesh of a molecule. The bonds are pairs of positions in the atom list. The builder counts the triangles
 * and selects the level of detail before it allocates the mesh. A count over `maxFacets` at the coarsest level rejects
 * with E_LIMIT, and a source with no shown atom rejects with E_INPUT.
 */
export function buildMoleculeMesh(molecule: Molecule, bonds: readonly (readonly [number, number])[], options: MoleculeOptions, maxFacets: number): MoleculeMesh {
  const atoms = molecule.atoms;
  const shown = new Uint8Array(atoms.length);
  let spheres = 0;
  for (let i = 0; i < atoms.length; i++) {
    const atom = atoms[i]!;
    if ((!options.hydrogens && atom.element === "H") || (!options.water && atom.residue === WATER)) continue;
    shown[i] = 1;
    spheres += 1;
  }
  if (spheres === 0) throw new RenderError("E_INPUT", `the ${molecule.type} source has no atom to draw with these options`);
  const warnings: string[] = [];
  let style = options.style;
  if (style === undefined) {
    style = spheres > AUTO_STICK_ATOMS ? "stick" : "ball-stick";
    if (style === "stick") {
      warnings.push(`the source has ${spheres} atoms to draw, more than ${AUTO_STICK_ATOMS}; the style is stick. Set the option style to select another style`);
    }
  }

  /** The atoms and the half bonds of each element, in the order of the first shown atom of the element. */
  const groups = new Map<string, { atoms: number[]; halves: [number, number][] }>();
  for (let i = 0; i < atoms.length; i++) {
    if (shown[i] === 0) continue;
    const group = groups.get(atoms[i]!.element);
    if (group === undefined) groups.set(atoms[i]!.element, { atoms: [i], halves: [] });
    else group.atoms.push(i);
  }
  let halves = 0;
  if (style !== "spacefill") {
    for (const [a, b] of bonds) {
      if (shown[a] === 0 || shown[b] === 0) continue;
      groups.get(atoms[a]!.element)!.halves.push([a, b]);
      groups.get(atoms[b]!.element)!.halves.push([b, a]);
      halves += 2;
    }
  }
  const edges = molecule.cell === undefined ? [] : cellEdges(molecule.cell.vectors);
  const cylinders = halves + edges.length;
  const detail = chooseDetail(spheres, cylinders, maxFacets);
  const sphere = unitSphere(detail);
  const cylinder = unitCylinder(detail);
  const out: Writer = {
    positions: new Float32Array(spheres * sphere.positions.length + cylinders * cylinder.positions.length),
    indices: new Uint32Array(spheres * sphere.indices.length + cylinders * cylinder.indices.length),
    vertex: 0,
    index: 0,
  };
  const bondRadius = style === "stick" ? STICK_RADIUS : BALL_BOND_RADIUS;
  const faces: CadFace[] = [];
  for (const [symbol, group] of groups) {
    const data = elementData(symbol);
    const radius = style === "stick" ? STICK_RADIUS : style === "spacefill" ? data.display : BALL_FACTOR * data.display;
    const first = out.index / 3;
    for (const i of group.atoms) putSphere(out, sphere, [atoms[i]!.x, atoms[i]!.y, atoms[i]!.z], radius);
    for (const [a, b] of group.halves) {
      const from = atoms[a]!;
      const to = atoms[b]!;
      putCylinder(out, cylinder, [from.x, from.y, from.z], [(from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2], bondRadius);
    }
    faces.push({ first, last: out.index / 3 - 1, color: data.color, name: symbol });
  }
  if (edges.length > 0) {
    const first = out.index / 3;
    for (const [from, to] of edges) putCylinder(out, cylinder, from, to, CELL_EDGE_RADIUS);
    faces.push({ first, last: out.index / 3 - 1, color: CELL_COLOR, name: "cell" });
  }
  const mesh: CadMesh = { name: molecule.title ?? `${molecule.type} molecule`, positions: out.positions, normals: undefined, indices: out.indices, faces };
  return { mesh, warnings, detail, style };
}

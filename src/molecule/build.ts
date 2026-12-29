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

/** Cached immutable unit shapes by detail level so buildMoleculeMesh avoids regenerating them per render. */
const CACHED_SPHERES: Array<UnitShape | undefined> = [undefined, undefined, undefined, undefined];
const CACHED_CYLINDERS: Array<UnitShape | undefined> = [undefined, undefined, undefined, undefined];

function cachedSphere(detail: number): UnitShape {
  return (CACHED_SPHERES[detail] ??= unitSphere(detail));
}

function cachedCylinder(detail: number): UnitShape {
  return (CACHED_CYLINDERS[detail] ??= unitCylinder(detail));
}

/** Copies the unit sphere to the centre with the radius, returning the updated index offset. */
function putSphere(
  outPos: Float32Array,
  outIdx: Uint32Array,
  sPos: Float64Array,
  sIdx: Uint32Array,
  base: number,
  io: number,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
): number {
  const sPosLen = sPos.length;
  const sIdxLen = sIdx.length;
  let vp = base * 3;
  for (let i = 0; i < sPosLen; i += 3) {
    outPos[vp] = cx + radius * sPos[i]!;
    outPos[vp + 1] = cy + radius * sPos[i + 1]!;
    outPos[vp + 2] = cz + radius * sPos[i + 2]!;
    vp += 3;
  }
  for (let i = 0; i < sIdxLen; i++) {
    outIdx[io++] = base + sIdx[i]!;
  }
  return io;
}

/** Copies the unit cylinder so that its axis goes from `from` to `to`, with the radius. Two equal points give a ring. */
function putCylinder(
  outPos: Float32Array,
  outIdx: Uint32Array,
  sPos: Float64Array,
  sIdx: Uint32Array,
  base: number,
  io: number,
  fx: number,
  fy: number,
  fz: number,
  tx: number,
  ty: number,
  tz: number,
  radius: number,
): number {
  let wx = tx - fx;
  let wy = ty - fy;
  let wz = tz - fz;
  const length = Math.sqrt(wx * wx + wy * wy + wz * wz);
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
  let ux: number;
  let uy: number;
  let uz: number;
  if (Math.abs(wx) < 0.9) {
    // helper = [1, 0, 0]
    ux = 0;
    uy = -wz;
    uz = wy;
  } else {
    // helper = [0, 1, 0]
    ux = wz;
    uy = 0;
    uz = -wx;
  }
  const side = Math.sqrt(ux * ux + uy * uy + uz * uz);
  ux /= side;
  uy /= side;
  uz /= side;
  // The second side axis is the cross product of the axis and the first side axis, so the three make a right-handed set.
  const vx = wy * uz - wz * uy;
  const vy = wz * ux - wx * uz;
  const vz = wx * uy - wy * ux;

  // Unit cylinder has two rings of `halfLen` floats: z=0 for the first ring, z=1 for the second ring.
  const halfPos = sPos.length >> 1;
  const lwx = length * wx;
  const lwy = length * wy;
  const lwz = length * wz;
  let vp0 = base * 3;
  let vp1 = vp0 + halfPos;
  for (let i = 0; i < halfPos; i += 3) {
    const x = radius * sPos[i]!;
    const y = radius * sPos[i + 1]!;
    const px = fx + x * ux + y * vx;
    const py = fy + x * uy + y * vy;
    const pz = fz + x * uz + y * vz;
    outPos[vp0] = px;
    outPos[vp0 + 1] = py;
    outPos[vp0 + 2] = pz;
    outPos[vp1] = px + lwx;
    outPos[vp1 + 1] = py + lwy;
    outPos[vp1 + 2] = pz + lwz;
    vp0 += 3;
    vp1 += 3;
  }
  const sIdxLen = sIdx.length;
  for (let i = 0; i < sIdxLen; i++) {
    outIdx[io++] = base + sIdx[i]!;
  }
  return io;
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

  /** The atoms and the half bonds (flat [a, b, ...]) of each element, in the order of the first shown atom of the element. */
  const groupIndexBySymbol = new Map<string, number>();
  const groupSymbols: string[] = [];
  const groupAtoms: number[][] = [];
  const groupHalves: number[][] = [];
  const atomGroup = new Int32Array(atoms.length);
  for (let i = 0; i < atoms.length; i++) {
    if (shown[i] === 0) continue;
    const symbol = atoms[i]!.element;
    let gi = groupIndexBySymbol.get(symbol);
    if (gi === undefined) {
      gi = groupSymbols.length;
      groupIndexBySymbol.set(symbol, gi);
      groupSymbols.push(symbol);
      groupAtoms.push([i]);
      groupHalves.push([]);
    } else {
      groupAtoms[gi]!.push(i);
    }
    atomGroup[i] = gi;
  }
  let halves = 0;
  if (style !== "spacefill") {
    for (let i = 0; i < bonds.length; i++) {
      const bond = bonds[i]!;
      const a = bond[0];
      const b = bond[1];
      if (shown[a] === 0 || shown[b] === 0) continue;
      groupHalves[atomGroup[a]!]!.push(a, b);
      groupHalves[atomGroup[b]!]!.push(b, a);
      halves += 2;
    }
  }
  const edges = molecule.cell === undefined ? [] : cellEdges(molecule.cell.vectors);
  const cylinders = halves + edges.length;
  const detail = chooseDetail(spheres, cylinders, maxFacets);
  const sphere = cachedSphere(detail);
  const cylinder = cachedCylinder(detail);
  const sPos = sphere.positions;
  const sIdx = sphere.indices;
  const sVerts = sPos.length / 3;
  const cPos = cylinder.positions;
  const cIdx = cylinder.indices;
  const cVerts = cPos.length / 3;
  const positions = new Float32Array(spheres * sPos.length + cylinders * cPos.length);
  const indices = new Uint32Array(spheres * sIdx.length + cylinders * cIdx.length);
  let vertex = 0;
  let index = 0;

  const bondRadius = style === "stick" ? STICK_RADIUS : BALL_BOND_RADIUS;
  const faces: CadFace[] = [];
  for (let gi = 0; gi < groupSymbols.length; gi++) {
    const symbol = groupSymbols[gi]!;
    const data = elementData(symbol);
    const radius = style === "stick" ? STICK_RADIUS : style === "spacefill" ? data.display : BALL_FACTOR * data.display;
    const first = index / 3;
    const gAtoms = groupAtoms[gi]!;
    for (let k = 0; k < gAtoms.length; k++) {
      const atom = atoms[gAtoms[k]!]!;
      index = putSphere(positions, indices, sPos, sIdx, vertex, index, atom.x, atom.y, atom.z, radius);
      vertex += sVerts;
    }
    const gHalves = groupHalves[gi]!;
    for (let k = 0; k < gHalves.length; k += 2) {
      const from = atoms[gHalves[k]!]!;
      const to = atoms[gHalves[k + 1]!]!;
      index = putCylinder(
        positions,
        indices,
        cPos,
        cIdx,
        vertex,
        index,
        from.x,
        from.y,
        from.z,
        (from.x + to.x) * 0.5,
        (from.y + to.y) * 0.5,
        (from.z + to.z) * 0.5,
        bondRadius,
      );
      vertex += cVerts;
    }
    faces.push({ first, last: index / 3 - 1, color: data.color, name: symbol });
  }
  if (edges.length > 0) {
    const first = index / 3;
    for (let k = 0; k < edges.length; k++) {
      const [from, to] = edges[k]!;
      index = putCylinder(positions, indices, cPos, cIdx, vertex, index, from[0], from[1], from[2], to[0], to[1], to[2], CELL_EDGE_RADIUS);
      vertex += cVerts;
    }
    faces.push({ first, last: index / 3 - 1, color: CELL_COLOR, name: "cell" });
  }
  const mesh: CadMesh = { name: molecule.title ?? `${molecule.type} molecule`, positions, normals: undefined, indices, faces };
  return { mesh, warnings, detail, style };
}

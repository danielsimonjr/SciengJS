/** The bond search of the design section "Bonds": the distance rule on a uniform grid of cells. */
import { RenderError } from "../errors.ts";
import { elementData } from "./elements.ts";
import type { Molecule, MoleculeAtom } from "./model.ts";

/** Two atoms have a bond when their distance is under this factor times the sum of their covalent radii. */
export const BOND_FACTOR = 1.2;
/** Two atoms have a bond only when their distance is over this value, in angstrom. */
export const MIN_BOND = 0.4;
/** The smallest edge of a cell of the grid, in angstrom. */
export const MIN_CELL = 2;
/** The most comparisons of the search for each atom. A search over this count rejects with E_LIMIT. */
export const MAX_COMPARISONS_PER_ATOM = 1500;
/** The most computed bonds for each atom, as a mean. A search over this count rejects with E_LIMIT. */
export const MAX_BONDS_PER_ATOM = 16;

/** Upper bound on total grid cells for using a direct flat Int32Array instead of a sparse Map. */
const MAX_FLAT_GRID_CELLS = 1_000_000;

/** The result of a bond search. */
export interface BondSearch {
  /** The bonds as pairs of positions in the atom list, the smaller position first. The list is sorted. */
  bonds: [number, number][];
  /** The number of the atom pairs that the search compared. */
  comparisons: number;
}

/**
 * Finds the bonds of the atoms from their distances. The search puts each atom in a cell of a uniform grid and compares
 * it with the atoms of its cell and of the 26 cells around it. Atoms that are too dense reject with E_LIMIT.
 */
export function findBonds(atoms: readonly MoleculeAtom[]): BondSearch {
  const count = atoms.length;
  if (count === 0) return { bonds: [], comparisons: 0 };
  const xs = new Float64Array(count);
  const ys = new Float64Array(count);
  const zs = new Float64Array(count);
  const reach = new Float64Array(count);
  let longest = 0;
  let lowX = Infinity;
  let lowY = Infinity;
  let lowZ = Infinity;
  for (let i = 0; i < count; i++) {
    const atom = atoms[i]!;
    const x = atom.x;
    const y = atom.y;
    const z = atom.z;
    xs[i] = x;
    ys[i] = y;
    zs[i] = z;
    const r = BOND_FACTOR * elementData(atom.element).covalent;
    reach[i] = r;
    if (r > longest) longest = r;
    if (x < lowX) lowX = x;
    if (y < lowY) lowY = y;
    if (z < lowZ) lowZ = z;
  }
  const edge = Math.max(MIN_CELL, 2 * longest);
  const invEdge = 1 / edge;
  const cellOf = new Int32Array(3 * count);
  let sizeX = 1;
  let sizeY = 1;
  let sizeZ = 1;
  for (let i = 0; i < count; i++) {
    const cx = Math.floor((xs[i]! - lowX) * invEdge);
    const cy = Math.floor((ys[i]! - lowY) * invEdge);
    const cz = Math.floor((zs[i]! - lowZ) * invEdge);
    const base = 3 * i;
    cellOf[base] = cx;
    cellOf[base + 1] = cy;
    cellOf[base + 2] = cz;
    if (cx + 1 > sizeX) sizeX = cx + 1;
    if (cy + 1 > sizeY) sizeY = cy + 1;
    if (cz + 1 > sizeZ) sizeZ = cz + 1;
  }

  /** The atom before each atom in the list of its cell, or -1. */
  const before = new Int32Array(count);
  const maxComparisons = MAX_COMPARISONS_PER_ATOM * count;
  const maxBonds = MAX_BONDS_PER_ATOM * count;
  const minSq = MIN_BOND * MIN_BOND;
  const totalCells = sizeX * sizeY * sizeZ;
  const useFlat = totalCells <= MAX_FLAT_GRID_CELLS;
  const flatHead = useFlat ? new Int32Array(totalCells).fill(-1) : undefined;
  const mapHead = useFlat ? undefined : new Map<number, number>();
  const planeStride = sizeX * sizeY;

  let cap = Math.max(64, count * 4);
  let bondA = new Int32Array(cap);
  let bondB = new Int32Array(cap);
  const counts = new Int32Array(count);
  let bondCount = 0;
  let comparisons = 0;

  for (let i = 0; i < count; i++) {
    const ax = xs[i]!;
    const ay = ys[i]!;
    const az = zs[i]!;
    const ri = reach[i]!;
    const base = 3 * i;
    const cx = cellOf[base]!;
    const cy = cellOf[base + 1]!;
    const cz = cellOf[base + 2]!;
    const zMin = cz > 0 ? cz - 1 : 0;
    const zMax = cz + 1 < sizeZ ? cz + 1 : sizeZ - 1;
    const yMin = cy > 0 ? cy - 1 : 0;
    const yMax = cy + 1 < sizeY ? cy + 1 : sizeY - 1;
    const xMin = cx > 0 ? cx - 1 : 0;
    const xMax = cx + 1 < sizeX ? cx + 1 : sizeX - 1;

    if (flatHead !== undefined) {
      for (let z = zMin; z <= zMax; z++) {
        const zBase = z * planeStride;
        for (let y = yMin; y <= yMax; y++) {
          const yzBase = zBase + y * sizeX;
          for (let x = xMin; x <= xMax; x++) {
            for (let j = flatHead[yzBase + x]!; j !== -1; j = before[j]!) {
              comparisons += 1;
              const dx = ax - xs[j]!;
              const dy = ay - ys[j]!;
              const dz = az - zs[j]!;
              const square = dx * dx + dy * dy + dz * dz;
              const limit = ri + reach[j]!;
              if (square < limit * limit && square > minSq) {
                if (bondCount === cap) {
                  cap *= 2;
                  const nextA = new Int32Array(cap);
                  const nextB = new Int32Array(cap);
                  nextA.set(bondA);
                  nextB.set(bondB);
                  bondA = nextA;
                  bondB = nextB;
                }
                bondA[bondCount] = j;
                bondB[bondCount] = i;
                counts[j] = counts[j]! + 1;
                bondCount++;
              }
            }
          }
        }
      }
    } else {
      for (let z = zMin; z <= zMax; z++) {
        for (let y = yMin; y <= yMax; y++) {
          const yz = sizeX * (y + sizeY * z);
          for (let x = xMin; x <= xMax; x++) {
            for (let j = mapHead!.get(x + yz) ?? -1; j !== -1; j = before[j]!) {
              comparisons += 1;
              const dx = ax - xs[j]!;
              const dy = ay - ys[j]!;
              const dz = az - zs[j]!;
              const square = dx * dx + dy * dy + dz * dz;
              const limit = ri + reach[j]!;
              if (square < limit * limit && square > minSq) {
                if (bondCount === cap) {
                  cap *= 2;
                  const nextA = new Int32Array(cap);
                  const nextB = new Int32Array(cap);
                  nextA.set(bondA);
                  nextB.set(bondB);
                  bondA = nextA;
                  bondB = nextB;
                }
                bondA[bondCount] = j;
                bondB[bondCount] = i;
                counts[j] = counts[j]! + 1;
                bondCount++;
              }
            }
          }
        }
      }
    }

    if (comparisons > maxComparisons) {
      throw new RenderError("E_LIMIT", `the bond search made more than ${MAX_COMPARISONS_PER_ATOM} comparisons for each atom; the atoms are too dense`, { limit: "unregistered" });
    }
    if (bondCount > maxBonds) {
      throw new RenderError("E_LIMIT", `the bond search found more than ${MAX_BONDS_PER_ATOM} bonds for each atom; the atoms are too dense`, { limit: "unregistered" });
    }
    if (flatHead !== undefined) {
      const key = cx + cy * sizeX + cz * planeStride;
      before[i] = flatHead[key]!;
      flatHead[key] = i;
    } else {
      const key = cx + sizeX * (cy + sizeY * cz);
      before[i] = mapHead!.get(key) ?? -1;
      mapHead!.set(key, i);
    }
  }

  // Because i increases strictly across the outer loop and each pair (j, i) is discovered once,
  // entries with the same j already arrive in strictly increasing i order. Counting sort by j
  // produces the exact lexicographically sorted list in O(count + bondCount) time.
  const offsets = new Int32Array(count);
  let sum = 0;
  for (let i = 0; i < count; i++) {
    offsets[i] = sum;
    sum += counts[i]!;
  }
  const bonds = new Array<[number, number]>(bondCount);
  for (let k = 0; k < bondCount; k++) {
    const a = bondA[k]!;
    const pos = offsets[a]!;
    offsets[a] = pos + 1;
    bonds[pos] = [a, bondB[k]!];
  }
  return { bonds, comparisons };
}

/** The bonds of a molecule: the explicit bonds first, then the computed bonds. */
export interface MoleculeBonds {
  bonds: [number, number][];
  /** The number of the explicit bonds at the start of the list. */
  explicit: number;
}

/**
 * The bonds of a molecule. The explicit bonds of the source are kept. A computed bond is kept when one of its two
 * atoms, or each of them, has no explicit bond.
 */
export function moleculeBonds(molecule: Molecule): MoleculeBonds {
  const computed = findBonds(molecule.atoms).bonds;
  if (molecule.explicitBonds.length === 0) return { bonds: computed, explicit: 0 };
  const bound = new Uint8Array(molecule.atoms.length);
  for (let i = 0; i < molecule.explicitBonds.length; i++) {
    const bond = molecule.explicitBonds[i]!;
    bound[bond[0]] = 1;
    bound[bond[1]] = 1;
  }
  const bonds = [...molecule.explicitBonds];
  for (let i = 0; i < computed.length; i++) {
    const bond = computed[i]!;
    if (bound[bond[0]] === 0 || bound[bond[1]] === 0) bonds.push(bond);
  }
  return { bonds, explicit: molecule.explicitBonds.length };
}

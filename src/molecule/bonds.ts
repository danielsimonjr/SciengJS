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
  const reach = new Float64Array(count);
  let longest = 0;
  const low = [Infinity, Infinity, Infinity];
  for (let i = 0; i < count; i++) {
    const atom = atoms[i]!;
    reach[i] = BOND_FACTOR * elementData(atom.element).covalent;
    longest = Math.max(longest, reach[i]!);
    low[0] = Math.min(low[0]!, atom.x);
    low[1] = Math.min(low[1]!, atom.y);
    low[2] = Math.min(low[2]!, atom.z);
  }
  const edge = Math.max(MIN_CELL, 2 * longest);
  const cellOf = new Int32Array(3 * count);
  const size = [1, 1, 1];
  for (let i = 0; i < count; i++) {
    const atom = atoms[i]!;
    cellOf[3 * i] = Math.floor((atom.x - low[0]!) / edge);
    cellOf[3 * i + 1] = Math.floor((atom.y - low[1]!) / edge);
    cellOf[3 * i + 2] = Math.floor((atom.z - low[2]!) / edge);
    for (let k = 0; k < 3; k++) size[k] = Math.max(size[k]!, cellOf[3 * i + k]! + 1);
  }
  /** The last atom of each cell that holds an atom, by the number of the cell. */
  const head = new Map<number, number>();
  /** The atom before each atom in the list of its cell, or -1. */
  const before = new Int32Array(count);
  const bonds: [number, number][] = [];
  let comparisons = 0;
  for (let i = 0; i < count; i++) {
    const atom = atoms[i]!;
    const cx = cellOf[3 * i]!;
    const cy = cellOf[3 * i + 1]!;
    const cz = cellOf[3 * i + 2]!;
    for (let z = Math.max(0, cz - 1); z <= cz + 1 && z < size[2]!; z++) {
      for (let y = Math.max(0, cy - 1); y <= cy + 1 && y < size[1]!; y++) {
        for (let x = Math.max(0, cx - 1); x <= cx + 1 && x < size[0]!; x++) {
          for (let j = head.get(x + size[0]! * (y + size[1]! * z)) ?? -1; j !== -1; j = before[j]!) {
            comparisons += 1;
            const other = atoms[j]!;
            const dx = atom.x - other.x;
            const dy = atom.y - other.y;
            const dz = atom.z - other.z;
            const square = dx * dx + dy * dy + dz * dz;
            const limit = reach[i]! + reach[j]!;
            if (square < limit * limit && square > MIN_BOND * MIN_BOND) bonds.push([j, i]);
          }
        }
      }
    }
    if (comparisons > MAX_COMPARISONS_PER_ATOM * count) {
      throw new RenderError("E_LIMIT", `the bond search made more than ${MAX_COMPARISONS_PER_ATOM} comparisons for each atom; the atoms are too dense`, { limit: "unregistered" });
    }
    if (bonds.length > MAX_BONDS_PER_ATOM * count) {
      throw new RenderError("E_LIMIT", `the bond search found more than ${MAX_BONDS_PER_ATOM} bonds for each atom; the atoms are too dense`, { limit: "unregistered" });
    }
    const key = cx + size[0]! * (cy + size[1]! * cz);
    before[i] = head.get(key) ?? -1;
    head.set(key, i);
  }
  bonds.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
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
  for (const [a, b] of molecule.explicitBonds) {
    bound[a] = 1;
    bound[b] = 1;
  }
  const bonds = [...molecule.explicitBonds];
  for (const bond of computed) if (bound[bond[0]] === 0 || bound[bond[1]] === 0) bonds.push(bond);
  return { bonds, explicit: molecule.explicitBonds.length };
}

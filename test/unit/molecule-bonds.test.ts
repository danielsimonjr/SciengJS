// The bond search of the design section "Bonds": the distance rule, the grid of cells and the count of comparisons.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BOND_FACTOR, MAX_BONDS_PER_ATOM, MAX_COMPARISONS_PER_ATOM, MIN_BOND, findBonds, moleculeBonds } from "../../src/molecule/bonds.ts";
import type { MoleculeAtom } from "../../src/molecule/model.ts";
import { readXyz } from "../../src/molecule/read-xyz.ts";

const corpus = (file: string): string => readFileSync(fileURLToPath(new URL(`../corpus/molecule/${file}`, import.meta.url)), "utf8");
const atom = (element: string, x: number, y = 0, z = 0): MoleculeAtom => ({ element, x, y, z });

/** The search that compares each pair of atoms. */
function everyPair(atoms: MoleculeAtom[]): [number, number][] {
  const radius: Record<string, number> = { H: 0.31, C: 0.76, O: 0.66, Cs: 2.44 };
  const out: [number, number][] = [];
  for (let i = 0; i < atoms.length; i++) {
    for (let j = i + 1; j < atoms.length; j++) {
      const d = Math.hypot(atoms[i]!.x - atoms[j]!.x, atoms[i]!.y - atoms[j]!.y, atoms[i]!.z - atoms[j]!.z);
      if (d < 1.2 * (radius[atoms[i]!.element]! + radius[atoms[j]!.element]!) && d > 0.4) out.push([i, j]);
    }
  }
  return out;
}

/** A repeatable source of numbers in [0, 1). */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** A cloud of carbon atoms in a cube, with one atom for each 20 cubic angstrom. */
function cloud(count: number, seed: number, elements = ["C"]): MoleculeAtom[] {
  const next = random(seed);
  const side = Math.cbrt(count * 20);
  return Array.from({ length: count }, (_, i) => atom(elements[i % elements.length]!, next() * side, next() * side, next() * side));
}

describe("the distance rule", () => {
  test("the constants of the design", () => {
    expect([BOND_FACTOR, MIN_BOND, MAX_COMPARISONS_PER_ATOM, MAX_BONDS_PER_ATOM]).toEqual([1.2, 0.4, 1500, 16]);
  });

  test("water has two O-H bonds and no H-H bond", () => {
    expect(findBonds(readXyz(corpus("water.xyz")).atoms).bonds).toEqual([[0, 1], [0, 2]]);
  });

  test("methane has four bonds and benzene has twelve", () => {
    expect(findBonds(readXyz(corpus("methane.xyz")).atoms).bonds).toEqual([[0, 1], [0, 2], [0, 3], [0, 4]]);
    expect(findBonds(readXyz(corpus("benzene.xyz")).atoms).bonds).toEqual([[0, 1], [0, 5], [0, 6], [1, 2], [1, 7], [2, 3], [2, 8], [3, 4], [3, 9], [4, 5], [4, 10], [5, 11]]);
  });

  test("a bond needs a distance under 1.2 times the sum of the covalent radii", () => {
    // Two carbon atoms: the limit is 1.2 * 1.52 = 1.824.
    expect(findBonds([atom("C", 0), atom("C", 1.823)]).bonds).toEqual([[0, 1]]);
    expect(findBonds([atom("C", 0), atom("C", 1.824)]).bonds).toEqual([]);
    expect(findBonds([atom("C", 0), atom("C", 1.825)]).bonds).toEqual([]);
    // A carbon atom and a hydrogen atom: the limit is 1.2 * 1.07 = 1.284.
    expect(findBonds([atom("C", 0), atom("H", 0, 1.28)]).bonds).toEqual([[0, 1]]);
    expect(findBonds([atom("H", 0, 0, 1.29), atom("C", 0)]).bonds).toEqual([]);
  });

  test("a distance of exactly the limit is no bond", () => {
    const limit = 1.2 * 0.76 + 1.2 * 0.76;
    expect(findBonds([atom("C", 0), atom("C", limit)]).bonds).toEqual([]);
    expect(findBonds([atom("C", 0), atom("C", limit - 1e-9)]).bonds).toEqual([[0, 1]]);
  });

  test("a bond needs a distance over 0.4", () => {
    expect(findBonds([atom("C", 0), atom("C", 0.41)]).bonds).toEqual([[0, 1]]);
    expect(findBonds([atom("C", 0), atom("C", 0.4)]).bonds).toEqual([]);
    expect(findBonds([atom("C", 0), atom("C", 0.39)]).bonds).toEqual([]);
    expect(findBonds([atom("C", 0), atom("C", 0)]).bonds).toEqual([]);
  });

  test("an unknown element uses the default covalent radius of 1.5", () => {
    expect(findBonds([atom("Xx", 0), atom("Xx", 3.59)]).bonds).toEqual([[0, 1]]);
    expect(findBonds([atom("Xx", 0), atom("Xx", 3.61)]).bonds).toEqual([]);
  });

  test("no atom and one atom give no bond and no comparison", () => {
    expect(findBonds([])).toEqual({ bonds: [], comparisons: 0 });
    expect(findBonds([atom("C", 0)])).toEqual({ bonds: [], comparisons: 0 });
  });

  test("a bond pair has the smaller position first, and the list is sorted", () => {
    const atoms = [atom("C", 3), atom("C", 1.5), atom("C", 0), atom("C", 4.5)];
    expect(findBonds(atoms).bonds).toEqual([[0, 1], [0, 3], [1, 2]]);
  });
});

describe("the grid of cells", () => {
  test("the grid finds the bonds of the search over every pair, on random clouds", () => {
    let bonds = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const atoms = cloud(40 + seed * 13, seed, ["C", "H", "O"]);
      const found = findBonds(atoms).bonds;
      expect(found).toEqual(everyPair(atoms));
      bonds += found.length;
    }
    expect(bonds).toBeGreaterThan(300);
  });

  test("atoms on the two sides of a cell border, and at negative positions, are compared", () => {
    for (const offset of [-7.3, -2, -0.001, 0, 1.999, 2, 2.001, 123.4]) {
      const atoms = [atom("C", offset - 0.7, offset, -offset), atom("C", offset + 0.7, offset, -offset), atom("C", offset + 0.7, offset + 1.4, -offset), atom("C", offset + 0.7, offset + 1.4, -offset - 1.4)];
      expect(findBonds(atoms).bonds).toEqual(everyPair(atoms));
      expect(findBonds(atoms).bonds).toHaveLength(3);
    }
  });

  test("a large element makes the cells large, and the bonds stay those of every pair", () => {
    const atoms = [...cloud(200, 7), atom("Cs", 3, 3, 3), atom("Cs", 8, 3, 3), atom("Cs", 3, 8.5, 3)];
    expect(findBonds(atoms).bonds).toEqual(everyPair(atoms));
  });

  test("the edge of a cell is the longest possible bond: two caesium atoms 5.8 apart have a bond", () => {
    // The hydrogen atom sets the start of the grid, so the caesium atoms are not in the first cell.
    expect(findBonds([atom("H", -9), atom("Cs", 0), atom("Cs", 5.8)]).bonds).toEqual([[1, 2]]);
    expect(findBonds([atom("H", 0, -9), atom("Cs", 0, 0), atom("Cs", 0, 5.8)]).bonds).toEqual([[1, 2]]);
    expect(findBonds([atom("H", 0, 0, -9), atom("Cs", 0, 0, 0), atom("Cs", 0, 0, 5.8)]).bonds).toEqual([[1, 2]]);
  });

  test("a cell at the border of the grid has no cell on its other side", () => {
    // The grid is 3 cells by 2 cells. The two atoms are in the cells (2, 0) and (0, 1), which are not next to each other.
    expect(findBonds([atom("C", 0, 2.5), atom("C", 5, 0)])).toEqual({ bonds: [], comparisons: 0 });
    expect(findBonds([atom("C", 5, 0), atom("C", 0, 2.5)])).toEqual({ bonds: [], comparisons: 0 });
    expect(findBonds([atom("C", 0, 0, 2.5), atom("C", 0, 5, 0)])).toEqual({ bonds: [], comparisons: 0 });
    expect(findBonds([atom("C", 0, 5, 0), atom("C", 0, 0, 2.5)])).toEqual({ bonds: [], comparisons: 0 });
  });

  test("two atoms far apart cost no comparison", () => {
    expect(findBonds([atom("C", -99999, -99999, -99999), atom("C", 99999, 99999, 99999)])).toEqual({ bonds: [], comparisons: 0 });
  });

  test("two atoms in cells next to each other cost one comparison", () => {
    expect(findBonds([atom("C", 0), atom("C", 3.9)]).comparisons).toBe(1);
    expect(findBonds([atom("C", 0), atom("C", 4.1)]).comparisons).toBe(0);
  });
});

describe("the search is linear in the atom count", () => {
  test("a cloud 8 times larger costs not more than 9 times the comparisons", () => {
    const small = findBonds(cloud(2500, 11)).comparisons;
    const large = findBonds(cloud(20000, 12)).comparisons;
    expect(small).toBeGreaterThan(2500);
    expect(large).toBeLessThanOrEqual(9 * small);
    // The search over every pair costs 64 times the comparisons.
    expect(large).toBeLessThan((20000 * 19999) / 2 / 100);
  });

  test("the comparisons of a cloud of constant density stay under 40 for each atom", () => {
    for (const count of [1000, 8000, 64000]) {
      expect(findBonds(cloud(count, count)).comparisons / count).toBeLessThan(40);
    }
  });

  test("atoms that are too dense reject with E_LIMIT, before the search takes quadratic time", () => {
    const atoms = Array.from({ length: 4000 }, () => atom("C", 1, 1, 1));
    let error: { code?: string; message?: string } = {};
    try {
      findBonds(atoms);
    } catch (e) {
      error = e as { code: string; message: string };
    }
    expect(error.code).toBe("E_LIMIT");
    expect(error.message).toBe("the bond search made more than 1500 comparisons for each atom; the atoms are too dense");
  });

  test("the limit is 1500 comparisons for each atom: a cluster under the limit passes", () => {
    // 3000 atoms at one point cost 3000 * 2999 / 2 = 4498500 comparisons: under 1500 * 3000 = 4500000.
    const atoms = Array.from({ length: 3000 }, () => atom("C", 1, 1, 1));
    expect(findBonds(atoms)).toEqual({ bonds: [], comparisons: 4498500 });
    // 3001 atoms cost 4501500 comparisons: exactly 1500 * 3001, which is not over the limit.
    expect(findBonds(Array.from({ length: 3001 }, () => atom("C", 1, 1, 1))).comparisons).toBe(4501500);
    // 3002 atoms cost 4504501 comparisons: over 1500 * 3002 = 4503000.
    expect(() => findBonds(Array.from({ length: 3002 }, () => atom("C", 1, 1, 1)))).toThrow("too dense");
  });

  test("more than 16 bonds for each atom reject with E_LIMIT", () => {
    // 100 caesium atoms on a square grid with a step of 0.45: each pair is a bond.
    const atoms = Array.from({ length: 100 }, (_, i) => atom("Cs", (i % 10) * 0.45, Math.floor(i / 10) * 0.45));
    expect(everyPair(atoms)).toHaveLength(4950);
    expect(() => findBonds(atoms)).toThrow("the bond search found more than 16 bonds for each atom; the atoms are too dense");
  });
});

describe("the bonds of a molecule", () => {
  test("a source with no explicit bond gets the computed bonds", () => {
    const out = moleculeBonds(readXyz(corpus("water.xyz")));
    expect(out.bonds).toEqual([[0, 1], [0, 2]]);
    expect(out.explicit).toBe(0);
  });

  test("explicit bonds come first, and a computed bond needs an atom with no explicit bond", () => {
    // A chain of five carbon atoms. The source gives the bond of the atoms 0 and 1, and a long bond of the atoms 0 and 4.
    const atoms = [0, 1.5, 3, 4.5, 6].map((x) => atom("C", x));
    const out = moleculeBonds({ type: "pdb", atoms, explicitBonds: [[0, 1], [0, 4]], warnings: [] });
    expect(out.bonds).toEqual([[0, 1], [0, 4], [1, 2], [2, 3], [3, 4]]);
    expect(out.explicit).toBe(2);
    // Two atoms that each have an explicit bond get no computed bond: the atoms 1 and 2, and the atoms 2 and 3.
    expect(moleculeBonds({ type: "pdb", atoms, explicitBonds: [[1, 3], [2, 4]], warnings: [] }).bonds).toEqual([[1, 3], [2, 4], [0, 1]]);
    expect(moleculeBonds({ type: "pdb", atoms, explicitBonds: [[0, 2], [1, 3]], warnings: [] }).bonds).toEqual([[0, 2], [1, 3], [3, 4]]);
    expect(moleculeBonds({ type: "pdb", atoms, explicitBonds: [[0, 2], [1, 4]], warnings: [] }).bonds).toEqual([[0, 2], [1, 4], [2, 3], [3, 4]]);
  });
});

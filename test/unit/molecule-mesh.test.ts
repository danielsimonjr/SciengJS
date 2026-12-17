// The unit shapes and the mesh builder of the design section "The molecule mesh".
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { moleculeBonds } from "../../src/molecule/bonds.ts";
import { AUTO_STICK_ATOMS, DETAIL_BUDGET, buildMoleculeMesh, chooseDetail, readMoleculeOptions } from "../../src/molecule/build.ts";
import type { Molecule, MoleculeAtom } from "../../src/molecule/model.ts";
import { readXyz } from "../../src/molecule/read-xyz.ts";
import { DETAIL_LEVELS, unitCylinder, unitSphere, type UnitShape } from "../../src/molecule/shapes.ts";

const corpus = (file: string): string => readFileSync(fileURLToPath(new URL(`../corpus/molecule/${file}`, import.meta.url)), "utf8");
const atom = (element: string, x: number, y = 0, z = 0): MoleculeAtom => ({ element, x, y, z });
const molecule = (atoms: MoleculeAtom[], more: Partial<Molecule> = {}): Molecule => ({ type: "xyz", atoms, explicitBonds: [], warnings: [], ...more });
const DEFAULTS = { hydrogens: true, water: false } as const;
const build = (m: Molecule, options: Parameters<typeof buildMoleculeMesh>[2] = DEFAULTS, maxFacets = 2_000_000) => buildMoleculeMesh(m, moleculeBonds(m).bonds, options, maxFacets);
const code = (run: () => unknown): string | undefined => {
  try {
    run();
  } catch (error) {
    return `${(error as { code: string }).code}: ${(error as Error).message}`;
  }
  return undefined;
};

type V = [number, number, number];
const vertex = (positions: ArrayLike<number>, i: number): V => [positions[3 * i]!, positions[3 * i + 1]!, positions[3 * i + 2]!];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The number of the edges that one triangle only uses. A closed shape has none. */
function openEdges(shape: UnitShape): number {
  const uses = new Map<string, number>();
  for (let t = 0; t < shape.indices.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = shape.indices[t + k]!;
      const b = shape.indices[t + ((k + 1) % 3)]!;
      // A closed shape with one winding has each directed edge one time, and its reverse one time.
      uses.set(`${a},${b}`, (uses.get(`${a},${b}`) ?? 0) + 1);
    }
  }
  let open = 0;
  for (const [key, count] of uses) {
    const [a, b] = key.split(",");
    if (count !== 1 || uses.get(`${b},${a}`) !== 1) open += 1;
  }
  return open;
}

describe("the unit sphere", () => {
  test("the four levels have 320, 80, 20 and 8 triangles", () => {
    expect(DETAIL_LEVELS.map((level) => level.sphere)).toEqual([320, 80, 20, 8]);
    expect([0, 1, 2, 3].map((level) => unitSphere(level).indices.length / 3)).toEqual([320, 80, 20, 8]);
    expect([0, 1, 2, 3].map((level) => unitSphere(level).positions.length / 3)).toEqual([162, 42, 12, 6]);
  });

  for (const level of [0, 1, 2, 3]) {
    test(`level ${level}: each vertex is at the distance 1, and the shape is closed and turned outward`, () => {
      const shape = unitSphere(level);
      for (let i = 0; i < shape.positions.length / 3; i++) expect(Math.hypot(...vertex(shape.positions, i))).toBeCloseTo(1, 12);
      expect(openEdges(shape)).toBe(0);
      for (let t = 0; t < shape.indices.length; t += 3) {
        const [a, b, c] = [vertex(shape.positions, shape.indices[t]!), vertex(shape.positions, shape.indices[t + 1]!), vertex(shape.positions, shape.indices[t + 2]!)];
        const normal = cross(sub(b, a), sub(c, a));
        expect(dot(normal, a)).toBeGreaterThan(0.01);
        expect(Math.hypot(...normal)).toBeGreaterThan(0.01);
      }
    });
  }

  test("the vertices are spread on the sphere: their sum is the centre", () => {
    for (const level of [0, 1, 2, 3]) {
      const shape = unitSphere(level);
      const sum: V = [0, 0, 0];
      for (let i = 0; i < shape.positions.length; i++) sum[i % 3]! += shape.positions[i]!;
      for (const value of sum) expect(Math.abs(value)).toBeLessThan(1e-9);
    }
  });

  test("the triangles of a subdivided level have equal areas within a factor of 1.5", () => {
    const shape = unitSphere(0);
    const areas: number[] = [];
    for (let t = 0; t < shape.indices.length; t += 3) {
      const [a, b, c] = [vertex(shape.positions, shape.indices[t]!), vertex(shape.positions, shape.indices[t + 1]!), vertex(shape.positions, shape.indices[t + 2]!)];
      areas.push(Math.hypot(...cross(sub(b, a), sub(c, a))) / 2);
    }
    expect(Math.max(...areas) / Math.min(...areas)).toBeLessThan(1.5);
    // The area of the shape is near the area of the unit sphere.
    expect(areas.reduce((x, y) => x + y, 0)).toBeGreaterThan(4 * Math.PI * 0.97);
  });
});

describe("the unit cylinder", () => {
  test("the four levels have 32, 16, 12 and 6 triangles", () => {
    expect(DETAIL_LEVELS.map((level) => level.cylinder)).toEqual([32, 16, 12, 6]);
    expect([0, 1, 2, 3].map((level) => unitCylinder(level).indices.length / 3)).toEqual([32, 16, 12, 6]);
    expect([0, 1, 2, 3].map((level) => unitCylinder(level).positions.length / 3)).toEqual([32, 16, 12, 6]);
  });

  for (const level of [0, 1, 2, 3]) {
    test(`level ${level}: two rings of the radius 1 at z 0 and z 1, with the side turned outward`, () => {
      const shape = unitCylinder(level);
      const count = shape.positions.length / 6;
      for (let i = 0; i < 2 * count; i++) {
        const [x, y, z] = vertex(shape.positions, i);
        expect(Math.hypot(x, y)).toBeCloseTo(1, 12);
        expect(z).toBe(i < count ? 0 : 1);
      }
      expect(vertex(shape.positions, 0)).toEqual([1, 0, 0]);
      for (let t = 0; t < shape.indices.length; t += 3) {
        const [a, b, c] = [vertex(shape.positions, shape.indices[t]!), vertex(shape.positions, shape.indices[t + 1]!), vertex(shape.positions, shape.indices[t + 2]!)];
        const normal = cross(sub(b, a), sub(c, a));
        expect(normal[2]).toBeCloseTo(0, 12);
        expect(dot(normal, [a[0] + b[0] + c[0], a[1] + b[1] + c[1], 0])).toBeGreaterThan(0.01);
      }
      // The side has no end caps: each edge of a ring is open, and each other edge is shared.
      expect(openEdges(shape)).toBe(2 * count);
    });
  }
});

describe("the detail rule", () => {
  test("the constants of the design", () => {
    expect([DETAIL_BUDGET, AUTO_STICK_ATOMS]).toEqual([400000, 2000]);
  });

  test("the finest level whose count is not over the budget and not over the facet limit", () => {
    expect(chooseDetail(12, 24, 2_000_000)).toBe(0);
    // 1000 spheres and 2000 cylinders: 384000 triangles at level 0.
    expect(chooseDetail(1000, 2000, 2_000_000)).toBe(0);
    // 1250 spheres: 400000 triangles at level 0, the budget itself.
    expect(chooseDetail(1250, 0, 2_000_000)).toBe(0);
    expect(chooseDetail(1251, 0, 2_000_000)).toBe(1);
    expect(chooseDetail(5000, 0, 2_000_000)).toBe(1);
    expect(chooseDetail(5001, 0, 2_000_000)).toBe(2);
    expect(chooseDetail(20000, 0, 2_000_000)).toBe(2);
    expect(chooseDetail(20001, 0, 2_000_000)).toBe(3);
    // The cylinders count too: 25000 cylinders are 400000 triangles at level 1.
    expect(chooseDetail(0, 12500, 2_000_000)).toBe(0);
    expect(chooseDetail(0, 12501, 2_000_000)).toBe(1);
    expect(chooseDetail(0, 25001, 2_000_000)).toBe(2);
    expect(chooseDetail(0, 33333, 2_000_000)).toBe(2);
    expect(chooseDetail(0, 33334, 2_000_000)).toBe(3);
  });

  test("a small facet limit selects a coarse level", () => {
    // Water in ball-stick: 3 spheres and 4 half bonds are 1088, 304, 108 and 48 triangles.
    expect(chooseDetail(3, 4, 1088)).toBe(0);
    expect(chooseDetail(3, 4, 1087)).toBe(1);
    expect(chooseDetail(3, 4, 304)).toBe(1);
    expect(chooseDetail(3, 4, 303)).toBe(2);
    expect(chooseDetail(3, 4, 108)).toBe(2);
    expect(chooseDetail(3, 4, 107)).toBe(3);
    expect(chooseDetail(3, 4, 48)).toBe(3);
  });

  test("the coarsest level can go over the budget, up to the facet limit", () => {
    expect(chooseDetail(100000, 100000, 2_000_000)).toBe(3);
    expect(chooseDetail(100000, 200000, 2_000_000)).toBe(3);
    expect(code(() => chooseDetail(100000, 200001, 2_000_000))).toBe("E_LIMIT: the molecule mesh needs 2000006 triangles at the coarsest detail; the limit maxCadFacets is 2000000");
    expect(code(() => chooseDetail(3, 4, 47))).toBe("E_LIMIT: the molecule mesh needs 48 triangles at the coarsest detail; the limit maxCadFacets is 47");
  });
});

describe("the options of a molecule", () => {
  test("the defaults: no style, the hydrogen atoms shown and the water hidden", () => {
    expect(readMoleculeOptions("xyz", {})).toEqual({ hydrogens: true, water: false });
    expect(readMoleculeOptions("pdb", { style: "spacefill", hydrogens: false, water: true })).toEqual({ style: "spacefill", hydrogens: false, water: true });
    expect(readMoleculeOptions("cif", { style: "stick", hydrogens: undefined })).toEqual({ style: "stick", hydrogens: true, water: false });
    expect(readMoleculeOptions("pdb", { style: undefined, water: undefined })).toEqual({ hydrogens: true, water: false });
  });

  test("a bad option rejects with E_INPUT", () => {
    expect(code(() => readMoleculeOptions("xyz", { style: "ribbon" }))).toBe("E_INPUT: option style must be ball-stick, spacefill or stick");
    expect(code(() => readMoleculeOptions("xyz", { hydrogens: "no" }))).toBe("E_INPUT: option hydrogens must be true or false");
    expect(code(() => readMoleculeOptions("pdb", { water: 1 }))).toBe("E_INPUT: option water must be true or false");
    expect(code(() => readMoleculeOptions("xyz", { water: true }))).toBe("E_INPUT: xyz takes no option water");
    expect(code(() => readMoleculeOptions("cif", { water: false }))).toBe("E_INPUT: cif takes no option water");
    expect(code(() => readMoleculeOptions("pdb", { linearUnit: "inch" }))).toBe("E_INPUT: pdb takes no option linearUnit");
  });
});

describe("the mesh builder", () => {
  const water = readXyz(corpus("water.xyz"));

  test("water in ball-stick: three spheres and four half bonds at the finest level, in two colour groups", () => {
    const out = build(water);
    expect(out.warnings).toEqual([]);
    expect(out.detail).toBe(0);
    expect(out.style).toBe("ball-stick");
    const mesh = out.mesh;
    expect(mesh.name).toBe("water");
    expect(mesh.normals).toBeUndefined();
    expect(mesh.indices.length / 3).toBe(3 * 320 + 4 * 32);
    expect(mesh.positions.length / 3).toBe(3 * 162 + 4 * 32);
    // Oxygen: one sphere and two half bonds. Hydrogen: two spheres and two half bonds.
    expect(mesh.faces).toEqual([
      { first: 0, last: 320 + 64 - 1, color: [1, 0x0d / 255, 0x0d / 255], name: "O" },
      { first: 384, last: 384 + 640 + 64 - 1, color: [1, 1, 1], name: "H" },
    ]);
    expect(Math.max(...mesh.indices)).toBe(mesh.positions.length / 3 - 1);
  });

  test("a sphere has the centre of its atom and 0.25 times the display radius", () => {
    const mesh = build(molecule([atom("C", 10, -20, 30)])).mesh;
    expect(mesh.positions.length / 3).toBe(162);
    for (let i = 0; i < 162; i++) {
      const [x, y, z] = vertex(mesh.positions, i);
      expect(Math.hypot(x - 10, y + 20, z - 30)).toBeCloseTo(0.25 * 1.7, 5);
    }
    expect(mesh.name).toBe("xyz molecule");
    expect(mesh.faces).toEqual([{ first: 0, last: 319, color: [0x90 / 255, 0x90 / 255, 0x90 / 255], name: "C" }]);
  });

  test("spacefill: spheres of the display radius and no cylinder", () => {
    const out = build(water, { ...DEFAULTS, style: "spacefill" });
    expect(out.mesh.indices.length / 3).toBe(3 * 320);
    for (let i = 0; i < 162; i++) {
      const [x, y, z] = vertex(out.mesh.positions, i);
      expect(Math.hypot(x, y, z - 0.1173)).toBeCloseTo(1.52, 5);
    }
    expect(out.mesh.faces.map((f) => [f.name, f.first, f.last])).toEqual([["O", 0, 319], ["H", 320, 959]]);
  });

  test("stick: spheres and cylinders of the radius 0.15", () => {
    const m = molecule([atom("C", 0), atom("C", 1.5)]);
    const mesh = build(m, { ...DEFAULTS, style: "stick" }).mesh;
    expect(mesh.indices.length / 3).toBe(2 * 320 + 2 * 32);
    for (let i = 0; i < 162; i++) expect(Math.hypot(...vertex(mesh.positions, i))).toBeCloseTo(0.15, 6);
    // The first half bond starts at the first atom and ends at the middle of the bond.
    const start = 2 * 162;
    for (let i = start; i < start + 32; i++) {
      const [x, y, z] = vertex(mesh.positions, i);
      expect(Math.hypot(y, z)).toBeCloseTo(0.15, 6);
      expect(x).toBeCloseTo(i < start + 16 ? 0 : 0.75, 6);
    }
    // The second half bond starts at the second atom.
    for (let i = start + 32; i < start + 64; i++) {
      const [x, y, z] = vertex(mesh.positions, i);
      expect(Math.hypot(y, z)).toBeCloseTo(0.15, 6);
      expect(x).toBeCloseTo(i < start + 48 ? 1.5 : 0.75, 6);
    }
  });

  test("ball-stick: a half bond has the radius 0.1 around its axis, for a bond in each direction", () => {
    for (const end of [[1.2, 0, 0], [0, 1.2, 0], [0, 0, 1.2], [0, 0, -1.2], [-0.7, 0.7, 0.7], [0.01, 0.01, 1.4], [1.3, 0, 0.3], [-1.3, 0.2, -0.3]] as V[]) {
      const m = molecule([atom("C", 1, 2, 3), atom("C", 1 + end[0], 2 + end[1], 3 + end[2])]);
      const mesh = build(m).mesh;
      const length = Math.hypot(...end);
      const axis: V = [end[0] / length, end[1] / length, end[2] / length];
      const start = 2 * 162;
      for (let i = start; i < start + 32; i++) {
        const offset = sub(vertex(mesh.positions, i), [1, 2, 3]);
        const along = dot(offset, axis);
        expect(along).toBeCloseTo(i < start + 16 ? 0 : length / 2, 5);
        expect(Math.hypot(...sub(offset, [axis[0] * along, axis[1] * along, axis[2] * along]))).toBeCloseTo(0.1, 5);
      }
      // The side of the half bond is turned outward.
      for (let t = 3 * 2 * 320; t < 3 * (2 * 320 + 32); t += 3) {
        const [a, b, c] = [vertex(mesh.positions, mesh.indices[t]!), vertex(mesh.positions, mesh.indices[t + 1]!), vertex(mesh.positions, mesh.indices[t + 2]!)];
        const normal = cross(sub(b, a), sub(c, a));
        const middle = sub([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3], [1, 2, 3]);
        const along = dot(middle, axis);
        expect(dot(normal, sub(middle, [axis[0] * along, axis[1] * along, axis[2] * along]))).toBeGreaterThan(0);
      }
    }
  });

  test("the spheres stay turned outward after the transform", () => {
    const mesh = build(molecule([atom("O", 5, 5, 5)])).mesh;
    for (let t = 0; t < mesh.indices.length; t += 3) {
      const [a, b, c] = [vertex(mesh.positions, mesh.indices[t]!), vertex(mesh.positions, mesh.indices[t + 1]!), vertex(mesh.positions, mesh.indices[t + 2]!)];
      expect(dot(cross(sub(b, a), sub(c, a)), sub(a, [5, 5, 5]))).toBeGreaterThan(0);
    }
  });

  test("an explicit bond of two atoms at one point gives finite positions", () => {
    const m = molecule([atom("C", 1, 1, 1), atom("C", 1, 1, 1)], { explicitBonds: [[0, 1]] });
    const mesh = build(m).mesh;
    expect(mesh.indices.length / 3).toBe(2 * 320 + 2 * 32);
    expect(mesh.positions.every((value) => Number.isFinite(value))).toBe(true);
  });

  test("hydrogens false hides each hydrogen atom and its bonds", () => {
    const out = build(water, { ...DEFAULTS, hydrogens: false });
    expect(out.mesh.indices.length / 3).toBe(320);
    expect(out.mesh.faces).toEqual([{ first: 0, last: 319, color: [1, 0x0d / 255, 0x0d / 255], name: "O" }]);
    const benzene = build(readXyz(corpus("benzene.xyz")), { ...DEFAULTS, hydrogens: false });
    expect(benzene.mesh.indices.length / 3).toBe(6 * 320 + 12 * 32);
    expect(benzene.mesh.faces.map((f) => f.name)).toEqual(["C"]);
  });

  test("water false hides each atom of a residue HOH and its bonds, and water true shows it", () => {
    const m = molecule([{ ...atom("O", 0), residue: "HOH" }, { ...atom("H", 0.96), residue: "HOH" }, { ...atom("C", 5), residue: "ALA" }, { ...atom("O", 6.2), residue: "ALA" }], { type: "pdb" });
    expect(build(m).mesh.indices.length / 3).toBe(2 * 320 + 2 * 32);
    expect(build(m).mesh.faces.map((f) => f.name)).toEqual(["C", "O"]);
    expect(build(m, { hydrogens: true, water: true }).mesh.indices.length / 3).toBe(4 * 320 + 4 * 32);
    expect(build(m, { hydrogens: true, water: true }).mesh.faces.map((f) => f.name)).toEqual(["O", "H", "C"]);
  });

  test("a source with no shown atom rejects with E_INPUT", () => {
    expect(code(() => build(molecule([atom("H", 0), atom("H", 0.74)]), { ...DEFAULTS, hydrogens: false }))).toBe("E_INPUT: the xyz source has no atom to draw with these options");
    expect(code(() => build(molecule([{ ...atom("O", 0), residue: "HOH" }], { type: "pdb" })))).toBe("E_INPUT: the pdb source has no atom to draw with these options");
  });

  test("the groups come in the order of the first shown atom of each element, and each triangle is in one group", () => {
    const mesh = build(readXyz(corpus("benzene.xyz"))).mesh;
    expect(mesh.faces.map((f) => [f.name, f.first, f.last])).toEqual([
      ["C", 0, 6 * 320 + 18 * 32 - 1],
      ["H", 6 * 320 + 18 * 32, 12 * 320 + 24 * 32 - 1],
    ]);
    expect(mesh.indices.length / 3).toBe(12 * 320 + 24 * 32);
  });

  test("an unknown element draws in the pink colour", () => {
    expect(build(molecule([atom("Xx", 0)])).mesh.faces[0]).toEqual({ first: 0, last: 319, color: [1, 0x14 / 255, 0x93 / 255], name: "Xx" });
  });

  test("a small facet limit gives a coarse mesh, and a limit under the coarsest mesh rejects before the build", () => {
    expect(build(water, DEFAULTS, 304).mesh.indices.length / 3).toBe(304);
    expect(build(water, DEFAULTS, 304).detail).toBe(1);
    expect(build(water, DEFAULTS, 48).mesh.indices.length / 3).toBe(48);
    expect(build(water, DEFAULTS, 48).mesh.positions.length / 3).toBe(3 * 6 + 4 * 6);
    expect(code(() => build(water, DEFAULTS, 47))).toBe("E_LIMIT: the molecule mesh needs 48 triangles at the coarsest detail; the limit maxCadFacets is 47");
  });

  test("with no style, more than 2000 shown atoms draw as stick with one warning", () => {
    const chain = (count: number): Molecule => molecule(Array.from({ length: count }, (_, i) => atom("C", i * 1.5)));
    const small = build(chain(2000));
    expect([small.style, small.warnings]).toEqual(["ball-stick", []]);
    const large = build(chain(2001));
    expect(large.style).toBe("stick");
    expect(large.warnings).toEqual(["the source has 2001 atoms to draw, more than 2000; the style is stick. Set the option style to select another style"]);
    // 2001 spheres and 4000 half bonds: 80 and 16 triangles each at level 1.
    expect(large.detail).toBe(1);
    expect(large.mesh.indices.length / 3).toBe(2001 * 80 + 4000 * 16);
    const given = build(chain(2001), { ...DEFAULTS, style: "ball-stick" });
    expect([given.style, given.warnings]).toEqual(["ball-stick", []]);
    // Hidden atoms do not count.
    const hidden = molecule([...chain(2000).atoms, atom("H", 0, 1), atom("H", 1.5, 1)]);
    expect(build(hidden, { ...DEFAULTS, hydrogens: false }).style).toBe("ball-stick");
    expect(build(hidden).style).toBe("stick");
  });

  test("a cell draws as 12 thin edges in a grey group with the name cell", () => {
    const cell = { a: 2, b: 3, c: 4, alpha: 90, beta: 90, gamma: 90, vectors: [[2, 0, 0], [0, 3, 0], [0, 0, 4]] as [V, V, V] };
    const mesh = build(molecule([atom("C", 1, 1, 1)], { type: "cif", cell, title: "a cell" })).mesh;
    expect(mesh.name).toBe("a cell");
    expect(mesh.indices.length / 3).toBe(320 + 12 * 32);
    expect(mesh.faces[1]).toEqual({ first: 320, last: 320 + 12 * 32 - 1, color: [0.35, 0.35, 0.35], name: "cell" });
    // Each ring of an edge is around a corner of the box, at the distance 0.04 from the axis of the edge.
    const corners = new Set<string>();
    const centres: V[] = [];
    for (let ring = 0; ring < 24; ring++) {
      const centre: V = [0, 0, 0];
      for (let i = 0; i < 16; i++) {
        const v = vertex(mesh.positions, 162 + ring * 16 + i);
        for (let k = 0; k < 3; k++) centre[k]! += v[k]! / 16;
      }
      centres.push(centre);
      for (let i = 0; i < 16; i++) expect(Math.hypot(...sub(vertex(mesh.positions, 162 + ring * 16 + i), centre))).toBeCloseTo(0.04, 5);
      corners.add(centre.map((value) => Math.round(value)).join(","));
    }
    expect([...corners].sort()).toEqual(["0,0,0", "0,0,4", "0,3,0", "0,3,4", "2,0,0", "2,0,4", "2,3,0", "2,3,4"]);
    // Each edge goes along one axis of the cell: four edges for each axis.
    const along = [0, 0, 0];
    for (let edge = 0; edge < 12; edge++) {
      const step = sub(centres[2 * edge + 1]!, centres[2 * edge]!).map((value) => Math.round(value));
      const axis = step.findIndex((value) => value !== 0);
      expect(step.filter((value) => value !== 0)).toEqual([[2, 3, 4][axis]!]);
      along[axis]! += 1;
    }
    expect(along).toEqual([4, 4, 4]);
  });

  test("the edges of a cell that is not a box follow the cell vectors", () => {
    const cell = { a: 1, b: 1, c: 1, alpha: 90, beta: 90, gamma: 60, vectors: [[2, 0, 0], [1, 2, 0], [0, 1, 3]] as [V, V, V] };
    const mesh = build(molecule([atom("C", 0)], { type: "cif", cell }), { ...DEFAULTS, style: "spacefill" }).mesh;
    const corners = new Set<string>();
    for (let ring = 0; ring < 24; ring++) {
      const centre: V = [0, 0, 0];
      for (let i = 0; i < 16; i++) {
        const v = vertex(mesh.positions, 162 + ring * 16 + i);
        for (let k = 0; k < 3; k++) centre[k]! += v[k]! / 16;
      }
      corners.add(centre.map((value) => Math.round(value)).join(","));
    }
    expect([...corners].sort()).toEqual(["0,0,0", "0,1,3", "1,2,0", "1,3,3", "2,0,0", "2,1,3", "3,2,0", "3,3,3"]);
  });
});

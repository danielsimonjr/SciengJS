/**
 * The grid of boxes and the edges of a part answer the questions that the wall check and the gap check ask a Manifold
 * intersection: which boxes meet a box, and does a small square share an area with a part. Each answer is compared with
 * a plain scan of the boxes, or with the intersection itself.
 */
import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import { loadManifold } from "../../src/mesh/cad-build.ts";
import { BoxIndex, PartEdges, boxOfPolygons } from "../../src/mesh/section-index.ts";
import type { Box } from "../../src/mesh/section-index.ts";
import { scanWork } from "../../src/scan-work.ts";

/** A repeatable stream of numbers from 0 up to, but not including, 1. */
function stream(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

const overlaps = (a: Box, b: Box): boolean => a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;

afterEach(() => {
  scanWork.steps = 0;
});

describe("BoxIndex", () => {
  test("a query gives the boxes that meet the query box, in ascending order, as a scan of the list does", () => {
    const next = stream(7);
    const boxes: Box[] = [];
    for (let i = 0; i < 400; i++) {
      const x = next() * 100;
      const y = next() * 100;
      // Most boxes are small. Some are long, and some are points, so that the wide list and the touching case run.
      const kind = i % 10;
      const w = kind === 0 ? 80 * next() : kind === 1 ? 0 : next() * 2;
      const h = kind === 2 ? 80 * next() : kind === 3 ? 0 : next() * 2;
      boxes.push({ minX: x, minY: y, maxX: x + w, maxY: y + h });
    }
    const index = new BoxIndex(boxes);
    let nonEmpty = 0;
    for (let k = 0; k < 300; k++) {
      const x = next() * 110 - 5;
      const y = next() * 110 - 5;
      const q: Box = { minX: x, minY: y, maxX: x + next() * 6, maxY: y + next() * 6 };
      const expected = boxes.flatMap((b, i) => (overlaps(b, q) ? [i] : []));
      expect(index.query(q)).toEqual(expected);
      if (expected.length > 0) nonEmpty += 1;
    }
    expect(nonEmpty).toBeGreaterThan(100);
  });

  test("boxes that only touch the query box meet it, and a query box with an empty range meets nothing", () => {
    const index = new BoxIndex([{ minX: 0, minY: 0, maxX: 1, maxY: 1 }, { minX: 5, minY: 5, maxX: 6, maxY: 6 }]);
    expect(index.query({ minX: 1, minY: 1, maxX: 2, maxY: 2 })).toEqual([0]);
    expect(index.query({ minX: 1.0001, minY: 1, maxX: 2, maxY: 2 })).toEqual([]);
    // The query box touches the second box from below and from the left.
    expect(index.query({ minX: 4, minY: 4, maxX: 5, maxY: 5 })).toEqual([1]);
    expect(index.query({ minX: 4, minY: 5, maxX: 5, maxY: 5.5 })).toEqual([1]);
    expect(index.query({ minX: 4, minY: 4, maxX: 4.9999, maxY: 5 })).toEqual([]);
    expect(index.query({ minX: 4, minY: 4, maxX: 5, maxY: 4.9999 })).toEqual([]);
    expect(index.query({ minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity })).toEqual([]);
    expect(new BoxIndex([]).query({ minX: 0, minY: 0, maxX: 1, maxY: 1 })).toEqual([]);
  });

  test("a query in a small area reads a small part of a large list", () => {
    const boxes: Box[] = [];
    for (let i = 0; i < 100; i++) for (let j = 0; j < 100; j++) boxes.push({ minX: i, minY: j, maxX: i + 0.5, maxY: j + 0.5 });
    const index = new BoxIndex(boxes);
    scanWork.steps = 0;
    expect(index.query({ minX: 40, minY: 40, maxX: 41.2, maxY: 41.2 })).toHaveLength(4);
    expect(scanWork.steps).toBeGreaterThanOrEqual(5);
    expect(scanWork.steps).toBeLessThan(100);
  });
});

describe("PartEdges", () => {
  let m: any;
  beforeAll(async () => {
    m = await loadManifold();
  });

  /** The parts: a ring with a slot, a plate with a hole, shapes with edges on the grid, and edges that lean by a hair. */
  const parts = (): [string, any][] => {
    const slot = m.CrossSection.square([3, 0.3], true).translate([9.7, 0]);
    const out: [string, any][] = [
      ["a ring with a slot", m.CrossSection.circle(10, 48).subtract(m.CrossSection.circle(9.5, 48)).subtract(slot)],
      ["a plate with a hole", m.CrossSection.square([20, 10], true).subtract(m.CrossSection.circle(3, 32))],
      ["two blocks", m.CrossSection.square([4, 4], false).add(m.CrossSection.square([3, 2], false).translate([5, 1]))],
      ["a notch with a sharp apex", new m.CrossSection([[[0, 0], [10, 0], [10, 10], [5.15, 10], [5, 2], [4.85, 10], [0, 10]]])],
    ];
    for (const noise of [1e-9, 1e-8, 1e-7, 1e-6]) {
      out.push([`a block with an edge that leans by ${noise}`, new m.CrossSection([[[-10, -5], [10, -5], [10, 5], [-10 - noise, 5]]])]);
    }
    return out;
  };

  test("a square shares an area with the part exactly when the intersection of the two has an area", () => {
    const next = stream(11);
    let held = 0;
    let free = 0;
    let checked = 0;
    for (const [name, part] of parts()) {
      const polygons = part.toPolygons();
      const edges = new PartEdges(polygons);
      const box = boxOfPolygons(polygons);
      const points = polygons.flat();
      for (let k = 0; k < 400; k++) {
        const h = 0.1;
        const p = points[Math.floor(next() * points.length)]!;
        // Squares anywhere near the part, squares that touch a vertex on a side or on a corner, and squares on the grid.
        const kind = k % 5;
        let cx = box.minX - 1 + next() * (box.maxX - box.minX + 2);
        let cy = box.minY - 1 + next() * (box.maxY - box.minY + 2);
        if (kind === 1) [cx, cy] = [p[0]! + (next() < 0.5 ? h : -h), p[1]!];
        if (kind === 2) [cx, cy] = [p[0]!, p[1]! + (next() < 0.5 ? h : -h)];
        if (kind === 3) [cx, cy] = [p[0]! + (next() < 0.5 ? h : -h), p[1]! + (next() < 0.5 ? h : -h)];
        if (kind === 4) [cx, cy] = [p[0]! + (next() - 0.5) * 2 * h, p[1]! + (next() - 0.5) * 2 * h];
        const square = m.CrossSection.square([2 * h, 2 * h], true).translate([cx, cy]);
        // The engine keeps a sliver that PartEdges counts as no area: one narrower than 1.5 units of the 2^-27 grid.
        const expected = square.intersect(part).area() > h * 1.5 * 2 ** -27;
        if (edges.meetsSquare(cx, cy, h) !== expected) throw new Error(`${name}: the square at (${cx}, ${cy}) differs from the intersection (${expected})`);
        checked += 1;
        if (expected) held += 1;
        else free += 1;
      }
    }
    expect(checked).toBe(parts().length * 400);
    expect(held).toBeGreaterThan(500);
    expect(free).toBeGreaterThan(500);
  });

  test("a square inside a part, inside a hole, on a side and on an edge", () => {
    const plate = m.CrossSection.square([20, 10], true).subtract(m.CrossSection.square([4, 4], true));
    const edges = new PartEdges(plate.toPolygons());
    // Inside the plate and far from each edge: no edge goes through the square, and the ray decides.
    expect(edges.meetsSquare(7, 3, 0.1)).toBe(true);
    // Inside the hole.
    expect(edges.meetsSquare(0, 0, 0.1)).toBe(false);
    // Outside the plate.
    expect(edges.meetsSquare(30, 0, 0.1)).toBe(false);
    // A side of the square lies on the edge of the hole: the part is on the far side.
    expect(edges.meetsSquare(1.9, 0, 0.1)).toBe(false);
    expect(edges.meetsSquare(2.1, 0, 0.1)).toBe(true);
    // The edge of the hole goes through the middle of the square.
    expect(edges.meetsSquare(2, 0, 0.1)).toBe(true);
  });

  test("a square with no width meets nothing, also inside the part", () => {
    const edges = new PartEdges(m.CrossSection.square([20, 10], true).toPolygons());
    expect(edges.meetsSquare(0, 0, 0.1)).toBe(true);
    expect(edges.meetsSquare(0, 0, 0)).toBe(false);
    expect(edges.meetsSquare(10, 0, 0)).toBe(false);
  });

  test("an edge that crosses the height of the square to the left of it does not count", () => {
    // The triangle holds the points above the diagonal. The box of the diagonal reaches the square, but the diagonal passes 6 mm to the left of it.
    const triangle = new PartEdges([[[0, 0], [10, 10], [0, 10]]]);
    expect(triangle.meetsSquare(8, 2, 0.1)).toBe(false);
    expect(triangle.meetsSquare(2, 8, 0.1)).toBe(true);
  });

  test("a part with no edge meets no square", () => {
    expect(new PartEdges([]).meetsSquare(0, 0, 0.1)).toBe(false);
  });

  test("a square reads the edges near it, and not every edge of the part", () => {
    const ring = m.CrossSection.circle(10, 1024).subtract(m.CrossSection.circle(9.5, 1024));
    const edges = new PartEdges(ring.toPolygons());
    scanWork.steps = 0;
    for (let k = 0; k < 100; k++) edges.meetsSquare(9.75 * Math.cos(k / 16), 9.75 * Math.sin(k / 16), 0.1);
    // The intersection reads about 2048 edges for each square, so 100 squares read about 200000.
    expect(scanWork.steps).toBeLessThan(100 * 200);
  });
});

// The edge pass of the drawing keeps a piece of an edge only when no piece already kept covers its midpoint. A grid of
// the kept pieces makes the pass linear. These tests compare the grid pass with the pass that tests every kept piece, on
// real parts and on random pieces, and they count the tests of the pass at two sizes.
import { describe, expect, test } from "bun:test";
import { buildCad } from "../../src/mesh/cad-build.ts";
import { checkCadDocument } from "../../src/mesh/cad-document.ts";
import { type CoverStats, type EdgeMesh, type EdgePiece, VIEWS, edgePieces, keepUncoveredPieces, onSegment, viewEdges } from "../../src/mesh/edges.ts";
import { EDGE_PARTS, starPrism } from "../support/edge-parts.ts";

const LIMITS = { maxNodes: 10000, maxFacets: 2_000_000 };

/** The pass of the first version: each piece is tested against every piece kept before it. */
function keepByEveryPiece(pieces: EdgePiece[]): EdgePiece[] {
  const kept: EdgePiece[] = [];
  for (const piece of [...pieces.filter((x) => !x.hidden), ...pieces.filter((x) => x.hidden)]) {
    const mid = [(piece.seg[0]![0]! + piece.seg[1]![0]!) / 2, (piece.seg[0]![1]! + piece.seg[1]![1]!) / 2];
    if (kept.some((k) => onSegment(mid, k.seg))) continue;
    kept.push(piece);
  }
  return kept;
}

async function meshOf(name: string): Promise<EdgeMesh> {
  const part = EDGE_PARTS.find((p) => p.name === name)!;
  const { mesh } = await buildCad(checkCadDocument(part.document, LIMITS).document, LIMITS.maxFacets);
  return { positions: mesh.positions, triangles: mesh.indices };
}

/** A repeatable source of numbers in [0, 1). */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

describe("the grid pass keeps the pieces that the pass over every piece keeps", () => {
  for (const part of EDGE_PARTS) {
    for (const [viewName, view] of Object.entries(VIEWS)) {
      test(`${part.name}, ${viewName} view: the same pieces in the same order, byte for byte`, async () => {
        const pieces = edgePieces(await meshOf(part.name), view);
        expect(pieces.length).toBeGreaterThan(0);
        expect(JSON.stringify(keepUncoveredPieces(pieces))).toBe(JSON.stringify(keepByEveryPiece(pieces)));
      });
    }
  }

  test("random pieces on a coarse lattice with offsets around the test distance of 1e-3", () => {
    const offsets = [0, 0.4e-3, 0.999e-3, 1.001e-3, 1.5e-3, 1e-6, 2e-6, -1e-6];
    let covered = 0;
    let total = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const next = random(seed);
      const point = (): [number, number] => [Math.floor(next() * 6) + offsets[Math.floor(next() * offsets.length)]!, Math.floor(next() * 6) + offsets[Math.floor(next() * offsets.length)]!];
      const pieces: EdgePiece[] = Array.from({ length: 300 }, (_, i) => ({ edge: i % 17, seg: [point(), point()], hidden: next() < 0.4 }));
      // A piece of zero length is a point. The pass tests it with the distance of EPSILON.
      pieces.push({ edge: 99, seg: [[1, 1], [1, 1]], hidden: false });
      const expected = keepByEveryPiece(pieces);
      expect(JSON.stringify(keepUncoveredPieces(pieces))).toBe(JSON.stringify(expected));
      covered += pieces.length - expected.length;
      total += pieces.length;
    }
    // The input must hold both outcomes, or the test proves nothing.
    expect(covered).toBeGreaterThan(total * 0.2);
    expect(covered).toBeLessThan(total * 0.95);
  });

  test("a piece 0.9e-3 beside a short piece is covered, also when the two lie in cells that touch", () => {
    // The pieces are short, so a cell is narrow and the offset crosses a cell border for some of the pairs.
    const next = random(11);
    const pieces: EdgePiece[] = [];
    for (let i = 0; i < 400; i++) {
      const x = next() * 5;
      const y = next() * 5;
      pieces.push({ edge: i, seg: [[x, y], [x + 0.01, y]], hidden: false });
      const side = i % 2 === 0 ? 1 : -1;
      pieces.push({ edge: 1000 + i, seg: [[x + 0.004, y + side * 0.9e-3], [x + 0.006, y + side * 0.9e-3]], hidden: false });
    }
    const expected = keepByEveryPiece(pieces);
    // Almost every second piece is covered: the test has both outcomes.
    expect(expected.length).toBeLessThan(pieces.length * 0.6);
    expect(JSON.stringify(keepUncoveredPieces(pieces))).toBe(JSON.stringify(expected));
  });

  test("pieces far from each other and a piece far from the rest", () => {
    const next = random(7);
    const pieces: EdgePiece[] = Array.from({ length: 200 }, (_, i) => {
      const x = next() * 10;
      const y = next() * 10;
      return { edge: i, seg: [[x, y], [x + next(), y + next()]], hidden: next() < 0.5 };
    });
    pieces.push({ edge: 500, seg: [[1e6, -1e6], [1e6 + 1, -1e6]], hidden: false });
    expect(JSON.stringify(keepUncoveredPieces(pieces))).toBe(JSON.stringify(keepByEveryPiece(pieces)));
  });

  test("no pieces give no pieces", () => {
    expect(keepUncoveredPieces([])).toEqual([]);
  });

  test("a visible piece wins over a hidden piece that lies on it, whatever their order", () => {
    const visible: EdgePiece = { edge: 1, seg: [[0, 0], [10, 0]], hidden: false };
    const hidden: EdgePiece = { edge: 2, seg: [[2, 0], [4, 0]], hidden: true };
    expect(keepUncoveredPieces([hidden, visible])).toEqual([visible]);
    expect(keepUncoveredPieces([visible, hidden])).toEqual([visible]);
  });

  test("a piece at 0.99e-3 from a kept piece is covered, and a piece at 1.01e-3 is not", () => {
    const base: EdgePiece = { edge: 1, seg: [[0, 0], [100, 0]], hidden: false };
    const near: EdgePiece = { edge: 2, seg: [[50, 0.99e-3], [51, 0.99e-3]], hidden: false };
    const far: EdgePiece = { edge: 3, seg: [[50, 1.01e-3], [51, 1.01e-3]], hidden: false };
    expect(keepUncoveredPieces([base, near, far])).toEqual([base, far]);
  });
});

describe("the grid pass is linear", () => {
  /** n short pieces, one in each cell of a square lattice. No piece covers another. */
  function lattice(n: number): EdgePiece[] {
    const side = Math.ceil(Math.sqrt(n));
    return Array.from({ length: n }, (_, i) => {
      const x = (i % side) * 1.5;
      const y = Math.floor(i / side) * 1.5;
      return { edge: i, seg: [[x, y], [x + 1, y]], hidden: i % 3 === 0 };
    });
  }

  function testsOf(pieces: EdgePiece[]): number {
    const stats: CoverStats = { tests: 0 };
    keepUncoveredPieces(pieces, stats);
    return stats.tests;
  }

  test("on a lattice of separate pieces, 4 times the pieces give 4 times the tests, not 16 times", () => {
    const small = testsOf(lattice(1000));
    const large = testsOf(lattice(4000));
    expect(small).toBeLessThanOrEqual(1000 * 10);
    expect(large).toBeLessThanOrEqual(4000 * 10);
    expect(large / Math.max(small, 1)).toBeLessThan(6);
    // The pass over every piece makes n(n - 1)/2 tests for pieces that do not cover each other.
    expect(large).toBeLessThan((4000 * 3999) / 2 / 100);
  });

  test("the same piece 10000 times: one piece is kept and each repeat makes one test", () => {
    const piece: EdgePiece = { edge: 0, seg: [[0, 0], [1, 0]], hidden: false };
    const stats: CoverStats = { tests: 0 };
    const kept = keepUncoveredPieces(Array.from({ length: 10000 }, () => ({ ...piece })), stats);
    expect(kept).toHaveLength(1);
    expect(stats.tests).toBe(9999);
  });

  test("a star prism with 4 times the points has about 4 times the pieces and fewer than 8 times the tests", async () => {
    async function measure(points: number): Promise<{ pieces: number; tests: number }> {
      const { mesh } = await buildCad(checkCadDocument(starPrism(points), LIMITS).document, LIMITS.maxFacets);
      const edgeMesh: EdgeMesh = { positions: mesh.positions, triangles: mesh.indices };
      let pieces = 0;
      let tests = 0;
      for (const view of Object.values(VIEWS)) {
        const all = edgePieces(edgeMesh, view);
        const stats: CoverStats = { tests: 0 };
        keepUncoveredPieces(all, stats);
        pieces += all.length;
        tests += stats.tests;
      }
      return { pieces, tests };
    }
    const small = await measure(100);
    const large = await measure(400);
    expect(large.pieces / small.pieces).toBeGreaterThan(3);
    expect(large.pieces / small.pieces).toBeLessThan(5);
    // Linear: the tests grow with the pieces, about 5 times for 4 times the points. The pass over every piece grows with
    // the square of the pieces, 16 times for 4 times the pieces.
    expect(large.tests / Math.max(small.tests, 1)).toBeLessThan(8);
    expect(large.tests).toBeLessThan(large.pieces * 5);
  }, 60000);
});

describe("the edge counts of the parts equal the counts of the pass before the change", () => {
  // Each triple is visible/hidden segments for the top, front and right views, as the first version gave them.
  const BEFORE: Record<string, [string, string, string]> = {
    "corpus cube-sphere": ["32/16", "32/16", "32/16"],
    "corpus plate-bore": ["36/0", "4/2", "4/2"],
    "star prism of 60 points": ["60/0", "61/10", "55/12"],
    "two blocks that share collinear edges": ["10/0", "7/3", "11/0"],
    "a block with a blind pocket and a through hole, seen with hidden edges": ["24/0", "4/5", "4/5"],
    "a turned block with a hole": ["33/29", "33/29", "33/29"],
    "a sphere": ["16/0", "16/0", "16/0"],
    "a hollow box": ["4/4", "4/4", "4/4"],
  };
  for (const part of EDGE_PARTS) {
    test(part.name, async () => {
      const mesh = await meshOf(part.name);
      const counts = [VIEWS.top, VIEWS.front, VIEWS.right].map((view) => {
        const { visible, hidden } = viewEdges(mesh, view);
        return `${visible.length}/${hidden.length}`;
      });
      expect(counts).toEqual(BEFORE[part.name]!);
    });
  }
});

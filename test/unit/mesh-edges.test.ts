/**
 * The feature edges of a mesh and their visibility in one view (src/mesh/edges.ts). The meshes are built by hand,
 * so each expected edge is known: a cube, and a cube with a blind square pocket in its top face.
 */
import { describe, expect, test } from "bun:test";
import { VIEWS, featureEdges, viewEdges } from "../../src/mesh/edges.ts";
import type { EdgeMesh } from "../../src/mesh/edges.ts";

/** A closed box from min to max as 12 outward triangles. */
function box(min: number[], max: number[]): EdgeMesh {
  const [x0, y0, z0] = min as [number, number, number];
  const [x1, y1, z1] = max as [number, number, number];
  const p = [
    [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
    [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
  ];
  const quads = [
    [0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7],
  ];
  const triangles = quads.flatMap(([a, b, c, d]) => [a!, b!, c!, a!, c!, d!]);
  return { positions: p.flat(), triangles };
}

const length = (s: number[][]) => Math.hypot(s[1]![0]! - s[0]![0]!, s[1]![1]! - s[0]![1]!);
const total = (segments: number[][][]) => segments.reduce((n, s) => n + length(s), 0);

describe("featureEdges", () => {
  test("a cube has 12 feature edges; the diagonals of its faces are not edges", () => {
    expect(featureEdges(box([0, 0, 0], [10, 10, 10])).length).toBe(12);
  });
});

describe("viewEdges", () => {
  test("a cube seen from the front: the 4 front edges are visible; the 4 back edges lie under them and are not drawn", () => {
    const { visible, hidden } = viewEdges(box([0, 0, 0], [10, 10, 10]), VIEWS.front);
    // The 4 edges along Y project to points and are dropped. A hidden line under a visible line is not drawn.
    expect(total(visible)).toBeCloseTo(40, 1);
    // An edge seen end on gives no segment, so the 4 front edges are the only segments.
    expect(visible).toHaveLength(4);
    expect(total(hidden)).toBeCloseTo(0, 1);
  });

  test("a blind pocket is visible from the top and hidden from the front", () => {
    // A plate 20 x 20 x 10 with a pocket 6 x 6 and 4 deep at its centre. The pocket is open at the top.
    // The inner box shares no vertex with the plate, so the test builds the pocket walls only and keeps the
    // plate top as one face with a hole: that is the shape a CSG build gives, cut into triangles.
    const plate = pocketPlate();
    const top = viewEdges(plate, VIEWS.top);
    // From the top: the outline (80) and the pocket rim (24) are visible. The floor edges lie under the rim.
    expect(total(top.visible)).toBeCloseTo(80 + 24, 1);
    expect(total(top.hidden)).toBeCloseTo(0, 1);
    const front = viewEdges(plate, VIEWS.front);
    // From the front: the pocket floor (one 6 mm line at z = 6) and the two pocket side edges (4 mm each) are
    // hidden. The rim at z = 10 lies on the visible top edge of the outline, so it is hidden under that edge.
    const hiddenOffTop = front.hidden.filter((s) => !(Math.abs(s[0]![1]! - 10) < 1e-6 && Math.abs(s[1]![1]! - 10) < 1e-6));
    expect(total(hiddenOffTop)).toBeCloseTo(6 + 4 + 4, 1);
  });

  test("a face hides every piece of an open triangle behind it, in each cell of the grid", () => {
    // A square face at y = 0 (two triangles) and, 5 mm behind it, one open triangle whose border edges are
    // feature edges. From the front the triangle lies inside the square, so all of its border is hidden.
    const mesh: EdgeMesh = {
      positions: [0, 0, 0, 10, 0, 0, 10, 0, 10, 0, 0, 10, 1, 5, 1, 9, 5, 1, 5, 5, 9],
      triangles: [0, 1, 2, 0, 2, 3, 4, 5, 6],
    };
    const { hidden } = viewEdges(mesh, VIEWS.front);
    const border = Math.hypot(8, 0) + 2 * Math.hypot(4, 8);
    // The square border is visible; the triangle border is hidden over its full length.
    expect(total(hidden)).toBeCloseTo(border, 1);
  });

  test("the right view looks along -X: a face at x = 10 hides an open triangle at x = 5, and not the reverse", () => {
    const square = [10, 0, 0, 10, 10, 0, 10, 10, 10, 10, 0, 10];
    const triangle = [5, 1, 1, 5, 9, 1, 5, 5, 9];
    const behind = viewEdges({ positions: [...square, ...triangle], triangles: [0, 1, 2, 0, 2, 3, 4, 5, 6] }, VIEWS.right);
    expect(total(behind.hidden)).toBeCloseTo(8 + 2 * Math.hypot(4, 8), 1);
    const moved = [...square.map((v, i) => (i % 3 === 0 ? 0 : v)), ...triangle];
    const before = viewEdges({ positions: moved, triangles: [0, 1, 2, 0, 2, 3, 4, 5, 6] }, VIEWS.right);
    expect(total(before.hidden)).toBeCloseTo(0, 1);
  });

  test("a triangle covers only the points inside its three edges", () => {
    // One triangle at y = 0, and behind it a larger open triangle whose edges pass outside each of its edges.
    const mesh: EdgeMesh = {
      positions: [0, 0, 0, 10, 0, 0, 0, 0, 10, -5, 5, -5, 20, 5, -5, -5, 5, 20],
      // The vertex order puts the long edge of the front triangle first, so each weight of depthAt is tested
      // inside the bounding box of the triangle.
      triangles: [1, 2, 0, 3, 4, 5],
    };
    expect(total(viewEdges(mesh, VIEWS.front).hidden)).toBeCloseTo(0, 1);
  });

  test("an empty mesh gives no edges", () => {
    expect(viewEdges({ positions: [], triangles: [] }, VIEWS.right)).toEqual({ visible: [], hidden: [] });
  });
});

/**
 * A 20 x 20 x 10 plate with a 6 x 6 x 4 blind pocket at the centre of its top face, as a closed mesh. The top face
 * is a square ring of 8 triangles around the pocket rim.
 */
function pocketPlate(): EdgeMesh {
  const positions: number[] = [];
  const triangles: number[] = [];
  const v = (x: number, y: number, z: number) => (positions.push(x, y, z), positions.length / 3 - 1);
  const quad = (a: number, b: number, c: number, d: number) => triangles.push(a, b, c, a, c, d);
  // Outer corners, bottom (z 0) and top (z 10).
  const b = [v(0, 0, 0), v(20, 0, 0), v(20, 20, 0), v(0, 20, 0)];
  const t = [v(0, 0, 10), v(20, 0, 10), v(20, 20, 10), v(0, 20, 10)];
  // Pocket rim (z 10) and floor (z 6).
  const r = [v(7, 7, 10), v(13, 7, 10), v(13, 13, 10), v(7, 13, 10)];
  const f = [v(7, 7, 6), v(13, 7, 6), v(13, 13, 6), v(7, 13, 6)];
  quad(b[0]!, b[3]!, b[2]!, b[1]!); // bottom, normal -Z
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    quad(b[i]!, b[j]!, t[j]!, t[i]!); // outer side, outward
    quad(t[i]!, t[j]!, r[j]!, r[i]!); // top ring, normal +Z
    quad(r[i]!, r[j]!, f[j]!, f[i]!); // pocket wall, normal toward the pocket axis
  }
  quad(f[0]!, f[1]!, f[2]!, f[3]!); // pocket floor, normal +Z
  return { positions, triangles };
}

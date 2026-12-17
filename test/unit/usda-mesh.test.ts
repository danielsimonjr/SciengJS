/** The mesh builder of the USD text reader (design sections "USD transforms" and "USD meshes"). */
import { describe, expect, test } from "bun:test";
import type { CadMesh } from "../../src/mesh/read.ts";
import { readUsda } from "../../src/mesh/usda-mesh.ts";
import { writeUsda } from "../../src/mesh/usd.ts";
import { BOX_INDICES, bounds, boxVertices, volume6 } from "../support/mesh-files.ts";
import { rejection } from "../support/rejections.ts";
import { boxPrim, meshPrim, usdaFile, xformPrim } from "../support/usd-files.ts";

const NONE = 'uniform token subdivisionScheme = "none"';
const TRI = [0, 0, 0, 1, 0, 0, 0, 1, 0];
/** One triangle in a Mesh with the given extra lines. */
const tri = (more: string[] = [], name = "t"): string => meshPrim(name, TRI, [3], [0, 1, 2], [NONE, ...more]);
const read = (prims: string, stage?: string, maxFacets = 1000) => readUsda(usdaFile(prims, stage), maxFacets);
const meshes = (prims: string, stage?: string): CadMesh[] => read(prims, stage).meshes;
/** The positions of the first mesh, rounded to 4 decimals, with no negative zero. */
const positions = (prims: string, stage?: string): number[] => Array.from(meshes(prims, stage)[0]!.positions, (v) => Math.round(v * 1e4) / 1e4 + 0);
/** The error of a file: the code, the message, the line and the column. */
function fault(prims: string, maxFacets = 1000): [string, string, number | undefined, number | undefined] {
  const err = rejection(() => read(prims, undefined, maxFacets));
  return [err.code, err.message, err.line, err.column];
}
/** A triangle below an Xform with the given property lines. */
const under = (lines: string[], more: string[] = []): string => xformPrim("x", lines, [meshPrim("t", TRI, [3], [0, 1, 2], [NONE, ...more], "    ")]);
const order = (...names: string[]): string => `uniform token[] xformOpOrder = [${names.map((n) => `"${n}"`).join(", ")}]`;

describe("the triangles of a mesh", () => {
  test("a face of three points is one triangle, in the mesh form of the stage", () => {
    const { meshes: found, warnings } = read(tri());
    expect(warnings).toEqual([]);
    expect(found.length).toBe(1);
    const mesh = found[0]!;
    expect(mesh.name).toBe("t");
    expect(mesh.positions).toBeInstanceOf(Float32Array);
    expect(Array.from(mesh.positions)).toEqual(TRI);
    expect(mesh.normals).toBeUndefined();
    expect(mesh.indices).toBeInstanceOf(Uint32Array);
    expect(Array.from(mesh.indices)).toEqual([0, 1, 2]);
    expect(mesh.faces).toEqual([{ first: 0, last: 0, color: null }]);
  });

  test("a face of n points becomes a fan of n minus 2 triangles from its first point", () => {
    const square = [0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0];
    expect(Array.from(meshes(meshPrim("q", square, [4], [0, 1, 2, 3], [NONE]))[0]!.indices)).toEqual([0, 1, 2, 0, 2, 3]);
    const pentagon = [2, 0, 0, 3, 2, 0, 1.5, 3, 0, 0, 2, 0, 1, 0, 0];
    const five = read(meshPrim("p", pentagon, [5], [4, 0, 1, 2, 3], [NONE]));
    expect(Array.from(five.meshes[0]!.indices)).toEqual([4, 0, 1, 4, 1, 2, 4, 2, 3]);
    expect(five.warnings).toEqual([]);
    const mixed = meshes(meshPrim("m", [...square, 5, 5, 5], [3, 4, 3], [0, 1, 4, 0, 1, 2, 3, 2, 3, 4], [NONE]))[0]!;
    expect(Array.from(mixed.indices)).toEqual([0, 1, 4, 0, 1, 2, 0, 2, 3, 2, 3, 4]);
    expect(mixed.faces).toEqual([{ first: 0, last: 3, color: null }]);
    expect(mixed.positions.length).toBe(15);
  });

  test("a box of six quads has the triangles, the bounds and the volume of the box", () => {
    const found = meshes(boxPrim("box", [10, 20, 30]));
    expect(Array.from(found[0]!.indices)).toEqual(BOX_INDICES);
    expect(Array.from(found[0]!.positions)).toEqual(boxVertices([10, 20, 30]));
    expect(bounds(found)).toEqual({ min: [0, 0, 0], max: [10, 20, 30] });
    expect(volume6(found)).toBe(6 * 6000);
  });

  test("the reader keeps a point that no face uses", () => {
    const mesh = meshes(meshPrim("t", [...TRI, 9, 9, 9], [3], [0, 1, 2], [NONE]))[0]!;
    expect(Array.from(mesh.positions)).toEqual([...TRI, 9, 9, 9]);
  });

  test("a left-handed mesh gets the order of each triangle turned", () => {
    const square = [0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0];
    expect(Array.from(meshes(meshPrim("q", square, [4], [0, 1, 2, 3], [NONE, 'uniform token orientation = "leftHanded"']))[0]!.indices)).toEqual([0, 2, 1, 0, 3, 2]);
    const box = meshes(boxPrim("box", [1, 2, 3], ['uniform token orientation = "leftHanded"']));
    expect(volume6(box)).toBe(-36);
  });

  test("a Mesh with no faceVertexCounts, or with an empty one, gives no mesh", () => {
    expect(meshes('def Mesh "a" {}\ndef Mesh "b" { int[] faceVertexCounts = [] }\ndef Mesh "c" { point3f[] points = [(0, 0, 0)]\n int[] faceVertexIndices = [0] }')).toEqual([]);
    expect(meshes(`def Mesh "a" { int[] faceVertexCounts = None }\n${tri()}`).map((m) => m.name)).toEqual(["t"]);
  });

  test("a Mesh with faces needs points and indexes", () => {
    expect(fault('def Mesh "a" {\n  int[] faceVertexCounts = [3]\n  int[] faceVertexIndices = [0, 0, 0] }')).toEqual(["E_INPUT", 'line 7: the mesh "a" has faces and no points', 7, 1]);
    expect(fault('def Mesh "a" {\n  int[] faceVertexCounts = [3]\n  point3f[] points = [(0, 0, 0)] }')).toEqual(["E_INPUT", 'line 7: the mesh "a" has faces and no faceVertexIndices', 7, 1]);
  });

  test("the sum of the counts must be the number of the indexes", () => {
    const message = (counts: number[], indices: number[]): string => fault(meshPrim("m", TRI, counts, indices))[1];
    expect(fault(meshPrim("m", TRI, [3, 3], [0, 1, 2, 0, 1]))).toEqual(["E_INPUT", "line 11: faceVertexIndices has 5 indexes, and the sum of faceVertexCounts is 6", 11, 11]);
    expect(message([3], [0, 1, 2, 0])).toBe("line 11: faceVertexIndices has 4 indexes, and the sum of faceVertexCounts is 3");
    expect(message([4], [0, 1, 2])).toBe("line 11: faceVertexIndices has 3 indexes, and the sum of faceVertexCounts is 4");
  });

  test("an index that is not less than the point count rejects", () => {
    expect(fault(meshPrim("m", TRI, [3, 3], [0, 1, 2, 0, 3, 1]))).toEqual(["E_INPUT", "line 11: faceVertexIndices[4] is 3; the mesh has 3 points", 11, 11]);
    expect(fault(meshPrim("m", TRI, [3], [0, 1, 4294967296]))[1]).toBe("line 11: faceVertexIndices[2] is 4294967296; the mesh has 3 points");
    expect(fault(meshPrim("m", [], [3], [0, 0, 0]))[1]).toBe("line 11: faceVertexIndices[0] is 0; the mesh has 0 points");
    expect(meshes(meshPrim("m", TRI, [3], [2, 2, 2], [NONE])).length).toBe(1);
  });

  test("a triangle sum over the facet limit rejects with E_LIMIT, over all meshes", () => {
    const square = meshPrim("q", [0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0], [4], [0, 1, 2, 3], [NONE]);
    expect(read(`${square}\n${tri()}`, undefined, 3).meshes.length).toBe(2);
    expect(fault(`${square}\n${square}`, 3)).toEqual(["E_LIMIT", "line 17: the usda file has more than 3 triangles", 17, 11]);
    expect(fault(`${square}\n${square}\n${square}`, 4)[0]).toBe("E_LIMIT");
    expect(fault(meshPrim("p", [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, -1, 0.5, 0], [5], [0, 1, 2, 3, 4]), 2)[0]).toBe("E_LIMIT");
    // A mesh that the reader does not draw does not count.
    expect(read(`${square}\n${xformPrim("x", ['token visibility = "invisible"'], [square])}\n${square}`, undefined, 4).meshes.length).toBe(2);
  });
});

describe("the faces that are not convex", () => {
  const face = (points: number[], more: string[] = []): string[] => {
    const n = points.length / 3;
    return read(meshPrim("f", points, [n], Array.from({ length: n }, (_, i) => i), [NONE, ...more])).warnings;
  };
  const ONE = ["1 face is not convex; the fan of triangles can draw it wrong"];

  test("a convex face gives no warning, in each plane and in each direction", () => {
    expect(face([0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0])).toEqual([]);
    expect(face([0, 2, 0, 2, 2, 0, 2, 0, 0, 0, 0, 0])).toEqual([]);
    expect(face([0, 0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 2])).toEqual([]);
    expect(face([0, 0, 0, 0, 0, 2, 2, 0, 2, 2, 0, 0])).toEqual([]);
    expect(face([5, 5, 5, 7, 5, 6, 7, 7, 7, 5, 7, 6])).toEqual([]);
    expect(face([0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0], ['uniform token orientation = "leftHanded"'])).toEqual([]);
  });

  test("a face with a corner that turns against the normal gives the warning", () => {
    // An arrow head: the corner at (1, 0.5) turns in.
    expect(face([0, 0, 0, 1, 0.5, 0, 2, 0, 0, 1, 2, 0])).toEqual(ONE);
    expect(face([1, 2, 0, 2, 0, 0, 1, 0.5, 0, 0, 0, 0])).toEqual(ONE);
    expect(face([0, 0, 0, 0, 1, 0.5, 0, 2, 0, 0, 1, 2])).toEqual(ONE);
    expect(face([0, 0, 0, 0.5, 0, 1, 0, 0, 2, 2, 0, 1])).toEqual(ONE);
    // The corner that turns in is the first point or the last point of the face.
    expect(face([1, 0.5, 0, 2, 0, 0, 1, 2, 0, 0, 0, 0])).toEqual(ONE);
    expect(face([2, 0, 0, 1, 2, 0, 0, 0, 0, 1, 0.5, 0])).toEqual(ONE);
    // An L shape of six points.
    expect(face([0, 0, 0, 2, 0, 0, 2, 1, 0, 1, 1, 0, 1, 2, 0, 0, 2, 0])).toEqual(ONE);
  });

  test("points in a line, a face with no area and a small rounding error give no warning", () => {
    expect(face([0, 0, 0, 1, 0, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0])).toEqual([]);
    expect(face([0, 0, 0, 1, 0, 0, 2, 0, 0, 3, 0, 0])).toEqual([]);
    expect(face([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1])).toEqual([]);
    expect(face([0, 0, 0, 1, 1e-10, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0])).toEqual([]);
    expect(face([0, 0, 0, 1, 1e-7, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0])).toEqual(ONE);
    // The same small error in a face with its normal along X, and in a face with its normal along Y.
    expect(face([0, 0, 0, 0, 1, 1e-10, 0, 2, 0, 0, 2, 2, 0, 0, 2])).toEqual([]);
    expect(face([0, 0, 0, 1e-10, 0, 1, 0, 0, 2, 2, 0, 2, 2, 0, 0])).toEqual([]);
    // The tolerance is relative: the same shapes at a size of 1e6 and of 1e-6.
    for (const k of [1e6, 1e-6]) {
      expect(face([0, 0, 0, 1, 1e-10, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0].map((v) => v * k))).toEqual([]);
      expect(face([0, 0, 0, 1, 0.5, 0, 2, 0, 0, 1, 2, 0].map((v) => v * k))).toEqual(ONE);
    }
  });

  test("a triangle has no test, and the warning counts the faces of all meshes", () => {
    const arrow = meshPrim("a", [0, 0, 0, 1, 0.5, 0, 2, 0, 0, 1, 2, 0], [4, 3, 4], [0, 1, 2, 3, 0, 1, 2, 0, 1, 2, 3], [NONE]);
    expect(read(`${arrow}\n${arrow}`).warnings).toEqual(["4 faces are not convex; the fan of triangles can draw them wrong"]);
  });
});

describe("the units and the up axis", () => {
  const P = [1, 2, 3, 4, 5, 6, 7, 8, 10];
  const one = (stage: string): number[] => positions(meshPrim("t", P, [3], [0, 1, 2], [NONE]), stage);

  test("the reader multiplies each length by metersPerUnit times 1000", () => {
    expect(one('( metersPerUnit = 0.001\n upAxis = "Z" )')).toEqual(P);
    expect(one('( metersPerUnit = 1\n upAxis = "Z" )')).toEqual(P.map((v) => v * 1000));
    expect(one('( metersPerUnit = 0.0254\n upAxis = "Z" )')).toEqual(P.map((v) => Math.round(v * 254000) / 1e4));
    expect(one('( upAxis = "Z" )')).toEqual(P.map((v) => v * 10));
  });

  test("with the Y axis up, a point (x, y, z) becomes (x, -z, y), and the triangles stay turned outward", () => {
    expect(one('( metersPerUnit = 0.001\n upAxis = "Y" )')).toEqual([1, -3, 2, 4, -6, 5, 7, -10, 8]);
    expect(one("( metersPerUnit = 0.001 )")).toEqual([1, -3, 2, 4, -6, 5, 7, -10, 8]);
    expect(one("")).toEqual([10, -30, 20, 40, -60, 50, 70, -100, 80]);
    const box = meshes(boxPrim("b", [1, 2, 3]), "( metersPerUnit = 0.001 )");
    expect(bounds(box)).toEqual({ min: [0, -3, 0], max: [1, 0, 2] });
    expect(volume6(box)).toBe(36);
    expect(Array.from(box[0]!.indices)).toEqual(BOX_INDICES);
  });

  test("the numbers of a file in millimetres with Z up do not change, to the last bit", () => {
    const values = [0.1, 1 / 3, 123456.789, -7.000001, 1e-20, 3.4e38, 16777217, 0.30000001192092896, 0.5];
    const found = meshes(meshPrim("t", values, [3], [0, 1, 2], [NONE]))[0]!.positions;
    expect(Array.from(found)).toEqual(values.map((v) => Math.fround(v)));
  });

  test("a coordinate that is not a finite single-precision number after the transform rejects", () => {
    expect(fault(meshPrim("t", [0, 0, 0, 1, 0, 0, 0, 3.5e38, 0], [3], [0, 1, 2]))).toEqual(["E_INPUT", "line 9: point 2 of the mesh \"t\" is not a finite single-precision number after the transform", 9, 15]);
    expect(rejection(() => read(tri(), "( metersPerUnit = 1e40 )")).message).toBe('line 5: point 1 of the mesh "t" is not a finite single-precision number after the transform');
    expect(rejection(() => read(meshPrim("t", [0, 0, 0, 1e300, 1e300, 0, 0, 1e-300, 0], [3], [0, 1, 2]), "( metersPerUnit = 1e300 )")).code).toBe("E_INPUT");
  });
});

describe("the transforms", () => {
  test("with no xformOpOrder the op attributes have no effect", () => {
    expect(positions(under(["double3 xformOp:translate = (5, 6, 7)"]))).toEqual(TRI);
    expect(positions(under(["double3 xformOp:translate = (5, 6, 7)", order()]))).toEqual(TRI);
    expect(positions(under(["double3 xformOp:translate = (5, 6, 7)", "double3 xformOp:translate:b = (1, 0, 0)", order("xformOp:translate:b")]))).toEqual([1, 0, 0, 2, 0, 0, 1, 1, 0]);
  });

  test("translate and scale", () => {
    expect(positions(under(["double3 xformOp:translate = (5, 6, 7)", order("xformOp:translate")]))).toEqual([5, 6, 7, 6, 6, 7, 5, 7, 7]);
    expect(positions(under(["float3 xformOp:scale = (2, 3, 4)", order("xformOp:scale")], []))).toEqual([0, 0, 0, 2, 0, 0, 0, 3, 0]);
    expect(positions(xformPrim("x", ["float3 xformOp:scale = (2, 3, 4)", order("xformOp:scale")], [meshPrim("t", [1, 1, 1, 1, 0, 0, 0, 1, 0], [3], [0, 1, 2], [NONE])]))).toEqual([2, 3, 4, 2, 0, 0, 0, 3, 0]);
  });

  test("a rotation about one axis turns counter-clockwise for a positive angle, with exact values at each multiple of 90 degrees", () => {
    const turned = (op: string, angle: number): number[] => Array.from(meshes(xformPrim("x", [`float xformOp:${op} = ${angle}`, order(`xformOp:${op}`)], [meshPrim("t", [1, 0, 0, 0, 1, 0, 0, 0, 1], [3], [0, 1, 2], [NONE])]))[0]!.positions, (v) => v + 0);
    expect(turned("rotateX", 90)).toEqual([1, 0, 0, 0, 0, 1, 0, -1, 0]);
    expect(turned("rotateY", 90)).toEqual([0, 0, -1, 0, 1, 0, 1, 0, 0]);
    expect(turned("rotateZ", 90)).toEqual([0, 1, 0, -1, 0, 0, 0, 0, 1]);
    expect(turned("rotateZ", 180)).toEqual([-1, 0, 0, 0, -1, 0, 0, 0, 1]);
    expect(turned("rotateZ", 270)).toEqual([0, -1, 0, 1, 0, 0, 0, 0, 1]);
    expect(turned("rotateZ", -90)).toEqual([0, -1, 0, 1, 0, 0, 0, 0, 1]);
    expect(turned("rotateZ", 360)).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    expect(turned("rotateZ", -450)).toEqual([0, -1, 0, 1, 0, 0, 0, 0, 1]);
    expect(turned("rotateX", 0)).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    const c = Math.fround(Math.cos(Math.PI / 6));
    const s = Math.fround(Math.sin(Math.PI / 6));
    expect(turned("rotateZ", 30)).toEqual([c, s, 0, -s, c, 0, 0, 0, 1]);
    expect(turned("rotateX", 30)).toEqual([1, 0, 0, 0, c, s, 0, -s, c]);
    expect(turned("rotateY", 30)).toEqual([c, 0, -s, 0, 1, 0, s, 0, c]);
    expect(turned("rotateZ", 45)[0]).toBe(Math.fround(Math.SQRT1_2));
  });

  test("the last op of the order applies to a point first", () => {
    const lines = ["double3 xformOp:translate = (10, 0, 0)", "float xformOp:rotateZ = 90", "float3 xformOp:scale = (2, 1, 1)"];
    expect(positions(under([...lines, order("xformOp:translate", "xformOp:rotateZ")]))).toEqual([10, 0, 0, 10, 1, 0, 9, 0, 0]);
    expect(positions(under([...lines, order("xformOp:rotateZ", "xformOp:translate")]))).toEqual([0, 10, 0, 0, 11, 0, -1, 10, 0]);
    expect(positions(under([...lines, order("xformOp:translate", "xformOp:rotateZ", "xformOp:scale")]))).toEqual([10, 0, 0, 10, 2, 0, 9, 0, 0]);
    expect(positions(under([...lines, order("xformOp:scale", "xformOp:rotateZ", "xformOp:translate")]))).toEqual([0, 10, 0, 0, 11, 0, -2, 10, 0]);
  });

  test("a rotation about three axes turns in the sequence of its letters, and its values are the angles for X, Y and Z", () => {
    const axes = ["float xformOp:rotateX = 90", "float xformOp:rotateY = 90", "float xformOp:rotateZ = 90"];
    const single: Record<string, string> = { X: "xformOp:rotateX", Y: "xformOp:rotateY", Z: "xformOp:rotateZ" };
    const P = [1, 2, 3, 4, 5, 6, 7, 8, 10];
    const mesh = meshPrim("t", P, [3], [0, 1, 2], [NONE], "    ");
    for (const letters of ["XYZ", "XZY", "YXZ", "YZX", "ZXY", "ZYX"]) {
      // The first letter applies first, so its single op is the last of the order.
      const parts = positions(xformPrim("x", [...axes, order(...[...letters].reverse().map((l) => single[l]!))], [mesh]));
      expect(positions(xformPrim("x", [`float3 xformOp:rotate${letters} = (90, 90, 90)`, order(`xformOp:rotate${letters}`)], [mesh]))).toEqual(parts);
    }
    const turn = (op: string, angles: string): number[] => positions(xformPrim("x", [`float3 xformOp:${op} = ${angles}`, order(`xformOp:${op}`)], [mesh])).slice(0, 3);
    expect(turn("rotateXYZ", "(90, 0, 0)")).toEqual([1, -3, 2]);
    expect(turn("rotateZYX", "(90, 0, 0)")).toEqual([1, -3, 2]);
    expect(turn("rotateXYZ", "(0, 90, 0)")).toEqual([3, 2, -1]);
    expect(turn("rotateYZX", "(0, 0, 90)")).toEqual([-2, 1, 3]);
    expect(turn("rotateXYZ", "(90, 90, 0)")).toEqual([2, -3, -1]);
    expect(turn("rotateYXZ", "(90, 90, 0)")).toEqual([3, 1, 2]);
    expect(turn("rotateXYZ", "(90, 0, 90)")).toEqual([3, 1, 2]);
    expect(turn("rotateZXY", "(90, 0, 90)")).toEqual([-2, -3, 1]);
    expect(turn("rotateXZY", "(0, 90, 90)")).toEqual([3, 1, 2]);
    expect(turn("rotateYZX", "(0, 90, 90)")).toEqual([-2, 3, -1]);
  });

  test("a transform matrix has the translation in its last row", () => {
    expect(positions(under(["matrix4d xformOp:transform = ( (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (5, 6, 7, 1) )", order("xformOp:transform")]))).toEqual([5, 6, 7, 6, 6, 7, 5, 7, 7]);
    // The first row is the image of the X axis.
    expect(positions(under(["matrix4d xformOp:transform = ( (0, 2, 0, 0), (-3, 0, 0, 0), (0, 0, 1, 0), (1, 1, 1, 1) )", order("xformOp:transform")]))).toEqual([1, 1, 1, 1, 3, 1, -2, 1, 1]);
    expect(positions(xformPrim("x", ["matrix4d xformOp:transform = ( (1, 2, 3, 0), (4, 5, 6, 0), (7, 8, 9, 0), (10, 11, 12, 1) )", order("xformOp:transform")], [meshPrim("t", [1, 1, 1, 0, 0, 1, 0, 0, 0], [3], [0, 1, 2], [NONE])]))).toEqual([22, 26, 30, 17, 19, 21, 10, 11, 12]);
  });

  test("the transform of each parent applies after the transform of the prim, and a Mesh has its own transform", () => {
    const inner = meshPrim("t", TRI, [3], [0, 1, 2], [NONE, "double3 xformOp:translate = (1, 0, 0)", order("xformOp:translate")], "        ");
    const middle = xformPrim("m", ["float xformOp:rotateZ = 90", order("xformOp:rotateZ")], [inner], "    ");
    const outer = xformPrim("o", ["float3 xformOp:scale = (10, 10, 10)", "double3 xformOp:translate = (0, 0, 5)", order("xformOp:translate", "xformOp:scale")], [middle]);
    expect(positions(outer)).toEqual([0, 10, 5, 0, 20, 5, -10, 10, 5]);
    // A sibling does not get the transform of the first child.
    expect(meshes(xformPrim("o", [], [xformPrim("a", ["double3 xformOp:translate = (9, 9, 9)", order("xformOp:translate")], [], "    "), tri()])).map((m) => Array.from(m.positions))).toEqual([TRI]);
  });

  test("a Scope and a prim with no type have no transform, and their children are read", () => {
    for (const head of ['def Scope "s"', 'def "s"']) {
      expect(positions(`${head} {\n double3 xformOp:translate = (5, 6, 7)\n ${order("xformOp:translate")}\n${tri()}\n}`)).toEqual(TRI);
    }
  });

  test("a transform that mirrors the mesh turns the order of each triangle", () => {
    const box = (lines: string[], more: string[] = []): CadMesh[] => meshes(xformPrim("x", lines, [boxPrim("b", [1, 2, 3], more, "    ")]));
    const mirrored = box(["float3 xformOp:scale = (-1, 1, 1)", order("xformOp:scale")]);
    expect(bounds(mirrored)).toEqual({ min: [-1, 0, 0], max: [0, 2, 3] });
    expect(volume6(mirrored)).toBe(36);
    expect(Array.from(mirrored[0]!.indices.subarray(0, 6))).toEqual([0, 3, 2, 0, 1, 3]);
    expect(volume6(box(["float3 xformOp:scale = (-1, -1, 1)", order("xformOp:scale")]))).toBe(36);
    expect(volume6(box(["float3 xformOp:scale = (-1, -1, -1)", order("xformOp:scale")]))).toBe(36);
    expect(volume6(box(["float3 xformOp:scale = (1, 1, -2)", order("xformOp:scale")]))).toBe(72);
    expect(volume6(box(["matrix4d xformOp:transform = ( (0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1) )", order("xformOp:transform")]))).toBe(36);
    // Each term of the determinant: three mirrors that swap two axes, and one turn of the three axes.
    expect(volume6(box(["matrix4d xformOp:transform = ( (0, 0, 1, 0), (0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 0, 1) )", order("xformOp:transform")]))).toBe(36);
    expect(volume6(box(["matrix4d xformOp:transform = ( (1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1) )", order("xformOp:transform")]))).toBe(36);
    expect(volume6(box(["matrix4d xformOp:transform = ( (0, 1, 0, 0), (0, 0, 1, 0), (1, 0, 0, 0), (0, 0, 0, 1) )", order("xformOp:transform")]))).toBe(36);
    expect(volume6(box(["matrix4d xformOp:transform = ( (0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1) )", order("xformOp:transform")]))).toBe(36);
    // A mirror and a left-handed mesh together keep the order of the file.
    const both = box(["float3 xformOp:scale = (-1, 1, 1)", order("xformOp:scale")], ['uniform token orientation = "leftHanded"']);
    expect(Array.from(both[0]!.indices)).toEqual(BOX_INDICES);
    expect(volume6(box(["float xformOp:rotateZ = 90", order("xformOp:rotateZ")]))).toBe(36);
    // A scale of 0 is not a mirror.
    expect(Array.from(box(["float3 xformOp:scale = (0, 1, 1)", order("xformOp:scale")])[0]!.indices)).toEqual(BOX_INDICES);
  });

  test("an op that the reader does not read rejects when the order names it, and has no effect when the order does not", () => {
    expect(positions(under(["quatf xformOp:orient = (1, 0, 0, 0)", "float xformOp:constructor = 5", "float xformOp:rotateW = 5"]))).toEqual(TRI);
    expect(fault(under(["quatf xformOp:orient = (1, 0, 0, 0)", order("xformOp:orient")]))).toEqual(["E_UNSUPPORTED", "line 9: the reader does not read the transform op xformOp:orient", 9, 11]);
    expect(fault(under(["float xformOp:constructor = 5", order("xformOp:constructor")]))[0]).toBe("E_UNSUPPORTED");
    expect(fault(under(["double3 xformOp:translate = (1, 2, 3)", order("!invert!xformOp:translate")]))).toEqual(["E_UNSUPPORTED", "line 10: xformOpOrder names !invert!xformOp:translate; the reader does not invert an op", 10, 21]);
    expect(fault(under(["double3 xformOp:translate = (1, 2, 3)", order("!resetXformStack!", "xformOp:translate")]))).toEqual(["E_UNSUPPORTED", "line 10: xformOpOrder names !resetXformStack!; the reader does not reset the transform of the parents", 10, 21]);
  });

  test("a name of the order with no attribute value rejects with E_INPUT", () => {
    expect(fault(under([order("xformOp:translate")]))).toEqual(["E_INPUT", "line 9: xformOpOrder names xformOp:translate, and the prim has no value for that attribute", 9, 21]);
    expect(fault(under(["double3 xformOp:translate = None", order("xformOp:translate")]))[0]).toBe("E_INPUT");
    expect(fault(under(["double3 xformOp:translate", order("xformOp:translate")]))[0]).toBe("E_INPUT");
    expect(fault(under(["double3 xformOp:translate = (1, 2, 3)", order("translate")]))[1]).toBe("line 10: xformOpOrder names translate, and the prim has no value for that attribute");
    // The op of the parent is not the op of the child.
    expect(fault(xformPrim("x", ["double3 xformOp:translate = (1, 2, 3)"], [meshPrim("t", TRI, [3], [0, 1, 2], [order("xformOp:translate")])]))[0]).toBe("E_INPUT");
  });

  test("a fault of the transform of a prim with no mesh below it rejects too", () => {
    expect(fault(xformPrim("x", [order("xformOp:translate")]))[0]).toBe("E_INPUT");
  });
});

describe("the visibility", () => {
  test("an invisible prim and its children give no mesh", () => {
    const hidden = 'token visibility = "invisible"';
    expect(meshes(`${tri([hidden], "a")}\n${tri([], "b")}`).map((m) => m.name)).toEqual(["b"]);
    expect(meshes(`${xformPrim("x", [hidden], [xformPrim("y", [], [tri([], "a")])])}\n${tri([], "b")}`).map((m) => m.name)).toEqual(["b"]);
    expect(meshes(`def Scope "s" { ${hidden}\n${tri([], "a")} }\n${tri(['token visibility = "inherited"'], "b")}`).map((m) => m.name)).toEqual(["b"]);
    // The transform of an invisible prim is not read.
    expect(meshes(xformPrim("x", [hidden, order("xformOp:translate")], [tri()]))).toEqual([]);
  });
});

describe("the colours", () => {
  const colour = (values: string, interpolation?: string): string => `color3f[] primvars:displayColor = ${values}${interpolation === undefined ? "" : ` (\n interpolation = "${interpolation}"\n)`}`;
  const square = (more: string[]): string => meshPrim("q", [0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0, 1, 1, 1], [4, 3, 3, 4], [0, 1, 2, 3, 0, 1, 4, 1, 2, 4, 3, 2, 1, 0], [NONE, ...more]);

  test("a constant colour is the colour of each face", () => {
    expect(read(square([colour("[(1, 0.5, 0.25)]")])).meshes[0]!.faces).toEqual([{ first: 0, last: 5, color: [1, 0.5, 0.25] }]);
    expect(read(square([colour("[(1, 0.5, 0.25)]", "constant")])).meshes[0]!.faces).toEqual([{ first: 0, last: 5, color: [1, 0.5, 0.25] }]);
    expect(read(square([colour("None")])).meshes[0]!.faces).toEqual([{ first: 0, last: 5, color: null }]);
  });

  test("a uniform colour has one value for each face, and triangles in sequence with the same colour are one face group", () => {
    const faces = read(square([colour("[(1, 0, 0), (1, 0, 0), (0, 1, 0), (1, 0, 0)]", "uniform")])).meshes[0]!.faces;
    expect(faces).toEqual([{ first: 0, last: 2, color: [1, 0, 0] }, { first: 3, last: 3, color: [0, 1, 0] }, { first: 4, last: 5, color: [1, 0, 0] }]);
    const each = read(square([colour("[(1, 0, 0), (0.5, 0, 0), (0.5, 0.5, 0), (0.5, 0.5, 0.5)]", "uniform")])).meshes[0]!.faces;
    expect(each.map((f) => [f.first, f.last])).toEqual([[0, 1], [2, 2], [3, 3], [4, 5]]);
    const same = read(square([colour("[(0, 0, 1), (0, 0, 1), (0, 0, 1), (0, 0, 1)]", "uniform")])).meshes[0]!.faces;
    expect(same).toEqual([{ first: 0, last: 5, color: [0, 0, 1] }]);
  });

  test("the reader clamps each channel to the range 0 to 1", () => {
    expect(read(tri([colour("[(-0.5, 1.5, 0.5)]")])).meshes[0]!.faces[0]!.color).toEqual([0, 1, 0.5]);
    expect(read(tri([colour("[(2, -3, 1)]", "uniform")])).meshes[0]!.faces[0]!.color).toEqual([1, 0, 1]);
    // Two colours that are the same after the clamp are one face group.
    expect(read(square([colour("[(2, 0, 0), (1, 0, 0), (1, -1, 0), (5, 0, 0)]", "uniform")])).meshes[0]!.faces.length).toBe(1);
  });

  test("a different number of values rejects with E_INPUT", () => {
    expect(fault(square([colour("[(1, 0, 0), (0, 1, 0)]")]))).toEqual(["E_INPUT", "line 13: primvars:displayColor has 2 values; a constant colour has 1 value", 13, 15]);
    expect(fault(square([colour("[]")]))[1]).toBe("line 13: primvars:displayColor has 0 values; a constant colour has 1 value");
    expect(fault(square([colour("[(1, 0, 0), (0, 1, 0), (0, 0, 1)]", "uniform")]))[1]).toBe("line 13: primvars:displayColor has 3 values; a uniform colour has one value for each of the 4 faces");
    expect(fault(square([colour("[(1, 0, 0), (0, 1, 0), (0, 0, 1), (0, 0, 1), (0, 0, 1)]", "uniform")]))[0]).toBe("E_INPUT");
  });

  test("each other interpolation and a colour with indices give no colour and one warning", () => {
    const vertex = read(`${square([colour("[(1, 0, 0), (0, 1, 0)]", "vertex")])}\n${tri([colour("[(1, 0, 0)]", "faceVarying")])}\n${tri([colour("[]", "varying")])}`);
    expect(vertex.meshes.map((m) => m.faces)).toEqual([[{ first: 0, last: 5, color: null }], [{ first: 0, last: 0, color: null }], [{ first: 0, last: 0, color: null }]]);
    expect(vertex.warnings).toEqual(["3 meshes have a display colour that is not constant and not uniform; the reader gives them no colour"]);
    const indexed = read(tri([colour("[(1, 0, 0), (0, 1, 0)]", "uniform"), "int[] primvars:displayColor:indices = [1]"]));
    expect(indexed.meshes[0]!.faces).toEqual([{ first: 0, last: 0, color: null }]);
    expect(indexed.warnings).toEqual(["1 mesh has a display colour with indices; the reader gives it no colour"]);
    // The indices with no colour give no warning.
    expect(read(tri(["int[] primvars:displayColor:indices = [1]"])).warnings).toEqual([]);
  });
});

describe("the names", () => {
  test("the name is the displayName of the Mesh, of its parent, or the name of the Mesh prim", () => {
    const mesh = (head: string): string => `${head} {\n point3f[] points = [(0, 0, 0), (1, 0, 0), (0, 1, 0)]\n int[] faceVertexCounts = [3]\n int[] faceVertexIndices = [0, 1, 2]\n ${NONE}\n}`;
    expect(meshes(mesh('def Mesh "prim"'))[0]!.name).toBe("prim");
    expect(meshes(mesh('def Mesh "prim" ( displayName = "shown \\"1\\"" )'))[0]!.name).toBe('shown "1"');
    expect(meshes(`def Xform "part" ( displayName = "the part" ) {\n${mesh('def Mesh "mesh"')}\n}`)[0]!.name).toBe("the part");
    expect(meshes(`def Xform "part" ( displayName = "the part" ) {\n${mesh('def Mesh "mesh" ( displayName = "own" )')}\n}`)[0]!.name).toBe("own");
    expect(meshes(`def Xform "part" {\n${mesh('def Mesh "mesh"')}\n}`)[0]!.name).toBe("mesh");
    // The displayName of a parent of the parent is not the name.
    expect(meshes(`def Xform "top" ( displayName = "top name" ) {\ndef Xform "part" {\n${mesh('def Mesh "mesh"')}\n}\n}`)[0]!.name).toBe("mesh");
    expect(meshes(mesh('def Mesh ""'))[0]!.name).toBe("model");
    expect(meshes(mesh('def Mesh "x" ( displayName = "" )'))[0]!.name).toBe("model");
    expect(meshes(mesh(`def Mesh "${"n".repeat(300)}"`))[0]!.name).toBe("n".repeat(256));
  });
});

describe("the warnings", () => {
  test("the asset paths, the skipped types and the subdivision surfaces", () => {
    const { meshes: found, warnings } = read(`def Sphere "s" {}\n${meshPrim("a", TRI, [3], [0, 1, 2])}\n${meshPrim("b", TRI, [3], [0, 1, 2], ['uniform token subdivisionScheme = "catmullClark"'])}\ndef Material "m" { def Shader "s" { asset inputs:file = @./a.png@\n asset b = @http://example.invalid/b.png@ } }\ndef Camera "c" {}\n${tri()}`);
    expect(found.length).toBe(3);
    expect(warnings).toEqual([
      "the file names 2 asset paths; the reader opens no file",
      "the reader skips each prim of the type Sphere",
      "the reader skips each prim of the type Camera",
      "2 meshes are subdivision surfaces; the reader draws the control mesh",
    ]);
    expect(read(`${meshPrim("a", TRI, [3], [0, 1, 2])}\ndef Shader "s" { asset f = @a@ }`).warnings).toEqual([
      "the file names 1 asset path; the reader opens no file",
      "1 mesh is a subdivision surface; the reader draws the control mesh",
    ]);
  });

  test("a mesh that gives no triangle gives no warning", () => {
    expect(read('def Mesh "a" { color3f[] primvars:displayColor = [] ( interpolation = "vertex" ) }').warnings).toEqual([]);
    expect(read(xformPrim("x", ['token visibility = "invisible"'], [meshPrim("a", TRI, [3], [0, 1, 2])])).warnings).toEqual([]);
  });
});

describe("the output of the USD writer comes back", () => {
  test("the points, the triangles, the colours and the mesh names of a usda output are unchanged", () => {
    const f = Math.fround;
    const source: CadMesh[] = [
      {
        name: 'the "first" mesh',
        positions: Float32Array.from([0.1, 1 / 3, -7.000001, 1e-20, 123456.789, 3.4e38, 5, 6, 7, 8, 9, 10]),
        normals: Float32Array.from([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
        indices: Uint32Array.from([0, 1, 2, 0, 2, 3, 3, 2, 1]),
        faces: [{ first: 0, last: 1, color: [1, 0.5, 0.25], name: "red" }, { first: 2, last: 2, color: [0, 0, 1] }],
      },
      { name: "second", positions: Float32Array.from(TRI), normals: undefined, indices: Uint32Array.from([0, 1, 2]), faces: [{ first: 0, last: 0, color: [0.2, 0.4, 0.6] }] },
    ];
    for (const metersPerUnit of [undefined, 0.001]) {
      const { meshes: found, warnings } = readUsda(new TextDecoder().decode(writeUsda(source, { metersPerUnit })), 1000);
      expect(warnings).toEqual([]);
      expect(found.map((m) => m.name)).toEqual(['the "first" mesh', "second"]);
      for (const [n, mesh] of found.entries()) {
        expect(Array.from(mesh.positions)).toEqual(Array.from(source[n]!.positions));
        expect(Array.from(mesh.indices)).toEqual(Array.from(source[n]!.indices));
        expect(mesh.normals).toBeUndefined();
      }
      expect(found[0]!.faces).toEqual([{ first: 0, last: 1, color: [1, 0.5, 0.25] }, { first: 2, last: 2, color: [0, 0, 1] }]);
      expect(found[1]!.faces).toEqual([{ first: 0, last: 0, color: [0.2, 0.4, 0.6] }]);
    }
    expect(f(0.1)).not.toBe(0.1);
  });

  test("a usda output in inches comes back in millimetres", () => {
    const source: CadMesh[] = [{ name: "a", positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 2, 0]), normals: undefined, indices: Uint32Array.from([0, 1, 2]), faces: [{ first: 0, last: 0, color: null }] }];
    const found = readUsda(new TextDecoder().decode(writeUsda(source, { metersPerUnit: 0.0254 })), 1000).meshes[0]!;
    expect(Array.from(found.positions)).toEqual([0, 0, 0, Math.fround(25.4), 0, 0, 0, Math.fround(50.8), 0]);
    // A mesh with no colour gets the default grey of the writer.
    expect(found.faces.length).toBe(1);
  });
});

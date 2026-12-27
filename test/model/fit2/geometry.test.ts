import { expect, test } from "bun:test";
import { OBJ_FAN_WARNING, OBJ_MATERIAL_WARNING } from "../../../src/mesh/read-obj.ts";
import type { CadMesh, CadProduct, MeshFile } from "../../../src/mesh/read.ts";
import type { PlyFile } from "../../../src/mesh/read-ply.ts";
import type { UsdaLayer } from "../../../src/mesh/usda-parse.ts";
import { geometry, positions } from "./geometry.ts";
import { fixture } from "./fixtures.ts";

function checkMesh(mesh: CadMesh, vertices: number, triangles: number) {
  expect(mesh.positions).toBeInstanceOf(Float32Array);
  expect(mesh.positions).toHaveLength(3 * vertices);
  expect(mesh.indices).toBeInstanceOf(Uint32Array);
  expect(mesh.indices).toHaveLength(3 * triangles);
  expect(mesh.indices.every(i => i < vertices)).toBe(true);
}

test("the CAD readers retain the products, faces, normals and indexed triangles", async () => {
  for (const [type, sizes] of [
    ["step", [[286, 280], [24, 12]]],
    ["iges", [[24, 12]]],
    ["brep", [[234, 228]]],
  ] as const) {
    const { product, meshes } = await geometry[type](fixture(type)) as { product: CadProduct; meshes: CadMesh[] };
    expect([...product.meshes, ...product.children.flatMap(child => child.meshes)]).toEqual(sizes.map((_, i) => i));
    expect(meshes).toHaveLength(sizes.length);
    sizes.forEach(([vertices, triangles], i) => {
      checkMesh(meshes[i], vertices, triangles);
      expect(meshes[i].normals).toBeInstanceOf(Float32Array);
      expect(meshes[i].faces.length).toBeGreaterThan(0);
    });
    if (type === "step") {
      expect(product.children.map(child => child.name)).toEqual(["blue_cylinder", "red_cube"]);
      expect(meshes[0].faces[0].color).toHaveLength(3);
    }
  }
}, 30000);

test("the mesh readers keep solids, material groups, vertex colors and warnings", async () => {
  const stl = await geometry.stl(fixture("stl")) as MeshFile;
  expect(stl.meshes.map(m => m.name)).toEqual(["left", "right"]);
  checkMesh(stl.meshes[0], 36, 12);
  const glb = await geometry.glb(fixture("glb")) as { meshes: CadMesh[] };
  checkMesh(glb.meshes[0], 8, 12);
  expect(glb.meshes[0].faces[0]).toMatchObject({ name: "plain", color: [1, 1, 1] });
  const obj = await geometry.obj(fixture("obj")) as MeshFile;
  expect(obj.meshes.map(m => m.name)).toEqual(["left", "right side"]);
  expect(obj.warnings).toEqual([OBJ_FAN_WARNING, OBJ_MATERIAL_WARNING]);
  const build = await geometry["3mf"](fixture("3mf")) as MeshFile;
  expect(build.meshes.map(m => m.name)).toEqual(["box", "small"]);
  expect(build.meshes[0].faces[0]).toMatchObject({ name: "red side", color: [1, 0, 0] });
  const ply = await geometry.ply(fixture("ply")) as PlyFile;
  checkMesh(ply.mesh, 4, 2);
  expect(ply.mesh.colors).toBeInstanceOf(Float32Array);
  expect(ply.elements).toEqual({ vertex: 4, face: 1 });
});

test("USD text retains source locations and hidden prims before tessellation", async () => {
  const { layer, meshes, warnings } = await geometry.usda(fixture("usda")) as MeshFile & { layer: UsdaLayer };
  expect(positions).toEqual(["usda"]);
  expect(layer.prims[0]).toMatchObject({ name: "geometry", line: 7, column: 1 });
  expect(layer.prims[0].ops).toBeInstanceOf(Map);
  expect(layer.prims[0].children[1]).toMatchObject({ name: "hidden", invisible: true, line: 27, column: 5 });
  expect(meshes.map(m => m.name)).toEqual(["triangles", "left_handed"]);
  expect(warnings).toHaveLength(4);
});

test("the binary USD package yields the same meshes as its crate without retaining the archive", async () => {
  const crate = await geometry.usdc(fixture("usdc")) as MeshFile;
  checkMesh(crate.meshes[0], 8, 12);
  const archive = await geometry.usdz(fixture("usdz"));
  expect(archive).toEqual({ name: "box-quads.usdc", others: 0, ...crate });
});

test("the adapter reads the supplied OBJ bytes on each call", async () => {
  const text = new TextDecoder().decode(fixture("obj")).replace("o left", "o changed");
  const obj = await geometry.obj(new TextEncoder().encode(text)) as MeshFile;
  expect(obj.meshes[0].name).toBe("changed");
});

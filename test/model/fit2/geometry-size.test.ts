import { expect, test } from "bun:test";
import { readUsdzLayer } from "../../../src/mesh/usdz-read.ts";
import { crateTables } from "../../../src/mesh/usdc-tables.ts";
import type { MeshFile } from "../../../src/mesh/read.ts";
import type { PlyFile } from "../../../src/mesh/read-ply.ts";
import { geometry } from "./geometry.ts";
import { geometrySize, geometryNotes, geometryCaps } from "./geometry-size.ts";

test("each geometry size sample has a growth method", () => {
  expect(Object.keys(geometryNotes).sort()).toEqual(Object.keys(geometry).sort());
  expect(Object.keys(geometrySize).sort()).toEqual(Object.keys(geometry).sort());
});

// OCCT uses a coarser tessellation for the cylinder in the larger compound.
const triangles: Record<string, number> = {
  step: 112, iges: 12, brep: 100, stl: 24, glb: 12, obj: 24, "3mf": 24, ply: 2, usda: 24, usdc: 12, usdz: 12,
};
for (const [type, perCopy] of Object.entries(triangles)) {
  test(type + " grows with translated geometry and valid indices", async () => {
    const target = Math.min(48 * 1024, geometryCaps[type]?.bytes ?? Infinity);
    const bytes = await geometrySize[type](target);
    expect(bytes.length).toBeGreaterThan(target * 0.7);
    expect(bytes.length).toBeLessThanOrEqual(target);
    const result = await geometry[type](bytes) as MeshFile | PlyFile;
    const meshes = "mesh" in result ? [result.mesh] : result.meshes;
    let count = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    for (const { positions, indices } of meshes) {
      count += indices.length / 3;
      expect(indices.every(index => index * 3 < positions.length)).toBe(true);
      for (let i = 0; i < positions.length; i += 3) {
        minX = Math.min(minX, positions[i]);
        maxX = Math.max(maxX, positions[i]);
      }
    }
    expect(count).toBeGreaterThan(perCopy);
    expect(count % perCopy).toBe(0);
    expect(maxX - minX).toBeGreaterThan(50);
  }, 30000);
}

test("the USD package aligns its binary layer and gives each box a distinct path", async () => {
  const bytes = await geometrySize.usdz(10240);
  const { name, binary } = readUsdzLayer(bytes);
  expect(name).toBe("box-quads.usdc");
  expect(binary!.byteOffset - bytes.byteOffset).toBe(64);
  const { ordered } = crateTables(binary!);
  const boxes = ordered.filter(p => p.parent?.name === "root" && p.name.startsWith("Cube"));
  expect(boxes.length).toBeGreaterThan(1);
  expect(new Set(boxes.map(p => p.name)).size).toBe(boxes.length);
  const result = await geometry.usdz(bytes) as MeshFile;
  expect(result.meshes.map(m => m.positions[0])).toEqual(boxes.map((_, i) => i * 100));
});

test("the STEP compound has unique entities and resolves every reference", async () => {
  const text = new TextDecoder().decode(await geometrySize.step(49152));
  const entities = [...text.matchAll(/^#(\d+) =/gm)].map(match => match[1]);
  const ids = new Set(entities);
  expect(ids.size).toBe(entities.length);
  expect([...text.matchAll(/#(\d+)/g)].every(match => ids.has(match[1]))).toBe(true);
});

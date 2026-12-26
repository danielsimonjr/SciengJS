import { expect, test } from "bun:test";
import type { CadMesh } from "../../src/mesh/read.ts";
import { writeU3d } from "../../src/mesh/u3d.ts";

const cube: CadMesh = {
  name: "cube",
  positions: Float32Array.of(0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1),
  indices: Uint32Array.of(0, 2, 1, 2, 0, 3, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7),
  normals: undefined,
  faces: [
    { first: 0, last: 1, color: [1, 0, 0] },
    { first: 2, last: 11, color: [0, 0, 1] },
  ],
};

function blocks(b: Buffer, start = 0) {
  const result = [];
  for (let p = start; p < b.length;) {
    const size = b.readUInt32LE(p + 4);
    expect(b.readUInt32LE(p + 8)).toBe(0);
    result.push({ type: b.readUInt32LE(p), data: b.subarray(p + 12, p + 12 + size), offset: p });
    p += 12 + 4 * Math.ceil(size / 4);
    expect(p).toBeLessThanOrEqual(b.length);
  }
  return result;
}

test("ECMA-363 uncompressed base mesh round trip", () => {
  const b = Buffer.from(writeU3d([cube], 1));
  const all = blocks(b);
  expect(all[0].type).toBe(0x00443355);
  expect(b.readUInt32LE(12)).toBe(0);
  expect(b.readUInt32LE(32)).toBe(106);
  expect(b.readUInt32LE(16)).toBe(12);
  expect(b.readBigUInt64LE(24)).toBe(BigInt(b.length));
  expect(b.readDoubleLE(36)).toBe(0.001);
  const nested = all
    .filter((v) => v.type === 0xffffff14)
    .flatMap(({ data }) => {
      const at = Math.ceil((10 + data.readUInt16LE()) / 4) * 4;
      const chain = blocks(data, at + 4);
      expect(data.readUInt32LE(at)).toBe(chain.length);
      return chain;
    });
  expect(nested.map((v) => v.type).sort()).toEqual([0xffffff22, 0xffffff23, 0xffffff24, 0xffffff31, 0xffffff45]);
  const materials = all.filter((v) => v.type === 0xffffff54);
  expect(materials.map(({ data }) => [0, 1, 2].map((i) => data.readFloatLE(18 + data.readUInt16LE() + 4 * i)))).toEqual([
    [1, 0, 0],
    [0, 0, 1],
  ]);
  const { data, offset, type } = all.at(-1)!;
  expect(type).toBe(0xffffff3b);
  expect(b.readUInt32LE(20)).toBe(offset);
  let p = 2 + data.readUInt16LE();
  const uint = () => data.readUInt32LE((p += 4) - 4);
  const float = () => data.readFloatLE((p += 4) - 4);
  expect(Array.from({ length: 7 }, uint)).toEqual([0, 12, 8, 12, 0, 0, 0]);
  expect(Array.from({ length: 24 }, float)).toEqual(Array.from(cube.positions));
  const normals = Array.from({ length: 36 }, float);
  expect(normals.slice(0, 3)).toEqual([0, 0, -1]);
  const indices = [];
  for (let i = 0; i < 12; i++) {
    expect(uint()).toBe(i < 2 ? 0 : 1);
    for (let j = 0; j < 3; j++) {
      indices.push(uint());
      expect(uint()).toBe(i);
    }
  }
  expect(indices).toEqual(Array.from(cube.indices));
  expect(p).toBe(data.length);
});

test("U3D bounds and numeric checks", () => {
  expect(() => writeU3d([cube], 0.0001)).toThrow(/limit/);
  expect(() => writeU3d([{ ...cube, positions: Float32Array.of(NaN, 0, 0) }], 1)).toThrow(/finite/);
  expect(() => writeU3d([{ ...cube, indices: Uint32Array.of(0, 2, 8) }], 1)).toThrow(/index/);
});

test("U3D accepts an exact budget and keeps vertex normals in each model", () => {
  const model = { ...cube, normals: new Float32Array(cube.positions.length).map((_, i) => (i % 3 === 2 ? 1 : 0)) };
  const bytes = writeU3d([model, model], 1);
  const exact = bytes.length / 1048576;
  expect(() => writeU3d([model, model], exact)).not.toThrow();
  expect(writeU3d([model, model], exact)).toEqual(bytes);
  expect(() => writeU3d([model, model], exact - 1 / 1048576)).toThrow(/limit/);
  const models = blocks(Buffer.from(bytes)).filter((v) => v.type === 0xffffff3b);
  expect(models).toHaveLength(2);
  for (const { data } of models) {
    const start = 2 + data.readUInt16LE();
    expect(data.readUInt32LE(start + 12)).toBe(8);
    const first = start + 28 + cube.positions.byteLength;
    expect(data.readFloatLE(first + 8)).toBe(1);
    expect(data.readUInt32LE(first + model.normals.byteLength + 16)).toBe(2);
  }
  expect(() => writeU3d([cube], 1, 0)).toThrow(/unit/);
  expect(() => writeU3d([], 1)).toThrow(/mesh/);
});

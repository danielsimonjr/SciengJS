import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { readUsda } from "../../src/mesh/usda-mesh.ts";
import { readUsdz } from "../../src/mesh/usdz-read.ts";
import { readUsdc } from "../../src/mesh/usdc.ts";
import { decodeLz4, differences } from "../../src/mesh/usdc-tables.ts";

const load = (path: string) => readFileSync(new URL(`../corpus/${path}`, import.meta.url));
const box = load("usdc/box-quads.usdc");

test("LZ4 reads literals, overlapping copies, long lengths and rejects a short or oversized block", () => {
  const read = (values: number[], max = 16) => [...decodeLz4(new Uint8Array(values), max)];
  expect(read([0x21, 65, 66, 2, 0, 0x10, 33])).toEqual([65, 66, 65, 66, 65, 66, 65, 33]);
  expect(read([240, 1, ...new Array(16).fill(8)])).toHaveLength(16);
  expect(read([31, 1, 1, 0, 1], 21)).toEqual(new Array(21).fill(1));
  for (const invalid of [[240], [16], [16, 65, 0], [16, 65, 0, 0], [16, 65, 2, 0], [31, 65, 1, 0, 1], [240, 2, ...new Array(17).fill(8)]]) {
    expect(() => read(invalid)).toThrow(/usdc/);
  }
});
test("the integer stream combines common and signed differences", () => {
  const bytes = new Uint8Array([1, 0, 0, 0, 228, 254, 0, 1, 0, 0, 1, 0]);
  expect([...differences(bytes, 4)]).toEqual([1, -1, 255, 65791]);
  expect(() => differences(bytes.subarray(0, -1), 4)).toThrow(/usdc/);
});
for (const name of ["box-quads", "colours", "nested-transforms"]) {
  test(`OpenUSD binary ${name} has the geometry and names of its text layer`, () => {
    const text = readUsda(load("usda/" + name + ".usda").toString(), 1000);
    const data = load("usdc/" + name + ".usdc");
    // OpenUSD stores color3f components as single-precision values.
    for (const mesh of text.meshes) for (const face of mesh.faces) {
      if (face.color) face.color = face.color.map(Math.fround) as [number, number, number];
    }
    expect(readUsdc(data, 1000).meshes).toEqual(text.meshes);
    expect(() => readUsdc(data, 1)).toThrow(/limit/);
  });
}
test("an OpenUSD package has the same mesh as the standalone layer", () => {
  expect(readUsdz(load("usdc/binary.usdz"), 1000)).toEqual(readUsdc(box, 1000));
});
test("a malformed crate rejects before copying its sections", () => {
  const toc = Number(box.readBigUInt64LE(16));
  for (const p of [0, 9, 16, toc, toc + 24, toc + 32, toc + 56, toc + 64]) {
    const corrupt = Buffer.from(box);
    corrupt.fill(255, p, p + 4);
    expect(() => readUsdc(corrupt, 100)).toThrow(/usdc/);
  }
  for (const n of [0, 7, 16, 48, toc - 1, box.length - 1]) expect(() => readUsdc(box.subarray(0, n), 100)).toThrow(/usdc/);
});

test("the binary reader refuses composition and time samples", () => {
  expect(() => readUsdc(load("usdc/bad/reference.usdc"), 10)).toThrow(/references/);
  expect(() => readUsdc(load("usdc/bad/animation.usdc"), 10)).toThrow(/timeSamples/);
});

test("the table must precede no data section and ranges cannot overlap", () => {
  const toc = Number(box.readBigUInt64LE(16));
  const tokens = Number(box.readBigUInt64LE(toc + 24));
  const damage = (at: number, value: number) => {
    const bytes = Buffer.from(box);
    bytes.writeBigUInt64LE(BigInt(value), at);
    return () => readUsdc(bytes, 100);
  };
  expect(damage(toc, 65)).toThrow(/limit/);
  expect(damage(toc + 56, tokens)).toThrow(/overlapping/);
  expect(damage(tokens, 262145)).toThrow(/limit/);
  expect(damage(tokens + 8, 8388609)).toThrow(/limit/);
  const more = Buffer.from(box);
  more[tokens + 24] = 1;
  expect(() => readUsdc(more, 100)).toThrow(/multi-block/);
});

test("the 0.7 and 0.8 writers preserve the same coloured meshes", () => {
  const legacy = load("usdc/legacy.usdc");
  expect(legacy[9]).toBe(7);
  expect(() => readUsdc(legacy, 100)).not.toThrow();
  expect(readUsdc(legacy, 100)).toEqual(readUsdc(load("usdc/colours.usdc"), 100));
});

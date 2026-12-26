import { expect, test } from "bun:test";
import { reader, sections } from "../support/prc-reader.ts";
import { PrcBits } from "../../src/mesh/prc-bits.ts";
import { writePrc } from "../../src/mesh/prc.ts";

const triangle = {
  name: "α",
  positions: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0),
  normals: undefined,
  indices: Uint32Array.of(0, 1, 2),
  faces: [{ first: 0, last: 0, color: [1, 0, 0] as [number, number, number] }],
};

test("PRC exponent, sign and literal mantissa bits cover the finite float range", () => {
  const w = new PrcBits(128);
  const values = [0, 1, -1, 2, -0.7, 1.234567890123, 40, 2000, 2 ** -149, (2 - 2 ** -23) * 2 ** 127];
  for (const value of values) w.real(value);
  const r = reader(w.bytes());
  expect(values.map(() => r.number())).toEqual(values);
});

test("PRC integers cross byte boundaries and preserve the unsigned high bit", () => {
  const w = new PrcBits(64);
  const values = [0, 1, 255, 256, 65536, 0xffffffff];
  for (const n of values) w.uint(n);
  const r = reader(w.bytes());
  expect(values.map(() => r.uint())).toEqual(values);
  expect(() => new PrcBits(1).uint(1)).toThrow(/limit/);
});

test("PRC has six compressed sections and a triangle with the calculated normal", () => {
  const bytes = writePrc([triangle], 1, 100000);
  expect(writePrc([triangle], 1, 100000)).toEqual(bytes);
  const streams = sections(bytes);
  expect(streams.map((r, i) => {
    if (i === 0 || i === 5) expect(r.uint()).toBe(0);
    return r.uint();
  })).toEqual([303, 304, 305, 306, 307, 301]);
  const { bits, uint, number } = streams[2]!;
  expect([uint(), bits(1), uint(), uint(), bits(1)]).toEqual([0, 1, 1, 172, 0]);
  expect(Array.from({ length: uint() }, number)).toEqual([...triangle.positions]);
  expect(bits(3)).toBe(0);
  expect(Array.from({ length: uint() }, number)).toEqual([0, 0, 1]);
  expect(uint()).toBe(0);
  expect(Array.from({ length: uint() }, uint)).toEqual([0, 0, 0, 3, 0, 6]);
  expect(Array.from({ length: 15 }, uint)).toEqual([1, 174, 1, 1, 0, 0, 2, 0, 1, 1, 0, 0, 1, 0, 0]);
});

test("PRC rejects invalid coordinates and the output limit", () => {
  expect(() => writePrc([triangle], 1, 100)).toThrow(/limit/);
  expect(() => writePrc([{ ...triangle, positions: Float32Array.of(Infinity) }], 1, 100000)).toThrow(/finite/);
});

test("the product tree keeps names, colours, child indices, unit and part references", () => {
  const blue = { ...triangle, name: "blue", faces: [{ first: 0, last: 0, color: [0, 0, 1] as [number, number, number] }] };
  const root = { name: "root", meshes: [1], children: [{ name: "group", meshes: [0], children: [] }] };
  const streams = sections(writePrc([triangle, blue], 2, 100000, root));
  const g = streams[0]!;
  expect(Array.from({ length: 4 }, g.uint)).toEqual([0, 303, 1, 201]);
  expect(g.bits(1)).toBe(0);
  expect(g.string()).toBe("__PRC_RESERVED_ATTRIBUTE_PRCInternalVersion");
  expect([g.uint(), g.bits(2), g.uint(), g.uint(), g.bits(1), g.uint()]).toEqual([1, 0, 1, 8137, 1, 0]);
  expect([g.number(), g.number(), g.string(), g.uint(), g.uint()]).toEqual([2000, 40, "", 0, 2]);
  expect(Array.from({ length: 6 }, g.number)).toEqual([1, 0, 0, 0, 0, 1]);
  const { bits, uint, string, number } = streams[1]!;
  expect([uint(), uint(), bits(1), uint()]).toEqual([304, 0, 1, 2]);
  function base(code: number, name: string) {
    expect([uint(), uint(), bits(1), string()]).toEqual([code, 0, 0, name]);
    const id = uint();
    expect([uint(), uint(), bits(1)]).toEqual([0, id, 1]);
  }
  for (const [index, name] of ["α", "blue"].entries()) {
    base(311, name);
    expect(Array.from({ length: 6 }, number)).toEqual([0, 0, 0, 1, 1, 0]);
    expect(uint()).toBe(1);
    base(237, name);
    expect([uint(), uint(), bits(8)]).toEqual([0, index + 1, 0]);
  }
  expect(uint()).toBe(4);
  for (const [name, part, children] of [["α", 1, []], ["group", 0, [0]], ["blue", 2, []], ["root", 0, [1, 2]]] as const) {
    base(310, name);
    expect([uint(), uint(), uint()]).toEqual([part, 0, 0]);
    expect(Array.from({ length: uint() }, uint)).toEqual([...children]);
    expect([bits(8), bits(1), number(), bits(8), uint(), bits(11)]).toEqual([0, 1, 2, 0, 4, 0]);
  }
  expect([uint(), uint(), bits(1), string(), uint(), uint()]).toEqual([302, 0, 0, "", 12, 4]);
});

test("vertex normal indices follow the triangle corners of each face", () => {
  const normals = Float32Array.of(0, 0, 1, 0, 1, 0, 1, 0, 0);
  const mesh = { ...triangle, normals, indices: Uint32Array.of(2, 0, 1, 1, 0, 2) };
  const { bits, uint, number } = sections(writePrc([mesh], 1, 100000))[2]!;
  expect([uint(), uint(), bits(1), uint(), uint(), bits(1)]).toEqual([305, 0, 1, 1, 172, 0]);
  expect(Array.from({ length: uint() }, number)).toEqual([...triangle.positions]);
  expect(bits(3)).toBe(0);
  expect(Array.from({ length: uint() }, number)).toEqual([...normals]);
  expect(uint()).toBe(0);
  expect(Array.from({ length: uint() }, uint)).toEqual([6, 6, 0, 0, 3, 3, 3, 3, 0, 0, 6, 6]);
});

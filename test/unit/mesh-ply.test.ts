import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { isPlyPointCloud, readPly } from "../../src/mesh/read-ply.ts";

const load = (file: string) => readFileSync(new URL(`../corpus/ply/${file}.ply`, import.meta.url));
const ascii = load("square").toString();
const parse = (source: string) => readPly(new TextEncoder().encode(source), 4);

for (const name of ["square", "little", "big"]) {
  test(`PLY ${name} has the same polygon and colours`, () => {
    const { mesh, elements, warnings } = readPly(load(name), 4);
    expect(elements).toEqual({ vertex: 4, face: 1 });
    expect(warnings).toEqual([]);
    expect([...mesh.indices]).toEqual([0, 1, 2, 0, 2, 3]);
    expect([...mesh.positions]).toEqual([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
    expect(mesh.colors![9]).toBeCloseTo(0.21586);
  });
}
for (const name of ["index", "count", "limit", "short"]) {
  test(`PLY rejects ${name}`, () => {
    expect(() => readPly(load("bad/" + name), 4)).toThrow(name === "limit" ? /limit/ : /PLY/);
  });
}
test("PLY checks the schema, scalar ranges, count, index and end of the data", () => {
  for (const source of [
    ascii.replace("ply", "plyX"), ascii.replace("ascii", "text"), ascii.replace("float x", "float z"),
    ascii.replace("float x", "float w"), ascii.replace("uchar red", "uchar alpha"),
    ascii.replace("uchar red", "float red"), ascii.replace("float y", "long y"),
    ascii.replace("uchar int", "float int"), ascii.replace("uchar int", "uchar float"),
    ascii.replace("255", "256"), ascii.replace("255", "1.1"), ascii.replace("255", "NaN"),
    ascii.replace("0 0 0\n", "0 0 1e40\n"), ascii.replace("4 0 1 2 3", "4 -1 1 2 3"),
    ascii.replace("4 0 1 2 3", "4 0 1 2"), ascii + "1", ascii.slice(0, 130),
    ascii.replace("list uchar", "list int").replace("4 0 1 2 3", "65537"),
    ascii.replace("4 0 1 2 3", "7 0 1 2 3 0 1 2"),
  ]) expect(() => parse(source)).toThrow(/PLY/);
  expect(() => readPly(load("square"), 4, 0)).toThrow(/limit/);
});
test("PLY checks extra lists and preserves vertex normals", () => {
  const source = `ply
format ascii 1.0
element edge 1
property list int8 uint16 ids
element vertex 1
property double x
property double y
property double z
property float nx
property float ny
property float nz
end_header
2 1 2
0 0 0 0 1 0
`;
  const { mesh, warnings } = parse(source);
  expect([...mesh.normals!]).toEqual([0, 1, 0]);
  expect(warnings.length).toBeGreaterThan(0);
  expect(() => parse(source.replace("2 1 2", "-1"))).toThrow(/PLY/);
});

test("the PLY header selects the viewer only for absent or empty face tables", () => {
  const zero = Buffer.from(ascii.replace("element face 1", "element face 0").replace("4 0 1 2 3\n", ""));
  for (const source of [load("points"), zero]) {
    expect(isPlyPointCloud(source)).toBe(true);
    expect(readPly(source, 4).mesh.points).toBe(true);
  }
  for (const name of ["square", "big", "little", "tetrahedron"]) expect(isPlyPointCloud(load(name))).toBe(false);
  expect(() => isPlyPointCloud(Buffer.from("ply\n"))).toThrow(/PLY/);
});

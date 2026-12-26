import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { checkImageMemory } from "../../src/fits/image.ts";
import { lasPoints, lasHeader } from "../../src/mesh/las.ts";
import { readPly } from "../../src/mesh/read-ply.ts";
import { readStl } from "../../src/mesh/read-stl.ts";
import { readGlb } from "../../src/mesh/read-glb.ts";
import { imagePixels, readDicom } from "../../src/dicom/reader.ts";
import { chooseDetail } from "../../src/molecule/build.ts";

const corpus = (name: string) => readFileSync(new URL("../corpus/" + name, import.meta.url));
const limit = expect.objectContaining({ code: "E_LIMIT" });
const mib = 1048576;

function atLimit(bytes: number, run: (memoryMb: number) => unknown) {
  expect(() => run(bytes / mib)).not.toThrow();
  expect(() => run((bytes - 1) / mib)).toThrow(limit);
}

test("FITS and dataset pixels reserve 18 work bytes each", () => {
  atLimit(18 * 7 * 13, mb => checkImageMemory(7, 13, mb));
});

test("DICOM reserves 32 bytes for each preview pixel", () => {
  const image = readDicom(corpus("dicom/grey.dcm"));
  const pixels = imagePixels(image, {}, 1);
  atLimit(pixels.byteLength * 32, mb => imagePixels(image, {}, mb));
});

test("LAS reserves 96 bytes per selected point", () => {
  const data = corpus("las/tile.las");
  atLimit(lasHeader(data).pointCount * 96, mb => lasPoints(data, {}, mb, []));
});

test("PLY checks all attribute and index buffers together", () => {
  const data = corpus("ply/points.ply");
  const { positions, colors, normals, indices } = readPly(data, 4).mesh;
  const bytes = [positions, colors, normals, indices].reduce((n, a) => n + (a?.byteLength ?? 0), 0);
  atLimit(bytes, mb => readPly(data, 4, mb));
});

for (const [name, read] of [["stl/box-binary.stl", readStl], ["glb/box.glb", readGlb]] as const) {
  test(`${name} checks facets before making the mesh`, () => {
    const data = corpus(name);
    const mesh = read(data, 12)[0]!;
    expect(mesh.positions.byteLength).toBeLessThanOrEqual(12 * 3 * 3 * 4);
    expect(mesh.indices.byteLength).toBe(12 * 3 * 4);
    expect(() => read(data, 11)).toThrow(limit);
  });
}

test("the coarsest molecule sphere fits its exact facet budget", () => {
  expect(() => chooseDetail(1, 0, 8)).not.toThrow();
  expect(() => chooseDetail(1, 0, 7)).toThrow(limit);
});

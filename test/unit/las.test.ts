import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { checkSource } from "../../src/check/stages.ts";
import { renderWithRegistry } from "../../src/core.ts";
import { lasPoints, lasHeader } from "../../src/mesh/las.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { STRUCTURE_SCHEMAS } from "../../src/structure/schemas.ts";
import { validate, type Schema } from "../support/json-schema.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";
import { tile } from "../support/las.ts";
import expected from "../corpus/las/expected.json" with { type: "json" };

const source = readFileSync(new URL("../corpus/las/tile.las", import.meta.url));
const limits = { maxMathChars: 8000, maxChemChars: 1000, maxCadNodes: 1000, maxCadFacets: 1000 };
const render = (format: "json" | "glb" | "html", options = {}) =>
  renderWithRegistry({ type: "las", source, format, options }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);

test("the tile header, check and public render paths", async () => {
  expect([...source]).toEqual([...tile()]);
  expect(lasHeader(source)).toEqual(expected["tile.las"]);
  expect(await checkSource("las", source, limits)).toEqual([]);
  expect((await checkSource("las", source.subarray(0, 400), limits))[0]?.code).toBe("E_INPUT");
  const json = JSON.parse(new TextDecoder().decode((await render("json")).bytes));
  expect(json).toEqual({ schema: "las", source: "las", version: 1, ...expected["tile.las"] });
  expect(validate(STRUCTURE_SCHEMAS.las as Schema, json)).toEqual([]);
  const { bytes, warnings } = await render("glb", { maxPoints: 3 });
  expect(warnings).toHaveLength(1);
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)));
  const primitive = gltf.meshes[0].primitives[0];
  expect(primitive.mode).toBe(0);
  expect(gltf.accessors[primitive.attributes.POSITION].count).toBe(3);
  expect(gltf.accessors[primitive.attributes.COLOR_0].count).toBe(3);
  expect(new TextDecoder().decode((await render("html")).bytes)).toContain("las model");
});

test("each layout uses signed coordinates, scale, offsets, classes and the RGB field of the format", () => {
  for (const minor of [2, 3, 4]) {
    for (const format of minor === 4 ? [0, 1, 2, 3, 6, 7, 8] : [0, 1, 2, 3]) {
      const bytes = tile(format, minor);
      const mesh = lasPoints(bytes, { maxPoints: 3 }, 1, []);
      expect([...mesh.positions]).toEqual([9, 10, 11, 10, 11, 12, 11, 12, 13]);
      expect(mesh.colors).toEqual(lasPoints(tile(), { maxPoints: 3 }, 1, []).colors);
      expect(mesh.colors!.slice(0, 3)).not.toEqual(mesh.colors!.slice(3, 6));
      const rgb = () => lasPoints(bytes, { color: "rgb" }, 1, []).colors!;
      if ([2, 3, 7, 8].includes(format)) expect([...rgb().slice(12)]).toEqual([0, 1, 0]);
      else expect(rgb).toThrow(/rgb/);
    }
  }
  const colors = lasPoints(source, { color: "elevation" }, 1, []).colors!;
  expect([...colors.slice(0, 3)]).toEqual([0, 0, 1]);
  expect([...colors.slice(12)]).toEqual([1, 0, 0]);
});

test("rejects bad offsets, counts, sizes, versions, scales, bounds, options and memory", () => {
  for (const edit of [
    (d: DataView) => d.setUint8(0, 0),
    (d: DataView) => d.setUint8(25, 5),
    (d: DataView) => d.setUint16(94, 374, true),
    (d: DataView) => d.setUint32(96, 374, true),
    (d: DataView) => d.setUint32(100, 2, true),
    (d: DataView) => d.setUint16(395, 2, true),
    (d: DataView) => d.setUint8(104, 135),
    (d: DataView) => d.setUint16(105, 35, true),
    (d: DataView) => d.setBigUint64(247, 0xffffffffffffffffn, true),
    (d: DataView) => d.setBigUint64(247, 0n, true),
    (d: DataView) => d.setFloat64(131, 0, true),
    (d: DataView) => d.setFloat64(155, NaN, true),
    (d: DataView) => d.setFloat64(179, 8, true),
  ]) {
    const bytes = tile();
    edit(new DataView(bytes.buffer));
    expect(() => lasHeader(bytes)).toThrow(/LAS/);
  }
  for (const bad of [tile(4, 3), tile(6, 3), source.subarray(1), source.subarray(0, -1), source.subarray(0, 100)]) {
    expect(() => lasHeader(bad)).toThrow(/LAS/);
  }
  for (const options of [{ maxPoints: 0 }, { maxPoints: 1.5 }, { maxPoints: 1000001 }, { color: "blue" }, { z: 2 }]) {
    expect(() => lasPoints(source, options, 1, [])).toThrow();
  }
  expect(() => lasPoints(source, {}, 0, [])).toThrow(/memory/);
});

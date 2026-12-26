import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { render } from "../../src/index.ts";
import { sections } from "../support/prc-reader.ts";

test("each PRC input pairs the file structure UUID with the root occurrence", async () => {
  for (const [type, file, parts, root] of [
    ["cad", "cad/plate-bore.json", 1, 1],
    ["step", "mesh/red_cube_blue_cylinder.step", 2, 5],
    ["iges", "mesh/cube-10x10mm.igs", 1, 3],
    ["brep", "mesh/cylinder1.brep", 1, 2],
    ["stl", "stl/box-binary.stl", 1, 1],
    ["glb", "glb/two-nodes.glb", 2, 3],
    ["obj", "obj/quads-groups.obj", 2, 3],
    ["3mf", "3mf/assembly-inch.3mf", 3, 4],
    ["usda", "usda/colours.usda", 2, 3],
    ["usdc", "usdc/box-quads.usdc", 1, 1],
    ["usdz", "usdz/box.usdz", 1, 1],
  ] as const) {
    const data = readFileSync(new URL("../corpus/" + file, import.meta.url));
    const source = ["cad", "usda", "obj"].includes(type) ? data.toString() : data;
    const { bytes } = await render({ type, source, format: "prc" });
    const view = new DataView(bytes.buffer, bytes.byteOffset);
    const streams = sections(bytes);
    const t = streams[1]!;
    expect([t.uint(), t.uint(), t.bits(1), t.uint()]).toEqual([304, 0, 1, parts]);
    const { bits, uint, number, string } = streams[5]!;
    expect([uint(), uint(), uint(), uint(), bits(1), string()]).toEqual([0, 301, 1, 201, 0, "__PRC_RESERVED_ATTRIBUTE_PRCInternalVersion"]);
    expect([uint(), bits(2), uint(), uint(), bits(1), string()]).toEqual([1, 0, 1, 8137, 0, "model"]);
    expect([bits(1), number(), uint()]).toEqual([1, 1, 1]);
    for (let i = 0; i < 4; i++) expect(uint()).toBe(view.getUint32(47 + i * 4, true));
    expect([uint(), bits(1), uint(), uint()]).toEqual([root, 1, 0, 0]);
  }
}, 60000);

test("OBJ to PRC through the worker", async () => {
  const result = await render({ type: "obj", source: "v 0 0 0\nv 0.123 0 0\nv 0 1 0\nf 1 2 3\n", format: "prc" });
  expect(result.mime).toBe("model/prc");
  sections(result.bytes);
});

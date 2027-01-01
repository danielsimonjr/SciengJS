import { readFileSync } from "node:fs";

export const cases = {
  cad: "cad/plate-bore.json", step: "mesh/red_cube_blue_cylinder.step", iges: "mesh/cube-10x10mm.igs",
  brep: "mesh/cylinder1.brep", stl: "stl/box-binary.stl", glb: "glb/two-nodes.glb",
  obj: "obj/quads-groups.obj", "3mf": "3mf/assembly-inch.3mf", usda: "usda/colours.usda",
  usdc: "usdc/box-quads.usdc", usdz: "usdz/box.usdz", "binary-package": "usdc/binary.usdz",
};

/** Read a corpus file as text or bytes for the selected render input. */
export function input(type, path) {
  const source = readFileSync("test/corpus/" + path, ["cad", "obj", "usda"].includes(type) ? "utf8" : null);
  return { type, source, options: {} };
}

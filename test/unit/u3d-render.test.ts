import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { renderWithRegistry } from "../../src/core.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const sources = {
  step: "mesh/red_cube_blue_cylinder.step",
  iges: "mesh/cube-10x10mm.igs",
  brep: "mesh/cylinder1.brep",
  stl: "stl/box-binary.stl",
  glb: "glb/box.glb",
  "3mf": "3mf/box-engine.3mf",
  obj: "obj/box.obj",
  cad: "cad/plate-bore.json",
  usda: "usda/box-quads.usda",
  usdc: "usdc/box-quads.usdc",
  usdz: "usdz/box.usdz",
};

for (const type of Object.keys(sources) as (keyof typeof sources)[]) {
  test(
    type + " to a U3D scene",
    async () => {
      const file = readFileSync(new URL("../corpus/" + sources[type], import.meta.url));
      const source = ["cad", "obj", "usda"].includes(type) ? file.toString() : file;
      const options = type === "iges" || type === "step" ? { linearUnit: "inch" } : {};
      const result = await renderWithRegistry({ type, source, options, format: "u3d" }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
      expect(result.mime).toBe("model/u3d");
      const b = Buffer.from(result.bytes);
      expect(b.readUInt32LE()).toBe(0x443355);
      expect(b.readDoubleLE(36)).toBe(options.linearUnit ? 0.0254 : 0.001);
      expect(b.readUInt32LE(b.readUInt32LE(20))).toBe(0xffffff3b);
    },
    30000,
  );
}

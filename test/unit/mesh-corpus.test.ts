import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderWithRegistry } from "../../src/core.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { dxfPolylines, glbSummary, MESH_SAMPLES, meshSampleSource, type GlbSummary } from "../support/mesh-summary.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const CORPUS = fileURLToPath(new URL("../corpus/", import.meta.url));
const expected = JSON.parse(readFileSync(`${CORPUS}mesh/expected.json`, "utf8")) as Record<string, { glb: GlbSummary; dxfPolylines: number }>;

describe("the mesh corpus holds the expected outputs of each sample", () => {
  test("every sample file has an entry, and every entry has a sample", () => {
    const files = [
      ...readdirSync(`${CORPUS}mesh`).filter((f) => /\.(step|stp|igs|iges|brep)$/i.test(f)),
      ...readdirSync(`${CORPUS}cad`).filter((f) => f.endsWith(".json")),
    ].sort();
    expect(MESH_SAMPLES.map((s) => s.name).sort()).toEqual(files);
    expect(Object.keys(expected).sort()).toEqual(files);
  });

  for (const sample of MESH_SAMPLES) {
    const render = (format: "glb" | "dxf") =>
      renderWithRegistry({ type: sample.type, source: meshSampleSource(sample), format }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);

    test(`${sample.name}: the glb has the expected counts and bounds`, async () => {
      expect(glbSummary((await render("glb")).bytes)).toEqual(expected[sample.name]!.glb);
    }, 60000);

    test(`${sample.name}: the dxf has the expected number of contours`, async () => {
      expect(dxfPolylines((await render("dxf")).bytes)).toBe(expected[sample.name]!.dxfPolylines);
    }, 60000);
  }
});

/**
 * Writes `expected.json` of the mesh corpus: the summary of the glb of each sample (counts and bounds in millimeters)
 * and the number of contours of the dxf of each sample. Run it with bun after a change to the mesh stage, to a sample or
 * to the pinned OpenCascade or manifold build. Read the numbers in the diff, then commit the file.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderWithRegistry } from "../../src/core.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { dxfPolylines, glbSummary, MESH_SAMPLES, meshSampleSource } from "../support/mesh-summary.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const CORPUS = fileURLToPath(new URL("./", import.meta.url));

const expected: Record<string, { glb: ReturnType<typeof glbSummary>; dxfPolylines: number }> = {};
for (const sample of MESH_SAMPLES) {
  const source = meshSampleSource(sample);
  const glb = await renderWithRegistry({ type: sample.type, source, format: "glb" }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
  const dxf = await renderWithRegistry({ type: sample.type, source, format: "dxf" }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
  expected[sample.name] = { glb: glbSummary(glb.bytes), dxfPolylines: dxfPolylines(dxf.bytes) };
  console.log(`${sample.name}: ${JSON.stringify(expected[sample.name])}`);
}
writeFileSync(CORPUS + "mesh/expected.json", JSON.stringify(expected, null, 2) + "\n");

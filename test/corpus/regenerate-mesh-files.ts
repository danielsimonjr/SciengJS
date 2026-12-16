/**
 * Writes the corpus of the mesh file readers: the files of `stl/` and `glb/`, the bad files of their `bad/` folders
 * with `bad/expected.json`, and `expected.json` of each folder. The files come from test/support/mesh-file-corpus.ts.
 * An `stl` sample has the summary of its glb output. A `glb` sample has the summary of its stl output. Each sample
 * has the number of contours of its dxf output. Run it with bun, read the numbers in the diff, then commit the files.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderWithRegistry } from "../../src/core.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { BAD_FILES, GOOD_FILES, stlSummary } from "../support/mesh-file-corpus.ts";
import { dxfPolylines, glbSummary } from "../support/mesh-summary.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const CORPUS = fileURLToPath(new URL("./", import.meta.url));

for (const type of ["stl", "glb"] as const) {
  const expected: Record<string, unknown> = {};
  for (const [name, source] of Object.entries(GOOD_FILES[type])) {
    writeFileSync(`${CORPUS}${type}/${name}`, source);
    const to = async (format: "glb" | "stl" | "dxf") => (await renderWithRegistry({ type, source, format }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS)).bytes;
    const summary = type === "stl" ? { glb: glbSummary(await to("glb")) } : { stl: stlSummary(await to("stl")) };
    expected[name] = { ...summary, dxfPolylines: dxfPolylines(await to("dxf")) };
    console.log(`${type}/${name}: ${JSON.stringify(expected[name])}`);
  }
  writeFileSync(`${CORPUS}${type}/expected.json`, JSON.stringify(expected, null, 2) + "\n");
  const bad: Record<string, { code: string; message: string }> = {};
  for (const [name, file] of Object.entries(BAD_FILES[type])) {
    writeFileSync(`${CORPUS}${type}/bad/${name}`, file.bytes);
    bad[name] = { code: file.code, message: file.message };
  }
  writeFileSync(`${CORPUS}${type}/bad/expected.json`, JSON.stringify(bad, null, 2) + "\n");
}

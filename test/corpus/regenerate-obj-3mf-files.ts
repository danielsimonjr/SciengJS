/**
 * Writes the corpus of the OBJ reader and of the 3MF reader: the files of `obj/` and `3mf/`, the bad files of their
 * `bad/` folders with `bad/expected.json`, and `expected.json` of each folder. The files come from
 * test/support/obj-3mf-corpus.ts. Each sample has the summary of its glb output and of its stl output, the number of
 * contours of its dxf output and the warnings of its reader. Run it with bun, read the numbers in the diff, then
 * commit the files.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BAD_MESH_FILES, GOOD_MESH_FILES } from "../support/obj-3mf-corpus.ts";
import { meshFileSummary } from "../support/obj-3mf-summary.ts";

const CORPUS = fileURLToPath(new URL("./", import.meta.url));

for (const type of ["obj", "3mf"] as const) {
  const expected: Record<string, unknown> = {};
  for (const [name, bytes] of Object.entries(GOOD_MESH_FILES[type])) {
    writeFileSync(`${CORPUS}${type}/${name}`, bytes);
    expected[name] = await meshFileSummary(type, bytes);
    console.log(`${type}/${name}: ${JSON.stringify(expected[name])}`);
  }
  writeFileSync(`${CORPUS}${type}/expected.json`, JSON.stringify(expected, null, 2) + "\n");
  const bad: Record<string, { code: string; message: string }> = {};
  for (const [name, file] of Object.entries(BAD_MESH_FILES[type])) {
    writeFileSync(`${CORPUS}${type}/bad/${name}`, file.bytes);
    bad[name] = { code: file.code, message: file.message };
  }
  writeFileSync(`${CORPUS}${type}/bad/expected.json`, JSON.stringify(bad, null, 2) + "\n");
}

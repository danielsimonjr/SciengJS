/**
 * Writes the corpus of the FITS stage: the files of `fits/`, the bad files of `fits/bad/` with `bad/expected.json`,
 * and `fits/expected.json`. The files come from test/support/fits-corpus.ts. A good file has one line for each unit
 * of its json output, and the grey levels of its png output or the error of that output. Run it with bun, read the
 * numbers in the diff, then commit the files.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderWithRegistry } from "../../src/core.ts";
import { isRenderError } from "../../src/errors.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { BAD_FITS, GOOD_FITS, pngSummary, unitSummary } from "../support/fits-corpus.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const CORPUS = fileURLToPath(new URL("./fits/", import.meta.url));
mkdirSync(`${CORPUS}bad`, { recursive: true });

const expected: Record<string, unknown> = {};
for (const [name, file] of Object.entries(GOOD_FITS)) {
  writeFileSync(CORPUS + name, file.bytes);
  const json = await renderWithRegistry({ type: "fits", source: file.bytes, format: "json" }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
  let png: unknown;
  try {
    const out = await renderWithRegistry({ type: "fits", source: file.bytes, format: "png", options: file.options ?? {} }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    png = { ...pngSummary(out.bytes), warnings: out.warnings };
  } catch (err) {
    if (!isRenderError(err)) throw err;
    png = { code: err.code, message: err.message };
  }
  expected[name] = { units: unitSummary(json.bytes), jsonWarnings: json.warnings, options: file.options ?? {}, png };
  console.log(`fits/${name}: ${JSON.stringify(expected[name])}`);
}
writeFileSync(`${CORPUS}expected.json`, JSON.stringify(expected, null, 2) + "\n");

const bad: Record<string, { code: string; message: string }> = {};
for (const [name, file] of Object.entries(BAD_FITS)) {
  writeFileSync(`${CORPUS}bad/${name}`, file.bytes);
  bad[name] = { code: file.code, message: file.message };
}
writeFileSync(`${CORPUS}bad/expected.json`, JSON.stringify(bad, null, 2) + "\n");

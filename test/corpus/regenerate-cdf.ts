/**
 * Writes the corpus of the CDF stage: the files of `cdf/`, the bad files of `cdf/bad/` with `bad/expected.json`, and
 * `cdf/expected.json`. The files come from test/support/cdf-corpus.ts, which uses the own writer of the project. No
 * file comes from the NASA library. A good file has the lines of its json output, and the figure and the SVG labels of
 * its svg output, or the error of that output. Run it with bun, read the numbers in the diff, then commit the files.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderWithRegistry } from "../../src/core.ts";
import { isRenderError } from "../../src/errors.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { BAD_CDF, GOOD_CDF, figureSummary, structureSummary, svgLabels } from "../support/cdf-corpus.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const CORPUS = fileURLToPath(new URL("./cdf/", import.meta.url));
mkdirSync(`${CORPUS}bad`, { recursive: true });

const expected: Record<string, unknown> = {};
for (const [name, file] of Object.entries(GOOD_CDF)) {
  writeFileSync(CORPUS + name, file.bytes);
  const json = await renderWithRegistry({ type: "cdf", source: file.bytes, format: "json" }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
  let svg: unknown;
  try {
    const out = await renderWithRegistry({ type: "cdf", source: file.bytes, format: "svg", options: { ...file.options } }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
    svg = { ...figureSummary(file.bytes, file.options), labels: svgLabels(new TextDecoder().decode(out.bytes)), warnings: out.warnings };
  } catch (err) {
    if (!isRenderError(err)) throw err;
    svg = { code: err.code, message: err.message };
  }
  expected[name] = { structure: structureSummary(json.bytes), jsonWarnings: json.warnings, options: file.options, svg };
  console.log(`cdf/${name}: ${JSON.stringify(expected[name])}`);
}
writeFileSync(`${CORPUS}expected.json`, JSON.stringify(expected, null, 2) + "\n");

const bad: Record<string, { code: string; message: string }> = {};
for (const [name, file] of Object.entries(BAD_CDF)) {
  writeFileSync(`${CORPUS}bad/${name}`, file.bytes);
  bad[name] = { code: file.code, message: file.message };
}
writeFileSync(`${CORPUS}bad/expected.json`, JSON.stringify(bad, null, 2) + "\n");

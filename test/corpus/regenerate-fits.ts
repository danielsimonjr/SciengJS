/**
 * Writes the corpus of the FITS stage: the files of `fits/`, the bad files of `fits/bad/` with `bad/expected.json`,
 * and `fits/expected.json`. The files come from test/support/fits-corpus.ts. A good file has one line for each unit
 * of its json output, and the grey levels of its png output or the error of that output. Run it with bun, read the
 * numbers in the diff, then commit the files. The script also writes the table corpus of `fits/tables/`, from
 * test/support/fits-table-corpus.ts: a good file has the columns of its json output, its figure and the texts of its
 * svg output.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderWithRegistry } from "../../src/core.ts";
import { isRenderError } from "../../src/errors.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { BAD_FITS, GOOD_FITS, pngSummary, unitSummary } from "../support/fits-corpus.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";
import { readFits } from "../../src/fits/reader.ts";
import { fitsTableToFigure, readTableOptions } from "../../src/fits/table-figure.ts";
import { chooseContent } from "../../src/fits/content.ts";
import { BAD_TABLES, GOOD_TABLES, svgSummary } from "../support/fits-table-corpus.ts";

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

const TABLES = `${CORPUS}tables/`;
mkdirSync(`${TABLES}bad`, { recursive: true });
const tables: Record<string, unknown> = {};
for (const [name, file] of Object.entries(GOOD_TABLES)) {
  writeFileSync(TABLES + name, file.bytes);
  const options = file.options ?? {};
  const json = await renderWithRegistry({ type: "fits", source: file.bytes, format: "json" }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
  const units = (JSON.parse(new TextDecoder().decode(json.bytes)) as { units: { columns?: unknown }[] }).units;
  const svg = await renderWithRegistry({ type: "fits", source: file.bytes, format: "svg", options } as never, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
  const read = readFits(file.bytes);
  const content = chooseContent(read, options.hdu as number | undefined, "svg");
  if (content.kind !== "table") throw new Error(`${name} has no table`);
  const { figure } = fitsTableToFigure(file.bytes, content.unit, readTableOptions(options));
  tables[name] = { columns: units.map((item) => item.columns ?? null), options, figure, svg: { ...svgSummary(new TextDecoder().decode(svg.bytes)), warnings: svg.warnings } };
  console.log(`fits/tables/${name}: ${JSON.stringify(tables[name]).slice(0, 400)}`);
}
writeFileSync(`${TABLES}expected.json`, JSON.stringify(tables, null, 2) + "\n");

const badTables: Record<string, unknown> = {};
for (const [name, file] of Object.entries(BAD_TABLES)) {
  writeFileSync(`${TABLES}bad/${name}`, file.bytes);
  badTables[name] = { options: file.options ?? {}, code: file.code, message: file.message, keywords: file.keywords };
}
writeFileSync(`${TABLES}bad/expected.json`, JSON.stringify(badTables, null, 2) + "\n");

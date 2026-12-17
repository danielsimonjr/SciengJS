/**
 * The table corpus of the FITS stage (test/corpus/fits/tables): each good file gives the approved columns, the
 * approved figure and the approved texts of its svg through the public render path. Each bad file rejects with the
 * approved code and message. A fault of the table keywords is also the fault of the check.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkWithDeps, renderWithRegistry } from "../../src/core.ts";
import { chooseContent } from "../../src/fits/content.ts";
import { readFits } from "../../src/fits/reader.ts";
import { fitsTableToFigure, readTableOptions } from "../../src/fits/table-figure.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { BAD_TABLES, GOOD_TABLES, svgSummary } from "../support/fits-table-corpus.ts";
import { rejectionOf } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const CORPUS = fileURLToPath(new URL("../corpus/fits/tables/", import.meta.url));
const file = (path: string): Uint8Array => new Uint8Array(readFileSync(CORPUS + path));
const json = (path: string): Record<string, Record<string, unknown>> => JSON.parse(readFileSync(CORPUS + path, "utf8"));
const expected = json("expected.json");
const bad = json("bad/expected.json");
const render = (source: Uint8Array, format: string, options: Record<string, unknown> = {}) =>
  renderWithRegistry({ type: "fits", source, format, options } as never, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

describe("the fits table corpus", () => {
  test("the files in git are the files of the table, and each file has an approved entry", () => {
    const good = readdirSync(CORPUS).filter((name) => name.endsWith(".fits")).sort();
    expect(good).toEqual(Object.keys(GOOD_TABLES).sort());
    expect(Object.keys(expected).sort()).toEqual(good);
    for (const name of good) expect(Buffer.from(file(name)).equals(Buffer.from(GOOD_TABLES[name]!.bytes))).toBe(true);
    const badFiles = readdirSync(`${CORPUS}bad`).filter((name) => name.endsWith(".fits")).sort();
    expect(badFiles).toEqual(Object.keys(BAD_TABLES).sort());
    expect(Object.keys(bad).sort()).toEqual(badFiles);
    for (const name of badFiles) expect(Buffer.from(file(`bad/${name}`)).equals(Buffer.from(BAD_TABLES[name]!.bytes))).toBe(true);
  });

  for (const name of Object.keys(GOOD_TABLES)) {
    test(`${name} gives the approved columns, figure and svg`, async () => {
      const entry = expected[name] as { columns: unknown[]; options: Record<string, unknown>; figure: unknown; svg: { warnings: string[] } };
      expect(entry.options).toEqual(GOOD_TABLES[name]!.options ?? {});
      const source = file(name);
      const structure = JSON.parse(text((await render(source, "json")).bytes)) as { units: { columns?: unknown }[] };
      expect(structure.units.map((item) => item.columns ?? null)).toEqual(entry.columns as never);
      const read = readFits(source);
      const content = chooseContent(read, entry.options.hdu as number | undefined, "svg");
      expect(content.kind).toBe("table");
      if (content.kind !== "table") return;
      // The JSON text of the approved figure holds each number with its full precision.
      expect(JSON.parse(JSON.stringify(fitsTableToFigure(source, content.unit, readTableOptions(entry.options)).figure))).toEqual(entry.figure);
      const svg = await render(source, "svg", entry.options);
      expect(svg.backend).toBe("fits/table+plot/svg");
      expect({ ...svgSummary(text(svg.bytes)), warnings: svg.warnings }).toEqual(entry.svg as never);
      const html = await render(source, "html", entry.options);
      expect(html.warnings).toEqual(entry.svg.warnings);
      const checked = await checkWithDeps({ type: "fits", source }, {}, ISOLATED_CONFIG_DEPS);
      expect(checked.diagnostics).toEqual([]);
    });
  }

  for (const name of Object.keys(BAD_TABLES)) {
    test(`bad/${name} rejects with the approved error`, async () => {
      const entry = bad[name] as { options: Record<string, unknown>; code: string; message: string; keywords: boolean };
      const table = BAD_TABLES[name]!;
      expect(entry).toEqual({ options: table.options ?? {}, code: table.code, message: table.message, keywords: table.keywords });
      const source = file(`bad/${name}`);
      for (const format of ["svg", "html"]) {
        const err = await rejectionOf(render(source, format, entry.options));
        const message = format === "svg" ? entry.message : entry.message.replace("the format svg", "the format html");
        expect({ code: err.code as string, message: err.message }).toEqual({ code: entry.code, message });
      }
      const checked = await checkWithDeps({ type: "fits", source }, {}, ISOLATED_CONFIG_DEPS);
      const structure = await render(source, "json");
      if (entry.keywords) {
        expect(checked.diagnostics as unknown[]).toEqual([{ code: entry.code, severity: "error", message: entry.message }]);
        expect(structure.warnings).toEqual([`the output lists no column of a table with a fault: ${entry.message}`]);
      } else {
        expect(checked.diagnostics).toEqual([]);
        expect(structure.warnings).toEqual([]);
      }
    });
  }
});

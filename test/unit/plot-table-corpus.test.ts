import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { plotToSvg } from "../../src/plot/plotter.ts";
import { tableToFigure, type TableOptions } from "../../src/plot/table.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

const CORPUS = fileURLToPath(new URL("../corpus/", import.meta.url));

interface Approval {
  entries: { source: string; options: TableOptions }[];
}

for (const [folder, separator] of [["csv", ","], ["tsv", "\t"]] as const) {
  const dir = join(CORPUS, folder);
  const approval = JSON.parse(readFileSync(join(dir, "approval.json"), "utf8")) as Approval;

  describe(`${folder} corpus`, () => {
    test("each source of the folder has an entry in approval.json", () => {
      const sources = readdirSync(dir).filter((file) => file.endsWith(`.${folder}`)).sort();
      expect(approval.entries.map((entry) => entry.source).sort()).toEqual(sources);
    });

    for (const entry of approval.entries) {
      test(`${entry.source}: output is byte-exact with its expected svg and is well formed`, () => {
        const source = readFileSync(join(dir, entry.source), "utf8");
        const expected = readFileSync(join(dir, entry.source.replace(/\.[ct]sv$/, ".expected.svg")), "utf8");
        const svg = plotToSvg(tableToFigure(source, separator, entry.options)).svg;
        expect(svg).toBe(expected);
        expect(xmlErrors(svg)).toEqual([]);
      });
    }
  });
}

describe("csv corpus: bad rows", () => {
  const dir = join(CORPUS, "csv", "bad");
  const expected = JSON.parse(readFileSync(join(dir, "expected.json"), "utf8")) as Record<string, { code: string; line?: number }>;

  test("each bad source has an expected error", () => {
    expect(Object.keys(expected).sort()).toEqual(readdirSync(dir).filter((file) => file.endsWith(".csv")).sort());
  });

  for (const [file, want] of Object.entries(expected)) {
    test(`${file} rejects with ${want.code}${want.line === undefined ? "" : ` on line ${want.line}`}`, () => {
      let caught: { code?: string; line?: number } = {};
      try {
        tableToFigure(readFileSync(join(dir, file), "utf8"), ",", {});
      } catch (error) {
        caught = error as { code?: string; line?: number };
      }
      expect({ code: caught.code, line: caught.line }).toEqual({ code: want.code, line: want.line });
    });
  }
});

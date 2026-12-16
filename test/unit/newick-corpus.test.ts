import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { render as renderJson } from "../../src/newick/backend-json.ts";
import { renderNewickSvg } from "../../src/newick/render.ts";
import { testSettings } from "../support/settings.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

const DIR = fileURLToPath(new URL("../corpus/newick/", import.meta.url));
const SOURCES = readdirSync(DIR).filter((file) => file.endsWith(".nwk")).sort();
const read = (file: string): string => readFileSync(join(DIR, file), "utf8");

describe("newick corpus", () => {
  test("the corpus has a source for each part of the grammar", () => {
    expect(SOURCES).toEqual(["comments.nwk", "deep.nwk", "lengths.nwk", "mixed-lengths.nwk", "no-lengths.nwk", "quoted-names.nwk", "support.nwk"]);
  });

  for (const file of SOURCES) {
    test(`${file}: each layout is byte-exact with its expected svg and is well formed`, () => {
      const rectangular = renderNewickSvg(read(file), "rectangular").svg;
      expect(rectangular).toBe(read(file.replace(/\.nwk$/, ".expected.svg")));
      expect(xmlErrors(rectangular)).toEqual([]);
      const cladogram = renderNewickSvg(read(file), "cladogram").svg;
      expect(cladogram).toBe(read(file.replace(/\.nwk$/, ".cladogram.svg")));
      expect(xmlErrors(cladogram)).toEqual([]);
    });

    test(`${file}: the json output is byte-exact with its expected json`, async () => {
      const out = await renderJson({ type: "newick", format: "json", source: read(file), options: {}, settings: testSettings() });
      expect(new TextDecoder().decode(out.bytes)).toBe(read(file.replace(/\.nwk$/, ".expected.json")));
      expect(out.warnings).toEqual([]);
    });
  }

  test("only the source with absent and negative lengths gives warnings, and only in the rectangular layout", () => {
    for (const file of SOURCES) {
      const want =
        file === "mixed-lengths.nwk"
          ? ["branches with no length: 2; each of them counts as 0", "branches with a negative length: 2; each of them draws as 0"]
          : [];
      expect([file, renderNewickSvg(read(file), "rectangular").warnings]).toEqual([file, want]);
      expect([file, renderNewickSvg(read(file), "cladogram").warnings]).toEqual([file, []]);
    }
  });

  test("a tree with lengths has a scale bar in the rectangular layout only, and a tree with no length has none", () => {
    const paths = (file: string, layout: "rectangular" | "cladogram"): number => renderNewickSvg(read(file), layout).svg.match(/<path /g)?.length ?? 0;
    for (const file of SOURCES) {
      expect([file, paths(file, "rectangular")]).toEqual([file, file === "no-lengths.nwk" ? 1 : 2]);
      expect([file, paths(file, "cladogram")]).toEqual([file, 1]);
    }
  });
});

describe("newick corpus: bad sources", () => {
  const dir = join(DIR, "bad");
  const expected = JSON.parse(readFileSync(join(dir, "expected.json"), "utf8")) as Record<string, { code: string; message: string; line: number; column: number }>;

  test("each bad source has an expected error", () => {
    expect(Object.keys(expected).sort()).toEqual(readdirSync(dir).filter((file) => file.endsWith(".nwk")).sort());
  });

  for (const [file, want] of Object.entries(expected)) {
    test(`${file} rejects with ${want.code} at line ${want.line}, column ${want.column}`, () => {
      let caught: { code?: string; message?: string; line?: number; column?: number } = {};
      try {
        renderNewickSvg(readFileSync(join(dir, file), "utf8"), "rectangular");
      } catch (error) {
        caught = error as typeof caught;
      }
      expect({ code: caught.code, message: caught.message, line: caught.line, column: caught.column }).toEqual(want);
    });
  }
});

import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chemToSvg } from "../../src/chem/draw.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

const CORPUS = fileURLToPath(new URL("../corpus/", import.meta.url));

for (const [folder, extension] of [["smiles", ".smiles"], ["mol", ".mol"]] as const) {
  const dir = join(CORPUS, folder);
  const sources = readdirSync(dir).filter((file) => file.endsWith(extension)).sort();

  describe(`${folder} corpus`, () => {
    test("the folder holds the structures of the design", () => {
      if (folder === "smiles") expect(sources).toEqual(["benzene.smiles", "caffeine.smiles", "l-alanine.smiles", "sodium-acetate.smiles"]);
      else expect(sources).toEqual(["ethanol.mol", "glycine-zwitterion.mol"]);
    });

    for (const file of sources) {
      test(`${file}: output is byte-exact with its expected svg and is well formed`, async () => {
        const expected = readFileSync(join(dir, file.slice(0, -extension.length) + ".expected.svg"), "utf8");
        const drawing = await chemToSvg(folder, readFileSync(join(dir, file), "utf8"));
        expect(drawing.svg).toBe(expected);
        expect(drawing.warnings).toEqual([]);
        expect(xmlErrors(drawing.svg)).toEqual([]);
      });
    }
  });

  describe(`${folder} corpus: bad sources`, () => {
    const bad = join(dir, "bad");
    const expected = JSON.parse(readFileSync(join(bad, "expected.json"), "utf8")) as Record<string, { code: string; message: string }>;

    test("each bad source has an expected error", () => {
      expect(Object.keys(expected).sort()).toEqual(readdirSync(bad).filter((file) => file.endsWith(extension)).sort());
    });

    for (const [file, want] of Object.entries(expected)) {
      test(`${file} rejects with ${want.code}`, async () => {
        let caught: { code?: string; message?: string } = {};
        try {
          await chemToSvg(folder, readFileSync(join(bad, file), "utf8"));
        } catch (error) {
          caught = error as { code?: string; message?: string };
        }
        expect({ code: caught.code, message: caught.message }).toEqual(want);
      });
    }
  });
}

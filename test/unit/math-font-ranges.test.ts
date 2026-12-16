// The helpers of src/math/font-ranges.ts, with doubles for the font. The math corpus tests use the real font.
import { describe, expect, test } from "bun:test";
import { MHCHEM_ALIASES, defineMhchemVariant, loadFontRanges } from "../../src/math/font-ranges.ts";

describe("loadFontRanges", () => {
  test("it gives the font instance to the setup of each dynamic range of the font class, one time", () => {
    const calls: Array<[string, object]> = [];
    class Font {
      static dynamicFiles = {
        a: { setup: (font: object) => calls.push(["a", font]) },
        b: { setup: (font: object) => calls.push(["b", font]) },
      };
    }
    const font = new Font();
    loadFontRanges(font);
    expect(calls).toEqual([
      ["a", font],
      ["b", font],
    ]);
  });
});

describe("MHCHEM_ALIASES", () => {
  test("each alias maps one private-use code point to an arrow outside the private-use area", () => {
    expect(MHCHEM_ALIASES).toHaveLength(10);
    const sources = MHCHEM_ALIASES.map(([pua]) => pua);
    expect(new Set(sources).size).toBe(sources.length);
    for (const [pua, real] of MHCHEM_ALIASES) {
      expect(pua >= 0xe000 && pua <= 0xf8ff).toBe(true);
      expect((real >= 0x2190 && real <= 0x21ff) || (real >= 0x27f0 && real <= 0x27ff)).toBe(true);
    }
  });
});

/** A font double with the glyph and the delimiter of each standard arrow. */
function fakeFont(omit?: number) {
  const chars: Record<number, unknown> = {};
  const delimiters: Record<number, { c?: number; dir?: number } | undefined> = {};
  for (const [, real] of MHCHEM_ALIASES) {
    if (real !== omit) chars[real] = { glyph: real };
  }
  delimiters[0x2192] = { dir: 2 };
  delimiters[0x2190] = { dir: 2, c: 0x77 };
  const created: Array<[string, string]> = [];
  const defined: Array<[string, Record<number, unknown>]> = [];
  return {
    variant: { normal: { chars } },
    delimiters,
    created,
    defined,
    createVariant: (name: string, inherit: string) => created.push([name, inherit]),
    defineChars: (name: string, defs: Record<number, unknown>) => defined.push([name, defs]),
  };
}

describe("defineMhchemVariant", () => {
  test("it makes the variant -mhchem and gives each alias the glyph of its arrow, in both variants", () => {
    const font = fakeFont();
    defineMhchemVariant(font);
    expect(font.created).toEqual([["-mhchem", "normal"]]);
    expect(font.defined.map(([name]) => name)).toEqual(["normal", "-mhchem"]);
    for (const [, defs] of font.defined) {
      expect(Object.keys(defs)).toHaveLength(MHCHEM_ALIASES.length);
      for (const [pua, real] of MHCHEM_ALIASES) {
        expect(defs[pua]).toEqual({ glyph: real });
      }
    }
  });

  test("an alias gets the delimiter of its arrow, with the code point of the arrow when the delimiter names none", () => {
    const font = fakeFont();
    defineMhchemVariant(font);
    expect(font.delimiters[0xe42d]).toEqual({ dir: 2, c: 0x2192 });
    expect(font.delimiters[0xe42c]).toEqual({ dir: 2, c: 0x77 });
    expect(font.delimiters[0xe42e]).toBeUndefined();
  });

  test("a delimiter that the alias already has stays", () => {
    const font = fakeFont();
    font.delimiters[0xe42d] = { dir: 9 };
    defineMhchemVariant(font);
    expect(font.delimiters[0xe42d]).toEqual({ dir: 9 });
  });

  test("a font with no glyph for an arrow throws and names the code point", () => {
    expect(() => defineMhchemVariant(fakeFont(0x27f6))).toThrow("the normal variant holds no glyph for U+27F6");
  });
});

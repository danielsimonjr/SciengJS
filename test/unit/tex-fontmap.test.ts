import { describe, expect, test } from "bun:test";
import { fontLookup, parseEncoding, parseFontMap } from "../../src/tex/fontmap.ts";

const MAP = [
  "% a comment line",
  "",
  'ec-lmr10 LMRoman10-Regular "enclmec ReEncodeFont" <lm-ec.enc <lmr10.pfb',
  'RM-LMR10 LMRoman10-Regular "enclmrm ReEncodeFont" <lm-rm.enc <LMR10.pfb',
  "lmmi10   LMMathItalic10-Regular    \"enclmmathit ReEncodeFont\"  <lm-mathit.enc  <lmmi10.pfb",
  "cmr10 CMR10 <cmr10.pfb",
  "noout ABC <[lm-ec.enc",
  "pdfstyle ABC <[lm-ec.enc <abc.pfb",
  "",
].join("\n");

/** A full encoding vector in the text form of a dvips `.enc` file, with one name changed. */
function encoding(over: Record<number, string> = {}, count = 256): string {
  const names = Array.from({ length: count }, (_, i) => over[i] ?? (i === 7 ? ".notdef" : `g${i}`));
  return `% header comment with /fake names [ ]\n/enclmec[\n${names.map((n) => `/${n}`).join("\n")}\n]def\n`;
}

describe("parseFontMap", () => {
  test("reads the outline file and the encoding file of each line, in lower case", () => {
    const map = parseFontMap(MAP);
    expect(map.get("ec-lmr10")).toEqual({ pfb: "lmr10.pfb", encoding: "lm-ec.enc" });
    expect(map.get("rm-lmr10")).toEqual({ pfb: "lmr10.pfb", encoding: "lm-rm.enc" });
    expect(map.get("lmmi10")).toEqual({ pfb: "lmmi10.pfb", encoding: "lm-mathit.enc" });
  });

  test("a line with no encoding file keeps the encoding of the font", () => {
    expect(parseFontMap(MAP).get("cmr10")).toEqual({ pfb: "cmr10.pfb", encoding: null });
  });

  test("the bracket form of the encoding file works, and a line with no outline file gives no entry", () => {
    const map = parseFontMap(MAP);
    expect(map.get("pdfstyle")).toEqual({ pfb: "abc.pfb", encoding: "lm-ec.enc" });
    expect(map.has("noout")).toBe(false);
    expect(map.size).toBe(5);
  });

  test("a later line of the same font name wins", () => {
    expect(parseFontMap("a X <one.enc <one.pfb\na X <two.enc <two.pfb").get("a")).toEqual({ pfb: "two.pfb", encoding: "two.enc" });
  });
});

describe("parseEncoding", () => {
  test("gives the glyph name of each of the 256 codes, and undefined for .notdef", () => {
    const e = parseEncoding(encoding({ 233: "eacute" }));
    expect(e.length).toBe(256);
    expect(e[233]).toBe("eacute");
    expect(e[0]).toBe("g0");
    expect(e[7]).toBeUndefined();
  });

  test("a comment holds no names", () => {
    expect(parseEncoding(encoding())[0]).toBe("g0");
  });

  test("any count other than 256 throws", () => {
    expect(() => parseEncoding(encoding({}, 255))).toThrow("256");
    expect(() => parseEncoding(encoding({}, 257))).toThrow("256");
    expect(() => parseEncoding("no brackets here")).toThrow("256");
  });
});

describe("fontLookup", () => {
  const bytes = (n: number): Uint8Array => new Uint8Array([n]);
  const enc = new TextEncoder().encode(encoding({ 233: "eacute" }));
  const tree = (files: Record<string, Uint8Array>) => (name: string): Uint8Array | undefined => files[name];
  const base = { "lm.map": new TextEncoder().encode(MAP), "lm-ec.enc": enc, "lm-rm.enc": enc, "lm-mathit.enc": enc };

  test("a mapped font gets the outline file and the encoding of the map", () => {
    const f = fontLookup(tree({ ...base, "ec-lmr10.tfm": bytes(1), "lmr10.pfb": bytes(2) }))("ec-lmr10");
    expect(f?.tfm).toEqual(bytes(1));
    expect(f?.pfb).toEqual(bytes(2));
    expect(f?.encoding?.[233]).toBe("eacute");
  });

  test("the map wins over an outline file of the font name, because that file has another encoding", () => {
    const f = fontLookup(tree({ ...base, "lmmi10.tfm": bytes(1), "lmmi10.pfb": bytes(3) }))("lmmi10");
    expect(f?.encoding?.[233]).toBe("eacute");
  });

  test("a font that the map does not name uses the outline file of its own name and the encoding of that file", () => {
    const f = fontLookup(tree({ ...base, "cmr12.tfm": bytes(1), "cmr12.pfb": bytes(4) }))("cmr12");
    expect(f).toEqual({ tfm: bytes(1), pfb: bytes(4), encoding: null });
  });

  test("a tree with no map works as before", () => {
    const f = fontLookup(tree({ "cmr12.tfm": bytes(1), "cmr12.pfb": bytes(4) }))("cmr12");
    expect(f).toEqual({ tfm: bytes(1), pfb: bytes(4), encoding: null });
  });

  test("no metric file gives null, and a mapped font with no outline file keeps its metrics", () => {
    expect(fontLookup(tree(base))("ec-lmr10")).toBeNull();
    expect(fontLookup(tree({ ...base, "ec-lmr10.tfm": bytes(1) }))("ec-lmr10")).toEqual({ tfm: bytes(1), pfb: null, encoding: null });
  });

  test("a map that names an encoding file that the tree lacks throws, so a wrong glyph is never drawn", () => {
    const files = { "lm.map": base["lm.map"], "ec-lmr10.tfm": bytes(1), "lmr10.pfb": bytes(2) };
    expect(() => fontLookup(tree(files))("ec-lmr10")).toThrow("lm-ec.enc");
  });

  test("the lookup reads and parses each encoding file once", () => {
    let reads = 0;
    const get = (name: string): Uint8Array | undefined => {
      if (name === "lm-ec.enc") reads += 1;
      return ({ ...base, "ec-lmr10.tfm": bytes(1), "lmr10.pfb": bytes(2), "pdfstyle.tfm": bytes(1), "abc.pfb": bytes(2) } as Record<string, Uint8Array>)[name];
    };
    const look = fontLookup(get);
    look("ec-lmr10");
    look("pdfstyle");
    look("ec-lmr10");
    expect(reads).toBe(1);
  });
});

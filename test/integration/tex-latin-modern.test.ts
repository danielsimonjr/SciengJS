// The T1 and TS1 font encodings and the lmodern package, with the real bundles: the Latin Modern fonts draw, and a T1 code draws
// the glyph that the encoding file names. A wrong encoding draws a wrong glyph and raises no error, so the test compares a path.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "bun:test";
import { unpackBundle } from "../../src/tex/bundles.ts";
import { parseEncoding, parseFontMap } from "../../src/tex/fontmap.ts";
import { readType1 } from "../../src/tex/type1.ts";
import { rejectionOf } from "../support/rejections.ts";
import { BUNDLE_DIR_VAR, renderTikzSvg, svgCounts, texConfig } from "../support/tikz-corpus.ts";

const bundleDir = process.env[BUNDLE_DIR_VAR];
if (bundleDir === undefined || bundleDir === "") {
  console.log("SKIP test/integration/tex-latin-modern.test.ts: SCIENG_TEX_BUNDLE_DIR is not set. It names the folder that `node tools/tex/bundles.mjs pack` wrote.");
}
/** A test that renders. It skips without the bundles. The limit is a guard against a hang: no test asserts a time. */
const run = (name: string, fn: () => Promise<void>, timeout = 120000): void => (bundleDir ? test : test.skip)(name, fn, timeout);
const render = (source: string): Promise<string> => renderTikzSvg(source, texConfig(bundleDir!));

const PICTURE = String.raw`\begin{tikzpicture}\node {\char"E9 t\'e};\end{tikzpicture}`;

/** The files of the lmodern bundle that the pinned list names. */
function lmodernFiles(): ReadonlyMap<string, Uint8Array> {
  return unpackBundle(new Uint8Array(readFileSync(path.join(bundleDir!, "scieng-tex-lmodern.sctb"))));
}

describe("the Latin Modern bundle", () => {
  run("the T1 sample renders with glyph paths and no font element", async () => {
    const svg = await render(String.raw`\usepackage[T1]{fontenc}` + "\n" + PICTURE);
    const counts = svgCounts(svg);
    expect(counts.glyphs).toBeGreaterThanOrEqual(3);
    expect(counts.text).toBe(0);
    expect(counts.fontFamily).toBe(0);
  });

  run("the map names the encoding of T1 and the font of the T1 code 0xE9 draws the glyph eacute", async () => {
    const files = lmodernFiles();
    const map = parseFontMap(new TextDecoder().decode(files.get("lm.map")));
    const entry = map.get("ec-lmr10")!;
    expect(entry).toEqual({ pfb: "lmr10.pfb", encoding: "lm-ec.enc" });
    const encoding = parseEncoding(new TextDecoder().decode(files.get(entry.encoding!)));
    expect(encoding[0xe9]).toBe("eacute");
    const pfb = files.get(entry.pfb)!;
    const glyph = readType1(pfb, encoding).glyph(0xe9)!;
    expect(glyph.name).toBe("eacute");
    // The font file has an encoding of its own. At some codes (the ligature slots of T1, for example) it names another glyph,
    // so only the encoding of the map draws the glyph that T1 names there.
    const own = readType1(pfb);
    const differing = [...Array(256).keys()].filter((code) => encoding[code] !== undefined && own.encoding[code] !== encoding[code]);
    expect(differing.length).toBeGreaterThan(0);
    const code = differing[0]!;
    expect(readType1(pfb, encoding).glyph(code)?.name).toBe(encoding[code]!);
    expect(own.glyph(code)?.name).not.toBe(encoding[code]!);
    const svg = await render(String.raw`\usepackage[T1]{fontenc}` + "\n" + String.raw`\begin{tikzpicture}\node {\char"E9};\end{tikzpicture}`);
    expect(svg).toContain(`d="${glyph.d}"`);
  });

  run("the document form of the T1 sample renders too", async () => {
    const svg = await render(
      ["\\documentclass{article}", "\\usepackage[T1]{fontenc}", "\\begin{document}", PICTURE, "\\end{document}"].join("\n"),
    );
    expect(svgCounts(svg).glyphs).toBeGreaterThanOrEqual(3);
  });

  run("a TS1 text symbol draws under T1, where it rejected before the bundle", async () => {
    const svg = await render(String.raw`\usepackage[T1]{fontenc}\usepackage{textcomp}` + "\n" + String.raw`\begin{tikzpicture}\node {20\textdegree};\end{tikzpicture}`);
    expect(svgCounts(svg).glyphs).toBeGreaterThanOrEqual(3);
  });

  run("the lmodern package draws text and math from the Latin Modern fonts", async () => {
    const svg = await render(String.raw`\usepackage{lmodern}` + "\n" + String.raw`\begin{tikzpicture}\node {text $a^2+\sum_i x_i$};\end{tikzpicture}`);
    expect(svgCounts(svg).glyphs).toBeGreaterThanOrEqual(8);
  });

  run("T1 with the lmodern package in the usual order works", async () => {
    const svg = await render(String.raw`\usepackage[T1]{fontenc}\usepackage{lmodern}` + "\n" + PICTURE);
    expect(svgCounts(svg).glyphs).toBeGreaterThanOrEqual(3);
  });

  run("an encoding that the bundles do not hold still rejects with E_UNSUPPORTED before TeX runs", async () => {
    const err = await rejectionOf(render(String.raw`\usepackage[T2A]{fontenc}` + "\n" + PICTURE));
    expect(err.code).toBe("E_UNSUPPORTED");
    expect(err.message).toContain("only the OT1, T1 and TS1 encodings are bundled");
  });
});

// The package `fontenc` with no option and with the option OT1, with the real bundles. The detection accepts both sources and loads
// the core bundle only, so the core bundle must hold `fontenc.sty`. Before this fix the file was in the `lmodern` bundle only,
// and TeX stopped with "File `fontenc.sty' not found".
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "bun:test";
import { unpackBundle } from "../../src/tex/bundles.ts";
import { detectBundles } from "../../src/tex/detect.ts";
import { BUNDLE_DIR_VAR, renderTikzSvg, svgCounts, texConfig } from "../support/tikz-corpus.ts";

const bundleDir = process.env[BUNDLE_DIR_VAR];
if (bundleDir === undefined || bundleDir === "") {
  console.log("SKIP test/integration/tex-fontenc.test.ts: SCIENG_TEX_BUNDLE_DIR is not set. It names the folder that `node tools/tex/bundles.mjs pack` wrote.");
}
/** A test that renders. It skips without the bundles. The limit is a guard against a hang: no test asserts a time. */
const run = (name: string, fn: () => Promise<void> | void, timeout = 120000): void => (bundleDir ? test : test.skip)(name, fn, timeout);
const render = (source: string): Promise<string> => renderTikzSvg(source, texConfig(bundleDir!));

const PICTURE = String.raw`\begin{tikzpicture}\node {Text $x^2$};\end{tikzpicture}`;

/** The file names of a bundle that the folder holds. */
function filesOf(name: string): ReadonlyMap<string, Uint8Array> {
  return unpackBundle(new Uint8Array(readFileSync(path.join(bundleDir!, `scieng-tex-${name}.sctb`))));
}

describe("the fontenc package without the Latin Modern bundle", () => {
  run("a source with fontenc and no option renders with glyph paths", async () => {
    const source = String.raw`\usepackage{fontenc}` + "\n" + PICTURE;
    expect(detectBundles(source).bundles).toEqual(["core"]);
    const counts = svgCounts(await render(source));
    expect(counts.glyphs).toBeGreaterThanOrEqual(3);
    expect(counts.text).toBe(0);
    expect(counts.fontFamily).toBe(0);
  });

  run("a source with the OT1 option renders with glyph paths", async () => {
    const source = String.raw`\usepackage[OT1]{fontenc}` + "\n" + PICTURE;
    expect(detectBundles(source).bundles).toEqual(["core"]);
    const counts = svgCounts(await render(source));
    expect(counts.glyphs).toBeGreaterThanOrEqual(3);
    expect(counts.text).toBe(0);
    expect(counts.fontFamily).toBe(0);
  });

  run("the document form renders too", async () => {
    const svg = await render(["\\documentclass{article}", "\\usepackage[OT1]{fontenc}", "\\begin{document}", PICTURE, "\\end{document}"].join("\n"));
    expect(svgCounts(svg).glyphs).toBeGreaterThanOrEqual(3);
  });

  run("fontenc with inputenc renders in both orders", async () => {
    for (const lines of [
      [String.raw`\usepackage[OT1]{fontenc}`, String.raw`\usepackage[utf8]{inputenc}`],
      [String.raw`\usepackage[utf8]{inputenc}`, String.raw`\usepackage{fontenc}`],
    ]) {
      const svg = await render([...lines, PICTURE].join("\n"));
      expect(svgCounts(svg).glyphs).toBeGreaterThanOrEqual(3);
    }
  });

  run("the core bundle holds fontenc.sty, so the sources that load only the core bundle find it", () => {
    expect(filesOf("core").has("fontenc.sty")).toBe(true);
    expect(filesOf("lmodern").has("fontenc.sty")).toBe(false);
  });

  run("T1 still renders, with fontenc.sty from the core bundle", async () => {
    const svg = await render(String.raw`\usepackage[T1]{fontenc}` + "\n" + PICTURE);
    expect(svgCounts(svg).glyphs).toBeGreaterThanOrEqual(3);
  });
});

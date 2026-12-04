import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, expect, test } from "bun:test";
import { findBundle } from "../../src/tex/bundles.ts";
import { knownLibraries } from "../../src/tex/detect.ts";
import { rejectionOf } from "../support/rejections.ts";
import { renderTikzSvg } from "../support/tikz-corpus.ts";

const BUNDLE_DIR = process.env.SCIENG_TEX_BUNDLE_DIR;
if (BUNDLE_DIR === undefined || BUNDLE_DIR === "") {
  console.log("SKIP test/integration/tex-libraries.test.ts: SCIENG_TEX_BUNDLE_DIR is not set. It names the folder that `node tools/tex/bundles.mjs pack` wrote.");
}
/** A test that renders. It skips without the bundles. Each render loads files, so the limit is longer than the default of Bun. */
const run = (name: string, fn: () => Promise<void>, timeout = 120000): void => (BUNDLE_DIR ? test : test.skip)(name, fn, timeout);
const scratch = mkdtempSync(path.join(tmpdir(), "scieng-tex-libraries-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const settings = (bundleDir = BUNDLE_DIR!, cacheName = "cache") => ({
  cacheDir: path.join(scratch, cacheName),
  texBundleUrl: pathToFileURL(bundleDir).href + "/",
  allowNetwork: "tex-bundles" as const,
  timeoutMs: 120000,
});
// The renders go through the public `render`, which runs the stage in a worker. So no TeX state stays in the test process.
const render = async (source: string, bundleDir?: string, cacheName?: string): Promise<{ svg: string }> => ({ svg: await renderTikzSvg(source, settings(bundleDir, cacheName)) });
const PICTURE = "\\begin{tikzpicture}\\draw (0,0) -- (1,1);\\end{tikzpicture}";

describe("every library of the table loads from the real bundles", () => {
  const known = knownLibraries();
  run(
    `${known.tikz.length} TikZ libraries and ${known.pgf.length} pgf libraries render a picture`,
    async () => {
      const failures: string[] = [];
      for (const [use, names] of [["usetikzlibrary", known.tikz], ["usepgflibrary", known.pgf]] as const) {
        for (const name of names) {
          try {
            const { svg } = await render(`\\${use}{${name}}\n${PICTURE}`);
            if (!svg.includes("<path")) failures.push(`${use} ${name}: no path in the SVG`);
          } catch (e) {
            failures.push(`${use} ${name}: ${(e as Error).message}`);
          }
        }
      }
      expect(failures).toEqual([]);
    },
    900000,
  );
});

describe("a bare source with preamble statements", () => {
  run("renders with usepackage, usetikzlibrary, tikzset, definecolor and newcommand before the picture", async () => {
    const source = [
      "% a comment with \\usepackage{pgfplots} in it",
      "\\usepackage[dvipsnames]{xcolor} % trailing comment",
      "\\usepackage{amsmath}",
      "\\usetikzlibrary{positioning, shapes.geometric}",
      "\\tikzset{box/.style={draw, fill=RoyalBlue!20}}",
      "\\definecolor{mine}{rgb}{0.1,0.2,0.3}",
      "\\newcommand{\\w}[1]{\\textbf{#1}}",
      "\\begin{tikzpicture}",
      "\\node[box] (a) {$\\sqrt{x}$};",
      "\\node[box, right=of a, diamond, fill=mine] (b) {\\w{B}};",
      "\\draw (a) -- (b);",
      "\\end{tikzpicture}",
    ].join("\n");
    const { svg } = await render(source);
    expect(svg).toContain("<path");
    expect(svg).not.toContain("<text");
  });

  run("a package that the source loads with options is not loaded twice", async () => {
    const source = "\\usepackage[leqno]{amsmath}\n\\begin{tikzpicture}\\node {$\\begin{aligned}a&=b\\end{aligned}$};\\end{tikzpicture}";
    const { svg } = await render(source);
    expect(svg).toContain("<path");
  });

  run("the same picture renders as a bare source and as a full document, with the same drawing", async () => {
    const bare = await render(`\\usetikzlibrary{positioning}\n${PICTURE}`);
    const full = await render(`\\documentclass[dvisvgm]{standalone}\n\\usepackage{tikz}\n\\usetikzlibrary{positioning}\n\\begin{document}\n${PICTURE}\n\\end{document}`);
    expect(bare.svg).toBe(full.svg);
  });

  run("a library line after the first drawing command still works", async () => {
    const { svg } = await render("\\begin{tikzpicture}\n\\usetikzlibrary{decorations.pathmorphing}\n\\draw[decorate, decoration=zigzag] (0,0) -- (3,0);\n\\end{tikzpicture}");
    expect(svg).toContain("<path");
  });

  run("a TeX error points at the line of the source, after hoisted statements and comments", async () => {
    const source = ["% one", "\\usepackage{amsmath}", "", "\\usetikzlibrary{positioning}", "\\begin{tikzpicture}", "\\draw (0,0) -- (1,1);", "\\undefinedmacro", "\\end{tikzpicture}"].join("\n");
    const err = await rejectionOf(render(source));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain("Undefined control sequence");
    expect(err.line).toBe(7);
  });

  run("a TeX error in a hoisted statement points at its line", async () => {
    const source = ["\\usetikzlibrary{positioning}", "\\tikzset{box/.style={draw}}", "\\newcommand{\\w}[1]{#1}", "\\definecolor{a}{nomodel}{1,0,0}", "\\begin{tikzpicture}\\end{tikzpicture}"].join("\n");
    const err = await rejectionOf(render(source));
    expect(err.code).toBe("E_INPUT");
    expect(err.line).toBe(4);
  });

  run("an error in a full document keeps its line", async () => {
    const source = ["\\documentclass{standalone}", "\\usepackage{tikz}", "\\begin{document}", "\\undefinedmacro", "\\end{document}"].join("\n");
    const err = await rejectionOf(render(source));
    expect(err.line).toBe(4);
  });
});

describe("a rejected library never reaches TeX", () => {
  run("graphdrawing rejects with the name and the line, and without a bundle download", async () => {
    const offline = { ...settings(), allowNetwork: "none" as const, cacheDir: path.join(scratch, "empty-cache") };
    const err = await rejectionOf(renderTikzSvg("\\usetikzlibrary{arrows.meta}\n\\usetikzlibrary{graphdrawing}\n" + PICTURE, offline));
    expect(err.code).toBe("E_UNSUPPORTED");
    expect(err.message).toContain("graphdrawing");
    expect(err.line).toBe(2);
  });

  run("a library that no bundle holds rejects with E_UNSUPPORTED, not with a TeX error", async () => {
    const err = await rejectionOf(render("\\usetikzlibrary{positioning,notalibrary}\n" + PICTURE));
    expect(err.code).toBe("E_UNSUPPORTED");
    expect(err.message).toContain("notalibrary");
    expect(err.message).not.toContain("TeX stopped");
  });
});

describe("the xcolor name tables", () => {
  const swatch = (colour: string): string => `\\begin{tikzpicture}\\fill[${colour}] (0,0) rectangle (1,1);\\end{tikzpicture}`;
  run("dvipsnames, svgnames and x11names give the colours of the tables", async () => {
    const cases: Array<[string, string, string]> = [
      ["\\usepackage[dvipsnames]{xcolor}", "RoyalBlue", "#0080ff"],
      ["\\usepackage[svgnames]{xcolor}", "DarkSeaGreen", "#8fbc8f"],
      ["\\usepackage[x11names]{xcolor}", "Gold1", "#ffd800"],
    ];
    for (const [load, colour, hex] of cases) {
      const { svg } = await render(`${load}\n${swatch(colour)}`);
      expect(svg).toContain(`fill="${hex}"`);
    }
  });

  run("a class option and PassOptionsToPackage reach xcolor", async () => {
    const viaClass = await render(`\\documentclass[svgnames]{standalone}\n\\usepackage{tikz}\n\\begin{document}\n${swatch("Tomato")}\n\\end{document}`);
    expect(viaClass.svg).toContain('fill="#ff6347"');
    const viaPass = await render(`\\PassOptionsToPackage{svgnames}{xcolor}\n${swatch("Tomato")}`);
    expect(viaPass.svg).toContain('fill="#ff6347"');
  });

  run("a table that the source does not ask for gives the TeX error of an unknown colour", async () => {
    const err = await rejectionOf(render(swatch("Tomato")));
    expect(err.code).toBe("E_INPUT");
    expect(err.line).toBe(1);
  });
});

describe("the pinned hash of the library bundles", () => {
  run("a changed tikzlibs bundle rejects with E_INTEGRITY, and the bad file stays out of the cache", async () => {
    const dir = path.join(scratch, "tampered");
    mkdirSync(dir);
    for (const name of ["core", "tikzlibs"] as const) {
      const file = findBundle(name).file;
      copyFileSync(path.join(BUNDLE_DIR!, file), path.join(dir, file));
    }
    const file = path.join(dir, findBundle("tikzlibs").file);
    const bytes = readFileSync(file);
    bytes[bytes.length - 1] = bytes[bytes.length - 1]! ^ 0xff;
    writeFileSync(file, bytes);
    const err = await rejectionOf(render(`\\usetikzlibrary{positioning}\n${PICTURE}`, dir, "tampered-cache"));
    expect(err.code).toBe("E_INTEGRITY");
    expect(err.message).toContain("tikzlibs");
    await expect(Bun.file(path.join(scratch, "tampered-cache", "tex-bundles", findBundle("tikzlibs").file)).exists()).resolves.toBe(false);
  });
});

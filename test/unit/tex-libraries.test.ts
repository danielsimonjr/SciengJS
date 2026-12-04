import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "bun:test";
import { BUNDLES } from "../../src/tex/bundles.ts";
import { COLOR_TABLES, detectBundles, knownLibraries, libraryBundles } from "../../src/tex/detect.ts";
import { rejection, returned } from "../support/rejections.ts";
import { libraryMarkdown, LIBRARY_BLOCK_END, LIBRARY_BLOCK_START } from "../../tools/tex/readme-libraries.ts";

const scan = (source: string) => returned(() => detectBundles(source));
const config = JSON.parse(readFileSync(fileURLToPath(new URL("../../tools/tex/config.json", import.meta.url)), "utf8")) as {
  bundles: { outputs: { name: string; include: string[] }[]; libraries: { rejected: { prefix: string; reason: string }[] } };
};
const known = knownLibraries();

describe("library lines", () => {
  test("a library of the core bundle needs no other bundle", () => {
    for (const name of ["calc", "topaths", "bending", "arrows.meta"]) {
      expect(scan(`\\usetikzlibrary{${name}}`).bundles).toEqual(["core"]);
    }
  });

  test("a common library loads the tikzlibs bundle", () => {
    for (const name of ["positioning", "shapes.geometric", "fit", "intersections", "patterns", "decorations.pathmorphing", "chains", "trees", "graphs", "scopes", "math", "angles", "spy"]) {
      expect(scan(`\\usetikzlibrary{${name}}`).bundles).toEqual(["core", "tikzlibs"]);
    }
  });

  test("a rare library loads the extra bundle and not the common one", () => {
    expect(scan("\\usetikzlibrary{calendar}").bundles).toEqual(["core", "tikzlibs-extra"]);
    expect(scan("\\usetikzlibrary{folding}").bundles).toEqual(["core", "tikzlibs-extra"]);
    expect(scan("\\usetikzlibrary{shapes.gates.logic.US}").bundles).toEqual(["core", "tikzlibs-extra"]);
  });

  test("the nine libraries that the diagrams bundle holds load the diagrams bundle", () => {
    for (const name of ["3d", "arrows", "backgrounds", "fadings", "matrix", "quotes", "shadows", "shapes.arrows", "shapes.symbols"]) {
      expect(scan(`\\usetikzlibrary{${name}}`).bundles).toEqual(["core", "diagrams"]);
    }
  });

  test("a library that needs two bundles names both", () => {
    expect(scan("\\usetikzlibrary{shapes}").bundles).toEqual(["core", "diagrams", "tikzlibs"]);
    expect(scan("\\usetikzlibrary{datavisualization}").bundles).toEqual(["core", "diagrams", "tikzlibs-extra"]);
  });

  test("comma lists, white space and line breaks", () => {
    const d = scan("\\usetikzlibrary{ positioning ,\n shapes.geometric,\tdecorations.pathmorphing }");
    expect(d.bundles).toEqual(["core", "tikzlibs"]);
    expect(d.libraries).toEqual(["decorations.pathmorphing", "positioning", "shapes.geometric"]);
  });

  test("an empty name in a comma list is no library", () => {
    expect(scan("\\usetikzlibrary{calc,,positioning,}\\usepgflibrary{ ,arrows.meta}").libraries).toEqual(["calc", "pgf:arrows.meta", "positioning"]);
  });

  test("the lines of one source add up, and a name that two lines hold counts once", () => {
    const d = scan("\\usetikzlibrary{positioning}\n\\usetikzlibrary{calendar,positioning}\n\\usetikzlibrary{backgrounds}");
    expect(d.bundles).toEqual(["core", "diagrams", "tikzlibs", "tikzlibs-extra"]);
    expect(d.libraries).toEqual(["backgrounds", "calendar", "positioning"]);
  });

  test("the name ignores the case, and the table gives the name of the file", () => {
    expect(scan("\\usetikzlibrary{Positioning, circuits.ee.iec}").libraries).toEqual(["circuits.ee.IEC", "positioning"]);
  });

  test("an optional argument before the list is skipped", () => {
    expect(scan("\\usetikzlibrary[x]{positioning}").bundles).toEqual(["core", "tikzlibs"]);
  });

  test("a pgf library line and the fallback of a TikZ line to the pgf libraries", () => {
    expect(scan("\\usepgflibrary{arrows.meta}").libraries).toEqual(["pgf:arrows.meta"]);
    expect(scan("\\usepgflibrary{patterns}").bundles).toEqual(["core", "tikzlibs"]);
    expect(libraryBundles("tikz", "arrows.meta")).toEqual([]);
    expect(libraryBundles("pgf", "positioning")).toBeUndefined();
  });

  test("a library in a comment, in verbatim text or in a verb never counts", () => {
    expect(scan("% \\usetikzlibrary{positioning}").bundles).toEqual(["core"]);
    expect(scan("\\begin{verbatim}\\usetikzlibrary{graphdrawing}\\end{verbatim}").bundles).toEqual(["core"]);
    expect(scan("\\verb|\\usetikzlibrary{nothere}|").libraries).toEqual([]);
  });

  test("a library line adds no package", () => {
    expect(scan("\\usetikzlibrary{positioning,hobby}").packages).toEqual([]);
  });
});

describe("rejected libraries", () => {
  const cases: Array<[string, string, string]> = [
    ["\\usetikzlibrary{graphdrawing}", "graphdrawing", "LuaTeX"],
    ["\\usetikzlibrary{graphdrawing.trees}", "graphdrawing.trees", "LuaTeX"],
    ["\\usetikzlibrary{graphdrawing.evolving}", "graphdrawing.evolving", "LuaTeX"],
    ["\\usepgflibrary{luamath}", "luamath", "LuaTeX"],
    ["\\usetikzlibrary{external}", "external", "write18"],
    ["\\usepgflibrary{profiler}", "profiler", "pdfTeX"],
  ];
  for (const [source, name, why] of cases) {
    test(`${name} rejects with the name, the reason and the line`, () => {
      const err = rejection(() => detectBundles(`% first line\n${source}`));
      expect(err.code).toBe("E_UNSUPPORTED");
      expect(err.message).toContain(`"${name}"`);
      expect(err.message).toContain(why);
      expect(err.line).toBe(2);
    });
  }

  test("a rule names a library and its dotted children, not a longer name", () => {
    expect(rejection(() => detectBundles("\\usetikzlibrary{GraphDrawing.force}")).message).toContain("LuaTeX");
    const err = rejection(() => detectBundles("\\usetikzlibrary{externalize}"));
    expect(err.message).toContain("is not in any bundle");
  });

  test("a library that no bundle holds rejects with E_UNSUPPORTED and not with a TeX error", () => {
    const err = rejection(() => detectBundles("\\usepackage{tikz}\n\n\\usetikzlibrary{arrows.meta,ext.paths.ortho}"));
    expect(err.code).toBe("E_UNSUPPORTED");
    expect(err.message).toContain('"ext.paths.ortho"');
    expect(err.message).toContain("TikZ library");
    expect(err.line).toBe(3);
  });

  test("a pgf library line says pgf library", () => {
    expect(rejection(() => detectBundles("\\usepgflibrary{positioning}")).message).toContain("pgf library");
  });

  test("the first bad name in the source wins, a package or a library", () => {
    expect(rejection(() => detectBundles("\\usetikzlibrary{nothere}\n\\usepackage{pgfplots}")).message).toContain("nothere");
    expect(rejection(() => detectBundles("\\usepackage{pgfplots}\n\\usetikzlibrary{nothere}")).message).toContain("pgfplots");
  });

  test("an inherited object key is no library", () => {
    expect(rejection(() => detectBundles("\\usetikzlibrary{constructor}")).message).toContain("is not in any bundle");
    expect(rejection(() => detectBundles("\\usetikzlibrary{__proto__}")).message).toContain("is not in any bundle");
  });
});

describe("xcolor name tables", () => {
  test("each table loads the color bundle", () => {
    for (const table of COLOR_TABLES) {
      const d = scan(`\\usepackage[${table}]{xcolor}`);
      expect(d.bundles).toEqual(["core", "color"]);
      expect(d.colorTables).toEqual([table]);
    }
  });

  test("a list of options, a star and the color package", () => {
    expect(scan("\\usepackage[usenames, dvipsnames*,svgnames]{xcolor}").colorTables).toEqual(["dvipsnames", "svgnames"]);
    expect(scan("\\usepackage[x11names,table]{xcolor}").colorTables).toEqual(["x11names"]);
    expect(scan("\\usepackage[dvipsnames]{color}").bundles).toEqual(["core", "color"]);
    expect(scan("\\RequirePackage[svgnames]{xcolor}").bundles).toEqual(["core", "color"]);
    expect(scan("\\usepackage[svgnames]{tikz,xcolor}").bundles).toEqual(["core", "color"]);
  });

  test("the tables come sorted, whatever the order of the options", () => {
    expect(scan("\\usepackage[x11names,svgnames,dvipsnames]{xcolor}").colorTables).toEqual(["dvipsnames", "svgnames", "x11names"]);
  });

  test("a class option and PassOptionsToPackage reach xcolor", () => {
    expect(scan("\\documentclass[svgnames]{article}").colorTables).toEqual(["svgnames"]);
    expect(scan("\\documentclass{article}\\PassOptionsToPackage{dvipsnames,x11names}{xcolor}").colorTables).toEqual(["dvipsnames", "x11names"]);
    expect(scan("\\PassOptionsToPackage{svgnames}{xcolor}").bundles).toEqual(["core", "color"]);
  });

  test("an option of another package, or no option, loads no table", () => {
    expect(scan("\\usepackage{xcolor}").bundles).toEqual(["core"]);
    expect(scan("\\usepackage[svgnames]{amsmath}").colorTables).toEqual([]);
    expect(scan("\\PassOptionsToPackage{svgnames}{amsmath}").colorTables).toEqual([]);
    expect(scan("\\usepackage[usenames]{xcolor}").colorTables).toEqual([]);
    expect(scan("% \\usepackage[svgnames]{xcolor}").bundles).toEqual(["core"]);
  });

  test("the color bundle comes after core and before the other bundles in the sorted list", () => {
    expect(scan("\\usepackage[svgnames]{xcolor}\\usepackage{amsmath}\\usetikzlibrary{positioning}").bundles).toEqual(["core", "color", "math", "tikzlibs"]);
  });
});

describe("the table of libraries", () => {
  const bundleNames = new Set(BUNDLES.map((b) => b.name as string));
  const rows = [...known.tikz.map((name) => ["tikz", name] as const), ...known.pgf.map((name) => ["pgf", name] as const)];

  test("the table holds the libraries of the pinned PGF release", () => {
    expect(rows.length).toBeGreaterThan(100);
    expect(known.tikz).toContain("positioning");
    expect(known.pgf).toContain("arrows.meta");
  });

  test("each bundle that the table names is in the bundle list and is not core", () => {
    for (const [kind, name] of rows) {
      for (const bundle of libraryBundles(kind, name)!) {
        expect(bundleNames.has(bundle)).toBe(true);
        expect(bundle).not.toBe("core");
      }
    }
  });

  test("the file of each library is in a bundle that the table names, or in core", () => {
    const holder = new Map<string, string>();
    const formatHeld: string[] = [];
    for (const b of config.bundles.outputs) for (const file of b.include) if (!holder.has(file)) holder.set(file, b.name);
    for (const [kind, name] of rows) {
      const file = `${kind}library${name}.code.tex`.toLowerCase();
      const where = holder.get(file);
      if (where === undefined) {
        formatHeld.push(`${kind}:${name}`);
        expect(libraryBundles(kind, name)).toEqual([]);
      } else if (where !== "core") {
        expect(libraryBundles(kind, name)).toContain(where as never);
      }
    }
    // The format loads these libraries with tikz and circuitikz, so a library line for them reads no file.
    expect(formatHeld.sort()).toEqual(["pgf:arrows.meta", "pgf:curvilinear", "pgf:fpu", "pgf:plothandlers", "tikz:bending", "tikz:calc", "tikz:fpu", "tikz:topaths"]);
  });

  test("each library bundle has a file list in the build configuration, and no file is in two library bundles", () => {
    const common = config.bundles.outputs.find((b) => b.name === "tikzlibs")!.include;
    const extra = config.bundles.outputs.find((b) => b.name === "tikzlibs-extra")!.include;
    expect(common.length).toBeGreaterThan(10);
    expect(extra.length).toBeGreaterThan(10);
    expect(common.filter((f) => extra.includes(f))).toEqual([]);
    const core = new Set(config.bundles.outputs.find((b) => b.name === "core")!.include);
    expect([...common, ...extra].filter((f) => core.has(f))).toEqual([]);
  });

  test("the rejection rules of the table equal the rules of the build configuration, each with a reason", () => {
    expect(known.rejected).toEqual(config.bundles.libraries.rejected);
    for (const rule of known.rejected) expect(rule.reason.length).toBeGreaterThan(10);
  });

  test("no rejected name is also in the table", () => {
    for (const [, name] of rows) {
      for (const rule of known.rejected) {
        const lower = name.toLowerCase();
        expect(lower === rule.prefix || lower.startsWith(`${rule.prefix}.`)).toBe(false);
      }
    }
  });

  test("each library of the table passes detection with its own bundles", () => {
    for (const [kind, name] of rows) {
      const d = scan(`${kind === "tikz" ? "\\usetikzlibrary" : "\\usepgflibrary"}{${name}}`);
      expect(d.bundles).toEqual(["core", ...libraryBundles(kind, name)!]);
    }
  });
});

describe("the README list", () => {
  test("the block between the markers equals the list that the table gives", () => {
    const readme = readFileSync(fileURLToPath(new URL("../../README.md", import.meta.url)), "utf8").replace(/\r\n/g, "\n");
    const start = readme.indexOf(LIBRARY_BLOCK_START);
    const end = readme.indexOf(LIBRARY_BLOCK_END);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    expect(readme.slice(start, end + LIBRARY_BLOCK_END.length)).toBe(libraryMarkdown());
  });
});

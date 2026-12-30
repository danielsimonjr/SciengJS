import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { OUTPUT_FORMATS, INPUT_TYPES } from "../../src/types.ts";
import { PAIRS } from "../../src/pairs.ts";
import { runtimeClosure } from "../support/runtime-closure.mjs";
import { entriesOf, entryProblems, importedNames, listedExports, moduleSpecifiers } from "../support/entry-points.mjs";

const root = resolve(import.meta.dir, "..", "..");
const read = (path) => readFileSync(join(root, path), "utf8");
const readme = read("README.md");
const notices = read("THIRD_PARTY_NOTICES.md");
const packageJson = JSON.parse(read("package.json"));

/** The text of a section: from its heading line to the next heading of the same or a higher level. */
function section(text, heading) {
  const level = heading.match(/^#+/)[0].length;
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l === heading);
  if (start < 0) return "";
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    const m = lines[i].match(/^(#+) /);
    if (m && m[1].length <= level) { end = i; break; }
  }
  return lines.slice(start + 1, end).join("\n");
}

describe("the README", () => {
  test("it counts the input types, the output formats and the pairs of the registry", () => {
    const m = readme.match(/holds (\d+) input types, (\d+) output formats and (\d+) pairs/);
    expect(m).not.toBeNull();
    expect(m.slice(1).map(Number)).toEqual([INPUT_TYPES.length, OUTPUT_FORMATS.length, PAIRS.length]);
  });

  test("its table of supported pairs equals the registry", () => {
    const rows = section(readme, "## Supported pairs").split("\n").filter((l) => l.startsWith("| `"));
    const listed = rows.map((l) => {
      const [type, formats] = l.split("|").slice(1, 3).map((c) => c.trim());
      return [type.replace(/`/g, ""), formats.replace(/`/g, "").split(/,\s*/)];
    });
    const expected = INPUT_TYPES.map((type) => [type, PAIRS.filter((p) => p.type === type).map((p) => p.format)]);
    expect(listed).toEqual(expected);
  });

  test("it names no release number in the sentence about this release", () => {
    expect(readme).not.toMatch(/Release \d+\.\d+\.\d+ holds/);
  });

  test("the rows of the engine table for CAD files list the output formats of the registry", () => {
    const table = section(readme, "## What this release does").split("\n");
    const formatsOf = (prefix) => {
      const row = table.find((l) => l.startsWith(prefix));
      return row === undefined ? [] : row.split("|")[2].split(",").map((f) => f.trim().toLowerCase()).sort();
    };
    const registry = (type) => PAIRS.filter((p) => p.type === type).map((p) => p.format).sort();
    expect(formatsOf("| STEP, IGES, BREP |")).toEqual(registry("step"));
    expect(formatsOf("| CAD document |")).toEqual(registry("cad"));
  });
});

describe("the finder of module entries that the README does not document", () => {
  const PKG = {
    name: "@a/b",
    exports: { ".": { default: "./dist/index.js" }, "./graph": { default: "./dist/graph/index.js" }, "./package.json": "./package.json" },
  };
  const entry = (specifier, name = "x") =>
    `### \`${specifier}\`\n\n\`\`\`js\nimport { ${name} } from "${specifier}";\n\`\`\`\n\nMain exports: \`${name}\`.\n\nUse it when you need ${name}.\n`;
  const COMPLETE = `${entry("@a/b")}\n${entry("@a/b/graph")}`;
  const problems = (section, readme = section) => entryProblems({ pkg: PKG, section, readme });

  test("a module entry is a key of exports with an object target, and a file entry is not", () => {
    expect(moduleSpecifiers(PKG)).toEqual(["@a/b", "@a/b/graph"]);
  });

  test("a section with one entry for each module entry has no problem", () => {
    expect(problems(COMPLETE)).toEqual([]);
  });

  test("a module entry with no entry in the section is reported", () => {
    expect(problems(entry("@a/b"))).toEqual(["@a/b/graph: the section has no entry"]);
  });

  test("a name outside the section does not count as an entry", () => {
    const outside = `${entry("@a/b")}\nThe subpath @a/b/graph is not here.`;
    expect(problems(outside, `${outside}\n${entry("@a/b/graph")}`)).toEqual(["@a/b/graph: the section has no entry"]);
  });

  test("an entry for a longer name does not stand for a shorter name", () => {
    const longer = `${entry("@a/b")}\n${entry("@a/b/graphs")}`;
    expect(problems(longer)).toContain("@a/b/graph: the section has no entry");
  });

  test("an entry with no import line, no list of exports or no sentence about the use is reported", () => {
    const bare = `${entry("@a/b")}\n### \`@a/b/graph\`\n\nThe text of an entry.\n`;
    expect(problems(bare)).toEqual([
      "@a/b/graph: the entry has no import line that names an export",
      '@a/b/graph: the entry has no "Main exports:" paragraph with a name',
      '@a/b/graph: the entry has no "Use it when" sentence',
    ]);
  });

  test("an import line of another specifier does not count", () => {
    const wrong = `${entry("@a/b")}\n${entry("@a/b/graph").replace('from "@a/b/graph"', 'from "@a/b"')}`;
    expect(problems(wrong)).toEqual(["@a/b/graph: the entry has no import line that names an export"]);
  });

  test("a specifier that the README names and package.json does not export is reported", () => {
    expect(problems(COMPLETE, `${COMPLETE}\nSee @a/b/gone for more.`)).toEqual(["@a/b/gone: the README names it, but package.json does not export it"]);
  });

  test("the readers take the names of the import line and of the list", () => {
    const text = entry("@a/b/graph", "dotToSvg, other");
    expect(importedNames(text, "@a/b/graph")).toEqual(["dotToSvg", "other"]);
    expect(importedNames(text, "@a/b")).toBeUndefined();
    expect(listedExports("Main exports: `a`, `b`\nand `c`.\n\nUse `d`.")).toEqual(["a", "b", "c"]);
    expect([...entriesOf(`intro\n${COMPLETE}`).keys()]).toEqual(["@a/b", "@a/b/graph"]);
  });
});

describe("the package entry points of the README", () => {
  const entryPoints = section(readme, "## Package entry points");
  const entries = entriesOf(entryPoints);
  /** The source index of a module entry: `./dist/graph/index.js` is `src/graph/index.ts`. */
  const sourceOf = (specifier) => {
    const key = specifier === packageJson.name ? "." : `.${specifier.slice(packageJson.name.length)}`;
    return packageJson.exports[key].default.replace(/^\.\/dist\//, "src/").replace(/\.js$/, ".ts");
  };

  test("each module entry of package.json has an entry, and the README names no other entry", () => {
    expect(entryProblems({ pkg: packageJson, section: entryPoints, readme })).toEqual([]);
  });

  test("each name of an import line is a value export of the module", async () => {
    const missing = [];
    for (const [specifier, text] of entries) {
      const module = await import(pathToFileURL(join(root, sourceOf(specifier))).href);
      for (const name of importedNames(text, specifier) ?? []) if (!(name in module)) missing.push(`${specifier}: ${name}`);
    }
    expect(missing).toEqual([]);
  });

  test("each name of a list of main exports appears in the index of the module", () => {
    const missing = [];
    for (const [specifier, text] of entries) {
      const index = read(sourceOf(specifier));
      for (const name of listedExports(text) ?? []) if (!new RegExp(`\\b${name}\\b`).test(index)) missing.push(`${specifier}: ${name}`);
    }
    expect(missing).toEqual([]);
  });
});

describe("THIRD_PARTY_NOTICES.md", () => {
  test("a line names each runtime package with its installed version and its licence", () => {
    const lines = notices.split("\n");
    const missing = runtimeClosure(root, packageJson.dependencies).filter((p) => !lines.some((l) => l.includes(`\`${p.name}\``) && l.includes(p.version) && l.includes(p.licence)));
    expect(missing.map((p) => `${p.name}@${p.version} (${p.licence})`)).toEqual([]);
  });

  test("a line names each devDependency that the build copies or serves, with its version", () => {
    const lines = notices.split("\n");
    const names = ["mermaid", "@danielsimonjr/fourjs-math", "plotly.js-basic-dist-min"];
    const missing = names.filter((n) => !lines.some((l) => l.includes(`\`${n}\``) && l.includes(packageJson.devDependencies[n])));
    expect(missing).toEqual([]);
  });

  test("no row says that a package is not yet a dependency, and no engine has two rows", () => {
    expect(notices).not.toContain("not yet a dependency");
    const names = section(notices, "## Borrowed engines").split("\n").filter((l) => l.startsWith("| ") && !l.startsWith("| Stage") && !l.startsWith("|---"))
      .map((l) => `${l.split("|")[1].trim()} ${l.split("|")[2].trim().replace(/ .*$/, "")}`);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });

  test("it names each package of the Mermaid licence file under the licence that the file gives", () => {
    const licenceFile = read("assets/licenses/mermaid-bundle.txt");
    const headers = [...licenceFile.matchAll(/^==== (\S+)@(\S+) \((.*)\) ====$/gm)];
    /** The licence of an entry. An entry marked "see the text" gets the licence that its own text names. */
    const licenceOf = (m, index) => {
      if (m[3] !== "see the text") return m[3].replace(/^\((.*)\)$/, "$1");
      const text = licenceFile.slice(m.index + m[0].length, headers[index + 1]?.index ?? licenceFile.length);
      return /MIT License|Permission is hereby granted, free of charge/.test(text) ? "MIT" : m[3];
    };
    const entries = headers.map((m, i) => ({ name: m[1], version: m[2], licence: licenceOf(m, i) }));
    expect(entries.length).toBeGreaterThan(50);
    const mermaid = section(notices, "### Mermaid (MIT)");
    const bullets = mermaid.split("\n").filter((l) => l.startsWith("- "));
    const missing = entries.filter((e) => {
      if (e.name === "mermaid") return !mermaid.includes(`\`mermaid\` ${e.version}`);
      const lines = bullets.filter((l) => l.startsWith(`- ${e.licence}:`));
      if (lines.length === 0) return true;
      return !lines.some((line) => line.includes(`\`${e.name}\``) || (e.name.startsWith("d3-") && line.includes("`d3-*`")));
    });
    expect(missing.map((e) => `${e.name}@${e.version} (${e.licence})`)).toEqual([]);
    expect(mermaid).toContain(`holds the licence text of each of the ${entries.length} packages`);
  });

  test("it gives the copyright of the xcolor name tables, as their files state it, and the status of xcolor.dtx", () => {
    const color = notices.split("\n").find((l) => l.startsWith("- `scieng-tex-color.sctb`")) ?? "";
    expect(color).toContain("Copyright (C) 2003-2021 Dr. Uwe Kern");
    expect(color).toContain("2021-2023 LaTeX Project");
    expect(color).toContain("xcolor.dtx");
    expect(color).not.toContain("xcolor.sty` of the core bundle");
    // Each release carries xcolor.dtx beside the bundles, so the tables and their source are in one distribution.
    expect(color).toContain("release asset");
    expect(color).toContain("xcolor.source.tar.xz");
    expect(color).toContain("src/tex/release-sources.json");
    expect(color).not.toContain("the bundles and the engine package do not hold it");
  });
});

describe("the architecture documents", () => {
  const overview = read("docs/architecture/OVERVIEW.md");
  const dataflow = read("docs/architecture/DATAFLOW.md");

  test("OVERVIEW.md does not say that stages do not exist", () => {
    expect(overview).not.toMatch(/The other stages do not exist yet/);
    expect(overview).not.toMatch(/the graph, raster and Mermaid stages exist/);
  });

  test("OVERVIEW.md names each folder of src and each top-level file of src", () => {
    const folders = ["bpmn", "browser", "cmmn", "dmn", "dxf", "geojson", "graph", "html", "math", "mermaid", "mesh", "modelica", "molecule", "network", "newick", "plot", "raster", "scxml", "svg", "sysml", "tex", "vcd", "wavedrom", "worker", "xml"];
    for (const f of folders) expect([f, overview.includes(`\`src/${f}/\``)]).toEqual([f, true]);
    for (const f of ["assets.ts", "config.ts", "core.ts", "errors.ts", "index.ts", "pairs.ts", "registry.ts", "types.ts", "version.ts"]) {
      expect([f, overview.includes(`\`src/${f}\``)]).toEqual([f, true]);
    }
  });

  test("OVERVIEW.md names the number of error codes of the source", () => {
    const codes = [...read("src/errors.ts").matchAll(/"(E_[A-Z_]+)"/g)].map((m) => m[1]);
    const words = { 7: "seven", 8: "eight", 9: "nine", 10: "ten", 11: "eleven" };
    expect(overview).toContain(`its ${words[new Set(codes).size]} codes`);
  });

  test("DATAFLOW.md has a flow for each stage family that the registry holds", () => {
    for (const heading of ["## The SVG sanitiser", "## A TikZ render", "## The browser stage", "## A mesh render"]) {
      expect([heading, dataflow.includes(heading)]).toEqual([heading, true]);
    }
  });

  test("each path that OVERVIEW.md and DATAFLOW.md name exists", () => {
    const missing = new Set();
    for (const text of [overview, dataflow]) {
      for (const m of text.matchAll(/`((?:src|test|scripts|assets|tools)\/[A-Za-z0-9_./-]+)`/g)) {
        const path = m[1].replace(/\/$/, "");
        if (!existsSync(join(root, path))) missing.add(path);
      }
    }
    expect([...missing].sort()).toEqual([]);
  });
});

describe("the Graphviz version", () => {
  test("each version that the README and the notices name is the version of the installed engine", async () => {
    const { instance } = await import("@viz-js/viz");
    const want = (await instance()).graphvizVersion;
    const named = [readme, notices].flatMap((text) => [...text.matchAll(/Graphviz (\d+\.\d+\.\d+)/g)].map((m) => m[1]));
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((version) => version !== want)).toEqual([]);
  });
});

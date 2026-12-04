// Records, for each TikZ and pgf library of the pinned sources, whether a small picture renders with the FULL tree and
// which tree files the render read. Run with Node 22.18 or later, Node 26 or Bun at the repository root:
//   node tools/tex/record-library-files.ts <sources-dir> <build-dir> <records.json> [kind:name...]
// The tree holds every file of <sources>/texmf and <sources>/texmf-bundles. The tool prints one line for each library.
// `library-table.mjs` reads the records file and writes the bundle lists and the table of `src/tex/libraries.json`.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderTex } from "../../src/tex/render.ts";
import { TexTree } from "../../src/tex/vfs.ts";
import { collectTree } from "./bundle-tree.mjs";
import { librariesOf } from "./library-table.mjs";

const [srcDir, buildDir, outFile, ...only] = process.argv.slice(2);
if (!srcDir || !buildDir || !outFile) {
  console.error("usage: record-library-files.ts <sources-dir> <build-dir> <records.json> [kind:name...]");
  process.exit(2);
}
const files = collectTree([join(srcDir, "texmf"), join(srcDir, "texmf-bundles")]);
const tree = new TexTree();
for (const [name, p] of files) tree.add(name, () => new Uint8Array(readFileSync(p)));
const out = join(buildDir, "out");
const engine = {
  module: new WebAssembly.Module(readFileSync(join(out, "setprod.wasm"))),
  symbols: JSON.parse(readFileSync(join(out, "setprod.symbols.json"), "utf8")),
  pool: new Uint8Array(readFileSync(join(out, "setprod.pool"))),
};
const format = { name: "scieng.fmt", bytes: new Uint8Array(readFileSync(join(out, "fmt", "scieng.fmt"))) };

const records: Record<string, { ok: boolean; message: string; read: string[] }> = {};
for (const { kind, name } of librariesOf(files.values())) {
  const key = `${kind}:${name}`;
  if (only.length > 0 && !only.includes(key)) continue;
  const use = kind === "tikz" ? `\\usetikzlibrary{${name}}` : `\\usepgflibrary{${name}}`;
  const source = `\\documentclass[dvisvgm]{standalone}\n${use}\n\\begin{document}\n\\begin{tikzpicture}\\draw (0,0) -- (1,1);\\end{tikzpicture}\n\\end{document}\n`;
  tree.read.clear();
  try {
    await renderTex({ engine, format, tree, source, jobName: "probe", timeoutMs: 60000 });
    records[key] = { ok: true, message: "", read: [...tree.read].sort() };
  } catch (e) {
    records[key] = { ok: false, message: (e as Error).message.slice(0, 300), read: [...tree.read].sort() };
  }
  console.error(`${records[key]!.ok ? "ok  " : "FAIL"} ${key}${records[key]!.ok ? "" : ` ${records[key]!.message}`}`);
}
writeFileSync(outFile, JSON.stringify(records, null, 1) + "\n");

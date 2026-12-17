// Generates real json outputs of the engine from the corpus.
import { render } from "../../src/index.ts";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, basename } from "node:path";

const C = join(import.meta.dir, "../../test/corpus");
const OUT = join(import.meta.dir, "samples");
const BIN = new Set(["fits", "cdf"]);
const plan: Array<[string, string, string[]]> = [
  // type, dir, extensions
  ["dot", "dot", [".dot"]],
  ["mermaid", "mermaid", [".mmd"]],
  ["sysml", "sysml", [".sysml"]],
  ["graphml", "graphml", [".graphml"]],
  ["gexf", "gexf", [".gexf"]],
  ["scxml", "scxml", [".scxml"]],
  ["cmmn", "cmmn", [".cmmn"]],
  ["modelica", "modelica", [".mo"]],
  ["plot", "plot", [".json"]],
  ["csv", "csv", [".csv"]],
  ["tsv", "tsv", [".tsv"]],
  ["touchstone", "touchstone", [".snp"]],
  ["jcamp", "jcamp", [".jdx"]],
  ["cad", "cad", [".json"]],
  ["newick", "newick", [".nwk"]],
  ["sdf", "sdf", [".sdf"]],
  ["vcd", "vcd", [".vcd"]],
  ["fits", "fits", [".fits"]],
  ["fits", "fits/tables", [".fits"]],
  ["cdf", "cdf", [".cdf"]],
  ["geojson", "geojson", [".geojson"]],
  ["wkt", "wkt", [".wkt"]],
  ["gpx", "gpx", [".gpx"]],
  ["dmn", "dmn", [".dmn"]],
  ["xyz", "molecule", [".xyz"]],
  ["pdb", "molecule", [".pdb"]],
  ["cif", "molecule", [".cif"]],
  ["dxf", "dxf", [".dxf"]],
];
const list: any[] = [];
for (const [type, dir, exts] of plan) {
  for (const f of readdirSync(join(C, dir)).sort()) {
    if (!exts.some((e) => f.endsWith(e)) || f.includes(".expected") || f === "approval.json" || f === "expected.json") continue;
    const p = join(C, dir, f);
    const raw = readFileSync(p);
    const source = BIN.has(type) ? new Uint8Array(raw) : raw.toString("utf8");
    try {
      const r = await render({ type: type as any, source, format: "json" });
      const obj = JSON.parse(new TextDecoder().decode(r.bytes));
      const name = `${type}--${dir.replace("/", "_")}--${basename(f)}.json`;
      writeFileSync(join(OUT, name), JSON.stringify(obj, null, 1));
      list.push({ type, input: `test/corpus/${dir}/${f}`, schema: obj.schema, sample: name, warnings: r.warnings.length });
    } catch (e: any) {
      list.push({ type, input: `test/corpus/${dir}/${f}`, error: `${e.code ?? ""} ${String(e.message).slice(0, 160)}` });
    }
  }
}
writeFileSync(join(OUT, "..", "sample-list.json"), JSON.stringify(list, null, 1));
const by: Record<string, number> = {};
for (const s of list) if (s.schema) by[s.schema] = (by[s.schema] ?? 0) + 1;
console.log(by);
for (const s of list) if (s.error) console.log("ERR", s.input, s.error);

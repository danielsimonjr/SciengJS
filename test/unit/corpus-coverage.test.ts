import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PAIRS } from "../../src/pairs.ts";
import { INPUT_TYPES, type InputType } from "../../src/types.ts";

/**
 * Each input type has a corpus: sample sources with approved outputs. A pair of src/pairs.ts whose input type has no
 * sample fails here, and so does a sample with no expected output. A new input type fails until it has a row in this
 * table, so a stage cannot ship with no corpus.
 */

const CORPUS = fileURLToPath(new URL("../corpus/", import.meta.url));

/** How the expected output of one sample is stored. */
type Expectation =
  /** A file beside the sample, with the name of the sample and this ending in place of the extension. */
  | { kind: "file"; ending: string }
  /** An entry of this JSON file in the folder, under the file name of the sample. */
  | { kind: "entry"; json: string };

interface CorpusRow {
  /** The folders of the corpus, relative to test/corpus. */
  folders: string[];
  /** The ending of a sample source. */
  extension: string;
  expect: Expectation;
}

const SVG: Expectation = { kind: "file", ending: ".expected.svg" };

const ROWS: Record<InputType, CorpusRow> = {
  dot: { folders: ["dot"], extension: ".dot", expect: SVG },
  mermaid: { folders: ["mermaid"], extension: ".mmd", expect: SVG },
  math: { folders: ["math"], extension: ".tex", expect: SVG },
  tikz: { folders: ["tikz"], extension: ".tex", expect: SVG },
  plot: { folders: ["plot"], extension: ".json", expect: SVG },
  csv: { folders: ["csv"], extension: ".csv", expect: SVG },
  tsv: { folders: ["tsv"], extension: ".tsv", expect: SVG },
  jcamp: { folders: ["jcamp"], extension: ".jdx", expect: SVG },
  smiles: { folders: ["smiles"], extension: ".smiles", expect: SVG },
  mol: { folders: ["mol"], extension: ".mol", expect: SVG },
  sdf: { folders: ["sdf"], extension: ".sdf", expect: SVG },
  sysml: { folders: ["sysml"], extension: ".sysml", expect: SVG },
  wavedrom: { folders: ["wavedrom"], extension: ".json", expect: SVG },
  vcd: { folders: ["vcd"], extension: ".vcd", expect: SVG },
  bpmn: { folders: ["bpmn"], extension: ".bpmn", expect: SVG },
  scxml: { folders: ["scxml"], extension: ".scxml", expect: SVG },
  cmmn: { folders: ["cmmn"], extension: ".cmmn", expect: SVG },
  modelica: { folders: ["modelica"], extension: ".mo", expect: SVG },
  touchstone: { folders: ["touchstone"], extension: ".snp", expect: SVG },
  newick: { folders: ["newick"], extension: ".nwk", expect: SVG },
  dmn: { folders: ["dmn"], extension: ".dmn", expect: SVG },
  mathml: { folders: ["mathml"], extension: ".mml", expect: SVG },
  graphml: { folders: ["graphml"], extension: ".graphml", expect: SVG },
  gexf: { folders: ["gexf"], extension: ".gexf", expect: SVG },
  geojson: { folders: ["geojson"], extension: ".geojson", expect: SVG },
  wkt: { folders: ["wkt"], extension: ".wkt", expect: SVG },
  gpx: { folders: ["gpx"], extension: ".gpx", expect: SVG },
  dxf: { folders: ["dxf"], extension: ".dxf", expect: SVG },
  step: { folders: ["mesh"], extension: ".step", expect: { kind: "entry", json: "expected.json" } },
  iges: { folders: ["mesh"], extension: ".igs", expect: { kind: "entry", json: "expected.json" } },
  brep: { folders: ["mesh"], extension: ".brep", expect: { kind: "entry", json: "expected.json" } },
  stl: { folders: ["stl"], extension: ".stl", expect: { kind: "entry", json: "expected.json" } },
  glb: { folders: ["glb"], extension: ".glb", expect: { kind: "entry", json: "expected.json" } },
  obj: { folders: ["obj"], extension: ".obj", expect: { kind: "entry", json: "expected.json" } },
  ply: { folders: ["ply"], extension: ".ply", expect: { kind: "entry", json: "expected.json" } },
  "3mf": { folders: ["3mf"], extension: ".3mf", expect: { kind: "entry", json: "expected.json" } },
  usda: { folders: ["usda"], extension: ".usda", expect: { kind: "entry", json: "expected.json" } },
  usdc: { folders: ["usdc"], extension: ".usdc", expect: { kind: "entry", json: "expected.json" } },
  usdz: { folders: ["usdz"], extension: ".usdz", expect: { kind: "entry", json: "expected.json" } },
  fits: { folders: ["fits"], extension: ".fits", expect: { kind: "entry", json: "expected.json" } },
  las: { folders: ["las"], extension: ".las", expect: { kind: "entry", json: "expected.json" } },
  dicom: { folders: ["dicom"], extension: ".dcm", expect: { kind: "entry", json: "expected.json" } },
  cdf: { folders: ["cdf"], extension: ".cdf", expect: { kind: "entry", json: "expected.json" } },
  hdf5: { folders: ["hdf5"], extension: ".h5", expect: { kind: "entry", json: "expected.json" } },
  netcdf4: { folders: ["hdf5"], extension: ".nc", expect: { kind: "entry", json: "expected.json" } },
  netcdf: { folders: ["netcdf"], extension: ".nc", expect: { kind: "entry", json: "expected.json" } },
  cad: { folders: ["cad"], extension: ".json", expect: { kind: "entry", json: "../mesh/expected.json" } },
  xyz: { folders: ["molecule"], extension: ".xyz", expect: { kind: "entry", json: "expected.json" } },
  pdb: { folders: ["molecule"], extension: ".pdb", expect: { kind: "entry", json: "expected.json" } },
  cif: { folders: ["molecule"], extension: ".cif", expect: { kind: "entry", json: "expected.json" } },
  html: { folders: ["html"], extension: ".html", expect: { kind: "file", ending: ".md" } },
  markdown: { folders: ["markdown"], extension: ".md", expect: { kind: "file", ending: ".expected.html" } },
  mdz: { folders: ["mdz"], extension: ".mdz", expect: { kind: "file", ending: ".expected.md" } },
  ipynb: { folders: ["ipynb"], extension: ".ipynb", expect: { kind: "file", ending: ".expected.html" } },
  lean: { folders: ["lean"], extension: ".lean", expect: SVG },
  yaml: { folders: ["yaml"], extension: ".yaml", expect: SVG },
};

/** The sample sources of one input type: the files of its folders that end with its extension and are not an expected file. */
function samplesOf(type: InputType): { folder: string; file: string }[] {
  const row = ROWS[type];
  const found: { folder: string; file: string }[] = [];
  for (const folder of row.folders) {
    for (const file of readdirSync(join(CORPUS, folder)).sort()) {
      if (file.endsWith(row.extension) && !file.endsWith(".expected.svg")) found.push({ folder, file });
    }
  }
  return found;
}

function hasExpectation(type: InputType, sample: { folder: string; file: string }): boolean {
  const rule = ROWS[type].expect;
  if (rule.kind === "file") {
    return existsSync(join(CORPUS, sample.folder, sample.file.slice(0, -ROWS[type].extension.length) + rule.ending));
  }
  const table = JSON.parse(readFileSync(join(CORPUS, sample.folder, rule.json), "utf8")) as Record<string, unknown>;
  return Object.hasOwn(table, sample.file);
}

describe("the corpus covers each pair of the table", () => {
  test("each input type has a row, and no row is for an unknown type", () => {
    expect(Object.keys(ROWS).sort()).toEqual([...INPUT_TYPES].sort());
  });

  for (const pair of PAIRS) {
    test(`${pair.type} to ${pair.format} has a sample with an approved output`, () => {
      const samples = samplesOf(pair.type);
      expect(samples.length).toBeGreaterThan(0);
      for (const sample of samples) {
        expect(`${sample.folder}/${sample.file}: ${hasExpectation(pair.type, sample)}`).toBe(`${sample.folder}/${sample.file}: true`);
      }
    });
  }

  test("a type that the browser stage draws for Mermaid has its own corpus folder with expected labels", () => {
    const sources = readdirSync(join(CORPUS, "mermaid-browser")).filter((f) => f.endsWith(".mmd"));
    const table = JSON.parse(readFileSync(join(CORPUS, "mermaid-browser", "expected.json"), "utf8")) as Record<string, unknown>;
    expect(sources.length).toBeGreaterThan(0);
    for (const file of sources) expect(Object.hasOwn(table, file)).toBe(true);
  });
});

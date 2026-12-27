// The json output of the molecule input types (the molecule schema of the structure output) and their check.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkSource, CHECKED_TYPES } from "../../src/check/stages.ts";
import { renderWithRegistry } from "../../src/core.ts";
import { check } from "../../src/index.ts";
import { moleculeStructure, render as renderJson } from "../../src/molecule/backend-json.ts";
import { readMolecule } from "../../src/molecule/index.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { PAIRS } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { STRUCTURE_SCHEMAS } from "../../src/structure/schemas.ts";
import type { MoleculeStructure } from "../../src/structure/types.ts";
import { type Schema, undeclaredFields, validate } from "../support/json-schema.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const DIR = fileURLToPath(new URL("../corpus/molecule/", import.meta.url));
const read = (file: string): string => readFileSync(join(DIR, file), "utf8");
const TYPES = ["xyz", "pdb", "cif"] as const;
type MoleculeType = (typeof TYPES)[number];
const typeOf = (file: string): MoleculeType => file.slice(file.lastIndexOf(".") + 1) as MoleculeType;
const job = (type: MoleculeType, source: string | Uint8Array, options: Record<string, unknown> = {}, settings = {}) => ({ type, format: "json" as const, source, options, settings: testSettings(settings) });
const schema = STRUCTURE_SCHEMAS.molecule as Schema;
const LIMITS = { maxMathChars: 20000, maxChemChars: 2000, maxCadNodes: 10000, maxCadFacets: 2000000 };

async function structure(type: MoleculeType, source: string): Promise<{ value: MoleculeStructure; warnings: string[]; text: string }> {
  const out = await renderJson(job(type, source));
  const text = new TextDecoder("utf-8", { fatal: true }).decode(out.bytes);
  expect(text.startsWith(`{\n  "schema": "molecule",\n  "version": 1,\n  "source": "${type}",\n`)).toBe(true);
  expect(text.endsWith("}\n")).toBe(true);
  const value = JSON.parse(text) as MoleculeStructure;
  expect(validate(schema, value)).toEqual([]);
  expect(undeclaredFields(schema, value)).toEqual([]);
  return { value, warnings: out.warnings ?? [], text };
}

describe("the tables of the json pairs", () => {
  test("each molecule type goes to json through the mesh stage, with no option", () => {
    for (const type of TYPES) {
      expect(PAIRS.filter((pair) => pair.type === type).map((pair) => pair.format)).toEqual(["html", "png", "webp", "jpeg", "glb", "json", "scng", "model"]);
      expect(PAIRS.find((pair) => pair.type === type && pair.format === "json")!.stage).toBe("mesh");
      expect(DEFAULT_REGISTRY[`${type}:json`]!.backend).toBe("mesh/molecule+structure");
      expect(OPTION_TABLE[`${type}:json`]).toEqual({});
    }
  });

  test("the schema file is the schema of the package", () => {
    const file = JSON.parse(readFileSync(join(import.meta.dir, "..", "..", "src", "structure", "schemas", "molecule.schema.json"), "utf8")) as Schema;
    expect(schema).toEqual(file);
    expect(Object.keys(STRUCTURE_SCHEMAS)).toContain("molecule");
    expect((file as { properties: { schema: { const: string }; source: { enum: string[] } } }).properties.schema.const).toBe("molecule");
    expect((file as { properties: { source: { enum: string[] } } }).properties.source.enum).toEqual(["xyz", "pdb", "cif"]);
  });
});

describe("the molecule schema", () => {
  test("water: the atoms, the computed bonds and the counts", async () => {
    const { value, warnings } = await structure("xyz", read("water.xyz"));
    expect(warnings).toEqual([]);
    expect(value).toEqual({
      schema: "molecule",
      version: 1,
      source: "xyz",
      title: "water",
      atoms: [
        { element: "O", position: [0, 0, 0.1173] },
        { element: "H", position: [0, 0.7572, -0.4692] },
        { element: "H", position: [0, -0.7572, -0.4692] },
      ],
      bonds: [[0, 1], [0, 2]],
      counts: { atoms: 3, bonds: 2, explicitBonds: 0, elements: { O: 1, H: 2 } },
    });
  });

  test("the peptide: the labels, the residues, the explicit bonds first and each atom of the source", async () => {
    const { value } = await structure("pdb", read("peptide.pdb"));
    expect(value.title).toBe("ALANYLGLYCINE WITH A ZINC ION AND A WATER MOLECULE, WRITTEN BY HAND FOR THE CORPUS");
    expect(value.atoms).toHaveLength(13);
    expect(value.atoms[0]).toEqual({ element: "N", position: [0, 0, 0], label: "N", residue: "ALA" });
    // The water molecule is in the output: the options of the drawing do not apply.
    expect(value.atoms[12]).toEqual({ element: "O", position: [9.9, 5.3, 0], label: "O", residue: "HOH" });
    expect(value.bonds.slice(0, 2)).toEqual([[10, 11], [11, 12]]);
    expect(value.bonds).toHaveLength(12);
    expect(value.counts).toEqual({ atoms: 13, bonds: 12, explicitBonds: 2, elements: { N: 2, H: 1, C: 5, O: 4, Zn: 1 } });
    expect("cell" in value).toBe(false);
  });

  test("sodium chloride: the cell with its vectors, and the warning of the reader", async () => {
    const { value, warnings } = await structure("cif", read("nacl.cif"));
    expect(value.cell).toEqual({ a: 5.6402, b: 5.6402, c: 5.6402, alpha: 90, beta: 90, gamma: 90, vectors: [[5.6402, 0, 0], [0, 5.6402, 0], [0, 0, 5.6402]] });
    expect(value.atoms).toEqual([
      { element: "Na", position: [0, 0, 0], label: "Na1" },
      { element: "Cl", position: [2.8201, 2.8201, 2.8201], label: "Cl1" },
    ]);
    expect(value.bonds).toEqual([]);
    expect(value.counts).toEqual({ atoms: 2, bonds: 0, explicitBonds: 0, elements: { Na: 1, Cl: 1 } });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("the engine applies no symmetry operation");
  });

  test("a source with no title has no title field", async () => {
    const { value } = await structure("xyz", "1\n\nXx 1 2 3\n");
    expect("title" in value).toBe(false);
    expect(value.counts.elements).toEqual({ Xx: 1 });
  });

  test("a bond pair has the smaller position first, and each position is an atom", async () => {
    for (const file of ["benzene.xyz", "peptide.pdb", "nacl-p1.cif", "monoclinic.cif"]) {
      const { value } = await structure(typeOf(file), read(file));
      expect(value.counts.atoms).toBe(value.atoms.length);
      expect(value.counts.bonds).toBe(value.bonds.length);
      expect(Object.values(value.counts.elements).reduce((sum, count) => sum + count, 0)).toBe(value.atoms.length);
      for (const [a, b] of value.bonds) {
        expect(a).toBeLessThan(b);
        expect(b).toBeLessThan(value.atoms.length);
      }
      expect(new Set(value.bonds.map(([a, b]) => `${a},${b}`)).size).toBe(value.bonds.length);
    }
  });

  test("the structure of a molecule is built from the reader result", () => {
    const molecule = readMolecule("xyz", read("methane.xyz"));
    const value = moleculeStructure(molecule);
    expect(value.bonds).toEqual([[0, 1], [0, 2], [0, 3], [0, 4]]);
    expect(value.counts.elements).toEqual({ C: 1, H: 4 });
    // The output shares no list with the reader result.
    value.bonds[0]![0] = 99;
    expect(moleculeStructure(molecule).bonds[0]).toEqual([0, 1]);
    const peptide = readMolecule("pdb", read("peptide.pdb"));
    moleculeStructure(peptide).bonds[0]![0] = 99;
    expect(peptide.explicitBonds[0]).toEqual([10, 11]);
    const crystal = readMolecule("cif", read("nacl.cif"));
    moleculeStructure(crystal).cell!.vectors[0][0] = 99;
    expect(crystal.cell!.vectors[0][0]).toBe(5.6402);
  });

  test("the title is data: markup and control characters stay in a JSON string", async () => {
    const title = '</script><script>alert(1)</script> "q" \\';
    const { value, text } = await structure("xyz", `1\n${title}\nH 0 0 0\n`);
    expect(value.title).toBe(title);
    expect(text).toContain('"title": "</script><script>alert(1)</script> \\"q\\" \\\\"');
  });
});

describe("the json backend", () => {
  test("the pair takes no option", async () => {
    for (const type of TYPES) {
      const err = await rejectionOf(renderJson(job(type, read("water.xyz"), { style: "stick" })));
      expect([err.code, err.message]).toEqual(["E_INPUT", `${type} to json takes no options; got style`]);
    }
  });

  test("a source of bytes rejects with E_INPUT", async () => {
    expect((await rejectionOf(renderJson(job("pdb", new Uint8Array([65]))))).message).toBe("pdb takes text, not bytes");
  });

  test("a source that rejects for glb rejects for json with the same error", async () => {
    const bad = JSON.parse(read("bad/expected.json")) as Record<string, { code: string; message: string; line?: number }>;
    expect(Object.keys(bad)).toHaveLength(57);
    for (const [file, fault] of Object.entries(bad)) {
      const err = await rejectionOf(renderJson(job(typeOf(file), read(`bad/${file}`))));
      expect({ file, code: err.code, message: err.message, ...(err.line === undefined ? {} : { line: err.line }) }).toEqual({ file, ...fault } as never);
    }
  });

  test("the output builds no mesh: a facet limit of 1 does not reject", async () => {
    const out = await renderJson(job("xyz", read("benzene.xyz"), {}, { maxCadFacets: 1 }));
    expect(JSON.parse(new TextDecoder().decode(out.bytes)).counts.atoms).toBe(12);
  });

  test("atoms that are too dense reject with E_LIMIT, as for the drawing", async () => {
    const lines = ["4000", "", ...Array.from({ length: 4000 }, () => "C 1 1 1")];
    expect((await rejectionOf(renderJson(job("xyz", lines.join("\n"))))).code).toBe("E_LIMIT");
  });

  test("an output over maxMemoryMb rejects with E_LIMIT", async () => {
    const lines = ["60000", "", ...Array.from({ length: 60000 }, (_, i) => `C ${(i % 40) * 3} ${(Math.floor(i / 40) % 40) * 3} ${Math.floor(i / 1600) * 3}`)];
    expect((await rejectionOf(renderJson(job("xyz", lines.join("\n"), {}, { maxMemoryMb: 1 })))).code).toBe("E_LIMIT");
  });

  test("the public render path gives the MIME type and the backend of the pair", async () => {
    for (const [type, file] of [["xyz", "water.xyz"], ["pdb", "peptide.pdb"], ["cif", "nacl.cif"]] as const) {
      const out = await renderWithRegistry({ type, source: read(file), format: "json" }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
      expect([out.mime, out.backend]).toEqual(["application/json", "mesh/molecule+structure"]);
      expect(JSON.parse(new TextDecoder().decode(out.bytes)).schema).toBe("molecule");
    }
    const err = await rejectionOf(renderWithRegistry({ type: "pdb", source: read("peptide.pdb"), format: "json", options: { water: true } }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS));
    expect(err.code).toBe("E_INPUT");
  }, 60000);
});

describe("the json corpus", () => {
  const sources = readdirSync(DIR).filter((file) => /\.(xyz|pdb|cif)$/.test(file)).sort();
  test("the corpus has 11 sources", () => {
    expect(sources).toHaveLength(11);
  });
  for (const file of sources) {
    test(`${file}: the json output is byte-exact with its expected json`, async () => {
      const { text } = await structure(typeOf(file), read(file));
      expect(text).toBe(read(file.replace(/\.(xyz|pdb|cif)$/, ".$1.expected.json")));
    });
  }
});

describe("the check of a molecule source", () => {
  test("the three types have a check", () => {
    for (const type of TYPES) expect(CHECKED_TYPES as readonly string[]).toContain(type);
  });

  test("a good source gives no diagnostic", async () => {
    expect(await checkSource("xyz", read("water.xyz"), LIMITS)).toEqual([]);
    expect(await checkSource("pdb", read("peptide.pdb"), LIMITS)).toEqual([]);
    expect(await checkSource("cif", read("nacl-p1.cif"), LIMITS)).toEqual([]);
  });

  test("the first fault of the reader, with its line", async () => {
    expect(await checkSource("xyz", "2\nc\nH 0 0 0\nH 0 x 0\nH y\n", LIMITS)).toEqual([{ code: "E_INPUT", severity: "error", message: 'line 4: the y value "x" is not a decimal number', line: 4 }]);
    expect(await checkSource("pdb", "REMARK\nATOM      1  N   ALA A   1       0.000\n", LIMITS)).toEqual([{ code: "E_INPUT", severity: "error", message: "line 2: an ATOM record needs 54 columns; the line has 38", line: 2 }]);
    expect(await checkSource("cif", "data_x\n_cell_length_a 'open\n", LIMITS)).toEqual([{ code: "E_INPUT", severity: "error", message: "line 2: a string in quotes has no end on its line", line: 2 }]);
  });

  test("a limit and an unsupported file give their codes", async () => {
    expect(await checkSource("xyz", "100001\n\nH 0 0 0\n", LIMITS)).toEqual([{ code: "E_LIMIT", limit: "unregistered", severity: "error", message: "line 1: the source has more than 100000 atoms", line: 1 }]);
    expect(await checkSource("cif", read("bad/mmcif.cif"), LIMITS)).toEqual([{ code: "E_UNSUPPORTED", severity: "error", message: "line 3: the tag _atom_site.group_pdb is mmCIF; the engine reads the core CIF dictionary only", line: 3 }]);
  });

  test("the warnings of the reader are W_STAGE diagnostics", async () => {
    expect(await checkSource("xyz", read("frames.xyz"), LIMITS)).toEqual([{ code: "W_STAGE", severity: "warning", message: "line 6: the source has text after the first frame; the engine reads the first frame only", line: 6 }]);
    expect((await checkSource("pdb", read("two-models.pdb"), LIMITS)).map((d) => d.code)).toEqual(["W_STAGE"]);
    expect((await checkSource("cif", read("diamond.cif"), LIMITS)).map((d) => [d.code, d.severity])).toEqual([["W_STAGE", "warning"], ["W_STAGE", "warning"]]);
  });

  test("the check builds no mesh and runs no bond search", async () => {
    // Atoms at one point reject in the bond search of a render. The check reads the source only.
    const dense = ["4000", "", ...Array.from({ length: 4000 }, () => "C 1 1 1")].join("\n");
    expect(await checkSource("xyz", dense, LIMITS)).toEqual([]);
    // A facet limit of 1 rejects each mesh. The check does not read the limit.
    expect(await checkSource("xyz", read("benzene.xyz"), { ...LIMITS, maxCadFacets: 1 })).toEqual([]);
    // A file with water only has no atom to draw by default. The check gives no fault of an option.
    expect(await checkSource("pdb", "HETATM    1  O   HOH A   1       0.000   0.000   0.000\n", LIMITS)).toEqual([]);
  });

  test("each bad source of the corpus gives one error diagnostic with its code, its message and its line", async () => {
    const bad = JSON.parse(read("bad/expected.json")) as Record<string, { code: string; message: string; line?: number }>;
    for (const [file, fault] of Object.entries(bad)) {
      expect({ file, out: await checkSource(typeOf(file), read(`bad/${file}`), LIMITS) }).toEqual({ file, out: [{ severity: "error", ...fault, ...(fault.code === "E_LIMIT" ? { limit: "unregistered" } : {}) }] as never });
    }
  });

  test("the public call check reads a molecule source through the worker", async () => {
    const out = await check({ type: "cif", source: "data_x\n_cell_length_a\n_cell_length_b 2\n" });
    expect(out.diagnostics).toEqual([{ code: "E_INPUT", severity: "error", message: "line 2: the tag _cell_length_a has no value", line: 2 }]);
    expect((await check({ type: "pdb", source: read("peptide.pdb") })).diagnostics).toEqual([]);
    expect((await check({ type: "xyz", source: "\ufeff" + read("frames.xyz") })).diagnostics.map((d) => d.code)).toEqual(["W_STAGE"]);
  }, 60000);
});

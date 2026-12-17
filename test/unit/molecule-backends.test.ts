// The molecule input types through the backends of the mesh stage and through the public render path.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderWithRegistry } from "../../src/core.ts";
import { render as renderGlb } from "../../src/mesh/backend-glb.ts";
import { render as renderHtml } from "../../src/mesh/backend-html.ts";
import { readGlb } from "../../src/mesh/read-glb.ts";
import { isMoleculeType, moleculeMeshes } from "../../src/molecule/render.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { PAIRS } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import type { InputType, OutputFormat } from "../../src/types.ts";
import { glbSummary } from "../support/mesh-summary.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const CORPUS = fileURLToPath(new URL("../corpus/molecule/", import.meta.url));
const read = (file: string): string => readFileSync(CORPUS + file, "utf8");
const request = (type: InputType, source: string | Uint8Array, format: OutputFormat, options: Record<string, unknown> = {}, settings = {}) => ({ type, format, source, options, settings: testSettings(settings) });
const render = (type: InputType, source: string, format: OutputFormat, options: Record<string, unknown> = {}, config = {}) =>
  renderWithRegistry({ type, source, format, options }, config, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);

/** The molecule input types that this test file knows. A new type adds its rows to each table below. */
const TYPES = ["xyz", "pdb", "cif"] as const;
const DRAWING_OPTIONS: Record<(typeof TYPES)[number], string[]> = { xyz: ["style", "hydrogens"], pdb: ["style", "hydrogens", "water"], cif: ["style", "hydrogens"] };
const SAMPLE: Record<(typeof TYPES)[number], string> = { xyz: "water.xyz", pdb: "peptide.pdb", cif: "nacl-p1.cif" };

describe("the tables of the molecule input types", () => {
  test("each type goes to html, png, webp, jpeg and glb through the mesh stage and the browser stage", () => {
    for (const type of TYPES) {
      expect(isMoleculeType(type)).toBe(true);
      const pairs = PAIRS.filter((pair) => pair.type === type).map((pair) => `${pair.format}:${pair.stage}`);
      expect(pairs).toHaveLength(6);
      expect(pairs.slice(0, 5)).toEqual(["html:mesh", "png:browser", "webp:browser", "jpeg:browser", "glb:mesh"]);
      expect(DEFAULT_REGISTRY[`${type}:glb`]!.backend).toBe("mesh/molecule+glb");
      expect(DEFAULT_REGISTRY[`${type}:html`]!.backend).toBe("mesh/molecule+viewer");
      for (const format of ["png", "webp", "jpeg"]) expect(DEFAULT_REGISTRY[`${type}:${format}`]!.backend).toBe("mesh/molecule+viewer+browser/chromium");
      expect(Object.keys(OPTION_TABLE[`${type}:glb`])).toEqual(DRAWING_OPTIONS[type]);
      expect(Object.keys(OPTION_TABLE[`${type}:html`])).toEqual(DRAWING_OPTIONS[type]);
      expect(Object.keys(OPTION_TABLE[`${type}:png`])).toEqual(["width", "height", "scale", ...DRAWING_OPTIONS[type]]);
      expect(Object.keys(OPTION_TABLE[`${type}:webp`])).toEqual(["width", "height", "scale", "quality", ...DRAWING_OPTIONS[type]]);
      expect(Object.keys(OPTION_TABLE[`${type}:jpeg`])).toEqual(["width", "height", "scale", "quality", ...DRAWING_OPTIONS[type]]);
    }
    expect(isMoleculeType("stl")).toBe(false);
    expect(isMoleculeType("mol")).toBe(false);
  });

  test("no molecule type has a drawing, an STL, a DXF, a 3MF or a USD output", () => {
    for (const type of ["xyz", "pdb", "cif"]) {
      for (const format of ["svg", "pdf", "stl", "dxf", "3mf", "usda", "usdz", "md"] as const) expect(PAIRS.some((pair) => pair.type === type && pair.format === format)).toBe(false);
    }
  });
});

describe("xyz to glb", () => {
  test("water gives one mesh with the title as its name and one material for each element", async () => {
    const out = await renderGlb(request("xyz", read("water.xyz"), "glb"));
    expect(out.warnings).toBeUndefined();
    const [mesh] = readGlb(out.bytes, 2_000_000);
    expect(mesh!.name).toBe("water");
    expect(mesh!.indices.length / 3).toBe(3 * 320 + 4 * 32);
    expect(mesh!.faces.map((face) => [face.name, face.color])).toEqual([["O", [1, expect.closeTo(0x0d / 255, 6), expect.closeTo(0x0d / 255, 6)]], ["H", [1, 1, 1]]]);
    expect(glbSummary(out.bytes)).toEqual({ materials: 2, primitives: 2, triangles: 1088, min: [-0.38, -1.032, -0.744], max: [0.38, 1.032, 0.497] });
  });

  test("the options style and hydrogens change the mesh", async () => {
    const triangles = async (options: Record<string, unknown>) => glbSummary((await renderGlb(request("xyz", read("water.xyz"), "glb", options))).bytes).triangles;
    expect(await triangles({ style: "spacefill" })).toBe(960);
    expect(await triangles({ style: "stick" })).toBe(1088);
    expect(await triangles({ hydrogens: false })).toBe(320);
    expect(await triangles({ style: "ball-stick", hydrogens: true })).toBe(1088);
  });

  test("the warnings of the reader and of the builder reach the result, the reader first", async () => {
    const lines = ["2002", "a long chain", ...Array.from({ length: 2001 }, (_, i) => `C ${i * 1.5} 0 0`), "Xx 0 5 0", "more"];
    const out = await renderGlb(request("xyz", lines.join("\n"), "glb"));
    expect(out.warnings).toEqual([
      "the element table has no symbol Xx; the atom draws with a default radius and colour",
      "line 2005: the source has text after the first frame; the engine reads the first frame only",
      "the source has 2002 atoms to draw, more than 2000; the style is stick. Set the option style to select another style",
    ]);
  });

  test("a title with markup and quotes is the mesh name as data, and the glb reads back", async () => {
    const title = '</script><script>alert(1)</script> "q" \\ \u2028 <!--';
    const out = await renderGlb(request("xyz", `1\n${title}\nH 0 0 0\n`, "glb"));
    expect(readGlb(out.bytes, 1000)[0]!.name).toBe(title);
  });

  test("the facet limit: a coarse mesh under a small limit, and E_LIMIT under the coarsest mesh", async () => {
    const coarse = await renderGlb(request("xyz", read("water.xyz"), "glb", {}, { maxCadFacets: 100 }));
    expect(glbSummary(coarse.bytes).triangles).toBe(48);
    const err = await rejectionOf(renderGlb(request("xyz", read("water.xyz"), "glb", {}, { maxCadFacets: 47 })));
    expect([err.code, err.message]).toEqual(["E_LIMIT", "the molecule mesh needs 48 triangles at the coarsest detail; the limit maxCadFacets is 47"]);
  });

  test("a source of bytes and a bad option reject with E_INPUT, and the option is checked before the source", async () => {
    expect((await rejectionOf(renderGlb(request("xyz", new Uint8Array([51]), "glb")))).message).toBe("xyz takes text, not bytes");
    expect((await rejectionOf(renderGlb(request("xyz", "bad", "glb", { style: "ribbon" })))).message).toBe("option style must be ball-stick, spacefill or stick");
    expect((await rejectionOf(renderGlb(request("xyz", read("water.xyz"), "glb", { linearUnit: "inch" })))).message).toBe("xyz takes no option linearUnit");
    expect(() => moleculeMeshes(request("xyz", "bad", "glb"))).toThrow("line 1: the atom count \"bad\" is not an integer");
  });

  test("spacefill runs no bond search: atoms at one point draw", async () => {
    const lines = ["4000", "", ...Array.from({ length: 4000 }, () => "C 1 1 1")];
    expect((await rejectionOf(renderGlb(request("xyz", lines.join("\n"), "glb")))).code).toBe("E_LIMIT");
    const out = await renderGlb(request("xyz", lines.join("\n"), "glb", { style: "spacefill" }));
    expect(glbSummary(out.bytes).triangles).toBe(4000 * 80);
  });
});

describe("pdb to glb", () => {
  const triangles = async (options: Record<string, unknown>) => glbSummary((await renderGlb(request("pdb", read("peptide.pdb"), "glb", options))).bytes).triangles;

  test("the peptide draws with its explicit bonds and its computed bonds, and the water is hidden", async () => {
    const out = await renderGlb(request("pdb", read("peptide.pdb"), "glb"));
    expect(out.warnings).toBeUndefined();
    const [mesh] = readGlb(out.bytes, 2_000_000);
    expect(mesh!.name).toBe("ALANYLGLYCINE WITH A ZINC ION AND A WATER MOLECULE, WRITTEN BY HAND FOR THE CORPUS");
    expect(mesh!.faces.map((face) => face.name)).toEqual(["N", "H", "C", "O", "Zn"]);
    // 12 atoms and 11 bonds: 10 computed bonds and the explicit bond of the zinc ion to the peptide.
    expect(mesh!.indices.length / 3).toBe(12 * 320 + 22 * 32);
  });

  test("the option water shows the water molecule and its explicit bond", async () => {
    expect(await triangles({ water: true })).toBe(13 * 320 + 24 * 32);
    expect(await triangles({ water: false })).toBe(12 * 320 + 22 * 32);
  });

  test("the option hydrogens hides the hydrogen atom and its bond", async () => {
    expect(await triangles({ hydrogens: false })).toBe(11 * 320 + 20 * 32);
    expect(await triangles({ hydrogens: false, water: true, style: "spacefill" })).toBe(12 * 320);
  });

  test("a large structure draws as stick with one warning, and a given style is kept", async () => {
    const line = (i: number): string => `ATOM  ${String(i + 1).padStart(5)}  CA  GLY A   1    ${(i % 100 * 1.5).toFixed(3).padStart(8)}${(Math.floor(i / 100) * 1.5).toFixed(3).padStart(8)}   0.000`;
    const source = Array.from({ length: 2500 }, (_, i) => line(i)).join("\n");
    const out = await renderGlb(request("pdb", source, "glb"));
    expect(out.warnings).toEqual(["the source has 2500 atoms to draw, more than 2000; the style is stick. Set the option style to select another style"]);
    // A grid of 100 by 25 atoms has 99 * 25 + 100 * 24 bonds. The level of detail is 1: 80 and 16 triangles.
    expect(glbSummary(out.bytes).triangles).toBe(2500 * 80 + 2 * 4875 * 16);
    const given = await renderGlb(request("pdb", source, "glb", { style: "spacefill" }));
    expect(given.warnings).toBeUndefined();
    expect(glbSummary(given.bytes).triangles).toBe(2500 * 80);
  });

  test("a file with water only rejects with E_INPUT, and the option water draws it", async () => {
    const source = "HETATM    1  O   HOH A   1       0.000   0.000   0.000\n";
    expect((await rejectionOf(renderGlb(request("pdb", source, "glb")))).message).toBe("the pdb source has no atom to draw with these options");
    expect(glbSummary((await renderGlb(request("pdb", source, "glb", { water: true }))).bytes).triangles).toBe(320);
  });

  test("the public render path takes water for pdb and rejects it for xyz", async () => {
    expect(glbSummary((await render("pdb", read("peptide.pdb"), "glb", { water: true })).bytes).triangles).toBe(13 * 320 + 24 * 32);
    const err = await rejectionOf(render("xyz", read("water.xyz"), "glb", { water: true }));
    expect(err.code).toBe("E_INPUT");
  }, 60000);
});

describe("cif to glb", () => {
  test("sodium chloride draws its atoms, its bonds and the 12 edges of the cell", async () => {
    const out = await renderGlb(request("cif", read("nacl-p1.cif"), "glb"));
    expect(out.warnings).toBeUndefined();
    const [mesh] = readGlb(out.bytes, 2_000_000);
    expect(mesh!.name).toBe("NaCl_full_cell");
    expect(mesh!.faces.map((face) => face.name)).toEqual(["Na", "Cl", "cell"]);
    expect(mesh!.indices.length / 3).toBe(8 * 320 + 24 * 32 + 12 * 32);
    const cell = mesh!.faces[2]!;
    expect(cell.last - cell.first + 1).toBe(12 * 32);
    expect(cell.color).toEqual([expect.closeTo(0.35, 6), expect.closeTo(0.35, 6), expect.closeTo(0.35, 6)]);
  });

  test("the listed atoms only are drawn, with the warning that no symmetry operation is applied", async () => {
    const out = await renderGlb(request("cif", read("nacl.cif"), "glb"));
    expect(out.warnings).toEqual(["the file has a space group other than P 1 or a list of symmetry operations; the engine applies no symmetry operation and draws only the atoms that the file lists"]);
    expect(glbSummary(out.bytes).triangles).toBe(2 * 320 + 12 * 32);
  });

  test("spacefill keeps the cell edges, and Cartesian positions with no cell have no edges", async () => {
    expect(glbSummary((await renderGlb(request("cif", read("nacl-p1.cif"), "glb", { style: "spacefill" }))).bytes).triangles).toBe(8 * 320 + 12 * 32);
    expect(glbSummary((await renderGlb(request("cif", read("cartesian.cif"), "glb"))).bytes).triangles).toBe(3 * 320 + 4 * 32);
  });

  test("mmCIF rejects with E_UNSUPPORTED through the backend", async () => {
    const err = await rejectionOf(renderGlb(request("cif", read("bad/mmcif.cif"), "glb")));
    expect([err.code, err.line]).toEqual(["E_UNSUPPORTED", 3]);
  });
});

describe("xyz to html", () => {
  test("the page is the viewer page of the mesh stage, with a fixed title and the glb inside", async () => {
    const title = '</script><script>alert(1)</script><title>x';
    const out = await renderHtml(request("xyz", `1\n${title}\nXx 0 0 0\n`, "html"));
    const html = new TextDecoder().decode(out.bytes);
    expect(html).toContain("<title>xyz model</title>");
    expect(html).not.toContain("alert(1)");
    expect(html.split("<script").length).toBe(new TextDecoder().decode((await renderHtml(request("xyz", read("water.xyz"), "html"))).bytes).split("<script").length);
    expect(out.warnings).toEqual(["the element table has no symbol Xx; the atom draws with a default radius and colour"]);
  });
});

describe("the public render path", () => {
  for (const type of TYPES) {
    test(`${type} to glb and to html give the MIME type and the backend of the pair`, async () => {
      const glb = await render(type, read(SAMPLE[type]), "glb", { style: "stick" });
      expect([glb.mime, glb.backend]).toEqual(["model/gltf-binary", "mesh/molecule+glb"]);
      expect(glbSummary(glb.bytes).triangles).toBeGreaterThan(0);
      const html = await render(type, read(SAMPLE[type]), "html");
      expect([html.mime, html.backend]).toEqual(["text/html; charset=utf-8", "mesh/molecule+viewer"]);
    }, 60000);

    test(`${type}: a bad option rejects with E_INPUT before the worker starts`, async () => {
      expect((await rejectionOf(render(type, read(SAMPLE[type]), "glb", { style: "ribbon" }))).code).toBe("E_INPUT");
      expect((await rejectionOf(render(type, read(SAMPLE[type]), "glb", { hydrogens: 1 }))).code).toBe("E_INPUT");
      expect((await rejectionOf(render(type, read(SAMPLE[type]), "html", { scale: 2 }))).code).toBe("E_INPUT");
      expect((await rejectionOf(render(type, new Uint8Array([1]) as never, "glb"))).code).toBe("E_INPUT");
      expect((await rejectionOf(render(type, read(SAMPLE[type]), "stl" as never))).code).toBe("E_UNSUPPORTED");
    });
  }

  test("a leading byte order mark is removed before the reader", async () => {
    const out = await render("xyz", "\ufeff" + read("water.xyz"), "glb");
    expect(glbSummary(out.bytes).triangles).toBe(1088);
  }, 60000);
});

describe("the molecule corpus", () => {
  const expected = JSON.parse(read("expected.json")) as Record<string, { glb: unknown; warnings: string[] }>;
  const bad = JSON.parse(read("bad/expected.json")) as Record<string, { code: string; message: string; line?: number }>;
  const typeOf = (file: string) => file.slice(file.lastIndexOf(".") + 1) as InputType;

  test("each source of the corpus has an approved entry", () => {
    const sources = readdirSync(CORPUS).filter((name) => isMoleculeType(typeOf(name))).sort();
    expect(sources).toEqual(Object.keys(expected).sort());
    expect(sources.length).toBeGreaterThanOrEqual(4);
  });

  for (const name of Object.keys(expected)) {
    test(`${name}: the glb has the approved counts and bounds, and the approved warnings`, async () => {
      const out = await renderGlb(request(typeOf(name), read(name), "glb"));
      expect({ glb: glbSummary(out.bytes), warnings: out.warnings ?? [] }).toEqual(expected[name] as never);
    });
  }

  for (const name of Object.keys(bad)) {
    test(`bad/${name}: the glb backend rejects with the approved code, message and line`, async () => {
      const err = await rejectionOf(renderGlb(request(typeOf(name), read(`bad/${name}`), "glb")));
      expect({ code: err.code, message: err.message, ...(err.line === undefined ? {} : { line: err.line }) }).toEqual(bad[name] as never);
    });
  }
});

// One leading byte order mark (U+FEFF) of a text source is not part of the source. render removes it in one place,
// before the size check and before the stage, for each text input type. The echo backend shows what the stage gets.
import { describe, expect, test } from "bun:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { renderWithRegistry } from "../../src/core.ts";
import type { Registry } from "../../src/registry.ts";
import { BINARY_INPUT_TYPES, INPUT_TYPES, type InputType, type OutputFormat } from "../../src/types.ts";
import { rejectionOf } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS, renderIsolated } from "../support/test-registry.ts";

const BOM = String.fromCharCode(0xfeff);
const ECHO_URL = pathToFileURL(fileURLToPath(new URL("../support/stubs/stub-echo.ts", import.meta.url))).href;

/** One output format of each input type that needs no browser. */
const FORMAT: Record<InputType, OutputFormat> = {
  dot: "svg",
  mermaid: "svg",
  math: "svg",
  tikz: "svg",
  plot: "svg",
  csv: "svg",
  tsv: "svg",
  jcamp: "svg",
  smiles: "svg",
  mol: "svg",
  sdf: "svg",
  sysml: "svg",
  wavedrom: "svg",
  vcd: "svg",
  bpmn: "svg",
  scxml: "svg",
  cmmn: "svg",
  modelica: "svg",
  touchstone: "svg",
  newick: "svg",
  dmn: "svg",
  mathml: "svg",
  graphml: "svg",
  gexf: "svg",
  geojson: "svg",
  wkt: "svg",
  gpx: "svg",
  dxf: "svg",
  step: "glb",
  iges: "glb",
  brep: "glb",
  stl: "glb",
  glb: "stl",
  obj: "glb",
  "3mf": "glb",
  ply: "glb",
  usda: "glb",
  usdc: "glb",
  usdz: "glb",
  fits: "json",
  cdf: "json",
  las: "json",
  dicom: "json",
  netcdf: "json",
  hdf5: "json",
  netcdf4: "json",
  cad: "glb",
  xyz: "glb",
  pdb: "glb",
  cif: "glb",
  html: "md",
  markdown: "html",
  mdz: "html",
  ipynb: "html",
  lean: "json",
  yaml: "json",
};

const TEXT_TYPES = INPUT_TYPES.filter((t) => !(BINARY_INPUT_TYPES as readonly string[]).includes(t));

/** A registry in which each pair of FORMAT is the echo backend. */
const ECHO_REGISTRY: Registry = Object.fromEntries(
  INPUT_TYPES.map((type) => [`${type}:${FORMAT[type]}`, { backend: "test/echo", moduleUrl: ECHO_URL }]),
);

const echo = async (type: InputType, source: string | Uint8Array, config = {}): Promise<Uint8Array> =>
  (await renderWithRegistry({ type, format: FORMAT[type], source }, config, ECHO_REGISTRY, ISOLATED_CONFIG_DEPS)).bytes;

describe("the byte order mark of a text source", () => {
  test("the table covers every text input type", () => {
    expect(TEXT_TYPES).toEqual(["dot", "mermaid", "math", "tikz", "plot", "csv", "tsv", "jcamp", "smiles", "mol", "sdf", "sysml", "wavedrom", "vcd", "bpmn", "scxml", "cmmn", "modelica", "touchstone", "newick", "dmn", "mathml", "graphml", "gexf", "geojson", "wkt", "gpx", "dxf", "obj", "usda", "cad", "xyz", "pdb", "cif", "html", "markdown", "ipynb", "lean", "yaml"]);
  });

  for (const type of TEXT_TYPES) {
    test(`${type}: one leading mark is removed before the stage reads the source`, async () => {
      expect(new TextDecoder("utf-8", { ignoreBOM: true }).decode(await echo(type, BOM + "abc"))).toBe("abc");
    });

    test(`${type}: a source with no mark is unchanged`, async () => {
      expect(new TextDecoder().decode(await echo(type, "abc"))).toBe("abc");
    });

    test(`${type}: a second mark and a mark that is not first stay in the source`, async () => {
      const text = (bytes: Uint8Array) => new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
      expect(text(await echo(type, BOM + BOM + "abc"))).toBe(BOM + "abc");
      expect(text(await echo(type, "a" + BOM + "bc"))).toBe("a" + BOM + "bc");
    });
  }

  test("an empty source and a source of one mark both reach the stage as an empty source", async () => {
    expect((await echo("dot", "")).byteLength).toBe(0);
    expect((await echo("dot", BOM)).byteLength).toBe(0);
  });

  test("the mark does not count in the size limit", async () => {
    // The source has 10 bytes. With the mark it has 13 bytes, over the limit of 10.
    expect(new TextDecoder().decode(await echo("dot", BOM + "0123456789", { maxSourceBytes: 10 }))).toBe("0123456789");
    const err = await rejectionOf(echo("dot", BOM + "01234567890", { maxSourceBytes: 10 }));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toBe("source is 11 bytes; the limit is 10");
  });

  test("the bytes of step, iges and brep reach the stage unchanged, also when they start with the three bytes of a mark", async () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, 0x41]);
    for (const type of ["step", "iges", "brep"] as const) expect(await echo(type, bytes)).toEqual(bytes);
  });

  test("a CAD document with a mark renders to the bytes of the same document with no mark", async () => {
    const source = JSON.stringify({ version: 1, model: { type: "cube", size: 1 } });
    const plain = await renderIsolated({ type: "cad", format: "stl", source });
    const marked = await renderIsolated({ type: "cad", format: "stl", source: BOM + source });
    expect(marked.bytes).toEqual(plain.bytes);
  });

  test("an html source with a mark renders to the bytes of the same source with no mark", async () => {
    const source = "<h1>Title</h1><p>text</p>";
    const plain = await renderIsolated({ type: "html", format: "md", source });
    const marked = await renderIsolated({ type: "html", format: "md", source: BOM + source });
    expect(new TextDecoder().decode(marked.bytes)).toBe(new TextDecoder().decode(plain.bytes));
  });

  test("a dot source with a mark renders to the bytes of the same source with no mark", async () => {
    const source = "digraph { a -> b }";
    const plain = await renderIsolated({ type: "dot", format: "svg", source });
    const marked = await renderIsolated({ type: "dot", format: "svg", source: BOM + source });
    expect(new TextDecoder().decode(marked.bytes)).toBe(new TextDecoder().decode(plain.bytes));
  }, 60000);
});

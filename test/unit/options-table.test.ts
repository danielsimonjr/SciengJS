import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";
import { checkOptions, OPTION_TABLE, type OptionSpec } from "../../src/options.ts";
import { PAIRS } from "../../src/pairs.ts";
import { INPUT_TYPES } from "../../src/types.ts";
import { describeNumber, inRange } from "../../src/range.ts";
import { OPTION_BLOCK_END, OPTION_BLOCK_START, optionMarkdown } from "../../tools/options-readme.ts";
import { rejection } from "../support/rejections.ts";

const SIZE = ["height", "scale", "width"];
const MESH = ["linearUnit"];
const SYSML = ["lenient", "root", "view"];
const NETWORK = ["label", "layout", "rankdir"];
const MODELICA = ["class", "layout", "view"];
const TABLE = ["header", "title", "type", "x", "y"];
const TOUCHSTONE = ["params", "ports", "title", "view"];
const CDF = ["time", "title", "x", "y"];
const VCD = ["from", "signals", "step", "to"];
const FITS = ["hdu", "max", "min", "percentile", "plane", "stretch"];
const GEOJSON = ["graticule", "height", "label", "projection", "scaleBar", "width"];

/**
 * Every option that a reader in src/ takes, for each pair. The list is written by hand from the readers of the stages
 * (graph, math, mermaid, plot, sysml, tex, mesh, browser and html), so a change of the table that drops a working
 * option, or adds one that no reader takes, fails here.
 */
const READ_IN_SRC: Record<string, readonly string[]> = {
  "dot:svg": [],
  "dot:png": ["scale"],
  "dot:webp": ["scale", "quality"],
  "dot:jpeg": ["scale", "quality"],
  "dot:pdf": [],
  "dot:json": [],
  "mermaid:svg": ["lenient"],
  "mermaid:png": ["lenient", "scale"],
  "mermaid:webp": ["lenient", "scale", "quality"],
  "mermaid:jpeg": ["lenient", "scale", "quality"],
  "mermaid:pdf": ["lenient"],
  "mermaid:json": ["lenient"],
  "math:svg": [],
  "math:png": ["scale"],
  "math:webp": ["scale", "quality"],
  "math:jpeg": ["scale", "quality"],
  "math:pdf": [],
  "math:mathml": [],
  "tikz:svg": ["margin"],
  "tikz:png": ["margin", "scale"],
  "tikz:webp": ["margin", "scale", "quality"],
  "tikz:jpeg": ["margin", "scale", "quality"],
  "tikz:pdf": ["margin"],
  "plot:svg": ["lenient"],
  "plot:png": ["lenient", "scale"],
  "plot:webp": ["lenient", "scale", "quality"],
  "plot:jpeg": ["lenient", "scale", "quality"],
  "plot:pdf": ["lenient"],
  "plot:html": ["lenient"],
  "plot:json": ["lenient"],
  "csv:svg": TABLE,
  "csv:png": [...TABLE, "scale"],
  "csv:webp": [...TABLE, "scale", "quality"],
  "csv:jpeg": [...TABLE, "scale", "quality"],
  "csv:pdf": TABLE,
  "csv:html": TABLE,
  "csv:json": TABLE,
  "tsv:svg": TABLE,
  "tsv:png": [...TABLE, "scale"],
  "tsv:webp": [...TABLE, "scale", "quality"],
  "tsv:jpeg": [...TABLE, "scale", "quality"],
  "tsv:pdf": TABLE,
  "tsv:html": TABLE,
  "tsv:json": TABLE,
  "jcamp:svg": [],
  "jcamp:png": ["scale"],
  "jcamp:webp": ["scale", "quality"],
  "jcamp:jpeg": ["scale", "quality"],
  "jcamp:pdf": [],
  "jcamp:html": [],
  "jcamp:json": [],
  "smiles:svg": [],
  "smiles:png": ["scale"],
  "smiles:webp": ["scale", "quality"],
  "smiles:jpeg": ["scale", "quality"],
  "smiles:pdf": [],
  "mol:svg": [],
  "mol:png": ["scale"],
  "mol:webp": ["scale", "quality"],
  "mol:jpeg": ["scale", "quality"],
  "mol:pdf": [],
  "sdf:svg": ["record", "columns", "label"],
  "sdf:png": ["record", "columns", "label", "scale"],
  "sdf:webp": ["record", "columns", "label", "scale", "quality"],
  "sdf:jpeg": ["record", "columns", "label", "scale", "quality"],
  "sdf:pdf": ["record", "columns", "label"],
  "sdf:json": [],
  "sysml:svg": SYSML,
  "sysml:png": [...SYSML, "scale"],
  "sysml:webp": [...SYSML, "scale", "quality"],
  "sysml:jpeg": [...SYSML, "scale", "quality"],
  "sysml:pdf": SYSML,
  "sysml:json": SYSML,
  "wavedrom:svg": [],
  "wavedrom:png": ["scale"],
  "wavedrom:webp": ["scale", "quality"],
  "wavedrom:jpeg": ["scale", "quality"],
  "wavedrom:pdf": [],
  "vcd:svg": VCD,
  "vcd:png": [...VCD, "scale"],
  "vcd:webp": [...VCD, "scale", "quality"],
  "vcd:jpeg": [...VCD, "scale", "quality"],
  "vcd:pdf": VCD,
  "vcd:json": VCD,
  "bpmn:svg": [],
  "bpmn:png": ["scale"],
  "bpmn:webp": ["scale", "quality"],
  "bpmn:jpeg": ["scale", "quality"],
  "bpmn:pdf": [],
  "scxml:svg": [],
  "scxml:png": ["scale"],
  "scxml:webp": ["scale", "quality"],
  "scxml:jpeg": ["scale", "quality"],
  "scxml:pdf": [],
  "scxml:json": [],
  "cmmn:svg": [],
  "cmmn:png": ["scale"],
  "cmmn:webp": ["scale", "quality"],
  "cmmn:jpeg": ["scale", "quality"],
  "cmmn:pdf": [],
  "cmmn:json": [],
  "modelica:svg": MODELICA,
  "modelica:png": [...MODELICA, "scale"],
  "modelica:webp": [...MODELICA, "scale", "quality"],
  "modelica:jpeg": [...MODELICA, "scale", "quality"],
  "modelica:pdf": MODELICA,
  "modelica:json": MODELICA,
  "touchstone:svg": TOUCHSTONE,
  "touchstone:png": [...TOUCHSTONE, "scale"],
  "touchstone:webp": [...TOUCHSTONE, "scale", "quality"],
  "touchstone:jpeg": [...TOUCHSTONE, "scale", "quality"],
  "touchstone:pdf": TOUCHSTONE,
  "touchstone:html": TOUCHSTONE,
  "touchstone:json": TOUCHSTONE,
  "newick:svg": ["layout"],
  "newick:png": ["layout", "scale"],
  "newick:webp": ["layout", "scale", "quality"],
  "newick:jpeg": ["layout", "scale", "quality"],
  "newick:pdf": ["layout"],
  "newick:json": [],
  "dmn:svg": ["decision", "view"],
  "dmn:png": ["decision", "view", "scale"],
  "dmn:webp": ["decision", "view", "scale", "quality"],
  "dmn:jpeg": ["decision", "view", "scale", "quality"],
  "dmn:pdf": ["decision", "view"],
  "dmn:json": ["decision"],
  "dmn:md": ["decision"],
  "dmn:mdz": ["decision"],
  "mathml:svg": [],
  "mathml:png": ["scale"],
  "mathml:webp": ["scale", "quality"],
  "mathml:jpeg": ["scale", "quality"],
  "mathml:pdf": [],
  "graphml:svg": NETWORK,
  "graphml:png": [...NETWORK, "scale"],
  "graphml:webp": [...NETWORK, "scale", "quality"],
  "graphml:jpeg": [...NETWORK, "scale", "quality"],
  "graphml:pdf": NETWORK,
  "graphml:json": ["label"],
  "gexf:svg": NETWORK,
  "gexf:png": [...NETWORK, "scale"],
  "gexf:webp": [...NETWORK, "scale", "quality"],
  "gexf:jpeg": [...NETWORK, "scale", "quality"],
  "gexf:pdf": NETWORK,
  "gexf:json": ["label"],
  "geojson:svg": GEOJSON,
  "geojson:png": [...GEOJSON, "scale"],
  "geojson:webp": [...GEOJSON, "scale", "quality"],
  "geojson:jpeg": [...GEOJSON, "scale", "quality"],
  "geojson:pdf": GEOJSON,
  "geojson:json": ["projection"],
  "wkt:svg": GEOJSON,
  "wkt:png": [...GEOJSON, "scale"],
  "wkt:webp": [...GEOJSON, "scale", "quality"],
  "wkt:jpeg": [...GEOJSON, "scale", "quality"],
  "wkt:pdf": GEOJSON,
  "wkt:json": ["projection"],
  "gpx:svg": GEOJSON,
  "gpx:png": [...GEOJSON, "scale"],
  "gpx:webp": [...GEOJSON, "scale", "quality"],
  "gpx:jpeg": [...GEOJSON, "scale", "quality"],
  "gpx:pdf": GEOJSON,
  "gpx:json": ["projection"],
  "dxf:svg": ["width", "height", "layers"],
  "dxf:png": ["width", "height", "layers", "scale"],
  "dxf:webp": ["width", "height", "layers", "scale", "quality"],
  "dxf:jpeg": ["width", "height", "layers", "scale", "quality"],
  "dxf:pdf": ["width", "height", "layers"],
  "dxf:json": [],
  "step:html": MESH,
  "step:png": [...SIZE, ...MESH],
  "step:webp": [...SIZE, ...MESH, "quality"],
  "step:jpeg": [...SIZE, ...MESH, "quality"],
  "step:glb": MESH,
  "step:usda": MESH,
  "step:usdz": [...MESH, "upAxis"],
  "step:u3d": MESH,
  "step:pdf3d": [...MESH, "modelFormat"],
  "step:prc": MESH,
  "step:dxf": ["z"],
  "step:svg": ["title"],
  "step:pdf": ["title"],
  "iges:html": MESH,
  "iges:png": [...SIZE, ...MESH],
  "iges:webp": [...SIZE, ...MESH, "quality"],
  "iges:jpeg": [...SIZE, ...MESH, "quality"],
  "iges:glb": MESH,
  "iges:usda": MESH,
  "iges:usdz": [...MESH, "upAxis"],
  "iges:u3d": MESH,
  "iges:pdf3d": [...MESH, "modelFormat"],
  "iges:prc": MESH,
  "iges:dxf": ["z"],
  "iges:svg": ["title"],
  "iges:pdf": ["title"],
  "brep:html": [],
  "brep:png": SIZE,
  "brep:webp": [...SIZE, "quality"],
  "brep:jpeg": [...SIZE, "quality"],
  "brep:glb": [],
  "brep:usda": [],
  "brep:usdz": ["upAxis"],
  "brep:u3d": [],
  "brep:pdf3d": ["modelFormat"],
  "brep:prc": [],
  "brep:dxf": ["z"],
  "brep:svg": ["title"],
  "brep:pdf": ["title"],
  "xyz:html": ["style", "hydrogens"],
  "xyz:png": [...SIZE, "style", "hydrogens"],
  "xyz:webp": [...SIZE, "quality", "style", "hydrogens"],
  "xyz:jpeg": [...SIZE, "quality", "style", "hydrogens"],
  "xyz:glb": ["style", "hydrogens"],
  "pdb:html": ["style", "hydrogens", "water"],
  "pdb:png": [...SIZE, "style", "hydrogens", "water"],
  "pdb:webp": [...SIZE, "quality", "style", "hydrogens", "water"],
  "pdb:jpeg": [...SIZE, "quality", "style", "hydrogens", "water"],
  "pdb:glb": ["style", "hydrogens", "water"],
  "cif:html": ["style", "hydrogens"],
  "cif:png": [...SIZE, "style", "hydrogens"],
  "cif:webp": [...SIZE, "quality", "style", "hydrogens"],
  "cif:jpeg": [...SIZE, "quality", "style", "hydrogens"],
  "cif:glb": ["style", "hydrogens"],
  "xyz:json": [],
  "pdb:json": [],
  "cif:json": [],
  "stl:html": [],
  "stl:png": SIZE,
  "stl:webp": [...SIZE, "quality"],
  "stl:jpeg": [...SIZE, "quality"],
  "stl:glb": [],
  "stl:usda": [],
  "stl:usdz": ["upAxis"],
  "stl:u3d": [],
  "stl:pdf3d": ["modelFormat"],
  "stl:prc": [],
  "stl:dxf": ["z"],
  "glb:html": [],
  "glb:png": SIZE,
  "glb:webp": [...SIZE, "quality"],
  "glb:jpeg": [...SIZE, "quality"],
  "glb:stl": [],
  "glb:usda": [],
  "glb:usdz": ["upAxis"],
  "glb:u3d": [],
  "glb:pdf3d": ["modelFormat"],
  "glb:prc": [],
  "glb:dxf": ["z"],
  "usda:html": [],
  "usda:png": SIZE,
  "usda:webp": [...SIZE, "quality"],
  "usda:jpeg": [...SIZE, "quality"],
  "usda:glb": [],
  "usda:stl": [],
  "usda:usdz": ["upAxis"],
  "usda:u3d": [],
  "usda:pdf3d": ["modelFormat"],
  "usda:prc": [],
  "usda:dxf": ["z"],
  "usda:svg": ["title"],
  "usda:pdf": ["title"],
  "usdc:html": [],
  "usdc:png": SIZE,
  "usdc:webp": [...SIZE, "quality"],
  "usdc:jpeg": [...SIZE, "quality"],
  "usdc:glb": [],
  "usdc:stl": [],
  "usdc:usdz": ["upAxis"],
  "usdc:u3d": [],
  "usdc:pdf3d": ["modelFormat"],
  "usdc:prc": [],
  "usdc:dxf": ["z"],
  "usdc:svg": ["title"],
  "usdc:pdf": ["title"],
  "usdz:html": [],
  "usdz:png": SIZE,
  "usdz:webp": [...SIZE, "quality"],
  "usdz:jpeg": [...SIZE, "quality"],
  "usdz:glb": [],
  "usdz:stl": [],
  "usdz:usda": [],
  "usdz:u3d": [],
  "usdz:pdf3d": ["modelFormat"],
  "usdz:prc": [],
  "usdz:dxf": ["z"],
  "usdz:svg": ["title"],
  "usdz:pdf": ["title"],
  "stl:svg": ["title"],
  "stl:pdf": ["title"],
  "glb:svg": ["title"],
  "glb:pdf": ["title"],
  "obj:html": [],
  "obj:png": SIZE,
  "obj:webp": [...SIZE, "quality"],
  "obj:jpeg": [...SIZE, "quality"],
  "obj:glb": [],
  "obj:stl": [],
  "obj:usda": [],
  "obj:usdz": ["upAxis"],
  "obj:u3d": [],
  "obj:pdf3d": ["modelFormat"],
  "obj:prc": [],
  "obj:dxf": ["z"],
  "obj:svg": ["title"],
  "obj:pdf": ["title"],
  "ply:html": [],
  "ply:png": SIZE,
  "ply:webp": [...SIZE, "quality"],
  "ply:jpeg": [...SIZE, "quality"],
  "ply:glb": [],
  "ply:stl": [],
  "ply:svg": ["title"],
  "ply:pdf": ["title"],
  "ply:json": [],
  "3mf:html": [],
  "3mf:png": SIZE,
  "3mf:webp": [...SIZE, "quality"],
  "3mf:jpeg": [...SIZE, "quality"],
  "3mf:glb": [],
  "3mf:stl": [],
  "3mf:usda": [],
  "3mf:usdz": ["upAxis"],
  "3mf:u3d": [],
  "3mf:pdf3d": ["modelFormat"],
  "3mf:prc": [],
  "3mf:dxf": ["z"],
  "3mf:svg": ["title"],
  "3mf:pdf": ["title"],
  "fits:png": [...FITS, "x", "y", "type", "title"],
  "fits:webp": [...FITS, "x", "y", "type", "title", "quality"],
  "fits:jpeg": [...FITS, "x", "y", "type", "title", "quality"],
  "fits:svg": ["hdu", "x", "y", "type", "title"],
  "fits:pdf": ["hdu", "x", "y", "type", "title"],
  "fits:html": ["hdu", "x", "y", "type", "title"],
  "fits:json": [],
  "dicom:png": ["frame", "windowCenter", "windowWidth"],
  "dicom:webp": ["frame", "windowCenter", "windowWidth", "quality"],
  "dicom:jpeg": ["frame", "windowCenter", "windowWidth", "quality"],
  "dicom:json": [],
  "cdf:svg": CDF,
  "cdf:png": [...CDF, "scale"],
  "cdf:webp": [...CDF, "scale", "quality"],
  "cdf:jpeg": [...CDF, "scale", "quality"],
  "cdf:pdf": CDF,
  "cdf:html": CDF,
  "cdf:json": [],
  "las:html": ["color", "maxPoints"],
  "las:png": [...SIZE, "color", "maxPoints"],
  "las:webp": [...SIZE, "color", "maxPoints", "quality"],
  "las:jpeg": [...SIZE, "color", "maxPoints", "quality"],
  "las:glb": ["color", "maxPoints"],
  "las:json": [],
  "netcdf:svg": ["variable", "x", "slice"],
  "netcdf:png": ["variable", "x", "slice"],
  "netcdf:webp": ["variable", "x", "slice", "quality"],
  "netcdf:jpeg": ["variable", "x", "slice", "quality"],
  "netcdf:pdf": ["variable", "x", "slice"],
  "netcdf:html": ["variable", "x", "slice"],
  "netcdf:json": [],
  "hdf5:svg": ["variable", "x", "slice"],
  "hdf5:png": ["variable", "x", "slice"],
  "hdf5:webp": ["variable", "x", "slice", "quality"],
  "hdf5:jpeg": ["variable", "x", "slice", "quality"],
  "hdf5:pdf": ["variable", "x", "slice"],
  "hdf5:html": ["variable", "x", "slice"],
  "hdf5:json": [],
  "netcdf4:svg": ["variable", "x", "slice"],
  "netcdf4:png": ["variable", "x", "slice"],
  "netcdf4:webp": ["variable", "x", "slice", "quality"],
  "netcdf4:jpeg": ["variable", "x", "slice", "quality"],
  "netcdf4:pdf": ["variable", "x", "slice"],
  "netcdf4:html": ["variable", "x", "slice"],
  "netcdf4:json": [],
  "cad:html": [],
  "cad:png": SIZE,
  "cad:webp": [...SIZE, "quality"],
  "cad:jpeg": [...SIZE, "quality"],
  "cad:glb": [],
  "cad:stl": [],
  "cad:3mf": [],
  "cad:usda": [],
  "cad:usdz": ["upAxis"],
  "cad:u3d": [],
  "cad:pdf3d": ["modelFormat"],
  "cad:prc": [],
  "cad:dxf": ["z"],
  "cad:md": ["minGap", "minWall", "overhang"],
  "cad:mdz": ["minGap", "minWall", "overhang"],
  "cad:svg": ["title"],
  "cad:pdf": ["title"],
  "cad:json": [],
  "html:png": [...SIZE, "selector"],
  "html:webp": [...SIZE, "selector", "quality"],
  "html:jpeg": [...SIZE, "selector", "quality"],
  "html:pdf": [],
  "html:md": ["browser", "downloadImages"],
  "html:mdz": ["browser", "downloadImages"],
  "markdown:html": ["strict"],
  "markdown:pdf": ["strict"],
  "markdown:mdz": ["title"],
  "mdz:md": [],
  "mdz:html": ["strict"],
  "mdz:pdf": ["strict"],
  "mdz:svg": ["strict"],
  "mdz:png": ["strict"],
  "mdz:webp": ["strict", "quality"],
  "mdz:jpeg": ["strict", "quality"],
  "mdz:json": [],
  "ipynb:html": ["strict", "outputs", "code"],
  "ipynb:pdf": ["strict", "outputs", "code"],
  "ipynb:md": ["outputs", "code"],
  "ipynb:mdz": ["outputs", "code"],
  "lean:svg": [],
  "lean:png": ["scale"],
  "lean:webp": ["scale", "quality"],
  "lean:jpeg": ["scale", "quality"],
  "lean:pdf": [],
  "lean:html": [],
  "lean:md": [],
  "lean:mdz": [],
  "lean:glb": [],
  "lean:stl": [],
  "lean:3mf": [],
  "lean:usda": [],
  "lean:usdz": ["upAxis"],
  "lean:u3d": [],
  "lean:pdf3d": ["modelFormat"],
  "lean:prc": [],
  "lean:dxf": ["z"],
  "lean:json": [],
  "lean:mathml": [],
  "lean:lean": [],
  "lean:yaml": [],
  "yaml:svg": [],
  "yaml:png": ["scale"],
  "yaml:webp": ["scale", "quality"],
  "yaml:jpeg": ["scale", "quality"],
  "yaml:pdf": [],
  "yaml:html": [],
  "yaml:md": [],
  "yaml:mdz": [],
  "yaml:glb": [],
  "yaml:stl": [],
  "yaml:3mf": [],
  "yaml:usda": [],
  "yaml:usdz": ["upAxis"],
  "yaml:u3d": [],
  "yaml:pdf3d": ["modelFormat"],
  "yaml:prc": [],
  "yaml:dxf": ["z"],
  "yaml:json": [],
  "yaml:mathml": [],
  "yaml:lean": [],
  "yaml:yaml": [],
};

// Both storage formats take no options, including the Lean and YAML document views.
for (const type of INPUT_TYPES) {
  READ_IN_SRC[type + ":scng"] = [];
  READ_IN_SRC[type + ":model"] = [];
}

const tableOf = (key: string): Record<string, OptionSpec> => (OPTION_TABLE as Record<string, Record<string, OptionSpec>>)[key]!;

describe("the options table", () => {
  test("it has one row for each supported pair and no other row", () => {
    expect(Object.keys(OPTION_TABLE).sort()).toEqual(PAIRS.map((p) => `${p.type}:${p.format}`).sort());
    expect(Object.keys(READ_IN_SRC).sort()).toEqual(Object.keys(OPTION_TABLE).sort());
  });

  test("each pair lists the options that its readers take, no more and no fewer", () => {
    for (const [key, names] of Object.entries(READ_IN_SRC)) {
      expect(Object.keys(tableOf(key)).sort(), key).toEqual([...names].sort());
    }
  });

  test("the ranges of the options are the ranges of the readers", () => {
    expect(tableOf("html:png").width).toMatchObject({ kind: "number", integer: true, min: 1, max: 16384 });
    expect(tableOf("html:png").height).toMatchObject({ kind: "number", integer: true, min: 1, max: 16384 });
    expect(tableOf("html:png").scale).toMatchObject({ kind: "number", min: 0, minExclusive: true, max: 8 });
    expect(tableOf("html:png").selector).toMatchObject({ kind: "string", minLength: 1, maxLength: 512 });
    expect(tableOf("mermaid:png").scale).toMatchObject({ kind: "number", min: 0, minExclusive: true, max: 8 });
    expect(tableOf("sysml:png").scale).toMatchObject({ kind: "number", min: 0, minExclusive: true, max: 8 });
    expect(tableOf("tikz:png").scale).toMatchObject({ kind: "number", min: 0, minExclusive: true, max: 8 });
    expect(tableOf("cad:png").scale).toMatchObject({ kind: "number", min: 0, minExclusive: true, max: 8 });
    expect(tableOf("dot:png").scale).toMatchObject({ kind: "number", min: 0, minExclusive: true });
    expect(tableOf("math:png").scale).toMatchObject({ kind: "number", min: 0, minExclusive: true });
    expect(tableOf("plot:png").scale).toMatchObject({ kind: "number", min: 0, minExclusive: true });
    expect((tableOf("dot:png").scale as { max?: number }).max).toBeUndefined();
    expect(tableOf("cad:md").overhang).toMatchObject({ kind: "number", min: 0, minExclusive: true, max: 90, maxExclusive: true });
    expect(tableOf("cad:md").minWall).toMatchObject({ kind: "number", min: 0, minExclusive: true });
    expect(tableOf("cad:md").minGap).toMatchObject({ kind: "number", min: 0, minExclusive: true });
    expect(tableOf("cad:pdf").title).toMatchObject({ kind: "string", minLength: 1, maxLength: 80 });
    expect(tableOf("cad:dxf").z).toMatchObject({ kind: "number" });
    expect(tableOf("tikz:svg").margin).toMatchObject({ kind: "number", min: 0 });
    expect(tableOf("step:usdz").upAxis).toMatchObject({ kind: "enum", values: ["Z", "Y"] });
    expect(tableOf("step:glb").linearUnit).toMatchObject({ kind: "enum", values: ["millimeter", "centimeter", "meter", "inch", "foot"] });
    expect(tableOf("sysml:svg").view).toMatchObject({ kind: "enum", values: ["bdd", "ibd", "requirements"] });
    expect(tableOf("html:md").browser).toMatchObject({ kind: "boolean" });
    expect(tableOf("markdown:mdz").title).toMatchObject({ kind: "string", minLength: 1, maxLength: 200 });
  });

  test("each option has a documentation line", () => {
    for (const [key, options] of Object.entries(OPTION_TABLE as Record<string, Record<string, OptionSpec>>)) {
      for (const [name, spec] of Object.entries(options)) {
        expect(spec.doc.length, `${key} ${name}`).toBeGreaterThan(10);
      }
    }
  });
});

describe("checkOptions", () => {
  test("it accepts no option, an empty bag and a value at the edge of each range", () => {
    expect(() => checkOptions("dot", "svg", {})).not.toThrow();
    expect(() => checkOptions("html", "png", { width: 1, height: 16384, scale: 8, selector: "a" })).not.toThrow();
    expect(() => checkOptions("html", "png", { width: 16384, scale: 0.001, selector: "a".repeat(512) })).not.toThrow();
    expect(() => checkOptions("dot", "png", { scale: 1000 })).not.toThrow();
    expect(() => checkOptions("cad", "md", { overhang: 89.9, minWall: 0.001, minGap: 1e9 })).not.toThrow();
    expect(() => checkOptions("cad", "pdf", { title: "x".repeat(80) })).not.toThrow();
    expect(() => checkOptions("markdown", "mdz", { title: "x".repeat(200) })).not.toThrow();
    expect(() => checkOptions("tikz", "svg", { margin: 0 })).not.toThrow();
    expect(() => checkOptions("cad", "dxf", { z: -5.5 })).not.toThrow();
    expect(() => checkOptions("step", "glb", { linearUnit: "foot" })).not.toThrow();
    expect(() => checkOptions("sysml", "svg", { view: "ibd", root: "A", lenient: true })).not.toThrow();
  });

  test("a key with the value undefined counts as absent", () => {
    expect(() => checkOptions("html", "png", { width: undefined, selector: undefined })).not.toThrow();
    expect(() => checkOptions("html", "md", { browser: undefined })).not.toThrow();
  });

  test("it rejects the edge outside each range", () => {
    for (const [type, format, options] of [
      ["html", "png", { width: 0 }],
      ["html", "png", { height: 16385 }],
      ["html", "png", { scale: 8.0001 }],
      ["html", "png", { scale: 0 }],
      ["cad", "md", { overhang: 90 }],
      ["cad", "md", { overhang: 0 }],
      ["tikz", "svg", { margin: -0.001 }],
    ] as const) {
      expect(rejection(() => checkOptions(type, format, { ...options })).code).toBe("E_INPUT");
    }
  });

  test("a wrong value for each kind of each option rejects with E_INPUT and names the option", () => {
    const wrongKind: Record<OptionSpec["kind"], unknown[]> = {
      boolean: [1, "true", null, {}],
      number: ["1", null, Number.NaN, Number.POSITIVE_INFINITY, {}],
      string: [1, null, true, ["a"]],
      enum: ["zzNotAllowed", 1, null],
    };
    for (const [key, options] of Object.entries(OPTION_TABLE as Record<string, Record<string, OptionSpec>>)) {
      const [type, format] = key.split(":") as [string, string];
      for (const [name, spec] of Object.entries(options)) {
        for (const bad of wrongKind[spec.kind]) {
          const err = rejection(() => checkOptions(type, format, { [name]: bad }));
          expect(err.code, `${key} ${name}`).toBe("E_INPUT");
          expect(err.message, `${key} ${name}`).toContain(`option ${name} must be`);
        }
      }
    }
  });

  test("a whole number rejects a fraction, and a finite number takes it", () => {
    expect(rejection(() => checkOptions("html", "png", { width: 1.5 })).message).toBe("option width must be a whole number from 1 to 16384");
    expect(() => checkOptions("html", "png", { scale: 1.5 })).not.toThrow();
  });

  test("a pair that is not in the table rejects with E_UNSUPPORTED", () => {
    expect(rejection(() => checkOptions("dot", "glb", {})).code).toBe("E_UNSUPPORTED");
  });
});

describe("the range helper of the configuration", () => {
  test("inRange reads the edges, the exclusion and the whole number rule", () => {
    expect(inRange(1, { min: 1, max: 3 })).toBe(true);
    expect(inRange(3, { min: 1, max: 3 })).toBe(true);
    expect(inRange(0, { min: 1, max: 3 })).toBe(false);
    expect(inRange(4, { min: 1, max: 3 })).toBe(false);
    expect(inRange(1, { min: 1, minExclusive: true })).toBe(false);
    expect(inRange(3, { max: 3, maxExclusive: true })).toBe(false);
    expect(inRange(1.5, { integer: true })).toBe(false);
    expect(inRange(1.5, {})).toBe(true);
    expect(inRange(Number.POSITIVE_INFINITY, {})).toBe(false);
    expect(inRange(Number.NaN, {})).toBe(false);
    expect(inRange("1", {})).toBe(false);
  });

  test("describeNumber gives the text of the allowed values", () => {
    expect(describeNumber({ integer: true, min: 1, max: 16384 })).toBe("a whole number from 1 to 16384");
    expect(describeNumber({ min: 0, minExclusive: true, max: 8 })).toBe("a finite number greater than 0 and not more than 8");
    expect(describeNumber({ min: 0, minExclusive: true, max: 90, maxExclusive: true })).toBe("a finite number greater than 0 and less than 90");
    expect(describeNumber({ min: 0 })).toBe("a finite number of at least 0");
    expect(describeNumber({})).toBe("a finite number");
    expect(describeNumber({ integer: true, min: 1, max: 9, maxExclusive: true })).toBe("a whole number of at least 1 and less than 9");
    expect(describeNumber({ integer: true, min: 0, minExclusive: true, max: 9 })).toBe("a whole number greater than 0 and not more than 9");
  });
});

describe("the option tables of the README", () => {
  test("the generated block of the README equals the table", () => {
    const readme = readFileSync(new URL("../../README.md", import.meta.url), "utf8").replaceAll(String.fromCharCode(13, 10), String.fromCharCode(10));
    const start = readme.indexOf(OPTION_BLOCK_START);
    const end = readme.indexOf(OPTION_BLOCK_END);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    expect(readme.slice(start, end + OPTION_BLOCK_END.length)).toBe(optionMarkdown());
  });

  test("the block names every option of the table", () => {
    const text = optionMarkdown();
    for (const options of Object.values(OPTION_TABLE as Record<string, Record<string, OptionSpec>>)) {
      for (const name of Object.keys(options)) expect(text).toContain(`\`${name}\``);
    }
  });
});

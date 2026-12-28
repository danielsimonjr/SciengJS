import { render } from "../../src/index.ts";
import type { InputType, OutputFormat } from "../../src/types.ts";

/**
 * Compile-time checks of the typed options. Nothing here runs: `bun run typecheck` compiles this file, and the test
 * `test/unit/options-types-gate.test.ts` compiles it again on its own project so that the mutation runner sees a
 * failure as an assertion. For each input type there is one correct literal, one unknown name that must be a compile
 * error, and one wrong value that must be a compile error. A `@ts-expect-error` line that does not fail is an error.
 */
export function optionTypeChecks(wideType: InputType, wideFormat: OutputFormat): void {
  const bytes = new Uint8Array();

  // dot
  void render({ type: "dot", source: "", format: "png", options: { scale: 2 } });
  // @ts-expect-error an unknown name
  void render({ type: "dot", source: "", format: "png", options: { zzUnknown: 1 } });
  // @ts-expect-error a number given as text
  void render({ type: "dot", source: "", format: "png", options: { scale: "2" } });

  // mermaid
  void render({ type: "mermaid", source: "", format: "png", options: { lenient: true, scale: 2 } });
  // @ts-expect-error an unknown name
  void render({ type: "mermaid", source: "", format: "svg", options: { scale: 2 } });
  // @ts-expect-error a boolean given as a number
  void render({ type: "mermaid", source: "", format: "svg", options: { lenient: 1 } });

  // math
  void render({ type: "math", source: "", format: "png", options: { scale: 2 } });
  // @ts-expect-error an unknown name
  void render({ type: "math", source: "", format: "svg", options: { scale: 2 } });
  // @ts-expect-error a number given as text
  void render({ type: "math", source: "", format: "png", options: { scale: "2" } });

  // tikz
  void render({ type: "tikz", source: "", format: "svg", options: { margin: 2 } });
  // @ts-expect-error an unknown name
  void render({ type: "tikz", source: "", format: "svg", options: { zzUnknown: 1 } });
  // @ts-expect-error a number given as text
  void render({ type: "tikz", source: "", format: "svg", options: { margin: "2" } });

  // plot
  void render({ type: "plot", source: "", format: "html", options: { lenient: false } });
  // @ts-expect-error an unknown name
  void render({ type: "plot", source: "", format: "html", options: { scale: 2 } });
  // @ts-expect-error a boolean given as a number
  void render({ type: "plot", source: "", format: "html", options: { lenient: 1 } });

  // sysml
  void render({ type: "sysml", source: "", format: "svg", options: { view: "ibd", root: "A", lenient: true } });
  // @ts-expect-error an unknown name
  void render({ type: "sysml", source: "", format: "svg", options: { zzUnknown: 1 } });
  // @ts-expect-error a value that the option does not allow
  void render({ type: "sysml", source: "", format: "svg", options: { view: "nope" } });

  // wavedrom
  void render({ type: "wavedrom", source: "", format: "png", options: { scale: 2 } });
  void render({ type: "wavedrom", source: "", format: "svg", options: {} });
  // @ts-expect-error the svg pair takes no option
  void render({ type: "wavedrom", source: "", format: "svg", options: { scale: 2 } });
  // @ts-expect-error a number given as a text
  void render({ type: "wavedrom", source: "", format: "png", options: { scale: "2" } });
  // newick
  void render({ type: "newick", source: "", format: "svg", options: { layout: "cladogram" } });
  void render({ type: "newick", source: "", format: "png", options: { layout: "rectangular", scale: 2 } });
  void render({ type: "newick", source: "", format: "webp", options: { layout: "cladogram", scale: 2, quality: 80 } });
  void render({ type: "newick", source: "", format: "json", options: {} });
  // @ts-expect-error layout is rectangular or cladogram
  void render({ type: "newick", source: "", format: "svg", options: { layout: "radial" } });
  // @ts-expect-error newick:json takes no option
  void render({ type: "newick", source: "", format: "json", options: { layout: "cladogram" } });
  // @ts-expect-error newick:svg takes no scale
  void render({ type: "newick", source: "", format: "svg", options: { scale: 2 } });
  // geojson
  void render({ type: "geojson", source: "", format: "svg", options: { projection: "mercator", width: 400, height: 300, label: "name", graticule: true, scaleBar: false } });
  void render({ type: "geojson", source: "", format: "png", options: { projection: "equirectangular", scale: 2 } });
  void render({ type: "geojson", source: "", format: "jpeg", options: { graticule: true, scale: 2, quality: 80 } });
  void render({ type: "geojson", source: "", format: "json", options: { projection: "mercator" } });
  // @ts-expect-error projection is equirectangular or mercator
  void render({ type: "geojson", source: "", format: "svg", options: { projection: "robinson" } });
  // @ts-expect-error geojson:json takes the projection only
  void render({ type: "geojson", source: "", format: "json", options: { graticule: true } });
  // @ts-expect-error geojson:svg takes no scale
  void render({ type: "geojson", source: "", format: "svg", options: { scale: 2 } });
  // wkt and gpx take the options of geojson
  void render({ type: "wkt", source: "", format: "svg", options: { projection: "mercator", width: 400, height: 300, label: "name", graticule: true, scaleBar: false } });
  void render({ type: "wkt", source: "", format: "webp", options: { graticule: true, scale: 2, quality: 80 } });
  void render({ type: "gpx", source: "", format: "png", options: { label: "name", scale: 2 } });
  void render({ type: "gpx", source: "", format: "json", options: { projection: "mercator" } });
  // @ts-expect-error wkt:svg takes no scale
  void render({ type: "wkt", source: "", format: "svg", options: { scale: 2 } });
  // @ts-expect-error gpx:json takes the projection only
  void render({ type: "gpx", source: "", format: "json", options: { label: "name" } });
  // modelica
  void render({ type: "modelica", source: "", format: "svg", options: { class: "A.B", view: "connections", layout: "placement" } });
  void render({ type: "modelica", source: "", format: "json", options: { view: "package" } });
  void render({ type: "modelica", source: "", format: "png", options: { view: "inheritance", scale: 2 } });
  // @ts-expect-error the view must be one of the three views
  void render({ type: "modelica", source: "", format: "svg", options: { view: "bdd" } });
  // @ts-expect-error the svg pair takes no scale
  void render({ type: "modelica", source: "", format: "svg", options: { scale: 2 } });
  // scxml
  void render({ type: "scxml", source: "", format: "png", options: { scale: 2 } });
  void render({ type: "scxml", source: "", format: "json" });
  // @ts-expect-error the svg pair takes no scale
  void render({ type: "scxml", source: "", format: "svg", options: { scale: 2 } });
  // cmmn
  void render({ type: "cmmn", source: "", format: "png", options: { scale: 2 } });
  void render({ type: "cmmn", source: "", format: "json" });
  // @ts-expect-error the svg pair takes no scale
  void render({ type: "cmmn", source: "", format: "svg", options: { scale: 2 } });
  // vcd
  void render({ type: "vcd", source: "", format: "svg", options: { signals: "a,b", from: 0, to: 10, step: 2 } });
  void render({ type: "vcd", source: "", format: "png", options: { signals: "a", scale: 2 } });
  void render({ type: "vcd", source: "", format: "json", options: { step: 5 } });
  // @ts-expect-error the svg pair takes no scale
  void render({ type: "vcd", source: "", format: "svg", options: { scale: 2 } });
  // @ts-expect-error a time given as a text
  void render({ type: "vcd", source: "", format: "svg", options: { from: "0" } });
  // @ts-expect-error a list of signals given as an array
  void render({ type: "vcd", source: "", format: "pdf", options: { signals: ["a"] } });
  // fits
  void render({ type: "fits", source: new Uint8Array(0), format: "png", options: { hdu: 1, plane: 2, stretch: "asinh", min: 0, max: 1, percentile: 99 } });
  void render({ type: "fits", source: new Uint8Array(0), format: "webp", options: { stretch: "log", quality: 80 } });
  void render({ type: "fits", source: new Uint8Array(0), format: "json", options: {} });
  // @ts-expect-error a stretch that the option does not allow
  void render({ type: "fits", source: new Uint8Array(0), format: "png", options: { stretch: "cube" } });
  // @ts-expect-error the png pair of fits takes no scale
  void render({ type: "fits", source: new Uint8Array(0), format: "png", options: { scale: 2 } });
  // @ts-expect-error the json pair takes no option
  void render({ type: "fits", source: new Uint8Array(0), format: "json", options: { hdu: 0 } });
  void render({ type: "fits", source: new Uint8Array(0), format: "svg", options: { hdu: 1, x: "TIME", y: "FLUX,RATE", type: "scatter", title: "Light curve" } });
  void render({ type: "fits", source: new Uint8Array(0), format: "jpeg", options: { hdu: 1, x: "TIME", quality: 80 } });
  // @ts-expect-error the svg pair of fits draws a table and takes no option of an image
  void render({ type: "fits", source: new Uint8Array(0), format: "svg", options: { stretch: "log" } });
  // @ts-expect-error a trace type that the option does not allow
  void render({ type: "fits", source: new Uint8Array(0), format: "pdf", options: { type: "area" } });
  // cdf
  void render({ type: "cdf", source: new Uint8Array(0), format: "svg", options: { x: "Epoch", y: "B", time: "date", title: "t" } });
  void render({ type: "cdf", source: new Uint8Array(0), format: "webp", options: { y: "B", scale: 2, quality: 80 } });
  void render({ type: "cdf", source: new Uint8Array(0), format: "json", options: {} });
  // @ts-expect-error a time form that the option does not allow
  void render({ type: "cdf", source: new Uint8Array(0), format: "svg", options: { y: "B", time: "utc" } });
  // @ts-expect-error the svg pair of cdf takes no scale
  void render({ type: "cdf", source: new Uint8Array(0), format: "svg", options: { y: "B", scale: 2 } });
  // @ts-expect-error the json pair takes no option
  void render({ type: "cdf", source: new Uint8Array(0), format: "json", options: { y: "B" } });
  // bpmn
  void render({ type: "bpmn", source: "", format: "png", options: { scale: 2 } });
  // @ts-expect-error bpmn:svg takes no option
  void render({ type: "bpmn", source: "", format: "svg", options: { scale: 2 } });
  // @ts-expect-error an unknown name
  void render({ type: "bpmn", source: "", format: "pdf", options: { view: "bdd" } });
  // dxf
  void render({ type: "dxf", source: "", format: "svg", options: { width: 400, height: 300, layers: "0,walls" } });
  void render({ type: "dxf", source: "", format: "png", options: { width: 400, scale: 2 } });
  void render({ type: "dxf", source: "", format: "webp", options: { layers: "0", scale: 2, quality: 80 } });
  void render({ type: "dxf", source: "", format: "json", options: {} });
  // @ts-expect-error dxf:svg takes the layers as one text
  void render({ type: "dxf", source: "", format: "svg", options: { layers: ["0"] } });
  // @ts-expect-error dxf:json takes no option
  void render({ type: "dxf", source: "", format: "json", options: { layers: "0" } });
  // @ts-expect-error dxf:svg takes no scale
  void render({ type: "dxf", source: "", format: "svg", options: { scale: 2 } });
  // @ts-expect-error the pair dxf to dxf is not in the table, so its options are open, but the option z is of the mesh pairs
  void render({ type: "cad", source: "", format: "dxf", options: { layers: "0" } });
  // dmn
  void render({ type: "dmn", source: "", format: "svg", options: { decision: "d", view: "table" } });
  void render({ type: "dmn", source: "", format: "png", options: { view: "diagram", scale: 2 } });
  // @ts-expect-error a view that is not in the list
  void render({ type: "dmn", source: "", format: "svg", options: { view: "bdd" } });
  void render({ type: "dmn", source: "", format: "json", options: { decision: "d" } });
  // @ts-expect-error dmn:md takes no option view
  void render({ type: "dmn", source: "", format: "md", options: { view: "table" } });
  // @ts-expect-error dmn:svg takes no option scale
  void render({ type: "dmn", source: "", format: "svg", options: { scale: 2 } });
  // @ts-expect-error a number given as an id
  void render({ type: "dmn", source: "", format: "pdf", options: { decision: 1 } });
  // mathml, and the mathml output of math
  void render({ type: "mathml", source: "", format: "png", options: { scale: 2 } });
  void render({ type: "math", source: "", format: "mathml" });
  // @ts-expect-error mathml:svg takes no option
  void render({ type: "mathml", source: "", format: "svg", options: { scale: 2 } });
  // @ts-expect-error math:mathml takes no option
  void render({ type: "math", source: "", format: "mathml", options: { scale: 2 } });
  // graphml and gexf
  void render({ type: "graphml", source: "", format: "svg", options: { layout: "neato", label: "name" } });
  void render({ type: "gexf", source: "", format: "png", options: { layout: "dot", rankdir: "LR", scale: 2 } });
  void render({ type: "gexf", source: "", format: "json", options: { label: "name" } });
  // @ts-expect-error sfdp is not a layout of the option
  void render({ type: "graphml", source: "", format: "svg", options: { layout: "sfdp" } });
  // @ts-expect-error the json pair takes no layout
  void render({ type: "graphml", source: "", format: "json", options: { layout: "dot" } });
  // @ts-expect-error a rank direction that does not exist
  void render({ type: "gexf", source: "", format: "pdf", options: { rankdir: "UP" } });

  // mdz
  void render({ type: "markdown", source: "", format: "mdz", options: { title: "Sensor report" } });
  void render({ type: "mdz", source: bytes, format: "jpeg", options: { strict: true, quality: 90 } });
  // @ts-expect-error the archive title must be text
  void render({ type: "markdown", source: "", format: "mdz", options: { title: 12 } });
  // @ts-expect-error quality applies to JPEG and WebP
  void render({ type: "mdz", source: bytes, format: "png", options: { quality: 90 } });
  // @ts-expect-error strict must be a boolean
  void render({ type: "mdz", source: bytes, format: "html", options: { strict: "yes" } });

  // ipynb
  void render({ type: "ipynb", source: "", format: "html", options: { strict: true, outputs: false, code: false } });
  void render({ type: "ipynb", source: "", format: "md", options: { outputs: false, code: true } });
  // @ts-expect-error ipynb:md takes no strict
  void render({ type: "ipynb", source: "", format: "md", options: { strict: true } });
  // @ts-expect-error a boolean, not a string
  void render({ type: "ipynb", source: "", format: "pdf", options: { outputs: "no" } });

  // step
  void render({ type: "step", source: bytes, format: "glb", options: { linearUnit: "inch" } });
  // @ts-expect-error an unknown name
  void render({ type: "step", source: bytes, format: "glb", options: { zzUnknown: 1 } });
  // @ts-expect-error a value that the option does not allow
  void render({ type: "step", source: bytes, format: "glb", options: { linearUnit: "yard" } });

  // iges
  void render({ type: "iges", source: bytes, format: "dxf", options: { z: 1.5 } });
  // @ts-expect-error an unknown name
  void render({ type: "iges", source: bytes, format: "dxf", options: { linearUnit: "inch" } });
  // @ts-expect-error a number given as text
  void render({ type: "iges", source: bytes, format: "dxf", options: { z: "1" } });

  // brep
  void render({ type: "brep", source: bytes, format: "png", options: { width: 100, height: 100, scale: 1 } });
  // @ts-expect-error an unknown name: brep takes no linearUnit
  void render({ type: "brep", source: bytes, format: "glb", options: { linearUnit: "inch" } });
  // @ts-expect-error a number given as text
  void render({ type: "brep", source: bytes, format: "png", options: { width: "100" } });

  // stl and glb
  void render({ type: "stl", source: bytes, format: "dxf", options: { z: 1.5 } });
  void render({ type: "glb", source: bytes, format: "png", options: { width: 100, height: 100, scale: 1 } });
  // @ts-expect-error an unknown name: stl takes no linearUnit
  void render({ type: "stl", source: bytes, format: "glb", options: { linearUnit: "inch" } });
  // @ts-expect-error an unknown name: glb to stl takes no option
  void render({ type: "glb", source: bytes, format: "stl", options: { z: 1 } });
  // usda
  void render({ type: "usda", source: "", format: "dxf", options: { z: 1.5 } });
  void render({ type: "usda", source: "", format: "jpeg", options: { width: 100, height: 100, scale: 1, quality: 80 } });
  // @ts-expect-error an unknown name: usda to glb takes no option
  void render({ type: "usda", source: "", format: "glb", options: { linearUnit: "inch" } });
  // usdz
  void render({ type: "usdz", source: bytes, format: "svg", options: { title: "a part" } });
  void render({ type: "usdz", source: bytes, format: "webp", options: { width: 100, height: 100, scale: 1, quality: 80 } });
  // @ts-expect-error an unknown name: usdz to usda takes no option
  void render({ type: "usdz", source: bytes, format: "usda", options: { linearUnit: "inch" } });

  // xyz
  void render({ type: "xyz", source: "", format: "glb", options: { style: "spacefill", hydrogens: false } });
  void render({ type: "xyz", source: "", format: "png", options: { style: "stick", width: 100, scale: 1 } });
  // @ts-expect-error a value outside the list: xyz has no style ribbon
  void render({ type: "xyz", source: "", format: "html", options: { style: "ribbon" } });
  // @ts-expect-error an unknown name: only pdb takes water
  void render({ type: "xyz", source: "", format: "glb", options: { water: true } });

  // pdb
  void render({ type: "pdb", source: "", format: "glb", options: { style: "stick", hydrogens: false, water: true } });
  void render({ type: "pdb", source: "", format: "jpeg", options: { water: true, quality: 80 } });
  // @ts-expect-error a value of the wrong kind: water is a boolean
  void render({ type: "pdb", source: "", format: "html", options: { water: "yes" } });

  // the json output of a molecule
  void render({ type: "xyz", source: "", format: "json", options: {} });
  // @ts-expect-error pdb:json takes no option
  void render({ type: "pdb", source: "", format: "json", options: { water: true } });

  // cif
  void render({ type: "cif", source: "", format: "glb", options: { style: "ball-stick" } });
  // @ts-expect-error an unknown name: only pdb takes water
  void render({ type: "cif", source: "", format: "png", options: { water: false } });

  // cad
  void render({ type: "cad", source: "", format: "md", options: { overhang: 40, minWall: 1, minGap: undefined } });
  // @ts-expect-error an unknown name
  void render({ type: "cad", source: "", format: "md", options: { z: 1 } });
  // @ts-expect-error a number given as text
  void render({ type: "cad", source: "", format: "md", options: { overhang: "40" } });

  // the structure output
  void render({ type: "sysml", source: "", format: "json", options: { view: "ibd", root: "A", lenient: true } });
  void render({ type: "csv", source: "", format: "json", options: { x: "t" } });

  // touchstone
  void render({ type: "touchstone", source: "", format: "svg", options: { ports: 2, view: "vswr", params: "S11", title: "t" } });
  void render({ type: "touchstone", source: "", format: "webp", options: { view: "phase", scale: 2, quality: 80 } });
  // @ts-expect-error a view outside the list
  void render({ type: "touchstone", source: "", format: "svg", options: { view: "smith" } });
  // @ts-expect-error touchstone takes no table option
  void render({ type: "touchstone", source: "", format: "json", options: { x: "t" } });
  void render({ type: "jcamp", source: "", format: "png", options: { scale: 2 } });
  // @ts-expect-error jcamp to svg takes no option
  void render({ type: "jcamp", source: "", format: "svg", options: { title: "x" } });
  // @ts-expect-error dot to json takes no option
  void render({ type: "dot", source: "", format: "json", options: { scale: 2 } });
  // @ts-expect-error a png option on the json pair
  void render({ type: "mermaid", source: "", format: "json", options: { scale: 2 } });

  // html
  void render({ type: "html", source: "", format: "png", options: { selector: "#a", width: 10 } });
  // @ts-expect-error an unknown name
  void render({ type: "html", source: "", format: "pdf", options: { scale: 2 } });
  // @ts-expect-error a text given as a number
  void render({ type: "html", source: "", format: "png", options: { selector: 1 } });

  // A pair with no option takes no option, and no bag is allowed.
  void render({ type: "dot", source: "", format: "svg" });
  void render({ type: "dot", source: "", format: "svg", options: {} });
  // A pair that this release does not support, and a request with a wide type, keep the open option type.
  void render({ type: "dot", source: "", format: "glb", options: { anything: 1 } });
  void render({ type: wideType, source: "", format: wideFormat, options: { scale: 2 } });
}

# Design: sciengjs, a local rendering engine for science and engineering diagrams

**Related:** [`../plans/2026-11-01-scieng-engine-build.md`](../plans/2026-11-01-scieng-engine-build.md) (the increments and the build process)

## Goal

`@danielsimonjr/sciengjs` is a TypeScript library that renders science and engineering sources to SVG, PNG, PDF, HTML and Markdown. It runs on the local machine. It sends no source to a web service.

`scieng-mcp` is the adapter. It gives the engine to an agent harness as MCP tools, slash commands and a skill. The split follows two existing pairs:

| Engine (library, npm) | Adapter (MCP server, plugin) |
|---|---|
| `@danielsimonjr/memoryjs` | `@danielsimonjr/memory-mcp` |
| MathTS (`@danielsimonjr/mathts-*`) | `@danielsimonjr/math-mcp` |
| `@danielsimonjr/sciengjs` (GitHub repo `danielsimonjr/sciengjs`) | `@danielsimonjr/scieng-mcp` |

The engine holds every renderer. The adapter holds no rendering logic. The adapter validates the input of a tool, calls the engine and writes the output file.

## Principles

1. **Local.** No render sends a source to a web service. The one network access is the first download of a WASM TeX bundle. The download comes from a configured URL. A pinned sha256 checks each bundle.
2. **Few dependencies.** The engine writes its own parsers, layouts, plotter, converters and browser client. The engine borrows outside software only when that software is decades of work: Graphviz layout, OpenCascade surface tessellation and TeX. The layout of a chemical structure is also borrowed. Graphviz and OpenCascade are WASM builds of their projects. For TeX, the engine borrows only program sources: `tex.web` and the e-TeX change file `etex.ch`. The engine builds them to WASM with its own tools.
3. **One input drives one output.** A backend is a pure function of its source and options. The same request gives the same bytes.
4. **Configurable, never hard-coded.** Every path, URL, limit and timeout comes from the configuration (section "Configuration"). A missing required value fails with an error that names the value. No backend guesses a path.
5. **Untrusted input is the default.** Every backend accepts a source from an unknown author. No backend executes code from a source.
6. **Node is the release runtime. Bun is the development runtime.** The engine uses only APIs that both runtimes provide (section "Runtime").

## Scope

All native inputs can write both model formats. See [source file conversion](source-files.md) for model inputs and file recovery.
Each stored source can give [seven basic outputs](basic-exports.md) through either model format.

### In scope

| Input | Source format | Outputs | Stage |
|---|---|---|---|
| `dot` | Graphviz DOT | svg, png | graph |
| `dot` | Graphviz DOT | pdf | browser |
| `dot` | Graphviz DOT | json | graph |
| `mermaid` (class, state, sequence) | Mermaid `classDiagram`, `stateDiagram-v2`, `sequenceDiagram` | svg, png, pdf | graph or native layout |
| `mermaid` (class, state, sequence) | Mermaid `classDiagram`, `stateDiagram-v2`, `sequenceDiagram` | json | graph |
| `mermaid` (all other types) | Mermaid | svg, png, pdf | browser |
| `math` | LaTeX math | svg, png, pdf | math |
| `math` | LaTeX math | mathml | math |
| `mathml` | the presentation MathML subset of section "MathML" | svg, png, pdf | math |
| `tikz` | a `tikzpicture` or a picture environment of a supported package | svg, png, pdf | tex |
| `plot` | the Plotly JSON subset of section "PLOT" | svg, png, pdf, html | plot |
| `csv`, `tsv` | a table of numbers, see section "CSV and TSV" | svg, png, pdf, html | plot |
| `jcamp` | a JCAMP-DX spectrum, see section "JCAMP-DX" | svg, png, pdf, html, json | plot |
| `smiles`, `mol` | a SMILES text or a V2000 Molfile, see section "Chemical structures" | svg, png, pdf | chem, browser |
| `sdf` | an SD file of V2000 Molfiles, see section "SD files" | svg, png, pdf, json | chem, browser |
| `sysml` | the SysML v2 textual subset of section "SysML" | svg, png, pdf | graph |
| `touchstone` | a Touchstone file of version 1, see section "Touchstone" | svg, png, pdf, html | plot |
| `plot`, `csv`, `tsv`, `touchstone` | the same sources | json | plot |
| `sysml` | the SysML v2 textual subset of section "SysML" | json | graph |
| `cad` | the CSG document of section "CAD" | json | mesh |
| `wavedrom` | the WaveJSON subset of section "WaveDrom" | svg, png, pdf | wavedrom, browser |
| `vcd` | the four-state value change dump of section "VCD" | svg, png, pdf, json | wavedrom, browser |
| `step`, `iges`, `brep` | ISO 10303-21, IGES, OpenCascade BREP | html, png, glb, usda, usdz, dxf, svg, pdf | mesh, browser |
| `stl` | STL, binary or ASCII | html, png, glb, usda, usdz, dxf, svg, pdf | mesh, browser |
| `glb` | glTF 2.0 binary, with its buffer in the file | html, png, stl, usda, usdz, dxf, svg, pdf | mesh, browser |
| `obj` | Wavefront OBJ text, with no material file | html, png, glb, stl, usda, usdz, dxf, svg, pdf | mesh, browser |
| `3mf` | 3MF Core package | html, png, glb, stl, usda, usdz, dxf, svg, pdf | mesh, browser |
| `usda` | the USD text subset of section "USD input" | html, png, glb, stl, usdz, dxf, svg, pdf | mesh, browser |
| `usdz` | a USD package with a USD text file as its first entry | html, png, glb, stl, usda, dxf, svg, pdf | mesh, browser |
| `cad` | the CSG document of section "CAD" | html, png, glb, stl, 3mf, usda, usdz, dxf, md, svg, pdf | mesh, browser |
| `xyz`, `pdb`, `cif` | atom positions, see section "Molecules and crystals: XYZ, PDB and CIF" | html, png, glb, json | mesh, browser |
| `bpmn` | the BPMN 2.0 XML subset of section "BPMN" | svg, png, pdf | graph |
| `scxml` | the State Chart XML subset of section "SCXML" | svg, png, pdf, json | graph |
| `cmmn` | the CMMN 1.1 XML subset of section "CMMN" | svg, png, pdf, json | graph |
| `modelica` | the Modelica subset of section "Modelica" | svg, png, pdf, json | graph |
| `newick` | one Newick tree, see section "Newick" | svg, png, pdf | newick, browser |
| `newick` | one Newick tree, see section "Newick" | json | newick |
| `dxf` | one ASCII or binary DXF drawing, see section "DXF" | svg, png, pdf, json | dxf, browser |
| `dmn` | the DMN XML subset of section "DMN" | svg, png, pdf | graph |
| `dmn` | the DMN XML subset of section "DMN" | json, md | dmn |
| `fits` | a FITS file, see section "FITS" | png, json | fits |
| `fits` | a table of a FITS file, see section "FITS table" | svg, html | plot |
| `fits` | a table of a FITS file | pdf | browser |
| `las` | a LAS tile, see section "LAS point clouds" | html, png, webp, jpeg, glb, json | mesh, browser |
| `cdf` | a CDF file of version 3, see section "CDF" | svg, png, pdf, html, json | cdf, plot |
| `graphml`, `gexf` | the GraphML and GEXF subsets of section "GraphML and GEXF" | svg, png | graph |
| `graphml`, `gexf` | the same sources | pdf | browser |
| `graphml`, `gexf` | the same sources | json | graph |
| `geojson` | one GeoJSON text (RFC 7946), see section "GeoJSON" | svg, png, pdf | geojson, browser |
| `geojson` | one GeoJSON text (RFC 7946), see section "GeoJSON" | json | geojson |
| `wkt`, `gpx` | a Well-Known Text source and a GPX 1.1 source, see section "WKT and GPX" | svg, png, pdf | geojson, browser |
| `wkt`, `gpx` | the same sources | json | geojson |
| `html` | an HTML document | png, pdf, md | browser, html |
| `markdown` | the Markdown subset of section "Markdown documents" | html, pdf | markdown, browser |
| `ipynb` | a Jupyter notebook of format 4, see section "Jupyter notebooks" | html, pdf, md | markdown, browser |
| `lean` | [Lean 4 source](lean-yaml.md) | all formats | outline, mesh, browser |
| `yaml` | [YAML 1.2 data](lean-yaml.md) | all formats | outline, mesh, browser |
| each input type that has `png` | as its row above | webp, jpeg | browser |

`png` of an SVG that the engine draws comes from the raster stage (resvg), with no browser. `png` of an SVG that the browser stage draws comes from a browser screenshot. Those SVGs can hold `foreignObject` labels, and resvg does not render them. `pdf` needs the browser stage. The stage column of the table names the stage that decides whether a pair is ready on a machine. A pair that needs the browser stage lists `browser`. Any other pair lists the stage that draws its vector output, and a `png` that comes from the raster stage needs no other stage. So `dot` to `png` lists `graph`, and `dot` to `pdf` lists `browser`.

### Out of scope

- WireViz harness diagrams.
- An HTTP server. A later version can add one with `node:http`, behind an option, bound to 127.0.0.1.
- The OpenSCAD language. A later version can add an OpenSCAD reader as a second front end of the CAD document.
- TeX text in a language other than English. A fork can add the language packages.
- TeX packages with the GPL as their only licence. Section "tex" gives the replacement of each.
- SVG output for meshes.
- Mermaid diagram types other than class, state and sequence in the native layout. These types use the browser stage.

## Public API

```ts
export type InputType =
  | "dot" | "mermaid" | "math" | "tikz" | "plot" | "csv" | "tsv" | "jcamp" | "smiles" | "mol" | "sdf" | "sysml" | "wavedrom" | "vcd" | "bpmn" | "scxml" | "cmmn" | "modelica" | "touchstone" | "newick" | "dmn" | "geojson" | "dxf"
  | "wkt" | "gpx"
  | "graphml" | "gexf"
  | "mathml"
  | "step" | "iges" | "brep" | "stl" | "glb" | "obj" | "3mf" | "usda" | "usdz" | "fits" | "cdf" | "las" | "cad" | "xyz" | "pdb" | "cif" | "html" | "markdown" | "ipynb" | "lean" | "yaml";

export type OutputFormat = "svg" | "png" | "webp" | "jpeg" | "pdf" | "html" | "md" | "glb" | "stl" | "3mf" | "usda" | "usdz" | "u3d" | "pdf3d" | "prc" | "dxf" | "json" | "mathml" | "lean" | "yaml" | "scng" | "model";

export interface RenderRequest {
  type: InputType;
  source: string | Uint8Array;   // text for text formats, bytes for step, iges, brep, stl, glb, 3mf, usdz, fits, cdf and las
  format: OutputFormat;
  options?: RenderOptions;       // per-type options, typed per InputType
}

export interface RenderResult {
  bytes: Uint8Array;
  mime: string;
  backend: string;               // the backend that rendered, for example "graph/viz"
  warnings: string[];            // each item names its source line when it has one
  diagnostics?: Diagnostic[];    // the same warnings as diagnostics, see "Check mode"
  assets?: { name: string; bytes: Uint8Array; mime: string }[];  // extracted images (html to md)
}

export interface Diagnostic {
  code: DiagnosticCode;          // see the table of codes in "Check mode"
  message: string;
  severity: "error" | "warning" | "info";
  line?: number;                 // one-based, as the line of a RenderError
  column?: number;               // one-based, as the column of a RenderError
}

export interface CheckRequest {
  type: InputType;
  source: string | Uint8Array;   // as the source of a render
}

export interface CheckResult {
  diagnostics: Diagnostic[];
}

export function render(req: RenderRequest, config?: Partial<SciengConfig>): Promise<RenderResult>;
export function check(req: CheckRequest, config?: Partial<SciengConfig>): Promise<CheckResult>;
export function capabilities(config?: Partial<SciengConfig>): Promise<Capability[]>;

export type RenderSettled = { ok: true; result: RenderResult } | { ok: false; error: RenderError };
export function renderAll(requests: readonly RenderRequest[], config?: Partial<SciengConfig>): Promise<RenderSettled[]>;
```

- `render` rejects with a `RenderError`. A `RenderError` has a `code` (`E_INPUT`, `E_UNSUPPORTED`, `E_LIMIT`, `E_TIMEOUT`, `E_STAGE_MISSING`, `E_CONFIG`, `E_INTEGRITY`, `E_INTERNAL`), a message and, when it has one, the source line and column. `E_LIMIT` covers the resource limits, for example the source size (`maxSourceBytes`) and the memory of the render worker (`maxMemoryMb`: the heap and the WebAssembly memory).
- A text source can start with one byte order mark (U+FEFF). `render` removes that one mark before it checks the size of the source and before it passes the source to a stage. The rule is the same for each text input type. A second mark is not removed and stays part of the source. The sources of `step`, `iges`, `brep`, `stl`, `glb` and `3mf` are bytes, and `render` does not change them. The source of `obj` is text.
- `render` sends a byte source to its worker in the job. The structured clone of a `Uint8Array` copies all of the buffer under the view, not only the bytes of the view. A view on a `SharedArrayBuffer` stays shared, so the caller can change the bytes while the stage reads them. Thus, after the size check, the engine copies a byte source to a new `Uint8Array` in these cases:
  - The view starts after the start of its buffer (`byteOffset` is not 0).
  - The buffer is larger than the view.
  - The buffer is not an `ArrayBuffer`, for example a `SharedArrayBuffer`.
- The engine does not copy a view that covers all of its `ArrayBuffer`. A source over `maxSourceBytes` rejects before the copy. The copy rule applies to `render`, to each request of `renderAll` and to `check`.
- `capabilities` reports each input and output pair, the stage that it needs, and whether that stage is ready on this machine. Example: `pdf` reports "not ready" when no browser is configured. The adapter uses `capabilities` to report a missing stage before a render. A pair can also have a `note`. Example: the Mermaid `svg` and `png` pairs note that types other than class, state and sequence need the browser stage.
- An unsupported pair (for example `dot` to `md`) rejects with `E_UNSUPPORTED`. It never falls back to another format.

### The batch call

- `renderAll` renders a list of requests. It resolves with one settled result for each request, in the order of the requests.
- A settled result is `{ ok: true, result }` or `{ ok: false, error }`. The `result` is the `RenderResult` of `render`. The `error` is the `RenderError` of `render`.
- One request that fails does not stop the other requests. A failure of one request never rejects the call.
- Each request is one call of `render` with the same configuration. So each request has its own worker, its own time limit and its own memory limit.
- The time limit of a request starts when its render starts, not when the call starts.
- The call itself rejects in three cases only:
  - The value of `requests` is not an array, or the array cannot be read: `E_INPUT`.
  - The configuration is bad: `E_CONFIG`.
  - The list has more requests than `maxBatchRequests`: `E_LIMIT`. No request of the list then runs.
- The call copies the list before its first wait. A change of the list after the call does not change the batch. A list of more than 10000 items is not copied, and rejects with `E_LIMIT`.
- An empty list resolves with an empty list.
- Not more than `batchConcurrency` renders run at one time. A new render starts when one render ends.
  - The default is 4. Each render can hold a worker of `maxMemoryMb` and one browser, so the bound limits the memory of a batch.
  - A value of 1 gives one render after the other.
- A browser that requests share is out of scope. Each request that needs the browser stage starts its own browser with its own profile.
  - A shared browser keeps state between two renders: the cache, the storage and the process of the renderer.
  - The cleanup contract removes one profile for one render, and the parent reaps the browser of one job. A shared browser breaks both rules.
  - So the batch call saves no start time of the browser. It saves the wait of the caller, because renders run at the same time.
- Measured on a development machine with 4 processors: ten `dot` requests, first as ten `render` calls in sequence, then as one `renderAll` call.
  - Ten `png` renders, with no browser: 2.8 s to 3.9 s in sequence, and 3.2 s to 3.3 s in one batch. The batch gives no gain there.
  - Ten `webp` renders, each with its own browser: 8.4 s to 8.9 s in sequence, and 4.2 s to 4.8 s in one batch.
  - The measure of one shared browser was not made, because a shared browser is out of scope.

### Error positions

A `RenderError` can carry a `line` and a `column`. Each is one-based. A stage that does not know the position leaves the field unset. A stage never estimates a position.

- The `column` counts UTF-16 code units from the start of its source line. A tab counts as one unit. A character outside the Basic Multilingual Plane counts as two units. A line ends at a line feed.
- The `column` names the first code unit of the construct that the message names. An error with a `column` always has a `line`, and the column belongs to that line.
- `render` removes one byte order mark from the source before it passes the source to a stage. A column counts in the source after the removal.
- The position crosses the worker boundary with the code and the message.
- The text of the message does not change when an error gains a column.

| Stage | Line | Column |
|---|---|---|
| SysML tokenizer and parser | the line of the token where the parser stops | the column of that token. An error that the engine finds after it reads the whole source (an unknown name, a cycle) gives the position of the first token of the statement that holds the failure. An error at the end of the source has no column. |
| BPMN XML reader and BPMN mapper | the line of the construct that the message names | the first character of that construct. An error of the mapper gives the position of the `<` of its element. An error at the end of the source has no column. |
| DMN mapper | the line of the element that the message names | the position of the `<` of that element. A fault of the option `decision` or `view` has no position. |
| GraphML reader and GEXF reader | the line of the element that the message names | the position of the `<` of that element. A fault of the XML text has the position that the XML reader gives. A limit of a layout engine and a fault of an option have no position. |
| SCXML mapper | the line of the element that the message names. A bad target gives the line of its `transition`. | the `<` of that element. An error of the XML reader has the position that the BPMN row gives. |
| CMMN mapper | the line of the element that the message names. A bad reference gives the line of the element that holds the reference. | the `<` of that element. An error of the XML reader has the position that the BPMN row gives. |
| Modelica tokenizer and parser | the line of the token where the reader stops. A fault of a `connect` gives the line of its reference. | the column of that token. A fault at the end of the source has the position of the last token. |
| Mermaid native readers (class, state, sequence) | the line of the construct | the first character of the construct, after the white space at the start of the line. White space is each character that `String.prototype.trim` removes. |
| TeX package scan (`tikz`) | the line of the command that names the package or the library | the first character of that command (`\usepackage`, `\usetikzlibrary` or `\usepgflibrary`) |
| TeX engine (`tikz`) | the line of the `l.<n>` row of the log | none. The log shows the text that TeX read, with the tab and each non-ASCII character in the `^^` form, so the log holds no column. |
| DOT | the line in the message of Graphviz. The nesting limit gives the line of the `{` or the `<` that passes the bound. | none from Graphviz, because Graphviz gives no column. The nesting limit gives the column of that `{` or `<`. |
| Other stages | none | none |

### Check mode

`check` reads one source and returns its diagnostics. The call returns no output of a render. A model host calls it to correct a source before a render.

- The request has a `type` and a `source`. `check` reads these two fields only, so a native render request is also a check request. `check` takes no options: it reads each source with the strict grammar, as a render without `lenient`.
- `check` reads the request and the configuration as `render` does. A request that is not an object, an unknown input type and a source of the wrong kind reject with `E_INPUT`. A bad configuration rejects with `E_CONFIG`. A defect of the engine rejects with `E_INTERNAL`.
- Each fault of the source is a diagnostic, not a rejection. A source with no fault gives an empty list.
- `check` removes one byte order mark, then applies `maxSourceBytes`. A source over the limit gives one `E_LIMIT` diagnostic, and no worker starts.
- The reader of a stage runs in a worker, as a render does, with `timeoutMs` and `maxMemoryMb`. Each nesting limit and each limit of a stage (`maxMathChars`, `maxChemChars`, `maxCadNodes`, `maxCadFacets`) applies. A source over the time limit gives one `E_TIMEOUT` diagnostic.
- `check` makes no network request and starts no browser.
- A diagnostic with severity `error` means that a render of the source rejects. A source with no `error` diagnostic can still reject in a render, because some faults show only in a layout. The table of stages names these faults.
- The `message` of a diagnostic is the message of the `RenderError`, or the text of the warning, that a render gives for the same fault. The `line` and the `column` follow the rules of "Error positions".
- The diagnostics of a reader that continues are in the order of the source lines. Each warning comes after the errors.

#### Diagnostic codes

The list of codes is a public contract. A change or a removal of a code is a breaking change. A later release can add a code, so a caller must accept a code that it does not know. The package exports the list as `DIAGNOSTIC_CODES`.

| Code | Severity | Meaning |
|---|---|---|
| `E_INPUT` | error | The source has a fault of syntax or of a value. |
| `E_UNSUPPORTED` | error | The source needs a part that the stage does not hold, for example a math package. |
| `E_LIMIT` | error | The source is over a limit: the size, the nesting, the memory or a limit of a stage. |
| `E_TIMEOUT` | error | The check did not finish within `timeoutMs`. |
| `W_STAGE` | warning | The stage read the source and changed or ignored a part of it. A render gives the same text in `warnings`. |
| `I_NO_CHECK` | info | The stage of the source has no check. The diagnostic says nothing about the source. |

#### The check of each stage

A reader stops at its first fault, or it continues to the error limit. This table is the result of a read of each reader.

| Input | Reader | Faults in one call | Not found by the check |
|---|---|---|---|
| `dot` | The nesting scan of section "graph", then the parser of Graphviz, with no layout (`engine` `nop`). | One. The parser stops at the first syntax error. | A warning that only the layout gives, for example an unknown arrow type. |
| `mermaid` (class, state, sequence) | The native line readers. | Each fault. A reader continues after a line outside the grammar. | A fault of the DOT text that the class and state layouts write. |
| `mermaid` (other types) | None. The Mermaid library reads these types in the browser. | One `I_NO_CHECK`. | All faults. |
| `sysml` | The tokenizer, the parser and the name resolver. | One. The parser is a recursive descent with no recovery. | A fault of a view option, for example a `root` that names no part def. |
| `bpmn` | The XML reader, the BPMN mapper and the reader of the positions, with no layout. | One. The reader stops at the first fault. | A warning that only the layout or the SVG writer gives. |
| `scxml` | The XML reader and the SCXML mapper with its reference checks, with no layout. | One. The reader stops at the first fault. | A warning that only the layout gives. |
| `cmmn` | The XML reader and the CMMN mapper with its reference checks, with no layout. | One. The reader stops at the first fault. | A warning that only the layout gives. |
| `modelica` | The tokenizer and the parser with the checks of each class. | One. The parser stops at the first fault. | A fault of an option, for example a `class` that names no class, and a fault of the placement layout. |
| `newick` | The reader of the Newick grammar, with no layout. | One. The reader stops at the first fault. | A warning that only the layout gives, for example a branch with no length. |
| `geojson` | The GeoJSON reader, with no projection and no drawing. | One. The reader stops at the first fault. The message holds the path of the member. The diagnostic has no line. | A warning that only the drawing gives, for example a style value outside its pattern. |
| `dxf` | The reader of the DXF groups and the block expansion, with no layout. | One. The reader stops at the first fault. | A fault of the option `layers`, and a drawing with no entity to draw. |
| `wkt` | The WKT reader, with no projection and no drawing. | One. The reader stops at the first fault. The diagnostic has the line and the column of the token. | A warning that only the drawing gives. |
| `gpx` | The XML reader and the GPX mapper, with no projection and no drawing. | One. The reader stops at the first fault. The diagnostic has the line and the column of the element. | A warning that only the drawing gives. |
| `sdf` | The record reader, then the Molfile scan of each record. The toolkit does not load. | One fault of the record reader, or one fault for each record with a bad Molfile. | A fault that only the toolkit finds. A fault of an option. |
| `wavedrom` | The WaveJSON reader, with no drawing. | One. The reader stops at the first fault. The message gives the place: the signal, the edge or the key. | None that is known. |
| `vcd` | The VCD reader and the sampling of the default window, with no drawing. | One. The reader stops at the first fault. | A fault of an option, for example a name in `signals` that the dump does not declare. |
| `dmn` | The XML reader and the DMN mapper, with each decision table of the file and no layout. | One. The reader stops at the first fault. | A fault of the option `decision` or `view`. A warning that only the layout gives, for example a cell that the table cuts. |
| `graphml`, `gexf` | The XML reader, the reader of the format and the label selection, with no option and no layout. | One. The reader stops at the first fault. | A fault of an option, a limit of a layout engine and a warning that only the layout gives. |
| `plot` | The reader of the Plotly JSON subset. When the reader finds no fault, the plotter runs and the check drops its SVG. | Each fault of a key or a value in the reader. Text that is not JSON gives one. The plotter gives one. | None that is known. |
| `touchstone` | The Touchstone reader, with the default options. The check draws nothing. | One. The reader stops at the first fault. | A fault of an option, for example a `params` value that names no parameter of the file. |
| `jcamp` | The JCAMP-DX reader, then the plotter. The check drops the SVG. | One. The reader stops at the first fault. | None that is known. |
| `xyz`, `pdb`, `cif` | The reader of the type, with no bond search and no mesh. | One. The reader stops at the first fault. | A fault of the bond search or of the mesh, for example a count over `maxCadFacets`. |
| `cad` | The check of the CAD document, with no build of the solid. | One. The walk measures each node, so it stops at the first bad value. | A fault that only the build finds, for example a solid with no triangles. |
| `math` | The length check, the nesting scan and the TeX parser of MathJax, with no SVG output. | One. MathJax stops at the first error. | A glyph that the math font does not hold. |
| `mathml` | The strict XML reader and the MathML checker, with no MathJax load. | One. The reader and the checker stop at the first fault. | A glyph that the math font does not hold, and a fault that only MathJax finds. |
| `ipynb` | The nesting scan, `JSON.parse` and the reader of the notebook structure. The check reads no image and draws nothing. | One. The reader stops at the first fault. | A fault of a Markdown cell, of an image or of a formula. Only a render finds it. |
| `lean` | The source outline reader. | One. | Proof and type errors. |
| `yaml` | The data reader. | One. | Errors in the data rules of an application. |
| `tikz` | None. Only a run of TeX finds a fault. | One `I_NO_CHECK`. | All faults. |
| `html` | None. An HTML parser accepts each text. | One `I_NO_CHECK`. | All faults. |
| `step`, `iges`, `brep` | None. Only the import of the solid finds a fault. | One `I_NO_CHECK`. | All faults. |
| `stl`, `glb`, `obj`, `3mf` | None. Only the reader of the file finds a fault. | One `I_NO_CHECK`. | All faults. |
| `usda`, `usdz` | The USD text reader, with the checks of each mesh. For `usdz`, the archive reader runs first. The check draws nothing. | One. The reader stops at the first fault. | A fault of an output, for example a mesh that is not a closed solid for `dxf`. |
| `fits` | The header reader, with the size check of each data unit. The reader reads no pixel. | One. The reader stops at the first fault. | A fault of an option, for example an `hdu` or a column name. A fault of a data value of a table. |
| `las` | The header and record sizes. | One. The reader stops at the first fault. | A fault of a point. |
| `cdf` | The record reader, with the offset checks and the index of each variable. The reader reads no value. | One. The reader stops at the first fault. | A fault of a plot option, and a fault in compressed data. |

#### Diagnostics of a render

`render` returns its warnings in two forms. The field `warnings` holds the texts, as before. The optional field `diagnostics` holds one `W_STAGE` diagnostic for each text, in the same order. A text that starts with `line <n>:` gives that line. The field `diagnostics` is an addition: the field `warnings` does not change.

#### The text of a warning

One function, `returnedText` in `src/diagnostics.ts`, writes each warning and each error message that the engine returns. The function applies at the API boundary, to the field `warnings` and to the `W_STAGE` diagnostics of `render` and `renderAll`. The function also applies to the message of each diagnostic of `check`. The section "The text of an error" gives the rule for an error message. A stage writes its warnings and its errors as before.

- Each character of these sets becomes an escape. The rule names each set by a Unicode property, not by a list of ranges:
  - each control character (U+0000 to U+001F and U+007F to U+009F). The line feed is a control character.
  - each character with the property `Default_Ignorable_Code_Point`, for example a zero width character or a Hangul filler. The variation selectors (U+FE00 to U+FE0F and U+E0100 to U+E01EF) are in the set. The tag characters (U+E0000 to U+E007F) are in the set too.
  - each format character, with the general category `Cf`. The bidirectional control characters are format characters.
  - the line separator U+2028 and the paragraph separator U+2029.
  - each lone surrogate, with the general category `Cs`. A lone surrogate is a UTF-16 code unit from U+D800 to U+DFFF that is not part of a pair.
- A high surrogate and a low surrogate after it are one pair. A pair is one character outside the Basic Multilingual Plane, and the function does not change it. A low surrogate before a high surrogate gives two escapes.
- The escape of a character in the Basic Multilingual Plane is `\u` and four hexadecimal digits in upper case, for example `\u000A`. A lone surrogate has the same form, for example `\uD800`. The escape of a character outside that plane is `\u{`, the hexadecimal digits and `}`, for example `\u{E0041}`.
- The function changes no other character. A backslash stays as it is.
- After the escapes, a warning of more than 512 code points keeps its first code points and gets ` [N more]`. N is the number of code points that the function removed. The kept text leaves space for ` [N more]`, so the full text has 512 code points or fewer. The cut does not divide an escape, so the full text can have fewer than 512 code points.
- A warning with no such character and with 512 code points or fewer does not change.
- The output holds no character of the sets and is not too long. Thus a second pass of the function does not change the output. A test checks each code point, each lone surrogate and a set of generated texts.

#### The text of an error

The function `returnedText` also writes the message of each `RenderError` that leaves the public API:

- the rejection of `render`, `renderAll`, `check`, `capabilities` and `loadConfig`.
- the `error` of each failed item of `renderAll`.
- the message of each `error` diagnostic of `check`.

The rule is the rule of a warning, with a different bound:

- A message can hold text of the source, for example a name or a line. The escapes of the warning rule apply to it.
- After the escapes, a message of more than 2048 code points keeps its start and gets ` [N more]`, as a warning does.
- The function applies one time, at the API boundary. A stage writes its error as before.
- The `error` diagnostic of `check` has the message of the `RenderError` that a render gives for the same fault. Both messages go through the function.
- A message that the function does not change keeps its error object. Otherwise the caller gets a new `RenderError` with the new message. The new error keeps the code, the line, the column and the cause of the error. So `instanceof RenderError` and the code stay true for the caller.

The bound is 2048 code points, not 512, because some messages that the engine writes are longer than 512 code points:

- A measure of the full test suite of release 1.3.1 found 12323 error messages. Each message of more than 512 code points was one of two kinds.
- The first kind held text of the source. A member path of a CAD source had 360045 code points. A line of a Mermaid source had 40061 code points.
- The second kind was a time limit of the browser stage, with 550 code points. The message gives each step of the capture with its time. The message can also give the start of the browser and the first request that the page guard refused.
- An `E_INTERNAL` message gives a thrown value in up to 1000 characters (`MAX_THROWN_TEXT`), after a short start. A message can also give a path or an address of the configuration.
- The bound of 2048 keeps each message of the second kind whole. A message with a large part of the source becomes short.

#### The number of warnings

`render`, each item of `renderAll` and `check` return at most 101 warning texts: the first 100 warnings (`MAX_RETURNED_WARNINGS`) and one last text with a count. The cap applies at the API boundary, before the escape of each text.

- A list of 101 warnings or fewer does not change. A count in place of the last warning does not make the list shorter.
- A longer list keeps its first 100 warnings. One last warning, `N more warnings are not shown`, gives the number N of the warnings that the cap removed. The last warning of a Markdown document and of a notebook has the same form.
- The field `diagnostics` of a render follows the capped list. In `check`, the cap counts the `warning` diagnostics only. The count is one more `W_STAGE` diagnostic, with no line, after the last kept warning. This cap does not count an `error` or an `info` diagnostic.
- The worker applies the same function before it posts its result, so the structured clone of the result holds at most 101 warnings. A second pass does not change a capped list.
- A step can add warnings to a capped list. The parent adds the warnings of a failed cleanup. The PDF backends of Markdown and of the notebook add the warnings of the refused requests of the browser.
  - The added warnings go before the capped list, so the cap does not remove them.
  - A count line of an earlier cap is not a warning. Its number adds to the number of the next cap, so the last count stays true.
  - The singular form `1 more warning is not shown` of a document is also a count line.
- N counts warning texts. The Markdown documents, the notebooks and the SVG sanitiser keep 100 warnings and give one count of their own. Such a list alone has 101 texts, so the cap does not change it.
- A reader that gives a warning for each item can apply the same cap as it reads. A list of warning kinds from the source keeps the first 100 names. The reader counts each occurrence of other names. One warning gives this count.

#### The number of errors

A check keeps the first 100 errors that the reader finds. If the reader finds one more fault, the check stops. It gives the 100 errors in line order and one last error with the code `E_LIMIT` and no line. This limit is independent of the warning limit. A check with 100 faults gives no extra error.

#### SARIF output

`toSarif(diagnostics, options?)` writes a list of diagnostics as one SARIF 2.1.0 log. The function is pure: it reads no file and it starts no worker. A caller in CI gives the log to a code scanning tool.

- The log has one run. The tool driver has the name `sciengjs` and the version of the engine.
- The driver has one rule for each code of `DIAGNOSTIC_CODES`, in the order of the list. A result names its rule with `ruleId` and `ruleIndex`.
- The level of a result follows the severity: `error` gives `error`, `warning` gives `warning` and `info` gives `note`.
- The option `uri` names the file of the source. With a `uri`, each result has one location with that file. A diagnostic with a line adds the region: `startLine` and, when the diagnostic has one, `startColumn`.
- Without a `uri`, a result has no location, because a SARIF location needs a file.
- The run has `columnKind` `utf16CodeUnits`, as the column of a diagnostic counts UTF-16 code units.

### Structure output

The output format `json` gives the parsed source as data. A caller reads the nodes and the edges of a diagram with no read of an image. The MIME type is `application/json`.

The `json` output and the `./schemas/*` exports are experimental. A field can change in a minor release of the package. Each such change has an entry in the changelog. The label stays until the owner removes it, after the universal model decides the future form of the output.

- Each pair goes from an input type to `json`. The input types are `dot`, `mermaid`, `sysml`, `plot`, `csv`, `tsv`, `touchstone`, `jcamp`, `sdf`, `cad`, `newick` and `vcd`. The list continues with `fits`, `cdf`, `las`, `geojson`, `wkt`, `gpx`, `scxml`, `cmmn`, `modelica`, `dmn`, `xyz`, `pdb`, `cif`, `dxf`, `lean` and `yaml`.
- The Mermaid pair takes a class diagram, a state diagram or a sequence diagram. Each other Mermaid type rejects with `E_UNSUPPORTED`, because the browser stage gives no model.
- Each stage uses the reader that its drawing uses. Thus a source that rejects for `svg` rejects for `json` with the same error, and the warnings of the reader are the same.
- The output holds only data that the source gives or that the stage already computes. The output holds no layout position and no size of a drawing.
- The output starts no browser and makes no network request.

#### The structure schemas

Each output is one JSON object of one schema. The field `schema` names the schema, the field `version` holds its version, and the field `source` holds the input type.

| Schema | Inputs | Content |
|---|---|---|
| `graph` | `dot`, `mermaid` (class and state), `sysml`, `graphml`, `gexf`, `scxml`, `cmmn`, `modelica` | `directed`, `nodes`, `edges` and `groups` |
| `lean` | `lean` | `imports` and `declarations` |
| `yaml` | `yaml` | `value` |
| `sequence` | `mermaid` (sequence) | `actors`, `messages` and `notes` |
| `plot` | `plot`, `csv`, `tsv`, `touchstone`, `jcamp` | `traces` and `axes`; for `jcamp`, also `records` |
| `solid` | `cad` | `nodes`, `bounds`, `volume` and `area` |
| `tree` | `newick` | `nodes` |
| `records` | `sdf` | `records`, each with its data fields |
| `waveform` | `vcd` | `timescale`, `scopes`, `variables`, `window` and `signals` |
| `fits` | `fits` | `units`, see section "FITS structure output" |
| `las` | `las` | The tile header, see section "LAS point clouds" |
| `cdf` | `cdf` | `format`, `attributes` and `variables`, see section "CDF structure output" |
| `map` | `geojson`, `wkt`, `gpx` | `projection`, `bounds`, `features`, `positions` and `geometries` |
| `decision` | `dmn` | `nodes`, `edges` and `tables`, see section "DMN structure output" |
| `molecule` | `xyz`, `pdb`, `cif` | `atoms`, `bonds`, `counts`, and the optional `title` and `cell` |
| `drawing` | `dxf` | `units`, `layers`, `blocks`, `entities`, `skipped` and `bounds` |

The package ships each schema as a JSON Schema file (draft 2020-12). The source files are in `src/structure/schemas/`, and the build copies them into the output folder. The package exports each file as the subpath `./schemas/<name>.schema.json`. The name is `graph`, `sequence`, `plot`, `solid`, `tree`, `records`, `waveform`, `fits`, `cdf`, `las`, `map`, `decision`, `molecule` or `drawing`. The root export has the TypeScript types of the fourteen schemas, and the object `STRUCTURE_SCHEMAS` with the fourteen schemas. A test checks one output of each input against its schema file.

A field named `line` is the one-based source line of the item. A field that the source does not give is absent, never `null`.

The options of a structure output that change the content:

- The fields have the names and values of the request options. They are optional in version 1.
  An omitted option gives no new field. An explicit default value stays in the output.
- For CSV and TSV, `x` and `y` select columns, `type` selects the trace and
  `header` changes the column names and the first row of data.
- For Touchstone, `ports` gives the record size, `view` selects the quantity and its unit,
  and `params` selects the traces. The field `title` already holds the title of a table or Touchstone figure.
- For GraphML and GEXF, `label` selects the node attribute or the id.
- For plot, Mermaid and SysML, `lenient` permits the reader to skip an unknown key,
  construct or statement. Each warning for a skip gives the number of the skip and the total.
  A warning for a character change or an open block does not count as a skip.

The `graph` schema:

- `directed` is true when the edges have a direction. `name` is the name of the graph, when the source gives one. `diagram` is `class` or `state` for a Mermaid source, and the view for a SysML source and for a Modelica source. `direction` is the rank direction of a Mermaid source. `root` is the part def of a SysML `ibd` view.
- A node has an `id`. The optional fields are `label`, `kind`, `members` (the text rows of a class or of a definition), `attributes` and `line`.
- An edge has `from` and `to`, each the `id` of a node. The optional fields are `label`, `kind`, `fromPort`, `toPort`, `fromLabel`, `toLabel`, `attributes` and `line`.
- A group has an `id` and `nodes`, the list of the node ids of the group. The list includes the nodes of each group inside it. The optional fields are `label` and `parent`, the `id` of the group that holds it.
- `attributes` is an object of strings: the attributes of the source that have no field of their own.

The `graph` output of each input:

- DOT. Graphviz parses the source with the engine `nop`, which does no layout, and writes its `dot_json` format. The engine maps that text to the schema and never returns the Graphviz text. A node, an edge or a subgraph keeps its attributes as `attributes`. The engine drops each attribute that holds a position or a size, and each name that starts with `_`. For each assignment of a name that starts with `_` in the source, the JSON stage gives a warning with the name and the line. The warning limits apply. A default gives one warning at its assignment. The position and size names are `pos`, `bb`, `width`, `height`, `lp`, `lwidth`, `lheight`, `rects`, `xlp`, `head_lp` and `tail_lp`. A label is a field. The label of a node whose text is the default `\N` is absent. An empty label is absent. Each subgraph is one group. The attributes that the stage removes before a drawing (`image`, `stylesheet` and an unsafe font name) are also absent, with the same warnings. Graphviz gives a message when it has no width for a character of a label. The output draws no text, so the engine drops that message.
- Mermaid class diagram. Each class is a node with its member rows. Each relation is an edge. Its `kind` is the relation token of the source, and `attributes` holds `tail`, `head` and `stroke` (`solid` or `dashed`). The cardinalities are `fromLabel` and `toLabel`.
- Mermaid state diagram. Each state is a node. The start state has the `id` `[*]start` and the `kind` `start`, and the end state has the `id` `[*]end` and the `kind` `end`. Each transition is an edge.
- GraphML and GEXF. Section "GraphML and GEXF" gives the content, under "The structure output".
- SysML. The output is the graph of one view, with the options `view`, `root` and `lenient` of the drawing. The output of the `ibd` view keeps the option `root` as the field `root`. The `bdd` view gives each definition as a node with its `kind`, and the `part` and `specializes` edges. The `ibd` view gives the root as one group, and each part and each port of the root as a node. Each connection is an edge with its ports. The `requirements` view gives each requirement and each requirement definition as a node, and the `contains`, `defined by`, `specializes` and `satisfy` edges.

The `sequence` schema:

- An actor has `id`, `label` and `line`.
- A message has `from`, `to`, `text`, `token` (the arrow of the source), `dashed`, `arrowhead` and `line`. A message inside a block has `blocks`: the `type` and the `label` of each block around it, the outer block first. The messages are in the order of the source.
- A note has `position` (`left`, `right` or `over`), `actors`, `text` and `line`.

The `plot` schema:

- `title` is the title of the figure, when the source gives one.
- A trace has `type` (always `scatter` in this version), `points` (the number of its points), `xaxis` and `yaxis` (the ids of its axes). The optional fields are `name` and `mode`.
- An axis has `id` (for example `x` or `y2`) and `type` (`linear` or `log`). The optional fields are `title` and `range`, when the source gives them. The list holds each axis that a trace uses, then each other axis of the layout. The output gives no computed range.
- A `csv` or `tsv` source gives the figure that the table reader builds, with the options of the table.
- A `touchstone` source gives the figure that the Touchstone reader builds, with the options `ports`, `view`, `params` and `title`.
- A `jcamp` source gives the figure that the JCAMP-DX reader builds. The output adds the optional field `records`: the labelled data records of the file, in the file order. A record has `label`, `value` and `line`. The schema version stays 1, by the version rule.

The `solid` schema:

- `nodes` is the list of the nodes of the CSG tree, the parent before its children. The root is the first node. A node has a `type`. A node with children has `children`: the positions of its children in `nodes`. The list is flat, so that a deep tree needs no deep JSON.
- A node keeps the scalar fields and the vector fields of the source. The names are `name`, `color`, `size`, `center`, `radius`, `radius1`, `radius2`, `height` and `segments`. The other names are `twist`, `scale`, `divisions`, `degrees`, `offset`, `angles`, `factor` and `normal`. A `polyhedron` gives `points` and `faces` as counts. A `polygon` gives `points` as a count.
- `bounds` holds `min` and `max`, the corners of the bounding box of the built solid, in millimeters. `volume` is in cubic millimeters and `area` is in square millimeters. The mesh stage computes them with `manifold-3d`, as for the `md` report. A value that is not finite rejects with `E_INPUT`.

The `tree` schema:

- `nodes` is a flat list. The root is the first node, and a parent is before its children. A flat list has no nesting that grows with the depth of the tree.
- A node has the optional fields `name`, `length`, `support` and `children`. `children` holds the positions of the children in the list, in the sequence of the source. A node with no `children` is a leaf.
- `length` is the branch length of the source, also when the number is negative. `support` is the support value of an internal node.
- The output has no field for the layout. The option `layout` does not apply to the `json` output.

The `records` schema:

- `records` is the list of the records of the SD file, in the order of the file.
- A record has `number` (from 1), `line` (the source line of its first line), `atoms`, `bonds` and `fields`. The optional field `name` is the first line of its Molfile.
- `atoms` and `bonds` are the counts of the Molfile scan. The output holds no atom and no bond, because the scan does not keep them.
- A data field has `name`, `value` and `line`. The lines of a value are joined with a line feed. The list keeps the order of the record.
- The `json` output does not load the toolkit. Thus a Molfile that only the toolkit rejects gives a `json` output.

The `waveform` schema:

- `timescale` holds `value` (1, 10 or 100) and `unit` (`s`, `ms`, `us`, `ns`, `ps` or `fs`), when the dump gives a `$timescale` section.
- `start` and `end` are the first time mark and the last time mark of the dump. Each time of the output is a count of timescale units.
- `scopes` is the list of the scopes, the parent before its children. A scope has `name`, `kind` and `line`. A scope inside a scope has `parent`: the position of its parent in `scopes`. The list is flat, so that a deep tree needs no deep JSON.
- `variables` is the list of the variables, in the order of the dump. A variable has `name`, `type`, `size`, `code`, `path` and `line`. The optional fields are `range` and `scope`, the position of its scope in `scopes`.
- `window` holds `from`, `to` and `step`: the window that the options select, or the default window.
- `selection` holds the items of the option `signals`, in the order of the option, with no white space at their ends. The field is absent when the request gives no option `signals`.
- `signals` is the list of the selected signals. A signal has `name`, `path`, `size` and `wave`. `wave` has one character for each cell, with the characters `0`, `1`, `x`, `z`, `=` and `.` of section "WaveDrom". A vector has `data`: the hex text of each `=` cell, in sequence.
- The output takes the options `signals`, `from`, `to` and `step` of the drawing, and it gives the same warnings.

The `map` schema:

- `projection` is the value of the option `projection`, or its default. The output runs no projection, so it gives no warning for a cut latitude.
- `bounds` holds `west`, `south`, `east` and `north`: the smallest and the largest longitude and latitude of the source, in degrees. A source with no position has no `bounds`.
- `features` is the number of the features. A source that is one geometry counts as one feature.
- `positions` is the number of the positions of the source.
- `geometries` holds one count for each of the seven geometry types, with the type as the name. A part of a `Multi` type is not a count of its single type.
- The output holds no coordinate and no property of a feature.
- The output takes the option `projection` only, and it gives the warnings of the reader.
The `molecule` schema:

- `atoms` is the list of the atoms, in the order of the source. An atom has `element`, the symbol, and `position`, the x, y and z values in angstrom.
- An atom has the optional fields `label` and `residue`. `label` is the atom name of a PDB file or the label of a CIF file. `residue` is the residue name of a PDB file.
- `bonds` is the list of the bonds. A bond is a pair of positions in `atoms`, counted from 0, the smaller position first.
- The explicit bonds of a PDB file are first in the list. Each other bond is computed from the distance of its two atoms.
- `counts` holds `atoms`, `bonds`, `explicitBonds` and `elements`. `elements` gives the atom count of each symbol.
- `title` is the title of the source, when the source gives one.
- `cell` holds `a`, `b`, `c`, `alpha`, `beta` and `gamma` of a CIF file, and `vectors`: the three cell vectors in angstrom.
- The output has no field for the mesh. The options of the drawing do not apply to the `json` output.

#### The version rule

- The version of a schema is a positive integer. The first version is 1.
- A new optional field, a new value of `kind` and a new key of `attributes` do not change the version. A reader must ignore a field that it does not know.
- A removed field, a renamed field, a changed type and a changed meaning of a field raise the version by 1.
- A change of the engine that changes the output for the same source, with no change of the schema, is a change of behavior. The change log records it.
- The schema files do not forbid extra fields, as the second rule needs.

#### Limits and safety of the output

- Each string of the output, and each key, goes through the forbidden-character rule: a character that XML 1.0 forbids becomes U+FFFD. The render then gives the warning of that rule.
- A number that is not finite rejects with `E_INPUT`, because JSON has no text for it.
- An output over `maxMemoryMb` rejects with `E_LIMIT`. The writer counts the UTF-8 bytes of the text.
- The writer is one module, `src/structure/write.ts`. Each `json` backend gives its object to that module. The text has an indent of two spaces and ends with a line feed.
- The limits of the source stay the same. The limits are `maxSourceBytes`, the nesting limit, the limits of a CAD document and the limits of the table reader. The VCD reader has its own limits.

### Subpath exports

The package exports one subpath per stage. A caller that imports `@danielsimonjr/sciengjs/plot` loads no WASM.

| Subpath | Content |
|---|---|
| `.` | `render`, `check`, `capabilities`, the types, the configuration loader |
| `./graph` | DOT to SVG through Graphviz WASM |
| `./mermaid` | the Mermaid parsers and the native layouts |
| `./math` | LaTeX math to SVG and to MathML through MathJax, the MathML checker and MathML to SVG |
| `./tex` | WASM TeX, the bundle manager, DVI to SVG |
| `./plot` | the SVG plotter and the Plotly JSON reader |
| `./chem` | the source checks of SMILES and Molfile, the record reader of an SD file, and the structure drawing through OpenChemLib |
| `./sysml` | the SysML v2 parser and its views |
| `./wavedrom` | the WaveJSON reader, the layout and the SVG writer of the timing diagram |
| `./vcd` | the VCD reader, the sampling of a window and the SVG render through the WaveDrom stage |
| `./bpmn` | the strict XML reader, the BPMN 2.0 mapper and its DOT writer |
| `./scxml` | the SCXML mapper, its DOT writer, its graph structure and the SVG render |
| `./cmmn` | the CMMN mapper, its DOT writer, its graph structure and the SVG render |
| `./modelica` | the Modelica tokenizer and parser, the views, the DOT writer, the graph structure and the SVG render |
| `./lean` | the Lean 4 module outline reader |
| `./yaml` | the YAML data reader |
| `./newick` | the Newick reader, the tree layout and the SVG writer of the tree |
| `./dxf` | the DXF reader, the block expansion, the arc geometry and the SVG writer of the drawing |
| `./dmn` | the DMN mapper, the DOT writer of the requirements diagram and the SVG writer of the decision table |
| `./fits` | the FITS header reader, the image reader, the stretch routines, the PNG writer of a grey image, the table reader and the figure of a table |
| `./cdf` | the CDF record reader, the value reader, the time conversions and the mapper to a figure |
| `./network` | the GraphML reader, the GEXF reader, the graph model, its DOT writer and its structure output |
| `./geojson` | the GeoJSON reader, the two projections, the fit and the SVG writer of the map |
| `./mesh` | STEP, IGES, BREP and CAD to a mesh, the STL, glTF, OBJ, 3MF and USD readers (`readStl`, `readGlb`, `readObj`, `read3mf`, `readUsda`, `readUsdz`), the glTF, STL, 3MF and DXF writers, the DFM report, the SVG of the CAD drawing and the CAD builder. The name `molecule` holds the XYZ, PDB and CIF readers, the bond search and the mesh builder. The fourJS Math page comes from `render` only. |
| `./browser` | the Chrome DevTools Protocol client |
| `./html` | HTML to Markdown |
| `./raster` | SVG to PNG through resvg |
| `./schemas/<name>.schema.json` | the JSON Schema file of one structure output: `graph`, `sequence`, `plot`, `solid`, `tree`, `records`, `waveform`, `fits`, `cdf`, `las`, `map` or `decision` |

## Stages

A stage is a shared service that several backends use. Each stage loads on first use.

| Stage | Borrowed engine | Licence | What the engine writes |
|---|---|---|---|
| graph | `@viz-js/viz` (Graphviz compiled to WASM) | wrapper MIT; Graphviz EPL-2.0 | the adapters that turn Mermaid, SysML, BPMN, DMN, GraphML, GEXF, SCXML, CMMN and Modelica into DOT |
| math | `@mathjax/src` 4.x | Apache-2.0 | the request wrapper and the SVG clean-up |
| tex | the engine compiles `tex.web` (the TeX program source) with `etex.ch` to WASM | `tex.web` and `etex.ch`: the licences of their authors; the TeX packages: LPPL; the outline fonts: OFL or GFL (see "tex") | the Pascal to WASM compiler, the change files, the WASM host functions, the format build, the bundle manager, the package detection, the DVI to SVG converter with glyph paths |
| mesh | `occt-import-js` (OpenCascade, WASM); `manifold-3d` | LGPL-2.1; Apache-2.0 | the CSG document reader, the glTF, STL and 3MF writers, the fourJS Math viewer page |
| browser | the installed Chromium or Chrome | (system program) | the Chrome DevTools Protocol client |
| raster | `@resvg/resvg-wasm` | MPL-2.0 | the call wrapper |
| html | `parse5` | MIT | the HTML to Markdown converter |
| plot | (none) | (none) | the plotter, the tick algorithm, the Plotly JSON reader |
| wavedrom | (none) | (none) | the WaveJSON reader, the layout and the SVG writer of the timing diagram, and the VCD reader with its sampling |
| newick | (none) | (none) | the Newick reader, the tree layout and the SVG writer of the tree |
| fits | (none) | (none) | the FITS reader, the stretch routines, the PNG writer of a grey image and the table reader |
| dxf | (none) | (none) | the DXF reader, the block expansion and the SVG writer of the drawing |
| cdf | (none) | (none) | the CDF record reader, the value reader, the time conversions and the mapper to a figure of the plot stage |
| geojson | (none) | (none) | the GeoJSON reader, the two projections, the fit and the SVG writer of the map |
| markdown | (none) | (none) | the Markdown reader and the document builder, and the notebook reader with its ANSI remover and its image checks |
| chem | `openchemlib` (OpenChemLib compiled to JavaScript) | BSD-3-Clause | the source checks, the limits and the clean-up of the SVG |

`three` (MIT) loads inside the viewer page. `three` is not a Node dependency of the engine.

The `@viz-js/viz` npm package declares MIT and ships no Graphviz licence file. The engine package ships `THIRD_PARTY_NOTICES.md` with the EPL-2.0 notice of Graphviz, the LGPL-2.1 notice of OpenCascade and the MPL-2.0 notice of resvg. The notices also give the licence of `tex.web`, the LPPL of the TeX packages and the font licences. The LGPL and MPL parts stay separate, unmodified WASM files. The notices also hold the BSD-3-Clause notice of OpenChemLib.

### graph

- Input: DOT text. Output: SVG text.
- The layout engine is a parameter of the stage, with the default `dot`. Only the `graphml` and `gexf` inputs pass another engine. Section "GraphML and GEXF" lists the engines.
- The Graphviz WASM build has no file system access and no network access. An `image`, `URL` or `href` attribute cannot fetch a file. The backend still removes `image` attributes and reports a warning, because the SVG would reference a file that the reader does not have. The backend also removes `stylesheet` attributes with a warning, because a viewer loads the style sheet of an `xml-stylesheet` instruction from its address. Any `xml-stylesheet` instruction in the output is removed too. A `URL` or `href` attribute stays as a hyperlink in the SVG only in three cases. The value is a fragment, a relative path, or an `http`, `https` or `mailto` URL. A viewer follows it only when a person clicks it.
- Graphviz writes a font name into the SVG with no escape. A font value is safe when each character is a letter, a digit, a space or one of `, . _ + -`. The backend removes each `fontname` and `labelfontname` attribute whose value is not safe. It also removes each such `FACE` attribute of an HTML-like label. Each removal gives a warning.

#### The nesting limit of a DOT source

Graphviz WASM has a small stack. A deep nest fills the stack. The module then fails with a WASM trap, stops in a loop or writes a wrong output. Its memory then stays broken for the next call. A scan of the DOT source thus rejects a deep source with `E_LIMIT` before Graphviz reads the source.

- The scan reads the text that Graphviz reads, in one linear pass. The scan counts two kinds of levels:
  - The subgraphs and the elements of HTML strings. Each `{` in the body of a graph adds one level, and each `}` removes one. Each open element of an HTML string adds one level. The bound is `DOT_MAX_NESTING`, 100 levels.
  - The fields of a record label. Each `{` of one quoted string adds one level, and each `}` removes one. Strings that `+` joins are one string. The bound is `DOT_MAX_RECORD_NESTING`, 1000 levels.
- The scan reads the text as the lexer of Graphviz reads it:
  - A quoted string ends at the next quote character. A backslash makes the next character a part of the string.
  - An HTML string starts at `<` and ends at the `>` that closes the first `<`.
  - A comment starts with `/*` and ends with `*/`. A comment also starts with `//` or `#` and ends at the line feed.
  - The braces of a quoted string, of an HTML string or of a comment add no subgraph level.
- In an HTML string, an end tag gives one level back. A self-closing element, a comment, a CDATA section and a processing instruction add no level.
- The message names the construct and the bound. The error has the line and the column of the `{` or the `<` that passes the bound.
- The limit applies to each path of the `dot` input: `json`, `svg`, `png`, `pdf` and the check. The functions `checkDot`, `dotToGraph` and `dotToSvg` apply the limit, also through the subpath `./graph`.
- The scan also reads the DOT text that a stage writes from its model. The stages are SysML, BPMN, SCXML, CMMN, DMN, Modelica, Mermaid and the network stage.
  - The bound of the subgraphs and of the HTML elements is `MODEL_DOT_MAX_NESTING`, 128 levels. The bound of the record fields is `DOT_MAX_RECORD_NESTING`.
  - The reader of a stage does not bound the depth of the drawing. A CMMN case holds a chain of stages with a flat XML source. A BPMN source adds the levels of nested lanes to the levels of nested sub-processes.
  - The message is "the drawing nests deeper than 128 levels". The error has no line and no column, because the DOT text is not the source of the caller.
- In an HTML string, the scan also reads the record fields:
  - Each `{` that has no backslash before it adds one level of a record label, and each `}` removes one. Graphviz reads the HTML string of a record shape as a record label.
  - `+` joins an HTML string as it joins a quoted string.
  - The scan finds the end of a tag past the quoted values of its attributes. A `>` in a quoted value does not end the tag.
- The byte order mark U+FEFF is a blank of the lexer, as in Graphviz. A byte order mark next to `+` thus does not stop a join.

The measurements (issue 285):

- The measurements used `@viz-js/viz` 3.31.0, which holds Graphviz 16.1.0, with Bun 1.4.4 and with Node 22.23. Both runtimes failed at the same depths, with a difference of one level or less.
- A binary search with a new process for each probe found the lowest depth that failed. A probe failed with an error, a wrong output or a broken module after the call.
- The table gives the lowest depth that failed, in levels. A dash marks a path that the search did not try.
- Near the failure depth of a record label, the result changes from one depth to the next. The table gives the lowest depth that failed in the search.

| Nest | `json` (`nop`) | check (`nop`) | `dot` | `fdp` | `neato`, `circo`, `twopi` |
|---|---|---|---|---|---|
| Subgraphs, also anonymous braces | 2066 | 3332 | 3332 | 1393 | 3332 |
| Clusters | 2079 | 3332 | 260 | 208 | 3332 |
| Clusters with a text label | 2079 | - | 256 | 208 | - |
| Clusters with an HTML label | 2079 | - | 226 | 204 | - |
| Tables in one HTML label of a node | 91 | 91 | 92 | 92 | 92 |
| Tables in one HTML label of a cluster | - | - | 83 | - | - |
| Fields of one record label | 2078 | 2064 | 2031 | 2049 | 2049 |

- At 3332 levels, the parser of Graphviz stops with the message "memory exhausted". The drawing is then empty, with no error.
- Nested `<b>` elements did not fail up to 100000 levels. Nested tables are the deep case of an HTML string.
- The rule of the bound: the largest round number that is 1.5 times or more below the lowest depth that failed.
  - The subgraphs and the HTML elements: the lowest depth is 204, so the bound is 100. A table adds three levels (`table`, `tr` and `td`), so 83 nested tables are 250 levels.
  - The record fields: the lowest depth is 2031, so the bound is 1000.
- Clusters with nested tables in a cluster label did not fail at 150 levels in total. The paths were `json`, the check, `dot` and `fdp`.
- Before the limit, 1000 nested subgraphs gave a drawing and a graph. A source with 101 nested subgraphs now rejects. Nested clusters fail at 204 to 260 levels, and the scan cannot know which subgraph is a cluster. So one bound applies to each subgraph.
- The bound of the DOT text of a model: clusters failed at 204 levels or more. The bound is 128 levels, 1.5 times below.
  - The model writers put a text label on most clusters. The measurements of the drawings of the stages gave these failures with `dot`. A CMMN chain of 255 stages, with names, nests 256 clusters and failed. A BPMN source with 100 nested lanes and 160 nested sub-processes nests 260 clusters and failed. A CMMN chain of 254 stages and SCXML at the bound of its reader, 254 clusters, passed.
  - A drawing of 128 clusters with a text label or an HTML label passed with `dot` and `fdp`.
  - Before the limit, an SCXML chart of 255 nested states and a CMMN chain of 256 stages without names gave a drawing. A drawing deeper than 128 levels now rejects.

### browser

- The client speaks the Chrome DevTools Protocol over the built-in `WebSocket` of Node 22 and Bun. The client has no npm dependency.
- The browser path comes from `SCIENG_BROWSER`, else the `browser` key of the configuration file. The client does not search for a browser. A missing path rejects with `E_STAGE_MISSING`.
- Each render starts the browser with a new temporary profile, headless, with no extensions.
- On Windows, the new profile holds the preference `password_manager.os_password_last_changed`, with the time of the render. Without this preference, the browser logs on one time with an empty password, to test if the password is blank. Windows counts each failed logon for the lockout of the account.
- Each render starts the browser with these forced flags. Each flag closes one route off the host:
  - `--proxy-server` names a proxy in the engine process. The proxy refuses every connection, records each attempt and forwards nothing.
  - `--proxy-bypass-list=<-loopback>` sends loopback connections through the same proxy.
  - `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1` stops every DNS lookup.
  - `--webrtc-ip-handling-policy=disable_non_proxied_udp` and `--force-webrtc-ip-handling-policy=disable_non_proxied_udp` keep WebRTC on the proxy. A WebRTC connection then sends no UDP datagram. A test on the browser build proves the first flag. On the tested build, the second flag alone lets STUN and TURN datagrams out. The client keeps both flags, because the build decides which name it reads.
  - `--disable-quic` stops QUIC, so no HTTP/3 or WebTransport session uses UDP.
  - `--disable-background-networking`, `--disable-component-update`, `--disable-sync`, `--no-pings` and `--disable-component-extensions-with-background-pages` stop the requests that the browser makes by itself.
- The client never passes `--no-sandbox`. A host where the browser sandbox cannot start rejects the render with `E_STAGE_MISSING`.
- The viewer page of the mesh stage draws with WebGL. A browser with no graphics hardware draws WebGL in software, with SwiftShader. A newer Chrome build does not start SwiftShader by itself: the page then gets no WebGL context, and the render fails. For a viewer page only, the client adds `--use-angle=swiftshader` and `--enable-unsafe-swiftshader`. The page of a viewer render is the page that the engine builds, with its pinned modules. Each other render, also `html` to `png` of a source from the caller, starts with no such flag.
- The browser starts its crash handler also with `--disable-breakpad` and `--disable-crash-reporter`. The client sets `BREAKPAD_DUMP_LOCATION` to a folder in the profile, so on each system the crash database is in the job folder. Chrome on Linux and macOS puts its singleton socket in a folder of the system temporary folder. The profile holds a link to that socket. Chrome removes the folder only at a clean exit. Before the removal of a profile, the engine reads that link and removes the folder that it names. The engine selects the folder by the link of its own profile, never by a name pattern. The handler keeps uploads off, because a new profile gives no consent. A gate reads the settings file of the database during a render. It checks that uploads are off and that no upload was tried. It also checks that no crash folder of the user account changed.
- The environment of the browser holds no copy of the Windows variable `__COMPAT_LAYER`, in any letter case. Edge reads the variable. Edge then starts itself again, and the first process exits with 0 before it publishes its DevTools port. The second browser has the flag `--edge-skip-compat-layer-relaunch` and a parent that is not a process of the client. The kill of the tree and the record of the process id miss that browser. A browser and a job folder then stay after the render. Chrome does not read the variable. The client removes the variable from its copy of the environment only, and it never changes the environment of the host. A test sets the variable and renders with Edge.
- The record of refused requests keeps the first `MAX_BLOCKED_URLS` (1000) addresses, each cut to 2048 characters. The field `blockedCount` of the result counts every refused request. The field is additive.
- The client intercepts every request through the `Fetch` domain. The client fulfils two kinds of request from the process. The first is the page that the client loads. The second is each exact pinned URL in the asset list of the engine. The list holds the Mermaid and fourJS Math builds. The `html` output of `plot` names a pinned Plotly URL, but the list holds no Plotly file, so the client does not fulfil that URL. No engine page names a KaTeX build or a WaveDrom build. The client fulfils a pinned URL with the local copy in the engine package. The client refuses every other network request and every other `file:` request.
- A page keeps its pinned CDN URLs, so the page also works in a normal browser. With the forced flags and the `Fetch` interception, a render sends no request and opens no connection out of the process. See `docs/analysis/t4-browser.md`.
- The client adds a second layer for WebRTC. Before a page, a frame in another process or a pop-up runs, the client adds a script to each new document of that target. The script removes the WebRTC interfaces (`RTCPeerConnection`, `webkitRTCPeerConnection`, `RTCDataChannel` and the related `RTC` interfaces) and `WebTransport`. A fresh `about:blank` frame of the same process is a new document of the target too, so the script also runs there. The launch flag is the first layer. The script layer is a second layer only: a defect in one layer does not open the route.
- The page that the client loads has an origin that is not secure (`http://sciengjs-page.invalid/`). The browser then gives the page no service worker and no `WebTransport`.
- Egress routes. Each route has a test that renders a page through the public render against a TCP and a UDP listener on 127.0.0.1. Each test sees zero connections and zero datagrams.

  | Route | First layer | Second layer |
  | --- | --- | --- |
  | HTTP and HTTPS requests of every kind (subresource, fetch, XHR, frame, pop-up, EventSource, beacon, keepalive fetch, `<a ping>`, CSS and font loads, preload, prefetch) | `Fetch` interception refuses the request | the refusing proxy |
  | WebSocket (`ws` and `wss`) | the refusing proxy | `--host-resolver-rules` for a host name |
  | DNS prefetch and preconnect | `--host-resolver-rules` and the refusing proxy | `Fetch` interception for the request that follows |
  | WebRTC STUN and TURN over UDP | `--webrtc-ip-handling-policy=disable_non_proxied_udp` | the script removes the WebRTC interfaces |
  | WebRTC TURN over TCP | the refusing proxy | the script removes the WebRTC interfaces |
  | WebTransport and QUIC | no `WebTransport` on an origin that is not secure | `--disable-quic` and the script |
  | Service worker | no service worker on an origin that is not secure | `Fetch` interception |
  | Shared and dedicated worker | `Fetch` interception of the page session | the refusing proxy |
  | Prerender and speculation rules | `Fetch` interception | the refusing proxy |
  | FTP, `gopher` and other schemes | the browser has no handler; `Fetch` interception | the refusing proxy |
  | Proxy auto-config | the client never passes a PAC flag; a page cannot set one | none needed |
  | Requests of the browser itself | `--disable-background-networking` and the related flags | the refusing proxy |

- Loopback does not prove three things. The tests cannot show a datagram to a multicast address (WebRTC mDNS). They cannot show a packet to an address off the host. They cannot show a query to the DNS resolver of the system. The second layer removes the WebRTC interfaces, so no page can start a WebRTC session to any address.
- Content-Security-Policy. The engine builds a page from its SVG for each pdf of dot, math, mathml, plot, sysml, wavedrom, vcd, bpmn, dmn, newick, tikz and CAD. It builds the same page for each pdf of native Mermaid. The pdf of graphml, gexf, geojson, scxml, dxf and modelica has the same page. That page carries the policy `default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:` in a `meta` element before the SVG. The client sends the same policy as a response header of the page. No script runs and no resource loads, also when an SVG gets past the sanitiser. A user page of `render_html` gets no such policy, because it can need script. The engine pages that run a pinned build (Mermaid, Plotly, KaTeX, WaveDrom, fourJS Math) need script too. The request guard and the launch flags are the control there.
- A test proves the block: a page that requests an unlisted image and an unlisted script records two refused requests. A second test renders a `render_html` page with each block type under the block and checks that each block draws.
- Outputs: a PNG screenshot of the page or of one element; a PDF through `Page.printToPDF`.
- The document under capture is the first document of the page. A navigation of the main frame away from that document rejects the render at once with `E_INPUT`. The message names the cause: a script or a link, a form submit, a refresh or a reload. A navigation inside the document (a fragment or `history.pushState`) stays. The engine refuses the navigation and does not capture the first document. The first document can be half gone when the browser starts the new navigation.
- A pdf of a page that the engine builds from its own SVG gets the page size of the diagram box. The caller gives this fact as data with the request. A user page of `render_html` that holds the element `sciengjs-diagram` keeps the default page size. A diagram box with a side over 16384 CSS pixels rejects with `E_LIMIT` before the print.

#### WebP and JPEG output

- The measure of issue 202 looked for a path to WebP and JPEG with no new dependency.
  - The raster stage (resvg) writes PNG only. An encoder in WASM is a new dependency, so that path is closed.
  - The browser writes both formats: `Page.captureScreenshot` of the DevTools protocol takes `format` and `quality`. That path needs no dependency.
- Measured with Chromium on the development machine: one `dot` graph of 40 nodes, drawn at 2607 by 1363 pixels.

| Output | Path | Bytes | Time | First bytes |
|---|---|---|---|---|
| png | raster stage | 266307 | 0.6 s to 1.2 s | `89 50 4E 47` |
| png | browser | 322911 | 0.9 s to 1.4 s | `89 50 4E 47` |
| webp, quality 90 | browser | 151314 | 2.1 s to 2.2 s | `RIFF`, then `WEBP` at byte 8 |
| jpeg, quality 90 | browser | 288184 | 1.2 s to 1.5 s | `FF D8 FF` |

- The formats `webp` and `jpeg` exist for each input type that has `png`. Each such pair needs the browser stage. With no browser, the pair rejects with `E_STAGE_MISSING`.
- Some pairs get their `png` as a browser screenshot: `html`, `step`, `iges`, `brep`, `cad` and the Mermaid types of the browser. Such a pair captures the same page in the other format.
- The `fits` pair has its own path for an image: an SVG that holds the PNG of the image. See section "FITS image".
- A table of a `fits` file uses the path of the plot pairs. See section "FITS table".
- A pair whose `png` comes from the raster stage draws the SVG of its stage first. The browser then shows that SVG on an engine page and captures the box of the diagram.
  - The engine page is the page of the `pdf` pairs. The page has the same Content-Security-Policy, so no script runs and no resource loads.
  - The browser draws text with the fonts of the host, as for `pdf`. The `png` of the raster stage uses the bundled font, so the glyphs can differ.
  - The raster stage counts 72 units for each inch. The browser counts 96. The capture multiplies a root size in `pt`, `pc`, `in`, `mm` or `cm` by 0.75. So the image has the pixel size of the `png`, to one pixel for each side.
- The background of the page is white. JPEG has no transparency, so each pixel that the diagram does not paint is white. WebP gets the same white background, so that the two formats agree.
- Options: each option of the `png` pair, and `quality`.
  - `quality` is a whole number from 1 to 100. The default is 90. A larger number gives a larger file with less loss.
  - `scale` is a number above 0 and not more than 8, for each input type. The default is 1. The raster stage has no such upper limit, but the scale is here the device scale of the browser.
- Limits. Each limit rejects before the capture:
  - An image of more than 67108864 device pixels rejects with `E_INPUT`, as a `png` of the browser stage.
  - An image whose RGBA pixels need more than `maxMemoryMb` megabytes rejects with `E_LIMIT`, as a `png` of the raster stage.
  - A `webp` side of more than 16383 pixels rejects with `E_LIMIT`. A `jpeg` side of more than 65535 pixels rejects with `E_LIMIT`. The two formats cannot hold a longer side.
  - A side of less than 1 pixel rejects with `E_INPUT`, and the message names the option `scale`.
- The MIME types are `image/webp` and `image/jpeg`.

### math

- Input: LaTeX math. Output: standalone SVG with the glyphs as paths.
- The `mhchem` extension handles `\ce{}`. Plain math never goes to the tex stage.
- A formula with a tag (`\tag`, `\tag*`, or a tag in an `align`, a `gather` or a `multline`) gives a picture. A tag is not a fault of the source.
  - The measure: for a tag, MathJax draws a table of full width. The outer `svg` element has the width `100%` and no `viewBox`. The attribute `data-mjx-viewBox` holds the box. The style holds `min-width`, the smallest width at which the formula and the tags do not touch.
  - The measure: the outer element holds two inner `svg` elements. The first holds the formula, with `preserveAspectRatio="xMidYMid"`. The second holds the tags, with `preserveAspectRatio="xMaxYMid"`. Each one has a `viewBox` of width 1 and of the height of the outer box.
  - The measure: the options `displayAlign`, `displayIndent`, `tags`, `tagSide` and `tagIndent` move the parts, and the width stays `100%`. The SVG output has no option that gives a fixed container width: a `containerWidth` in the call changes nothing.
  - The measure: an `equation` environment gets no automatic number, because the option `tags` is `none`. Its SVG has a size, and the fix does not change it.
  - The decision: the math stage draws the formula at the smallest width that MathJax states. The formula is at the center and each tag is at the right edge. The owner can change this decision.
  - The stage changes each inner `svg` element into a group with a horizontal shift. The result holds one `svg` element, a `viewBox` in glyph units and a size in pixels, as each other math picture does.
  - The stage reads the layout strictly. A layout that the stage does not know rejects with `E_UNSUPPORTED`, and the message names `\tag`. No tag gives `E_INTERNAL`.
  - The options of MathJax do not change, so a formula with no tag keeps its bytes.

#### MathML

- MathML is the W3C standard for a formula as data. The stage writes MathML from LaTeX math, and it reads MathML.
- The output format `mathml` exists for the input type `math` only. Its MIME type is `application/mathml+xml`.
- The input type `mathml` takes presentation MathML as XML text. The outputs are `svg`, `png` and `pdf`. The browser stage adds `webp` and `jpeg`.
- MathJax holds a MathML input and a MathML serializer. The feature adds no dependency.
- Out of scope: content MathML, and MathML in a Markdown document.
- Decisions of this increment. The owner can change each decision:
  - The owner asked for the feature. That request is the record of the demand.
  - The output has `display="block"` on its root, because the math stage draws each formula in display style.
  - A named entity such as `&InvisibleTimes;` rejects. The stage holds no table of entity names.
  - An `annotation` element rejects, and the stage does not remove it with a warning.
  - The element limit and the text limit use the configuration value `maxMathChars`. The stage adds no configuration name.

##### The measure of the MathJax output

- The measure of issue 223 wrote the internal tree of MathJax as MathML, for the 6 sources of the math corpus and 14 more sources.
- The 6 corpus sources give 11568 characters with 20 element names. The names are `math`, `mrow`, `mi`, `mn`, `mo`, `mtext`, `mspace`, `mfrac`, `msqrt`, `mstyle`, `mpadded`, `mphantom`, `msub`, `msup`, `msubsup`, `munder`, `munderover`, `mtable`, `mtr` and `mtd`.
- The other sources add `mover`, `mroot`, `menclose` and `mlabeledtr`. The command `\tag` gives `mlabeledtr`.
- The serializer writes each character outside ASCII as a numeric reference, for example `&#x2211;`. The output is ASCII text.
- The tree holds items that have no meaning for another reader. The output must not hold them:
  - Each element has `data-latex` with its TeX source. Many elements have a `data-mjx-` attribute, for example `data-mjx-texclass`.
  - `\eqref` and `\ref` give an `mrow` with `href` and `class`. A row with a tag gives an `mtd` with `id`.
  - A TeX error gives an `merror` element with the message. No exception comes from MathJax.
  - mhchem writes its arrows as private-use characters, for example U+E429 for the arrow of `->`.
- The MathML input of MathJax accepts more than the stage permits:
  - It reads `href` and gives a link in the SVG. It reads `mglyph` and gives an `image` element with the `src` value.
  - `maction` fails with a `TypeError`. An entity name that MathJax does not hold starts a file load.
  - A wrong number of children gives an `merror` element. An unknown element name gives an exception.
  - Some bad values give an SVG with no size, for example `scriptlevel="x"`, `mathsize="0"` and `form="zz"`.
  - Inline math breaks into more than one SVG at a line break.
  - MathJax copies an attribute to the SVG group of its element when the element defines no such attribute. An example is `stretchy` on `mstyle`.
- So the stage checks each element, each attribute and each value before MathJax reads the source.

##### The output `mathml`

- The writer is `src/math/mathml-write.ts`. The backend runs the checks of the `math` input: the length check, the nesting scan and the package check. It then runs the TeX parser, as the SVG backend does.
- A TeX error rejects with `E_INPUT`, as for `svg`. The output never holds an `merror` element.
- The output is presentation MathML. The root is `math` with `xmlns="http://www.w3.org/1998/Math/MathML"` and `display="block"`.
- The writer keeps an attribute only when the attribute table of the input holds its name and accepts its value.
  - So the output holds no `href`, no `class`, no `id`, no `style`, no event attribute and no `data-` attribute.
  - The output holds no `maction` element and no script.
- The writer replaces each private-use arrow of mhchem with the standard arrow that the SVG draws for it.
  - Each other private-use character (U+E000 to U+F8FF) rejects with `E_UNSUPPORTED`. Such a character has no meaning for another reader.
- The output goes through the forbidden-character rule. A changed character gives the warning of that rule.
- The output does not show a glyph that the math font does not hold. Only the SVG output finds that fault.
- The pair takes no option.
- A test reads each output of the corpus with the strict XML reader and with the MathML checker of the input.
  - A source with `\tag` gives `mlabeledtr`, which the input does not read. The `svg` pair draws such a source at the smallest width of MathJax.

##### The input `mathml`

- The strict XML reader of section "The XML reader" reads the source first. So a DOCTYPE, each entity declaration and each processing instruction reject.
  - A named entity rejects with `E_INPUT`. The message tells the writer to use the character or a numeric reference, for example `&#x2062;`.
- The checker (`src/math/mathml.ts`) then walks the tree with an explicit stack. It loads no MathJax module.
- Each rejection of the checker gives `E_INPUT` with the line and the column of the element.
- The root must be `math` in the namespace `http://www.w3.org/1998/Math/MathML`. Each element must be in that namespace. The checker never compares a prefix.
- The permitted elements are these 29:
  - `math`, `semantics`, `mrow`, `mstyle`, `mpadded`, `mphantom`, `mfenced`, `menclose`, `msqrt`, `mroot`, `mfrac`;
  - the token elements `mi`, `mn`, `mo`, `mtext` and `ms`, and the empty elements `mspace`, `none` and `mprescripts`;
  - `msub`, `msup`, `msubsup`, `munder`, `mover`, `munderover`, `mmultiscripts`;
  - `mtable`, `mtr` and `mtd`.
- Each other element rejects. Some examples are `maction`, `annotation`, `annotation-xml`, `mglyph`, `merror`, `mlabeledtr`, `mstack` and each content element.
- The structure rules:
  - `math` is the root only. A `semantics` element has one child, so each annotation rejects.
  - A token element has text and no child element. An empty element has no text and no child.
  - Each other element has no text, only white space.
  - `mfrac`, `mroot`, `msub`, `msup`, `munder` and `mover` have 2 children. `msubsup` and `munderover` have 3.
  - `mtr` is a child of `mtable` only, and `mtd` is a child of `mtr` only. An `mtable` holds only `mtr`, and an `mtr` holds only `mtd`.
  - `none` and `mprescripts` are children of `mmultiscripts` only. An `mmultiscripts` has a base first, and not more than one `mprescripts`.
- An attribute must have no namespace, and the attribute table must hold its name. The table has 53 names in 8 kinds:

| Kind | Value | Attributes |
|---|---|---|
| boolean | `true` or `false` | `displaystyle`, `stretchy`, `symmetric`, `fence`, `separator`, `accent`, `accentunder`, `movablelimits`, `largeop`, `bevelled`, `equalrows`, `equalcolumns` |
| integer | a whole number of 1 to 3 digits; `scriptlevel` can have a sign | `scriptlevel`, `rowspan`, `columnspan` |
| length | 1 to 64 items with spaces between them; each item is a number with an optional sign and an optional unit, or a space name | `width`, `height`, `depth`, `lspace`, `rspace`, `voffset`, `minsize`, `maxsize`, `linethickness`, `rowspacing`, `columnspacing`, `columnwidth`, `framespacing`, `indentshift` |
| size | one number above 0 with an optional unit, or `small`, `normal` or `big` | `mathsize` |
| words | 1 to 64 items with spaces between them; each item is a word of small letters and hyphens, or a whole number with an optional sign | `columnalign`, `rowalign`, `columnlines`, `rowlines`, `frame`, `notation`, `linebreak`, `side`, `align`, `numalign`, `denomalign`, `indentalign` |
| one of a list | `display`: `block`, `inline`. `dir`: `ltr`, `rtl`. `form`: `prefix`, `infix`, `postfix`. `mathvariant`: the 14 names below. | `display`, `dir`, `form`, `mathvariant` |
| colour | `#` and 3, 4, 6 or 8 hexadecimal digits, or a name of 1 to 32 letters | `mathcolor`, `mathbackground` |
| text | not more than 16 characters | `open`, `close`, `separators`, `lquote`, `rquote` |

- A number has not more than 6 digits before and after its point. The units are `em`, `ex`, `px`, `pt`, `pc`, `in`, `cm`, `mm`, `%`, `width`, `height` and `depth`.
- The space names are `thin`, `medium`, `thick`, `infinity`, `auto`, `fit` and the 14 names of MathML that end with `mathspace`.
- The 14 names of `mathvariant` are `normal`, `bold`, `italic`, `bold-italic`, `double-struck`, `bold-fraktur`, `script`, `bold-script`, `fraktur`, `sans-serif`, `bold-sans-serif`, `sans-serif-italic`, `sans-serif-bold-italic` and `monospace`. The math font holds no other variant.
- So each of these rejects: `href`, `xlink:href`, `id`, `class`, `style`, `alttext`, `src` and each event attribute such as `onclick`.
- `display` is an attribute of the root only.
- The limits. Each one rejects with `E_LIMIT`:
  - The limits of the XML reader apply: 256 nested elements, and the lengths of a name, a value and a text.
  - A source with more than `maxMathChars` elements rejects. The default is 8000.
  - The text of all token elements has not more than `maxMathChars` characters in sum.
  - Measured on the development machine: a row of 8000 `mo` elements draws in 1.3 s. A table of 2600 rows draws in 0.6 s.
  - Measured: 250 nested `msqrt`, `msup`, `mfrac` or `mrow` elements draw in less than 0.3 s.
  - A test draws 254 nested elements of 7 kinds through the worker.
- The checker writes the checked tree as new MathML text. MathJax reads that text, and never the source.
  - The text holds only the permitted elements and attributes. The writer escapes `&`, `<`, `>` and `"` in each text and each value.
  - The root of the text always has `display="block"`. An `mstyle` element in the root holds the display style of the source.
  - So a source with no `display="block"` gets the inline style of MathML, and a line break gives one SVG.
- MathJax then draws the SVG with the font of the `math` input (`src/math/mathml-draw.ts`). The load of an entity file is off.
  - A character that the math font holds no glyph for rejects with `E_UNSUPPORTED`, as for the `math` input.
  - An `merror` element in the tree of MathJax rejects with `E_INPUT`. An exception of MathJax rejects with `E_INPUT`.
  - An SVG with no size rejects with `E_INPUT`. The message tells the writer to examine the attribute values.
- The SVG goes through `sanitizeSvg`.
  - The sanitiser removes each copy of a MathML attribute that is not an SVG attribute. The stage drops the warning of that removal, because the value passed the checker.
  - Each other warning of the sanitiser comes out.
- The `mathml` pairs take no option, except `scale` for the `png` output, as for the `math` input.
- `check` on a `mathml` source runs the reader and the checker. It loads no MathJax module and draws nothing.

### tex

- Input: a TikZ picture or a picture environment of a supported package. Output: SVG.
- Build:
  - `tangle` writes Pascal from `tex.web` and a stack of change files, applied in this order: `etex.ch`, then the change files of the engine. `tangle` is a build tool. The engine package does not hold `tangle`.
  - Each change file of the engine holds one concern: the system interface, the trip settings, the production settings, the utility primitives. A new extension is a new change file in the stack, not an edit of an old one.
  - The utility primitives are the primitives that the LaTeX kernel needs and that `etex.ch` does not give. The kernel tests for three of them at format build time. The `\everyjob` code of the L3 kernel uses two more at the start of each document, with no test. The set is `\expanded`, `\filesize`, `\pdfstrcmp`, `\creationdate` and `\shellescape`. `\shellescape` is always 0. The engine writes each primitive from the published description of that primitive's behaviour. The engine uses no part of the source code of pdfTeX.
  - The format builds in the extended mode of e-TeX.
  - The engine compiler (in `tools/`, build time only) compiles the Pascal to WASM. The compiler accepts the Pascal subset that `tex.web` and `etex.ch` use.
  - The build uses no part of another TeX to WASM toolchain.
- Name: the build is a changed program, so it never uses the name TeX or e-TeX. Its banner names the engine. The primitives `\eTeXversion` and `\eTeXrevision` keep the values of `etex.ch`. The engine does not define `\pdftexversion`, so packages do not take the build for pdfTeX.
- Compatibility gates: CI runs the trip test of `tex.web` and the e-TRIP test of `etex.ch` on each WASM build. A log may differ from the reference only in these classes:
  - the differences of a correct build in `etripman.tex` (Appendices A.3, A.4 and B.9); the control sequence count adds the utility primitives;
  - the hunks of `etrip.diffs`, each one time only;
  - the build stamps: the banner, the dates and times, the `./` prefix of file names and the version string of DVItype;
  - the echo of the terminal input in the `.fot` files;
  - the start message of the pinned `etrip.tex`.

  The gate also fails when a statistic that must change stays the same. A build that fails a gate does not ship.
- The format provides the option `dvisvgm` to the graphics and color packages, so pgf selects the driver file `pgfsys-dvisvgm.def`. The DVI to SVG converter reads the `dvisvgm:raw`, `dvisvgm:bbox` and `color` specials of that driver. It ignores all other specials.
- SVG output of the TeX stage: a source can write any `\special`. The DVI does not tell the specials of the source from the specials of the pgf driver. So the stage gives the whole SVG to the shared output sanitiser (`sanitizeSvg`, `src/svg/safe.ts`) before it returns it. The allow-list of the sanitiser holds the drawing markup of the converter and of the pgf driver. It also holds the animation elements of the TikZ `animations` library. An animation may change only a drawing attribute. A value with a backslash goes through the CSS check. The sanitiser removes each other item with a warning. Markup that is not well-formed rejects with `E_INPUT`. An SVG with only allowed markup and no CDATA section keeps all its bytes.
- Runtime: the engine writes the host functions of the WASM module: file open, read and write on the virtual file system, and the terminal output.
- The format holds LaTeX, `standalone`, `xcolor`, `tikz` and `circuitikz`. The text language is English only. No bundle holds `latex.fmt`.
- The format and the bundles build from the packages of one pinned TeX Live year.
- Licence rule: a package goes into a bundle only under the LPPL or in the public domain. A package that offers the LPPL as one option also qualifies. For a package with a licence choice, the engine uses the LPPL. A package with the GPL as its only licence does not go into a bundle. A font goes into a bundle only under the OFL or the GFL. The licence of Knuth also qualifies for the files of Knuth: the Computer Modern metric files (`cm`), `knuth-lib` and `hyphen.tex`. This licence permits copies of an unchanged file, and a changed file must have a new name. `tex.web` has the same licence terms. A TFM metric file is package data, not a font: the OFL and GFL rule applies to the outline files. For a file with no licence field in the catalogue, the engine reads the licence from the file header.
- Extra bundles hold the rest of the package set:
  - diagrams: `tikz-cd`, `tikz-3dplot`, `smartdiagram`, the `hobby` TikZ library and the other libraries that the library table assigns to it;
  - science: `chemfig`, `mhchem`, `bussproofs`;
  - math: the AMS set;
  - tikzlibs: the TikZ and pgf libraries of the pinned PGF release that most pictures use, and the pgf modules that they read;
  - tikzlibs-extra: the libraries that few pictures use (`animations`, `calendar`, `circuits`, `datavisualization`, `folding`, `rdf`, `shapes.gates`, `timelines`) and the pgf modules that only these libraries read;
  - color: the xcolor name tables `dvipsnames`, `svgnames` and `x11names`. A source loads this bundle only when it asks for a table.
- The library table `src/tex/libraries.json` maps each TikZ and pgf library to the bundles that it needs. A build tool writes the table from a render of each library with the full file tree. A new bundle holds a file only when a library reads it, and only in one bundle. A render of a bare picture loads the core bundle and the bundles that its package lines, libraries and tables name.
- No bundle can hold these libraries, and the engine rejects them with `E_UNSUPPORTED`. `graphdrawing` and `luamath` need LuaTeX. `profiler` needs pdfTeX. `external` starts a second TeX program through `\write18`.
- These packages have the GPL as their only licence. No bundle holds them. Each has a replacement:

  | Package | Replacement |
  |---|---|
  | `pgfplots` | the `plotly` input type and the plot stage |
  | `pgf-umlsd` | a Mermaid sequence diagram |
  | `xy` | `tikz-cd` |
  | `esvect` | `\vec` or `\overrightarrow` |
  | `mathrsfs` | `\mathscr` from the AMS `eucal` package |

- Package detection: the backend scans the source for environments and commands, and loads only the bundles that the source needs. The method follows the templater of the Upmath renderer (`parpalak/i.upmath.me`, MIT), with credit. A source that loads a package that no bundle holds rejects with `E_UNSUPPORTED`. The message names the package and its replacement when the table above gives one. The scan also reads `\usetikzlibrary` and `\usepgflibrary` (comma lists, white space, dotted names). The T1 and TS1 options of `fontenc`, and the package `lmodern`, load the bundle `lmodern` with the Latin Modern fonts. For the two encodings the wrapper sets the Latin Modern families as the default families before the source loads `fontenc`. A `fontenc` option other than OT1, T1 and TS1 rejects with `E_UNSUPPORTED`. It reads the xcolor name tables in a package option, a class option or `\PassOptionsToPackage`. A library that no bundle holds rejects with `E_UNSUPPORTED`. The message names the library and the line. The scan reads the source in a time that is linear in its size. It runs only in the render worker, under `timeoutMs`.
- Preamble: a source without `\documentclass` is the body of a document. The engine adds the `standalone` class and the `document` environment. Preamble statements at the start of the source (`\usepackage`, `\usetikzlibrary`, `\tikzset`, `\definecolor`, `\newcommand` and the other statements that `src/tex/preamble.ts` lists) stay in front of `\begin{document}`. The wrapper adds no line break, so a line number of an error is a line number of the source. A source with a `\documentclass` is a full document, and the engine adds only the class option `dvisvgm`.
- Bundles download on first use from `SCIENG_TEX_BUNDLE_URL` into `SCIENG_CACHE_DIR`. Each bundle has a pinned sha256 in the engine package. A hash mismatch deletes the download and rejects with `E_INTEGRITY`. The download stops at the pinned size. The engine checks the size and the sha256 in memory. Only a body that matches goes to a temporary file in the cache folder, and a rename then puts it in place. The download follows redirects over `http` and `https` (a release download goes to another host); the pin decides. Two loads of one bundle at the same time in one thread share one request. The parent process loads the core bundle once. A failed load of the core bundle in the parent goes to the worker, which reports it after its package scan. The time of that load counts against `timeoutMs`.
- TeX runs on a virtual file system that holds only the bundles and the source. `\write18` is off. `\openin` and `\input` see only the virtual tree.
- DVI to SVG: the engine reads the DVI output and writes SVG with each glyph as a `<path>`. The outlines come from the Type 1 Computer Modern fonts of the AMS (OFL). Latin Modern (GFL) supplies the fonts that the AMS Type 1 fonts do not hold. The engine uses no font with a shareware licence.

### mesh

- STEP, IGES and BREP go through `occt-import-js` (`ReadStepFile`, `ReadIgesFile`, `ReadBrepFile`). The result is a list of meshes for the glTF writer.
- A CAD document goes through `manifold-3d` for the solid operations.
- An STL file and a glTF binary file go through the readers of the engine, with no other package. The section "STL and glTF binary" gives the rules.
- An XYZ, PDB or CIF file goes through the readers and the mesh builder of `src/molecule`, with no other package. The section "Molecules and crystals: XYZ, PDB and CIF" gives the rules.
- An OBJ file and a 3MF file go through the readers of the engine, with no other package. The section "OBJ and 3MF" gives the rules.
- A USD text file and a USD package go through the USD reader of the engine, with no other package. The section "USD input" gives the rules.
- Outputs: a glTF binary (`glb`), an HTML viewer page, and a PNG of the page through the browser stage.
- CAD documents, glTF binary files, OBJ files and 3MF files: an STL file (`stl`).
- CAD documents only: a 3MF file (`3mf`).
- CAD documents, STEP, IGES, BREP, STL, glTF binary, OBJ and 3MF files: a USD text file (`usda`) and a USD package (`usdz`). The section "USD output" gives the rules.
- CAD documents only: a Markdown report of the design for manufacture (`md`).
- CAD documents, STEP, IGES, BREP, STL, glTF binary, OBJ and 3MF files: a DXF drawing (`dxf`).
- CAD documents, STEP, IGES, BREP, STL, glTF binary, OBJ and 3MF files: a one-page third-angle drawing, as an SVG (`svg`) or as a PDF (`pdf`). The `svg` output needs no browser.
- Each writer of the mesh stage writes finite numbers only. The writers are `glb`, `stl`, `3mf`, `usda`, `usdz`, `dxf`, `md`, `svg` and `pdf`. The `html` and `png` pages embed the `glb`. A coordinate, a normal or a measure that is not finite rejects with `E_INPUT`. A value that a single-precision number cannot hold also rejects. The message names the output format and the value. The writer rejects before it writes a byte. Thus no output holds `null`, `NaN` or `Infinity`.
- A `glb` render estimates its peak memory after the read: the bytes of the positions, the normals and the indices, times four copies. An estimate over `maxMemoryMb` megabytes rejects with `E_LIMIT`. Geometry over 4 GiB also rejects with `E_LIMIT`, because the `glb` header holds the file length in 32 bits.
- The viewer uses fourJS Math for the camera, the bounds and the orbit controls. WebGL 2 draws the triangles and points of the embedded `glb` from the engine writer. The page has section planes and an exploded view. In a normal browser, the page requests only the pinned fourJS Math modules. Under the browser stage, the client fulfils those modules from the engine package.

#### Viewer reload tool

A development tool in the repository reads one CAD document, STEP file, IGES file or BREP file. The tool calls the engine to make the HTML viewer. It listens on `127.0.0.1` only and accepts requests for its own host and port. It serves the HTML page and the revision of the page. The browser checks this revision at the same address and loads the page again when the revision changes.

The tool makes a new page when the source file changes. If a render fails, the tool reports the error and keeps the last page. The tool continues to monitor the file. The browser requests no source file. The engine package and its network rules stay the same.

### raster

- Input: SVG. Output: PNG at a given scale. No browser.
- The stage uses `@resvg/resvg-wasm`. The WASM build reads no file and finds no system font. A text element draws no pixel without a font.
- The stage bundles one default font: Liberation Serif Regular, version 2.1.5, under the SIL Open Font License 1.1. The font is metric-compatible with Times New Roman. Times-Roman, the default font of Graphviz, resolves to this font. The font file and its licence are in the `assets/fonts/` folder of the package. `THIRD_PARTY_NOTICES.md` lists the font.
- Every font family of an input resolves to the font in use. The font has one face. Bold and italic text draw in that face, and the render reports one warning for bold text and one for italic text. A character that the font does not hold draws no pixel, and the render reports one warning with the number of such characters.
- The configuration key `rasterFont` names a TrueType or OpenType file. The file replaces the default font. A file that cannot be read rejects the render with `E_CONFIG`. A file without a font signature also rejects the render with `E_CONFIG`. A TrueType collection (`ttcf` signature) is not one font and also rejects with `E_CONFIG`. A bundled font that is missing or has no font signature rejects the render with `E_STAGE_MISSING`.
- A PNG whose RGBA pixel buffer is larger than `maxMemoryMb` megabytes, or larger than 1024 megabytes, rejects with `E_LIMIT`. The bound of 1024 megabytes comes from a measure. Resvg in WASM holds about two copies of the pixel buffer. The WASM memory ends at 4 GiB.

## Backends

### Mermaid native layouts

- The engine parses `classDiagram`, `stateDiagram-v2` and `sequenceDiagram` with its own parser.
- Class and state diagrams become DOT and go through the graph stage.
- Sequence diagrams use the engine's own layout: one column per participant, one row per message, with notes, activations, loops, alternatives and parallel blocks.
- A construct outside the supported grammar rejects with `E_INPUT`, the line and the column. The option `lenient: true` skips the construct and reports a warning.
- All other Mermaid types go to the browser stage. The page names the pinned Mermaid URL. The client fulfils that URL from the engine package. No request leaves the process.
- The router reads the first word of the first content line. It skips blank lines, comment lines, directives and front matter. Only a type in the list of other Mermaid types goes to the browser stage. An unknown header stays on the native path, which rejects it with `E_INPUT`.
- The engine package holds the sha256 of the pinned Mermaid build. A local copy with a different hash rejects with `E_INTEGRITY` before the browser starts.
- A Mermaid `png` takes the options `lenient` and `scale` on both paths. `scale` is a number above 0 and not more than 8. The default is 1. The browser path sizes the page from the `viewBox` of the diagram and uses `scale` as the device scale.

### PLOT

- Input: JSON `{ "data": [...], "layout": {...} }`, a subset of the Plotly figure format. A figure that renders in Plotly renders the same data in the engine.
- Accepted trace keys: `type` (`scatter`), `mode` (`lines`, `markers`, `lines+markers`, `markers+text`, `text`), `x`, `y`, `name`, `text`, `textposition`, `line.color`, `line.width`, `line.dash`, `marker.size`, `marker.color`, `marker.symbol`, `xaxis`, `yaxis`, `showlegend`.
- Accepted layout keys:
  - page: `title.text`, `width`, `height`, `paper_bgcolor`, `plot_bgcolor`, `font.color`, `font.size`, `showlegend`;
  - grid: `grid.rows`, `grid.columns`, `grid.pattern`;
  - shapes: `shapes` of type `line` and `rect`, with `xref` and `yref` set to an axis or to an axis domain;
  - each axis `xaxisN` and `yaxisN`: `type` (`linear`, `log`, `date`), `title.text`, `range`, `dtick`, `tickformat`, `gridcolor`, `zeroline`, `zerolinecolor`, `matches`.
  - A `range` whose first end is larger than its second end reverses the axis: the large end is at the left or at the bottom.
- A date axis (`type: "date"`) shows each value as a date in UTC. Issue 221 adds it for the time variables of a CDF file.
  - A value is a number: the count of milliseconds from 1 January 1970, 00:00 UTC. Plotly reads a number on a date axis in the same way.
  - A date as a string rejects, as each value that is not a number does. A count has no leap second, as a date of JavaScript has none.
  - Each value and each end of a `range` must be in the years 1 to 9999. A value outside rejects with `E_INPUT`.
  - The tick step comes from a fixed list. The steps of milliseconds are 1, 2, 5, 10, 20, 50, 100, 200 and 500.
  - The steps of seconds and of minutes are 1, 2, 5, 10, 15 and 30. The steps of hours are 1, 2, 3, 6 and 12.
  - The steps of days are 1, 2, 5 and 10. The steps of months are 1, 2, 3 and 6. A step of years is 1, 2 or 5 times a power of ten.
  - The plotter uses the smallest step that gives 6 ticks or less. A tick of months or years is on the first day of a month.
  - The label of a tick is `YYYY` for a step of years, `YYYY-MM` for months and `YYYY-MM-DD` for days.
  - For a smaller step, the label is the time: `HH:MM`, `HH:MM:SS` or `HH:MM:SS.mmm`. The first tick has the date before its time.
  - A date axis takes no `dtick` and no `tickformat`: each of them rejects with `E_INPUT`. A date axis has no zero line.
  - The `json` output gives `date` as the type of the axis.
- A key outside the subset rejects with `E_INPUT` and the key path. The option `lenient: true` ignores the key and reports a warning.
- Helpers build a figure from a transfer function given as numerator and denominator coefficients: `bode`, `step`, `impulse`, `nyquist`, `poleZero`, `rootLocus`. Each helper computes every point. Each helper returns the key numbers (crossover frequencies, gain and phase margins, rise time, overshoot, settling time) with the figure.
- The `html` output is a page that draws the same figure with Plotly, for interactive use.
- The `pdf` output prints the SVG of the plotter in the browser stage. The pdf has one page of the figure size: `layout.width` by `layout.height`, 700 by 450 CSS pixels by default. The page holds vector paths and text, and no image. A figure side over 16384 CSS pixels rejects with `E_LIMIT` before the browser starts. The `pdf` output takes the option `lenient` only. A render with no browser path rejects with `E_STAGE_MISSING`.

### CSV and TSV

- The input types `csv` and `tsv` take a table as text. The plot stage draws the table as a figure. The outputs are `svg`, `png`, `pdf` and `html`.
- The table reader (`src/plot/table.ts`) follows RFC 4180. The separator of `csv` is a comma. The separator of `tsv` is a tab. The reader does not guess the separator.
  - A record ends at CRLF, at LF or at CR. The last record needs no line end. A line with no character is not a record.
  - A field in double quotes can hold the separator, a line end and a quote. Two quotes in a quoted field give one quote.
  - Three cases reject with `E_INPUT` and the line. They are a quote in a field with no quotes, text after a closing quote, and an open quote.
  - A record with a field count that differs from the first record rejects with `E_INPUT` and its line.
  - The reader drops a byte order mark at the start of the text.
  - The `tsv` input uses the same quote rules as the `csv` input.
- The reader reads each character once (invariant I4). It keeps the cells of the selected columns only, as numbers.
- The limits are constants of the reader. Each limit rejects with `E_LIMIT` and the line:
  - 100000 data records;
  - 256 fields in a record;
  - 1024 characters in a field. The reader checks the length before it copies the field.
- `maxSourceBytes` rejects a large source in `render`, before a worker starts and before the reader runs.
- The options:
  - `header` (boolean, default true): the first record holds the column names. Without a header, the name of column N is `column N`.
  - `x` (string): the column of the horizontal axis. Without it, the horizontal value is the record number, from 1.
  - `y` (string): one or more columns, as one CSV record with a comma between the columns. Without it, the figure shows each column that is not the `x` column.
  - `type` (`line`, `scatter` or `bar`, default `line`).
  - `title` (string, 1 to 200 characters): the title of the figure.
  - `scale`, for the `png` output only, as for the `plot` input.
- A caller selects a column with its name, or with its number from 1. A name that agrees with a header cell has priority over a number.
  - Three cases reject with `E_INPUT`. They are a name of no column, a name of two columns, and a column in the selection two times.
- Each cell of a selected column must be a decimal number, such as `12`, `-0.5`, `+3` or `1.5e-3`. Blanks around the number are permitted.
  - A cell that is not a finite number rejects with `E_INPUT`, the line, the column name and the start of the cell. An empty cell rejects in the same way.
  - The reader does not read a cell of a column that is not selected, so that column can hold text.
- The reader never evaluates a cell. A cell that starts with `=`, `+`, `-` or `@` is text or a number. A header cell with such a start is a name, and `escapeXml` escapes it in the SVG.
- Dates: the table reader reads no date. A selected column of dates rejects as a column of cells that are not numbers. The reader does not show a date as a category. A caller converts each date to a number first, or does not select the column.
- The reader builds a figure of the subset of section "PLOT". The plot backends then draw that figure, so the SVG rules of the plot stage apply.
  - Each `y` column gives one trace, with the column name as the trace name. The colours are the default colours of the plotter.
  - `line` gives the mode `lines`. `scatter` gives the mode `markers`.
  - `bar` gives one `rect` shape for each cell, from zero to the value. The subset has no bar trace. One trace of square markers at the bar tops gives each series its legend entry.
  - The bar width is 0.8 of the smallest distance between two `x` values, divided by the number of `y` columns. The figure sets the two axis ranges, and the vertical range includes zero.
  - A `bar` figure with more than 5000 bars rejects with `E_LIMIT`.
  - The `x` column name is the title of the horizontal axis. With one `y` column, its name is the title of the vertical axis.
- A table with no data record rejects with `E_INPUT`.

### Touchstone

The input type `touchstone` draws the network parameters of a Touchstone file as a plot. A network analyzer writes such a file, with the endings `.s1p` to `.s4p`.

#### Touchstone decisions

The owner asked for the feature, so the demand is recorded. The owner can change each decision of this list.

- The reader is an own reader (`src/plot/touchstone.ts`). The stage adds no dependency.
- The reader reads version 1 of the format only. A line that starts with `[` is a keyword of version 2 and rejects with `E_UNSUPPORTED`.
- The parameter kinds are `S`, `Y` and `Z`. The kinds `G` and `H` reject with `E_UNSUPPORTED`.
- The reader does not read noise data. In a file of two ports, a line of five numbers after a data record is noise data. It rejects with `E_UNSUPPORTED` and its line.
- A file has at most four ports.
- A point that has no value in a view is dropped, and the render gives one warning. The render does not reject, because one measured zero must not hide the other points.
- The figure shows the numbers of the file. The reader does not scale the frequency. The reader does not change a `Y` or `Z` value with the reference resistance.
- The outputs have no Smith chart and no mixed-mode parameters.

#### Touchstone source

- The reader reads the source line by line. A line ends at CRLF, at LF or at CR. The reader drops a byte order mark at the start.
- The character `!` starts a comment. The comment continues to the end of the line. A line with no other text is ignored.
- Blanks and tabs divide the tokens of a line.
- The option line starts with `#`. The line has the form `# <unit> <parameter> <format> R <n>`.
  - The unit is `Hz`, `kHz`, `MHz` or `GHz`. The default is `GHz`.
  - The parameter is `S`, `Y` or `Z`. The default is `S`.
  - The format is `MA` (magnitude and angle in degrees), `DB` (magnitude in dB and angle in degrees) or `RI` (real part and imaginary part). The default is `MA`.
  - `R` comes before the reference resistance, a number greater than 0. The default is 50.
  - The tokens can be in any order. The reader ignores the case of a token.
  - An unknown token rejects with `E_INPUT` and the line. A second token of the same kind rejects in the same way.
- The option line comes before the first data line. A data line before the option line rejects with `E_INPUT` and its line. Thus a file with no option line rejects.
- A second option line is ignored, and the render gives a warning with its line. The Touchstone specification gives this rule.
- A data line holds decimal numbers only, such as `12`, `-0.5`, `+3` or `1.5e-3`. Another token rejects with `E_INPUT` and the line. The reader never evaluates a token.
- The port count is the option `ports`. Without the option, the count comes from the count of numbers of the first data line:
  - 3 numbers give one port;
  - 7 numbers give three ports;
  - 9 numbers give two ports, or four ports when the second data line has 8 numbers;
  - another count rejects with `E_INPUT` and the line.
- A data record holds the frequency and then one pair of numbers for each parameter. A file of N ports has N times N parameters.
  - A file of one port or of two ports has one record on each line. A line with another count of numbers rejects with `E_INPUT` and its line.
  - A file of two ports has the order `S11`, `S21`, `S12`, `S22`.
  - A file of three or of four ports has the row order: `S11`, `S12`, `S13`, then `S21`. A record continues on the lines that follow, until it is full.
  - A line with more numbers than the record needs rejects with `E_INPUT` and its line. A file that ends in a record rejects in the same way.
- Each frequency is 0 or more, and is larger than the frequency before it. Another frequency rejects with `E_INPUT` and its line.
- A magnitude of the format `MA` that is less than 0 rejects with `E_INPUT` and its line.
- A file with no data record rejects with `E_INPUT`.

#### Touchstone limits

The limits are constants of the reader. Each limit rejects with `E_LIMIT` and the line:

- 100000 data records;
- 4096 characters in a line. The reader checks the length before it copies the line.

The reader reads each character once (invariant I4). `maxSourceBytes` rejects a large source in `render`, before a worker starts. The source has no nesting.

#### Touchstone views

- The options:
  - `ports` (integer, 1 to 4): the port count of the file.
  - `view` (`db`, `phase` or `vswr`, default `db`): the value of the vertical axis.
  - `params` (string, 1 to 200 characters): the parameters to draw, with a comma between them, for example `S11,S21`.
  - `title` (string, 1 to 200 characters): the title of the figure.
  - `scale` and `quality`, for the image outputs, as for the `plot` input.
- A name of `params` is the letter of the parameter kind of the file, then the row digit and the column digit. The reader ignores the case of the letter.
  - Three cases reject with `E_INPUT`. They are a name with a wrong form, a port number over the port count, and a name two times.
- Without `params`, the views `db` and `phase` draw each parameter of the file. The view `vswr` draws each reflection parameter.
- The conversions of one pair of numbers `a` and `b`:
  - The magnitude is `a` for `MA`, `10^(a/20)` for `DB`, and the square root of `a*a + b*b` for `RI`.
  - The view `db` gives `a` for `DB`, and 20 times the base-10 logarithm of the magnitude for `MA` and `RI`.
  - The view `phase` gives `b` for `MA` and `DB`. For `RI`, it gives the angle of the point (`a`, `b`) in degrees, from -180 to 180.
  - The view `vswr` gives `(1 + m) / (1 - m)`, where `m` is the magnitude.
- The view `vswr` is for a reflection parameter of the kind `S` only, such as `S11` or `S22`. Another parameter in `params` rejects with `E_INPUT`. A file of the kind `Y` or `Z` rejects in the same way.
- Points with no value:
  - In the view `db`, a magnitude of 0 has no value. The point is dropped.
  - In the view `vswr`, a magnitude of 1 or more has no finite value. The point is dropped.
  - The render gives one warning for the figure. The warning gives the count of dropped points and the line of the first.
  - A selected parameter with no point left rejects with `E_INPUT`.
- The reader builds a figure of the subset of section "PLOT". The plot backends then draw that figure, so the SVG rules of the plot stage apply.
  - Each parameter gives one trace of the mode `lines`, with the parameter name as the trace name.
  - The title of the horizontal axis is `Frequency (<unit>)`, with the unit of the file.
  - The title of the vertical axis is `Magnitude (dB)`, `Phase (degrees)` or `VSWR`.
- The type has `png`, so it also has `webp` and `jpeg` from the browser stage, with the options `scale` and `quality`.
- The `json` output is the `plot` schema with the source `touchstone`.

### JCAMP-DX

The input type `jcamp` takes one spectrum as a JCAMP-DX text (the files `.jdx` and `.dx`). The plot stage draws the spectrum as a figure.

- The outputs are `svg`, `png`, `webp`, `jpeg`, `pdf`, `html` and `json`, as for the `csv` input.
- The reader is `src/plot/jcamp.ts`. The project wrote this reader, and the stage adds no dependency.
- The reader builds a figure of the subset of section "PLOT". The plot backends then draw that figure, so the SVG rules of the plot stage apply.
- The reader stops at the first fault. Each fault of a line has the line number.

#### JCAMP-DX records

- A line ends at CRLF, at LF or at CR. The reader drops a byte order mark at the start of the text.
- The characters `$$` start a comment. The comment continues to the end of the line. The reader drops each comment.
- A labelled data record starts with `##LABEL=` at the start of a line. The value is the text after the `=`, with no blanks at its ends.
- A line of the header with no `##` continues the value of the record before it. The reader adds it to the value after one blank.
- The reader compares a label with no difference of case. It ignores each blank, `-`, `/` and `_` of a label. Thus `##DATA TYPE=` and `##DATATYPE=` are the same label.
- A record with an empty label (`##=`) is a comment. The reader ignores an unknown label and a label that starts with `$`, and the `json` output keeps them.
- The first record must be `TITLE`.
- These records are necessary for each file: `TITLE`, `JCAMP-DX`, `DATA TYPE`, `XUNITS`, `YUNITS` and `NPOINTS`.
- These records are also necessary for `XYDATA`: `FIRSTX`, `LASTX`, `XFACTOR` and `YFACTOR`.
- For a `PEAK TABLE`, `XFACTOR` and `YFACTOR` are optional, and each default is 1.
- An absent necessary record rejects with `E_INPUT` and its label. A necessary record that occurs two times rejects with `E_INPUT` and the line.
- A value of `FIRSTX`, `LASTX`, `XFACTOR` or `YFACTOR` is a decimal number, such as `4000`, `-0.5` or `1.5E-3`. `XFACTOR` and `YFACTOR` must not be zero.
- `NPOINTS` is an integer from 1 to the point limit.
- A file has one data table, `##XYDATA=(X++(Y..Y))` or `##PEAK TABLE=(XY..XY)`. The data lines follow the record.
- The record `##END=` must follow the data lines. A file with no `##END=` rejects with `E_INPUT`.
- After `##END=`, only empty lines and comments are permitted.

#### JCAMP-DX data lines of XYDATA

- Each data line holds one X value, then one or more Y values.
- The X of point `i` (from 0) is `FIRSTX + i * (LASTX - FIRSTX) / (NPOINTS - 1)`. With one point, the X is `FIRSTX`. The figure uses these X values.
- The X value of a line, times `XFACTOR`, is the abscissa check of the first point of the line.
  - The tolerance is half the distance between two points, plus `1e-9` times the larger of the magnitudes of `FIRSTX` and `LASTX`.
  - The tolerance is a decision of this design, because a file rounds its X values. The owner can change it.
  - A difference over the tolerance rejects with `E_INPUT` and the line.
- Each Y value, times `YFACTOR`, is the Y of one point.
- The ASDF decoder (`decodeAsdfLine`) reads one data line. The decoder is a numeric routine with a mutant list. The decoder accepts these forms, and a line can mix them:
  - AFFN: decimal numbers with a blank or a comma between them.
  - PAC: a `+` or a `-` starts a number, with or without a blank before it.
  - SQZ: a character replaces the sign and the first digit of a value. `@` is 0. `A` to `I` are +1 to +9. `a` to `i` are -1 to -9.
  - DIF: a character replaces the sign and the first digit of a difference from the value before it. `%` is 0. `J` to `R` are +1 to +9. `j` to `r` are -1 to -9.
  - DUP: a character replaces the first digit of a count. `S` to `Z` are 1 to 8, and `s` is 9. More digits can follow, so `S0` is 10. The value or the difference before it occurs that many times in total.
- An exponent: in a number, `E` or `e` after a digit or a point, then a sign and a digit, is an exponent. Without the sign, the `E` is the SQZ character of +5.
  - This rule is a decision of this design, because the two readings of `1E-5` conflict. The owner can change it.
- A bad data line rejects with `E_INPUT`, the line and the column. The bad lines are:
  - a line with an unknown character, or with the character `?` of an absent value;
  - a line with a DIF or DUP character in place of the X value;
  - a line with a DIF or a DUP that has no Y value before it;
  - a line with a DUP directly after a DUP;
  - a line with a number that is not finite;
  - a line with no Y value.
- The Y check: when the last Y of a line comes from a DIF, the first Y of the next line repeats it.
  - The reader compares the two values and drops the repeated value. The X of that line is then the abscissa check of the last point.
  - A difference rejects with `E_INPUT` and the line. The tolerance is `1e-6` times the larger of 1 and the magnitude of the value.
  - A block that ends with a DIF line and has no check line after it is accepted. The count check still applies.
- The count of the points must be equal to `NPOINTS`. A different count rejects with `E_INPUT`.

#### JCAMP-DX peak table

- Each data line of `##PEAK TABLE=(XY..XY)` holds pairs of an X and a Y. A blank, a comma or a `;` separates two numbers.
- A line with an odd count of numbers rejects with `E_INPUT` and the line.
- The X of a peak is its value times `XFACTOR`, and the Y is its value times `YFACTOR`.
- The count of the peaks must be equal to `NPOINTS`.
- The figure draws each peak as a bar, with the bar builder of the `csv` input. The limit of 5000 bars applies.

#### JCAMP-DX figure

- `TITLE` is the title of the figure. `XUNITS` is the title of the horizontal axis. `YUNITS` is the title of the vertical axis. An empty value gives no title.
- An `XYDATA` table gives one trace with the mode `lines`.
- When `XUNITS` is `1/CM` (with no difference of case or blanks), the horizontal axis is reversed. The range starts at the largest X and ends at the smallest X.
  - The plot subset already draws a `range` whose first end is the larger one in this way. The plot stage does not change.
  - Each other unit keeps the default direction. This rule is a decision of this design, and the owner can change it.
- The input takes no option of its own. The `png`, `webp` and `jpeg` outputs take `scale`, and `webp` and `jpeg` take `quality`, as for the `plot` input.
- The reader does not reduce the points. Thus the peaks of the figure are the peaks of the file.

#### JCAMP-DX limits and rejections

- The limits are constants of the reader. Each limit rejects with `E_LIMIT` and the line:
  - 100000 points;
  - 1024 characters in a line;
  - 1000 labelled data records;
  - 4096 characters in the value of a record, with its continuation lines.
- The reader reads each character a constant number of times (invariant I4). A DUP count over the remaining points rejects before the reader stores a value.
- `maxSourceBytes` rejects a large source in `render`, before a worker starts and before the reader runs.
- These files reject with `E_UNSUPPORTED` and the line:
  - a compound file: `##DATA TYPE=LINK`, a record `##BLOCKS=`, or a second `##TITLE=`;
  - multiple-variable data: a record `##NTUPLES=` or `##DATA CLASS=NTUPLES`;
  - a second data table;
  - a data table with a different variable list, for example `##XYPOINTS=(XY..XY)` or `##PEAK TABLE=(XYW..XYW)`.
- Peak assignments are out of scope.
- A value that is not finite after the factor rejects with `E_INPUT`. `FIRSTX` equal to `LASTX` with more than one point rejects with `E_INPUT`.

### Chemical structures

- The input types `smiles` and `mol` take a chemical structure as text. The chem stage draws the structure in two dimensions. The outputs are `svg`, `png` and `pdf`.
- A `smiles` source is one SMILES text. A `mol` source is one Molfile of version V2000.
- The two types have `png`, so they also have `webp` and `jpeg` from the browser stage, with the option `quality`.
- The mhchem equations of the math stage stay in the math stage. The chem stage draws structures only.
- Out of scope: a reaction, a model in three dimensions, a name of a compound, a search and a V3000 Molfile.

#### The toolkit

- The stage uses `openchemlib`, at an exact version in `package.json`. The toolkit is plain JavaScript and has no dependency.
- The owner accepted the demand for the feature. The owner approved the toolkit on 2026-12-16, after a comparison with `@rdkit/rdkit` and `smiles-drawer`.
- The numbers of the comparison, for `openchemlib` 9.26.0 on Node 22:
  - The licence is BSD-3-Clause, and the package holds the licence file.
  - The install size is 6 089 596 bytes. The engine loads one file of 1 101 184 bytes.
  - The cold start takes 42 ms to 45 ms. The first drawing takes approximately 500 ms. A subsequent drawing of caffeine takes approximately 20 ms.
  - The process memory after one drawing is 81 MB.
- In a render worker on Node 22, a SMILES render of caffeine takes 0.6 s to 1.5 s. A Molfile render takes approximately 0.14 s.
  - Most of the time of a SMILES render builds the coordinate templates of the toolkit. Each render has a new worker, so each SMILES render pays that time.
  - The templates stay on, because they give the usual picture of a cage such as adamantane or cubane.
- `@rdkit/rdkit` 2026.9.3 is faster: its first drawing takes 74 ms to 102 ms. But it loads 7 493 201 bytes of WASM, and its WASM memory needs a second bound.
- `smiles-drawer` 2.4.2 needs a DOM and reads no Molfile. The package does not meet the requirements.
- The stage loads the toolkit with a dynamic import on the first chem render of a worker. No other stage loads the toolkit.
- The stage calls only the SMILES parser, the Molfile parser and the SVG writer of the toolkit. It gives no access to a search, a descriptor or a prediction.
- The stage never calls `Resources.registerFromUrl`, which is the only network call of the toolkit.

#### The checks before the toolkit

The checks are in `src/chem/source.ts`. Each check runs before the toolkit loads. Each check is one forward scan of the source.

- A control character rejects with `E_INPUT`. The control characters are U+0000 to U+001F, and U+007F to U+009F. The line ends CR and LF are not control characters here.
- For `smiles`, the stage removes the blanks and the line ends at the two ends of the source. A blank inside the text rejects with `E_INPUT`.
- A SMILES text with no atom rejects with `E_INPUT`. A SMILES text of more than 4000 characters rejects with `E_LIMIT`.
- Outside brackets, the SMILES scan accepts the atoms of the organic subset and `*`:
  - `B`, `C`, `N`, `O`, `P`, `S`, `F`, `Cl`, `Br` and `I`;
  - the aromatic atoms `b`, `c`, `n`, `o`, `p` and `s`.
- The scan also accepts a bracket atom, a branch, a ring bond label and a dot.
- The scan accepts these bond symbols: `-`, `=`, `#`, `$`, `:`, `/` and `\`.
- Any other character rejects with `E_INPUT` and its position. A bracket or a branch that does not close rejects with `E_INPUT`. A reaction (`>`) rejects with `E_INPUT`.
- A ring bond label that opens and does not close rejects with `E_INPUT`.
- Branches nested more than 256 deep reject with `E_LIMIT`.
- For `mol`, line 4 is the counts line. A counts line without `V2000` rejects with `E_INPUT`. A V3000 Molfile rejects with `E_INPUT`.
- The Molfile scan reads each atom line and each bond line of the counts. A Molfile that ends before the last of these lines rejects with `E_INPUT`.
- An atom line needs three coordinates that are decimal numbers, and a symbol of one to three letters. A bond line needs two different atom numbers of the atom block.
- A Molfile needs the line `M  END`. The stage gives the toolkit no line after `M  END`, so the data items of an SD file are not read.
- These limits apply to the two types. Each rejects with `E_LIMIT`, and the message names the limit:

| Limit | Value | Reason |
|---|---|---|
| atoms | 500 | The layout time grows with the square of the atom count. A chain of 1000 atoms takes 1.9 s, and 2000 atoms take 6.8 s. |
| bonds of one atom | 8 | The ring search of the toolkit grows fast with this number. |
| rings (bonds minus atoms plus 1) | 32 | A graph of 10 atoms with 45 bonds (36 rings) does not end in 15 s. A fullerene of 60 atoms has 31 rings and takes 0.2 s. |

- The limits are constants of the stage, not configuration keys.
- An error of the chem stage has no `line` and no `column`. Its message names the position in the SMILES text, or the line of the Molfile.
- The limits are not a full bound of the time. The worst measured source inside the limits is a graph of 15 atoms, each with 6 bonds (31 rings): 31 s. `timeoutMs` stops that render.

#### The drawing

- A source that the toolkit cannot read rejects with `E_INPUT`, with the message of the toolkit. A full call stack in the toolkit rejects with `E_LIMIT`. A structure with no atom after the parse also rejects with `E_INPUT`.
- The toolkit computes the atom positions of a SMILES text. For a Molfile, the toolkit keeps the positions of the file.
- The toolkit draws on a canvas of 800 by 600 CSS pixels and crops the SVG to the structure, with a margin of 10 pixels. A large structure is scaled down to the canvas.
- The crop does not hold the chirality note that the toolkit writes below a structure. The stage sets that note off. The wedge bonds and the CIP labels stay.
- The stage removes the invisible pointer elements (class `event`) of the toolkit. It replaces the `style` element of the toolkit with its own fixed text.
- The identifier of the SVG is the fixed text `chem`, so the same request gives the same bytes.
- The SVG then goes through the output sanitiser. The stage writes no source text into the SVG itself. The toolkit escapes each label that it writes.
- An atom label is a `text` element in a sans-serif family. In a `png`, the raster stage draws each label in its one font, as for each other stage.
- The `png` output takes the option `scale`. The `svg` and `pdf` outputs take no option.
- The `pdf` output prints the SVG in the browser stage. The page has the size of the cropped drawing.
- The toolkit is plain JavaScript. The heap limit of the worker bounds its memory, and `timeoutMs` bounds its time. The toolkit has no asynchronous call, so the stop of the worker is the time bound.

#### SD files

The input type `sdf` takes an SD file (structure-data file): many V2000 Molfiles in one text, each with data fields.

- The outputs are `svg`, `png`, `webp`, `jpeg` and `pdf` through the chem stage, and `json` for the data fields.
- The owner asked for the feature, so the demand is recorded. The stage adds no dependency. The record reader is in `src/chem/sdf.ts`.
- A record is one Molfile to its line `M  END`, then the data fields, then a line `$$$$`.
- The last record needs no line `$$$$`. Thus one Molfile with no data field is an SD file of one record.
- A data field starts with a header line. A header line starts with `>` and holds the field name in angle brackets, for example `>  <NAME>`.
- The reader ignores the other text of a header line. A header line with no name in angle brackets rejects with `E_INPUT`.
- The value of a field is each line after the header, to the first empty line or to the line `$$$$`. A value can have no line.
- Between the fields, only an empty line is permitted. Any other line rejects with `E_INPUT`.
- A record with no line `M  END` rejects with `E_INPUT`. A record that holds only empty lines rejects with `E_INPUT`.
- Two fields with the same name in one record reject with `E_INPUT`. This rule is a decision that the owner can change.
- A control character rejects with `E_INPUT`, as for a Molfile. A tab is a control character here.
- The reader is one forward scan of the lines. A first scan counts the lines `$$$$` and keeps no record.
- Thus a file over the record limit rejects before the reader keeps a record.
- These limits are constants of the stage. Each rejects with `E_LIMIT`, and the message names the limit:

| Limit | Value | Reason |
|---|---|---|
| records of one file | 1000 | A database export can hold a million records. The engine draws a figure and is not a database. |
| data fields of one record | 64 | The `json` output holds each field. |
| characters of a field name, and of the first line of a Molfile | 80 | The Molfile format gives 80 characters to a line. |
| characters of a field value | 1000 | A value is a name or a measured value, not a document. |
| records of one grid | 64 | Each structure of a grid is one drawing of the toolkit, in the one worker of the render. |

- An error of the record reader has a `line`, the source line of the fault. Its message starts with `SDF line` and the line number.
- A record whose Molfile fails a check of section "The checks before the toolkit" rejects with the code of that check.
- The message of that error starts with `SDF record` and the number of the record. The error has the source `line` of the fault when the scan knows that line. If not, the error has the first line of the record.
- The checks run before the toolkit loads. A render checks only the records that it draws. The `json` output and the call `check` check each record.

The options of the image outputs:

| Option | Kind | Meaning |
|---|---|---|
| `record` | an integer from 1 to 1000 | The number of the record to draw. The default is 1. |
| `columns` | an integer from 1 to 8 | The number of columns of a grid. With it, the output is a grid of the first records. |
| `label` | a string of 1 to 80 characters | The name of a data field. The grid shows the value of that field under each structure. |

- Without `columns`, the output is the drawing of one record. Its bytes are the bytes of a `mol` render of the Molfile of that record.
- A `record` larger than the number of records rejects with `E_INPUT`. The message names the two numbers.
- `record` together with `columns` rejects with `E_INPUT`. `label` without `columns` rejects with `E_INPUT`. These two rules are decisions that the owner can change.
- A grid holds the first 64 records of the file. A file with more records gives a warning that names the two numbers.
- The grid fills each row from left to right. Each cell is 240 by 180 CSS pixels. With `label`, each cell has 24 more pixels of height for the label.
- The toolkit draws each structure on a canvas of the cell size, cropped to the structure. The grid puts the drawing in the center of its cell.
- Each structure is a nested `svg` element with its own `id`: `chem-1` for record 1. The style rules of a structure name that `id`. Thus no two structures share an `id` or a style rule.
- A label is the first line of the field value. A label of more than 40 characters is cut to 37 characters and `...`.
- Each label goes through `escapeXml`. The whole grid goes through the output sanitiser.
- A record without the field of `label` has no label. The render gives one warning with the number of those records.
- If no record of the grid has the field, the render rejects with `E_INPUT`, because the name is probably wrong.
- The whole grid runs in one worker. `timeoutMs` bounds the time of the grid, and not the time of one structure.
- The `json` output takes no option and gives each record of the file.
- Out of scope: a V3000 block, a search in the fields and a sort of the records.
- A grid that starts at a record after the first is also out of scope.

### SysML

- Input: a subset of the SysML v2 textual notation: `package`, `part def`, `part`, `attribute`, `port def`, `port`, `connect … to …`, `interface def`, `interface`, `requirement def`, `requirement`, `satisfy`, `specializes` (`:>`), and comments.
- Views: block definition (definitions, composition and specialization), internal block (the parts, ports and connections of one definition) and requirements (requirements and `satisfy` relations). The option `view` selects the view. The option `root` selects the definition of an internal block view.
- Each view becomes DOT with record or HTML labels and goes through the graph stage.
- A construct outside the subset rejects with `E_INPUT`, the line and the column, or with `lenient: true` reports a warning.
- No reference renderer exists for this subset. The expected test images of this backend need approval by a reviewer.

#### SysML grammar

- Tokens: a name (`[A-Za-z_][A-Za-z0-9_]*`), a number, a string in double quotes, the keywords, and the symbols `{ } ; : :> [ ] .. . = *`. The longest symbol wins, so `:>` is one token. A `//` comment runs to the end of its line. A `/* */` comment can hold several lines. Each token keeps its line and its column.
- A source is `member*`. A member of a source or a package has one of these forms: `package`, `part def`, `port def`, `interface def`, `requirement def`, `requirement` or `satisfy`. A source with no definition and no requirement rejects.
- `package Name { member* }`. A package can hold a package. The definition names and the top-level requirement names of one source share one namespace. A second definition with the same name rejects. A qualified name (`A::B`) is outside the subset.
- The engine resolves the names after it reads the whole source, so a reference can come before its definition.
- `part def Name (:> Base)? ( ; | { member* } )`. A member is an `attribute`, a `part`, a `port`, a `connect`, an `interface` or a `satisfy`.
- `part name : Type ([n] | [n..m] | [n..*])? ;`. `Type` names a `part def`. The parser allows a part usage only in a `part def`.
- `attribute name (: Type)? (= literal)? ;`. A literal is a number, a string or a name. `Type` is a name. The engine does not check it against a definition.
- `port def Name ( ; | { attribute* } )`. `port name : Type ;`, where `Type` names a `port def`.
- `connect a.p to b.q ;`. An end is `part.port`, or `port` for a port of the enclosing definition. Each end must name a port that exists.
- `interface def Name ( ; | { attribute* } )`. `interface name : Def connect a.p to b.q ;`, with the ends of `connect`.
- `requirement def Name (:> Base)? ( ; | { (attribute | requirement)* } )`. `requirement name (: Def)? ( ; | { (attribute | requirement)* } )`. The parser allows a requirement usage in a package and in a requirement. A nested usage has the address `Owner.name`.
- `satisfy Req by Path ;`. `Req` names a requirement definition, a top-level requirement usage, or a nested usage as `Owner.name`. `Path` is a `part def` name, or `Def.part` for a part usage. In a `part def`, `Path` can also be a part usage of that definition.
- `:>` names the definition that a definition specializes. The base must be a definition of the same kind. A part def has the attributes, parts, ports and connections of its bases. A part usage has the ports of its type and of the bases of its type.
- Any other keyword or symbol is outside the subset. `doc`, `import`, `alias`, `action`, `state` and `item` are outside the subset.

#### SysML views and options

- `view`: `bdd` (the default), `ibd` or `requirements`. `root`: the name of a `part def`. `ibd` needs `root`. `root` with another view rejects. `lenient`: true or false.
- `bdd` draws each `part def`, `port def` and `interface def` as one kind of node: a table with a border. A node has the same padding and the same alignment, with or without inherited attributes. The node shows the kind in ASCII (`part def`), the name, the attributes and the ports. A `part def` with a base also shows the attributes of its whole base chain after its own attributes, nearest base first. Each inherited attribute ends with `(from Base)`, where `Base` is the base that declares it, and has a lighter colour. An attribute that the node or a nearer base declares with the same name shows once, as the nearest one. A cycle of specialization rejects with `E_INPUT` that names the part def. A part usage draws a composition edge from its owner to its type. The edge has a filled diamond at the owner, and the name and the multiplicity at the type. `:>` draws an edge with an empty triangle at the base. Requirements are not in `bdd`.
- `ibd` draws the root as a cluster, with the parts, ports and connections of the root and of its bases. Each part usage of the root is a record node with one field for each port of its type. Each port of the root is a node on the cluster. Each `connect` and `interface` is an edge between the two ports. An interface edge has the label `name : Def`.
- `requirements` draws each requirement definition and each requirement usage as a record node with its attributes. A usage inside a requirement draws a containment edge from the owner. `: Def` draws a dashed edge to the definition. `:>` draws an edge with an empty triangle. Each `satisfy` draws a dashed edge from a node of its path to the requirement, with the label `<<satisfy>>`. Each path that a `satisfy` names is a node of this view: a `part def` as a record, and `Def.part` as `part : Type`.
- Each view shows the value of an attribute as a SysML literal. A string has its double quotes, and a backslash before each double quote and each backslash. An entity reference in a string, for example `&lt;`, is plain text.

#### SysML rejections

Each rejection gives `E_INPUT` with the line and, when the stage knows it, the column (see "Error positions"):

- an unknown keyword, an unknown symbol, or a statement in a place that the grammar does not allow;
- an unclosed block, an unclosed comment or an unclosed string;
- a name that is defined twice, a type that names no definition of the correct kind, or a base of another kind;
- a specialization chain that is a cycle;
- a `connect` end that names no part or no port;
- a `satisfy` that names an unknown requirement or an unknown path;
- a `root` that names no `part def`, `ibd` without `root`, or an unknown `view`.

With `lenient: true`, the engine skips a statement with an unknown keyword to its `;` or to its closed block, and reports a warning. The other rejections stay errors in lenient mode.

### WaveDrom

The input type `wavedrom` draws a timing diagram of digital signals from a WaveJSON source.

#### WaveDrom decisions

- The owner of the project accepted the demand. No user request is on record.
- The engine has its own renderer: a reader, a layout and an SVG writer in `src/wavedrom`. The package `wavedrom` is not approved, and the stage adds no dependency.
- The source is strict JSON. The reader uses `JSON.parse` only. The engine executes no code from the source.
- A source that is JavaScript object text, for example with a key that has no quotes, rejects with `E_INPUT`. The message tells that the source must be JSON.
- The look of the diagram is the look of the engine. The diagram differs from the diagram of the original tool in details.

#### WaveDrom source

- The source is one JSON object. The key `signal` is necessary. Its value is the list of the rows.
- A row is one of three items:
  - a signal: an object with the keys `name`, `wave`, `data`, `period`, `phase` and `node`, each optional;
  - a spacer: an object with no `wave` and no `name`, which gives one empty row;
  - a group: an array whose first item is the name of the group, a text. The other items are rows, and a row can be a group.
- `name` is a text. The name column of the diagram has the width of the longest name.
- `wave` is a text. Each character is one cell of the row:
  - `0` and `1`: a low level and a high level, with a slope at a change;
  - `l` and `h`: a low level and a high level, with a vertical edge at a change;
  - `d` and `u`: a low level and a high level as a dashed line, for a line that a resistor pulls down or up;
  - `x`: an unknown value, drawn as a hatched band;
  - `z`: high impedance, drawn as a line at mid height;
  - `=` and `2` to `9`: a bus value, drawn as a band. `=` and `2` have a white fill. `3` to `9` each have their own fill color;
  - `p` and `n`: one cycle of a clock. `p` starts with the high half and `n` starts with the low half;
  - `P` and `N`: the same clocks with an arrow, on the edge up of `P` and on the edge down of `N`;
  - `.`: the cell continues the cell before it. A bus value or an unknown value becomes longer, and a clock repeats its cycle;
  - `|`: the cell continues the cell before it and shows a gap mark, for a time that the diagram does not show.
- A `.` or a `|` at the start of a wave continues an unknown value.
- The same level, unknown or clock character again continues its run. A bus character again starts a new bus value.
- `data` gives the labels of the bus values, in sequence. `data` is a list of texts and numbers, or one text with a space between the labels.
- Each label is at the center of its bus value. A label that has no bus value gives a warning.
- A label that is wider than its bus value is shortened. The layout estimates 6.5 pixels for each character and keeps the slopes of the band free.
- A shortened label keeps its first characters and ends with the character `…`. A bus value with room for less than 2 characters shows no label.
- A clock arrow on the left border of the waves is outside the clip of the waves. Thus the arrow shows in full.
- `period` is a number above 0 and not more than 64. The default is 1. A cell of the row is `period` columns wide.
- `phase` is a number from -1024 to 1024, in columns. The default is 0. A phase above 0 moves the wave to the left, and the part before the first column is cut off.
- The diagram is as wide as the longest row, in full columns. A light vertical line shows the start of each column.
- A group draws a bracket on the left of its rows, with the name of the group along the bracket. A group with no signal draws nothing.

#### WaveDrom limits and rejections

The reader checks each limit before the layout runs. A source over a limit rejects with `E_LIMIT`:

- the nesting of the JSON text: `MAX_NESTING` levels, checked in one linear scan before `JSON.parse`;
- the nesting of the groups: 8 levels;
- the rows of the diagram (signals, spacers and groups): 256;
- the characters of one `wave`: 1024;
- the labels of one `data`: 1024;
- the cells of all waves together: 32768;
- the width of the diagram: 4096 columns;
- the characters of one name and of one label: 256.

The reader rejects each of these sources with `E_INPUT`:

- a text that is not JSON. The message tells that the source must be JSON, and it gives the detail of the JSON parser;
- a source that is not an object, and a source with no `signal` list;
- a wave character outside the list above. The message names the signal and the position of the character, from 1;
- a key of a signal with a value of the wrong type or outside its range. The message names the signal and the key.

A top-level key other than `signal`, `edge`, `head`, `foot` and `config` gives a warning, not an error, and the diagram ignores the key. A key of a signal that the reader does not know also gives a warning.

#### WaveDrom nodes and edges

A node is a named point of a signal. An edge is a line between two nodes, with an optional arrowhead at each end and an optional label.

- `node` is a key of a signal. Its value is a text with one character for each cell of the wave.
- The character `.` gives no node. A letter or a digit of ASCII gives a node with that name. The node is at the start of that cell, at the mid height of the row.
- A node text can have one character more than the wave. That last character gives a node at the end of the last cell.
- A lower-case letter is a hidden node: the diagram draws no label for it. An upper-case letter or a digit draws its name above the wave, on the right of the node.
- The name of a node is one character. Thus a source has 62 nodes at most, and the nodes need no other limit. The same name two times in one source rejects with `E_INPUT`. The message names the two signals and the two positions, from 1.
- `edge` is a top-level key. Its value is a list of texts of the form `<from><shape><to>`, then optionally one blank and a label.
- `<from>` is the first character of the text and `<to>` is the last character before the first blank. Each is the name of a node.
- The characters between them are the shape. The reader knows these 28 shapes and no other:
  - with no arrowhead: `-`, `~`, `-~`, `~-`, `-|`, `|-`, `-|-`;
  - with an arrowhead at the end: `->`, `~>`, `-~>`, `~->`, `-|>`, `|->`, `-|->`;
  - with an arrowhead at the start: `<-`, `<~`, `<-~`, `<~-`, `<-|`, `<|-`, `<-|-`;
  - with an arrowhead at each end: `<->`, `<~>`, `<-~>`, `<~->`, `<-|>`, `<|->`, `<-|->`.
- The lines of the shapes:
  - `-` is a straight line;
  - `~` is a curve that leaves the first node and arrives at the second node along the time axis;
  - `-~` is a curve that leaves along the time axis and arrives directly;
  - `~-` is a curve that leaves directly and arrives along the time axis;
  - `-|` goes along the time axis, then along the other axis;
  - `|-` goes along the other axis, then along the time axis;
  - `-|-` goes along the time axis to the middle, then along the other axis, then along the time axis.
- An arrowhead is a filled triangle with its point on the node. Its direction is the direction of the line at that end.
- The label is the text after the first blank, with no blank at its two ends. The label is at the middle of the line, on a white box, so that the label stays readable.
- The diagram draws the edges above the waves. The label of a node and the label of an edge go through `escapeXml`.
- The reader rejects each of these edges with `E_INPUT`. The message gives the index of the edge, from 0, for example `edge[2]`:
  - an edge that is not a text, and an edge with less than 3 characters before the first blank;
  - a shape outside the list. The message names the shape;
  - a node name that no signal declares. The message names the node;
  - an edge from a node to the same node.

Decisions that the owner can change:

- A node character other than `.`, an ASCII letter and an ASCII digit rejects with `E_INPUT`. The original tool accepts each character. The strict rule keeps each edge text unambiguous.
- A node text with more characters than the wave has cells plus 1 rejects with `E_INPUT`.
- A node before the first column rejects with `E_INPUT`. A phase above 0 can move a node there, and the diagram has no place for that node.
- The label of a node is next to the node, not on the node. Thus the label does not hide an arrowhead.

#### WaveDrom head, foot and config

- `head` and `foot` are top-level keys. Each is an object with the keys `text`, `tick`, `tock` and `every`, each optional.
- `text` is a plain text. `head.text` gives a centered title above the diagram, and `foot.text` gives a centered caption below the diagram.
- A `text` that is a JsonML array rejects with `E_UNSUPPORTED`. The message tells that the reader reads only plain text. A `text` of any other type rejects with `E_INPUT`.
- `tick` is a whole number from -1000000 to 1000000. The diagram writes a number on each border of the columns. The first border has the number `tick`, and each next border has 1 more.
- `tock` is a whole number in the same range. The diagram writes a number at the middle of each column. The first column has the number `tock`.
- `every` is a whole number from 1 to 4096. The default is 1. With `every`, only each border and each column whose index is a multiple of `every` gets a number. The index starts at 0.
- The numbers of `head` are above the waves, and the numbers of `foot` are below the waves. One object can have `tick` and `tock` together.
- A diagram with a title or a caption is as wide as the text needs, by the estimate of the layout. The waves stay on the left.
- An empty object, and an object with an empty `text` and no numbers, draw nothing.
- `config` is a top-level key. Its value is an object. `config.hscale` is a whole number from 1 to 8. The default is 1. A column is `hscale` times 40 pixels wide.
- A key of `head`, `foot` or `config` that the reader does not know gives a warning, and the diagram ignores the key. This rule includes `config.skin`.
- A `head`, a `foot` and a `config` must each be an object. Any other value rejects with `E_INPUT`.
- A `tick`, `tock`, `every` or `hscale` of the wrong type or outside its range rejects with `E_INPUT`. The message names the key, for example `head.tick`.
- A source with none of the keys `node`, `edge`, `head`, `foot` and `config` gives the same SVG bytes as before these keys. The diagram of a `vcd` source also keeps its bytes.

The reader checks these limits also, and a source over one of them rejects with `E_LIMIT`:

- the edges: 256;
- the characters of one edge text, of one `head.text` and of one `foot.text`: 256.

#### WaveDrom outputs

- The `svg` output comes from the SVG writer. Each text goes through `escapeXml`, and the document goes through `sanitizeSvg`. The output is the same for the same source.
- The `png` output comes from the raster stage. It takes the option `scale`, a number above 0. The default is 1.
- The `pdf` output prints the SVG in the browser stage, on one page of the diagram size. A side over 16384 CSS pixels rejects with `E_LIMIT` before the browser starts. A render with no browser path rejects with `E_STAGE_MISSING`.
- The `svg` and `pdf` outputs take no option.
- The `reg` and `assign` diagrams are out of scope. A `head.text` or a `foot.text` with JsonML markup, and the skins of `config.skin`, are not supported.
- The call `check` reads a `wavedrom` source with the reader and draws nothing. Each fault has the place in its message, and no line number: `JSON.parse` gives no line for a value.

### VCD

The input type `vcd` draws a window of a value change dump as a timing diagram. A simulator of digital hardware writes the dump (IEEE 1364, the four-state format).

#### VCD decisions

- The owner of the project asked for the feature, so the demand is on record.
- The reader is a reader of the engine (`src/vcd/reader.ts`), with no dependency.
- The drawing is the drawing of the WaveDrom stage. The sampling gives the rows of the diagram to `drawWaveDiagram` in the signal form of `src/wavedrom/reader.ts`. The stage writes no WaveJSON text and parses none.
- A dump can be larger than `maxSourceBytes` (10 MB by default). Such a dump rejects with `E_LIMIT`, so the feature helps for a small dump or for a part of a dump.
- The owner can change each decision of this section. These decisions took the smaller and safer option:
  - The extended VCD is out of scope. A value character other than `0`, `1`, `x` and `z` rejects.
  - The diagram shows no real variable and no string variable. Their value changes are skipped with one warning.
  - The rows are a flat list. The diagram draws no group for a scope and no time axis.
  - A name in `signals` that fits two variables rejects. The reader does not select one of them.

#### VCD source

- The source is a text of words. A space, a tab, a carriage return or a line feed is between two words.
- The header is a list of sections. A section starts with a keyword and ends with the word `$end`.
  - `$timescale` holds a number (1, 10 or 100) and a unit (`s`, `ms`, `us`, `ns`, `ps` or `fs`), as one word or as two words.
  - `$scope <kind> <name> $end` opens a scope. `$upscope $end` closes the last open scope. Scopes nest.
  - `$var <type> <size> <code> <name> [range] $end` declares a variable in the open scope, or at the top level.
    - `<size>` is the number of bits. `<code>` is the identifier code: 1 or more printable ASCII characters.
    - `[range]` is a bit select or a part select, for example `[7:0]`. The range is its own word or the end of the name word.
    - Two variables can share one code. Then the two variables must have the same size, and each value change is a change of the two.
  - `$comment`, `$date` and `$version` are read and dropped.
  - `$enddefinitions $end` ends the header. Each other keyword in the header gives one warning, and the reader skips its section.
- The body is a list of time marks and value changes.
  - `#<time>` sets the time: a whole number of timescale units. A time cannot be less than the time before it.
  - A scalar change is one value character and the code, in one word, for example `1!`.
  - A vector change is `b`, the bits, a space and the code, for example `b1010 !`.
    - A value with fewer bits than the variable is extended on the left. The new bits are `x` or `z` when that character is its first bit. In each other case they are `0`.
    - A value with more bits than the variable rejects.
  - A scalar change of a vector is the same as a vector change with one bit.
  - The value characters are `0`, `1`, `x` and `z`. The capital letters `X`, `Z` and `B` are read as the small letters.
  - A real change (`r<number> <code>`) and a string change (`s<text> <code>`) are skipped. The first one gives one warning.
  - `$dumpvars`, `$dumpall`, `$dumpon` and `$dumpoff` open a list of changes that ends with `$end`. The reader reads the changes as each other change.
  - A `$comment` section in the body is dropped.
  - A change before the first time mark has the time 0.
- The start of the dump is its first time mark. The end of the dump is its last time mark. A dump with no time mark has the start 0 and the end 0.

#### VCD options

Each pair of `vcd` takes these options. The `png`, `webp` and `jpeg` pairs take their image options also.

| Option | Value | Default |
|---|---|---|
| `signals` | a comma list of names | the first 8 variables that the diagram can show, in the order of the dump |
| `from` | the first time of the window, a whole number from 0 | the start of the dump |
| `to` | the time where the window ends, a whole number above `from` | `from` plus 32 steps, but not more than the end of the dump plus 1 step |
| `step` | the time of one cell, a whole number from 1 | the smallest gap between two changes in the window |

- An item of `signals` is the path of a variable, or its name. The path is the names of its scopes and its name, with a `.` between them, for example `top.cpu.clk`.
  - The item can have the range at its end, for example `data[7:0]`.
  - The reader looks for a variable with that path first. With no such variable, the reader looks for the variables with that name.
  - An item that fits no variable rejects with `E_INPUT`. A name that fits two or more variables rejects with `E_INPUT`, and the message gives two of the paths.
  - A selected variable must have a type other than `real`, `realtime` and `string`, and a size from 1 to 1024 bits.
  - The default selection ignores each variable that the diagram cannot show. When the dump holds more such variables than 8, the render gives a warning with the two counts.
- The window is the times from `from` up to, but not including, `to`. `from` after the end of the dump rejects with `E_INPUT`, and `to` at or before `from` rejects with `E_INPUT`.
- The default of `step` reads the times at which a selected signal changes its value.
  - With `to`, the step is the smallest gap between two such times in the window. With fewer than two such times, the step gives 32 cells.
  - Without `to`, the step is the smallest gap between two of the first 33 such times at or after `from`. With fewer than two such times, the step is 1.
  - A default step that gives more than 512 cells becomes the smallest step that gives 512 cells or fewer. The render then gives a warning.
- A window of more than 512 cells from the options of the caller rejects with `E_LIMIT`.

#### VCD sampling

- The diagram has one row for each selected signal, in the order of `signals`, and one cell for each step.
- A cell shows the value of the signal at the start of the cell. The value is that of the last change at or before that time.
- A signal with no change at or before the start of a cell shows an unknown value there.
- A change inside a cell shows at the start of the next cell.
- Two or more changes of a signal after the start of a cell, and not after its end, hide a value. The render gives one warning for each such signal. The warning names the signal and the start time of the first such cell.
- Two changes of a signal at one time are one change, and the last value counts. A change to the same value is no change.
- A signal of 1 bit shows as a level: `0`, `1`, `x` (unknown) or `z` (high impedance), as in section "WaveDrom".
- A signal of 2 or more bits shows as a bus value. The label of the value is its hex text, with no prefix.
  - A hex digit holds 4 bits. A digit with an `x` bit is `x`. A digit with a `z` bit and no `x` bit is `z`.
  - A new value starts a new bus value. The same value continues its bus value.
- The name of a row is the name of the variable with its range. When two rows have the same name, each of them shows its path.

#### VCD limits and rejections

The reader makes one linear scan of the source. It keeps only the changes of the selected signals inside the window. A source over a limit rejects with `E_LIMIT`:

- the nesting of the scopes: 32 levels;
- the scopes and the variables of the header together: 65536;
- the characters of one word of a scope or of a variable (a kind, a type, a size, a name or a code): 256;
- the characters of the range of a variable, with each of its words: 256;
- the selected signals: 64;
- the bits of a selected signal: 1024;
- the cells of one row: 512;
- the kept changes of the selected signals: 65536;
- a time, and an end of the window: 9007199254740991.

The reader rejects each of these sources with `E_INPUT`. The error has the line and the column of the word that has the fault:

- a section with no `$end`;
- a header with no `$enddefinitions`. This error has no position, because no word has the fault;
- a `$timescale` with a number or a unit outside the lists above;
- a `$var` with a size that is not a whole number, or with no code or no name;
- a `$var` with a word after the name that is not a range;
- an `$upscope` with no open scope;
- a time that is not a whole number, and a time less than the time before it;
- a value change with a code that the header does not declare, with no code, or with a value character outside the list above;
- a vector value with more bits than its variable;
- two variables that share one code and have different sizes;
- a word in the body that is none of the items of section "VCD source".

A dump with no variable that the diagram can show rejects with `E_INPUT`. A fault of a selected variable has the line of its `$var` section.

#### VCD outputs

- The `svg`, `png` and `pdf` outputs come from the WaveDrom stage, with the rules of section "WaveDrom outputs". Each name and each label goes through `escapeXml`, and the document goes through `sanitizeSvg`.
- The `webp` and `jpeg` outputs come from the browser stage, as for each input type that has `png`.
- The `json` output is the `waveform` schema of section "Structure output".
- The check mode runs the reader and the sampling with the default options. Each fault has its line and its column.

### BPMN

- The input type `bpmn` takes a BPMN 2.0 file as XML text. The outputs are `svg`, `png` and `pdf`.
- Part 1 of the feature holds tasks, events, gateways, sequence flows and sub-processes. The graph stage sets the layout.
- Part 2 holds pools, lanes and message flows. Section "Pools, lanes and message flows" gives the rules.
- Part 3 holds the positions of the file. Section "The positions of the file" gives the rules.
- Decisions of this increment. The owner can change each decision:
  - The owner asked for the feature. That request is the record of the demand.
  - The XML reader is a reader of the engine (`src/xml/strict.ts`), with no dependency. `parse5` reads HTML and is not an XML reader, so the engine does not use it for XML.
  - The corpus holds files that the project wrote. The corpus holds no file of a third party, so no licence question applies.
  - A gateway marker is an ASCII letter or sign, because the raster stage has one font with no symbol glyphs.
- The mapper (`src/bpmn/model.ts`) reads the element tree. The DOT writer (`src/bpmn/dot.ts`) writes DOT. The graph stage draws the DOT, so the SVG goes through `sanitizeSvg`.
- A file with complete positions does not go through the graph stage. The SVG writer of the stage (`src/bpmn/svg.ts`) draws it, and that SVG goes through `sanitizeSvg` also.
- No reference renderer runs in the tests. The expected test images of this backend are the output of the engine, and a reviewer looks at each image.

#### The XML reader

- The reader is in `src/xml/strict.ts`. The BPMN stage and the DMN stage share it. The subpath `./bpmn` exports it.
- The 3MF reader of the mesh stage uses it for the XML parts of a package.
- A caller can give the function `take`. The reader calls `take` with each element that closes and with the parent of the element.
  - When `take` gives `true`, the element leaves the tree, and the element count decreases by one.
  - Thus a caller reads a long list of small elements with a small tree. The 3MF reader takes each vertex and each triangle in this way.
  - The caller sets its own limit on the elements that it takes.
- A caller can set the option `skipBlankText`. Then text of white space only is not text of its element. Such text does not count against the text limit.
  - Thus the line ends between the elements of a long list are not a limit. The 3MF reader sets this option.
- The reader is strict. It reads the XML declaration, elements, attributes, text, CDATA sections and comments. It gives a tree of elements.
- The reader resolves the `xmlns` declarations. Each element and each attribute with a prefix has a namespace URI and a local name.
  - The mapper compares the namespace URI and the local name, and never the prefix. So `bpmn:task`, `bpmn2:task`, `semantic:task` and `task` are the same element when the URI agrees.
  - A prefix with no declaration rejects. The prefix `xml` has its fixed URI. An element name with the prefix `xmlns` rejects.
  - An attribute with no prefix has no namespace.
- Each rejection below gives `E_INPUT` with the line and the column:
  - a DOCTYPE declaration, an entity declaration and each other `<!` declaration;
  - a processing instruction, and an XML declaration that is not at the start of the source;
  - an XML declaration with a version that is not `1.0`, or with a pseudo-attribute that XML does not define;
  - an entity reference that is not `&lt;`, `&gt;`, `&amp;`, `&quot;` or `&apos;`, and a `&` that starts no reference;
  - a numeric character reference to a character that XML 1.0 forbids, or with no digit;
  - a reference that is longer than 16 characters, from its `&` to its `;`;
  - a character in the source that XML 1.0 forbids, which includes a surrogate with no partner;
  - an end tag that does not agree with its start tag, an element that does not close, and an end tag with no start tag;
  - an attribute that an element holds two times, by its written name or by its namespace URI and local name;
  - an attribute with no value, a value with no quotes, and a `<` in a value;
  - a name that is not an XML name, and a name with more than one colon;
  - text that is not white space outside the root element, a second root element, and a source with no element;
  - `]]>` in text, a comment that holds `--`, and a comment or a CDATA section that does not close.
- The limits are constants of the reader. Each limit rejects with `E_LIMIT`, the line and the column, before the reader copies the text:
  - `MAX_NESTING` (256) open elements, see invariant I3;
  - 20000 elements in one source;
  - 64 attributes on one element;
  - 256 characters in a name;
  - 4096 characters in an attribute value;
  - 65536 characters in the text of one element. The text of a child element does not count.
  - The reader counts a value and a text as the source writes them, so a reference counts with its full length.
- `maxSourceBytes` rejects a large source in `render`, before a worker starts and before the reader runs.
- The reader goes forward only, in linear time (invariant I4). The reader has no recursion.
- The reader changes each tab and each line end in an attribute value to a space, as XML 1.0 specifies. It changes CRLF and CR in text to LF.
- The reader permits one byte order mark at the start of the source.
- A name starts with an ASCII letter, an underscore or a character outside ASCII. The reader does not check the Unicode class of a character outside ASCII.
- A message shows not more than 40 characters of a name or a reference of the source.
- An `encoding` in the XML declaration that is not `UTF-8` gives a warning. The source is text already, so the reader does not decode it.

#### The BPMN subset

- The root element must be `definitions` in the namespace `http://www.omg.org/spec/BPMN/20100524/MODEL`. Any other root rejects with `E_INPUT`.
- A file with no collaboration gives the first `process` child of `definitions`, in the order of the file. A file with no `process` rejects with `E_INPUT`.
- A file with a collaboration gives the process of each participant. Section "Pools, lanes and message flows" gives the rules.
- The mapper reads these elements of the process and of each sub-process in it:

| Element | Drawing |
|---|---|
| `task`, `userTask`, `serviceTask`, `scriptTask`, `manualTask`, `businessRuleTask`, `sendTask`, `receiveTask` | one box with round corners and the name |
| `callActivity` | a box with round corners, a thick border and the name |
| `startEvent` | a circle with a thin border |
| `endEvent` | a circle with a thick border |
| `intermediateCatchEvent`, `intermediateThrowEvent`, `boundaryEvent` | a circle with a double border |
| `exclusiveGateway` | a diamond with the marker `X` |
| `parallelGateway` | a diamond with the marker `+` |
| `inclusiveGateway` | a diamond with the marker `O` |
| `eventBasedGateway` | a diamond with the marker `E` |
| `complexGateway` | a diamond with the marker `*` |
| `subProcess`, `transaction`, `adHocSubProcess` | a cluster with round corners and the name, around the elements of the sub-process |
| `sequenceFlow` | an arrow from `sourceRef` to `targetRef`, with the name as its label |

- The name of an event or a gateway is a label next to the shape. The name of the process is the title of the drawing.
- A sub-process with no drawn element in it is a box with the name and the marker `[+]`.
- A sequence flow that starts or ends at a sub-process stops at the border of the cluster.
- A `boundaryEvent` has a dotted line with no arrow to the element that `attachedToRef` names. The graph stage cannot put the event on the border.
- The drawing goes from left to right.
- The mapper does not draw the type of an event (message, timer, error) and the marker of a default or conditional flow.
- Each rejection below gives `E_INPUT` with the line and the column of the element:
  - a `sequenceFlow` with no `sourceRef` or no `targetRef`, or with a reference that names no drawn element of the process;
  - a `boundaryEvent` with no `attachedToRef`, or with an `attachedToRef` that names no drawn element of the process;
  - a process with no element that the engine draws;
  - an `id` that two drawn elements of the process share.
- Each case below gives one warning, and the render continues:
  - a second `process` in a file with no collaboration: the engine draws the first process only;
  - a `laneSet` in a sub-process: the engine draws no lane of a sub-process;
  - each kind of element in a process or a sub-process that the table does not list. The warning names the kind, the count and the first line.
- The mapper gives one warning with a count for each kind of element that it ignores from this list: `documentation`, `extensionElements`.
- The mapper ignores some elements with no warning, because they have no shape:
  - `incoming`, `outgoing`, `ioSpecification` and `property`;
  - `dataInputAssociation`, `dataOutputAssociation`, `multiInstanceLoopCharacteristics` and `standardLoopCharacteristics`;
  - `conditionExpression`, `script` and each event definition.
- The mapper ignores each other child of `definitions` with no warning. Examples are `message`, `signal`, `error`, `itemDefinition` and `import`. The engine opens no file that an `import` names.
- The mapper does not read the content of `extensionElements`. The content is data of a vendor.
- Each name of the file goes through the DOT escape (`escapeDot`) into a quoted DOT string. A line end in a name is a line end of the label. Graphviz reads an entity reference in a label, so each `&` of a name goes into the DOT text as `&amp;`. The DOT identifiers are numbers of the engine, never text of the file.
- The `bpmn` pairs take no option, except `scale` for the `png` output, as for the `sysml` input.
- The type has `png`, so it also has `webp` and `jpeg` from the browser stage, with the options `scale` and `quality`.

#### Pools, lanes and message flows

- Decisions of this part. The owner can change each decision:
  - A pool and a lane are frames (clusters) of the graph stage. The graph stage sets the position of each frame, so a pool is not a band across the full drawing.
  - The mapper reads `processRef`, `sourceRef` and `targetRef` as plain ids. A value with a prefix names no element.
  - The engine has no option for this part.
- The mapper reads the first `collaboration` child of `definitions`. A second `collaboration` gives one warning.
- A collaboration with no `participant` draws nothing of its own. The engine draws the first process, and one warning tells the user.
- Each `participant` of the collaboration is one pool, in the order of the file. The name of the participant is the label of the pool.
  - A participant with a `processRef` is a frame around the elements of that process.
  - A participant with no `processRef` is one box with its name. A participant whose process holds no drawn element and no lane is the same box.
  - The name of the collaboration is the title of the drawing.
  - A process that no participant names is not drawn. One warning gives the number of these processes.
  - A process of a pool can be empty. The rejection of a process with no drawn element applies only to a file with no pool.
- Each `lane` of a `laneSet` of a drawn process is one frame in its pool, or in the drawing when the file has no pool.
  - A `flowNodeRef` of a lane names one element by its `id`. The element goes into the frame of the lane.
  - A `childLaneSet` of a lane holds lanes that are frames in the frame of that lane.
  - An element that a lane and a lane in it name goes into the inner lane.
  - An element that no lane names stays in the pool, out of each lane.
  - A lane with no drawn element is an empty frame with its name.
- Each `messageFlow` of the collaboration is a dashed arrow with an open arrowhead and a small circle at its start. Its name is its label.
  - Each end of a message flow is a drawn element of a pool, or a participant. An end at a participant stops at the border of the pool.
  - A message flow does not change the rank of an element in the layout.
- The mapper gives one warning for each kind of other element in the collaboration, with its count and its first line. The count of `documentation` and `extensionElements` includes these elements in the collaboration.
- Each rejection below gives `E_INPUT` with the line and the column of the element:
  - a `participant` with a `processRef` that names no process of the file;
  - two participants that name one process, and an `id` that two participants share;
  - a `flowNodeRef` that names no drawn element at the top level of its process;
  - an element that two lanes name, when neither lane holds the other;
  - a `messageFlow` with no `sourceRef` or no `targetRef`, or with a reference that names no drawn element of a pool and no participant;
  - a `messageFlow` whose two ends are in one pool;
  - a `sequenceFlow` whose two ends are in two processes.
- The engine makes the identifier of each frame in the DOT text from a counter, as for each element.

#### The positions of the file

- Decisions of this part. The owner can change each decision:
  - The engine uses the positions only when they are complete. A drawing with some positions of the file and some of the graph stage is not possible.
  - The engine reads the first `BPMNDiagram` and its first `BPMNPlane`. A second `BPMNDiagram` gives one warning.
  - A bad number or a bad reference in the plane rejects the file. The engine does not go to the layout of the graph stage then, because the file has a fault.
  - The engine has no option for this part. A user who wants the layout of the graph stage removes the `BPMNDiagram` from the file.
- The reader (`src/bpmn/di.ts`) reads each `BPMNShape` and each `BPMNEdge` of the plane, by namespace URI and local name:
  - A `BPMNShape` holds one `Bounds` element of the namespace `http://www.omg.org/spec/DD/20100524/DC` with `x`, `y`, `width` and `height`.
  - A `BPMNEdge` holds two or more `waypoint` elements of the namespace `http://www.omg.org/spec/DD/20100524/DI`, each with `x` and `y`.
  - A `BPMNLabel` in a shape or an edge can hold one `Bounds` element. The engine puts the name of an event, a gateway or a flow there.
  - `isExpanded` of the shape of a sub-process and `isHorizontal` of the shape of a pool or a lane are `true` or `false`.
- Each number is a decimal number: an optional sign, digits, an optional fraction and an optional exponent. The text is 32 characters at most.
  - `INF`, `NaN`, a hexadecimal number, an empty text and a number with a space reject with `E_INPUT`.
  - A number that is larger than 1000000 or smaller than -1000000 rejects with `E_LIMIT`.
  - A `width` or a `height` that is not larger than 0 rejects with `E_INPUT`.
- The attribute `bpmnElement` of a shape or an edge names one element of the file by its `id`:
  - A shape or an edge with no `bpmnElement` rejects with `E_INPUT`. A `bpmnElement` that is the `id` of no element of the file rejects also.
  - A shape that names a flow, and an edge that names an element with a shape, reject with `E_INPUT`.
  - Two shapes or two edges of the plane that name one drawn element reject with `E_INPUT`.
  - A shape or an edge of an element that the engine does not draw has no effect. Its numbers and its reference get the same checks.
  - The `bpmnElement` of the `BPMNPlane` gets the same check when the plane has one.
- The positions are complete when each drawn element has a position:
  - each element of the table of section "The BPMN subset", each pool and each lane has one shape;
  - each sequence flow and each message flow has one edge.
- The shape of a sub-process shows the sub-process open only when `isExpanded` is `true`. In each other case, the sub-process is one box with its name and the marker `[+]`.
  - The elements in a closed sub-process need no position, and the engine does not draw them. One warning tells the user.
  - A flow with an end in a closed sub-process needs no position, and the engine does not draw it.
- When the positions are not complete, the graph stage sets the layout. One warning gives the number of drawn elements with a position and the number of drawn elements.
- A file with no `BPMNDiagram` goes to the graph stage with no warning. Its SVG is the same as before this part, byte for byte.
- The page is the smallest rectangle around each used shape, each used label and each waypoint. A page that is wider or higher than 20000 units rejects with `E_LIMIT`.
- The SVG writer (`src/bpmn/svg.ts`) draws at the positions of the file. One unit of the file is one CSS pixel:
  - The origin of the SVG is the top left of the page, less a margin. So a file with negative positions gives a correct drawing.
  - A task, a call activity and a closed sub-process are boxes with round corners. The name is in the middle of the box, in lines that the width of the box sets. A name that is too long for its box is cut, and one warning gives the count.
  - An open sub-process is a box with round corners, with its name at the top left.
  - An event is a circle and a gateway is a diamond, with the borders and the markers of the table.
  - The name of an event or a gateway is in the bounds of its `BPMNLabel`. With no such bounds, the name is below the shape.
  - A pool and a lane are rectangles. The name is on the left side and reads from bottom to top. With `isHorizontal="false"`, the name is at the top.
  - A flow is a line through its waypoints with an arrowhead at the last waypoint. A message flow is dashed, with an open arrowhead and a small circle at the first waypoint.
  - The name of a flow is in the bounds of its `BPMNLabel`. With no such bounds, the name is at the middle waypoint segment.
  - A `boundaryEvent` is at its position, which is on the border of its host. The dotted line of the graph layout is not drawn.
  - The name of the process or the collaboration is the title, above the page.
- The writer writes each name through `escapeXml`. Each number of the SVG is a finite number with two decimals at most.
- The writer does not measure text. It estimates the width of a character, as the table writer of the DMN stage does.
- The check mode reads the positions also. So a bad number, a bad reference and the warning of positions that are not complete are findings of `check`.
- The `png`, `webp`, `jpeg` and `pdf` outputs draw the same SVG.

### SCXML

- The input type `scxml` takes one state chart as XML text. The format is State Chart XML (SCXML) of the W3C. The outputs are `svg`, `png`, `pdf` and `json`.
- The engine draws the chart. The engine never runs the chart, never runs a script of the file and never evaluates an expression of the file.
- Decisions of this increment. The owner can change each decision:
  - The owner asked for the feature. That request is the record of the demand.
  - The XML reader of the BPMN input (section "The XML reader") reads the file. Thus each rejection and each limit of that reader applies.
  - The corpus holds files that the project wrote. The corpus holds no file of a third party, so no licence question applies.
  - The marker of a history state is the ASCII text `H` or `H*`, because the raster stage has one font with no symbol glyphs.
  - A state with no `id` is permitted, because the standard lets a processor make the id. Such a state has an empty label.
  - The engine does not check the `version` attribute and the `datamodel` attribute of the root.
- The mapper (`src/scxml/model.ts`) reads the element tree and checks each reference. The DOT writer (`src/scxml/dot.ts`) writes DOT. The graph stage draws the DOT, so the SVG goes through `sanitizeSvg`.
- The mapper compares the namespace URI and the local name of an element, and never the prefix. The namespace is `http://www.w3.org/2005/07/scxml`.
- No reference renderer runs in the tests. The expected test images of this backend are the output of the engine, and a reviewer looks at each image.

#### The SCXML subset

- The root element must be `scxml` in the namespace of SCXML. Any other root rejects with `E_INPUT`.
- The mapper reads these elements:

| Element | Drawing |
|---|---|
| `state` with no child state | one box with round corners and the `id` |
| `state` with a child state (a compound state) | a cluster with round corners and the `id`, around its child states |
| `parallel` | a cluster with a dashed border and the `id`. Its child states are regions. The graph stage puts regions with no arrow between them side by side. A `parallel` with no child state is a box with a dashed border. |
| `final` | a filled double circle, with the `id` next to it |
| `history` | a circle with the text `H`. A history state with the type `deep` has the text `H*`. |
| the initial of the chart or of a compound state | a filled dot, with an arrow to each initial state |
| `transition` | an arrow from the state that holds the transition to each target, with a label |

- A child state is a `state`, a `parallel`, a `final` or a `history` element.
- The initial of a compound state comes from one of three places:
  - the `initial` attribute of the state, which holds one id or more;
  - the `initial` child of the state, which holds one `transition` with a `target`;
  - the first child in document order that is a `state`, a `parallel` or a `final`, when the state has neither.
- The initial of the chart comes from the `initial` attribute of the root. Without that attribute, the initial is the first child state of the root.
- A `parallel` has no initial dot, because all its regions are active together.
- The label of a transition is the `event`, then the `cond` in square brackets, for example `go [x > 1]`. A transition with neither has no label.
  - The condition is text only. A test holds that the text of a condition and of a script changes no output except the label.
- A `target` holds one id or more, with blanks between them. A transition with more than one target has one arrow for each target, with the same label.
- A transition with no `target` stays in its state. Its drawing is a loop at the state, with the label.
- The default transition of a `history` is an arrow from the history circle to each target.
- A state that holds an `onentry` element shows the fixed row `entry / ...` below its id. A state that holds an `onexit` element shows the fixed row `exit / ...`.
  - The rows show no text of the file.
- The mapper counts each `datamodel`, each `script` and each `onentry` with content. One warning for each kind gives its count. The mapper ignores `onexit`, `invoke` and `donedata` with no warning.
  - Thus the mapper reads no `script`, `assign`, `send`, `raise`, `log`, `if` and `foreach` element. Their text reaches no output.
- Each other kind of element in the root or in a state gives one warning. The warning names the kind, the count and the first line.
  - Examples are an element of a tool in another namespace, a `final` in a `parallel` and a `transition` in a `final`.
  - The mapper reads only the `transition` of an `initial` child, and ignores its other content.
- The `name` of the root is the title of the drawing. The drawing goes from the top to the bottom.
- An arrow that starts or ends at a compound state or at a `parallel` stops at the border of the cluster.
  - Graphviz cannot stop an arrow at the border of a cluster that holds the other end of the arrow.
  - Such an arrow, and the loop of a transition with no target, ends at a small point inside the cluster.
- Each id and each label of the file goes through the DOT escape (`escapeDot`) into a quoted DOT string. The DOT identifiers are numbers of the engine, never text of the file.

#### SCXML limits and rejections

- Each rejection below gives `E_INPUT` with the line and the column of the element:
  - a root that is not `scxml` in the namespace of SCXML;
  - a chart with no child state in its root;
  - an `id` that two states share, an empty `id`, and an `id` that holds a blank;
  - a `target` or an `initial` attribute with no id in it;
  - a `target` or an initial that names no state of the chart. The position is that of the `transition`, or of the element with the `initial` attribute;
  - an initial of a state that names a state outside that state, and an `initial` attribute on a state with no child state;
  - a state with an `initial` attribute and an `initial` child together, and a state with two `initial` children;
  - an `initial` child that does not hold one `transition` with a `target`;
  - a `type` of a `transition` that is not `internal` or `external`, and a `type` of a `history` that is not `shallow` or `deep`.
- The limits are constants of the mapper (`MAX_SCXML_STATES`, `MAX_SCXML_ARROWS`, `MAX_SCXML_ID` and `MAX_SCXML_LABEL`). Each limit rejects with `E_LIMIT`, the line and the column, before the graph stage runs:
  - 500 states in one chart, where each `state`, `parallel`, `final` and `history` counts;
  - 1000 arrows in one chart, where each target of a transition and each initial state counts one arrow;
  - 256 characters in an `id`;
  - 256 characters in an `event` and 256 characters in a `cond`.
- The XML reader bounds the nesting of the states at `MAX_NESTING` open elements, see invariant I3.
- The time limit of the render bounds the layout of the graph stage.

#### SCXML outputs

- The `scxml` pairs take no option, except `scale` for the `png` output, as for the `bpmn` input.
- The type has `png`, so it also has `webp` and `jpeg` from the browser stage, with the options `scale` and `quality`.
- The `json` output is the `graph` schema with the source `scxml`, the diagram `state` and the direction `TB`:
  - Each state is a node with its `id`, its kind (`state`, `parallel`, `final` or `history`) and its line. A state with no `id` has the id `[state N]`, where N is its number in document order.
  - The attributes of a node hold `type` for a history state, and `entry` or `exit` with the value `true` for a state with such content.
  - Each initial dot is a node of the kind `initial`. Its id is `[chart initial]` for the chart. For a state, the id is `[initial]`, a space and the id of the state.
  - Each compound state and each `parallel` is also a group with the same id. The group holds each node inside it. The attribute `kind` of the group is `state` or `parallel`.
  - Each arrow is an edge with the kind `transition` or `initial`, its label and its line. The attributes hold `event`, `cond` and `type` when the file gives them.
  - A transition with no target is an edge from its state to the same state, with the attribute `targetless` of the value `true`.
  - An id of the file holds no blank, so no id of the file is equal to an id that the engine makes.
- The check mode runs the XML reader and the mapper with its reference checks. It draws nothing.

### CMMN

- The input type `cmmn` takes one file of case models as XML text. The format is Case Management Model and Notation (CMMN) 1.1 of the OMG. The outputs are `svg`, `png`, `pdf` and `json`.
- The engine draws the case plan model of the first case. The engine never runs a case, never evaluates an expression of the file and never evaluates a condition of a sentry.
- Decisions of this increment. The owner can change each decision:
  - The owner asked for the feature. That request is the record of the demand.
  - The strict XML reader (section "The XML reader") reads the file. Thus each rejection and each limit of that reader applies.
  - The corpus holds files that the project wrote. The corpus holds no file of a third party, so no licence question applies.
  - The first `CMMNDiagram` of the first `CMMNDI` gives the layout when it has all positions. Without a diagram, the graph stage sets the layout.
  - The graph stage cannot put a shape on the border of another shape. Thus the diamond of a criterion is the head of its arrow, which touches the border of the element.
  - Each marker is ASCII text, because the raster stage has one font with no symbol glyphs.
  - One stage has one plan item at most. A second plan item of the same stage rejects, because the drawing would show the content of the stage two times.
  - The engine reads CMMN 1.1 only. A file in the namespace of CMMN 1.0 rejects.
  - The planning table and each discretionary item are out of scope.
- The mapper (`src/cmmn/model.ts`) reads the element tree and checks each reference. The DOT writer (`src/cmmn/dot.ts`) writes DOT. The graph stage draws the DOT, so the SVG goes through `sanitizeSvg`.
- The mapper compares the namespace URI and the local name of an element, and never the prefix. The namespace is `http://www.omg.org/spec/CMMN/20151109/MODEL`.
- No reference renderer runs in the tests. The expected test images of this backend are the output of the engine, and a reviewer looks at each image.

#### The CMMN subset

- The root element must be `definitions` in the namespace of CMMN 1.1. Any other root rejects with `E_INPUT`.
- The mapper reads the first `case` of the root. A file with more cases gives one warning with the count.
- The case must hold one `casePlanModel`. The mapper reads each `caseFileItem` of the `caseFileModel`, also a case file item in a `children` element.
- The case plan model and each `stage` element hold plan items, sentries and definitions. A definition is one of the element kinds of the table below, or a `stage`.
- A `planItem` is one drawn element. Its `definitionRef` names its definition, and the definition gives the kind.
- The mapper reads these elements:

| Element | Drawing |
|---|---|
| `casePlanModel` | a cluster with the name, around each other element |
| a plan item of a `stage` that holds a drawn plan item | a cluster with the name, around the plan items of the stage |
| a plan item of a `stage` with no plan item | an octagon with the name |
| a plan item of a `task` | a box with round corners and the name |
| a plan item of a `humanTask`, `processTask`, `caseTask` or `decisionTask` | the same box, with the row `<<human>>`, `<<process>>`, `<<case>>` or `<<decision>>` above the name |
| a plan item of a `milestone` | an oval with the name |
| a plan item of an `eventListener` | a double circle, with the name next to it |
| a plan item of a `timerEventListener` or a `userEventListener` | a double circle with the letter `T` or `U`, with the name next to it |
| `caseFileItem` | a note shape with the name, in the cluster of the case plan model |
| each on part of the sentry of an `entryCriterion` or an `exitCriterion` | a dashed arrow from the source of the on part to the element with the criterion |

- The name of a plan item is its `name`. Without that attribute, the name is the `name` of its definition. Without the two, the element has no name.
- The name of the case plan model is its `name`. Without that attribute, the name is the `name` of the case.
- A plan item of a stage puts the plan items of that stage inside its cluster. The position of the `stage` element in the file does not change the drawing.
- A stage that no plan item names is not in the drawing, and its plan items are not in the drawing. One warning gives the count of such stages.
- A plan item holds each `entryCriterion` and each `exitCriterion` of the element. The case plan model holds `exitCriterion` elements only.
- The `sentryRef` of a criterion names a `sentry`. A sentry holds `planItemOnPart` elements, `caseFileItemOnPart` elements and one `ifPart` at most.
  - The `sourceRef` of a `planItemOnPart` names a plan item. The `sourceRef` of a `caseFileItemOnPart` names a case file item.
  - The text of the `standardEvent` child of an on part is the event of the arrow.
  - The text of the `condition` child of the `ifPart` is the condition of the sentry.
  - The mapper reads the first `standardEvent` of an on part and the first `condition` of the `ifPart`.
  - The mapper reads each sentry of the case, also a sentry that no criterion names. Thus each reference of each sentry has its check.
- The arrow of an entry criterion has an empty diamond at its head. The arrow of an exit criterion has a filled diamond at its head.
- The label of an arrow is the event, then the condition in square brackets, for example `complete [amount > 100]`. An arrow with neither has no label.
  - The condition is text only. A test holds that the text of a condition and of a rule changes no output except the label.
  - The mapper changes each sequence of blanks and line ends of an event or a condition to one space.
- A sentry with two on parts gives two arrows to the same element, each with its diamond. The `json` output names the sentry of each arrow.
- A criterion of a sentry with no on part has a short arrow from a small point to the element. The arrow has the diamond and the condition.
- An on part whose source is not in the drawing gives no arrow. One warning gives the count of such on parts.
- The mapper checks the `exitCriterionRef` of a `planItemOnPart`. That reference must name an exit criterion of the case. The drawing does not show the reference.
- The markers of an element are one row below its name. The markers are ASCII text:

| Marker | Meaning | Source |
|---|---|---|
| `!` | required | a `requiredRule` in the item control |
| `#` | repetition | a `repetitionRule` in the item control |
| `\|>` | manual activation | a `manualActivationRule` in the item control |
| `[]` | auto complete | the attribute `autoComplete` of the stage or of the case plan model, with the value `true` or `1` |

- The item control of a plan item is its `itemControl` child. Without that child, the item control is the `defaultControl` child of its definition.
  - The mapper reads only the presence of a rule. The mapper never reads the condition of a rule, so its text reaches no output.
- The mapper ignores these children of a stage or of the case plan model with no warning: `documentation`, `extensionElements` and `defaultControl`.
- Each other kind of element in a stage or in the case plan model gives one warning. The warning names the kind, the count and the first line.
  - Examples are a `planningTable`, an `exitCriterion` in a `stage` element and an element of a tool in another namespace.
- The mapper reads only the first `case` of the root. A diagram with only some positions gives one warning and uses the graph stage.
- The mapper does not read the `definitionRef` of a case file item, and the `processRef`, `caseRef` and `decisionRef` of a task.
  - Such a reference can name an element of another file.
- The mapper reads no child of a task, a milestone or a listener, except `defaultControl`. Thus no expression of such an element reaches an output.
- The drawing goes from the top to the bottom. The label of a cluster is at its top left.
- An arrow that starts or ends at a cluster stops at the border of the cluster.
  - Graphviz cannot stop an arrow at the border of a cluster that holds the other end of the arrow. Such an arrow ends at a small point inside the cluster.
- Each name and each label of the file goes through the DOT escape (`escapeDot`) into a quoted DOT string. The DOT identifiers are numbers of the engine, never text of the file.

#### CMMN limits and rejections

- Each rejection below gives `E_INPUT` with the line and the column of the element:
  - a root that is not `definitions` in the namespace of CMMN 1.1;
  - a file with no `case`, a case with no `casePlanModel`, and a case with two `casePlanModel` elements;
  - a case with no plan item in its case plan model and no case file item;
  - an `id` that two elements of the case share, an empty `id`, and an `id` that holds a blank;
  - a plan item with no `definitionRef`, and a `definitionRef` that names no definition of the case;
  - a second plan item of one stage, and a stage that holds a plan item of itself, also through other stages;
  - a criterion with no `sentryRef`, and a `sentryRef` that names no sentry of the case;
  - an on part with no `sourceRef`, and a `sourceRef` that names no plan item or no case file item of the case;
  - an `exitCriterionRef` that names no exit criterion of the case;
  - a sentry with two `ifPart` elements;
  - an `autoComplete` value that is not `true`, `false`, `1` or `0`.
- The mapper reads the `id` of the case plan model and of each plan item, definition, sentry, criterion, on part and case file item.
- The limits are constants of the mapper (`MAX_CMMN_ITEMS`, `MAX_CMMN_ARROWS`, `MAX_CMMN_ID` and `MAX_CMMN_LABEL`). Each limit rejects with `E_LIMIT`, the line and the column, before the graph stage runs:
  - 500 items in one case, where each plan item and each case file item counts;
  - 1000 arrows in one case, where each arrow of the drawing counts;
  - 256 characters in an `id`;
  - 256 characters in a name, in an event and in a condition.
- The mapper counts an item before it makes the record of the item. The mapper counts an arrow before it makes the record of the arrow.
- The XML reader bounds the nesting of the elements at `MAX_NESTING` open elements, see invariant I3.
- A chain of stages through plan items can be deeper than the nesting of the file. The mapper rejects a chain deeper than `MAX_NESTING` stages with `E_LIMIT`.
- A stage that holds a plan item of itself rejects before the mapper walks the stages. Thus a cycle of references cannot make a loop.
- The time limit of the render bounds the layout of the graph stage.

#### CMMN outputs

- The `cmmn` pairs take no option, except `scale` for the `png` output, as for the `bpmn` input.
- The type has `png`, so it also has `webp` and `jpeg` from the browser stage, with the options `scale` and `quality`.
- The `json` output is the `graph` schema with the source `cmmn`, the diagram `case` and the direction `TB`:
  - The case plan model, each drawn plan item and each case file item is a node. A node has its `id`, its name as the label, its kind and its line.
  - The kind is `casePlanModel`, `caseFileItem` or the element name of the definition, for example `humanTask`.
  - An element with no `id` has the id `[item N]`, where N is its number in the order of the drawing.
  - The attributes of a node hold `required`, `repetition`, `manualActivation` and `autoComplete` with the value `true`, when the element has the marker.
  - The attributes of a node also hold `definition`, the id of the definition, when the definition has an id.
  - The case plan model and each stage with a drawn plan item is also a group with the same id. The group holds each node inside it.
  - Each arrow of an on part is an edge with the kind `entry` or `exit`, its label and the line of its criterion. The attributes hold `event` and `condition` when the file gives them.
  - The attributes of an edge hold `sentry`, the id of the sentry, when the sentry has an id.
  - A criterion of a sentry with no on part is an edge from its element to the same element. Its attribute `onPart` has the value `none`.
  - An id of the file holds no blank, so no id of the file is equal to an id that the engine makes.
- The check mode runs the XML reader and the mapper with its reference checks. It draws nothing.
- A `CMMNShape` names an item by `cmmnElementRef`. Its `Bounds` give x, y, width and height. Both sizes must be positive.
- A `CMMNEdge` names an on part or a sentry of one arrow. Each edge has 2 to 1000 points. The diagram has at most 20000 points.
- The decimal rules of BPMN apply. The largest absolute coordinate is 1000000. Each side of the page is at most 20000 units. An unknown or repeated target gives `E_INPUT`. A number over a limit gives `E_LIMIT`.
- Each drawn item needs a shape and each arrow needs an edge. The SVG writer uses the bounds and the points. It escapes each label and checks the SVG. Label positions and styles of the diagram have no effect. The graph JSON stays independent of the layout.

### Modelica

- The input type `modelica` takes one Modelica source text. The engine reads a stated subset of Modelica 3.6. The outputs are `svg`, `png`, `webp`, `jpeg`, `pdf` and `json`.
- The engine draws the structure only. The engine never simulates a model, never flattens a model and never evaluates an expression.
- An equation, an algorithm section, a modification and an annotation are text for the engine. The engine keeps such a text or skips it. The engine never runs it.
- The engine opens no file and no address that the source names. An `external` clause, an `import` clause and a `loadResource` call open nothing.
- Decisions of this increment. The owner can change each decision:
  - The owner asked for the feature. That request is the record of the demand.
  - The stage has its own tokenizer and its own parser, as the SysML stage has. The stage adds no dependency.
  - The corpus holds files that the project wrote. The corpus holds no file of a third party and no file of the Modelica Standard Library.
  - A type name is a label only. The engine has no library. Thus the engine does not look up a type.
  - The engine does not collect the components of a base class. The connection view shows the components that the selected class declares.
  - The drawing does not show a modification, a description or a condition of a component. The `json` output holds each of them as text.
  - The stage has no option `lenient`. The parser always skips the constructs of the skip list, and it always rejects each other fault.
  - The placement layout draws no icon and no connection line of an annotation. It uses the centre of each component only.
- The tokenizer is `src/modelica/tokens.ts`, and the parser is `src/modelica/parse.ts`. The reader of a placement is `src/modelica/annotation.ts`.
- The file `src/modelica/structure.ts` builds the graph of one view. The file `src/modelica/dot.ts` writes that graph as DOT.
- The graph stage draws the DOT, so the SVG goes through `sanitizeSvg`. Each identifier of the DOT text is a number that the engine makes.
- Each text of the source goes into a quoted DOT string through `escapeRecord` or `escapeDot`. The writer also changes each `&` to `&amp;`.
- No reference renderer runs in the tests. The expected test images of this backend are the output of the engine, and a reviewer looks at each image.

#### Modelica tokens

- White space is a space, a tab, a carriage return or a line feed. A `//` comment runs to the end of its line. A `/* */` comment can hold several lines. Such a comment does not nest.
- A name is `[A-Za-z_][A-Za-z0-9_]*`. A name that is a keyword of Modelica 3.6 is a keyword token.
- A quoted identifier starts and ends with `'`. It holds printable ASCII characters. The escapes `\'` and `\\` are permitted. The quotes are a part of the identifier.
- A string starts and ends with `"`. A string can hold line ends. The permitted escapes are `\'`, `\"`, `\?`, `\\`, `\a`, `\b`, `\f`, `\n`, `\r`, `\t` and `\v`.
- A number is digits with an optional fraction and an optional exponent, or a point and digits. Thus `1`, `1.`, `1.5`, `.5` and `1.5e-3` are numbers.
- The symbols are `( ) { } [ ] ; : , . = + - * / ^ < >` and `:= == <> <= >= .+ .- .* ./ .^`. The longest symbol wins.
- Each token keeps its line and its column.
- Each rejection of the tokenizer below gives `E_INPUT` with the line and the column of the start of the construct:
  - a comment, a string or a quoted identifier that is not closed, and an empty quoted identifier;
  - an escape that is not in the list, and a line end, a control character or a non-ASCII character in a quoted identifier;
  - an exponent with no digit;
  - a character outside the token set, which includes each non-ASCII character outside a string and a comment;
  - a closing bracket with no opening bracket, a closing bracket of another kind, and an opening bracket that is not closed.
- Thus the brackets of a token list are balanced. The parser skips a bracketed text in one pass and with no recursion.

#### Modelica grammar

The parser reads these constructs. `Name` is a name with optional parts after a point, for example `A.B.C`. A point before the first part is permitted.

- A source is `(within Name? ;)? (final? class ;)+`. The parser reads the `within` clause and does not use it for a lookup.
- A long class is `prefix* kind Ident description? element* section* end Ident`. The identifier after `end` must be the name of the class.
- The kinds are `class`, `model`, `block`, `connector`, `package`, `record`, `function` and `type`.
- The class prefixes are `encapsulated`, `partial`, `expandable` before `connector`, and `pure` or `impure` before `function`. The parser keeps them as text.
- A short class is `prefix* kind Ident = text ;`. The parser keeps the text after `=` and does not read it. Thus an enumeration is a short class.
- An element is an `import` clause, an `extends` clause, a class or a component clause. A class in a class is permitted.
- The element prefixes `redeclare`, `final`, `inner`, `outer` and `replaceable` are permitted. The parser reads them and does not keep them.
- `public` and `protected` start a list of elements. The parser keeps which components are protected.
- `extends Name modification? annotation? ;`. The modification is a text in round brackets.
- A component clause is `prefix* Name subscripts? declaration (, declaration)* ;`.
  - The prefixes are `flow`, `stream`, `discrete`, `parameter`, `constant`, `input` and `output`.
  - A declaration is `Ident subscripts? modification? (if condition)? description? annotation?`.
  - `subscripts` is a text in square brackets. The engine never expands an array: one array of components is one component.
  - A modification is a text in round brackets, then optionally `=` or `:=` and an expression. The parser keeps the whole as one text.
  - An expression ends at a `,`, at a `;`, or at the keyword `annotation` or `constrainedby`, outside each bracket. A string that follows an operand also ends it: that string is the description.
  - An `if` starts the condition, unless that `if` is the start of an expression or follows `then` or `else`. The parser keeps the condition as text.
  - A description is a string, or strings that `+` joins.
- A `constrainedby` clause after a class or a component clause is skipped up to its `;`.
- `equation` and `initial equation` start an equation section. `algorithm` and `initial algorithm` start an algorithm section.
- `connect ( reference , reference ) description? annotation? ;` is the one equation that the parser reads. A `connect` is permitted in an equation section only.
- A reference is `Ident subscripts? (. Ident subscripts?)*`. The first identifier names the component. The text after its point is the port.
- A kept text holds the tokens of the source. One space is where the source has white space or a comment between two tokens.
  - A control character of a string is a space in a kept text. A kept text that is longer than 256 characters is cut, and it ends with `...`.

#### Modelica skip list

The parser skips each construct below. It reports one warning for each kind, with the line of the first one and the count.

- An `import` clause, up to its `;`.
- An equation that is not a `connect`, up to its `;` outside each bracket.
- A `for`, `if` and `when` equation. The parser reads the frame (`for … loop`, `if … then`, `elseif`, `else`, `elsewhen`, `end for`) to find each `connect` in it.
  - Each `connect` in such a frame gives one edge, with one warning for the kind. The engine does not evaluate the range or the condition.
  - A frame that is not closed, and an `end` of another frame, reject with `E_INPUT`.
- An algorithm section, with the same frames and the `while` loop. The parser reads no statement of it.
- An `external` clause, up to its `;`. The engine opens no library and calls no function.
- An annotation. The parser skips the text in its brackets. The warning says that the engine reads only a `Placement`.

#### Modelica rejections and checks

- These constructs are outside the subset and reject with `E_UNSUPPORTED`, the line and the column: a class with the prefix `operator`, and `class extends`.
- Each fault below rejects with `E_INPUT`, the line and the column:
  - a source with no class, and a token that the grammar does not permit at its place;
  - a keyword in the place of an identifier;
  - an `end` with a name that is not the name of its class, and a class that is not closed;
  - a name that one class declares two times, as a component or as a class in it;
  - a `connect` in a class with no `extends` clause, when its reference names no component of that class.
- A class with an `extends` clause can get a component from its base. The engine does not read the base for this check.
  - There, a `connect` to a name that the class does not declare gives a node of the kind `undeclared` and one warning for the kind.
- The check stops at these claims. The engine does not check a type name, a base name, a modification, an expression or a cycle of `extends`.
- The limits are constants of the stage. Each limit rejects with `E_LIMIT`:
  - 200 000 tokens in one source (`MAX_MODELICA_TOKENS`), with the line and the column of the first token past the limit;
  - 256 characters in one identifier (`MAX_MODELICA_NAME`), with the line and the column of the identifier;
  - 1024 characters in a name with its parts, and in the full name of a class (`MAX_MODELICA_PATH`), with the line and the column;
  - `MAX_NESTING` open brackets, and `MAX_NESTING` classes in each other, with the line and the column, see invariant I3;
  - 500 nodes and 1000 edges in one view (`MAX_MODELICA_NODES` and `MAX_MODELICA_EDGES`), before the graph stage runs.
- The size limit of a source and the time limit of a render apply. The time limit bounds the layout of the graph stage.

#### Modelica views and options

- `class`: the name of the class that the connection view draws, with the names of the classes around it, for example `Plant.Tank`. The value has 1 to 1024 characters.
  - Without the option, the engine takes the first class in source order that holds a `connect`.
  - If no class holds a `connect`, the engine takes the first class that declares a component. A source with no such class rejects with `E_INPUT`.
  - A `class` that names no class of the source rejects with `E_INPUT`. The option is permitted only with the view `connections`.
- `view`: `connections` (the default), `inheritance` or `package`. `layout`: `auto` (the default) or `placement`, only with the view `connections`.
- `connections` draws the selected class as a frame with its name. Each component of the class is one node with the label `name : Type`.
  - A component with subscripts has the label `name[subscripts] : Type`.
  - Each `connect` is one line with no arrow between two nodes. A node has one field for each port that a `connect` of the class names. The line ends at that field.
  - The line of a `connect` from a `for`, `if` or `when` equation is dashed.
  - A node of the kind `undeclared` has a dashed border and its name only.
- `inheritance` draws each class that has an `extends` clause, and each base, as a box with its kind and its name. An arrow with an empty triangle goes from the class to its base.
  - The engine looks for a class with the base name in the class and then in each class around that class. The top of the source is last.
  - A base name with a point at its start is a name at the top of the source.
  - A base that the source does not hold is a box with a dashed border and the kind `external`.
  - A source with no `extends` clause rejects with `E_INPUT`. A short class gives no arrow.
- `package` draws each class of the source as a box with its kind and its name. A line with a diamond goes from a class to each class in it.
- `layout: placement` puts each component at the position that its annotation gives. The reader is bounded, and it reads literals only:
  - The reader takes `annotation(Placement(transformation(extent = {{x1, y1}, {x2, y2}}, origin = {x, y})))`. The `origin` is optional.
  - Each number is a number token with an optional sign. An expression in the place of a number makes the placement unreadable. So does a number above 1 000 000.
  - The centre of the component is the middle of the extent plus the origin. The reader ignores each other argument, for example `rotation`.
  - A component with no readable placement and no `connect` is not drawn. One warning gives the count.
  - A class where no component has a readable placement rejects with `E_INPUT`.
  - A `connect` to a component with no readable placement rejects with `E_INPUT`. So does a `connect` to a name that the class does not declare.
  - The engine multiplies each centre by one factor, so the positions keep their proportions. The y axis goes up, as in a Modelica tool.
  - The factor is the smallest one that separates the estimated boxes of each two nodes. An estimated box comes from the length of the label.
  - A node shows its label only. A line ends at the border of the node, and the two ports are labels at the ends of the line.
  - The cause is that `neato` does not cut a line at a field of a node.
  - The factor has an upper bound that keeps the centres in a square of 20 000 points (`MAX_DRAWING_SIDE`). Two components at one position stay one on the other.
  - One warning tells the user when the bound cuts the factor, and when two components have one position.
  - The layout engine `neato` of Graphviz draws the nodes at the fixed positions. The frame of the class is not drawn, and the name of the class is the title of the drawing.

#### Modelica outputs

- The type has `png`, so it also has `webp` and `jpeg` from the browser stage, with the options `scale` and `quality`.
- The `json` output is the `graph` schema with the source `modelica`. The field `diagram` is the view. The output takes the options of the drawing.
  - `connections`: `name` is the name of the selected class, and `directed` is false. The class is one group that holds each node.
    - Each component is a node with its name as the id, its label, the kind `component` and its line. The `members` are the ports that a `connect` names.
    - The attributes of a node hold `type`, and, when the source gives them, `prefixes`, `subscripts`, `modification`, `condition`, `description` and `protected`.
    - A node with a readable placement also has the attributes `x`, `y`, `width` and `height`, in the units of the source.
    - Each `connect` is an edge of the kind `connect` with `fromPort` and `toPort`. An edge from a frame has the attribute `conditional` with the value `true`.
  - `inheritance`: each class is a node with its full name as the id and its kind. A base outside the source has the id `external:` and its name, and the kind `external`. Each edge has the kind `extends`.
  - `package`: each class is a node with its full name as the id and its kind. Each edge has the kind `contains`. A short class has the attribute `definition` with its text.
- The check mode runs the tokenizer and the parser with the checks of the section "Modelica rejections and checks". The check draws nothing and reads no option.

### Newick

The input type `newick` draws one tree of species or of sequences from a Newick text. The drawing shows each branch at the scale of its length.

#### Newick decisions

The owner of the project asked for the feature, so the demand is on record. The owner can change each decision of this list.

- The engine has its own renderer: a reader, a layout and an SVG writer in `src/newick`. The stage adds no dependency.
- The reader is a loop with its own stack. The reader does not use recursion, so a deep tree cannot fill the call stack.
- The layout and the writer are loops across the flat node list. They do not use recursion.
- A source holds one tree. The Nexus container, a radial layout and a colour for a clade are out of scope.
- The `json` output uses a flat node list with child positions, not nested objects. A reader of the output then needs no deep walk.
- The reader does not read the content of a comment. Thus the fields of an NHX comment are not in the output.

#### Newick source

- The source is one tree, and the tree ends at the first `;`. Only whitespace can follow that `;`. Any other text after it rejects.
- A node is a leaf, or a group in round brackets with one or more children and a comma between the children.
- A node can have a name after it. A node can then have a `:` and a branch length. The two parts are optional.
- An example is `(A:0.1,B:0.2)C:0.3;`. The root `C` has the children `A` and `B`.
- A name with no quotes ends at whitespace or at one of the characters `(`, `)`, `[`, `]`, `'`, `:`, `;` and `,`. Each `_` of such a name becomes a blank.
- A name in single quotes can hold each character. Two single quotes in the name give one single quote. The name keeps each `_`.
- A branch length is a decimal number: an optional sign, digits with an optional fraction, and an optional exponent.
- A comment is text in square brackets. The reader skips each comment between two parts of the tree. A comment can hold a comment.
- An NHX comment, which starts with `[&&NHX`, is a comment as each other. The reader skips it.
- Whitespace between two parts of the tree has no meaning.
- A name with no quotes of a group that is a number is a support value. The node then has no name. A name in quotes is never a support value.
- The name of a leaf is always a name, also when it is a number.
- A place with no text where a node must be gives a leaf with no name. Thus `(,);` is a root with two leaves.

#### Newick layout

The option `layout` selects the layout. The values are `rectangular` and `cladogram`. The default is `rectangular`.

- In each layout, a leaf has one row, in the sequence of the source. A group is at the middle between its first child and its last child.
- Each branch is a horizontal line from the position of the parent to the position of the node. A vertical line at a group connects its children.
- The name of a leaf is on the right of the leaf. The name column has the width of the longest name, so each name fits in the drawing.
- The name or the support value of a group is a small text at its node.
- `rectangular`: the horizontal position of a node is the sum of the branch lengths from the root. The tree part has a constant width, and the longest path fills it.
- `rectangular` shows a scale bar below the tree. The length of the bar is 1, 2 or 5 times a power of 10. The bar has the largest such length that is not more than a quarter of the longest path. A text at the bar gives its length.
- When no branch of the tree has a length, each branch counts as 1. The drawing is then a cladogram with no scale and with no scale bar.
- When some branches have a length, a branch with no length counts as 0. The render gives one warning with the number of those branches.
- A negative branch length draws as 0. The render gives one warning with the number of those branches. The `json` output keeps the number of the source.
- The layout does not draw the branch length of the root, because the root has no parent. The `json` output keeps it.
- When each path has the length 0, each node is at the left edge, and the drawing has no scale bar.
- `cladogram`: each leaf is at the same horizontal position, at the right edge of the tree part. A group is one step to the left of its child that is farthest from the leaves. The layout ignores each branch length. The layout gives no warning for a length. The drawing has no scale bar.

#### Newick limits and rejections

The reader checks each limit before the layout runs. A source over a limit rejects with `E_LIMIT`:

- the nesting of the groups: `MAX_NESTING` levels. The reader counts the open groups in its loop;
- the leaves of the tree: 2000. A drawing with more rows is not readable;
- the nodes of the tree: 8000. This limit stops a source of many groups with one child each;
- the characters of one name: 256.

The limit `maxSourceBytes` and the time limit of the render apply as for each input. The work of the reader and of the layout is linear in the length of the source.

The reader rejects each of these sources with `E_INPUT`. Each error has the line and the column of the fault:

- a text with no `;` at the end of the tree, and a `;` inside a group that is not closed;
- text other than whitespace after the `;`. The message tells that a source holds one tree;
- a `)` with no open group, and a `,` outside a group;
- a second name after the name of a node, and a character that cannot start a part of the tree;
- a `:` with no number after it, and a number that is not finite;
- a name in quotes with no closing quote, and a comment with no closing bracket.

#### Newick outputs

- The `svg` output comes from the SVG writer. Each text goes through `escapeXml`, and the document goes through `sanitizeSvg`. The output is the same for the same source.
- The `png` output comes from the raster stage. It takes the option `scale`, a number above 0. The default is 1.
- The `pdf` output prints the SVG in the browser stage, on one page of the drawing size. A side over 16384 CSS pixels rejects with `E_LIMIT` before the browser starts.
- The type has `png`, so it also has `webp` and `jpeg` from the browser stage, with the options `scale` and `quality`.
- The `svg`, `png`, `webp`, `jpeg` and `pdf` outputs take the option `layout`.
- The `json` output gives the `tree` schema of section "Structure output". The output takes no option. The output runs no layout and gives no warning for a length.
- The call `check` runs the reader only. It gives the fault of the reader with its line and its column.

### DXF

The input type `dxf` draws one 2D drawing from ASCII DXF text or binary DXF bytes. The outputs are `svg`, `png`, `webp`, `jpeg`, `pdf` and `json`.

The name `dxf` is also an output format of the mesh stage. The two names do not collide, because a pair has an input type and an output format. The pair `dxf` to `dxf` is not in the table.

#### DXF decisions

The owner of the project asked for the feature, so the demand is on record. The owner can change each decision of this list.

- The engine has its own renderer in `src/dxf`: a reader, a block expansion, a geometry module and an SVG writer. The stage adds no dependency.
- The reader is one loop across the lines of the source. The reader does not use recursion.
- The writer changes each circle, arc, ellipse and bulge into cubic curves. A cubic curve stays correct under the scale and the rotation of an insert.
- The writer sets each coordinate in page units, so the stroke width is constant. A small drawing and a large drawing have the same stroke.
- The reader stops at the group `0` with the value `EOF`. The reader does not read the text after that group.
- A layer that is off or frozen is not drawn. The option `layers` can name such a layer, and the layer is then drawn.
- An entity on layer `0` of a block takes the layer of its insert. An entity with the colour 0 takes the colour of its insert.
- A drawing with no entity to draw rejects with `E_INPUT`. An empty picture hides a fault of the file.
- The colour index has nine exact colours. Each other index draws black with one warning.
- A text shows in the font of the engine, not in the font of the file. The writer ignores the alignment groups of a text.
- A spline draws as straight lines between its points. The render gives one warning that the curve is approximate.
- DWG, dimensions, hatches, 3D entities, line types and attributes are out of scope.

#### Binary DXF source

The binary source is a `Uint8Array`. Its first 22 bytes are `AutoCAD Binary DXF` and CR, LF, SUB and NUL.
The first record starts with code 0. In R12 and earlier, a code is one byte. A code of 255 introduces
a two-byte code. In R13 and later, each code is two bytes. The second byte of the first code is zero
only for the two-byte form. The reader uses this difference because the version group comes later.
Numbers are little-endian. The reader checks each value against the bytes that remain.

- Codes 10–59, 110–149, 210–239, 460–469 and 1010–1059 give finite 64-bit floating-point numbers.
- Codes 60–79, 170–179, 270–289, 370–389, 400–409 and 1060–1070 give signed 16-bit integers.
- Codes 90–99, 420–429, 440–459 and 1071 give signed 32-bit integers. Codes 160–169 give signed 64-bit integers.
- Codes 290–299 give a boolean byte. Codes 310–319 and 1004 give a byte count and that many bytes.
- Text and handle codes give a string with a final NUL. The limit before the NUL is 16384 bytes.
  Text is UTF-8 for R2007 and later. Earlier versions use Windows-1252. Other code pages are out of scope.
- An unknown code rejects. The group and drawing limits of the text form apply.
- A diagnostic of a binary source fault has a zero-based `byteOffset` in place of a line.
  The message names the byte too. A binary marker in a string rejects: give the file bytes.

#### DXF source

- The source is a list of groups. A group is two lines: a line with an integer code, then a line with its value.
- A line ends with LF or with CR LF. The reader ignores the space around a code, around a number and around a name.
- The value of a text group (the codes 1 and 3) keeps its space.
- The group `0` starts a record: a section mark, a table entry or an entity. The groups after it, to the next group `0`, are the fields of the record.
- A file is a list of sections. A section starts with `0 SECTION` and `2 <name>`, and ends with `0 ENDSEC`. The file ends with `0 EOF`.
- The reader reads the sections `HEADER`, `TABLES`, `BLOCKS` and `ENTITIES`. The reader skips each other section.
- `HEADER`: the reader reads `$INSUNITS`, `$EXTMIN` and `$EXTMAX` as information. The drawing does not use them.
- A group with the code 999 is a comment. The reader skips it.
- `TABLES`: the reader reads the table `LAYER`. A layer has a name (2), a colour number (62) and flags (70). A negative colour number means that the layer is off. Bit 1 of the flags means that the layer is frozen.
- A layer that an entity names, and that the table does not hold, is a layer with the colour 7.
- A second entry of a layer in the table replaces the first entry.
- `BLOCKS`: a block starts with `0 BLOCK`, with its name (2) and its base point (10, 20). The block ends with `0 ENDBLK`. The entities between the two belong to the block.
- `ENTITIES`: each record is one entity.
- Each entity can have a layer (8) and a colour (62). The colour 256, and no colour, mean the colour of the layer.
- The reader ignores each Z coordinate.
- An extrusion direction (210, 220, 230) other than (0, 0, 1) gives one warning with the number of those entities. Such an entity draws as in the XY plane.

The entities that the engine draws:

| Entity | Groups | Drawing |
|---|---|---|
| `LINE` | 10, 20 start; 11, 21 end | a line |
| `CIRCLE` | 10, 20 centre; 40 radius | a circle |
| `ARC` | 10, 20 centre; 40 radius; 50 and 51 angles in degrees | an arc from the start angle to the end angle, counter-clockwise |
| `LWPOLYLINE` | 70 flags; 10, 20 for each vertex; 42 bulge of a vertex | lines and arcs; bit 1 of the flags closes the shape |
| `POLYLINE` | 70 flags; then `VERTEX` records (10, 20, 42); then `SEQEND` | as `LWPOLYLINE` |
| `ELLIPSE` | 10, 20 centre; 11, 21 end of the major axis from the centre; 40 ratio; 41 and 42 parameters | an ellipse arc from the start parameter to the end parameter |
| `INSERT` | 2 block; 10, 20 point; 41, 42 scale; 50 rotation; 70, 71 columns and rows; 44, 45 spacings | the entities of the block |
| `TEXT` | 1 text; 10, 20 point; 40 height; 50 rotation | one line of text |
| `MTEXT` | 3 and 1 text parts; 10, 20 point; 40 height; 50 rotation | the lines of the text, below the point |
| `SPLINE` | 70 flags; 11, 21 fit points; 10, 20 control points | straight lines between the fit points, or between the control points when the entity has fewer than two fit points |

- A bulge `b` at a vertex makes an arc from that vertex to the next vertex. The included angle of the arc is 4 atan(b). A positive bulge goes counter-clockwise. A bulge of 1 is a half circle.
- An `ARC` with the same start angle and end angle is a full circle. An `ELLIPSE` with no parameters is a full ellipse.
- A `POLYLINE` with bit 16 or bit 64 of its flags is a 3D mesh. The engine does not draw it, and the render gives one warning with the number.
- A polyline or a spline with fewer than two points is not drawn. A text with no height above 0 is not drawn. An insert of a block that the file does not hold is not drawn. Each of these cases gives one warning with the number.
- An insert draws its block at the point, with the scale, then the rotation. The columns and rows give a grid of copies with the two spacings. The rotation also turns the grid.
- A block can hold an insert of another block.
- `TEXT` and `MTEXT`: `%%d` gives the degree sign, `%%p` the plus-minus sign and `%%c` the diameter sign. `\U+XXXX` gives the character with that hexadecimal number.
- `MTEXT`: `\S` starts a stacked part that ends at `;`. The writer keeps its text and shows each `^` and `#` of it as `/`.
- `MTEXT`: `\P` starts a new line. The writer removes each format code, for example `\fArial;` and `\L`, and each `{` and `}` that is not escaped. The routine reads each character one time.
- Each other entity kind is not drawn, for example `DIMENSION`, `HATCH`, `3DFACE`, `SOLID`, `IMAGE`, `ATTRIB`, `VIEWPORT` and `LEADER`. The render gives one warning for each kind, with the number of its entities.

#### DXF page

- The options `width` and `height` give the size of the page in CSS pixels. Each is a whole number from 64 to 8192.
- The default width is 800. With no `height`, the height follows from the shape of the drawing, inside the same limits.
- A drawing with no width, for example one vertical line, gets a square page when the request has no `height`.
- The page has a margin of 16 pixels on each side. The drawing has the largest scale that fits inside the margins, and the drawing is in the middle of the page.
- The X axis goes to the right. The Y axis of the file goes up, so the writer flips it.
- The box of the drawing is the box of each drawn curve and of each drawn text. The box of a text is an estimate from its height and its length.
- The page is white. Each stroke has a width of 1 pixel. The height of a text follows the scale.
- The colours of the index: 1 red, 2 yellow, 3 green, 4 cyan, 5 blue, 6 magenta, 7 black, 8 grey `#808080`, 9 grey `#c0c0c0`. Index 7 is black because the page is white.
- An entity of the top level with the colour 0 draws black.
- The lines of an `MTEXT` are 5/3 of the text height apart. The first line is one text height below the point.
- The text of an insert takes the scale and the rotation of the insert.
- The option `layers` is a list of layer names with a comma between the names. The engine then draws only those layers. A name that the drawing does not have rejects with `E_INPUT`.

#### DXF limits and rejections

The reader checks each limit before the layout runs. A source over a limit rejects with `E_LIMIT`:

- the groups of the file: 2 000 000;
- the entities of the file, with the entities of the blocks: 100 000;
- the vertices of one polyline, and the points of one spline: 10 000;
- the layers: 1000, and the blocks: 1000;
- the entity kinds that the engine does not draw: 64;
- the characters of one name: 255, and the characters of one text: 4096;
- the depth of the inserts: 16 blocks;
- the size of the expansion: 500 000. Each copy of an insert counts 1, each drawn entity counts 1, each vertex counts 1 and each line of a text counts 1. The expansion checks the limit while it runs. Thus a small file with nested inserts cannot make a very large drawing.
- the bytes of the text that the expansion puts in the drawing: 10 485 760 (10 MiB, the default of `maxSourceBytes`). Each copy of a text adds the UTF-8 bytes of its text. A copy counts 1 against the size of the expansion, but its text can have 4096 characters. Thus this limit keeps the SVG of a small file small. A text on a layer that does not draw adds 0. The expansion checks the limit while it runs, before the engine writes the SVG. A drawing with no insert stays in this limit when its source is in the default limit of the source.

The limit `maxSourceBytes` and the time limit of the render apply as for each input. The work of the reader is linear in the length of the source.

The reader rejects each of these sources with `E_INPUT`. Each error has the line of the fault:

- a code line that is not an integer, and a code line with no value line;
- a file with no `0 EOF`, a record outside a section, and a section with no end;
- a group that must be a number and is not a finite number;
- an entity with no group that it needs, for example a `LINE` with no group 11;
- a radius that is not above 0;
- a ratio of an ellipse that is not above 0 or is above 1, and a major axis with no length;
- a `POLYLINE` with no `SEQEND`, a `VERTEX` outside a `POLYLINE`, and a block with no `ENDBLK`;
- a second block with the name of a block, and a block that inserts itself, also through other blocks.

A source that starts with the text `AutoCAD Binary DXF` rejects with `E_UNSUPPORTED`.

#### DXF outputs

- The `svg` output comes from the SVG writer. Each text goes through `escapeXml`, and the document goes through `sanitizeSvg`. The output is the same for the same source.
- The `png` output comes from the raster stage. It takes the option `scale`, a number above 0. The default is 1.
- The `pdf` output prints the SVG in the browser stage, on one page of the drawing size.
- The type has `png`, so it also has `webp` and `jpeg` from the browser stage, with the options `scale` and `quality`.
- The `svg`, `png`, `webp`, `jpeg` and `pdf` outputs take the options `width`, `height` and `layers`.
- The `json` output gives the `drawing` schema of section "Structure output". The output takes no option, and it covers each layer.
- The `drawing` schema holds the units, the header box, the layers, the blocks, the entity counts by kind and the box of the geometry.
- The entity counts are two lists. The list `entities` has the kinds of the section `ENTITIES` that the engine draws. The list `skipped` has the kinds of the file that the engine does not draw.
- The box of the geometry is the box after the block expansion. A coordinate that is not finite after the expansion rejects with `E_INPUT`.
- The call `check` runs the reader and the block expansion. The check gives the line of the first fault.

### DMN

- The input type `dmn` takes a DMN file as XML text. The picture outputs are `svg`, `png` and `pdf`. The data outputs are `json` and `md`.
- The type has `png`, so it also has `webp` and `jpeg` from the browser stage, with the options `scale` and `quality`.
- The stage holds the three parts of the feature: the requirements diagram, the decision table, and the outputs `json` and `md`.
- A DMN file has two views. The requirements diagram shows the decisions and what each decision needs. A decision table shows the rules of one decision.
- Decisions of this increment. The owner can change each decision:
  - The owner asked for the feature. That request is the record of the demand.
  - The stage uses the XML reader of the BPMN stage (`src/xml/strict.ts`). Thus a DMN file with a DOCTYPE or an entity rejects as a BPMN file does.
  - The decision table is an SVG that the engine writes (`src/dmn/table.ts`). The graph stage draws no table with merged header cells.
  - The engine never evaluates a FEEL expression. A cell shows the text of the file, and the engine does not parse that text.
  - The option `view` is an addition to the issue. Without it, a file with one decision table has no route to its requirements diagram.
  - A reference to an element of another file gives a warning and no arrow. The engine opens no file.
  - The corpus holds files that the project wrote. The corpus holds no file of a third party, so no licence question applies.
- The mapper (`src/dmn/model.ts`) reads the element tree. The DOT writer (`src/dmn/dot.ts`) writes the DOT of the requirements diagram. The table writer (`src/dmn/table.ts`) writes the SVG of a table.
- No reference renderer runs in the tests. The expected test images of this backend are the output of the engine, and a reviewer looks at each image.

#### The DMN subset

- The root element must be `definitions` in one of the three namespaces of the table. Any other root rejects with `E_INPUT`.

| Version | Namespace URI |
|---|---|
| DMN 1.1 | `http://www.omg.org/spec/DMN/20151101/dmn.xsd` |
| DMN 1.2 | `http://www.omg.org/spec/DMN/20180521/MODEL/` |
| DMN 1.3 | `https://www.omg.org/spec/DMN/20191111/MODEL/` |

- The mapper compares the namespace URI and the local name of an element, and never the prefix. An element of the model has the namespace of the root.
- The mapper reads these children of `definitions`. Each is one node of the requirements diagram:

| Element | Drawing |
|---|---|
| `decision` | a box with the name |
| `inputData` | an oval with the name |
| `businessKnowledgeModel` | a box with eight sides (four cut corners) and the name |
| `knowledgeSource` | a sheet with a folded corner and the name |

- A node with no `name` shows its `id`. A node with no `name` and no `id` has an empty label.
- The mapper reads the requirements of a `decision`, a `businessKnowledgeModel` and a `knowledgeSource`. Each requirement is one edge to the element that holds it:

| Requirement | Child that names the source | Drawing |
|---|---|---|
| `informationRequirement` | `requiredDecision` or `requiredInput` | a solid line with a filled arrowhead |
| `knowledgeRequirement` | `requiredKnowledge` | a dashed line with an open arrowhead |
| `authorityRequirement` | `requiredAuthority`, `requiredDecision` or `requiredInput` | a dashed line that ends in a dot |

- The attribute `href` of the child names the source. The value `#id` names the element of the file with that `id`.
- An `href` that does not start with `#` names an element of another file. It gives one warning, and the engine draws no edge for it.
- The name of `definitions` is the title of the requirements diagram. The drawing goes from the bottom to the top, so a decision is above what it needs.
- Each rejection below gives `E_INPUT` with the line and the column of the element:
  - a file with no `decision`, no `inputData`, no `businessKnowledgeModel` and no `knowledgeSource`;
  - an `id` that two nodes share;
  - a requirement with no child of its table row, or a child with no `href`;
  - an `href` that names no node of the file;
  - an `href` that names a node of the wrong kind, for example a `requiredInput` that names a decision.
- Each case below gives one warning, and the render continues:
  - a `DMNDI` element: the engine does not use the positions of the file;
  - a decision whose logic is not a decision table, for example a `literalExpression`. The warning names the kind, the count and the first line;
  - each other kind of child of `definitions` in the namespace of the root that the lists do not name. The warning names the kind, the count and the first line.
- One warning gives the count of the `description` elements that the mapper ignores in the file.
- The mapper ignores these children of `definitions` with no warning: `extensionElements`, `import`, `itemDefinition`, `elementCollection`, `performanceIndicator` and `organizationUnit`. The engine opens no file that an `import` names.
- The mapper ignores each element of another namespace with no warning, apart from `DMNDI`.
- Each name of the file goes through the DOT escape (`escapeDot`) into a quoted DOT string, as in the BPMN stage. The DOT identifiers are numbers of the engine, never text of the file.

#### The decision table

- A `decision` can hold one `decisionTable`. The mapper reads the first one. The mapper reads each table of the file, also a table that the render does not draw.
- The mapper reads these parts of a table:
  - the attribute `hitPolicy`. The default is `UNIQUE`;
  - the attribute `aggregation`, for the hit policy `COLLECT`;
  - each `input`: its `label`, and the `text` of its `inputExpression`;
  - each `output`: its `label` and its `name`;
  - each `annotation`: its `name`;
  - each `rule`: the `text` of each `inputEntry`, of each `outputEntry` and of each `annotationEntry`.
- The drawing is one table:
  - The name of the decision is the title above the table. A long title continues on the next line. The title has 3 lines at most.
  - The first cell of the header holds the letter of the hit policy.
  - The header has one column for each input, then each output, then each annotation.
  - An input column shows its label. When the label and the expression are different, a second header row shows the expression.
  - An input with no label shows its expression in the first header row.
  - An output column shows its label. When the label and the name are different, a second header row shows the name.
  - An annotation column shows the name of its `annotation`, or the word `Annotation`.
  - A rule with more `annotationEntry` elements than the table has `annotation` elements adds a column with no name.
  - Each rule is one row, in the order of the file. The first cell holds the number of the rule, from 1.
  - An input entry with no text shows `-`. The mark means that each value agrees.
  - A thick line divides the inputs from the outputs, and the header from the rules.

| Hit policy | Letter |
|---|---|
| `UNIQUE` | `U` |
| `ANY` | `A` |
| `PRIORITY` | `P` |
| `FIRST` | `F` |
| `RULE ORDER` | `R` |
| `OUTPUT ORDER` | `O` |
| `COLLECT` | `C`, then `+` for `SUM`, `#` for `COUNT`, `<` for `MIN` and `>` for `MAX` |

- The text of a cell is the text of the file. The engine removes the white space at its start and at its end.
- The engine never evaluates a cell. A test holds that an expression such as `1 + 1` shows as `1 + 1`.
- Each text of the table goes through `escapeXml`. The SVG goes through `sanitizeSvg`.
- The limits apply before the layout. A table over a limit rejects with `E_LIMIT` and the line of the element that passes the limit:

| Limit | Value |
|---|---|
| The rules of one table | 500 |
| The columns of one table: inputs, outputs and annotations | 32 |
| The text of one cell or of one header, in characters | 1000 |

- The layout estimates the width of a text from its characters. A wide character, such as a CJK character, counts as two.
- The width of a column follows its longest line. The cap is 32 characters.
- A longer text continues on the next line. The break is at a space when the line has one. A line end of the text also starts a new line.
- A cell shows 3 lines at most. A longer text ends with `...`, and the render gives one warning with the number of the cut cells. A cut title counts as one cell.
- Each rejection below gives `E_INPUT` with the line and the column of the element:
  - a `hitPolicy` that the table above does not list;
  - an `aggregation` that is not `SUM`, `COUNT`, `MIN` or `MAX`;
  - a table with no `output`;
  - a rule whose number of `inputEntry` elements is not the number of inputs;
  - a rule whose number of `outputEntry` elements is not the number of outputs.
- Each case below gives one warning, and the render continues:
  - an `aggregation` on a hit policy that is not `COLLECT`: the engine ignores it;
  - a `preferredOrientation` that is not `Rule-as-Row`: the engine draws each rule as a row.
- The mapper ignores the allowed values of a column (`inputValues`, `outputValues`) and the `description` of a rule.
- The mapper reads the type reference of a column: the `typeRef` of an `inputExpression` and the `typeRef` of an `output`.
  - The drawing does not show a type reference. The output `json` holds it.
  - A type reference is a header text. Thus a type reference over the limit of a cell rejects with `E_LIMIT`, for each output format.
- The pdf of a table has the size of the table. A side over 16384 CSS pixels rejects with `E_LIMIT` before the browser starts.

#### The DMN options

| Option | Values | Meaning |
|---|---|---|
| `decision` | a text of 1 to 256 characters | The `id` of the decision whose table the engine draws. |
| `view` | `auto`, `diagram`, `table` | The view to draw. The default is `auto`. |

- The rules of the view, in this order:
  - With the option `decision`, the engine draws the table of that decision.
  - With `view` `diagram`, the engine draws the requirements diagram.
  - With `view` `table` and no `decision`, the file must hold one decision table. The engine draws that table.
  - With `view` `auto` or no `view`, a file with one decision table gives that table.
  - With `view` `auto` or no `view`, a file with no decision table or with two or more gives the requirements diagram.
- Each rejection below gives `E_INPUT` with no position, because the option is not in the source:
  - a `decision` that names no decision of the file;
  - a `decision` that names a decision with no decision table;
  - a `decision` together with `view` `diagram`;
  - `view` `table` with no `decision`, when the number of decision tables of the file is not 1.
- The `png`, `webp` and `jpeg` pairs add `scale`, and `webp` and `jpeg` add `quality`, as for the `bpmn` input.
- The pair table gives the stage `graph` to the `svg` and `png` pairs, also for a decision table. Thus the type needs the graph stage.
- The pairs `dmn:json` and `dmn:md` take the option `decision` only. Each other option rejects with `E_INPUT`.

#### DMN structure output

- The pair `dmn:json` gives the `decision` schema of the structure output. The field `source` is `dmn`.
- The stage of the pair is `dmn`. The pair loads no graph engine, starts no browser and runs no layout.
- The output uses the mapper of the drawing. Thus a file that rejects for `svg` rejects for `json` with the same error and the same position.
- The limits of a table apply as for the drawing: the rules, the columns and the length of a text.
- The field `name` holds the name of the `definitions`. The field is absent when the file gives no name or an empty name.
- The field `nodes` holds each node of the requirements diagram, in the order of the file:

| Field | Content |
|---|---|
| `id` | the `id` of the file. The field is absent when the element has no `id`. |
| `name` | the name of the file, or its `id`, or the empty text |
| `kind` | `decision`, `inputData`, `businessKnowledgeModel` or `knowledgeSource` |

- The field `edges` holds each requirement that the drawing shows as an arrow:

| Field | Content |
|---|---|
| `source` | the position in `nodes` of the node that is necessary, from 0 |
| `target` | the position in `nodes` of the node that holds the requirement, from 0 |
| `kind` | `information`, `knowledge` or `authority` |

- An edge names a node by its position, because a node can have no `id`.
- The field `tables` holds one entry for each decision that has a decision table, in the order of the file:

| Field | Content |
|---|---|
| `node` | the position in `nodes` of the decision, from 0 |
| `hitPolicy` | the name of the hit policy, for example `UNIQUE` or `RULE ORDER` |
| `aggregation` | `SUM`, `COUNT`, `MIN` or `MAX`. The field is present only for the hit policy `COLLECT` with an aggregation. |
| `inputs` | each input: `label`, `expression` and `typeRef`. An empty text is absent. |
| `outputs` | each output: `label`, `name` and `typeRef`. An empty text is absent. |
| `annotations` | the name of each annotation column. A column with no name has the empty text. |
| `rules` | each rule: `inputs`, `outputs` and `annotations`, each a list of texts |

- Each entry of a rule is the text of the file, with no white space at its ends. An empty input entry is the empty text, not the mark `-`.
- The engine never evaluates a FEEL expression, also for this output. A test holds that the entry `1 + 1` is the text `1 + 1`.
- The option `decision` selects one decision by its `id`. The field `tables` then holds only the table of that decision, and the field `decision` holds the `id`. Without the option, the field `decision` is absent.
  - The fields `nodes` and `edges` hold the whole graph also with the option. Thus each position is the same with and without the option.
  - A `decision` that names no decision, or a decision with no decision table, rejects with `E_INPUT`, as for the drawing.
- Without the option, the output holds each table of the file. The option `view` is not an option of this pair.
- Each string goes through the forbidden-character rule, and the render then gives the warning of that rule. The warnings of the mapper are also in the result.
- An output over `maxMemoryMb` rejects with `E_LIMIT`.
- Decisions of this output. The owner can change each decision:
  - The schema is a new schema with the name `decision`. The `graph` schema has no field for a table.
  - An edge names its nodes by position and not by `id`.
  - The option `decision` limits the tables and never the graph.

#### DMN Markdown output

- The pair `dmn:md` gives one Markdown document as UTF-8 text. The MIME type is `text/markdown`. The stage of the pair is `dmn`.
- The output uses the mapper of the drawing, with the same rejections and the same limits of a table.
- The writer is `src/dmn/md.ts`. The document has these parts, in this order, with one empty line between two parts:
  - A heading of level 1 with the name of the `definitions`. A file with no name gives the heading `Decision model`.
  - One section for each decision that has a decision table, in the order of the file.
  - A section has a heading of level 2, the line of the hit policy and one pipe table.
  - A heading of level 2 with the text `Requirements`, and one bullet line for each requirement.
- The heading of a decision holds its name. A node whose name is the empty text gives the text `(no name)`.
- The line of the hit policy is `Hit policy: ` and the name of the policy. An aggregation follows in parentheses, for example `Hit policy: COLLECT (SUM)`.
- The pipe table has one header row, one divider row and one row for each rule:
  - The first header cell is `#`. The first cell of a rule row is the number of the rule, from 1.
  - The header cell of an input is `in: ` and its label. When the label and the expression are different, the expression follows in parentheses.
  - An input with no label shows its expression. An input with no label and no expression gives the cell `in`.
  - The header cell of an output is `out: ` and its label. When the label and the name are different, the name follows in parentheses.
  - An output with no label shows its name. An output with no label and no name gives the cell `out`.
  - The header cell of an annotation column is `note: ` and its name. A column with no name gives the cell `note`.
  - Markdown has no second header row. Thus the prefixes `in`, `out` and `note` tell the three groups of columns apart.
  - An input entry with no text shows `-`, as in the drawing. An output entry or an annotation with no text gives an empty cell.
  - A rule with fewer annotation entries than the table has annotation columns gets empty cells.
  - The document does not show a type reference.
- A bullet line of a requirement names the node that holds the requirement, then the necessary node, then the kind in parentheses.
  - An example is `- decision Rate requires input data Order (information)`.
  - The words of the four node kinds are `decision`, `input data`, `business knowledge model` and `knowledge source`.
  - The section is absent when the document has no requirement to list.
- The option `decision` selects one decision by its `id`. The document then holds the table of that decision only.
  - The section `Requirements` then lists only the requirements that this decision holds.
  - A `decision` that names no decision, or a decision with no decision table, rejects with `E_INPUT`, as for the drawing.
- Each text of the file goes through the escape routine `escapeDmnMarkdown` of `src/dmn/md.ts`:
  - Each line end and each tab becomes one space. Thus a text never ends a table row and never starts a block.
  - The line ends are CR LF, LF, CR, U+000B, U+000C, U+0085, U+2028 and U+2029.
  - The routine removes each space (U+0020) at the start and at the end of the text.
  - A backslash goes before each of these characters: `\`, `` ` ``, `*`, `_`, `[`, `]`, `<`, `|`, `&`, `~` and `#`.
  - Thus a `|` does not divide a cell, a backtick does not open code, and a `<` does not open an HTML element.
  - Thus a `[` does not open a link, and a `&` does not start a character reference.
- The output holds no raw HTML, also no `<br>`. A line end of a cell shows as a space.
- The engine never evaluates a FEEL expression, also for this output. A test holds that the entry `1 + 1` shows as `1 + 1`.
- The document does not cut a text. The limit of a cell applies to each text before the writer starts.
- The whole document goes through the forbidden-character rule, and the render then gives the warning of that rule.
  - The XML reader rejects each character that XML 1.0 forbids. Thus the rule is a second control, here and for `json`.
  - The function `dmnMarkdownOutput` of `src/dmn/md.ts` applies the rule and the limit of the size.
- An output over `maxMemoryMb`, in UTF-8 bytes, rejects with `E_LIMIT`.
- A text that has the form of a web address stays as text. Some Markdown viewers show such a text as a link to that same address.
- Decisions of this output. The owner can change each decision:
  - A line end becomes a space and not `<br>`. Thus the document needs no raw HTML.
  - The escape adds a backslash to more characters than a pipe table needs. Thus a cell cannot write markup into the page of a viewer.
  - The document lists the tables only. A decision with other logic is only in the section `Requirements`.
- The namespaces of DMN 1.4 and DMN 1.5 are not in this increment. A file of those versions rejects with the list of the three namespaces.

### GraphML and GEXF

- The input type `graphml` takes a GraphML file as XML text. The input type `gexf` takes a GEXF 1.2 or 1.3 file as XML text.
- The outputs of each type are `svg`, `png`, `pdf` and `json`. Each type has `png`, so it also has `webp` and `jpeg` from the browser stage.
- The code is in `src/network/`. One graph model has two readers and one DOT writer:
  - `graphml.ts` and `gexf.ts` read the element tree of the strict XML reader of section "BPMN" into the model of `model.ts`;
  - `labels.ts` selects the label of each node and applies the limits;
  - `dot.ts` writes DOT, and the graph stage draws the DOT, so the SVG goes through `sanitizeSvg`;
  - `structure.ts` gives the `graph` schema of the structure output.
- A reader compares the namespace URI and the local name of an element, and never the prefix.
- Decisions of this increment. The owner can change each decision:
  - The owner asked for the feature. That request is the record of the demand.
  - The corpus holds files that the project wrote. The corpus holds no file of a third party, so no licence question applies.
  - The option `layout` has five values, and each value has its own node limit and edge limit. The measure below gives the reason.
  - `sfdp` is not a value of the option. The measure below gives the reason.
  - The weight of an edge sets the width of its line. The weight does not change the layout.
  - A node that holds a graph is one node and one group in the `json` output, with the same `id`.
- No reference renderer runs in the tests. The expected test images of this backend are the output of the engine, and a reviewer looks at each image.

#### The layout engines

- Measured with `@viz-js/viz` 3.x, which holds Graphviz 16.1.0: the build has the engines `dot`, `neato`, `fdp`, `sfdp`, `circo`, `twopi`, `osage` and `patchwork`. Each engine drew a test graph.
- The option `layout` takes `dot`, `neato`, `fdp`, `circo` and `twopi`. The default is `dot`.
- `osage` and `patchwork` are not values of the option. `osage` packs the nodes and `patchwork` draws no edge, so they do not draw a network.
- `sfdp` is not a value of the option. The build has no triangulation library, and `sfdp` needs it to move nodes apart.
  - Each `sfdp` layout gives the message `remove_overlap: Graphviz not built with triangulation library`.
  - Measured: a random graph of 300 nodes and 600 edges had 17938 pairs of nodes that overlap, in a drawing of 485 by 464 points.
- `neato` and `twopi` put nodes on top of each other by default. Measured with `neato`: 1781 such pairs for the same graph.
  - So the DOT text of these two engines holds `overlap=scale`. Graphviz then makes the drawing larger until no node overlaps.
  - The DOT text of `fdp` holds `overlap="9:scale"`: nine passes of the `fdp` method, then the scale method. The default of `fdp` names the method that the build does not have.
  - A drawing of many nodes is thus large. Measured: 89332 by 89177 points for 1000 nodes and 2000 edges with `neato`.
- The function `dotToSvg` of the graph stage has a parameter for the engine. Its default is `dot`. The `dot` input type always uses `dot`.
- The time of a layout depends on the engine. The table shows the time of one layout of a random graph on the development machine. The `neato`, `fdp` and `twopi` rows have the `overlap` value below.

| Engine | Nodes | Edges | Time |
|---|---|---|---|
| `dot` | 300 | 300 | 0.1 s |
| `dot` | 100 | 400 | 7.5 s |
| `dot` | 300 | 400 | 0.5 s |
| `dot` | 250 | 500 | 8.7 s |
| `dot` | 150 | 600 | 40 s |
| `dot` | 500 | 1000 | more than 120 s |
| `circo` | 150 | 300 | 4.9 s |
| `circo` | 120 | 300 | 8.1 s |
| `circo` | 300 | 600 | more than 100 s |
| `fdp` | 250 | 1000 | 7.5 s |
| `fdp` | 300 | 600 | 9.9 s |
| `fdp` | 500 | 1000 | 31 s |
| `neato` | 1000 | 2000 | 7.0 s |
| `neato` | 2000 | 4000 | 28 s |
| `twopi` | 2000 | 5000 | 0.8 s |

- So each engine has a node limit and an edge limit. A graph above a limit of its engine rejects with `E_LIMIT` before the graph stage starts.

| `layout` | Nodes | Edges |
|---|---|---|
| `dot` | 300 | 400 |
| `circo` | 150 | 300 |
| `fdp` | 250 | 1000 |
| `neato` | 1000 | 2000 |
| `twopi` | 2000 | 5000 |

- The message of the rejection names the engines that take the graph, when one does.
- The limits are not a full bound of the time. A machine that is slower takes longer, and `timeoutMs` stops a layout that takes too long.
- Only `dot` and `fdp` draw each cluster. Measured: `neato` drew one of two clusters, and `circo` and `twopi` drew none.
- With each other engine, the DOT text holds no cluster. The nodes of a nested graph have no border, and the render gives one warning.
- Measured: `fdp` stops with an assertion when an edge names a cluster and a node inside that cluster. So no edge of the DOT text names a cluster.
- With `dot`, an edge that starts or ends at a node with a nested graph stops at the border of the cluster. With each other engine, that edge goes to the first node of the nested graph.

#### The limits of the model

- Each limit below rejects with `E_LIMIT`. The readers apply each limit before the graph stage and before the `json` output:
  - 2000 nodes, with the nodes of each nested graph;
  - 5000 edges;
  - 64 declared attributes for the nodes, and 64 for the edges;
  - 256 characters in the label of a node or an edge. The `id` of a node is its label when no attribute gives one.
- A limit of the reader gives the line of the first element above the limit.
- The limits of the XML reader apply first: the nesting, the element count, the attribute count and the text lengths.
- `maxSourceBytes` rejects a large source in `render`, before a worker starts.

#### The GraphML subset

- The root element must be `graphml` in the namespace `http://graphml.graphdrawing.org/xmlns`. Any other root rejects with `E_INPUT`.
- The engine draws the first `graph` child of the root. A file with no `graph` rejects. Each other `graph` child gives one warning.
- The reader reads these elements:

| Element | Meaning |
|---|---|
| `key` with `id`, `for`, `attr.name`, `attr.type` and a `default` child | the declaration of one attribute. `for` is `node`, `edge` or `all`. Without `attr.name`, the name is the `id`. |
| `graph` with `edgedefault` | `directed` or `undirected`: the direction of each edge that sets none |
| `node` with `id` | one node |
| `edge` with `source`, `target` and an optional `directed` | one edge between two nodes of the file. `directed` is `true` or `false`. |
| `data` with `key` | the value of one attribute of its node or its edge: its text, without the white space at the two ends |
| `graph` in a `node` | a nested graph. The node is a cluster around the nodes of that graph. |

- A key with another `for` value (`graph`, `port`, `hyperedge`, `endpoint`, `graphml`) is not an attribute of the model. A `data` element of such a key is ignored.
- A node with no `data` element for a key gets the `default` of the key, when the key has one. A `data` element with no text gives no value.
- An edge can name a node of each nesting level, before or after the edge in the file.
- A nested graph with no `edgedefault` takes the direction of the graph around it.
- Each rejection below gives `E_INPUT` with the line and the column of the element:
  - a `graph` with no `edgedefault` at the top, or with a value that is not `directed` or `undirected`;
  - a `node` with no `id`, and an `id` that two nodes share;
  - an `edge` with no `source` or no `target`, or with a reference that names no node;
  - an `edge` whose `directed` is not `true` or `false`;
  - a `key` with no `id`, and an `id` that two keys share;
  - an attribute name that two keys of the nodes share, or two keys of the edges;
  - a `data` element with no `key`, with a `key` that no `key` element declares, or a second `data` element with the same key;
  - a `data` element of a node whose key is for the edges, and a `data` element of an edge whose key is for the nodes;
  - a `node` with two `graph` children.
- Each kind below is ignored with one warning. The warning gives the count and the first line:
  - a `hyperedge`;
  - a `port`, and an edge end that names a port with `sourceport` or `targetport`;
  - an element of another namespace, for example the shapes and the positions of yEd in the prefix `y:`. A `data` element that holds such an element has no value;
  - each other element of the GraphML namespace that the table does not list, including `desc`. The reader also reports each `data` and `default` outside the attributes of nodes and edges. An example is `locator`. The engine opens no file that a `locator` names.

#### The GEXF subset

- The root element must be `gexf` in one of the namespaces `http://gexf.net/1.3`, `http://www.gexf.net/1.2draft` and `http://gexf.net/1.2`. Any other root rejects with `E_INPUT`.
- The engine draws the first `graph` child of the root. A file with no `graph` rejects. Each other `graph` child gives one warning.
- The reader reads these elements:

| Element | Meaning |
|---|---|
| `graph` with `defaultedgetype` | `directed`, `undirected` or `mutual`: the type of each edge that sets none. The default is `undirected`. |
| `attributes` with `class` | the declarations of the attributes of the nodes (`node`) or of the edges (`edge`) |
| `attribute` with `id`, `title`, `type` and a `default` child | the declaration of one attribute. Without `title`, the name is the `id`. |
| `nodes`, and `node` with `id` and `label` | one node. The `label` is the value of the attribute with the name `label`. |
| `edges`, and `edge` with `source`, `target`, `type`, `weight` and `label` | one edge. `weight` and `label` are the values of the attributes with those names. |
| `attvalues`, and `attvalue` with `for` and `value` | the value of one declared attribute of its node or its edge |
| `nodes` in a `node` | nested nodes. The node is a cluster around them. An `edges` element in a `node` holds edges as the top `edges` element does. |

- A declared attribute with the title `label` or `weight` replaces the value of the XML attribute with that name.
- An edge with the type `mutual` has an arrow at each end.
- The rejections are those of the GraphML subset, with the names of GEXF:
  - a `defaultedgetype` or an edge `type` that is not `directed`, `undirected` or `mutual`;
  - a `node` with no `id`, and an `id` that two nodes share;
  - an `edge` with no `source` or no `target`, or with a reference that names no node;
  - an `attributes` element whose `class` is not `node` or `edge`;
  - an `attribute` with no `id`, an `id` that two attributes of one class share, and a name that two attributes of one class share;
  - an `attvalue` with no `for` or no `value`, with a `for` that names no declared attribute, or a second `attvalue` with the same `for`.
- Each kind below is ignored with one warning. The warning gives the count and the first line:
  - a graph with `mode="dynamic"`: the engine draws each node and each edge, and it reads no time;
  - a node with the attribute `pid` or the element `parents`: the engine reads a hierarchy only from nested `nodes`;
  - an element of another namespace, for example the colors and the positions of the `viz` module;
  - each other element of the GEXF namespace that the table does not list, except `meta` and its content. An example is `spells`.

#### The drawing and the options

- The option `label` is the name of the node attribute that the drawing shows in each node. The name has 1 to 256 characters.
  - Without the option, the label is the attribute `label` when the file declares it.
  - Else the label is the attribute `name` when the file declares it, else the `id`.
  - A node with no value or an empty value of the attribute shows its `id`.
  - The value `id` selects the `id` of each node, when the file declares no node attribute with the name `id`.
  - A name that the file does not declare rejects with `E_INPUT`.
- The label of an edge is its attribute `label`, when the file declares it.
- The weight of an edge is its attribute `weight`. The line width goes from 1 for the smallest weight to 4 for the largest weight, in a straight line.
  - When each weight is the same, each line has the width 1.
  - A weight that is not a finite decimal number has the width 1. The render gives one warning with the count and the first line.
- The option `rankdir` is `TB`, `LR`, `BT` or `RL`: the direction of the ranks. The option is permitted only with the layout `dot`, else the render rejects with `E_INPUT`.
- The DOT text is a `digraph` when an edge has a direction, else a `graph`. In a `digraph`, an edge with no direction has no arrow.
- Each label goes through the DOT escape (`escapeDot`) into a quoted DOT string. Each `&` goes in as `&amp;`. A line end in a label is a line end of the drawing. The DOT identifiers are numbers of the engine, never text of the file.
- A node with a nested graph that holds no node is a plain node.
- The `json` output takes the option `label` only. The limits of an engine do not apply to it.
- The pairs take `scale` for `png`, and `scale` and `quality` for `webp` and `jpeg`, as the `bpmn` input does.

#### The structure output

- `source` is `graphml` or `gexf`. `directed` is the default direction of the file. For a GEXF file with the default `mutual`, `directed` is true.
- Each node has its `id`, its `line` and its declared attributes as `attributes`, by their names. `label` is present when the label attribute has a value that is not empty.
- A node with a nested graph has the `kind` `group`. The same `id` is a group. The group lists each node inside it, at each level.
- Each edge has `from`, `to`, its `line` and its attributes. `label` is the edge attribute `label`. `kind` is `directed`, `undirected` or `mutual` when the edge differs from the default of the file.

#### The check

- The call `check` runs the reader and the label selection with no option, and no layout. The reader stops at its first fault.
- The check does not find a fault of an option, a limit of a layout engine and a warning that only the layout gives.

#### Not in this increment

- Hyperedges, ports, the vendor extensions for shapes and positions, and dynamic graphs.
### GeoJSON

The input type `geojson` draws a map of the features of one GeoJSON text (RFC 7946). The map shows the features only. The map has no coastline and no background tiles, because the engine makes no network request.

#### GeoJSON decisions

The owner of the project asked for the feature, so the demand is on record. The owner can change each decision of this list.

- The engine has its own renderer: a reader, two projections, a fit and an SVG writer in `src/geojson`. The stage adds no dependency.
- `JSON.parse` reads the text after a linear scan of its nesting. The walk of the parsed value has a small depth limit.
- The antimeridian has no special handling. A line or a polygon that crosses it draws as a band across the page. The reader gives a warning for such a shape.
- A member `crs` rejects, because RFC 7946 has the WGS 84 datum only. The engine does not change coordinates from another reference system.
- A style value of a feature goes into an SVG attribute only after a strict pattern check. A value that fails the check is never written.
- A feature has one label, at the first part of its geometry.
- The scale bar is an option and applies to `equirectangular` only. In `mercator`, the scale changes with the latitude.
- Each other projection, background tiles and TopoJSON are out of scope. The section "WKT and GPX" adds the input types `wkt` and `gpx` on the same stage.

#### GeoJSON source

- The source is one JSON object. Its member `type` is `FeatureCollection`, `Feature` or one of the seven geometry types.
- A `FeatureCollection` has the member `features`, a list of `Feature` objects.
- A `Feature` has the member `geometry`, a geometry object or `null`. A feature with a `null` geometry draws nothing, and the counts include it.
- A `Feature` can have the member `properties`, an object or `null`. The reader ignores the member `id`.
- The geometry types are `Point`, `MultiPoint`, `LineString`, `MultiLineString`, `Polygon`, `MultiPolygon` and `GeometryCollection`.
- A position is a list of two or three finite numbers: the longitude, the latitude and an optional height. The reader ignores the height.
- The longitude is from -180 to 180 degrees. The latitude is from -90 to 90 degrees.
- A `LineString` has two or more positions.
- A `Polygon` is a list of rings. A ring has four or more positions, and its first position is equal to its last position.
- The first ring of a polygon is the outside. Each other ring is a hole.
- A `Polygon` and each `Multi` type can have an empty list of coordinates. Such a geometry draws nothing.
- A `GeometryCollection` has the member `geometries`, a list of geometry objects.
- The reader ignores the member `bbox` and each member that this section does not name.
- A source with no position gives an empty map and one warning. The empty map has no graticule and no scale bar.

#### GeoJSON projections and fit

The option `projection` selects the projection. The values are `equirectangular` and `mercator`. The default is `equirectangular`.

- `equirectangular`: `x = lon * cos(lat0)` and `y = lat`, in degrees. `lat0` is the middle latitude of the data: the mean of its south limit and its north limit.
- The factor `cos(lat0)` makes one unit of `x` and one unit of `y` the same distance on the ground at the latitude `lat0`. Thus a shape near the middle of the data keeps its proportion.
- `mercator`: `x = lon` and `y = ln(tan(pi/4 + lat/2))`, with `y` changed from radians to degrees.
- `mercator` has no value at a pole. A latitude beyond 85.05113 degrees north or south is cut to that value. The render then gives one warning.
- `mercator` cuts the bounds of the data at that latitude before the next rule applies.
- The bounds of the data are the smallest and the largest longitude and latitude of the source.
- When the bounds have no extent in one direction, that direction takes the extent of the other direction. When the bounds have no extent in the two directions, each direction takes 1 degree. The data stays at the middle.
- The options `width` and `height` give the size of the page in CSS pixels. Each is an integer from 200 to 4096. The defaults are 800 and 600.
- The page has a margin of 20 pixels on each side. With `graticule`, the margin is 40 pixels, for the degree labels. With `scaleBar`, the bottom margin is 40 pixels larger.
- The fit uses one scale for the two directions, so the map keeps the aspect ratio of the projected data. The scale is the largest that puts the bounds into the page inside the margins.
- The bounds are at the middle of the area inside the margins. North is up.

#### GeoJSON drawing and style

- A `Point` draws as a circle of radius 4 pixels. A `LineString` draws as an open path.
- A `Polygon` draws as one path that holds each ring, with `fill-rule="evenodd"`. Thus a hole shows.
- Each part of a `Multi` type and each member of a `GeometryCollection` draws as its single type.
- The features draw in the sequence of the source. Thus a later feature is above an earlier feature.
- The style of a feature comes from its `properties`, with the names of the simplestyle specification.

| Property | Applies to | Pattern | Default |
|---|---|---|---|
| `stroke` | lines and polygons | `#rgb` or `#rrggbb`, with hexadecimal digits | `#555555` |
| `stroke-width` | lines and polygons | a JSON number from 0 to 20 | 2 |
| `stroke-opacity` | lines and polygons | a JSON number from 0 to 1 | 1 |
| `fill` | polygons | `#rgb` or `#rrggbb`, with hexadecimal digits | `#555555` |
| `fill-opacity` | polygons | a JSON number from 0 to 1 | 0.6 |
| `marker-color` | points | `#rgb` or `#rrggbb`, with hexadecimal digits | `#7e7e7e` |

- A value that fails its pattern is ignored, and the default applies. The render gives one warning for each property name, with the number of the features. The warning does not show the value.
- A colour name, an `rgb()` form and a number as a string fail the pattern.
- The check reads each of the six properties of each feature, also a property that the geometry of the feature does not use.
- The option `label` names a property. The value of that property, a string or a finite number, draws as the label of the feature.
- The label is at the first part of the geometry of the feature. For a point, the label is on the right of the circle.
- For a line, the label is above the point at half of the length of the line on the page.
- For a polygon, the label is at the centroid of the outside ring on the page. The centroid has the weight of the area. A ring with no area uses the mean of its positions.
- A label over 64 characters is cut to 64 characters, and the mark `…` follows. Each label goes through `escapeXml`.
- A feature without the property, with an empty text, or with a value of another kind, has no label.

#### GeoJSON graticule and scale bar

- The option `graticule` is a boolean. The default is false. With it, the map shows a frame at the bounds, with meridians and parallels inside the frame.
- The step of the graticule is one number of degrees for the two directions. The steps are 1, 2 and 5 times a power of 10 from 0.001 to 10, and then 15, 30 and 45.
- The step is the smallest that gives no more than 8 steps across the larger extent of the bounds, in degrees.
- A line is at each multiple of the step inside the bounds. A degree label is at the frame: below it for a meridian, and on its left for a parallel.
- A label has the number of degrees and a letter: `E` or `W` for a meridian, and `N` or `S` for a parallel. Zero has no letter.
- The option `scaleBar` is a boolean. The default is false. With it and `equirectangular`, the map shows a scale bar below the data, at the left.
- One unit of the `equirectangular` projection is one degree of a great circle: `pi * R / 180` km, with the mean radius `R` = 6371.0088 km. The value is 111.195 km.
- The length on the ground of one pixel is thus `pi * R / (180 * s)` km, where `s` is the scale of the fit in pixels for each unit.
- The bar has a round length: 1, 2 or 5 times a power of 10, in km. The bar has the largest such length that is not more than a quarter of the page width.
- The bar is correct along the parallel at the middle latitude, and for each direction near it. A text at the bar gives its length, for example `200 km`.
- With `scaleBar` and `mercator`, the map has no scale bar, and the render gives one warning.

#### GeoJSON limits and rejections

The reader checks each limit before the projection runs. A source over a limit rejects with `E_LIMIT`:

- the nesting of the JSON text: `MAX_NESTING` levels, in a linear scan before `JSON.parse`;
- the nesting of `GeometryCollection` objects: 8 levels;
- the features of the source: 5000;
- the positions of the source: 100000 in total;
- the positions of one ring or of one line: 20000;
- the characters of one property name of a feature: 256.

The length of a property value has two rules. A style value must match its pattern, so a long value is ignored. A label is cut at 64 characters. The option `label` takes a name of 1 to 256 characters.

The limit `maxSourceBytes` and the time limit of the render apply as for each input. The work of the reader and of the drawing is linear in the length of the source.

The reader rejects each of these sources with `E_INPUT`. A fault of a member has the path of the member in its message, for example `features[3].geometry.coordinates[0][7]`. A fault has no line and no column, because `JSON.parse` keeps no position.

- a text that is not JSON, and a JSON value that is not an object;
- a `type` that is absent or not known, and a member of `features` that is not a `Feature`;
- a `Feature` with no member `geometry`, and a `properties` that is not an object or `null`;
- a `coordinates` or a `geometries` member that is absent or not a list;
- a position that is not a list of two or three finite numbers;
- a longitude or a latitude outside its range;
- a `LineString` with fewer than two positions, and a ring with fewer than four positions;
- a ring whose first position is not equal to its last position.

These sources reject with `E_UNSUPPORTED`:

- an object with the member `crs`, at the top level, in a feature or in a geometry;
- a source of the type `Topology`. The message tells that TopoJSON is not GeoJSON.

The reader gives one warning with the number of the lines and the polygons whose longitudes span more than 180 degrees. The warning tells that such a shape can cross the antimeridian.

#### GeoJSON outputs

- The `svg` output comes from the SVG writer. Each text goes through `escapeXml`, and the document goes through `sanitizeSvg`. The output is the same for the same source.
- The `png` output comes from the raster stage. It takes the option `scale`, a number above 0. The default is 1.
- The `pdf` output prints the SVG in the browser stage, on one page of the size `width` by `height`.
- The type has `png`, so it also has `webp` and `jpeg` from the browser stage, with the options `scale` and `quality`.
- The `svg`, `png`, `webp`, `jpeg` and `pdf` outputs take the options `projection`, `width`, `height`, `label`, `graticule` and `scaleBar`.
- The `json` output gives the `map` schema of section "Structure output". The output takes the option `projection` only.
- The call `check` runs the reader only. It gives the fault of the reader, with the path of the member in the message.

### WKT and GPX

The input types `wkt` and `gpx` draw a map through the stage of section "GeoJSON". Each type has its own reader in `src/geojson`. Each reader gives the internal model of the GeoJSON reader: features, shapes, bounds and counts. Thus the projections, the fit, the drawing, the graticule, the scale bar and each option of `geojson` apply with no change. A WKT source and a GPX source have no style properties, so each shape has the default style.

#### WKT and GPX decisions

The owner of the project asked for the two types, so the demand is on record. The owner can change each decision of this list.

- Each type has its own reader and adds no dependency. The GPX reader uses the strict XML reader of `src/xml/strict.ts`.
- The two types have the six pairs of `geojson`, with the same options. The stage of each pair is the stage of the `geojson` pair.
- A WKT geometry with the tag `Z`, `M` or `ZM` is accepted. The reader drops each extra ordinate, and the render gives one warning.
- A WKT source can hold more than one geometry. Each geometry starts on a new line and gives one feature.
- An SRID prefix other than `SRID=4326;` rejects, because the engine does not change coordinates from another reference system.
- A GPX source must have the root `gpx` in the namespace of GPX 1.1. The reader does not read GPX 1.0.
- The elevation and the time of a GPX point have no place in the model of the map, and the `map` schema holds no coordinate. The reader drops them. The render gives one warning with the number of the points that have an elevation or a time.
- The XML reader takes a larger element limit for a GPX source, because one track point can hold many child elements.

#### WKT source

The type `wkt` reads the Well-Known Text of the OGC Simple Feature Access standard, with the SRID prefix of EWKT.

- A source is a sequence of one or more geometries. Each geometry gives one feature with no properties.
- Each geometry after the first starts on a line after the last line of the geometry before it. A blank line is permitted between two geometries.
- White space is a space, a tab, a carriage return or a line feed. White space is permitted between two tokens.
- The keywords are `POINT`, `LINESTRING`, `POLYGON`, `MULTIPOINT`, `MULTILINESTRING`, `MULTIPOLYGON` and `GEOMETRYCOLLECTION`. The case of a letter of a keyword has no effect.
- A tag `Z`, `M` or `ZM` can follow the keyword, with white space or with none: `POINT Z` and `POINTZ` are equal.
- The word `EMPTY` can follow the keyword or its tag, in place of the list in parentheses. An empty geometry draws nothing, and the counts include it.
- `EMPTY` is permitted only there. For example, `MULTIPOINT (EMPTY, 1 2)` rejects.
- A position is a sequence of numbers with white space between them: the X ordinate, then the Y ordinate. X is the longitude and Y is the latitude, in degrees.
- A position has exactly two numbers with no tag, three numbers with `Z` or with `M`, and four numbers with `ZM`.
- The reader checks each extra ordinate as a number and then drops it. The render gives one warning with the number of the geometries that have a tag.
- `POINT (x y)` is one position in parentheses. `LINESTRING (x y, x y)` is a list of two or more positions.
- `POLYGON ((x y, ...), (x y, ...))` is a list of one or more rings. A ring has four or more positions, and its first position is equal to its last position.
- `MULTIPOINT` takes each of its positions with parentheses or without them: `MULTIPOINT (1 2, 3 4)` and `MULTIPOINT ((1 2), (3 4))` are equal.
- `MULTILINESTRING` is a list of lines. `MULTIPOLYGON` is a list of polygons.
- `GEOMETRYCOLLECTION (...)` is a list of one or more geometries with a comma between them. Each member has its own keyword and its own tag.
- A number has an optional sign, digits with an optional decimal point, and an optional exponent. Examples are `7`, `-7.5`, `.5`, `5.` and `1e-3`.
- A hexadecimal number, `Infinity`, `NaN` and a number that a double holds as an infinite value reject.
- The prefix `SRID=4326;` is permitted before a geometry of the top level. The prefix is not permitted before a member of a collection.
- The counts of the `geometries` use the names of GeoJSON: `POINT` counts as `Point`, and `GEOMETRYCOLLECTION` counts as `GeometryCollection`.
- The reader makes one pass over the text. The reader keeps no list of tokens.

#### WKT limits and rejections

A source over a limit rejects with `E_LIMIT`. The reader checks each limit of a position before it stores that position.

- the top-level geometries of the source: 5000, the feature limit of `geojson`;
- the positions of the source: 100000 in total;
- the positions of one ring or of one line: 20000;
- the nesting of `GEOMETRYCOLLECTION`: 8 levels;
- the characters of one number: 64.

The reader rejects each of these sources with `E_INPUT`:

- a source with no geometry;
- a character that is not part of a token, and a word that is not a keyword;
- a token that the grammar does not permit at its place, for example an absent parenthesis or an absent comma;
- a number outside the number grammar, and a position with a wrong number of ordinates;
- a longitude outside the range from -180 to 180, and a latitude outside the range from -90 to 90;
- a line with fewer than two positions, a ring with fewer than four positions, and a ring that is not closed;
- a geometry that starts on the last line of the geometry before it;
- an SRID prefix with a wrong form.

These sources reject with `E_UNSUPPORTED`:

- an SRID other than 4326;
- a keyword of a geometry type that the stage does not draw: `CIRCULARSTRING`, `COMPOUNDCURVE`, `CURVEPOLYGON`, `MULTICURVE`, `MULTISURFACE`, `POLYHEDRALSURFACE`, `TIN` and `TRIANGLE`.

Each fault has the line and the column of its token. The message starts with them, for example `line 3, column 14:`. The warning for a shape that spans more than 180 degrees of longitude applies as for `geojson`.

#### GPX source

The type `gpx` reads a GPX 1.1 document. The strict XML reader reads the text. Thus a DOCTYPE, an entity declaration and a processing instruction reject, as for `bpmn`.

- The root element is `gpx` in the namespace `http://www.topografix.com/GPX/1/1`. Another root rejects with `E_INPUT`.
- A root `gpx` in the namespace `http://www.topografix.com/GPX/1/0` rejects with `E_UNSUPPORTED`.
- One warning for each kind gives the count of the ignored elements `name`, `link`, `time` and `bounds` of `metadata`. The mapper also counts the names of route points and each `extensions` element.
- The mapper reads the elements `wpt`, `rte`, `rtept`, `trk`, `trkseg`, `trkpt` and `name` of the GPX namespace. The mapper ignores each other element and each other attribute, with no fault.
- A `wpt` child of the root gives one feature with one point. The count is one `Point`.
- A `rte` child of the root gives one feature. Its `rtept` children give one line, in their sequence. The count is one `LineString`.
- A `trk` child of the root gives one feature. Each `trkseg` child gives one line from its `trkpt` children. The count is one `MultiLineString`.
- The features are in the sequence of the source.
- A route or a track segment with fewer than two points draws nothing. Its points are checked, and they are not part of the counts or of the bounds.
- The render gives one warning with the number of such routes and track segments.
- Each point has the attributes `lat` and `lon`, with no namespace. An absent attribute rejects.
- The value of `lat` and of `lon` is a decimal number: an optional sign and digits with an optional decimal point. An exponent and surrounding white space reject.
- `lat` is from -90 to 90 degrees. `lon` is from -180 to 180 degrees. A value outside its range rejects.
- The first `name` child of a `wpt`, a `rte` or a `trk` gives the property `name` of the feature, when its text is not empty. White space at the two ends of the text is removed.
- Thus the option `label` with the value `name` shows the names. A feature has no other property.
- The mapper does not read `ele`, `time`, `desc`, `metadata`, `link` and `extensions`. Thus an elevation and a time are not drawn.
- The engine follows no address of the source. A `link` element, a schema location and a namespace URI are text only, and a test holds this rule.

#### GPX limits and rejections

A source over a limit rejects with `E_LIMIT`:

- the limits of the XML reader for names, attributes, attribute values, text and nesting;
- the elements of the source: 200000. This limit replaces the limit of 20000 elements of the XML reader for this type only;
- the features of the source, which are the `wpt`, `rte` and `trk` elements: 5000;
- the points of the source: 100000 in total;
- the points of one route or of one track segment: 20000.

The mapper checks the number of the points of a route or of a segment before it makes the list of their positions.

The mapper rejects each of these sources with `E_INPUT`:

- a root that is not `gpx`;
- a point with no `lat` or no `lon`;
- a value of `lat` or of `lon` outside the decimal pattern, and a value outside its range.

A fault of the XML reader rejects as that reader states.

Each fault has the line and the column of its element. The message starts with the line, for example `line 12:`, as for each XML input.

#### WKT and GPX outputs

- The pairs are `wkt` and `gpx` to `svg`, `png`, `webp`, `jpeg`, `pdf` and `json`. The options of each pair are the options of the `geojson` pair.
- The `map` schema of the `json` output has the member `source`. Its value is `geojson`, `wkt` or `gpx`. The two new values are an addition to the schema, so its version stays 1.
- The call `check` runs the reader of the type only. The diagnostic has the line and the column of the fault.
- The subpath `./geojson` exports the two readers: `readWkt` and `readGpx`.

### CAD

- Input: a CSG document in JSON. The document is data. The engine executes no code from it.
- Nodes: primitives (`cube`, `cylinder`, `sphere`, `polyhedron`), 2D profiles (`rectangle`, `circle`, `polygon`), `extrude`, `revolve`, the operations `union`, `difference`, `intersection`, and the transforms `translate`, `rotate`, `scale`, `mirror`. Each node can carry a `name` and a `color`.
- The engine exports a TypeScript builder API that writes the document. A caller can write the model as a TypeScript program. The program runs in the caller's process, under the caller's trust, never inside the engine.
- Limits: the node count (`maxCadNodes`), the facet count (`maxCadFacets`) and the time of the solid operations (`timeoutMs`).
- The document is one JSON object: `version` (the number 1), `model` (the root node) and an optional `segments`. `segments` is the default number of segments of a full circle, a whole number from 3 to 1024. A node with `segments` overrides the default for its own shape.
- A node is one JSON object with a `type`. `extrude`, `revolve` and the transforms take one `child`. The operations take a `children` list of one node or more. `difference` subtracts the second and later children from the first.
- A 2D profile is allowed only as the `child` of `extrude` or `revolve`. A 3D node is not allowed there.
- An unknown key, a missing key, a wrong type, a number that is not finite, or a size that is not positive rejects with `E_INPUT`. The message gives the JSON path of the value, for example `model.children[1].radius`.
- The numeric contract. The reader checks each number of the document before the solid operations start, in one place. The unit of a length is the millimetre.
  - Each number is finite. A JSON number that a double cannot hold, for example `1e999`, is not finite.
  - The limit of a length is 1e6 (one kilometre). The limit applies to the absolute value of `size`, `radius`, `radius1`, `radius2` and `height`. It also applies to each number of `offset`. It also applies to each coordinate of a `polyhedron` point or a `polygon` point. A single-precision number holds a position of 1e6 with a step of 0.06 mm, so a larger value gives no precise output. The limit is not a setting. A value over the limit rejects with `E_INPUT`. The message gives the JSON path of the value.
  - A `size`, a `radius`, a `height` and a scale `factor` are larger than 0. A `radius1`, a `radius2` and an extrude `scale` are 0 or larger.
  - An angle (`angles` of `rotate`, and `twist`) can be any finite number of degrees.
  - The length of a `mirror` `normal` is from 1e-100 to 1e100, so that the squared length is a number that a double holds.
  - A product of numbers can pass each check above and still go beyond the limit, for example three nested `scale` nodes with the factor 1000. So the reader also finds the reach of each node: an upper bound of the distance from the origin to each point of the node. The bound of a `cube` is the length of its diagonal. The bound of a `cylinder` is the square root of the sum of the squares of its `height` and its largest radius. The bound of a `sphere` or a `circle` is its radius. The bound of a `rectangle` is its diagonal. The bound of a `polyhedron` or a `polygon` is its largest point distance. The bound of an `extrude` has two parts: its `height`, and the bound of its profile times the largest of 1 and its scale values. The bound is the square root of the sum of their squares. The bound of a `revolve` is the bound of its profile. The bound of an operation is the largest bound of its children. The bound of a `translate` is the bound of its child plus the length of the offset. The bound of a `rotate` or a `mirror` is the bound of its child. The bound of a `scale` is the bound of its child times its largest factor. A node with a bound over the limit rejects with `E_INPUT`. The message gives the JSON path of the node.
  - A STEP, IGES or BREP file that goes to `dxf` has the same limit on each vertex. A coordinate over the limit, or a coordinate that is not finite, rejects with `E_INPUT`. The check runs before the solid is built.
  - A failure of the solid operations that the checks above do not stop rejects with `E_INPUT` and the text "the solid operations failed". The code `E_INTERNAL` is for a defect of the engine, not for a value of the document.
- The reader counts the nodes before the solid operations start. A document with more than `maxCadNodes` nodes rejects with `E_LIMIT`.
- The depth of a document has no limit of its own. The node count bounds the depth. The check of the reader and the build of the solid keep their own stack of nodes. No walk over a document uses the call stack in proportion to its depth. So a chain of 10000 nested nodes checks and builds on every runtime and every system, whatever the size of the call stack. A new walk over a document keeps this rule.
- The reader estimates the facets of each primitive from its segments before the solid operations start. An estimate over `maxCadFacets` rejects with `E_LIMIT`. The result of the solid operations is checked again, because an operation can add facets.
- A `color` is three numbers from 0 to 1 (red, green, blue). A node without a colour takes the colour of the nearest parent with a colour. A face of the result keeps the colour of the primitive that made the face. Thus the cut face of a `difference` has the colour of the cutting solid. The `glb`, `html` and `png` outputs carry the colours. The `stl` output carries no colour and no name. The `3mf` output carries the colours and the names. The `usda` and `usdz` outputs carry the colours and the names. The `dxf` output carries no colour and no name. The `md` output carries no colour and no name.
- A `name` is a string of 256 characters or fewer. An empty `name` is no name. The names follow the rule of the colours. The mesh of the document has the name of the root node, or `model`. A primitive takes the name of the nearest node with a name, from the primitive up to a child of the root. The root name is not a face name. A face of the result keeps the name of the primitive that made the face. So the cut face of a `difference` has the name of the cutting solid. The mesh stays one closed solid. The `glb` and `3mf` outputs carry the name of each group of faces as the name of its material. A group of faces with no name keeps the material name of its colour. The `html` and `png` pages embed the `glb`. The `stl`, `dxf`, `md` and `pdf` outputs carry no face name.

The `3mf` output is a 3MF Core package:

- The package is a ZIP archive with three parts: `[Content_Types].xml`, `_rels/.rels` and `3D/3dmodel.model`.
- Each part is stored without compression, with a fixed date. Thus the same model always gives the same bytes.
- The unit of the model is `millimeter`.
- Each mesh is one `object` with its name. A mesh with no triangle is not written.
- The writer joins the vertices of a mesh by position: two vertices with the same coordinates are one vertex. Thus each edge of a closed solid is shared by two triangles, and a cube has 8 vertices and 12 triangles. The triangles keep their order and their count.
- The colours are one `basematerials` group. A triangle without a colour takes the default grey of the `glb` output. A material has one colour and one name. The name is the face group name when the group has one. Otherwise the name is `face` and the colour values, or `default`.
- An output over `maxMemoryMb` rejects with `E_LIMIT` before the writer starts.

The `dxf` output is a 2D drawing of a solid, in the X-Y plane. The solid is that of a CAD document, a STEP file, an IGES file or a BREP file:

- With no option, the drawing is the outline of the solid, seen from above (the projection onto the X-Y plane).
- The option `z` (a finite number) gives the section of the solid at the height `z` in place of the outline.
- The section at `z` is the section of the solid just above the plane `z`. So the solid is closed at the bottom and open at the top. A `z` at the lowest plane of the solid gives the section of the bottom face. A `z` at the highest plane gives no contour and rejects with `E_INPUT`. A `z` below the lowest plane rejects too.
- A `z` at the height of a horizontal step gives the section of the part above the step. The rule is the same for a CAD document and for a STEP, IGES or BREP file.
- The triangles of each STEP, IGES or BREP mesh are welded. Each mesh is read as a solid. The union joins the solids. Touching parts merge into one outline. Disjoint parts give separate contours.
- A mesh that is not a closed solid rejects with `E_INPUT`. The message gives the mesh name in quotes, or the mesh index when the name is empty.
- The triangles of a solid turn outward, as in Manifold. A closed mesh with its triangles turned inward (a negative volume) rejects with `E_INPUT`.
- A sum of the triangles of all meshes over `maxCadFacets` rejects with `E_LIMIT` before the solid is built.
- Each closed contour of the drawing is one closed `POLYLINE` on layer `0`. A hole is a contour of its own.
- The file is ASCII DXF of release R12 (`AC1009`), with the coordinates in millimetres. Thus most CAD and laser-cut programs can open the file.
- The drawing has no colour and no name. A model with a colour gives a warning.
- A drawing with no contour, for example a section above the model, rejects with `E_INPUT`.
- An output over `maxMemoryMb` rejects with `E_LIMIT` before the writer starts.

The `svg` output and the `pdf` output are the same one-page third-angle drawing of the model. The sheet is A4 landscape paper (297 by 210 millimetres):

- The drawing has three views: the front view, the top view and the right view. The front view is at the bottom left. The top view is directly above the front view. The right view is directly to the right of the front view. The gap between two views is 15 millimetres.
- The front view shows the X axis to the right and the Z axis up. The top view shows the X axis to the right and the Y axis up. The right view shows the Y axis to the right and the Z axis up.
- Each closed contour of a view is one closed path. A hole is a path of its own.
- Each view shows the outline and the through holes of the projection. It also shows the feature edges of the model. A feature edge is an open border, or an edge where two faces meet at an angle of more than 30 degrees. In a view across the axis of a round hole, the silhouette edges of the hole are feature edges.
- A visible feature edge is a solid line. An edge that a nearer face covers is a hidden line, drawn dashed and thinner. So a blind hole, a pocket or a step inside the outline of a view shows as a hidden line.
- The edge pass cuts each feature edge into at most 32 pieces. A piece that lies on a piece already drawn is not drawn again, and a visible piece wins over a hidden piece. The test is geometric: two edges on one line cover each other, also when their end points differ. The pass is linear in the number of pieces.
- The drawing costs time in step with the triangles of the solid, and for some shapes faster. The projection, the edge pass and the search for holes run on the whole mesh. A twisted extrusion with 20500 triangles took 3.3 s, with 82000 triangles 15.4 s, with 102400 triangles 34.2 s and with 206800 triangles 80.6 s. A sphere with 147000 triangles took 4.2 s. The default `timeoutMs` is 60 s.
- A solid with more than `maxDrawingFacets` triangles (default 100000) rejects with `E_LIMIT` before the views are drawn. The message names the key, the triangles and the limit. The limit is for the `svg` output and the `pdf` output only. The largest model of the test corpus has 8772 triangles.
- The drawing has three dimensions, in millimetres: the width (X), the depth (Y) and the height (Z).
- The width is under the front view. The depth is right of the top view. The height is right of the right view.
- A round hole whose axis is the X, the Y or the Z axis gets a callout. A hole is round when its wall is a closed ring of triangles on one circle. A pin, a square pocket and a hole with another axis get no callout. A model with no round hole has no callout.
- A callout is in the view where its hole is a circle. An axis Z gives the top view, an axis Y gives the front view, and an axis X gives the right view.
- The text of a callout is `Ø`, the diameter, and then `THRU` for a through hole. For a blind hole, the text is `Ø`, the diameter, ` x ` and the depth. The depth is the length of the wall along the axis, from the floor to the opening. The diameter and the depth are in millimetres, rounded to 2 decimals, with no trailing zero. Examples: `Ø4 THRU` and `Ø3 x 3`.
- Holes with the same axis, diameter, through flag and depth share one callout. A count above 1 comes first, as in `2X Ø4 THRU`.
- A leader joins a callout to the circle of the first hole of its group. The leader goes 6 millimetres to the right and 6 millimetres up on the sheet. The text is next to the end of the leader. The callouts are in one group with the id `hole-callouts`.
- A title block at the bottom right gives the title, the scale, the unit (mm) and the projection (third angle). The title block is 90 by 24 millimetres.
- The title text is 4.5 millimetres high. A longer title gets a smaller text height, so that the title fits the title block. A title of 80 characters is 1.4 millimetres high.
- Each text has a fill and no stroke.
- The drawing area is the sheet inside a margin of 10 millimetres, above the title block. The width dimension has 12 millimetres below the front view. The height dimension has 20 millimetres right of the right view. No dimension line or number crosses the title block or the margin.
- The scales are 10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02 and 0.01. The drawing uses the first scale at which the views and the dimensions fit the drawing area. A model that does not fit at 1:100 keeps the scale 1:100 and gives a warning.
- The option `title` is a string of 1 to 80 characters. The default is the name of the model, or `model`. Any other option rejects with `E_INPUT`.
- The `pdf` render prints the drawing through the browser stage. The pdf has one page. A model with a colour gives a warning, because the pdf holds no colour.
- The `svg` render gives the SVG of the drawing and starts no browser. The SVG goes through `sanitizeSvg` before the engine returns it. The `svg` output has the option `title`, the limits and the warnings of the `pdf` output. The colour warning names the svg drawing.
- A STEP, IGES or BREP file gets the same drawing, as `svg` and as `pdf`. The solid is that of the `dxf` output: each mesh is welded, read as a closed solid and joined by a union. A mesh that is not a closed solid rejects with `E_INPUT`.
- The drawing of a file is in millimetres, as the `dxf` output is. The one option is `title`, and the default title is `model`. The option `linearUnit` rejects with `E_INPUT`.
- The limits `maxCadFacets`, `maxDrawingFacets` and `maxMemoryMb` hold for the drawing of a file. The triangles of the limit `maxDrawingFacets` are those of the solid after the union.
- The search for round holes reads the mesh of the solid. So the drawing of a file has the hole callouts of a CAD document with the same solid.
- Measured for the drawing of a file: the STEP sample of the corpus has 292 triangles, and its views took 36 ms to 64 ms. A mesh of 51632 triangles took 0.46 s as a file mesh and 0.55 s as a CAD document. Thus the cost for each triangle is that of a CAD document.
- A drawing with no contour rejects with `E_INPUT`. An output over `maxMemoryMb` rejects with `E_LIMIT` before the writer starts.
- The drawing has no section view and no cone symbol. The callout of a round hole is the only dimension of a single feature.

The `md` output is a report of the design for manufacture (DFM) of the model:

- The report is GitHub Flavored Markdown. The report gives the measures of the model: the size of the bounding box, the volume and the surface area, in millimetres.
- The report gives three checks. Each check gives `pass` or `fail` and the measured value. A failed check does not reject the render and gives no warning.
- The overhang check uses the build direction +Z. A face needs support when its normal points down and the face is more than the overhang angle from the vertical. A face on the lowest plane of the model stands on the bed and needs no support. The vertices of the mesh are single-precision numbers, so the normal of a face has a rounding error. A face counts only when it is past the overhang angle by more than this error. Let M be the largest coordinate of a triangle and L the sum of two edge lengths. The error bound of the triangle is 8 × 2^-24 × M × L, divided by twice the triangle area. For a 10 mm face 10 mm from the origin, the bound is about 1e-4 degrees. Thus a face exactly at the overhang angle passes at each exact angle, and a face 0.1 degree past the angle fails. The check fails when the area that needs support is more than zero.
- The option `overhang` is the overhang angle in degrees, a number larger than 0 and smaller than 90. The default is 45.
- The wall check and the gap check cut the sections in the frame of the part. Thus the result does not depend on how the model is turned or moved. The frame comes from the flat faces of the mesh. Two neighbor triangles that meet at an angle between 0.001 radians and 30 degrees are facets of a curved face. The flat triangles make groups by their normal line, with each normal weighted by area. The first frame axis is the normal of the largest group. The second frame axis is the largest group perpendicular to the first. With no such group, the second axis comes from the smallest turn that takes the nearest model axis to the first axis. A model with no flat face uses the model axes. When each frame axis is within 0.001 radians of a model axis, the frame is the model axes. The check turns the solid into the frame and moves it so that its bounding box starts at the origin. The turn and the move use double precision before the mesh is read. The frame costs one pass over the triangles and one turn of the solid. The report gives each section position on a frame axis. For a model whose frame is the model axes, the position is the model coordinate.
- A solid that is thinner than the minimum wall along a frame axis is a thin wall in each section across that axis. Thus a whole part smaller than the minimum wall fails the wall check at each size, and a part equal to the minimum wall passes.
- The wall check finds the walls that are thinner than the minimum wall. The check cuts the model into sections on each of the three axes. An opening of each section shrinks the section by half the minimum wall, then grows the section by the same distance. The opening removes each wall that is thinner than the minimum wall. A removed region is thin when it is wider than a quarter of the minimum wall. A removed region is also thin when its bounding box is longer than 0.75 × minWall on one axis. A part that holds one convex vertex of the section is a corner of the opening and does not count. A part holds a vertex when a square of side minWall/4 around the vertex meets the part. The opening pulls the tip of a corner back from its vertex by minWall/200 divided by the sine of half the apex angle. So the test holds each corner with an apex angle of 4.6 degrees or more. A sharper corner is a known limit: its tip is out of reach, and the corner counts as a thin wall. Concave vertices in the part do not change this rule, because an opening removes material only at convex corners. A part can hold two or more vertices of the section, all convex. Such a part is near a vertex of the solid when it touches the wide solid of the section. Then the part does not count when it is not longer than 2 × minWall on each axis. A separate body or a pin that the section cuts alone does not touch the wide solid, so the body or the pin counts. A removed region with no other part does not count. The corner of a right-angle edge is at most minWall/√2 long. A shorter and narrower region does not count. The check also reads the sections at minWall/2 before and after each section. A thin region is a slant cut when one of these sections holds more than half of it as wide solid. A slant cut does not count, except when one of these sections has a thin region within minWall/2. The check tests each region separately and adds only the areas that count. A fin that is thinner than minWall/50 can go through the check. A wall equal to the minimum wall passes. The check fails when a section has a thin region.
- If a section shows a thin region, the check compares the region with the mesh. The comparison requires all mesh faces to be perpendicular to one of three common orthogonal axes. For a solid far from the origin, the check uses a mesh moved to the origin before the coordinates are rounded. On each axis, a wall requires a lower face that points in the negative direction and an upper face that points in the positive direction. The check finds intervals between these faces. An interval can contain a thin wall if its width is less than the minimum wall plus a tolerance for mesh precision. The check projects the region onto each of the three axes. The region counts only when a projection meets such an interval on one axis. The comparison removes false thin regions at notches in turned models. With fewer than three common orthogonal axes, the check uses the section results. The check also uses the section results if the precision is too low or an axis has more than 8192 planes.
- For a straight cylinder with cuts from its top, the wall check also tests the profiles across the cylinder axis. The cuts use upright boxes or straight cylinders. The check removes the outer rotations and moves for this test. Each cut continues to the top of the stock, so the profiles only lose material with height. The check cuts a profile at the centre of each band between the cut floors and the ends of the stock. Each remaining floor must be thicker than the minimum wall. The opening of each profile must remove only regions that have one convex vertex of the profile. The check uses the original section results if the profile test fails or the floor heights are too close to cut reliably.
- The gap check finds the gaps that are narrower than the minimum gap: a slot, a hole or a clearance between two parts. A closing of each section grows the section by half the minimum gap, then shrinks the section by the same distance. The closing fills each gap that is narrower than the minimum gap. A gap that is open to the outside of the model also fills. A filled region is narrow when it is wider than a quarter of the minimum gap. A filled region is also narrow when its bounding box is longer than 0.75 × minGap on one axis. A part that holds one vertex of the section is a concave corner of the model, at any angle, and does not count. A part can hold two or more vertices of the section, all convex. Such a part is near a vertex of the solid when it touches the wide space of the section. Then the part does not count when it is not longer than 2 × minGap on each axis. A separate gap or a pinhole that the section cuts alone does not touch the wide space, so the gap counts. A filled region with no other part does not count. The fill of a right-angle corner is at most minGap/√2 long. A shorter and narrower region does not count. Thus a slot of 0.3 mm in a rim of 0.4 mm does not fail the gap check. The fill of the slot holds four convex vertices and touches the wide space. The fill is shorter than 2 × minGap. The rim fails the wall check. The check also reads the sections at minGap/2 before and after each section. A narrow region is a slant cut when one of these sections holds more than half of it as wide space. A slant cut does not count, except when one of these sections has a narrow region within minGap/2. A section can cut a slanted sharp edge or a vertex of the solid. Such a cut shows a narrow region that is not a gap. The rules above remove that region. A slot that is narrower than minGap/50 can go through the check. A slot equal to the minimum gap passes. A round hole is a polygon of the segment count. A round hole with a diameter equal to the minimum gap is narrower than the minimum gap, so it fails. The check fails when a section has a narrow region.
- The option `minGap` is the minimum gap in millimetres, a number larger than 0. The default is 0.5.
- The option `minWall` is the minimum wall in millimetres, a number larger than 0. The default is 0.8.
- A model with no solid, for example the intersection of two separate cubes, rejects with `E_INPUT`.
- The wall check and the gap check cut 32 sections on each axis, at the centres of 32 equal bands of the bounding box. The checks do not find a thin wall or a narrow gap between two sections.
- The section checks count their sections and steps in the scan work. A test reads the growth of the work in steps and not in time.
- The checks cut at most 5 sections for each of the 96 positions: the section, and two nearby sections for each of the two checks.
- A grid over the vertices of a section, the edges of a part and the boxes of the pieces gives the candidates of each test. No test reads a whole section for each part.
- The edges of a part answer whether a small square shares an area with the part. The answer equals the answer of a Manifold intersection. An edge that goes less than 1.5 grid units into the square does not count. A grid unit is 2^-27 mm.
- Thus the steps grow with the vertices of the sections. For 8 times the segments of a thin tube, the steps grow less than 16 times. For 8 times the fins of a row of thin fins, the steps grow 11.7 times. The cause is that the neighbor tests still read the opened section for each piece.
- An operation on a whole section still costs time in step with its vertices. A model with very many facets takes time in step with its facets. No limit refuses the model before the work. The option `timeoutMs` bounds the time.
- A part with no flat face has no frame, and the checks cut the sections of the model axes. A conical shell with a horizontal wall of 2 mm fails the wall check in the sections that cut near its side. There, a plane that nearly touches the surface cuts a thin sliver. A corpus of 13 curved parts in 4 positions gives 4 false results in 52 verdicts, all of this one part. Two groups of flat faces can have equal area and not be perpendicular. Such groups did not change a verdict in 6 positions of each of 3 test parts.
- Any other option, or a value that is not a finite number in the range of the option, rejects with `E_INPUT`.
- The same model and the same options always give the same bytes.

#### USD output

The `usda` output is a Universal Scene Description (USD) file as text. The `usdz` output is a USD package. The inputs include `cad`, `step`, `iges`, `brep`, `stl`, `glb`, `obj`, `3mf`, `usda`, `usdc` and `usdz`. A USD source cannot have its own format as the output. The engine writes the file without another package.

The stage data and the prims:

- The first line is `#usda 1.0`. The stage data holds `defaultPrim = "model"`, `metersPerUnit` and `upAxis`. The default axis is `Z`.
- The mesh stage works in millimetres with the Z axis up. Thus `metersPerUnit` is `0.001` by default.
- A STEP or IGES render takes the option `linearUnit`, as the `glb` output does. The value of `metersPerUnit` follows the option: `0.001` for `millimeter`, `0.01` for `centimeter`, `1` for `meter`, `0.0254` for `inch` and `0.3048` for `foot`.
- The STL reader and the glTF reader convert no unit and turn no axis. The USD output reads their numbers as millimetres with Z up, as the `dxf` output does.
- The root prim is the `Xform` with the name `model`. Each mesh with a triangle is one `Xform` under the root, with one `Mesh` prim `mesh` under it. A mesh with no triangle is not written. If no mesh has a triangle, the writer rejects with `E_INPUT`.
- A `Mesh` holds `extent`, `faceVertexCounts`, `faceVertexIndices`, `points` and `subdivisionScheme = "none"`. Each face is a triangle, so each count is 3. The points and the triangles keep their order and their count.
- A mesh with one normal for each vertex has `normals` with the interpolation `vertex`. A mesh from an STL file or a glTF binary file has no normals. Its `Mesh` has no `normals`, and a USD reader then finds the normals from the faces.
- Each number of a point, a normal or the extent is the shortest decimal text that gives the same single-precision number.

The names:

- A USD prim name permits letters of ASCII, digits and the underscore only. Its first character is not a digit.
- The writer makes an identifier from each name: each other character becomes an underscore. A name that starts with a digit gets an underscore in front. An empty name becomes one underscore. The identifier keeps the first 64 characters.
- Two prims under one parent never have the same name. On a clash, the writer adds an underscore and the lowest number from 1 that makes the name free. The name `Looks` is not free under the root.
- Each parent keeps the next number to try for each base name, so the search for a free name does not start at 1 again. Thus N prims of one name cost about N lookups, not N * N / 2. The names stay the same.
- The first name stays as the `displayName` of the prim, as a USD string. The writer escapes a backslash and a double quote with a backslash. A line feed, a carriage return and a tab become `\n`, `\r` and `\t`. Each other control character becomes `\x` and two hexadecimal digits.

The colours:

- The groups of faces are those of the `glb` output: one colour and one name for each group. A face without a colour takes the default grey of the `glb` output.
- A `Mesh` holds `primvars:displayColor`. A mesh with one group has one colour with the interpolation `constant`. A mesh with more groups has one colour for each face, with the interpolation `uniform`.
- Each group also has a `Material` under the `Scope` with the name `Looks`. The material has one `UsdPreviewSurface` shader with the colour as `diffuseColor`. Groups with the same colour and the same name share one material. The material name is that of the `glb` output, as an identifier and as the `displayName`.
- A mesh with one group binds its material on the `Mesh`. A mesh with more groups has one `GeomSubset` for each group, with the face indexes and the binding of the material.
- A colour value outside the range 0 to 1 is clamped to the range.

The limits:

- The writer checks each position and each normal before it writes. A value that is not a finite single-precision number rejects with `E_INPUT`, and so does a colour value that is not finite. A vertex index outside the mesh also rejects with `E_INPUT`. So does a count of indexes that is not a multiple of 3.
- The functions `writeUsda` and `writeUsdz` take `metersPerUnit` as an option. A value that is not a finite number larger than 0 rejects with `E_INPUT`.
- An upper bound of the output size comes from the counts and the name lengths. A bound over `maxMemoryMb` rejects with `E_LIMIT` before the writer starts.
- The output holds no date and no random value. Thus the same model always gives the same bytes.

The `usdz` package:

- The package is a ZIP archive with one entry, `model.usda`. By default it holds the text of the `usda` output.
- The `usdz` output takes the option `upAxis`. The values are `Z` (the default) and `Y` (for the OpenUSD ARKit checks). Other values give `E_INPUT`.
- For `Y`, the writer sets `upAxis = "Y"` and turns the root by −90 degrees about X. This maps each point `(x, y, z)` to `(x, z, -y)` in world space. The points, normals and face order in each local mesh stay the same.
- The entry is stored without compression and without encryption, with a fixed date and its CRC-32.
- The data of each entry starts at a multiple of 64 bytes from the start of the package. The extra field of the local header holds the padding: the header ID `0x1986`, the length and zero bytes.
- The ZIP code is one module of the mesh stage. The `3mf` writer and the `usdz` writer use it.
- The package holds no texture and no second layer. The binary form `usdc`, animation, cameras, lights and instancing are out of scope.

The owner can change four decisions. The root name is `model`, and the entry name is `model.usda`. An identifier has 64 characters or fewer. A mesh without normals gets no `normals`. Tests check the text, the ZIP structure and the meshes after a round trip. No one opened a `usdz` output with AR Quick Look on a device. That measure is open.

### STEP, IGES, BREP

- Input: the file bytes. The option `linearUnit` sets the output unit for STEP and IGES. The values are `millimeter` (the default), `centimeter`, `meter`, `inch` and `foot`. Any other value rejects with `E_INPUT`.
- The reader converts the lengths of the file from the length unit that the file declares to the output unit. A STEP file declares an SI unit (the metre, with or without a prefix). A STEP file can also declare a conversion based unit, such as the inch or the foot. The reader converts a conversion based unit with the factor that the file gives. The SI prefixes are `EXA`, `KILO`, `HECTO`, `DECA`, `DECI`, `CENTI`, `MILLI`, `MICRO` and `NANO`. An IGES file declares the units flag 1 to 11 (parameter 14), or the flag 3 and a unit name (parameter 15).
- A length unit that the reader does not convert rejects with `E_UNSUPPORTED`, and the message names the unit. Four kinds of unit reject. The first is an SI prefix other than the ones above. The second is a STEP length unit that is neither an SI unit nor a conversion based unit. The third is an IGES units flag other than 1 to 11. The fourth is an IGES unit name that is not one of `IN`, `INCH`, `MM`, `FT`, `MI`, `M`, `KM`, `MIL`, `UM`, `CM` and `UIN`. The reader reads such a unit wrongly without a warning, so the check runs before the reader.
- The face colors of the source carry into the glTF materials.
- The `dxf` output takes the option `z` only. Its coordinates are in millimeters, the default unit of the reader. The `linearUnit` option is not accepted by `dxf`.
- The face colors of the source give the colour warning of the `dxf` output.

### STL and glTF binary

The input types `stl` and `glb` read a mesh file. The source is the file bytes. Each reader gives the mesh form of the STEP reader, so each output of a mesh works on it.

- Pairs: `stl` goes to `html`, `png`, `glb`, `dxf`, `svg` and `pdf`. `glb` goes to `html`, `png`, `stl`, `dxf`, `svg` and `pdf`. A file does not go to its own format.
- The `svg` and `pdf` outputs are the third-angle drawing of a STEP file, with the same rules and the same option `title`.
- A check of an `stl` or `glb` source gives the diagnostic `I_NO_CHECK`, as for a STEP file.
- Options: `html`, `glb` and `stl` take no option. `png` takes `width`, `height` and `scale`. `dxf` takes `z`. `svg` and `pdf` take `title`.
- The readers keep the numbers of the file. They convert no unit. The `dxf` output reads the numbers as millimeters.
- The `dxf` output follows the rules of a STEP file. The triangles are welded. A mesh that is not a closed solid rejects with `E_INPUT`.
- Limits: the file size (`maxSourceBytes`), the triangle count (`maxCadFacets`) and the time of the render (`timeoutMs`).
- Each reader checks each count and each offset against the byte length of the file before it allocates memory for the data. So a small file cannot make the reader allocate a large array.
- A triangle count over `maxCadFacets` rejects with `E_LIMIT`. A file with no triangle rejects with `E_INPUT`.
- A coordinate that is not a finite number rejects with `E_INPUT`.
- The readers do not repair a mesh. They read no texture and no animation.
- The readers do not read the normals of a file. The STL writer and the viewer page compute the normals from the triangles.

STL:

- A binary file has a header of 80 bytes, a facet count of 4 bytes and 50 bytes for each facet. The numbers are little-endian.
- The reader first reads the file as binary. A file is binary when its length is exactly 84 bytes plus 50 bytes for each facet of its count. The reader does not trust the first word, because the header of a binary file can start with `solid`.
- A file that is not binary and starts with the word `solid` is ASCII. Blanks before the word are permitted. Any other file rejects with `E_INPUT`, and the message gives the byte length and the facet count.
- The reader ignores the header and the attribute word of each facet of a binary file. The mesh has the name `model`. One warning for each kind gives the count of headers, normals and attribute words that have a nonzero value.
- An ASCII file holds one or more solids. Each solid is one mesh, with the name of the solid, or `model` when the solid has no name. A name keeps its first 256 characters.
- The ASCII grammar of a solid is `solid` and a name, then the facets, then `endsolid`. A facet is `facet normal` and three numbers, `outer loop`, three `vertex` lines of three numbers each, `endloop` and `endfacet`. The key words are read without regard to the case of the letters.
- An ASCII number is a decimal number with an optional sign, fraction and exponent. Any other token, such as `nan`, `inf` or a hexadecimal number, rejects with `E_INPUT`.
- An error of an ASCII file rejects with `E_INPUT` and gives the line. A file that ends before `endsolid` also rejects.
- The ASCII reader reads each byte once. It allocates the room for the vertices from the byte length: a facet takes not less than 80 bytes of text.
- The vertices of an STL mesh are not shared: each triangle has three vertices of its own.

glTF binary:

- The file has a header of 12 bytes: the magic `glTF`, the version 2 and the length of the file. A different magic, version or length rejects with `E_INPUT`.
- The first chunk is the JSON chunk. The second chunk, when the file has one, is the binary chunk. The reader checks the length of each chunk against the length of the file. It ignores each later chunk.
- The JSON chunk is UTF-8 text. Text that is not valid UTF-8 rejects with `E_INPUT`. Text that is not a JSON object rejects too. JSON text that nests deeper than `MAX_NESTING` rejects with `E_LIMIT` before the JSON parser runs.
- The `asset.version` is `2.` and a minor number. An entry in `extensionsRequired` rejects with `E_INPUT`, and the message names the extension.
- The reader makes no network request and reads no other file. A buffer or an image with a `uri` rejects with `E_INPUT`. A `data:` address rejects too. The one buffer is the binary chunk. A second buffer rejects.
- An image in a buffer view is permitted, and the reader does not read it.
- A buffer view is in the buffer, and an accessor is in its buffer view. The reader checks the offset, the count and the stride of each one before it reads a value. A value outside its range rejects with `E_INPUT`.
- A sparse accessor rejects with `E_INPUT`. An accessor with no buffer view rejects too.
- A primitive has the mode 4 (triangles), given or by default. Any other mode rejects with `E_INPUT`.
- The `POSITION` accessor is `VEC3` of `FLOAT`. The index accessor is `SCALAR` of an unsigned 8-bit, 16-bit or 32-bit type. A primitive with no index accessor takes its vertices in order. An index that is not less than the vertex count rejects with `E_INPUT`.
- The reader reads the scene that `scene` names, or the first scene. A file with no scene rejects with `E_INPUT`.
- A node has a `matrix`, or a `translation`, a `rotation` and a `scale`. The reader applies the transforms of a node and of its parents to the positions. A transform that mirrors the mesh also turns the order of each triangle, so the triangles stay turned outward.
- The reader walks the nodes with an explicit stack. A node tree deeper than `MAX_NESTING` rejects with `E_LIMIT`. A node that the walk reaches two times rejects with `E_INPUT`, so a cycle cannot loop.
- Each node with a mesh gives one mesh, with the name of the node, of the glTF mesh, or `model`. A glTF mesh that two nodes use gives two meshes.
- Each primitive is one face group. Its colour is the first three values of `baseColorFactor` of its material, and its name is the material name. A primitive with no material has no colour.
- The reader adds the triangles and the vertices of all nodes before the reader allocates a mesh. A triangle sum over `maxCadFacets` rejects with `E_LIMIT`. A vertex sum over three times `maxCadFacets` rejects with `E_LIMIT`.
- Not read: cameras, skins, animations, morph targets, textures and each attribute other than `POSITION`.

### USD input

The input type `usda` reads a Universal Scene Description (USD) file as text. The source is text. The input type `usdz` reads a USD package, and the part "USD packages" gives its rules. The reader gives the mesh form of the STEP reader, so each output of a mesh works on it. The reader is the code of the engine, with no other package.

#### USD input decisions

- The owner asked for the feature in issue 218, so the demand is recorded. The owner can change each decision of this list.
- The reader reads a stated subset of the text and binary forms.
- The reader opens no file and makes no network request. A USD file can name other files in four ways. Each way has one rule, and no rule opens a path or an address.
- A composition arc rejects with `E_UNSUPPORTED`, because the shape of the model is then in another file. The message names the arc.
- An asset path in an attribute or in other stage data does not change the shape. The reader ignores it and gives one warning with the count.
- The reader converts the lengths to millimetres and turns the Y axis up to the Z axis up. The mesh stage works in millimetres with Z up, and the USD output writes that frame.
- A face with more than three points becomes a fan of triangles. The reader gives a warning only when a face is not convex.
- The reader reads no normals, no texture, no material, no animation and no instance.
- A file does not go to its own format: there is no pair `usda` to `usda`. The rule is that of the `stl` and `glb` inputs.
- A package can have a text or binary root layer.

#### Binary USD input

Issue 253 records the demand for the binary form. The `usdc` input takes bytes and has the outputs and
options of `usda`. A check runs the reader. The reader accepts the compressed crate layout of versions
0.7 and 0.8. The reference is the OpenUSD source in `pxr/usd/sdf`, in particular `crateFile.cpp`,
`crateDataTypes.h` and `integerCoding.cpp`. The engine has its own implementation. The tests use files
from the OpenUSD writer. The tests cover version 0.7 and version 0.8.

The layer has the signature `PXR-USDC` and a little-endian table offset.
The reader checks the range and separation of each section before decompression.
The six tables are TOKENS, STRINGS, FIELDS, FIELDSETS, PATHS and SPECS.
A single LZ4 block holds compressed data. An integer stream has a common difference,
two bits per code and the signed differences. A code can select the common value or one, two or four bytes.
The reader accepts the numeric arrays of mesh points, faces and colours.
The stage scale, axis, visibility, orientation and transforms have the rules of the text form. Composition and time samples reject.
The mesh builder of the text form uses the result. The reader never opens a path.

The limits are 64 sections, 262144 entries per table, 8 MiB of token bytes and 128 levels of paths.
The decoded data cannot exceed 64 MiB per block and 128 MiB in total. The facet limits of the text form apply.

#### USD input pairs, options and limits

- Pairs: `usda` goes to `html`, `png`, `webp`, `jpeg`, `glb`, `stl`, `usdz`, `dxf`, `svg` and `pdf`.
- Options: `html`, `glb` and `stl` take no option. `usdz` takes `upAxis`. `png`, `webp` and `jpeg` take the options of a mesh file. `dxf` takes `z`. `svg` and `pdf` take `title`.
- A source that is bytes rejects with `E_INPUT`.
- A check of a `usda` source runs the reader and draws nothing. The reader stops at the first fault. The diagnostic has the line and the column.
- Limits: the source size (`maxSourceBytes`), the triangle count (`maxCadFacets`), the time of the render (`timeoutMs`), the nesting and the token count.
- The prims and the brackets of a value nest together to `MAX_NESTING` levels or fewer. A deeper file rejects with `E_LIMIT`.
- A file has 16000000 tokens or fewer. A file with more tokens rejects with `E_LIMIT`.
- The reader counts the values of each array while it reads them. The sum over all meshes is the bound, so many small meshes cannot pass it.
- The `points` of a file hold three times `maxCadFacets` points or fewer. The `faceVertexIndices` hold three times `maxCadFacets` indexes or fewer. The `faceVertexCounts` hold `maxCadFacets` counts or fewer. More values reject with `E_LIMIT`.
- The colours of a file hold three times `maxCadFacets` values or fewer. An `xformOpOrder` holds 64 names or fewer. More values reject with `E_LIMIT`.
- The reader allocates the typed arrays of a mesh only after all checks of that mesh. A triangle sum over `maxCadFacets` rejects with `E_LIMIT`.
- Each fault of the text rejects with `E_INPUT`, `E_UNSUPPORTED` or `E_LIMIT`, and the error has the line and the column.

#### USD text tokens

The tokenizer reads each character one time, from left to right. It uses no regular expression on the text.

- The first characters of the file are `#usda 1.0`. A blank or the end of the line follows them. Any other start rejects with `E_INPUT`.
- A comment starts with `#` and ends at the end of the line. The forms `//` and `/* */` are not in the subset and reject with `E_INPUT`.
- A line ends with a line feed, a carriage return, or the two together. The first line is line 1 and the first column is column 1.
- An identifier starts with an ASCII letter or an underscore. It continues with ASCII letters, digits and underscores.
- A colon or a full stop continues an identifier when a letter or an underscore follows it. Thus `xformOp:translate` and `outputs:surface.connect` are one token each.
- A number is a decimal number with an optional sign, fraction and exponent. A letter, a digit, an underscore or a full stop directly after a number rejects with `E_INPUT`.
- The words `inf` and `nan`, with or without a sign, are identifiers. They reject with `E_INPUT` where the reader needs a number. A number that is too large to be finite rejects there too.
- A string is in double quotes or in single quotes, on one line. A string in three quotes of one kind can continue over lines.
- A backslash in a string takes the next character with it. The text of a name reads `\n`, `\r`, `\t` and `\x` with two hexadecimal digits. Each other escaped character stands for itself.
- An asset path is between two `@` characters on one line, or between `@@@` and `@@@`. The tokenizer counts the asset paths.
- A scene path is between `<` and `>` on one line. A scene path names a prim of the same file, and the reader does not follow it.
- The punctuation tokens are `(`, `)`, `[`, `]`, `{`, `}`, `=`, `,`, `;` and `:`.
- Each other character outside a string rejects with `E_INPUT`. A string, an asset path or a scene path that does not end rejects with `E_INPUT`.

#### USD text grammar

- The stage data comes first, in round brackets, and is optional. Then the root prims follow. A statement `reorder rootPrims` between them is read and ignored.
- An entry of stage data or of prim data is a key, `=` and a value. One of `add`, `prepend`, `append`, `delete` and `reorder` can come before the key. An entry can also be one string, which is a comment.
- A prim starts with `def`, `over` or `class`. An optional type and a name as a string follow. Then come optional prim data in round brackets and a body in braces.
- A body holds child prims and properties. A statement `reorder nameChildren` or `reorder properties` is read and ignored.
- A property is optional words, then a type and a name, then an optional `=` and a value, then optional data in round brackets. The words are `custom`, `uniform`, `varying`, `config` and the five list words.
- A type is an identifier with an optional `[]`. A relationship has the word `rel` and no type. The reader does not compare the type with the value.
- A semicolon after a statement is optional.
- A value that the reader needs has a strict form. A tuple is numbers in round brackets with commas between them. An array is values in square brackets with commas between them. A comma before the closing bracket rejects.
- A value that the reader skips is one token or one group in brackets. The reader checks the tokens and the pairs of the brackets of that group, and no more.
- The value `None` of an attribute that the reader needs means that the attribute has no value.
- An attribute that the reader needs, given two times in one prim, rejects with `E_INPUT`.

#### USD stage data and prims

- `metersPerUnit` is a finite number larger than 0. The default is 0.01, the default of USD. The reader multiplies each length by `metersPerUnit` times 1000.
- `upAxis` is `"Y"` or `"Z"`. The default is `"Y"`, the default of USD. With `"Y"`, a point (x, y, z) becomes (x, -z, y). Any other value rejects with `E_INPUT`.
- `subLayers` rejects with `E_UNSUPPORTED`: a sublayer. Each other key of the stage data is read and ignored, and so is `defaultPrim`: the reader reads each root prim.
- The prim data keys `references`, `payload`, `inherits`, `specializes`, `variantSets` and `variants` reject with `E_UNSUPPORTED`. The message names a reference, a payload, an inherit arc, a specialize arc or a variant set.
- A statement `variantSet` in a body rejects with `E_UNSUPPORTED`: a variant set. These rejections apply to each prim of the file, also to a prim that the reader skips.
- `active = false` in the prim data removes the prim and its children. The value is `true`, `false`, 1 or 0.
- `displayName` is a string. Each other key of the prim data is read and ignored.
- A prim with `over` or `class` is not a part of the model. The reader skips it with its children.
- The reader reads `def` prims of the types `Xform`, `Mesh` and `Scope`, and `def` prims with no type. Their children are read.
- A `def` prim of any other type is skipped with its children. The types `Material`, `Shader`, `NodeGraph` and `GeomSubset` are skipped with no message. Each other skipped type gives one warning with its name.
- The attribute `visibility` of an `Xform`, a `Mesh` or a `Scope` is `"inherited"` or `"invisible"`. An invisible prim and its children give no mesh.
- A property with the suffix `.timeSamples` on an attribute that the reader needs rejects with `E_UNSUPPORTED`: animation is not read. Each other property with a suffix is ignored.
- Each attribute that this section does not name is read and ignored. The attribute `purpose` is one of them.

#### USD transforms

- An `Xform` and a `Mesh` have a transform. A `Scope` and a prim with no type have none, as in USD.
- `xformOpOrder` is an array of strings. Each string names one op attribute of the same prim. With no `xformOpOrder`, the transform is the identity, and the op attributes have no effect.
- The last op of the order applies to a point first. Then the transform of each parent applies, from the nearest parent to the root.
- An op name is `xformOp:`, the op type, and an optional suffix after a colon, for example `xformOp:translate:pivot`.
- The op types are `translate`, `scale`, `rotateX`, `rotateY`, `rotateZ`, `rotateXYZ`, `rotateXZY`, `rotateYXZ`, `rotateYZX`, `rotateZXY`, `rotateZYX` and `transform`.
- `translate` and `scale` take three numbers. A rotation about one axis takes one angle in degrees. A rotation about three axes takes three angles in degrees, for X, Y and Z.
- The letters of a rotation about three axes give the sequence: `rotateXYZ` turns about X first, then about Y, then about Z. A positive angle turns counter-clockwise when the axis points to the viewer.
- An angle that is a multiple of 90 degrees gives the exact values 0, 1 and -1 for its sine and its cosine. So such a turn adds no rounding error.
- `transform` takes four rows of four numbers, with the translation in the last row, as USD writes a matrix. The last column must be 0, 0, 0 and 1. Any other matrix rejects with `E_INPUT`.
- Each other op type rejects with `E_UNSUPPORTED` when the order names it, and the message names the op. `xformOp:orient` is one of them.
- A name in the order with the prefix `!invert!`, and the name `!resetXformStack!`, reject with `E_UNSUPPORTED`.
- A name in the order with no attribute value in the prim rejects with `E_INPUT`. An op attribute that the order does not name has no effect.
- A transform that mirrors the mesh also turns the order of each triangle, so the triangles stay turned outward.

#### USD meshes

- `points` is an array of tuples of three numbers. `faceVertexCounts` and `faceVertexIndices` are arrays of integers.
- A `Mesh` with no `faceVertexCounts`, or with an empty one, gives no mesh. For each other `Mesh`, `points` and `faceVertexIndices` are necessary.
- A count less than 3 rejects with `E_INPUT`. An index less than 0 rejects with `E_INPUT`. An index that is not less than the point count rejects with `E_INPUT`.
- The sum of the counts must be the number of the indexes. A different number rejects with `E_INPUT`.
- A face of three points is one triangle. A face of n points becomes n minus 2 triangles as a fan from its first point: the points 0, k and k plus 1.
- The reader tests each face of four or more points. It computes the normal of the face with the method of Newell. A corner that turns against that normal makes the face not convex. The test has a relative tolerance of 1e-9, so a rounding error of a flat face gives no warning.
- The fan can draw a face that is not convex wrong. The reader gives one warning with the count of those faces. The reader does not repair them.
- `orientation` is `"rightHanded"` (the default) or `"leftHanded"`. A left-handed mesh gets the order of each triangle turned.
- `holeIndices` with a value that is not empty rejects with `E_UNSUPPORTED`.
- `subdivisionScheme` other than `"none"` means a subdivision surface. Its default in USD is `catmullClark`. The reader draws the control mesh and gives one warning with the count of those meshes.
- `primvars:displayColor` is an array of tuples of three numbers. Its data can hold `interpolation`. The default is `"constant"`.
- A `constant` colour has one value, which is the colour of each face. A `uniform` colour has one value for each face. A different number of values rejects with `E_INPUT`.
- Each other interpolation gives no colour and one warning, because the mesh form holds one colour for each face. A colour with `primvars:displayColor:indices` gives no colour and one warning too.
- The reader clamps each colour channel to the range 0 to 1. Triangles in sequence with the same colour are one face group.
- The name of a mesh is the `displayName` of the `Mesh` prim. Without it, the name is the `displayName` of the parent prim, or the name of the `Mesh` prim. A name keeps its first 256 characters. An empty name becomes `model`.
- The reader keeps the points of the file, also a point that no face uses. Each coordinate after the transform must be a finite single-precision number. Any other value rejects with `E_INPUT`.
- The names of the face groups of the USD output are in its materials, so the reader does not get them back. The colours, the mesh names, the points and the triangles of a USD output come back unchanged. A face with no colour comes back with the default grey that the USD writer gave to that face.

#### USD packages

The input type `usdz` reads a USD package. The source is the file bytes. A package is a ZIP archive, and its first entry is the root file of the package.

- The reader is the code of the engine. The ZIP reader of section "OBJ and 3MF" (`src/mesh/unzip.ts`) reads the archive, with its rules and its limits. The package reader in `src/mesh/usdz-read.ts` adds the rules of this part.
- Pairs: `usdz` goes to `html`, `png`, `webp`, `jpeg`, `glb`, `stl`, `usda`, `dxf`, `svg` and `pdf`. There is no pair `usdz` to `usdz`. The options are those of a `usda` source.
- A source that is text rejects with `E_INPUT`.
- The reader reads the first entry of the directory only. That entry must be a USD file of the subset of this section. Each rule of a `usda` source applies to its text.
- A first entry that ends in `.usdc`, or a `.usd` file that starts with `PXR-USDC`, goes to the binary reader.
- A first entry with a name that ends in `.usda` or a text file with the ending `.usd` is read as text. The letter case of the ending is not read. Any other first entry rejects with `E_INPUT`.
- A package with more entries gives one warning with their count. The reader reads no texture and no second file. The text of the first entry cannot open them, because the text rules reject each arc.
- The reader extracts no file and writes nothing to a disk. An entry name is never a path that the engine opens.

An archive from outside is not trusted. The rules of the ZIP reader apply to each entry of the directory, also to an entry that the reader does not read. The package reader adds these rules:

- An entry name with a colon rejects with `E_INPUT`. The ZIP reader permits a colon after the first character for a 3MF file, because a part name of a 3MF package can hold one.
- An entry is stored: its compression method is 0. Any other method rejects with `E_UNSUPPORTED`, and the message gives the method. So a small file cannot grow into a large one.
- An entry with a data descriptor rejects with `E_UNSUPPORTED`. The ZIP reader permits a data descriptor for a 3MF file.
- The data of an entry is a view of the source bytes. The reader copies no entry. It decodes the text of the first entry only.
- The CRC-32 of the first entry must be the CRC-32 of the directory. A different value rejects with `E_INPUT`.
- The text of the first entry is UTF-8. Text that is not valid UTF-8 rejects with `E_INPUT`. The reader removes one byte order mark.
- The data of an entry can start at any offset. The reader does not check the 64-byte alignment that a USD writer gives.
- An error of the archive has no line. An error of the text has the line and the column in the first entry.
- A check of a `usdz` source runs the archive reader and the text reader, and draws nothing.
- The limits are those of the ZIP reader. A package has 1024 entries or fewer, and an entry name has 512 bytes or fewer. The sum of the declared sizes is 1 GiB or less. Each limit rejects with `E_LIMIT`.

The owner can change these decisions of the package reader. The reader rejects a data descriptor and an entry out of sequence, which a ZIP archive can hold. A message shows the first 64 characters of an entry name.

### FITS

The input type `fits` reads a file of the Flexible Image Transport System (FITS), the data format of astronomy. The source is the file bytes.

#### FITS decisions

- The owner asked for the feature in issue 220, so the demand is recorded. The owner can change each decision of this list.
- The engine has its own reader in `src/fits`. The stage adds no dependency.
- The feature has three parts. Part 1 is the header reader, the `json` output and the check. Part 2 is an image to `png`, `webp` and `jpeg`.
- Part 3 is a binary table and an ASCII table to the plot stage. The section "FITS table" gives its rules.
- One input type holds two kinds of content. The selected unit decides the kind of the output. The section "FITS table" gives the selection.
- The size limit of the source stays `maxSourceBytes`. A file over the limit rejects with `E_LIMIT`, as each source does. So a large survey image is out of reach for now.
- The engine shows pixels only. The image has no coordinate axes. The reader does not apply the world coordinate system.
- The default limits of an image come from percentiles of its pixels. The section "FITS image" gives the rule and its cost.
- The option `hdu` counts from 0, as the common FITS tools do. The option `plane` counts from 1, as an axis of a FITS file does.
- Not read: random groups and a colour image from three files. The engine writes no FITS file.

#### FITS file structure

- A file is a row of blocks of 2880 bytes. A unit is a header and its data. The first unit is the primary unit. Each other unit is an extension.
- A header is a row of cards of 80 characters. The card `END` ends the header. Blanks fill the rest of the last header block.
- A file whose first card does not start with `SIMPLE  =` rejects with `E_INPUT`. A file shorter than one block rejects too.
- A header byte outside the printable ASCII range (32 to 126) rejects with `E_INPUT`.
- A header with no `END` card before the end of the file rejects with `E_INPUT`.
- A primary unit whose `SIMPLE` value is false rejects with `E_UNSUPPORTED`.
- The data of a unit starts at the block after its header. Zero bytes or blanks fill the rest of its last block.
- The data of the last unit can end before the end of its block. The render then gives one warning.
- Bytes after the last unit that do not start with `XTENSION` are not read. The render then gives one warning.
- A file with more than 1000 units rejects with `E_LIMIT`.
- Each message of a fault names the unit, and the card when the fault is in a card. The reader keeps no line and no column, because the source is bytes.

#### FITS cards

- Columns 1 to 8 hold the keyword. The reader removes the blanks at its end.
- A card with `=` in column 9 and a blank in column 10 is a value card. Each other card is a comment card: its text from column 9 is its comment.
- The keywords `COMMENT` and `HISTORY`, and a blank keyword, always give a comment card.
- A value has one of these forms:
  - A string in single quotes. Two quotes in a row are one quote in the string. The reader removes the blanks at the end of the string.
  - A logical value: `T` is true and `F` is false.
  - An integer, with or without a sign.
  - A real number, with a decimal point or an exponent. The exponent letter is `E` or `D`.
  - No value: the value field is blank.
- A `/` after the value starts the comment of the card. The reader removes the blanks around the comment.
- A string with no closing quote rejects with `E_INPUT`.
- A value with none of these forms stays in the card as a string of its text. A complex number is an example. The render then gives one warning.
- An integer that JavaScript cannot hold exactly stays as a string too. A real number that is not finite stays as a string too.
- The `CONTINUE` convention joins a long string. A string that ends with `&` continues in the next card when that card has the keyword `CONTINUE` and a string.
  - The reader removes the `&` and adds the string of the `CONTINUE` card. The comments are joined with one blank.
  - A `CONTINUE` card that continues no string is a comment card.
  - A joined string of more than 65536 characters rejects with `E_LIMIT`.

#### FITS data units

- The first cards of a primary unit are `SIMPLE`, `BITPIX`, `NAXIS` and one `NAXISn` card for each axis, in this order.
- The first cards of an extension are `XTENSION` with a string, `BITPIX`, `NAXIS` and one `NAXISn` card for each axis, in this order.
- A missing card of these, a card in the wrong position and a value of the wrong form reject with `E_INPUT`.
- `BITPIX` is 8, 16, 32, 64, -32 or -64. `NAXIS` is an integer from 0 to 999. Each `NAXISn` is an integer that is not negative.
- An extension reads `PCOUNT` and `GCOUNT` from any position in its header. Each is an integer that is not negative. Without the card, `PCOUNT` is 0 and `GCOUNT` is 1.
- The group size is the sum of `PCOUNT` and the product of the axis lengths. The byte count of the data is the bytes of one value, times `GCOUNT`, times the group size.
- A unit with `NAXIS` 0 has no data. A primary unit reads `PCOUNT` and `GCOUNT` only for random groups.
- A primary unit with `GROUPS` true and `NAXIS1` 0 holds random groups. The product of its size leaves out `NAXIS1`. The `json` output lists the unit. An image output rejects it with `E_UNSUPPORTED`.
- The reader computes the byte count step by step. A step whose result is not a safe integer rejects with `E_INPUT`, also when a later factor is 0.
- A byte count larger than the bytes that the file has left rejects with `E_INPUT`. These checks come before an array exists.
- The numbers of the data are big-endian. The value of a pixel is `BZERO` plus `BSCALE` times the stored number. Without the cards, `BZERO` is 0 and `BSCALE` is 1.
- `BSCALE` and `BZERO` must be numbers. A `BSCALE` of 0 rejects with `E_INPUT`.
- `BLANK` is an integer. The reader uses `BLANK` only when `BITPIX` is positive. A stored number that equals `BLANK` is a pixel with no value.
- A stored number of 64 bits becomes a JavaScript number. A stored number above 2 to the power 53 can lose its last digits.

#### FITS structure output

- The pair `fits` to `json` gives the `fits` schema of section "Structure output". The pair takes no option.
- `units` is the list of the units, in the order of the file. A unit has these fields:
  - `index` is the position of the unit. The primary unit has the index 0.
  - `kind` is `image`, `table`, `bintable`, `groups` or `other`. The primary unit is an `image`, or `groups` for random groups.
  - `name` is the value of `EXTNAME`, when the header has it as a string.
  - `bitpix` is the value of `BITPIX`. `axes` is the list of the axis lengths: `NAXIS1` is first.
  - `dataBytes` is the byte count of the data, with no padding.
  - `cards` is the list of the cards before `END`. A card has `keyword`, and `value` and `comment` when the card has them.
- The value of a card is a string, a number or a boolean.
- A unit of the kind `table` or `bintable` can have the field `columns`. The field is optional, so the version of the schema stays.
  - `columns` is the list of the columns, in the order of the file. A column has `format`, the value of `TFORMn`.
  - A column has `name` when the header has `TTYPEn`, and `unit` when the header has `TUNITn`.
  - A table whose keywords have a fault has no `columns`. The output then has one warning with the fault.
  - A tile-compressed image has no `columns`.
- The reader reads no data value for this output. The size checks of the data units apply.

#### FITS check

- `check` reads the file with the same reader as the `json` output. It reads the headers and checks the size of each data unit. It reads no pixel.
- The reader stops at its first fault, so one call gives one fault. A warning of the reader is a `W_STAGE` diagnostic.
- The check also reads the table keywords of each unit of the kind `table` or `bintable`. The first fault is the fault of the check.
  - The check reads the tile descriptors of a compressed image with ZNAXIS. The check does not inflate data.
- The check does not find a fault of an option, for example an `hdu` or a column name. It reads no value of a table.

#### FITS image

- The pairs `fits` to `png`, `webp` and `jpeg` draw one image of two axes as a grey image of 8 bits.
- One pixel of the file is one pixel of the image. `NAXIS1` is the width and `NAXIS2` is the height.
- Row 1 of a FITS image is the bottom row. The writer turns the rows, so that row 1 is the last row of the PNG.
- Options:
  - `hdu` is the index of the unit, from 0 to 999. The default is the first unit that holds an image of two or three axes with no axis of length 0.
  - `plane` is the plane of a cube, from 1 to `NAXIS3`. The default is 1. A cube with more than one plane and no `plane` gives one warning.
  - `stretch` is `linear`, `log`, `sqrt` or `asinh`. The default is `linear`.
  - `min` and `max` are the pixel values that draw black and white.
  - `percentile` is a number above 50 and not more than 100. The default is 99.5.
- A unit of `hdu` that is not an image of two or three axes rejects with `E_INPUT`. A file with no such unit rejects with `E_INPUT`.
- A `plane` with an image of two axes rejects with `E_INPUT`. A `plane` above `NAXIS3` rejects with `E_INPUT`.
- A binary table with `ZIMAGE` true holds a tile-compressed image. An image render reads its tile data as follows.
  - The rules follow FITS 4.0, sections 7.3.5, 10.1, 10.2 and 10.4 and appendix I.
    `ZNAXIS` is 2 or 3. The lengths are `ZNAXISn`. The tile lengths are `ZTILEn`.
    The default tile is one row. Axis 1 changes first. An edge tile can have fewer pixels.
  - The reader checks the count and offset of each P or Q descriptor of `COMPRESSED_DATA` and `GZIP_COMPRESSED_DATA`.
    The heap starts at `THEAP` or the end of the fixed rows.
    The second column supplies a raw Gzip tile when the first descriptor is zero.
    The JSON output keeps the table header and all cards. The JSON writer does not unpack tiles.
  - The methods are `GZIP_1`, `GZIP_2` (one plane per byte) and `RICE_1`.
    Other methods, including `HCOMPRESS_1` and `PLIO_1`, give `E_UNSUPPORTED` with the method name.
    The output of inflation has an exact byte limit. A tile has at most 16 MiB of decoded data.
    The limit of rows is 1000000. The image allocation and the tile work share the memory limit.
  - Rice uses `BLOCKSIZE` 16 or 32 (default 32) and `BYTEPIX` 1, 2 or 4 (default 4).
    Table 37 of the standard gives the parameters. The table does not specify the packet bits.
    The starting sample, folded differences, block codes and padding follow test vectors from CFITSIO.
    The reader does not support Rice with 8-byte integers.
  - For negative `ZBITPIX`, a quantized tile uses 32-bit integers with `ZSCALE` and `ZZERO`.
    A `ZBLANK` column takes precedence over the keyword. The default `ZQUANTIZ` is `NO_DITHER`.
    Both `SUBTRACTIVE_DITHER_1` and `SUBTRACTIVE_DITHER_2` use `ZDITHER0` and the random numbers of appendix I.
    The second method keeps exact zero. A blank advances the sequence too.
- A file with such a table and no image that the stage draws rejects the same way, when the request has no `hdu`.
- The limits. Without `max`, the upper limit is the percentile `percentile` of the finite pixel values. Without `min`, the lower limit is the percentile 100 minus `percentile`.
  - The percentile uses a sorted copy of the values. The rank is the percentile divided by 100, times the count less 1. A rank between two values interpolates linearly.
  - The default of 99.5 keeps the bright 0.5 percent of the pixels from setting the scale. Those pixels draw white, so detail inside a bright star is lost.
  - The pixels below the lower limit draw black. To see each value, set `percentile` to 100.
  - `min` and `max` together need no percentile. A lower limit that is not less than the upper limit rejects with `E_INPUT` when an option gave one of them.
  - When the two limits of the percentiles are equal, each pixel with a value draws black, and the render gives one warning.
- The stretch. The limits map a value to `t` from 0 to 1: the value less the lower limit, divided by the range. A `t` outside 0 to 1 is clamped.
  - `linear` gives `t`. `sqrt` gives the square root of `t`.
  - `log` gives `log10(1 + 1000 t)` divided by `log10(1001)`.
  - `asinh` gives `asinh(10 t)` divided by `asinh(10)`.
  - The grey level is the result times 255, rounded to the nearest integer.
- A pixel with no value draws black: a NaN, an infinite value or a `BLANK` pixel. The render gives one warning with their count.
- A value that is not finite after the scaling of `BSCALE` and `BZERO` is also a pixel with no value.
- Limits. Each limit rejects before an array of pixels exists:
  - An image of more than 67108864 pixels rejects with `E_LIMIT`. A side of more than 65535 pixels rejects with `E_LIMIT`.
  - The work memory is 18 bytes for each pixel: the values, their sorted copy, the grey pixels and the rows of the PNG. More than `maxMemoryMb` megabytes rejects with `E_LIMIT`.
- The PNG writer is `src/fits/png.ts`. It writes the signature and the chunks `IHDR`, `IDAT` and `IEND`, each with its CRC-32.
  - The image has the colour type 0 (grey) and 8 bits for each pixel. Each row has the filter type 0.
  - The `IDAT` data is the zlib stream of `deflateSync` of `node:zlib`. Node and Bun both provide the module. A test runs the writer in each runtime.
- `webp` and `jpeg` go through the browser stage. The backend puts the PNG as a `data:` image into an SVG, and the engine page of "WebP and JPEG output" shows it.
  - The SVG goes through the SVG sanitiser. The policy of the page permits a `data:` image and no other resource.
  - The two pairs take each option of the `png` pair, and `quality`. They take no `scale`: one pixel of the file is one pixel of the image in each format.
  - The limits of "WebP and JPEG output" apply. Thus a `webp` side of more than 16383 pixels rejects with `E_LIMIT`.
- The `png` pair of an image starts no browser and makes no network request.

#### FITS table

- A table is an extension unit with `XTENSION` of `BINTABLE` (a binary table) or `TABLE` (an ASCII table).
- The pairs `fits` to `svg`, `pdf` and `html` draw one table as a figure of the plot stage. The pairs `png`, `webp` and `jpeg` draw an image or a table.
- The selection of the content:
  - The option `hdu` names the unit, from 0. The kind of that unit decides the content.
  - A table unit with `png`, `webp` or `jpeg` draws as a figure.
  - An image unit with `svg`, `pdf` or `html` rejects with `E_INPUT`. The message says that the unit is an image.
  - Without `hdu`, the pairs `svg`, `pdf` and `html` use the first table unit. A file with no table rejects with `E_INPUT`.
  - Without `hdu`, the pairs `png`, `webp` and `jpeg` use the first image, as before. A file with no image and with a table draws the first table.
  - A tile-compressed image is not a table for this selection. A figure format needs a table.
- The options of a table are `hdu`, `x`, `y`, `type` and `title`, with the rules of the `csv` input. A table has no option `header`.
  - `x` and `y` name a column by its `TTYPEn` value, or by its number from 1. `y` is one CSV record of names.
  - Without `y`, the figure shows each column that the stage can draw and that is not the `x` column.
  - `webp` and `jpeg` of a table take `quality`. No `fits` pair takes `scale`, so the option table of an image stays.
  - An option of the other kind rejects with `E_INPUT`: for example `stretch` with a table, or `x` with an image.
  - The check of each option value comes before the read of the file.
- The table keywords. Each fault rejects with `E_INPUT`, and the message names the unit and the keyword:
  - `BITPIX` is 8, `NAXIS` is 2 and `GCOUNT` is 1. `PCOUNT` of an ASCII table is 0.
  - `TFIELDS` is an integer from 0 to 999. `NAXIS1` is the byte count of a row and `NAXIS2` is the row count.
  - `TFORMn` of a binary table is `rT`: an optional repeat count `r` of 1 by default, and one type letter.
    - The letters are `L`, `X`, `B`, `I`, `J`, `K`, `A`, `E`, `D`, `C`, `M`, `P` and `Q`. Text after the letter is permitted for `A`, `P` and `Q` only.
    - The byte counts of one element are 1, 1, 1, 2, 4, 8, 1, 4, 8, 8, 16, 8 and 16. A field of `X` has one byte for each 8 bits.
    - The repeat count of `P` and `Q` is 0 or 1. The sum of the field widths must be `NAXIS1`.
  - `TFORMn` of an ASCII table is `Aw`, `Iw`, `Fw.d`, `Ew.d` or `Dw.d`. `TBCOLn` is the first character of the field, from 1.
    - Each field must end in the row: `TBCOLn` plus `w` less 1 is not more than `NAXIS1`.
  - `TSCALn` is a number that is not 0. `TZEROn` is a number. `TTYPEn` and `TUNITn` are strings.
  - `TNULLn` of a binary table is an integer. `TNULLn` of an ASCII table is a string.
- The column types that a figure can show:
  - Binary table: the integers `B`, `I`, `J` and `K`, with the repeat count 1. `B` has no sign. Each other integer has a sign.
  - Binary table: the floating point numbers `E` and `D`, with the repeat count 1.
  - ASCII table: `I`, `F`, `E` and `D`.
  - A selected column of another type, or with another repeat count, rejects with `E_INPUT`. The message names the column and its format.
  - A selected column of the type `P` or `Q` rejects with `E_UNSUPPORTED`. The engine does not read the heap.
  - A `K` column with a stored value that is not a safe integer rejects with `E_UNSUPPORTED`. The message names the column.
- The values. All binary values are big-endian.
  - The physical value is `TZEROn` plus `TSCALn` times the stored value.
  - A field of an ASCII table is a decimal number with blanks before it or after it. An exponent has the letter `E` or `D`.
    - A field of `F`, `E` or `D` with no decimal point has an implied point: the last `d` digits are the fraction.
    - A field that is not such a number rejects with `E_INPUT`. The message names the row and the column.
  - A missing value is: a stored integer equal to `TNULLn`, a NaN, a blank ASCII field, or an ASCII field equal to `TNULLn`.
  - A value that is not finite after the scaling is also a missing value.
- The figure:
  - Each `y` column gives one trace with the column name. A column with no `TTYPEn` has the name `column N`.
  - Without `x`, the horizontal value is the row number from 1.
  - An axis title is the column name, with the `TUNITn` value in parentheses when the header has it. The vertical axis has a title when the figure has one trace.
  - A point with a missing `x` or `y` value is dropped from its trace. The figure gets one warning with the count of the dropped points.
  - A bar figure drops the row from each trace, so that the bars stay in groups.
  - A trace with no point left rejects with `E_INPUT`. A table with no row rejects with `E_INPUT`.
- Limits. Each limit rejects before an array of values exists:
  - The reader of the units checks the data size against the byte length of the file.
  - A table of more than 100000 rows rejects with `E_LIMIT`. The number is the row limit of the `csv` input.
  - More than 1000000 points in the selected `y` columns rejects with `E_LIMIT`. A bar figure of more than 5000 bars rejects with `E_LIMIT`.
- The backend gives the figure to the plot backends as the JSON text of a `plot` source. So each rule of the plot stage applies to the figure.
- A `png` of a table uses the raster stage. A `webp`, a `jpeg` and a `pdf` of a table use the browser stage, as the plot pairs do.
- The owner can change these decisions: the default of `y`, the point limit, the rule for a bar figure, and no `scale` for a table.
### Molecules and crystals: XYZ, PDB and CIF

The input types `xyz`, `pdb` and `cif` take atom positions in three dimensions as text. The mesh stage draws the atoms as spheres and the bonds as cylinders. The code is in `src/molecule`, and the stage adds no dependency.

#### Molecule decisions

The owner can change each of these decisions.

- Pairs: each of the three types goes to `html`, `png`, `webp`, `jpeg`, `glb` and `json`. The sum is 18 pairs.
- Out of scope: the third-angle drawing (`svg`, `pdf`), `stl`, `dxf`, `3mf`, `usda` and `usdz` of a molecule. A drawing of a hidden-line view of many spheres is slow and hard to read.
- Out of scope: the ribbons of a protein, a surface, a trajectory of many frames, mmCIF and the symmetry operations of a space group.
- The unit of each coordinate is the angstrom. The readers convert no unit.
- The engine computes the bonds from the distances of the atoms. A computed bond is a guess, and the README says so.
- The engine does not apply the symmetry operations of a CIF file. The drawing shows only the atoms that the file lists.
- The readers share one atom model: the element, the position, an optional label and an optional residue name.
- The `html`, `png`, `webp`, `jpeg` and `glb` outputs use the backends of the mesh stage. The viewer page and the `glb` writer are those of an STL file.
- The title of the source is the name of the mesh in the `glb`. The `glb` writer writes the name as a JSON string. The title of the viewer page is the fixed text of the mesh stage.

#### The element table

- One file, `src/molecule/elements.ts`, holds the table. A row has the atomic number, the symbol, the covalent radius, the display radius and the colour.
- The table holds the elements from hydrogen to xenon and 18 heavier elements.
- The heavier elements are Cs, Ba, La, Ce, Gd, Hf, Ta, W, Re, Os, Ir, Pt, Au, Hg, Tl, Pb, Bi and U.
- The source of the numbers is common textbook values. The covalent radii are single-bond radii. The display radius is a van der Waals radius. The colours follow the CPK convention.
- A symbol is read without regard to the case of its letters. The table gives the symbol of an atomic number.
- A symbol of one to three letters that the table does not hold is an unknown element. The atom draws with a default covalent radius of 1.5, a default display radius of 2.0 and a pink colour.
- Each unknown symbol gives one warning, and the warning names the symbol.

#### XYZ source

- Line 1 holds the atom count: one integer above 0. Line 2 is a comment, and the reader keeps the comment as the title.
- Each of the next lines holds one atom: the element, then x, y and z. Blanks or tabs divide the fields. The reader ignores each field after z.
- The element is a symbol or an atomic number. An atomic number with no row in the element table rejects with `E_INPUT`.
- A coordinate is a decimal number with an optional sign, fraction and exponent. Any other token, such as `nan` or `inf`, rejects with `E_INPUT`.
- A file with fewer atom lines than its count rejects with `E_INPUT` and the line. An atom line with fewer than four fields rejects too.
- The reader reads only the first frame. Text other than blank lines after the first frame gives one warning, and the reader does not read that text.

#### PDB source

- The reader reads the fixed columns of the classic PDB format. The record name is in columns 1 to 6.
- `ATOM` and `HETATM`: the serial number is in columns 7 to 11, and the atom name is in columns 13 to 16.
- The alternate location is in column 17, and the residue name is in columns 18 to 20. The x, y and z values are in columns 31 to 38, 39 to 46 and 47 to 54.
- The element is in columns 77 and 78. Text there that is not one or two letters rejects with `E_INPUT`. When these columns are blank or absent, the element comes from the atom name:
  - when column 13 is a blank or a digit, the element is the letter in column 14;
  - when column 13 is a letter and the record is `HETATM`, the element is the two letters of columns 13 and 14. This rule needs a symbol of the table;
  - in each other case, the element is the letter in column 13. Thus `CA` in an `ATOM` record is a carbon, and `HG11` is a hydrogen;
  - a name with no letter in these columns rejects with `E_INPUT`.
- The reader keeps an atom whose alternate location is blank or `A`. The reader drops each other alternate location.
- An `ATOM` or `HETATM` line shorter than 54 columns rejects with `E_INPUT` and the line. A coordinate field that is not a decimal number rejects too.
- `CONECT`: the serial number of an atom is in columns 7 to 11. Up to four bonded atoms follow in columns 12 to 16, 17 to 21, 22 to 26 and 27 to 31. A line shorter than 11 columns rejects with `E_INPUT`.
- A `CONECT` record gives explicit bonds. A serial number that names no kept atom gives one warning, and the reader ignores that bond. The reader keeps one bond for each pair of atoms.
- A serial number field that is not an integer rejects with `E_INPUT`. More than 16 explicit bonds for each atom, as a mean, reject with `E_LIMIT`.
- Two atoms with the same serial number: the first atom has the number.
- `MODEL` and `ENDMDL`: the reader reads the atoms of the first model only. The reader reads no atom after the first `ENDMDL` record. A second `MODEL` record gives one warning.
- `END` stops the reader. The first lines of `TITLE` give the title. The reader ignores each other record.
- A file with no atom rejects with `E_INPUT`.

#### CIF source

The reader has its own tokenizer for a subset of the CIF 1.1 syntax. The reader reads items of the core dictionary from one data block.

- The tokens are a `data_` block header, a tag that starts with `_`, the word `loop_` and a value. Whitespace divides the tokens. A `#` at the start of a token starts a comment to the end of the line.
- A value is a bare word, a string in single quotes, a string in double quotes or a text field. A quote closes a string only when whitespace or the end of the line follows it. A string ends on its line.
- A text field starts with `;` in the first column and ends at the next line that starts with `;`.
- A tag and a reserved word are read without regard to the case of the letters.
- A `save_` frame, `global_` and `stop_` reject with `E_UNSUPPORTED`. A tag that starts with `_atom_site.` is mmCIF and rejects with `E_UNSUPPORTED`.
- A tag with no value, a value with no tag and a loop with no tag reject with `E_INPUT` and the line.
- A loop whose value count is not a multiple of its tag count rejects with `E_INPUT` and the line.
- A string or a text field with no end rejects with `E_INPUT`. A tag or a value before the first `data_` header rejects too.
- A second `data_` header gives one warning, and the reader stops there. The name of the first block is the title.
- A tag that is in the block two times rejects with `E_INPUT`. A loop with tags and no value rejects too, and so does a second loop of atom sites.
- The values `?` and `.` as bare words tell that the file gives no value. The same text in quotes is a value.
- A number can have a standard uncertainty in parentheses, such as `5.4307(2)`. The reader drops the parentheses and their digits.
- The cell: `_cell_length_a`, `_cell_length_b`, `_cell_length_c`, `_cell_angle_alpha`, `_cell_angle_beta` and `_cell_angle_gamma`. An angle that the file does not give is 90 degrees, as in the core dictionary.
- A length that is not above 0 rejects with `E_INPUT`. An angle outside the range from 0 to 180 rejects too, and so do three angles that make no cell.
- The atoms are the rows of the loop with `_atom_site_label` or `_atom_site_type_symbol`. The element is the letters at the start of the type symbol. With no type symbol, or with a type symbol that starts with no letter, the element is the letters at the start of the label.
- A site with no letter at the start of its type symbol and of its label rejects with `E_INPUT` and the line of its row.
- When the two letters at the start are not a symbol of the table and the first letter is, the element is the first letter.
- The position is `_atom_site_fract_x`, `_atom_site_fract_y` and `_atom_site_fract_z`, converted with the cell. A loop with no fractional position uses `_atom_site_Cartn_x`, `_atom_site_Cartn_y` and `_atom_site_Cartn_z`.
- Fractional positions with no cell length reject with `E_INPUT`. A block with no atom rejects with `E_INPUT`.
- A position that is not a number rejects with `E_INPUT` and the line of the value. A loop with Cartesian positions and a cell keeps the cell for the drawing.
- The cell matrix is the standard one. The axis a is along x, and the axis b is in the xy plane. With the cell volume V:
  - x = a u + b cos(gamma) v + c cos(beta) w;
  - y = b sin(gamma) v + c (cos(alpha) - cos(beta) cos(gamma)) / sin(gamma) w;
  - z = V / (a b sin(gamma)) w;
  - V = a b c sqrt(1 - cos²(alpha) - cos²(beta) - cos²(gamma) + 2 cos(alpha) cos(beta) cos(gamma)).
- The cosine of an angle of exactly 90 degrees is exactly 0.
- The drawing shows the unit cell as 12 thin edges, when the file gives the three cell lengths.
- Symmetry: one warning tells that the engine applies no symmetry operation. The warning comes when the space group is not `P 1`, or when its number is not 1.
- The warning also comes when a loop of symmetry operations holds an operation other than `x,y,z`.
- The tags of the space group are `_symmetry_space_group_name_H-M`, `_space_group_name_H-M_alt`, `_symmetry_Int_Tables_number` and `_space_group_IT_number`.
- The tags of the operations are `_symmetry_equiv_pos_as_xyz` and `_space_group_symop_operation_xyz`.
- The bonds of a crystal are those of the listed atoms. The engine makes no bond to an atom of the next cell.

#### Bonds

- Two atoms have a bond when their distance is under 1.2 times the sum of their covalent radii, and over 0.4.
- The search puts the atoms in a uniform grid of cells. The edge of a cell is the longest possible bond of the atoms, and not less than 2.
- The search compares an atom only with the atoms of its cell and of the 26 cells around it. Thus the time is linear in the atom count for matter of a real density.
- The search counts its comparisons. More than 1500 comparisons for each atom reject with `E_LIMIT`, so a file with all atoms at one point cannot take quadratic time.
- More than 16 computed bonds for each atom, as a mean, reject with `E_LIMIT`. This limit stops a bond list that grows faster than the atom count.
- A test counts the comparisons of a random cloud of constant density at two sizes, 8 times apart. The large size costs not more than 9 times the comparisons of the small size.
- PDB: the explicit bonds of the `CONECT` records are kept. A computed bond is kept when one of its two atoms, or each of them, has no explicit bond.
- Thus an atom of a ligand, whose bonds are all explicit, gets no computed bond to an atom of the same ligand. A residue atom with one explicit bond keeps its computed bonds.
- The bond list holds the explicit bonds first, then the computed bonds.

#### The molecule mesh

- The options are `style`, `hydrogens` and `water`. `style` is `ball-stick`, `spacefill` or `stick`. `hydrogens` is `true` by default. `water` is `false` by default, and only `pdb` takes it.
- `hydrogens` `false` hides each hydrogen atom and its bonds. `water` `false` hides each atom of a residue `HOH` and its bonds.
- `ball-stick`: a sphere of 0.25 times the display radius for each atom, and a cylinder of radius 0.1 for each bond.
- `spacefill`: a sphere of the display radius for each atom, and no cylinder.
- `stick`: a sphere of radius 0.15 for each atom, and a cylinder of radius 0.15 for each bond.
- A bond is two half cylinders. Each half has the colour of its atom.
- With no `style`, a source of more than 2000 shown atoms draws as `stick`, with one warning. A source of fewer atoms draws as `ball-stick`.
- The builder makes one unit sphere and one unit cylinder. It copies each of them into the output mesh with a transform for each atom and each half bond.
- The detail has four levels. The spheres have 320, 80, 20 or 8 triangles. The cylinders have 32, 16, 12 or 6 triangles and no end caps.
- The builder counts the triangles of each level from the atom count and the bond count, before it allocates the mesh.
- The builder uses the finest level whose count is not over 400000 and not over `maxCadFacets`.
- When no level meets that rule, the builder uses the coarsest level, if its count is not over `maxCadFacets`. In each other case, the render rejects with `E_LIMIT`.
- The output is one mesh. The atoms and the half bonds of one element are one colour group, with the symbol as its name. The cell edges are a grey group with the name `cell`.
- A source with no shown atom rejects with `E_INPUT`.

#### Molecule limits and rejections

A source over a limit rejects with `E_LIMIT`, and the error has the line:

- the atoms of a source: 100000. The XYZ reader checks the count of line 1 before it reads an atom;
- the characters of one line: 1024;
- the characters of a title, of a label or of a residue name: 256. A longer text keeps its first 256 characters;
- the rows of a CIF loop: 100000. The columns of a CIF loop: 64;
- the characters of a CIF text field: 65536;
- the size of a coordinate: 100000 on each axis. This limit keeps the grid of the bond search in the range of exact integers.

The limits `maxSourceBytes`, `maxCadFacets`, `maxMemoryMb` and the time limit of the render apply as for an STL file. Each reader goes forward only and reads each line one time.

#### Molecule outputs

- The `glb` output takes the options `style` and `hydrogens`, and `water` for `pdb`. The `html` output takes the same options.
- The `png`, `webp` and `jpeg` outputs take the same options and the options of the picture of an STL file.
- The `json` output gives the `molecule` schema of section "Structure output". The output takes no option, and it holds each atom of the source.
- The `json` output builds no mesh. Its bond list is that of all atoms.
- The call `check` runs the reader only. It builds no mesh and computes no bond. It gives the fault of the reader with its line, and the warnings of the reader.

### OBJ and 3MF

The input types `obj` and `3mf` read a mesh file, as `stl` and `glb` do. Each reader gives the mesh form of the STEP reader.

- The source of `obj` is text. The source of `3mf` is the file bytes. A source of the other kind rejects with `E_INPUT`.
- Pairs: each of the two types goes to `html`, `png`, `webp`, `jpeg`, `glb`, `stl`, `usda`, `usdz`, `dxf`, `svg` and `pdf`. A `3mf` file does not go to `3mf`.
- The options and the rules of each output are those of an `stl` source. A check of either type gives the diagnostic `I_NO_CHECK`.
- Limits: the file size (`maxSourceBytes`), the triangle count (`maxCadFacets`), the time of the render (`timeoutMs`) and the limits below.
- A triangle count over `maxCadFacets` rejects with `E_LIMIT`. A vertex count over three times `maxCadFacets` rejects with `E_LIMIT`. Each check comes before the arrays grow.
- A coordinate that a single-precision number cannot hold rejects with `E_INPUT`. A file with no triangle rejects with `E_INPUT`.
- A warning of a reader is a warning of each output of the file.
- The readers do not repair a mesh. They read no normal, no texture and no curve.

OBJ:

- The reader reads the text line by line. A backslash at the end of a line joins the line with the next line. One statement has 65536 characters or fewer, or the reader rejects with `E_LIMIT`.
- A `#` starts a comment line. An empty line is permitted. The key words are read with regard to the case of the letters.
- `v x y z` is one vertex. The reader ignores each value after `z`: the weight and a vertex colour. A number follows the rule of an ASCII STL file.
- `f` is one face with three or more vertex references. A reference has the form `i`, `i/t`, `i//n` or `i/t/n`. The reader uses `i` only.
- An index starts at 1. A negative index counts from the last vertex that the reader has read: `-1` is that vertex.
- An index of 0 rejects with `E_INPUT` and the line. An index to a vertex that the reader has not read rejects in the same way.
- A face with more than three vertices becomes a fan of triangles from its first vertex. The fan is correct for a convex face only. The file gets one warning for all such faces.
- `o` and `g` start a new solid with the rest of the line as its name. Each solid with a face is one mesh. A name keeps its first 256 characters. A solid with no name has the name `model`.
- A mesh holds only the vertices that its faces use.
- `vt`, `vn`, `vp` and `s` are skipped with no warning.
- `mtllib` and `usemtl` are skipped. The reader reads no material file, so the model has no colour. The file gets one warning.
- `l` and `p` are skipped: the reader reads no line and no point. The file gets one warning.
- The statements of free-form geometry and of display are skipped, and the file gets one warning. Examples are `curv`, `surf`, `cstype`, `mg` and `lod`.
- Any other first word rejects with `E_INPUT` and the line.

The ZIP reader:

- A 3MF file is a ZIP archive. The ZIP reader is a module of the mesh stage (`src/mesh/unzip.ts`). The ZIP writer does not change.
- The input type `usdz` uses the same ZIP reader with the same rules. The part "USD packages" of section "USD input" adds the rules of a package.
- The reader searches the end record from the end of the file, in the last 65557 bytes only. The comment of the record must end at the end of the file.
- The reader reads the central directory. It checks each offset and each size against the byte length before it reads the bytes.
- The central directory must end exactly at the end record. An archive with no entry rejects with `E_INPUT`.
- The reader inflates a part only when the 3MF reader asks for the part. A part that no one asks for costs no memory.
- An entry is stored (method 0) or deflated (method 8). Any other method rejects with `E_UNSUPPORTED`.
- A ZIP64 record, a ZIP64 field or a ZIP64 marker value rejects with `E_UNSUPPORTED`. An encrypted entry and an archive of more than one disk reject with `E_UNSUPPORTED`.
- The local header of each entry must agree with its central header: the flags, the name, the method, the CRC-32 and the two sizes. The reader checks each entry when it reads the directory, also an entry that no one asks for.
- Each entry starts at or after the end of the data of the entry before it, in the sequence of the directory. So two entries cannot use the same bytes. An entry out of sequence rejects with `E_INPUT`.
- An entry can have a data descriptor. Then the descriptor must agree with the central header, or the entry rejects with `E_INPUT`.
  - The local header of such an entry holds zeros or the values of the central header. A descriptor with or with no signature is permitted.
- The reader inflates with `inflateRawSync` of `node:zlib`. The option `maxOutputLength` is the declared size, so the output cannot be larger.
- After a part is inflated, its size and its CRC-32 must agree with the central header. A difference rejects with `E_INPUT`.
- An entry name is UTF-8 text of 1 to 512 bytes. A name with a `..` segment, a leading `/`, a backslash, a drive letter or a control character rejects with `E_INPUT`.
- Two entries with one name reject with `E_INPUT`.
- An archive has 1024 entries or fewer. The sum of the declared sizes of all entries is 1 GiB or less. Each of these limits rejects with `E_LIMIT`.
- The reader writes no file. An entry name is only a key in a table.

3MF:

- The reader reads `[Content_Types].xml`, `_rels/.rels` and one 3D model part. It reads no other part, so a texture or a thumbnail is never inflated.
- `[Content_Types].xml` and `_rels/.rels` have 1 MiB or less each. The model part has 256 MiB or less. A larger declared size rejects with `E_LIMIT` before the reader inflates the part.
- A package with no `[Content_Types].xml` rejects with `E_INPUT`.
- The model part is the target of the first relationship of the type `http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel`. A relationship with `TargetMode="External"` rejects with `E_INPUT`.
- A package with no `_rels/.rels`, or with no such relationship, has the model part `3D/3dmodel.model`. The file gets one warning for this fallback.
- The content type of the model part must be `application/vnd.ms-package.3dmanufacturing-3dmodel+xml`, or the reader rejects with `E_INPUT`.
  - The type comes from the `Override` of the part, or from the `Default` of the extension of the part. The case of the letters is not important.
- Each XML part is UTF-8 text and goes through the strict XML reader. Thus a DOCTYPE or an entity rejects. An error in the model part gives the line in that part.
- The root is `model` in the core namespace `http://schemas.microsoft.com/3dmanufacturing/core/2015/02`. Any other root rejects with `E_INPUT`.
- The attribute `unit` is `micron`, `millimeter` (the default), `centimeter`, `inch`, `foot` or `meter`. The reader converts each length to millimetres.
- A model with a `requiredextensions` value rejects with `E_UNSUPPORTED`, because the reader reads the core specification only.
- An element or an attribute of another namespace is ignored. The file gets one warning for each such namespace. Examples are the production, slice, beam lattice and materials extensions.
- A `path` attribute of the production extension on an `item` or a `component` rejects with `E_UNSUPPORTED`. Such an object is in a part that the reader does not read.
- `resources` holds each `object` with an `id`, a `type` and a `name`. The reader reads each type of object in the same way. Two objects with one `id` reject.
- An object holds one `mesh` or one `components` element. A `mesh` holds `vertices` with each `vertex` (`x`, `y`, `z`), then `triangles` with each `triangle` (`v1`, `v2`, `v3`).
- A triangle index that is not less than the vertex count of its mesh rejects with `E_INPUT` and the line.
- The reader takes each vertex and each triangle from the XML reader when the element closes. Thus the tree of the model stays small.
- `components` holds each `component` with an `objectid` and an optional `transform`. `build` holds each `item` with an `objectid` and an optional `transform`.
- A `transform` is 12 numbers: a 3 by 4 matrix in the row order of the 3MF specification. The reader applies the transforms of an item and of each component to the positions.
- A transform that mirrors a mesh also turns the order of each triangle.
- The reader walks the components with an explicit stack and a set of the open objects. A component that names an open object is a cycle and rejects with `E_INPUT`.
- A component tree deeper than `MAX_NESTING` rejects with `E_LIMIT`. A build that gives more than 65536 copies of objects rejects with `E_LIMIT`.
- The reader adds the triangles and the vertices of all copies before it allocates a mesh. A triangle sum over `maxCadFacets` rejects with `E_LIMIT`. A vertex sum over three times `maxCadFacets` rejects too.
- An object that the build does not use is checked as each other object. Its triangles count against the limit of the file.
- Each copy of a mesh object in the build is one mesh, with the name of the object, or `model`.
- Colours: `basematerials` holds each `base` with a `name` and a `displaycolor` (`#RRGGBB` or `#RRGGBBAA`). The reader ignores the alpha value.
- A triangle takes its colour from its `pid` and `p1`. A triangle with no `pid` takes the `pid` and `pindex` of its object. The name of the `base` is the name of the face group.
- A property that is not a `base` is ignored, and so is a triangle with different `p1`, `p2` and `p3`. The file gets one warning. Such a triangle keeps the colour of `p1` when `p1` is a `base`.
- A `p1` or a `pindex` that is not less than the count of its `basematerials` rejects with `E_INPUT` and the line. A `pid` with no index rejects too.
- Not read: metadata, thumbnails, textures, slices, beams and each other model part.

The owner can change these decisions. An OBJ statement that the reader does not know rejects. A 3MF model part with a wrong content type rejects. A forward reference of a component is permitted. The size limits of the ZIP reader are constants and not settings.

### Classic netCDF

The input `netcdf` takes bytes. It reads classic CDF-1, CDF-2 and CDF-5 in big-endian order. The input `cdf` reads NASA CDF, a different format. A netCDF-4 file has the HDF5 format.

- The header has lists of dimensions, global attributes and variables. CDF-2 uses 64 bits for the start of each variable. CDF-5 also uses 64 bits for sizes, counts and dimension identifiers.
- The limits are 4096 dimensions, 4096 variables, 16 dimensions per variable, 256 bytes per name, 16384 attributes and 1000000 attribute values per file.
- The reader checks all spans before it reads values. Each record holds the slabs of the record variables. A single record variable needs no padding between records.
- A value equal to the fill value, a missing value or a number that is not finite gives no point. The reader applies `scale_factor` and `add_offset` after the fill check.
- A check reads the header and checks the data spans. The `json` output uses the `dataset` schema. It gives the format, dimensions, attributes and variables without the data. Large integers in attributes use decimal text when the number type cannot hold them exactly.
- The option `variable` selects a numeric variable. The default is the first numeric variable with dimensions that is not a coordinate, then the first numeric variable with dimensions.
- A plot uses the last dimension. The option `x` selects a coordinate variable of the same length. The default is the coordinate of that dimension, then the index from 0. Axis titles use `long_name` or the name, with `units`. Time axes keep the numeric units of the file.
- A plot has at most 100000 points. The plot stage gives SVG, PDF, HTML and PNG. A variable with two or more dimensions gives an image for PNG, WEBP and JPEG.
- An image uses the last two dimensions, with the last dimension across the page. The first row is at the top. The colour map goes from blue to red. A missing value gives a black pixel. The image limits of FITS apply.
- The option `slice` is the index of a row for a plot or a plane for an image. The other dimensions give these indices in file order, from 0. The default is 0.

### CDF

The input type `cdf` reads a file of the Common Data Format (CDF) of the NASA Goddard Space Flight Center. The source is the file bytes.

#### CDF decisions

- The owner asked for the feature in issue 221, so the demand is recorded. The owner can change each decision of this list.
- The engine has its own reader in `src/cdf`. The stage adds no dependency. A gzip variable uses `gunzipSync` of `node:zlib`, which Node and Bun both provide.
- The feature has four parts. Part 1 is the record reader, the `json` output and the check. Part 2 is the value reader.
- Part 3 is the plot of a variable through the plot stage. Part 4 is the three time encodings as dates on a date axis.
- The corpus includes files that NASA CDF 3.9.2 wrote through SpacePy. They cover version 3 and its backward compatibility mode for version 2.
- The reader accepts RLE, static Huffman, adaptive Huffman and gzip for a variable or a whole file. Each stream must give the exact number of bytes of its records.
- The expanded file has a limit of 64 MiB. A conversion of version 2 records to the layout of version 3 has a limit of 128 MiB. The same record checks then apply.
- To update the leap seconds, compare the table in `src/cdf/time.ts` with the NASA CDF table and add a test at the new boundary.
- The size limit of the source stays `maxSourceBytes`. A file over the limit rejects with `E_LIMIT`, as each source does.
- The engine never follows a path or a URL in the file. The reader reads the bytes of the source only.
- A time variable gives seconds from its first value by default. This rule needs no table of leap seconds.
- The option `time: "date"` gives dates. A `CDF_TIME_TT2000` value then needs the table of leap seconds of section "CDF time".
  - The table is data that becomes old. A value after the end of the table gives one warning, and the engine uses the last entry.
- The reader rejects a multi-file CDF, sparse records and a compression outside the list. The engine writes no CDF file.

#### CDF records

The layouts below describe version 3 unless the text names version 2. Each field of a record is big-endian. An offset and a record size have 8 bytes. Each other field has 4 bytes.

- The file starts with two magic numbers of 4 bytes. The first is `CDF30001` in hexadecimal. The second is `0000FFFF`.
  - A second number of `CCCC0001` is a file with compression of the whole file. The CCR gives the size of the expanded records and the offset of the CPR.
  - A first number of `CDF26002` or `0000FFFF` is a file of version 2. Its record sizes and offsets have 4 bytes. Its names have 64 bytes.
  - Each other start rejects with `E_INPUT`.
- Each record starts with its size (8 bytes) and its type (4 bytes). The reader knows these types:

| Type | Name | Content that the reader uses |
|---|---|---|
| 1 | CDR | the offset of the GDR, the version, the release, the encoding, the flags and the increment |
| 2 | GDR | the heads of the three lists, the counts, and the sizes of the dimensions of the rVariables |
| 3, 8 | rVDR, zVDR | one variable: its data type, its last record, its index, its flags, its element count, its number, its name and its dimensions |
| 4 | ADR | one attribute: its scope, its number, its name and the heads of its two entry lists |
| 5, 9 | AgrEDR, AzEDR | one entry of an attribute: its data type, its number, its element count and its value |
| 6 | VXR | one index record: for each used entry the first record, the last record and an offset |
| 7 | VVR | the values of a row of records |
| 11 | CPR | the compression type of a variable |
| 12 | SPR | the sparse records of a variable; the reader reads its type only, and only for an offset above zero |
| 13 | CVVR | the compressed values of a row of records, with the compressed size |

- The CDR is at byte 8. Its fields after the type are: the GDR offset, the version, the release, the encoding, the flags, two spare fields and the increment.
  - Bit 0 of the flags is the majority: 1 is row majority, 0 is column majority. Bit 1 is 1 for a CDF in one file. Bit 2 is 1 for a file with a checksum.
  - A version that does not match the magic number rejects with `E_UNSUPPORTED`. A file with bit 1 at 0 is a multi-file CDF and rejects with `E_UNSUPPORTED`.
  - A file with a checksum gives one warning. The reader does not check the checksum.
- The GDR fields after the type are four offsets: the rVDR list, the zVDR list, the ADR list and the end of file.
  - Then come the count of rVariables, the count of attributes, the last rVariable record, the count of rVariable dimensions and the count of zVariables.
  - Then come the offset of the unused records and three spare fields. The dimension sizes of the rVariables start at byte 84 of the record.
- The VDR fields after the type are: the next VDR, the data type, the last record and the two ends of the index.
  - Then come the flags, the sparse records field, three spare fields, the element count, the number, the CPR or SPR offset and the blocking factor.
  - The name has 256 bytes and starts at byte 84 of the record. A zVDR then holds its dimension count and its dimension sizes.
  - Then comes one variance field for each dimension. A value of zero is a dimension with no variance. The reader does not read the pad value.
  - Bit 0 of the flags is the record variance. Bit 2 is a compressed variable.
- The ADR fields after the type are: the next ADR, the head of the AgrEDR list, the scope and the number.
  - Then come three fields that the reader skips, the head of the AzEDR list and three more such fields.
  - The name has 256 bytes and starts at byte 68 of the record.
  - A scope of 1 or 3 is a global attribute. A scope of 2 or 4 is a variable attribute.
- The AEDR fields after the type are: the next AEDR, the attribute number, the data type, the entry number and the element count.
  - The value starts at byte 56 of the record.
- The VXR fields after the type are: the next VXR, the entry count and the used entry count.
  - Then come the first records, the last records and the offsets, each as one list with the length of the entry count.
  - An offset points to a VVR, to a CVVR or to a VXR of the next level.
- The values of a VVR start at byte 12 of the record. A CVVR holds a spare field and the compressed size (8 bytes). Its data start at byte 24.
- The CPR field after the type is the compression type. The types are 0 (none), 1 (RLE), 2 (Huffman), 3 (adaptive Huffman), 5 (gzip) and 16 (Zstandard).
- A name ends at its first zero byte. The reader decodes a name and a string as UTF-8.
  - A name with no character, or with a control character, rejects with `E_INPUT`.

#### CDF data types and encodings

| Code | Name | Bytes | Value in the engine |
|---|---|---|---|
| 1, 41 | `CDF_INT1`, `CDF_BYTE` | 1 | a signed whole number |
| 2 | `CDF_INT2` | 2 | a signed whole number |
| 4 | `CDF_INT4` | 4 | a signed whole number |
| 8 | `CDF_INT8` | 8 | a signed whole number of 64 bits |
| 11 | `CDF_UINT1` | 1 | a whole number |
| 12 | `CDF_UINT2` | 2 | a whole number |
| 14 | `CDF_UINT4` | 4 | a whole number |
| 21, 44 | `CDF_REAL4`, `CDF_FLOAT` | 4 | an IEEE 754 number |
| 22, 45 | `CDF_REAL8`, `CDF_DOUBLE` | 8 | an IEEE 754 number |
| 31 | `CDF_EPOCH` | 8 | an IEEE 754 number of milliseconds |
| 32 | `CDF_EPOCH16` | 16 | two IEEE 754 numbers: seconds and picoseconds |
| 33 | `CDF_TIME_TT2000` | 8 | a signed whole number of nanoseconds, of 64 bits |
| 51, 52 | `CDF_CHAR`, `CDF_UCHAR` | 1 | one byte of a string |

- Each other code rejects with `E_INPUT`.
- The encodings 1, 2, 5, 7, 9, 11, 12 and 18 are big-endian. The encodings 4, 6, 13, 16, 17 and 19 are little-endian.
  - The encodings 3, 14, 15, 20 and 21 use the VAX number format. They reject with `E_UNSUPPORTED`. Each other code rejects with `E_INPUT`.
- The encoding applies to the values of the variables and of the attribute entries. The fields of a record are always big-endian.
- A stored whole number of 64 bits becomes a JavaScript number in a figure. A number above 2 to the power 53 can lose its last digits.

#### CDF limits and rejections

- Each offset of the file is data that the reader does not trust. The reader checks each offset and each size before it reads a byte.
  - An offset is a whole number of 64 bits. An offset below 8, or with less than 12 bytes before the end of the source, rejects with `E_INPUT`.
  - A record size below the fixed size of its type rejects with `E_INPUT`. A record that ends after the end of the source rejects too.
  - A record whose type is not the type that the pointer needs rejects with `E_INPUT`.
  - Each count and each list of a record must be in the record. So the source size is a limit of each count before an array exists.
- The reader keeps the set of the offsets that it has read. An offset that comes a second time rejects with `E_INPUT`. Thus a loop of records stops.
- The limits are constants of the reader. Each limit rejects with `E_LIMIT`:
  - 100000 records of all types in one file;
  - 4096 variables, and 4096 attributes;
  - 10 dimensions of a variable, and 8 levels of index records;
  - 65536 elements in the value of one attribute entry;
  - 16777216 bytes for the stored values of one variable that the value reader reads;
  - 100000 records of one variable in a figure, and 16 traces in a figure.
- The count of the walked variables must agree with the count of the GDR. The count of the walked attributes must agree too. A difference rejects with `E_INPUT`.
- Two variables with the same name reject with `E_INPUT`. An entry of a variable that the file does not have gives one warning.
- Each message names the record type and the offset. The reader keeps no line and no column, because the source is bytes.

#### CDF structure output

- The pair `cdf` to `json` gives the `cdf` schema of section "Structure output". The pair takes no option.
- `format` holds `version`, `release` and `increment`. `encoding` is `big-endian` or `little-endian`. `majority` is `row` or `column`.
- `attributes` is the list of the global attributes. An attribute has `name` and `entries`. An entry has `entry`, `type` and `value`.
- `variables` is the list of the variables: each rVariable, then each zVariable, in the order of the file. A variable has these fields:
  - `name`, `kind` (`r` or `z`), `number`, `type` (the name of the data type) and `elements`;
  - `dims` (the sizes of the dimensions) and `dimVarys` (one boolean for each dimension);
  - `records` (the last record plus 1) and `recordVariance`;
  - `compression`: `none`, `rle`, `huffman`, `adaptive-huffman`, `gzip`, `zstd` or `unknown`;
  - `sparse`: true for a variable with sparse records;
  - `attributes`: the entries of the variable attributes, each with `name`, `type` and `value`.
- The value of an entry of a string type is one string. The value of each other type is a list.
  - A type of 64-bit whole numbers gives a list of decimal strings, because a JSON number cannot hold each such value.
  - `CDF_EPOCH16` gives two numbers for each element: the seconds, then the picoseconds. Each other type gives a list of numbers.
  - A number that is not finite becomes the string `NaN`, `Infinity` or `-Infinity`.
- The reader reads no value of a variable for this output. It reads the index of each variable and checks each offset.
- The output lists a variable that the value reader cannot read, for example a variable with sparse records.

#### CDF check

- `check` reads the file with the same reader as the `json` output. It reads the records and the index of each variable. It reads no value of a variable.
- The reader stops at its first fault, so one call gives one fault. A warning of the reader is a `W_STAGE` diagnostic.
- The check does not find a fault of a plot option, for example a `y` that names no variable. The check does not find a fault in compressed data.

#### CDF values

- The value reader (`src/cdf/values.ts`) reads the values of one variable. It uses the index that the record reader checked.
- One record of a variable holds one value for each combination of the dimensions that have variance. A value has `elements` elements.
- A variable with no record variance holds one record. That record applies to each record number.
- The reader computes the stored size before it makes an array: the record count times the bytes of a record. A size over the limit rejects with `E_LIMIT`.
- An index entry gives a first record, a last record and an offset. The record at the offset must hold the bytes of those records.
  - A first record above the last record rejects with `E_INPUT`. A last record above the last record of the variable rejects too.
  - A record that two entries give rejects with `E_INPUT`.
- A record that no entry gives has no value. Each of its values is not a number, and the read gives one warning.
- A VVR must hold the bytes of its records. A shorter VVR rejects with `E_INPUT`.
- A CVVR holds one compressed stream. Its compressed size must be in the record.
  - The reader knows the expanded size before the call: the record count of the entry times the bytes of a record.
  - For gzip the reader gives that size to `gunzipSync` as `maxOutputLength`. Each other decoder writes into a fixed array of that size. Thus the stream cannot expand to more bytes than the limit.
  - A stream that fails, and a stream with a different expanded size, reject with `E_INPUT`.
  - A CVVR in a variable with no compression rejects with `E_INPUT`.
- A variable with an unknown compression or Zstandard rejects with `E_UNSUPPORTED`, and the message names the compression.
- A variable with sparse records rejects with `E_UNSUPPORTED`. A variable of a string type rejects with `E_INPUT`.
- The majority of the file gives the order of the values in a record. The reader gives the values in row order.
  - In column majority, the first dimension changes fastest in the file. The reader moves each value to its row position.

#### CDF plot

- The pairs `cdf` to `svg`, `png`, `webp`, `jpeg`, `pdf` and `html` draw variables through the plot stage. The mapper is `src/cdf/figure.ts`.
- The options:
  - `y` (string, 1 to 1000 characters): one or more variable names, with a comma between them. The option is necessary.
  - `x` (string): the variable of the horizontal axis. Without it, the horizontal value is the record number, from 0.
  - `time` (`seconds` or `date`, default `seconds`): the form of a time variable on the horizontal axis.
  - `title` (string, 1 to 200 characters): the title of the figure.
  - `scale`, for the `png` output only, as for the `plot` input. `scale` and `quality` for `webp` and `jpeg`.
- A file with no variable rejects with `E_INPUT`. A render with no `y` rejects with `E_INPUT`, and the message gives the first 10 names of the variables.
- A name that agrees with no variable rejects with `E_INPUT`. A name cannot hold a comma. Blanks around a name are ignored.
- A `y` variable must have a number type. A string variable and a time variable reject with `E_INPUT`.
  - A variable with one value in a record gives one trace, with the variable name as the trace name.
  - A variable with N values in a record gives N traces. The name of a trace has the index of each dimension, for example `B[2]`.
  - A value of more than one element rejects with `E_INPUT`.
- The `x` variable must have one value in a record, one element in a value, and a number type or a time type.
  - A record of `x` with no value gives no point in each trace. The figure then gives one warning with the count of these records.
  - The fill value rule of the next item applies to an `x` variable of a number type.
  - Each `y` variable must have the record count of the `x` variable. A different count rejects with `E_INPUT`.
- A value that is not finite gives no point. A value that is equal to the first value of the `FILLVAL` attribute of its variable gives no point.
  - The figure then gives one warning for each variable, with the count of these values. The count has no record that `x` dropped.
  - A fill value of 8 bytes applies to a variable of 4 bytes: the engine compares the two numbers as numbers of 4 bytes.
  - A trace with no point rejects with `E_INPUT`.
- The `x` variable name is the title of the horizontal axis. With one `y` variable, its name is the title of the vertical axis.
  - A time variable in seconds adds the text `, seconds from the first value` to the title. A time variable as dates adds ` (UTC)`.
- The warnings of the record reader come first, then the warnings of the value reader, then the warnings of the mapper.
- A file text reaches the SVG only as a variable name. The plotter escapes each name with `escapeXml`, and the SVG goes through the sanitiser.

#### CDF time

- `CDF_EPOCH` counts milliseconds from the year 0, 1 January, 00:00. `CDF_EPOCH16` counts seconds from the same start, and picoseconds in the second.
- `CDF_TIME_TT2000` counts nanoseconds of Terrestrial Time from 1 January 2000, 12:00. Its count includes each leap second.
- A time value has no value in these cases, and its point is dropped:
  - a `CDF_EPOCH` or `CDF_EPOCH16` value that is not finite, before the year 1, or after the year 9999;
  - a `CDF_EPOCH16` value whose picoseconds are below zero, or are one second or more;
  - a record that the file does not store;
  - a `CDF_TIME_TT2000` value below -9223372036854775800. The fill value and the pad value of the library are in that range.
- With `time: "seconds"`, the horizontal value is the time minus the first time that has a value, in seconds.
  - For `CDF_TIME_TT2000`, the engine subtracts the whole numbers of 64 bits. The result is the true count of seconds.
  - For the two epoch types, the result has no leap second, because these types do not count a leap second.
- With `time: "date"`, the horizontal value is a count of milliseconds from 1 January 1970, 00:00 UTC, and the axis has the type `date`.
  - A `CDF_EPOCH` value minus 62167219200000 is that count. The engine reads the two epoch types as UTC.
  - A `CDF_TIME_TT2000` value becomes UTC in this way: the count, minus 32.184 seconds, minus the difference of TAI and UTC.
  - The table of the difference has 28 entries, from 10 seconds on 1 January 1972 to 37 seconds on 1 January 2017.
  - A value in a leap second shows as the last millisecond before the new day, because a date of JavaScript has no leap second.
  - A value before 1972 uses 10 seconds and gives one warning.
  - The author knows of no leap second from 2017 to 30 June 2026. This knowledge is not verified against the bulletins of the IERS.
  - A value after 30 June 2026 uses 37 seconds and gives one warning. The warning says that the table can be old.
- With `time: "date"`, the render needs an `x` variable of a time type. Each other case rejects with `E_INPUT`.
- An `x` variable with no time that has a value rejects with `E_INPUT`.
- The values of the `y` variables are never times.

### HTML

The Markdown converter counts the HTML elements `title`, `style` and `script` that it ignores. One warning for each kind gives the count. The converter runs no script.

- HTML to PNG and HTML to PDF use the browser stage, with the network block of that stage.
- HTML to PNG takes the options `width`, `height` and `scale`, and the option `selector`. The option `selector` is a CSS selector of 1 to 512 characters. The PNG then shows the box of the first element that matches the selector, at the device scale `scale`, and not the page.
  - `width` and `height` are whole numbers from 1 to 16384. `scale` is a number above 0 and not more than 8. `width` times `scale` and `height` times `scale`, each rounded, must be at least 1, so that the png has a pixel. A value outside these ranges rejects with `E_INPUT` before the browser starts, and the message names the option.
  - The selector goes to the page as the argument of a function call. The engine never writes it into script text.
  - A selector with no match rejects with `E_INPUT`. A selector that is not CSS rejects with `E_INPUT`. An element with no size rejects with `E_INPUT`. An element that starts left of or above the page rejects with `E_INPUT`. Each message names the selector.
  - More than one match gives a warning, and the PNG shows the first match.
  - A side of the box over 16384 CSS pixels, or a box over 67108864 device pixels at the scale, rejects with `E_LIMIT`. The engine checks the box before the capture.
  - HTML to PDF takes no option.
- HTML to Markdown:
  - `parse5` parses the document. The option `browser: true` first loads the page in the browser stage. The converter then reads the DOM after the page scripts run.
  - The output is GitHub Flavored Markdown: headings, lists, task lists, tables, fenced code with its language, footnotes, links and images.
  - A Markdown reader must read the output as the converter means it. A reader in the CommonMark mode or in the GFM mode must find no link and no image that the rules below refuse. The reader must find no HTML element and no event attribute. A test reads the output with `marked` in the CommonMark mode, the GFM mode and the GFM mode with line breaks. The test reads the HTML of `marked` with `parse5`. The test reads the pages of the test cases and a generated set of pages.
  - A block with a `data-scieng-source` attribute becomes a fenced block of its source. The fence language is the block type, for example ` ```mermaid ` or ` ```tikz `. The round trip of a scieng page is exact.
  - The fence language of a code block comes from a `language-X` class of its `code` element. The converter keeps a language only when it holds only letters, digits, `_`, `+`, `.`, `#` and `-`. A backtick in the info string breaks a fence. For any other language, the fence has no language, and the converter gives no warning.
  - Math with a MathML `annotation` of type `application/x-tex` becomes `$…$` or `$$…$$`. A reader with no math reads the TeX as Markdown. So the converter writes the TeX as follows. TeX ignores a space in math.
    - The TeX is on one line, with no TeX comment.
    - A TeX with a backtick becomes an escaped text with its markers. In the text of a link, a TeX with an escaped bracket becomes an escaped text with its markers too.
    - A bracket with no partner in the formula becomes `\lbrack` or `\rbrack`. TeX reads them as the same bracket.
    - A space goes after each `<`, in `](` and after a `!` before a bracket. A space also goes after the colon of an `http`, `https`, `ftp` or `xmpp` URL and before the dot after `www`. A `~` with no backslash before it gets a space at each side.
    - In a table cell, each `|` of the TeX after an even count of backslashes gets a backslash, as in inline code.
  - Other rendered math keeps its text, as an escaped text.
  - Inline code: no code span holds a backtick. Each backtick of the code is an escaped backtick between two code spans. No code span holds a `[` that comes after a backslash or a `]` and before a `^`. Each such bracket of the code is an escaped bracket between two code spans. A code span that ends with a backslash, or that starts and ends with a space, gets a space at each edge. A zero width space (`&#8203;`) goes between two code spans that touch. A line end in the code becomes a space. In a table cell, each `|` after an even count of backslashes gets a backslash.
  - Each footnote label of the output starts with `^`. Some readers find the footnote references of a text before its code spans. Such a reader can read the text from a `[` before a code span up to the `]` after `\[^label` or `][^label` as one reference. The reader then does not see the start of the code span. The bracket rule of inline code prevents this.
  - Each carriage return of a code block becomes a line feed.
  - In a text, the converter escapes the colon of an `http`, `https` or `ftp` URL and the dot after `www`. A GFM reader also links `xmpp:` with an e-mail address. Some readers find that link in the decoded text, so a backslash does not stop it. A zero width space (`&#8203;`) thus goes before the colon of `xmpp:` in a text. So a GFM reader makes no link of a URL in a text, other than an e-mail address.
  - An element can cut a URL start or a character reference into two runs of text. Examples are a comment, an empty element and a span. When the converter joins two runs, it escapes each such sequence that the join makes, as in one text. The sequences are an `http`, `https` or `ftp` URL start, `xmpp:`, `www.` and a character reference. For `xmpp:`, a zero width space goes at the join.
  - An inline SVG becomes an asset file and an image link. The converter writes the SVG as XML: each text and each attribute value is escaped, and each comment goes.
  - The converter writes the namespace declarations itself, because an HTML parser ignores them in the source.
  - The asset goes through `sanitizeSvg`. Each warning of the sanitiser comes out with the name of the asset. An SVG that the sanitiser rejects gives no asset and a warning.
  - A link keeps its URL only when the URL is a fragment, a relative path, or an `http`, `https` or `mailto` URL. Each other link becomes its text, with a warning.
  - An image keeps its URL only when the URL is a fragment, a relative path, an `http` or `https` URL, or an image data URL. The image data URLs are `data:image/png`, `jpeg`, `gif` and `webp`. Each other image becomes its alt text, with a warning.
  - The check reads the scheme of a URL as a browser does: with no ASCII whitespace and no control character, in lower case. The link rule of the SVG output and of the Markdown output is one function, `linkUrlAllowed` in `src/svg/safe.ts`. The image rule of the Markdown output is the function `imageUrlAllowed` in the same file. The image rule allows a fragment, a relative path, an `http` or `https` URL, or a PNG, JPEG, GIF or WebP data URL.
  - Each of the two warnings comes once for a page.
  - The check reads the URL as `parse5` gives it. The converter writes each backslash of the URL as `\\` and each `&` as `&amp;`. It percent-encodes each control character, each white space character, `<` and `>`, for example a tab as `%09`. A paren, a bracket, a backtick and a `~` get a backslash. The colon of an `http`, `https`, `ftp` or `xmpp` URL and the dot after `www` get a backslash too. A destination has no angle brackets, and an empty destination is `<>`. In a table cell, each `|` of a destination gets a backslash. So a CommonMark reader decodes the URL that the check read.
  - In the text of a link and in an alt text, each bracket is a character reference (`&#91;` or `&#93;`). Each `"` of an alt text is `&quot;`. A link in the text of a link becomes its text, with no warning.
  - The converter escapes the label of a footnote, and the label is on one line. A `(` or a `:` directly after a `]` of the output gets a backslash. A `[` directly after a `]` with no backslash gets a space before it. A `!` directly before a `[` gets a backslash. So a footnote reference and the text next to it cannot make a link, an image or a definition.
  - A reader with no footnotes reads a footnote definition `[^label]: text` as a link reference definition. The converter reads the first word of the footnote text as a destination in two ways. The link rule must allow the URL of each way:
    - The first way is as a CommonMark reader reads a destination. The converter decodes each escape and each character reference.
    - The second way is as a browser reads the `href` of some readers. Such a reader removes each escape and keeps each character reference. The browser then decodes each reference. A numeric reference with no `;` is also a reference. A named reference other than `&amp;` and `&quot;` refuses the word.
    - When the link rule refuses a URL, the `:` gets a backslash, so the line is not a definition. The converter then gives a warning.
  - The option `downloadImages: true` saves each image as an asset, and the image link names the asset. The download follows the network rules of the configuration. The scheme of a `data:` URL has no case, so `DATA:` is the same scheme. A `data:` URL must have an `image/*` type, as a download must. The engine does not save a data URL of another type, and it gives a warning. The image then keeps its URL, and the image rule above applies.
  - An SVG image (`image/svg+xml`) from a data URL or from a download goes through `sanitizeSvg` before the engine saves it, as an inline SVG does. Each warning of the sanitiser comes out with the name of the asset. The engine does not save an SVG that the sanitiser rejects. The engine also does not save an SVG that is not UTF-8 text. The image then keeps its URL, and the converter gives a warning.
  - A remote download uses http or https only. An image with another URL gives a warning and no download, and the image rule above then applies. The engine follows a maximum of three redirects. Each hop must resolve to public addresses only: the engine refuses loopback, private, link-local and unspecified addresses. The reply must have an `image/*` type. The download must be in the limits `imageTimeoutMs` and `maxImageBytes`. A refused download keeps the URL of the image and gives a warning.
  - Invariant I5: the fetcher refuses each address that is not public. One table, `src/html/address.ts`, holds the blocked ranges. It covers the IANA special-purpose registries of IPv4 and IPv6, multicast, the reserved range 240/4 and the limited broadcast address. It also covers the NAT64 prefixes 64:ff9b::/96 and 64:ff9b:1::/48, the IPv4-compatible range ::/96, Teredo (in 2001::/23), unique-local, link-local, site-local and the documentation ranges. For an IPv4-mapped address (::ffff:0:0/96) and a 6to4 address (2002::/16), the IPv4 address in it decides.
  - The fetcher checks the address that the connection uses. A host name is resolved once, by the lookup of the connection, and the connection uses an address that passed the check. An IP address is checked before the request. The check applies to each redirect hop.
  - The lookup is inside the time limit `imageTimeoutMs` of the download. A lookup that does not answer ends with the limit, and the image gives a warning.
  - The remote images of one page download at most 4 at a time. A stalled host costs its own image the limit, not the whole render. The asset names keep the document order. A failed image keeps its URL and gives a warning.

### Markdown documents

The [MDZ design](mdz.md) gives the archive input and output, the static page rules and the limits for local assets.

The `markdown` input is one Markdown document with diagram blocks. One call renders the text and each diagram. The outputs are `html` and `pdf`.

Decisions of this increment (issue 201). The owner can change each one:

- The engine has its own Markdown reader. The reader adds no dependency.
- The reader takes a stated subset of CommonMark, not all of CommonMark.
- A fenced block with the language `dot`, `mermaid`, `math`, `sysml`, `plot` or `wavedrom` is a diagram block. A diagram block becomes an inline SVG.
- A diagram block that fails becomes an error box and a warning. The option `strict: true` makes the failure a rejection.

#### The Markdown subset

- A heading: 1 to 6 `#` characters, then a space, then the text. A closing sequence of `#` characters is removed. Each heading gets an `id` from its text, so that a fragment link can point to it.
- A paragraph: the lines up to a blank line or the start of another block. A line that ends with two spaces or a backslash gives a line break.
- Emphasis with `*` or `_`, strong text with `**` or `__`, and both with `***`. A marker with no closing marker is text. The rule is a subset of the CommonMark rule.
- Inline code between two runs of backticks of the same length.
- A fenced code block: a fence of 3 or more backticks or tildes, with an optional info string. The first word of the info string is the language. A fence with no closing fence runs to the end of its container.
- A block quote: each line starts with `>`. A block quote holds blocks. A line with no `>` ends the quote.
- An unordered list (`-`, `*` or `+`) and an ordered list (a number, then `.` or `)`). An ordered list keeps its start number.
- A list item holds text and one nested list. An item with an indent of 2 or more spaces is in the nested list. A deeper item stays in the nested list.
- A link `[text](url)`. The reader keeps the text and the URL.
- A thematic break: 3 or more `*`, `-` or `_` characters on one line.
- A pipe table: a header row, a delimiter row and the body rows. The delimiter row sets the alignment of each column. A blank line ends the table.
- A backslash before an ASCII punctuation character makes that character text.

These constructs are outside the subset. Each one is shown as text: setext headings, indented code blocks, link reference definitions, autolinks, link titles and character references.

#### Links, images and raw HTML

- A link becomes a hyperlink only when its URL starts with `http://`, `https://`, `mailto:` or `#`. Any other link becomes its text, with a warning.
- The engine loads no image. An image `![alt](url)` becomes its alt text, with a warning.
- Raw HTML in the source is text. The builder escapes each `<`, `>`, `&` and quote character, so the page shows the tag and never runs it.

#### Diagram blocks

- The language of the fence selects the stage. The comparison ignores the case of the letters.
- A `mermaid` block takes the class, state and sequence diagrams only. Any other Mermaid type needs the browser stage, so that block fails with `E_UNSUPPORTED`.
- The builder calls the SVG function of each stage directly, inside the one worker of the render. The builder starts no nested worker. Each block renders with the default options of its pair.
- Each SVG goes through `sanitizeSvg` again before the page holds it. The builder removes the XML declaration and the DOCTYPE.
- The sanitiser removes a `data-latex` attribute of a math SVG when its value has a backslash. The document gives no warning for that attribute.
- The builder removes each comment of an SVG and writes each CDATA section as escaped text. An HTML parser reads the page, and it ends those constructs at other places than an XML parser.
- The builder adds a prefix to each `id` of an SVG and to each reference to that `id`. Two diagrams of one page thus cannot share an `id`. The references are `href`, `xlink:href`, `url(#…)`, `aria-labelledby` and `aria-describedby`.
- Each diagram is in a `div` with `data-scieng-type` and `data-scieng-source`. The HTML to Markdown converter thus gives the fenced block again. An error box has the same attributes.
- A fenced block with any other language is a normal code block.
- The call `check` has no check for a `markdown` source. The call gives one `I_NO_CHECK` diagnostic.
- A block fails when its stage rejects with `E_INPUT`, `E_UNSUPPORTED` or `E_LIMIT`. The page then shows an error box with the language, the line, the code and the message. The result has a warning with the same facts.
- With `strict: true`, the first block that fails rejects the render. The error has the code of the block error. The `line` of the error is the line of the opening fence in the document. The message starts with that line.
- Any other error of a block rejects the render, with or without `strict`. Examples are `E_INTERNAL` and `E_STAGE_MISSING`.

#### The page

- The `html` output is one self-contained file. The file holds each diagram as inline SVG and one inline `style` element.
- The file holds no script and no remote reference. A `meta` element gives the Content-Security-Policy of the engine pages: `default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:`.
- The title of the page is the text of the first heading, or `document`.
- The `pdf` output prints the same page in the browser stage. The client also sends the policy as a response header. The network block of the browser stage applies.
- Both pairs take one option, `strict`, a boolean.

#### Limits

- The source obeys `maxSourceBytes`, as each input type does.
- The whole document renders in one worker. The limits `timeoutMs` and `maxMemoryMb` of the call apply to the sum of all blocks.
- A document holds 64 diagram blocks or fewer (`MAX_DIAGRAM_BLOCKS`). One more block rejects with `E_LIMIT` and the line of that block. The reader counts the blocks before the first block renders.
- The page holds 33554432 bytes or fewer (`MAX_DOCUMENT_BYTES`). A larger page rejects with `E_LIMIT`. The builder checks the sum after each block.
- The result holds 100 warnings or fewer (`MAX_DOCUMENT_WARNINGS`). One last warning gives the number of the warnings that are not shown.
- Block quotes nest to `MAX_NESTING` levels (invariant I3). The emphasis markers nest to a fixed depth, because a marker cannot open inside a span of the same marker.
- The reader scans each inline text in linear time (invariant I4). Each search for a closing marker moves forward only, and a cursor for each marker keeps the last answer.
- The limits are constants in this increment. Configuration keys for them are left for later.

### Jupyter notebooks

The `ipynb` input is one Jupyter notebook of format 4. The engine shows the notebook as the file holds it. The outputs are `html`, `pdf` and `md`.

Decisions of this increment (issue 230). The owner can change each one:

- The engine never runs the code of a cell. A stored output is data from outside.
- The engine never puts HTML or script of a notebook into the page. The page shows each text of the notebook as escaped text.
- The reader is a reader of the engine (`src/ipynb/reader.ts`), with no dependency. The reader uses `JSON.parse` after a scan of the nesting.
- A Markdown cell goes through the Markdown reader of section "Markdown documents". The subset, the link rule and the image rule of that section apply.
- The page policy does not change. The policy has `img-src data:`, so the policy permits an image with a `data:` address. A test proves that such an image draws.
- An image goes into the page only after the checks of section "Image outputs".
- An image that fails a check becomes a warning and a fallback. The option `strict: true` makes the failure a rejection.
- A formula in the text of a Markdown cell stays text. Attachments of a cell are not read.
- The package has no subpath for the notebook stage in this increment.

#### Notebook source

- The source is a JSON object. The reader counts the nesting of the text in one linear scan before `JSON.parse` runs (invariant I3).
- A text that is not JSON rejects with `E_INPUT`. The error has the line and the column when the JSON parser gives a position.
- The key `nbformat` must be a whole number. A value other than 4 rejects with `E_UNSUPPORTED`.
- The key `cells` must be a list. Each cell is an object with a `cell_type` of `markdown`, `code` or `raw`.
- The `source` of a cell is a string or a list of strings. The reader joins a list with no separator.
- A code cell can have `outputs`, a list, and `execution_count`, a whole number or `null`.
- The language of the notebook is `metadata.kernelspec.language`, or else `metadata.language_info.name`.
- The language has 32 characters at most, from letters, digits, `_`, `+`, `#`, `.` and `-`. Any other language gives a warning, and the code blocks get no language.
- An output is an object with an `output_type`. The four types are `stream`, `error`, `execute_result` and `display_data`.
- A `stream` output has a `name` of `stdout` or `stderr` and a `text`, a string or a list of strings.
- An `error` output has `ename`, `evalue` and `traceback`, a list of strings.
- A result (`execute_result` or `display_data`) has `data`: an object from a MIME type to a value.
- The value of a MIME type that the engine uses must be a string or a list of strings.
- An output with any other `output_type` becomes the line `output not shown` and a warning.
- A fault of the structure rejects with `E_INPUT`. The message starts with the number of the cell, and the first cell is cell 1.

#### Cells

- A Markdown cell becomes the blocks of its text. A diagram block of a Markdown cell is drawn as section "Diagram blocks" tells.
- A warning or an error of a Markdown cell starts with the number of the cell. The line in that text is a line of the cell.
- A code cell becomes a code block with the language of the notebook. A code block is never a diagram block, also when the language is `dot`.
- A code cell with an execution count gets the label `In [n]:` before its code block.
- A raw cell becomes plain preformatted text.
- A cell with an empty source and no output gives nothing.

#### Text outputs

- A `stream` output becomes preformatted text. A `stderr` stream has its own class in the page.
- An `error` output becomes preformatted text: the lines of `traceback`, or `ename: evalue` when the traceback is empty.
- The engine removes each ANSI escape sequence from the text of a stream, of an error and of a `text/plain` value.
- The remover (`src/ipynb/ansi.ts`) is a routine of the engine. The routine reads each character one time (invariant I4).
- The remover removes a control sequence: `ESC [`, then parameter and intermediate characters, then one final character.
- The remover removes a string sequence: `ESC ]`, `ESC P`, `ESC X`, `ESC ^` or `ESC _`, then the text up to `BEL` or `ESC \`. A line feed ends a string sequence with no end mark, and the line feed stays.
- The remover removes each other escape sequence: `ESC`, then intermediate characters, then one final character.
- The one-character forms count also: U+009B starts a control sequence, and U+009C ends a string sequence.
- The remover removes each control character other than the tab and the line feed. A carriage return before a line feed goes.
- Any other carriage return removes the text of its line up to that point, as a terminal shows a progress line.

#### Results

From a result, the engine takes the first form of this list that the result has and that passes its checks:

1. `image/png`, as a `data:` image.
2. `image/jpeg`, as a `data:` image.
3. `image/svg+xml`, as an inline SVG.
4. `text/latex`, as a drawing of the math stage, when the value is one formula.
5. `text/plain`, as preformatted text.

- The engine never uses `text/html`, `application/javascript`, `application/vnd.jupyter.widget-view+json` or any other MIME type.
- A result with none of the five forms becomes the line `output not shown`. The render gives one warning for each MIME type that it did not use in this way, with the number of the outputs.
- A form that fails its checks gives a warning, and the next form of the list is tried. With no next form, the page shows a box with the reason.
- With `strict: true`, the first form that fails its checks rejects the render. The code is `E_LIMIT` for a limit and `E_INPUT` for each other fault.
- An `execute_result` with an execution count gets the label `Out[n]:`.
- An SVG goes through `sanitizeSvg`. Each `id` then gets a prefix, as each diagram of a Markdown document does.
- A `text/latex` value is one formula when it is `$$…$$`, `\[…\]` or `$…$` with no other `$` character. The math stage draws the text between the marks.
- Any other `text/latex` value is not drawn. The page then shows `text/plain`, or the LaTeX text when the result has no `text/plain`.
- A formula that the math stage rejects gives a warning and the same fallback. With `strict: true`, the formula rejects the render.

#### Image outputs

The checks of a PNG or JPEG value run before the page is built, in this order:

1. The text is base64 with the strict alphabet: `A` to `Z`, `a` to `z`, `0` to `9`, `+` and `/`. Line feeds and carriage returns between the characters are permitted.
2. The padding is at the end only. The length is a multiple of 4. The unused bits of the last character are zero.
3. The decoded size is 4194304 bytes or fewer (`MAX_IMAGE_BYTES`). The check uses the length of the text, so an image over the limit is not decoded.
4. The bytes start with the signature of the MIME type: the 8 bytes of PNG, or `FF D8 FF` for JPEG.
5. The header gives the pixel size. For PNG, the first chunk must be `IHDR` with a length of 13. For JPEG, the reader goes from marker to marker to the first frame header (`SOF`).
6. Each side is 1 pixel or more and 8192 pixels or fewer (`MAX_IMAGE_SIDE`). The image holds 16777216 pixels or fewer (`MAX_IMAGE_PIXELS`).
7. The images of the notebook are 256 or fewer (`MAX_NOTEBOOK_IMAGES`), and their sum is 16777216 bytes or fewer (`MAX_NOTEBOOK_IMAGE_BYTES`).

- The engine does not decode the pixels. The browser of the reader decodes the image in its sandbox.
- The `data:` address of the page holds the base64 text with no line break. The MIME type of the address is the type that the checks proved.
- An SVG value counts as one image, and the bytes of its text count in the sum. An SVG over `MAX_IMAGE_BYTES` fails.

#### Notebook outputs and options

- The `html` output is the page of section "The page", with the same policy, one `style` element and no script.
- The `pdf` output prints that page in the browser stage. The client also sends the policy as a response header.
- The `md` output is a Markdown text. A Markdown cell is copied as it is. A code cell becomes a fenced block with the language of the notebook.
- In the `md` output, a stream, an error and a `text/plain` value become fenced `text` blocks. A raw cell becomes a fenced block with no language.
- In the `md` output, an image of any kind becomes the line `[image output not shown]`. One formula of `text/latex` becomes a fenced `math` block.
- Each fence of the `md` output is longer than each run of backticks in its text.
- The option `outputs` is a boolean with the default `true`. The value `false` hides each output.
- The option `code` is a boolean with the default `true`. The value `false` hides each code cell. The outputs stay.
- The option `strict` is a boolean. The `html` and `pdf` pairs take it. The `md` output draws nothing, so the `md` pair has no `strict`.
- The call `check` reads the JSON and the structure of the notebook with the reader. The reader stops at the first fault.

#### Notebook limits

- The source obeys `maxSourceBytes`, as each input type does.
- A notebook holds 2000 cells or fewer (`MAX_NOTEBOOK_CELLS`). A cell holds 200 outputs or fewer (`MAX_CELL_OUTPUTS`).
- The text of the notebook is 8388608 characters or fewer (`MAX_NOTEBOOK_TEXT`). The sum has each cell source and each text of an output that the engine can show.
- A notebook over one of these three limits rejects with `E_LIMIT`. The reader checks them before the page is built.
- The image limits are in section "Image outputs". An image over a limit is not shown, as an image that fails a check.
- The diagram blocks of all Markdown cells and the formulas of all results are 64 or fewer together (`MAX_DIAGRAM_BLOCKS`).
- The page limit `MAX_DOCUMENT_BYTES` and the warning limit `MAX_DOCUMENT_WARNINGS` of the Markdown documents apply.
- The whole notebook renders in one worker. The limits `timeoutMs` and `maxMemoryMb` of the call apply.
- The limits are constants in this increment.

## Configuration

One loader reads the configuration. Each key has one default, in the loader. An environment variable overrides the configuration file. A call option overrides both.

| Key | Environment variable | Default | Use |
|---|---|---|---|
| config file path | `SCIENG_CONFIG` | `<user config dir>/scieng/config.json` | the location of the configuration file |
| `browser` | `SCIENG_BROWSER` | none (required for the browser stage) | the path of Chromium or Chrome |
| `cacheDir` | `SCIENG_CACHE_DIR` | `<user cache dir>/scieng` | the TeX bundles and other downloads |
| `texBundleUrl` | `SCIENG_TEX_BUNDLE_URL` | the release asset URL of the engine version | the base URL of the TeX bundles |
| `timeoutMs` | `SCIENG_TIMEOUT_MS` | 60000 | the time limit of one render |
| `maxSourceBytes` | `SCIENG_MAX_SOURCE_BYTES` | 10485760 | the size limit of one source |
| `maxMemoryMb` | `SCIENG_MAX_MEMORY_MB` | 2048 | the heap limit of the worker of one render, and the limit of its WebAssembly memory |
| `allowNetwork` | `SCIENG_ALLOW_NETWORK` | `tex-bundles` | the network uses that are allowed: `none`, `tex-bundles`, or `tex-bundles,images` |
| `imageTimeoutMs` | `SCIENG_IMAGE_TIMEOUT_MS` | 15000 | the time limit of one remote image download, for all its redirects |
| `maxImageBytes` | `SCIENG_MAX_IMAGE_BYTES` | 10485760 | the size limit of the body of one remote image |
| `maxCadNodes` | `SCIENG_MAX_CAD_NODES` | 10000 | the node limit of one CAD document |
| `maxCadFacets` | `SCIENG_MAX_CAD_FACETS` | 2000000 | the facet (triangle) limit of one CAD model, estimated before and checked after the solid operations. Also the triangle limit of one STL, glTF binary, OBJ or 3MF file |
| `profileRemoveMs` | `SCIENG_PROFILE_REMOVE_MS` | 15000 | the longest wait to remove the profile folder of one browser after the browser was killed. The wait starts when the removal starts. The time that the page work used does not shorten it. |
| `maxChemChars` | `SCIENG_MAX_CHEM_CHARS` | 1000 | the limit of the sum of the `\ce` and `\pu` argument lengths of one math source, in characters, braces included |
| `maxMathChars` | `SCIENG_MAX_MATH_CHARS` | 8000 | the limit of the length of one math source, in characters (UTF-16 code units) |
| `maxDrawingFacets` | `SCIENG_MAX_DRAWING_FACETS` | 100000 | the limit of the triangles of a solid for the svg or pdf drawing of a CAD model or a CAD file, checked after the solid operations and before the views are drawn |
| `maxBatchRequests` | `SCIENG_MAX_BATCH_REQUESTS` | 100 | the limit of the number of requests of one `renderAll` call |
| `batchConcurrency` | `SCIENG_BATCH_CONCURRENCY` | 4 | the largest number of renders of one `renderAll` call that run at one time |
| `rasterFont` | `SCIENG_RASTER_FONT` | none (the bundled font of the raster stage) | the path of a TrueType or OpenType font for the raster stage |
| `assetsUrl` | `SCIENG_ASSETS_URL` | the `assets/` folder of the package, resolved from `dist/config.js` | the `file:` URL of the folder that holds `fonts/` and the resvg WASM file `index_bg.wasm`. The build copies the WASM file into that folder. A value without a trailing slash gets a trailing slash. A value that is not a `file:` URL rejects with `E_CONFIG`. A `file:` URL with a host other than `localhost` rejects with `E_CONFIG`. On Windows, such a URL names a network share. A value with a query or a fragment rejects with `E_CONFIG`. A value with an encoded slash or backslash in its path rejects with `E_CONFIG`. A value that the operating system cannot open as a folder path rejects the render with `E_CONFIG`. A missing or unusable file under the folder rejects the render with `E_STAGE_MISSING`. |

The user directories follow the platform: `%APPDATA%` and `%LOCALAPPDATA%` on Windows, `~/Library` on macOS, `XDG_CONFIG_HOME` and `XDG_CACHE_HOME` on Linux. The loader rejects an unreadable configuration file with `E_CONFIG`. The loader never falls back to the defaults.

### The contract of the public call (invariant I1)

- `loadConfig` is the one place that checks a configuration value. It checks each value from each source: the call option, the environment and the file. A bad value from a lower source rejects also when a higher source gives a good value.
- Each number key is a whole number in a range. A value outside the range rejects with `E_CONFIG`, and the message names the source, the key, the range and the value.
  - `timeoutMs`, `imageTimeoutMs` and `profileRemoveMs`: 1 to 2147483647 (2^31-1). Node and Bun cut a longer timer delay to 1 ms, so a longer limit fires at once.
  - `maxMemoryMb`: 16 to 2^53-1. Node ends the whole host process when a worker starts with a heap limit of 1 or 2 MB, and rejects cleanly from 3 MB. The floor of 16 MB has a margin over that measure. Bun does not apply the heap limit.
  - `maxBatchRequests`: 1 to 10000. `renderAll` copies its list before it reads the configuration, and the upper limit bounds that copy.
  - `batchConcurrency`: 1 to 64.
  - The other number keys: 1 to 2^53-1.
- A configuration that is not an object, and a call option key that the table above does not name, reject with `E_CONFIG`.
- `render` reads the request once, before the configuration and before a worker starts. These requests reject with `E_INPUT`: a request that is not an object, and a request with a field that cannot be read. Options that are not a plain object also reject with `E_INPUT`. So do options that cannot go to a worker, for example a function or a symbol. No job folder stays after such a rejection.
- `render` never throws synchronously. Each rejection is a `RenderError`. A thrown value of another kind maps to `E_INTERNAL` with its message.
- Each timer of `src` goes through `src/timer.ts`. The helper refuses a delay that is not a whole number from 0 to 2^31-1. A test scans `src` for each timer call outside the helper.
- A `png` scale that gives a side of less than 1 pixel rejects with `E_INPUT`, and the message names the option `scale`.


#### The options of a render

- One table in `src/options.ts` lists the options of each pair of input type and output format. Each option has a kind (`boolean`, `number`, `string` or `enum`), its range or its allowed values, and one line of documentation. The table is the one source of three things. The three are the TypeScript type of `options` for the pair, the check that `render` runs, and the option tables of the README. A test compares the option tables of the README with the table.
- `render` checks the options after it finds the pair and before it starts a worker. These cases reject with `E_INPUT`:
  - a key that the table does not list for the pair;
  - a value of the wrong kind;
  - a number outside its range;
  - a string of the wrong length;
  - an enum value that is not allowed.
- The message names the option and what the option allows.
- A key with the value `undefined` counts as absent. A key that the table does not list rejects also when its value is `undefined`.
- A pair that the table lists with no option takes no option.
- The package exports the table as `OPTION_TABLE`, with the types of its specs (`OptionSpec` and the four kinds). The export is deeply frozen, so that a consumer cannot change a check. An adapter reads the table to write the option schema of each pair. The export is not a second source: the type, the check and the README read the same value.
- The checks of `render` run in a fixed order, and the first check that fails gives the error:
  - the shape of the request (`E_INPUT`);
  - the configuration (`E_CONFIG`);
  - the input type and the output format (`E_INPUT`);
  - the pair (`E_UNSUPPORTED`);
  - the options (`E_INPUT`);
  - the kind of the source, text or bytes (`E_INPUT`);
  - the size of the source (`E_LIMIT`);
  - the backend of the pair (`E_UNSUPPORTED`) and the browser stage (`E_STAGE_MISSING`).
- A request with a bad option and a source over the size limit gives the error of the option.
- The check of a number uses the range helper of the configuration (`src/range.ts`). Options and configuration values are two sets of names: a bad configuration value rejects with `E_CONFIG`, and a bad option rejects with `E_INPUT`.
- The type of `options` follows the pair. An unknown key in an object literal is a compile error, and the run-time check rejects the same key with `E_INPUT`. A pair that this release does not support keeps an open option type, because the pair rejects with `E_UNSUPPORTED` before the options.
- A rule that spans several options stays in the backend and rejects with `E_INPUT`. Two examples are `ibd` that needs `root`, and the pixel count of a `png` from `width`, `height` and `scale`.

### Nesting and the call stack (invariant I3)

- No source can fill the call stack of a walk, and no walk pays a cost that grows with the square of the depth.
- The bound is `MAX_NESTING`, 256 levels (`src/nesting.ts`). A deeper source rejects with `E_LIMIT`. The message names the construct and the bound.
- A DOT source has two bounds of its own, 100 and 1000 levels, because Graphviz fails at a lower depth. Section "graph" gives the bounds and the measurements.
- Each stage that walks a nested source with recursion checks the depth first, in one linear pass:
  - SysML: the braces of the token list, before the parser runs.
  - BPMN and DMN: the open elements of the XML source, as the reader opens each element. The reader has an explicit stack and no recursion.
  - MathML: the same XML reader bounds the open elements. The checker walks the tree with an explicit stack.
  - GraphML and GEXF: the same XML reader, so the same limit. The readers and the DOT writer walk a tree that is not deeper than that limit.
  - SCXML: the same XML reader bounds the depth. Thus the nesting of the states is not deeper than the bound.
  - CMMN: the same XML reader bounds the depth of the file. The mapper bounds a chain of stages through plan items at the same number.
  - Modelica: the tokenizer counts the open brackets, and the parser counts the open classes before it reads a class in a class. Each skip of a bracketed text is a loop.
  - Mermaid sequence: the open `loop`, `alt` and `par` blocks, as the parser reads them.
  - WaveDrom: the brackets and the braces of the JSON text, before `JSON.parse` reads the text. A bracket in a JSON string adds no level.
  - Markdown: the block quotes, as the reader opens them.
  - Math: the groups in braces, the `\left` and `\right` pairs and the environments, before MathJax parses the source. The name of an environment adds no level. An escaped brace is not a group.
  - DOT: the braces, the elements of HTML strings and the fields of record labels, before Graphviz reads the source.
  - HTML: a scan of the tags before the HTML parser, because the parser takes a time that grows with the square of the depth. The scan counts each start tag of an element that adds a level. It skips void elements, elements that the parser closes by itself, comments and the text of `script`, `style` and similar elements. After the parser, a check of the tree finds the exact depth. The elements `html`, `head` and `body` add no level.
- The walk that lists the descendants of an element uses an explicit stack and one array, so its work is linear.
- A full call stack in the render worker maps to `E_LIMIT` at the worker boundary, not to `E_INTERNAL`. The worker reads it from a `RangeError` with the text "Maximum call stack size exceeded".
### Linear scans of a source (invariant I4)

- No stage scans its source in more than linear time for the line shapes and the chemistry arguments below.
- Mermaid: the class, state and sequence parsers read each content line with one forward reader (`src/mermaid/line-reader.ts`). Each run of blanks has one reader, so no run can split in more than one way. The reader reads each character once and adds it to the step count of `src/scan-work.ts`.
  - The reader reads these lines of a sequence diagram: a message, a note, a participant or an actor, a block opener and a branch. It reads a block that the grammar does not support. It also reads a class relation and a state transition.
  - The rest of a line keeps the rule of the old expressions: a rest that holds CR, LF, U+2028 or U+2029 does not match.
  - A test counts the steps of each line shape at two sizes, 8 times apart. The large size costs not more than 8 times the steps of the small size.
  - The other expressions of `src/mermaid` and `src/sysml` have no two quantifiers next to each other that can match the same characters. Each is anchored, so one start position is tried.
- VCD: the reader (`src/vcd/reader.ts`) goes forward only and adds each character that it reads to the step count of `src/scan-work.ts`.
  - A map gives the variables of an identifier code, so a value change costs one lookup.
  - The sampling reads each kept change one time and each cell one time.
  - A test counts the steps of a header and of a list of changes at two sizes, 8 times apart. The large size costs not more than 8 times the steps of the small size.
- SCXML: the mapper (`src/scxml/model.ts`) reads each element of the tree one time. A map gives the state of an id in one step.
- CMMN: the mapper (`src/cmmn/model.ts`) reads each element of the case one time. A map gives the element of an id in one step.
- Modelica: the tokenizer and the parser (`src/modelica`) read each token one time. A map gives the component of a name in one step. The scale of the placement layout compares each two nodes, and the node limit bounds it.
  - A state has the range of the keys inside it, so the check of an initial state costs one step.
  - The group lists of the `json` output hold a node one time for each state around it. The state limit and the nesting limit bound that count.
- BPMN and DMN: the XML reader (`src/xml/strict.ts`) goes forward only and adds each character that it reads to the step count of `src/scan-work.ts`.
- GraphML and GEXF: the same XML reader. Each reader then visits each element one time, and finds a node of an edge in a map.
  - The reader reads a character a fixed number of times at most. The reads are the character check, the search for an end, and the copy.
  - A namespace prefix has a stack of its declarations. An element that closes removes its declarations, so a prefix lookup costs one step.
  - A test counts the steps of each construct at two sizes, 8 times apart. The large size costs not more than 8 times the steps of the small size.
- Notebook: the nesting scan, the ANSI remover (`src/ipynb/ansi.ts`), the base64 check and the JPEG marker reader (`src/ipynb/image.ts`) go forward only.
  - A test counts the steps of the ANSI remover at two sizes, 8 times apart. The large size costs not more than 8 times the steps of the small size.
- XYZ, PDB and CIF: each reader of `src/molecule` goes forward only. The bond search uses a grid of cells and counts its comparisons. The section "Bonds" gives the limit and the test.
- SD file: the record reader (`src/chem/sdf.ts`) splits the source into lines one time and reads each line one time. A line is not read again for a later record.
- Math: mhchem pays a cost that grows with the square of the length of a `\ce` or `\pu` argument. The pass that checks the nesting also adds the lengths of all `\ce` and `\pu` arguments of a source, with their braces. A sum over `maxChemChars` rejects with `E_LIMIT` before MathJax runs, and the message names the bound. The sum, not each argument, has the cap, because many arguments at a cap per argument add up to a long render.
  - The default of 1000 characters keeps the worst measured source (`\ce{A+A+...}`) at about 1.3 s to 2.0 s of render time on the development host.
  - The math packages hold no command that defines a macro, so no other command name reaches mhchem.
- Math: MathJax pays a cost that grows with the square of the operator count of one row. For each operator, MathJax counts the children of the row to set the form of the operator. A math source longer than `maxMathChars` characters rejects with `E_LIMIT` before MathJax loads. The message names the key, the bound and the length of the source.
  - The check reads the length of the source and no character, so the reject costs no scan and no MathJax load.
  - The worst measured source is a run of one-character operators, such as `a+++...+a`. At the default of 8000 characters, it renders to svg in 4 s to 8 s on the development host. It renders to png in 6 s to 10 s. The peak process memory stays under 310 MB. `timeoutMs` still bounds the render.
  - The default accepts a long real formula. An aligned derivation of 7124 characters (the terms of the Standard Model Lagrangian, repeated with new indices) renders to svg in about 2.4 s.
  - The measure is the length, not a count of tokens. Blanks and comments cost little. But a count that skips them lets a source of `maxSourceBytes` blanks pass.

### The memory of a render and thrown values (invariant I2)

- A render cannot grow the process past its memory limit through WebAssembly memory. A thrown value that is not an `Error` still gives a readable typed message.
- The heap limit of a worker (`resourceLimits.maxOldGenerationSizeMb`) does not count WebAssembly memory. `worker.getHeapStatistics()` does not count it either. So the worker bounds WebAssembly memory itself (`src/worker/wasm-limit.ts`).
  - Before the backend module loads, the worker wraps `WebAssembly.Memory.prototype.grow`. A growth that takes the sum of the WebAssembly memories of the worker past `maxMemoryMb` throws a `RangeError`, and the worker records the refusal.
  - When the render then fails, the worker rejects with `E_LIMIT`, and the message names the limit. A render that recovers from the refusal keeps its result.
  - The modules and the bound:

| Module | How its memory grows | Bound |
|---|---|---|
| Graphviz (`@viz-js/viz`, Emscripten) | `Memory.grow` from JavaScript | the wrapped method |
| manifold (`manifold-3d`, Emscripten) | `Memory.grow` from JavaScript | the wrapped method |
| `occt-import-js` (Emscripten) | `Memory.grow` from JavaScript | the wrapped method |
| the TeX engine (`src/tex`) | fixed memory, no growth | the size of the module |
| resvg (`@resvg/resvg-wasm`, wasm-bindgen) | the `memory.grow` instruction inside the module | the pixel buffer check of the raster stage |

  - No module takes a maximum as an option, so the wrapped method is the control. A parent-side sample of the process RSS is not used, because the RSS belongs to the whole process. With two renders at the same time, the growth of one render would end the other.
  - The heap limit does not count an `ArrayBuffer`, a typed array buffer or a Node Buffer. The limit of WebAssembly memory does not count them either. Thus `maxMemoryMb` is no limit on the total memory of a render.
  - Each stage must check the count or the byte size before it makes a buffer. The limits below apply to each allocation. Two copies can be live at the same time.

| Stage | Limit before allocation |
|---|---|
| Source, check, Markdown and HTML | `maxSourceBytes` bounds a source copy, a mask and an inline image. The remote image reader counts streamed bytes before it joins them. |
| FITS | `checkImageMemory` checks both sides, the pixel count and the work bytes. A table figure has at most 100000 rows and 1000000 points. A column uses eight bytes per row. |
| CDF | The stored values of a variable use at most 16777216 bytes. The row map uses four bytes per value of one record. An empty variable needs no map. Each output array uses at most eight bytes per stored value. |
| DICOM | All frames use at most 64 MiB of pixel data. The preview checks 32 bytes per pixel against the memory setting. |
| Classic netCDF, HDF5 and netCDF-4 | The reader checks the data ranges and the selected dimensions. HDF5 also limits the expanded data to the smaller of 128 MiB and the memory setting. |
| STL, OBJ, GLB, 3MF, USD and CAD | The source size bounds the input. The facet limit bounds triangles and their indices. The GLB reader counts at most three vertices per facet before it builds the meshes. The section index has at most 256 rows and columns. Each box has at most 16 cell entries. |
| Molecule | The atom count bounds the search arrays. The bond limit is 16 per atom. The selected detail must fit the facet limit before the mesh arrays exist. |
| PLY and LAS | PLY checks the bytes of positions, colours, normals and indices. LAS checks 96 bytes per selected point. |
| TeX | The size in the bundle index bounds each local or remote read. One extra byte detects growth. The host also counts output bytes before a write. |
- The worker boundary has one formatter for thrown values (`src/worker/thrown.ts`). Both crossings use it: the error of a backend in the worker, and the `error` event of the worker in the parent. An `Error` gives its message, or its name when the message is empty. Any other value gives its kind and its content. A string, a number or a symbol shows as text, and `undefined` and `null` show by name. An object shows as its class name and its fields in JSON. A field that refers back reads `[cycle]`. A `bigint` reads as its digits. The text has at most 1000 characters.

## Runtime

- The release target is Node 22 LTS or later. Node 22 has the built-in `WebSocket` that the browser client uses.
- The source uses `node:` modules, WASM and web APIs that Node 22 and Bun both provide. It uses no `Bun.*` API and no Node API that Bun lacks. A lint rule rejects `Bun.` in `src/`.
- Development uses Bun: `bun test`, `bun run`. The package build emits ESM for Node.
- Each render runs in a `worker_threads` worker with `resourceLimits` set from `maxMemoryMb`. A render that passes `timeoutMs` terminates its worker and rejects with `E_TIMEOUT`. A heap exhaustion of the render worker rejects with `E_LIMIT`. A worker crash for any other reason rejects with `E_INTERNAL`. Either crash leaves the next render unaffected.
- Cleanup contract of the browser stage. The parent makes a job folder in the temporary folder for each render, before the worker starts. The worker puts each browser profile in that folder. The worker asks the parent to start each browser, so the browser is a child of the parent thread. The parent reads the exit of each browser before the render settles, so no zombie stays. The same rule holds after a time limit or a crash of the worker. A direct caller of `renderHtmlPage` has no parent. The render then makes a job folder of its own and reaps it before it returns. A problem of that reap is a cleanup failure with the path of the folder. The worker also writes the id and the image name of each browser that it starts into a record file `browser-<id>.pid` in the job folder. The worker stops its browser by a kill of the process tree while the browser process is alive. When the browser has exited, the worker removes the record, then removes the profile. The removal of the profile has its own wait, the key `profileRemoveMs`. A failure of this cleanup never replaces the error of the render. The failure becomes the `cause` of that error. In a worker, a failure of this cleanup does not replace a result either, because the parent reaps the job folder after the worker ends. The ends of a render are a result, a typed rejection, `E_TIMEOUT`, `E_LIMIT` and a crash. After the worker stops, at each end, the parent reaps the job before the render promise settles. An empty job folder needs no kill and no process listing. Else the parent kills by id, with its tree, each browser that a record names. On a system with process groups, the browser leads its own group and the kill reaches the whole group, so no listing is needed. The parent then waits until no process of that group runs, because a kill takes effect after the call returns. A zombie does not count as a process that runs. The wait ends at the deadline of the reap, and a group that still runs at the deadline is a problem of the reap. A helper can leave the group of its browser: the crash handler on macOS is an example. On Windows, a tree kill reaches only the processes that are in the tree when the kill runs. A helper that the browser starts during the kill is not in the tree. A helper whose parent has exited is not in the tree either. Such a helper can hold no file of the profile, so the removal of the folder does not find it. So on each system, the reap of a job that started a browser then makes a list. The list holds each process whose command line names the job folder. The reap makes this list on every path, also when the folder is empty. It kills each one with its tree and lists again until none runs. A process that still runs at the deadline is a problem of the reap. On Windows, a listing uses PowerShell and costs some seconds. The sweep adds one listing to each render that started a browser, and more listings only while a helper runs. A render that started no browser makes no listing. The parent then removes the folder. The parent never selects a process by image name. Before a kill by id, the parent reads the command line of the id. Linux reads `/proc`, macOS reads `ps`, and Windows uses PowerShell. The command line must name the job folder as a whole. A reused id cannot name that folder. The parent never kills a bare id whose check cannot run. It kills the processes whose command line names the job folder. When that listing fails, it reports the job. The parent lists the processes only when the folder is still held after half of the reap wait. It then kills each process whose command line holds the exact job folder. A listing that fails never skips a kill and never skips the removal of the folder. The reap waits 30 seconds at most. A problem of the reap never changes the end of the render. A result gets one warning for each problem. A rejection keeps its code and its message, and the problems become its `cause`. A worker that does not stop is the same for a rejection. The rejection keeps its code and its message, and the failure of the stop becomes its `cause`. A result is not delivered while the worker can still run, so a worker that does not stop turns a result into `E_INTERNAL`. When the reap succeeds, no browser process and no profile folder of a render remains when its promise settles. A process that has an exit code counts as gone, also while Windows still lists it. The engine has no abort signal and no render queue. An end of the host process itself is outside this contract. A host that kills its own process must remove the job folder and the browser of a render in progress.

## The adapter: scieng-mcp

- `scieng-mcp` depends on `@danielsimonjr/sciengjs` by a caret range, as `memory-mcp` depends on `memoryjs`.
- The adapter keeps its tool names. `render_mermaid`, `render_dot` and `render_latex` render through the engine. The remote services (mermaid.ink, quickchart.io, latex.codecogs.com) leave the adapter when the engine covers their input.
- `render_html` keeps its typed blocks. Each block element carries a `data-scieng-source` attribute with its source. A `plot` block can render as a static SVG through the engine.
- New tools: `render` (any input type and output format, with `output_path`), `html_to_markdown`, and `capabilities`.
- `ooxml_replace` stays in the adapter. It edits Word documents and is not a renderer.
- The plugin ships `bundle/index.mjs`, which `node` starts with no shell. The WASM files and the pinned Mermaid and fourJS Math builds ship in `bundle/assets/`. The engine reads the WASM files and the pinned Mermaid and fourJS Math builds from the folder that the `assetsUrl` key names. The adapter sets the `assetsUrl` key to `bundle/assets/`. A CI step builds the bundle again and compares the new bundle with the committed bundle, as `memory-mcp` and `math-mcp` do.
- The adapter has one slash command per input type, as the existing commands do. The existing commands stay: `mermaid`, `dot`, `latex`, `wavedrom`, `plot`, `circuit`, `playground`. The new commands are `tikz`, `sysml`, `bpmn`, `step`, `cad` and `markdown`.

## Security

| Risk | Control |
|---|---|
| A source that loops or explodes | the time limit and the heap limit of the worker; node and facet limits for CAD; `maxSourceBytes` |
| A chemical structure that makes the toolkit slow | limits of atoms, of bonds of one atom and of rings before the toolkit loads; then the time limit of the worker |
| An SVG from the chemistry toolkit, which the project does not own | the stage removes the pointer elements and the toolkit style, and the SVG goes through the output sanitiser |
| A DOT attribute that names a file or URL | Graphviz WASM has no file system and no network; `image` attributes are removed with a warning |
| Source text that writes markup, a script or a remote reference into an SVG | every stage that writes SVG text escapes each text node and attribute value with one function (`escapeXml`); the SVG of the graph, Mermaid, SysML, BPMN, DMN, SCXML, plot and TeX stages then goes through one output sanitiser (`sanitizeSvg`, `src/svg/safe.ts`) |
| A character that XML 1.0 forbids in a source | each such character becomes U+FFFD in every stage that writes the text of the source into an SVG, with a warning, so that the SVG stays valid XML. The title of a plot page follows the same rule. The math stage draws each character as a glyph of the math font. The font holds no glyph for such a character, so the math stage rejects with `E_UNSUPPORTED` and writes no SVG. The BPMN stage rejects such a character with `E_INPUT`, because its source is XML. |
| TeX file access or shell escape | a virtual file system; `\write18` off |
| An HTML page that fetches a resource | the browser stage blocks every request except the loaded page |
| Markdown that holds raw HTML, a script URL or a remote image | the builder escapes all source text; a link keeps only an `http`, `https`, `mailto` or fragment URL; no image loads; the page has a Content-Security-Policy with no script source |
| A Markdown document that starts many renders | one worker for the whole document, so one time limit and one heap limit; a limit of the diagram blocks and of the page size |
| A tampered TeX bundle | a pinned sha256 per bundle; the download stops at the pinned size; no file is written before the check |
| A 3MF package that expands to a very large size, or that names a path outside the package | the ZIP reader of the engine checks each offset and each size against the byte length. It inflates a part only up to the declared size, and the declared sizes have hard limits. It checks the CRC-32 of each part that it reads. It writes no file, so an entry name is never a path on the disk. A name with `..`, a leading `/`, a backslash or a drive letter rejects. |
| An XML source that declares an entity, names an external file or expands without limit | the XML reader of the BPMN, DMN, GraphML, GEXF and 3MF inputs is a reader of the engine with no dependency. It rejects a DOCTYPE, each entity declaration, each entity reference that is not predefined and each processing instruction. It opens no file and makes no request. Each limit applies before the reader copies text. |
| Code in a CAD source | the CAD input is JSON data; the engine evaluates no code |
| A browser path from an untrusted source | the path comes only from the configuration |
| A warning or an error message that holds text of the source | one function writes each hidden character as an escape and cuts a long text; a result holds at most 101 warnings (see "The text of a warning", "The text of an error" and "The number of warnings") |
| A byte source that is a view of a larger buffer or of a shared buffer | the engine copies the bytes of the view before the worker gets the job (see "Public API") |

### SVG output

The output sanitiser reads the SVG as strict XML 1.0. Text that is not well-formed XML rejects with `E_INPUT`; the sanitiser never repairs markup. A page can hold an SVG inline, and then an HTML parser reads the SVG. So the output must give the same elements to an XML reader and to an HTML parser. The HTML parser reads the content of a `foreignObject` in the insertion mode of the host element of the page. So the output must give the same elements in each host element. An SVG with only allowed markup comes out with the same bytes when none of the five changes below applies to it. The sanitiser removes each item that is not on its allow-lists, and it gives one warning for each kind of removal:

- An element that is not an SVG drawing element or an animation element (for example `script`, `iframe` or `set`), with its content. The animation elements are `animate`, `animateTransform` and `animateMotion`. In a `foreignObject`, only plain XHTML text elements stay. They are `div`, `span`, `p`, `br`, `b`, `i`, `em`, `strong`, `u`, `s`, `sub`, `sup`, `small`, `code`, `pre`, `ul`, `ol`, `li` and `hr`. Each other XHTML element goes, for example `img`, `form`, `video`, `audio`, `object`, `embed`, `table` and its parts, and `a`.
  - A table and its parts go, because an HTML parser in a table of the page reads them by the rules of the table. No stage of the engine writes a table in a `foreignObject`.
  - An XHTML `a` goes, because an HTML parser in a link of the page closes that link at the `a`. An SVG `a` stays, with the hyperlink rule below.
- An animation element whose `attributeName` is not a geometry attribute or a presentation attribute of a drawing, with its content. Geometry attributes are position, size, radius, path, points, view box, transform and offset. Presentation attributes are colour, opacity, stroke, fill, font, visibility, display, clip path, mask, filter and markers. A reference (`href`, `xlink:href`), a style (`style`, `class`), an identity (`id`), an event and an attribute of an animation element are never animated. The values `from`, `to`, `by` and `values` of an animation follow the CSS rule below, as the static value of the same attribute does.
- An event handler attribute (a name that starts with `on`) and each attribute that is not on the allow-list. `data-` and `aria-` attributes stay.
- A hyperlink (`href` of `a`) other than a fragment, a relative path, or an `http`, `https` or `mailto` URL. The check reads the URL after the references are decoded and the whitespace and control characters are removed.
- A resource reference other than a fragment: the element goes. An `image` can keep a base64 PNG or JPEG data URL that passes `checkImage`. One SVG can hold at most 256 such references and 16 MiB of decoded images. An image that fails a check goes with a warning. When a stage puts its own PNG in an SVG for a browser capture, a PNG over a limit gives `E_LIMIT` before the capture. The check prevents a blank image.
- The sanitiser removes each document type declaration. The rule for an internal subset below still applies. The sanitiser rejects more than 65,536 levels or 1,000,000 elements with `E_LIMIT`. The counts include the root and removed elements. A `use` cannot name itself, another `use` or an element that holds a `use`. Such a reference gives `E_LIMIT`.
- CSS that loads or runs content. CSS here is a `style` attribute, a `style` element, or an attribute value with `url(`. The check refuses a `url()` other than a fragment, `@import`, a script URL, `behavior`, a binding and a CSS escape. The check also refuses the functions `image-set(`, `image(`, `src(` and `expression(`.
  - The check reads the comments as the CSS tokenizer of a browser reads them. In a string and in an unquoted `url()` argument, `/*` is text.
  - Each `url(` gets its own check, so the argument of one `url(` cannot hide the next.
  - A string with a line end is not safe. The XML reader and the HTML parser end such a string at different places.
  - The check reads the text of a `style` element twice: with each reference decoded, and as the output writes it.
- A comment that holds `<` or `>`, and each comment in a `style` element. An HTML parser can end such a comment at another place, or read it as CSS.
- An element in a `title`, a `desc` or a `style` element, with its content. An HTML parser reads the content of `title` and `desc` as HTML. It ends an HTML `style` element at the first `</style`.
- In a `foreignObject`, an XHTML element that an HTML parser puts in another place, with its content. The rules below keep each XHTML element in the place that both readers give it:
  - An element directly in the `foreignObject` needs an `xmlns` attribute with the XHTML namespace. Without the attribute, an XML reader puts the element in the SVG namespace.
  - A `br` or an `hr` has no end tag. An HTML parser reads the end tag `</br>` as one more `br`.
  - A `p` holds only the phrasing elements, at each depth: `span`, `br`, `b`, `i`, `em`, `strong`, `u`, `s`, `sub`, `sup`, `small` and `code`. An HTML parser closes the `p` at each other element.
  - An `li` is a child of a `ul` or an `ol`. An HTML parser closes the open `li` at such a start tag.
- An element with an `xmlns` attribute of another namespace, with its content. In a `foreignObject`, the namespace must be XHTML. In each other place, the namespace must be SVG. An element with a prefix is not on the allow-lists, so it goes too. An `xmlns:xlink` attribute must have the XLink namespace, and only an SVG element can hold it. Each other `xmlns:` attribute goes.
- A processing instruction other than the XML declaration. The XML declaration is only at the start of the text. A declaration in another place is a processing instruction, also after a byte order mark. An XML declaration that does not follow the XML 1.0 grammar rejects with `E_INPUT`. A DOCTYPE with an internal subset rejects too.
- A comment that holds `--`, or that ends with `-` as in `<!--a--->`, rejects with `E_INPUT`. XML 1.0 forbids both, so an XML reader does not read such a file.

The sanitiser also changes five items. After the change, each reader reads the same text and the same elements:

- Each CDATA section becomes escaped text. An HTML parser reads a CDATA section in another way.
- In a `foreignObject`, each empty element other than `br` and `hr` gets an end tag. An HTML parser keeps such an element open.
- The root of the output is an `svg` element with no prefix and the attribute `xmlns="http://www.w3.org/2000/svg"`. When the root has no `xmlns` attribute, the sanitiser adds the attribute. Without the attribute, an XML reader puts each element in no namespace, but an HTML parser puts each element in the SVG namespace. A root with a prefix, or with an `xmlns` attribute of another value, rejects with `E_INPUT`.
- An `xlink:` attribute needs a declaration of the prefix `xlink` on its element or on an element that holds its element. When an `xlink:` attribute stays with no such declaration, the root gets the attribute `xmlns:xlink="http://www.w3.org/1999/xlink"`. Without the declaration, an XML reader with namespaces refuses the output.
- The encoding label of the XML declaration stays only when the label is `UTF-8` or `utf8`, in any case. The sanitiser changes each other label to `UTF-8`, with a warning. Each caller writes the output as UTF-8 bytes. A reader that obeys another label can read other characters than the characters that the sanitiser checked. The WHATWG Encoding Standard and libxml2 read `utf8` as UTF-8. A reader that does not know `utf8` refuses the file, so that reader reads no other characters.

A test reads each output of the corpus and of each test case with the XML reader of the engine and with `parse5`. `parse5` reads each output in fifteen host elements: `body`, `div`, `p`, `li`, `a`, `b`, `td`, `th`, `caption`, `table`, `tbody`, `thead`, `tfoot`, `tr` and `colgroup`. The test reads the output as a fragment in the context of the host, and in a page with the host open. In each reading, the HTML parser must find one `svg` element. The tree of its elements must be the tree of the XML reader: the same namespaces, names and attribute names.

- In a page, HTML permits no `svg` in a `table`, a `tbody`, a `thead`, a `tfoot`, a `tr` or a `colgroup`. The HTML parser moves the `svg` to the place before the table. The test finds the `svg` there, and the table holds only the elements that open the host.
- A fragment parser in the context of a `colgroup` drops each tag and each text of the `svg`. The test checks that no element and no text stays.
- In a page link, the text after the `svg` stays in the link.
- The test cases include a root with no `xmlns` attribute, a root in another namespace and a root with a prefix. The cases also include an inner element that changes the default namespace or declares a prefix, and an inner element with a prefix.

A second test writes each output as UTF-8 bytes. The test decodes the bytes with the label of the XML declaration and with UTF-8, and the two texts must be the same. The test reads the output of the sanitiser and each SVG image that the `md` output of the `html` input saves.

The warnings of one pass have limits:

- A warning or an error message shows at most 64 characters of an element name or an attribute name. A longer name shows its first 63 characters and `…`.
- One pass gives at most 100 distinct warnings. After the 100th, one last warning replaces the rest: `further warnings of the sanitiser were not listed`.

The sanitiser reads the SVG in one pass. The work for each tag does not increase with the depth of the tree.

The engine is not a sandbox for a hostile process. The worker limits stop a runaway render. They do not isolate the machine from a defect in a WASM engine. A host that renders hostile input at scale runs the engine in a container.

## Testing

- **Corpus.** Each input type has a folder of example sources. Each example has an expected output.
- **SVG comparison.** The test normalizes each SVG (ids, number precision, attribute order) and compares it with the expected file. A change to an expected file needs a review of its image.
- **Visual check.** A page checker loads each HTML output in the browser stage and fails on a script error, a renderer error or an empty drawing. A test page with a deliberate defect proves that the checker can fail.
- **Parsers.** The Mermaid, SysML, Plotly JSON, CSV, Touchstone and CSG readers have a test for each grammar rule and for each rejection. Each of these readers has a mutation audit. The XML reader, the BPMN mapper, the DMN mapper and the SCXML mapper have the same tests. The OBJ reader, the ZIP reader and the 3MF model reader have the same tests. So have the Modelica tokenizer and the Modelica parser.
- **Numbers.** Each plot helper compares its key numbers with values from a second method. An example is a gain margin from the closed form at the phase crossover. The conversions of the Touchstone views compare their results with constants from a hand calculation.
- **Network.** A test of each stage runs with `allowNetwork: none` and asserts that no request leaves the process.
- **Runtimes and platforms.** CI runs the tests under Bun on Windows, Linux and macOS. CI also runs a smoke test of the built package under Node 22 on the same three systems.

## Documentation

- The engine repository follows the architecture-docs standard of `memoryjs` and MathTS: the root README and the ten documents of `docs/architecture/`, gated by `repo-tools check`.
- Every document is in ASD-STE100 Simplified Technical English and passes `repo-tools ste`.
- `THIRD_PARTY_NOTICES.md` lists every borrowed engine with its licence and its version.

## Licence

The engine and the adapter are MIT. The borrowed engines, the TeX packages and the fonts keep their licences, listed in "Stages" and "tex". No part with the GPL as its only licence is in the engine package or in a TeX bundle.

### PLY files

The `ply` input takes bytes. The header of PLY 1.0 gives the order of the elements and their properties.
The reader accepts ASCII and binary data in both byte orders. It reads the vertex positions (x, y, z),
optional normals (nx, ny, nz) and optional RGB colours (red, green, blue as unsigned bytes).
It checks each face index and makes a fan of triangles from each polygon. Other properties and
elements give a warning. The reader opens no file and makes no network request.

The header limit is 64 KiB, with at most 64 elements and 256 properties per element.
The limit of vertices and the separate limit of triangles are each `maxCadFacets`.
Each list has at most 65536 items. Before allocation the reader checks the minimum data size
and the memory limit. The worker time and input byte limits apply. No list can hold another list.

A mesh goes to `glb`, `html`, `png`, `webp`, `jpeg`, `stl`, `svg` and `pdf` with the options of the
same 3MF pair. A file with no faces is a point cloud. It goes to `glb`, `html` and `png`.
A point cloud has a glTF POINTS primitive with no indices. For both kinds of geometry, glTF
uses COLOR_0 with linear RGB values. The viewer draws each point at a fixed pixel size.
The `json` output of both kinds gives the counts of the elements and the triangle count.
The check reads the complete file. The check and `json` take no options.

### LAS point clouds

The input type `las` takes bytes of a small tile. The limits of the source and the worker apply.
The reader accepts LAS 1.2 to 1.4, point formats 0 to 3, and formats 6 to 8 of LAS 1.4.
It rejects compression, waveform formats and an empty cloud. It checks the header and record
boundaries before it reads points. It skips the contents of variable length records.
The reader does not interpret the coordinate system.

- The check and the `json` output read the header and check the file layout. The `las`
  schema gives the version of LAS, point format, record size, count, offset of the point data,
  scale, coordinate offset and bounds. It takes no option.
- The `glb` output and the viewer of `html`, `png`, `webp` and `jpeg` use points.
  A point has the coordinates of the file after scale and offset. The image options of STL apply.
- The option `maxPoints` is a whole number from 1 to 1000000. The default is 100000.
  For N points and a limit M, read point zero and then each ceil(N/M) points.
  The reader warns of a reduction. It checks the memory for positions and colours before allocation.
- The option `color` is `class` (default), `elevation` or `rgb`.
  The first gives a fixed colour per class. Elevation goes from blue to red over the Z bounds.
  The last needs the stored colour of format 2, 3, 7 or 8.
### DICOM image previews

This preview is not a diagnostic image. The input `dicom` is the bytes of one Part 10 file.
The file must have the 128-byte preamble, DICM and the transfer syntax UID in file meta information.
The reader accepts implicit VR little endian, explicit VR in either byte order and DICOM RLE.
It rejects JPEG transfer syntaxes and directory files. It skips sequences with a defined or an
undefined length. It checks the bounds of items, delimiters and elements.
The limits are 32 levels, 100000 elements and items, and 10000 frames.
The limits of source bytes and worker time apply. The decoded data of all frames has a limit
of 64 MiB. Before allocation the image stage checks 32 bytes per pixel against `maxMemoryMb`.

- A grey image uses MONOCHROME1 or MONOCHROME2, with 8 or 16 bits per sample.
  The stored value can be signed. The reader applies the rescale slope and intercept.
  It uses the first centre and width of the file with the DICOM LINEAR rule.
  With no window it uses the range of the stored bits after rescale.
  The options `windowCenter` and `windowWidth` together replace the window. Width is at least 1.
- RGB uses 8 bits per sample and planar configuration 0 or 1. It takes no window.
  For RLE each frame has one fragment. The basic offset table is empty or names each fragment.
  The reader checks each segment against its sample count before it writes a pixel.
- The image outputs are `png`, `webp` and `jpeg`. The option `frame` counts from 1 and defaults to 1.
  The last two outputs also take `quality` and use the browser with the PNG bytes only.
- The `json` output takes no option. The `dicom` schema gives the transfer syntax,
  rows, columns, frame count and photometric interpretation. The only other fields are samples per pixel, bits allocated,
  bits stored, pixel representation and planar configuration. No text from other tags is copied.
  No error or warning gives a tag value. The reader opens no path or URL.
  Identifiers in the pixels stay visible. The check reads the same metadata and checks
  each frame, including the RLE data, with no image output.
### HDF5 and netCDF-4 input

The owner selected a TypeScript reader of a subset for issue 254. The reader adds no runtime dependency.
Give the file bytes to `hdf5` or `netcdf4`. The two inputs have the plots, images and options of classic netCDF.
The `variable` option names a dataset by its path from the root. The `json` output lists the datasets
with their types, dimensions and shapes. The check reads the object graph and checks the data locations.

The subset has superblocks 0 to 3 with eight-byte addresses and sizes, at offset zero.
The reader follows hard links in compact groups and in symbol tables with local heaps and version 1 B-trees.
The reader accepts object headers 1 and 2. The data types are standard integers and IEEE floating-point numbers.
The storage can be compact, contiguous or in chunks with a version 1 B-tree, one chunk or a fixed array.
The filters are shuffle and deflate. A filter mask can omit a filter for one chunk.
For netCDF-4, the attributes `_Netcdf4Dimid` and `_Netcdf4Coordinates` give the dimension names.
The subset excludes external links and files, virtual data, dense links, other filters and other chunk indices.
The reader opens no file and loads no filter. The reader does not verify the metadata checksums.

The reader checks each address and size before use. The depth limit is 32 for groups and 16 for indices.
The limits are 4096 objects, 65536 messages, links or chunks, 10 dimensions per dataset and 16 MiB per chunk.
The total size of the data in chunks after filter removal cannot exceed the smaller of 128 MiB and
the memory limit of the request. The limits of the source and the worker apply.

### 3D PDF

- The output `pdf3d` is a one-page PDF 1.7 file. The output `pdf` stays a drawing.
- Both stream types use the lighting scheme and render mode of PDF 1.7.
  See the [3D view table](https://github.com/pdf-association/arlington-pdf-model/blob/322cf4186d54bbfe1712c81c6bc617da8488904b/tsv/1.7/3DView.tsv).
- Use a right-handed camera frame. The first three vectors point left, up and forward.
  The fourth vector is the eye. The eye plus the orbit distance along the third vector gives the model centre.
  Use a 45 degree field of view on the shorter side and explicit near and far planes.
  Put the near plane at one third of the orbit distance and the far plane at twice that distance.
  Both planes must clear the sphere around the model.
- CAD, STEP, IGES, BREP, STL, GLB, OBJ, 3MF, USDA, USDC and USDZ use the U3D writer. The input options of that writer apply.
- The poster comes from a browser render of the model at 960 by 720 pixels. The page and the annotation use the same image. The page has a fixed title.
- The user must activate the model. The document has no script, attachment, external action or automatic start. The views are front, top, right and isometric.
- The writer checks the output bytes against `maxMemoryMb` before it joins the objects. Each offset of the cross-reference table has ten digits.
- The file makes no claim of PDF/E conformance. That profile needs a separate check against ISO 24517-1.
### Experimental U3D output (issue 266)

The 3D PDF output needs a U3D stream. The cad, step, iges, brep, stl, glb, obj, 3mf, usda, usdc and usdz inputs also give this stream as a file.
The writer uses ECMA-363, third edition, June 2006. Section 9.4.1.2 permits the profile bits for no compression and defined units together.
Each compressed index field then holds a plain little-endian U32. The version field is 0 for compatibility with the IFX reader. The profile remains experimental.
Each mesh has one model and one base mesh with fixed resolution (section 9.6.1). Each face group has a material and a shader.
The scene includes a view and a light. The writer omits textures, animation and vertex colours.
The input limits stay in force. The writer checks block sizes and maxMemoryMb before output allocation.
A person has yet to check the result in another viewer.

The format check used the IFX loader of `ningfei/u3d` at commit `5c141d9`.
The loader rejected the provisional version. With version 0, the loader read the ten cases of the initial test set.
The check read the first mesh and its first diffuse colour in each file.
The cube of `test/unit/u3d.test.ts` gave 12 faces, 8 positions, 12 normals, two materials and a red first material.
The writer now uses version 0 for this profile. The check covers the file structure and data only.

### Model choice in a 3D PDF

The option `modelFormat` takes `u3d` (default) or `prc`. Both choices use the same mesh and poster. For PRC, the page uses PDF 1.7 with Adobe extension level 3. The catalog declares the extension and the 3D stream has subtype PRC. The PRC writer keeps the product tree that the CAD reader supplies. The experimental page has no PDF/E claim.

### PLY summary schema (issue 296, V10-02)

The PLY JSON output keeps its two fields. The object `elements` holds the count of each element in the header.
The count of `vertex` is positive. Each other count is a whole number of zero or more.
The field `triangles` counts triangles after the split of each face. A point cloud gives zero.
Use the input type to select `STRUCTURE_SCHEMAS.ply` or `schemas/ply.schema.json`.
The root exports the type `PlySummary` separately from the tagged union `Structure`.
The summary has no tags for schema, source or version.

### PRC output of the mesh stage (issue 267)

The request for the formats of the roadmap includes exchange of a triangle model with a PRC reader.
The writer targets Adobe PRC 8137. The format reference is the
[declarative schema of prc-rs](https://github.com/ralovich/prc-rs/blob/c275ddd792c710b9ecc34e4e6e3c5d328a3e7e2c/src/prc.json)
(MIT licence, schema version 20261028). [ISO 14739-1:2014](https://www.iso.org/standard/54948.html)
specifies PRC 10001. The writer makes no claim of conformance to that version.

The output format `prc` takes CAD, STEP, IGES, BREP, STL, glTF binary, OBJ, 3MF, USD text and USD packages.
The STEP and IGES readers take `linearUnit`. The other pairs take no option.
The writer gives each mesh a part definition and a tessellation. It keeps the names, face colours,
positions, triangles and normals. It calculates a face normal if the mesh has no normals.
The product tree keeps the groups of the STEP reader. A CAD document gives the result of the solid operations as one part.
The file holds no exact surfaces, product manufacturing information or markups.

The file has one file structure and a model. The writer compresses each section with zlib.
The size check uses `maxMemoryMb` and the 32-bit offset limit of PRC. The mesh limits still apply.
A non-finite coordinate rejects. The writer uses no external file or network request.

## Scieng Universal Model files

The [file specification](scng-files.md) defines the names `.scng` and `.scng.json`.
The separate package entry `./model` reads and converts these files in memory.
The public render pairs stay the same. The file functions use the model core below.

<!-- rule: the-model-core -->
## The model core

P1 supplies an internal model for validation and for the conformance tests.
The [decision record](../../analysis/universal-model/decision.md) defines the terms and the field tables.
The [plan](../plans/2026-12-17-universal-model-plan.md) gives the stop criteria.
The model uses no network access, plug-in, code from a definition or external resource.
The caller of a public operation cannot select a model route before the go decision.
The current structure views keep their integer versions, numbers and media types.

<!-- rule: header-and-versions -->
### Header and versions

The text is a single object. The object has `scieng`, a header with `version` and `minVersion`, and `root`, an element.
Optional fields are `vocabularies`, `source`, `positionEncoding`, `request` and `losses`.
Each vocabulary entry has an id, a version, a minimum version and a boolean `required`.
A header can give a list `mustUnderstand` of features.
Each id resolves in the local registry. No id is a request for a file or a URL.
The seven base ids are `graph`, `data`, `doc`, `chart`, `geom`, `draw` and `unit`.
The core binds `core` without a declaration. The corpus uses the separate vocabulary `test`.

For the core and each known vocabulary the version before the freeze starts at 0.1.
At major zero the reader requires its own version. An incompatible version, a reserved feature,
an unknown required vocabulary or an unknown required feature gives `E_UNSUPPORTED`.
A minimum above the declared version gives `E_INPUT`. Check versions before content.
The reader rejects an unknown field of the current version. Only the forward rules of section 9
of the decision record apply after the freeze. An unknown optional vocabulary stays opaque.
Still check ids, structural limits, nesting and physical chunk ranges there.

<!-- rule: elements-and-scopes -->
### Elements and scopes

An element has a `type` of the form `prefix:kind`. The element can have `id`, `key`, an ordered list of `children`,
typed `props`, namespaced `data`, `ends`, `levels`, `from`, `derived` and `position`.
A definition can have `basePoint`. Omit empty maps and lists in the output, except for `values`,
`dims`, `shape`, `ends` and lists that a vocabulary keeps when empty.
The core kinds are `axis`, `table`, `embed`, `error`, `opaque`, `use`, `comment`, `view` and `unlowered`.

A first walk collects the ids and the scopes. A second walk resolves references.
Use explicit stacks and maps. A scope covers the meaning tree and each level in the tree.
An embed creates a child scope for its own header and root. The root cannot be an embed.
The source at the top has a type and a byte count. It holds no text.
An embedded source can have text or a range into its parent source. The range must fit.
A bad embedded document gives a local error element under the rules of section 11.
An embed with source text uses that text for a new read. No embedded request can enable a network operation.
An opaque element, an unknown optional kind and the text of a formula cannot run code.

The definition of a kind lists its permitted children, properties, role counts and targets.
A reference is an id on the same level or a pair of `up` and `id` in an outer scope.
Each step of `up` goes to a parent. A reference cannot enter a child scope or cross levels.
Each relation end has a role and a reference. A port, properties and a path are optional.
Check required roles, counts and the target kinds after all ids are known.
Follow only the explicit steps of a path. A reference property cannot point into opaque data.
Skip a relation to an opaque element with a loss record.

<!-- rule: placement-and-expansion -->
### Placement and expansion

A `core:use` has one end with role `definition`. Its target kind must permit use.
The graph includes child, level, embedded root and definition edges.
Reject a cycle, also in an unused definition. With an explicit stack, count placed copies
from the drawn tree before any expansion. Count each dimension of a repeat with its positive
whole count and each nested use per copy. Saturate at one above the limit.
For example, two copies of a group that contains a use of three copies cost eight placements.
Check use depth and the separate cost of the flattened result before allocation.

Subtract the base point first. Apply translation, rotation in degrees, scale and matrix
steps in list order. Apply each repeat step in its declared frame.
Resolve each `byUse` value from the nearest use at the same property.
In a copy, change internal references to the ids of that copy. Keep external targets.
Visit children in source order. Never change a definition during expansion.

<!-- rule: axes-quantities-and-tables -->
### Axes, quantities and tables

The unit table holds explicit codes and dimensions. A code requires the unit vocabulary.
A value overrides the nearest frame. A frame overrides a vocabulary default.
A source with a unit outside the table keeps `unitText` and gets a loss record.
A time tick is a unit code and a reduced ratio of two positive 32-bit unsigned integers.
An epoch has an explicit offset. The three forms of time coordinates follow section 6.

A parent declares axes for itself and its descendants through `core:axis` children.
Resolve them before the other children. A name cannot hide an active axis.
An axis gives a length or a shared symbol. Every use of that symbol agrees on the length.
Use a coordinate array or a regular start and step. A table shares its row axis across columns.
An array gives `dtype`, `shape` and `dims`. A local dimension has a leading underscore or a
reserved name such as `xyz`, `rgb` or `corner`.
Check each dimension and the exact product with whole number arithmetic.
Rank zero has one value. A zero dimension gives no values.
Only dense arrays are available in P1. The last dimension changes fastest.
The types are `bool`, `string`, the signed and unsigned integers of 8, 16, 32 and 64 bits,
and the floats of 32 and 64 bits. Each array holds inline values, chunk references or neither.
An absent payload means unread data. Check the shape even for unread data.
Check each inline value and fill with the declared type. A false mask entry means missing.
The physical value is `offset + scale × stored`. The defaults are zero and one respectively.

<!-- rule: levels-and-loss-records -->
### Levels and loss records

A level entry has a name, a node and an origin. Its optional fields are `view`, `input`, `options` and `digest`.
The order is meaning, layout and drawing. No level contains another level.
Only a declared source level can have origin `source`. A cached lowering needs a valid digest.
The digest uses vocabulary ids in place of prefixes. It includes the options of earlier lowered levels. It excludes caller options.
Use the defaults and exclusions of section 10. Stream the canonical array bytes in little-endian order.
Mask out absent places and use the canonical quiet NaN. A change of chunk offsets or codec keeps the digest.
An invalid cache gives a new lowering or a loss record. A `from` link names an element above the current level.
An unresolved link gives a warning. A placeholder preserves paint order and gives a loss when skipped.

An input request records earlier options. The record has no effect on the settings or on live options.
A loss has a code, kind, stage, detail and positive count. Only the read and lower stages persist.
A lower record identifies the level. A path names an id or a JSON pointer.
Positions start at line one, column one and offset zero. The default unit is UTF-16.
A generated value has no source position. Each warning of the engine uses its own text template.
No warning or error message comes directly from the loss text of the input.

<!-- rule: conformance-and-source-coverage -->
### Conformance and source coverage

The reader treats all keys, references, binary lengths, declared sizes and requests as untrusted.
Check quotas before work or allocation. Refuse unknown executable content and external chunks.
A structural failure gives `E_INPUT`. A resource bound gives `E_LIMIT` with its id.
A caller cannot raise limits in the document. Keep each failure local to the input under test.

The fit test uses the fixed 177 outputs. Walk each source value and compare it to the
typed model places and the projection. A copy of a source file inside an opaque value cannot
stand for a typed place. For each format record the byte ranges of syntax, typed content,
opaque content and losses. Check the union against the input length. The default budgets for
opaque content and losses are each five percent of the source bytes. Each exception needs
a reason in the format design. A lower value links back to the element that supplied it.

<!-- rule: model-json-and-text -->
### Model JSON and text

The model reader checks the UTF-8 byte count against `maxModelBytes` before it reads the text. A byte source needs valid UTF-8 without a byte order mark. The scanner uses an explicit stack. It checks the full RFC 8259 grammar before `JSON.parse`. It permits one value and only JSON white space around it. A model document needs an object at the top.

Each object, array, string value, number and literal adds one to the count for `maxJsonValues`. A key adds zero. The top value has depth 1. Each object or array inside another container adds one level. The JSON depth limit is 32,768. Each key and string has a limit of `maxStringBytes` after the scanner decodes the escapes. A limit failure gives `E_LIMIT` before the parse.

Check surrogate pairs after the escape step, also when only one half has an escape. A lone surrogate gives `E_INPUT`. Compare decoded keys in each object, with no change of case or Unicode form. Sort the keys with their source lines to keep the cost at most O(k log k) for k keys. A repeat gives `E_INPUT` at the line of the second key. Thus `{"label":1,"lab\u0065l":2}` fails. Check the escape decoder and the token rules with mutants.

Before the parse, refuse a number token that gives infinity, negative zero or zero from a nonzero significand. The error is `E_INPUT`. For example, `-0`, `-1e-400`, `1e-400` and `1e400` fail. The token `0e20` gives zero.

The text writer uses a stack. It never gives the full document to `JSON.stringify`. The canonical form uses RFC 8785 (JCS) after the type conversions below. Compare object names for the sort by UTF-16 code units. Keep array order. The pretty form uses the same string and number texts. Only spaces, line breaks and key order can differ.

<!-- rule: model-numbers -->
### Model numbers

Use the declared type of the prop, quantity or array. A fill value has the type of the array. These rules apply to the model. The existing JSON views keep their own rules for numbers.

- Write `int64` and `uint64` as decimal strings. Permit zero alone or digits with no initial zero. Permit a minus sign only for a negative signed value. Check at most 19 signed or 20 unsigned digits before the range check with `BigInt`. The signed range is −2^63 through 2^63 − 1. The unsigned range is 0 through 2^64 − 1.
- Other integers are JSON numbers in the range of the type. Counts, byte lengths and byte offsets are integers from 0 through 2^53 − 1. The scale and offset of physical values are finite numbers.
- For `float64` use the ECMAScript number text. For both float types, use the strings `"NaN"`, `"Infinity"`, `"-Infinity"` and `"-0"` for the four special cases. Positive zero is the number `0`.
- For `float32`, convert a finite number with `Math.fround`. Refuse overflow and a nonzero input that gives zero. For the finite result v, try p from 1 through 9. Use the first `String(Number(v.toPrecision(p)))` that gives v after conversion to float32. Thus `0.1` stays `0.1`. The value `3.4028235e38` is valid and `1e-46` fails.

| Float32 value | Positive text | Negative text |
|---|---|---|
| 2^−96 | `1.26217745e-29` | `-1.26217745e-29` |
| 2^87 | `1.54742505e+26` | `-1.54742505e+26` |
| 2^90 | `1.23794004e+27` | `-1.23794004e+27` |

The equality check ignores white space and the order of object keys. It compares keys by code point and typed values with `Object.is`. Thus two NaN values agree and the signs of zero matter. For two finite derived values a and b use `abs(a − b) ≤ 2^−40 × max(abs(a), abs(b), s)`. The function that gives the value specifies s, the largest absolute input in the units of the result. For example, use the longest cell edge for a cell coordinate.

<!-- rule: model-names-and-identity -->
### Model names and identity

Use `Map` or objects with a null prototype for names from a document or definition. Use `Map.get` or `Object.hasOwn` to find an entry. Never copy such maps into plain objects with a spread or `Object.assign`. Refuse `__proto__`, `constructor` and `prototype` in a fixed name slot. These slots include prefixes, kinds, props, data and request names, roles, levels, written ids and axis names. Keep those three names in source keys and open slots.

- A prefix matches `^[a-z][a-z0-9]{0,31}$`. Only the project ids can use the prefixes `core`, `doc`, `graph`, `data`, `chart`, `geom`, `draw` and `unit`. A version has two decimal parts with a dot between them. Each part has one through six digits and no initial zero except zero alone.
- An id or axis name matches `^[A-Za-z0-9_.:#%~/-]{1,1024}$`. Compare ids by byte. Keys keep the original text, including the empty string. Compare keys and open names by code point. An open local name has at most 256 printable code points and no C0, C1 or bidirectional control.
- The root of each scope has id `#root`. Only the root can use this id. Check written ids for grammar and uniqueness across all levels of the scope. Each embedded document has its own scope. Keep written ids. When two documents merge, change ids as necessary and record the loss.

A reader makes ids in document order, each parent first. A vocabulary can declare one set of kinds with unique keys in the scope. For this set, use the key as the id if it passes the id rules. The key must contain none of `/`, `:`, `#` and `%`. An axis uses the same test. Otherwise an axis uses `axis:` and the escaped name.

Other elements use the final parent id, a slash and a segment. Omit the parent id and slash for a child of the root. Start a segment with the prefix, a dot and the escaped local kind. Add a colon and the escaped key. For each further sibling of the same kind and key, add `#1`, `#2` and so on. With no key, use `#` and the count of earlier siblings of the same kind with no key instead of the colon and key. Escape each UTF-8 byte outside `[A-Za-z0-9_.~-]` as a percent sign and two upper-case hexadecimal digits. Level i uses the segment `core.level#i` with its zero-based index. For a path or axis name over 1,024 characters, use `h:` and the first 32 lower-case hexadecimal digits of the SHA-256 of its UTF-8 bytes.

On model input make ids only for added elements and for elements that need an id for a new `from` link. Remove the ids of a replaced level first and keep its index. A copy always uses a path under its use, also in a level. For each occupied candidate try suffixes `~1`, `~2` and so on. Keep a counter for each candidate. Apply the length rule again after each suffix. A parent with no written id gives its final candidate to the child path. Leave the parent without a written id.

| Case in the test vocabulary | Id |
|---|---|
| Root | `#root` |
| `test:node` in the key space with key `a` | `a` |
| Same kind with key `New York` | `test.node:New%20York` |
| Same kind with key `__proto__` | `test.node:__proto__` |
| Same kind with the empty key | `test.node:` |
| First `test:edge` with no key under the root | `test.edge#0` |
| Axes with key `x` under `f` | `f/test.axis:x` and `f/core.axis:x` |
| Two traces with key `x` under `t` | `t/test.trace:x` and `t/test.trace:x#1` |
| First level of `a` | `a/core.level#0` |
| `test.group:` and 1,094 copies of `s` | `h:598b914a3568d94b2bb1988b90b5a7d3` |

Check these vectors with a second implementation. Also test a replaced level, a dropped level, and a child of a parent with a suffix. Test 1,000 copies and a path of 1,024 characters that needs a suffix. Check written ids that equal a candidate with a suffix or hash. Test a copy in a drawing level and a parent with no id with and without a collision.

<!-- rule: limits-of-the-model -->
### Limits of the model

The registry `LIMITS` in `src/limits.ts` gives each limit an id, a stage, a key if applicable and a default.
The id of a limit with a key is its key. An error with code `E_LIMIT` requires a `limit` id.
The worker, a change of the error text and the diagnostic of `check` keep that id.
An old site can use `unregistered` until the phase of its stage. The registry excludes this value.
A test checks the list of those sites. No new site can use that value.

The following keys are internal before the go. Values are positive safe integers.
The maximum is 2^53 − 1 unless a row gives a smaller bound.
An unknown key or a value outside its range gives `E_CONFIG`.
The budgets apply to the whole document unless a row names a smaller part.

| Keys | Defaults in the order of the keys | What counts |
|---|---|---|
| `maxModelBytes`, `maxJsonValues`, `maxStringBytes` | 64 MiB, 8,000,000, 10 MiB | The JSON region, each JSON value and one key or string in UTF-8 |
| `maxModelDepth`, `maxModelElements` | 288 (maximum 1,024), 1,000,000 | Depth in each id scope from 1 at the root, and elements over all levels and scopes |
| `maxEnds`, `maxVocabularies`, `maxAxes` | 1,024, 64, 1,024 | Ends per relation, vocabulary entries and axes on a path |
| `maxArrayDim`, `maxArrayElements` | 2^31 − 1 each | Each length and the exact product of the dimensions, even for an array without values |
| `maxChunks`, `maxInlineBytes` | 65,536 (maximum 2^24), 1 MiB | Chunk entries and the text of one inline array |
| `maxUseDepth`, `maxExpansion` | 16, 500,000 | Use depth or path length, and placed copies with repeats |
| `maxEmbeds`, `maxEmbedDepth` | 64, 4 | Embeds with repeats and nested embeds |
| `maxSourceBytes` | 10 MiB | Keys, free text and embedded sources in UTF-8. For a [source file](source-files.md) count the original bytes. A writer that expands a copy counts its canonical text and decoded chunks again before expansion. |
| `maxWarnings`, `maxReportErrors` | 100 each | Warnings and errors before the final count of more items |

Three fixed bounds have no key. The ids are `maxJsonDepth` for 32,768 nested objects and arrays,
`maxArrayRank` for 32 dimensions and `maxFromLinks` for 16 links on one lowered element.

The heap limit of a worker excludes array buffers and WebAssembly memory.
For a model input or a container output, reserve `maxArrayBytes` first.
The default is one quarter of `maxMemoryMb` rounded down to a whole MiB.
An explicit value in bytes must be at least 1 MiB and leave at least 16 MiB for the heap.
Count the container buffer, decodes, copies and output once each. A view of a counted buffer adds no bytes.
An array of chunked strings also costs 96 bytes per value.
The worker heap gets `maxMemoryMb` minus the reserve rounded up to whole MiB.
A default reserve that leaves less than 16 MiB gives `E_LIMIT` with id `maxMemoryMb` before the worker starts.
WebAssembly keeps its own bound. Bun needs the explicit counters because it ignores the worker heap setting.

The default of `maxMemoryMb` is 2,048 MiB and its minimum is 16 MiB.
The grammar bounds an id or an axis name at 1,024 characters and an open key at 256 code points.
For raster content the fixed bounds are 4 MiB per image, 8,192 pixels per side, and 16,777,216 pixels per image.
One document holds at most 256 images and 16 MiB of images. The target stage bounds the cost of the expanded content.
A stage without a count limit uses `maxModelElements`.
The text rules of the engine apply to quoted text. A list in a message shows at most eight items before the remaining count.
The time targets on Node and Bun are under 5 s for a digest and under 10 s for validation at each limit shape.

<!-- rule: the-container-bytes -->
### The container bytes

The container starts at version 0.1. It follows sections 7, 9, 15 and 17 of the [decision record](../../analysis/universal-model/decision.md). All offsets start at byte zero of the input view. A chunk cannot name a path or a URL.

Read the 64-byte header in this order. A short header or a bad signature gives `E_INPUT`. All numbers in the header have little-endian order.

| Start | Field | Check |
|---|---|---|
| 0 | Eight signature bytes | `89 53 43 4e 47 0d 0a 1a` |
| 8 | Two unsigned 16-bit numbers | Major and minor. At major 0 only the exact version passes. A different major or a different version at major 0 gives `E_UNSUPPORTED`. |
| 12 | One unsigned 32-bit word | No flag exists yet. A set bit gives `E_INPUT`. After the freeze, in a later minor version only, bits 0 to 15 give `E_UNSUPPORTED` with the bit number. Bits 16 to 31 give one warning. |
| 16 | JSON offset and length | The offset is 64. The length includes the spaces at the end. |
| 32 | Binary offset and length | The offset equals the end of the JSON region. An empty region has this same offset and length zero. |
| 48 | Trailer offset and length | Both are zero. Only a later minor version after the freeze with an ignorable bit can have a nonempty trailer. It starts at the end of the binary region. |

Read each region pair as two unsigned 64-bit integers with `getBigUint64`. Check each sum as a `BigInt` before conversion. The last region ends at the file length. Check the file against `maxArrayBytes` before the worker starts. Check the padded JSON length against `maxModelBytes`.

The JSON region holds one object in UTF-8 without a BOM. The last byte of the object is the closing brace. Add the least number of spaces (0 to 63) to reach a multiple of 64. A final line feed, a tab or a full block of spaces fails. Use a fatal decoder and report the file offset of bad UTF-8. Run the model scanner and rows 1 to 5 of the version table before chunk checks.

A chunk reference is an object with its own `offset`, `length` and `decodedLength` fields. Each value is a safe whole number. The two lengths are positive. The offset is absolute and a multiple of 64. A known chunk also requires `codecs` and `checksum`. Its optional `endian` is `little` by default or `big`. Accept extra keys subject to the version rules. Refuse `grid` with `E_UNSUPPORTED`.

- A numeric or boolean array has `chunks: [ref]` for one dense run in C order. Its decoded length equals the product of the shape times the element width. Each boolean byte is 0 or 1. An array with zero values uses `values: []`.
- A packed mask has `mask: {chunks: [ref]}`. Its length is the value count divided by eight, rounded up. The low bit comes first. A set bit means valid. Unused high bits are zero.
- A string array has `chunks: {offsets: ref, bytes: ref}`. The unsigned 32-bit offsets have one more entry than the value count. They start at zero, never decrease and end at the decoded byte count. Omit `bytes` exactly when this count is zero. Decode each interval as fatal UTF-8. A split character fails. The byte count cannot exceed 4,294,967,295.
- A table stores each shared reference once in `recordChunks`. A column uses `chunks: {record: i, byteOffset: b, byteStride: s}` with a zero-based index. Columns of one record have the same positive stride and row count. Each fixed-width field fits inside the stride and no two fields overlap. The chunk holds exactly the row count times the stride in decoded bytes. Use a byte view for an unaligned field.

Find each reference in the whole tree, including extra keys. A dropped embed with source text cannot have a reference in its dropped subtree. Count all references against `maxChunks`. Sort by offset. The first chunk starts at the binary offset. Each next chunk starts at the first multiple of 64 at or after the previous end. Fill each gap with zero bytes. Use the same rule for the end of the binary region. Reject an overlap, an extra block, a nonzero pad byte or a range outside the binary region. With no chunks the binary length is zero.

The reader skips the codec and checksum of opaque data, unknown fields, dropped levels and unknown optional elements. Their stored bytes still count. For all other references check the complete cost before the first decode. Charge the file once, 96 bytes per chunked string value and one decoded length per compressed chunk or necessary copy. An uncompressed aligned view costs zero extra bytes. A byte swap and an alignment fix use the same copy. Include the byte offset of the input view in the alignment check. Apply `maxArrayBytes` to the sum. A bound failure gives `E_LIMIT` with the limit name. An allocation failure names `maxArrayBytes`.

An empty codec list requires equal lengths. The only other list is `[{"name":"deflate"}]`. A reserved codec, chain or `params` gives `E_UNSUPPORTED`. Use RFC 1950 and `inflateSync` with `info: true` and `maxOutputLength` equal to the decoded length. Require exact input consumption and exact output length. Excess output gives `E_LIMIT`. A short output or trailing data gives `E_INPUT`. Before a swap, compare `checksum` with `sha256:` and the 64 lower-case hexadecimal digits of SHA-256 of the decoded bytes. Swap bytes with integer operations. Each other malformed field or mismatch gives `E_INPUT`.

The writer uses no codec by default. It copies stored bytes and uses the canonical NaN of section 10 for computed values. Compute the padded JSON length with zero offsets first. Assign offsets, write the text again and repeat if the padded length grows. Decimal offsets only grow and each has at most 16 digits. Charge the output buffer once and run the reader checks on it before return.

<!-- rule: internal-container-interface -->
#### Internal container interface

The module `src/model/container.ts` has no public export from the package. The model reader supplies the scanner and the rules for each reference. Keep that interface separate from the codecs.

- `readContainer(input, limits, scan)` takes a byte view, the three limits above and a callback. The reader returns the scanned model, a map of reference objects to decoded byte views and the total charged bytes.
- `scan(text)` checks the JSON and model versions. The callback returns `{model, uses}`. The map `uses` keys each known reference by object identity. Its entry gives the expected decoded length, element width and count of string values to charge. A missing entry marks a skipped reference. The container walks the whole model independently to check coverage of the binary region.
- `writeContainer(model, chunks, limits, scan)` takes a private model tree and a map from its reference objects to stored bytes in file order. The writer sets the offsets, lengths, checksum and empty codec list. The writer returns one checked byte view. No stage can fetch external data through this interface.

The negative vectors include an empty binary region at offset zero, 64 final spaces and two dense references in one array. Other cases are a mask with a set tail bit, a string offset inside a character and overlapping fields in a shared record. Each gives `E_INPUT`. A file one byte over the array budget gives `E_LIMIT`.

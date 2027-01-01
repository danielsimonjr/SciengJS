# sciengjs overview

`@danielsimonjr/sciengjs` renders science and engineering sources on the local machine.
Use the [public API](API.md) to check sources, render documents and query available conversions.

The [pair table](../../src/pairs.ts) lists conversions. The [registry](../../src/registry.ts) selects an implementation.
The [architecture guide](ARCHITECTURE.md) explains the worker boundary.
See [components](COMPONENTS.md) for module responsibilities and [data flow](DATAFLOW.md) for request paths.

## What the engine does

- It accepts a source and an output format. The render returns the bytes, the MIME type, the backend name and the warnings.
- It rejects an unsupported pair with `E_UNSUPPORTED`. It never falls back to another format.
- The engine draws Mermaid class, state and sequence diagrams itself. The graph stage draws a class diagram and a state diagram. The engine draws a sequence diagram with its own layout. Other Mermaid diagram types go to the browser stage, which runs the pinned Mermaid build.
- The engine treats input as untrusted. See [SVG sanitisation](DATAFLOW.md#the-svg-sanitiser) and [browser isolation](DATAFLOW.md#the-browser-stage).
- A worker executes the backend. Eligible backends can reuse a worker.
- Call options override environment variables, file settings and defaults, in that order.

## Layout

| Path | Content |
|---|---|
| `src/index.ts` | The public entry point for `render`, `renderAll`, `check`, `capabilities`, `loadConfig` and the shared types. |
| `src/core.ts` | The render and capability logic, with an injectable registry. |
| `src/config.ts` | The configuration loader. |
| `src/assets.ts` | The asset folder: the check of `assetsUrl`, the bundled font path, and the reads of the font and the WASM file. |
| `src/types.ts` | The input types, the output formats and the request and result types. |
| `src/version.ts` | The engine version. The build writes it. Do not edit it by hand. |
| `src/errors.ts` | `RenderError`, its eight codes and `isRenderError`. |
| `src/registry.ts` | The stage registry: a map from `type:format` to a backend module. |
| `src/pairs.ts` | The table of supported pairs and their stages. |
| `src/svg/` | `safe.ts`: the SVG text escape and the SVG sanitiser that the stages share. |
| `src/worker/` | The worker pool, worker entry, protocol and lifecycle controls. |
| `src/graph/` | The graph stage: the DOT to SVG wrapper, the image attribute scanner, the text helpers of the DOT adapters and the backends (SVG, PNG and PDF). |
| `src/raster/` | The raster stage: SVG to PNG through resvg, and the font check. |
| `src/mermaid/` | The Mermaid stage: the header and option reader, the parsers of the class, state and sequence diagrams, the DOT builders, the sequence layout, the SVG render, and the route of the other diagram types to the browser stage. |
| `src/math/` | The math stage: LaTeX math to SVG through MathJax, and the SVG, PNG and PDF backends. |
| `src/plot/` | The plot stage: the reader of the Plotly JSON subset, the tick algorithm, the control plots, and the SVG, PNG, PDF and HTML backends. |
| `src/sysml/` | The SysML stage: the tokenizer and parser of the SysML v2 subset, the bdd, ibd and requirements views to DOT, the SVG render, and the SVG, PNG and PDF backends. |
| `src/xml/` | The strict XML reader that the BPMN stage and the DMN stage share. It rejects a DOCTYPE and each entity declaration, and it has limits. |
| `src/bpmn/` | The BPMN stage: the mapper of the BPMN 2.0 subset, the DOT writer, the SVG render, and the SVG, PNG and PDF backends. |
| `src/dmn/` | The DMN stage: the mapper of the DMN subset, the DOT writer of the requirements diagram, the layout and the SVG writer of a decision table, the SVG render, and the SVG, PNG and PDF backends. |
| `src/scxml/` | The SCXML stage: the mapper of the State Chart XML subset on the strict XML reader of `src/xml/`, the DOT writer, the graph structure, the SVG render, and the SVG, PNG, PDF and JSON backends. |
| `src/dxf/` | The DXF stage: the reader of ASCII DXF, the block expansion, the arc geometry, the page and the SVG writer of a drawing, and the SVG, PNG, PDF and JSON backends. |
| `src/cmmn/` | The CMMN stage: the mapper of the CMMN 1.1 subset on the strict XML reader of `src/xml/`, the DOT writer, the graph structure, the SVG render, and the SVG, PNG, PDF and JSON backends. |
| `src/modelica/` | The Modelica stage: the tokenizer and the parser of the Modelica subset, the bounded reader of a placement, the graph of each view, the DOT writer, the scale of the placement layout, the SVG render, and the SVG, PNG, PDF and JSON backends. |
| `src/newick/` | The Newick stage: the reader of the Newick grammar, the layout and the SVG writer of a tree, and the SVG, PNG, PDF and JSON backends. |
| `src/network/` | The network stage: the GraphML reader, the GEXF reader, the graph model, the label selection, the DOT writer, the structure output, the SVG render, and the SVG, PNG, PDF and JSON backends. |
| `src/geojson/` | The GeoJSON stage: the reader of a GeoJSON text, the projections and the fit of a map, the SVG writer, and the SVG, PNG, PDF and JSON backends. |
| `src/wavedrom/` | The WaveDrom stage: the reader of the WaveJSON subset, the layout and the SVG writer of a timing diagram, and the SVG, PNG and PDF backends. |
| `src/vcd/` | The VCD reader of the WaveDrom stage: the reader of a four-state value change dump, the sampling of a window to the rows of a timing diagram, the waveform structure, and the SVG, PNG, PDF and JSON backends. |
| `src/tex/` | The tex stage: the own WASM build of `tex.web` with `etex.ch`, the bundle download and check, the package detection, the preamble reader, the file tree and host of the engine, the DVI to SVG converter, and the SVG, PNG and PDF backends. `bundles.json` pins the bundles. `libraries.json` lists the TikZ and pgf libraries. |
| `src/browser/` | The browser stage: the Chrome DevTools Protocol client, the browser flags and profile, the refusing proxy, the pins for Mermaid, Plotly Basic and fourJS Math, the page render, and the PNG and PDF backends. |
| `src/html/` | The html stage: HTML to Markdown through parse5, the image download, and the md backend. |
| `src/molecule/` | The molecule code of the mesh stage: the XYZ, PDB and CIF readers, the cell matrix, the element table, the bond search on a grid of cells, the builder of the mesh of spheres and cylinders, and the JSON backend. |
| `src/mesh/` | The mesh stage. It holds the STEP, IGES and BREP reader through occt-import-js, the CAD document reader, the builder functions and the solid operations through manifold-3d. It also holds the writers for glTF binary, STL, 3MF and DXF, the WebGL 2 viewer page, the design-for-manufacture report, the drawing, and the backends with their output limits. |
| `assets/` | The package includes the raster font, licence texts, resvg and kernel WASM files, Mermaid and eight fourJS Math modules. |
| `scripts/` | `prepare-build.mjs` writes `src/version.ts` and compiles the kernels. It copies resvg, Mermaid, the viewer modules and the structure schemas. `mermaid-licenses.mjs` writes `assets/licenses/mermaid-bundle.txt`. |
| `tools/tex/` | The tools that build the TeX programs, the format and the bundles from the pinned sources. |
| `site/` | The [website and API reference](../README.md#website). Run `bun run docs:site` to generate both pages. Git ignores the output. |
| `test/scripts/site.test.mjs` | The test checks the example, public exports and links. It compares the pages from two builds. |
| `test/unit/` | Unit tests of each module. |
| `test/corpus/` | The DOT, Mermaid, TikZ and mesh corpora: each source and its expected output. |
| `test/integration/` | The tests that need a browser or a TeX build. |
| `test/node/` | The Node tests and gate scripts for the built package. |
| `test/tex-tools/` | The tests of the TeX build tools. |
| `test/mutation/` | The mutation runner and its mutant lists. |
| `test/support/` | Test-only helpers: the SVG comparison, the Bun global scan, the network guard, the page checker, the TeX engine loader and the stub backends. |
| `test/smoke/smoke.mjs` | The Node smoke test of the built package. |

## Verification

Run `bun run tools:deps` to regenerate the [reports](../README.md).
Run `bun run docs:check` to compare the claims with a fresh graph.
The generated report `docs/architecture/file-inventory.json` lists the tracked files in the census.

| Claim | Value | Source |
|---|---|---|
| totalSourceFiles | generated | repo-tools map |
| totalLinesOfCode | generated | repo-tools map |
| totalExports | generated | repo-tools map |
| totalTypeOnlyImports | generated | repo-tools map |
| totalModules | generated | repo-tools map |
| entryRoots | generated | repo-tools map |

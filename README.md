# SciengJS

> A local rendering engine for science and engineering diagrams, in TypeScript.

[![npm](https://img.shields.io/npm/v/@danielsimonjr/sciengjs)](https://www.npmjs.com/package/@danielsimonjr/sciengjs)
[![CI](https://github.com/danielsimonjr/sciengjs/actions/workflows/ci.yml/badge.svg)](https://github.com/danielsimonjr/sciengjs/actions/workflows/ci.yml)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-blue)](LICENSE)

[Website](https://danielsimonjr.com/SciengJS/) · [API reference](https://danielsimonjr.com/SciengJS/api/) · [Buy me a coffee](https://buymeacoffee.com/danielsimonjr)

SciengJS turns diagram source into images on your own machine. It sends no source to a web service. Each render runs in a worker thread with a time limit and a memory limit, so a bad input cannot hang or crash the caller.

## What this release does

This release holds 56 input types, 23 output formats and 566 pairs. The section "Supported pairs" lists each pair. **Lean 4** and **YAML** each have all 23 outputs. The input types are **Graphviz DOT**, **Mermaid** (every diagram type), **LaTeX math**, **TikZ** (with circuitikz, tikz-cd and chemfig) and **Plotly plots**. A **CSV** or **TSV** table of numbers gives a plot. A **Touchstone** file gives a plot of its network parameters. A **JCAMP-DX** spectrum gives a plot. A **SMILES** text or a V2000 **Molfile** gives the drawing of a chemical structure. An **SD file** (`sdf`) of many Molfiles gives one structure or a grid of structures. The other input types are **SysML v2** (a textual subset), **WaveDrom** timing diagrams, **VCD** waveform dumps and **BPMN 2.0** process diagrams. **DMN** decision models, **Newick** trees, **GraphML** and **GEXF** network graphs, presentation **MathML**, **DXF** drawings and **HTML** are input types too. LaTeX math also gives MathML text. A **GeoJSON** text gives a map of its features. A **WKT** text and a **GPX** file give a map on the same stage. An **SCXML** file gives the drawing of a state chart. A **CMMN** file gives the drawing of a case plan model. A **Modelica** text (a subset) gives the connection diagram of a model. A **Markdown** document, an **MDZ** archive and a **Jupyter notebook** (`ipynb`) give a page. The CAD input types are the CAD files **STEP**, **IGES** and **BREP**, and **CAD documents** (a CSG model in JSON). The mesh file input types are **STL** (binary or ASCII), **glTF binary** (`glb`), **Wavefront OBJ**, **PLY** and **3MF**. A **LAS** tile gives a point cloud. The mesh stage also reads **USD text** (`usda`), **binary USD** (`usdc`) and **USD packages** (`usdz`). An **XYZ** file or a **PDB** file of atom positions gives a molecule in the 3D viewer. A **CIF** file gives a crystal with its unit cell. A **FITS** file of astronomy data gives a grey image and its header cards as data. A **CDF** file of space physics data gives a plot of its variables, and the list of its variables as data. The DXF drawing of a CAD file takes the option `z` only, and its coordinates are in millimeters. The option `linearUnit` of STEP and IGES sets the unit of the GLB: `millimeter` (the default), `centimeter`, `meter`, `inch` or `foot`. The reader converts the length unit that the file declares. A unit that the reader cannot convert rejects with `E_UNSUPPORTED`, and the message names the unit. The first TikZ drawing downloads the TeX bundles. Saving the source as a model needs no bundles. The browser stage draws the Mermaid types other than class, state and sequence, and every PDF.

| Input | Output | Engine |
|---|---|---|
| DOT | SVG | Graphviz 16.1.3, compiled to WASM (`@viz-js/viz`) |
| DOT | PNG | Graphviz, then resvg compiled to WASM (`@resvg/resvg-wasm`), with a bundled font |
| Mermaid (class, state, sequence) | SVG | The engine's own parsers and layouts. Class and state diagrams go through Graphviz. |
| Mermaid (class, state, sequence) | PNG | The same SVG, then resvg compiled to WASM (`@resvg/resvg-wasm`), with a bundled font |
| Mermaid (all other types) | SVG, PNG, PDF | The pinned Mermaid 11.17.2 build in the browser stage. The engine serves the build from the package. |
| DOT, Mermaid | PDF | The SVG, printed by the browser stage |
| HTML | PNG, PDF, MD, MDZ | The browser stage for PNG and PDF; the engine's own converter on `parse5` for Markdown |
| Every native input | SCNG, MODEL | The source file writer and the universal model codec. |
| Each input type that has PNG | WebP, JPEG | A screenshot of the browser stage. The section "WebP and JPEG" gives the rules. |
| Markdown document with diagram blocks | HTML, PDF, MDZ | The engine's own Markdown reader; each diagram block goes to its stage and becomes an inline SVG; PDF through the browser stage |
| MDZ archive | MD, HTML, PDF, SVG, PNG, WEBP, JPEG, JSON, SCNG, MODEL | The offline reader checks the archive and keeps its resources in memory |
| Jupyter notebook (`ipynb`, format 4) | HTML, PDF, Markdown, MDZ | The engine's own notebook reader; no code runs; a Markdown cell goes through the Markdown reader; a stored PNG or JPEG becomes a `data:` image after its checks; PDF through the browser stage |
| STEP, IGES, BREP | GLB, USDA, USDZ, U3D, PDF3D, PRC, HTML, PNG, WEBP, JPEG, DXF, SVG, PDF, SCNG, MODEL | OpenCascade, compiled to WASM (`occt-import-js`); a WebGL viewer with fourJS Math; the engine's own USD writer; the DXF outline through `manifold-3d`; the SVG is a third-angle drawing with no browser; the PDF is the same drawing through the browser stage |
| STL (binary or ASCII) | GLB, USDA, USDZ, U3D, PDF3D, PRC, HTML, PNG, WEBP, JPEG, DXF, SVG, PDF | The engine's own reader, with no other package; a WebGL viewer with fourJS Math; the engine's own USD writer; the DXF outline and the third-angle drawing through `manifold-3d` |
| glTF binary (`glb`) | STL, USDA, USDZ, U3D, PDF3D, PRC, HTML, PNG, WEBP, JPEG, DXF, SVG, PDF | The engine's own reader, with no other package. The reader reads the buffer in the file only and makes no request. |
| Wavefront OBJ (text) | GLB, STL, USDA, USDZ, U3D, PDF3D, PRC, HTML, PNG, WEBP, JPEG, DXF, SVG, PDF | The engine's own reader, with no other package. The reader reads no material file. |
| PLY | GLB, STL, HTML, PNG, WEBP, JPEG, SVG, PDF, JSON | The engine reads ASCII and binary data. A point cloud gives GLB, HTML, PNG and JSON only. |
| 3MF | GLB, STL, USDA, USDZ, U3D, PDF3D, PRC, HTML, PNG, WEBP, JPEG, DXF, SVG, PDF | The engine's own ZIP reader with size limits, and the strict XML reader for the model part. The reader inflates with `node:zlib`. |
| USD text (`usda`) | GLB, STL, USDZ, U3D, PDF3D, PRC, HTML, PNG, WEBP, JPEG, DXF, SVG, PDF | The engine's own reader of a subset of the USD text form, with no other package. The reader opens no other file and makes no request. See the section "USD input". |
| USD package (`usdz`) | GLB, STL, USDA, U3D, PDF3D, PRC, HTML, PNG, WEBP, JPEG, DXF, SVG, PDF | The engine's own ZIP reader (the reader of 3MF), for stored entries only, with no other package. The first entry can be a USD text file or a supported binary USD layer. |
| Binary USD (`usdc`) | GLB, STL, USDZ, U3D, PDF3D, PRC, HTML, PNG, WEBP, JPEG, DXF, SVG, PDF | The engine reads a subset of the crate format. See "USD input". |
| FITS file (`fits`) | PNG, WEBP, JPEG, JSON, SVG, PDF, HTML | The engine's own reader and its own PNG writer, with no other package; a table through the plot stage; WEBP, JPEG and PDF through the browser stage. See the section "FITS files". |
| LAS point cloud (`las`) | HTML, PNG, WEBP, JPEG, GLB, JSON | LAS 1.2 to 1.4, formats 0 to 3 and 6 to 8. Use small files or tiles within `maxSourceBytes`. No LAZ. |
| DICOM image (`dicom`) | PNG, WEBP, JPEG, JSON | Local preview of one grey or RGB frame. See the section "DICOM images". |
| CDF file (`cdf`) | SVG, PNG, WEBP, JPEG, PDF, HTML, JSON | The engine's own reader of CDF versions 2 and 3, with no other package; the plotter for a figure of the variables; WEBP, JPEG and PDF through the browser stage. See the section "CDF files". |
| HDF5 (`hdf5`) and netCDF-4 (`netcdf4`) | SVG, PNG, WEBP, JPEG, PDF, HTML, JSON | The engine reads a subset of numeric datasets. See "HDF5 and netCDF-4 files". |
| Classic netCDF (`netcdf`) | SVG, PNG, WEBP, JPEG, PDF, HTML, JSON | The engine reads the classic formats CDF-1, CDF-2 and CDF-5. This input differs from NASA CDF (`cdf`). |
| CAD document | GLB, STL, 3MF, USDA, USDZ, U3D, PDF3D, PRC, HTML, PNG, WEBP, JPEG, DXF, MD, MDZ, SVG, PDF, JSON, SCNG, MODEL | The engine's own reader; the solid operations through `manifold-3d` (WASM); the engine's own USD writer; the MD report checks the design for manufacture; the SVG is a third-angle drawing with no browser; the PDF is the same drawing through the browser stage |
| VCD value change dump (four-state) | SVG, PNG, WEBP, JPEG, PDF, JSON | The engine's own reader samples a window of the dump; the WaveDrom stage draws it. See the section "VCD". |
| SCXML state chart | SVG, PNG, WEBP, JPEG, PDF, JSON | The engine's own mapper on its strict XML reader, then Graphviz. The engine never runs the chart. See the section "SCXML". |
| CMMN case model | SVG, PNG, WEBP, JPEG, PDF, JSON | The engine's own mapper on its strict XML reader, then Graphviz. The engine never runs the case. See the section "CMMN". |
| Modelica model (a subset of Modelica 3.6) | SVG, PNG, WEBP, JPEG, PDF, JSON | The engine's own tokenizer and parser, then Graphviz. The engine draws the structure and never simulates the model. See the section "Modelica". |
| LaTeX math | SVG, PNG, MathML | MathJax 4 (`@mathjax/src`). Each glyph is a path, so the SVG needs no font. PNG through resvg; PDF through the browser stage. See the section "Math". |
| Presentation MathML (`mathml`) | SVG, PNG, PDF | MathJax 4, the same path as LaTeX math. PDF through the browser stage. See the section "MathML". |
| Plotly figure (`plot`), CSV, TSV, Touchstone, JCAMP-DX | SVG, PNG, PDF, HTML, JSON | The engine's own readers and its own plotter for the SVG, with no network request; PNG through resvg. The HTML page loads the pinned Plotly Basic build with an integrity hash. PDF through the browser stage. See the section "Plots". |
| SMILES, Molfile (V2000), SD file (`sdf`) | SVG, PNG, PDF, JSON (`sdf` only) | OpenChemLib (`openchemlib`) for the layout and the drawing; PNG through resvg; PDF through the browser stage. See the section "Chemical structures". |
| XYZ, PDB, CIF | GLB, HTML, PNG, WEBP, JPEG, JSON | The engine's own readers; each atom is a sphere and each bond a cylinder in the mesh stage; a WebGL viewer with fourJS Math; PNG through the browser stage. See the section "Molecules and crystals in three dimensions". |
| WaveDrom (WaveJSON) | SVG, PNG, PDF | The engine's own renderer of a subset; PNG through resvg; PDF through the browser stage. See the section "WaveDrom". |
| BPMN 2.0 process diagram | SVG, PNG, WEBP, JPEG, PDF | The engine's own mapper on its strict XML reader. A file with complete diagram positions keeps its layout through the engine's own SVG writer. For each other file, Graphviz sets the layout. See the section "BPMN". |
| DMN decision model | SVG, PNG, WEBP, JPEG, PDF, JSON, MD, MDZ | The engine's own mapper on its strict XML reader. Graphviz draws the requirements diagram, and the engine's own writer draws a decision table. The engine never evaluates an expression. See the section "DMN". |
| Newick tree | SVG, PNG, WEBP, JPEG, PDF, JSON | The engine's own reader and its own layout. See the section "Newick". |
| GraphML, GEXF network graph | SVG, PNG, WEBP, JPEG, PDF, JSON | The engine's own readers on its strict XML reader, then Graphviz. See the section "GraphML and GEXF". |
| GeoJSON, WKT, GPX | SVG, PNG, WEBP, JPEG, PDF, JSON | The engine's own readers and its own projections, with no background tiles and no network request. See the sections "GeoJSON" and "WKT and GPX". |
| DXF drawing (ASCII or binary) | SVG, PNG, WEBP, JPEG, PDF, JSON | The engine's own reader and its own SVG writer. See the section "DXF". |
| Each input type with a `json` pair (36 types) | JSON (experimental) | The parsed source as data, with no drawing. The section "Supported pairs" lists the types, and the section "Structure output" gives the schemas. |
| SysML v2 (a textual subset) | SVG, PNG, PDF | The engine's own parser and views, then Graphviz; PDF through the browser stage |
| TikZ picture, circuitikz, tikz-cd, chemfig, mhchem, bussproofs, AMS math | SVG, PNG, PDF | An own WASM build of `tex.web` with `etex.ch`; the bundles download on first use (`SCIENG_TEX_BUNDLE_URL`, `SCIENG_CACHE_DIR`) and each has a pinned sha256; PNG through resvg; PDF through the browser stage |

- **No network.** The DOT and Mermaid paths make no network request. The browser stage starts Chrome or Chromium from `SCIENG_BROWSER` with a new profile. Its flags stop every connection out of the host, also WebRTC and QUIC over UDP. A script removes the WebRTC interfaces from each page. The client refuses every request except the page and the pinned builds. A page that the engine builds from its own SVG has a Content-Security-Policy that blocks script and every load. CI checks the browser process tree on Linux, macOS and Windows.
- **Unsafe attributes are removed.** The engine removes each `image` and `stylesheet` attribute before the layout and gives a warning for each one. A DOT file cannot make the engine or a browser fetch a file or a URL. A `URL` attribute stays as a link in the SVG.
- **The same text on every machine.** PNG text uses the bundled Liberation Serif font, not the fonts of the host. The engine gives a warning when the drawing asks for bold, italic or a character that the font does not have.
- **Limits.** Each render has a time limit, a source size limit and a heap limit. A PNG has a pixel limit of 1024 MB.
- **Typed errors.** A failed render rejects with a `RenderError` that has a code. The engine never falls back to another format.
- **Pinned runtime dependencies** only: `@viz-js/viz`, `@resvg/resvg-wasm`, `@mathjax/src`, `parse5`, `occt-import-js`, `manifold-3d` and `openchemlib`. No native module and no Python.

Each later release adds one input type. The [Roadmap](#roadmap) lists them.

## Supported pairs

The registry `src/pairs.ts` holds these pairs. The call `capabilities` reports the same list and tells which pairs are ready on this host.

| Input type | Output formats |
|---|---|
| `dot` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `json`, `scng`, `model` |
| `mermaid` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `json`, `scng`, `model` |
| `math` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `mathml`, `scng`, `model` |
| `tikz` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `scng`, `model` |
| `plot` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `html`, `json`, `scng`, `model` |
| `csv` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `html`, `json`, `scng`, `model` |
| `tsv` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `html`, `json`, `scng`, `model` |
| `jcamp` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `html`, `json`, `scng`, `model` |
| `smiles` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `scng`, `model` |
| `mol` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `scng`, `model` |
| `sdf` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `json`, `scng`, `model` |
| `sysml` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `json`, `scng`, `model` |
| `wavedrom` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `scng`, `model` |
| `vcd` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `json`, `scng`, `model` |
| `bpmn` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `scng`, `model` |
| `scxml` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `json`, `scng`, `model` |
| `cmmn` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `json`, `scng`, `model` |
| `modelica` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `json`, `scng`, `model` |
| `touchstone` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `html`, `json`, `scng`, `model` |
| `newick` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `json`, `scng`, `model` |
| `dmn` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `json`, `md`, `mdz`, `scng`, `model` |
| `mathml` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `scng`, `model` |
| `graphml` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `json`, `scng`, `model` |
| `gexf` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `json`, `scng`, `model` |
| `geojson` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `json`, `scng`, `model` |
| `wkt` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `json`, `scng`, `model` |
| `gpx` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `json`, `scng`, `model` |
| `dxf` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `json`, `scng`, `model` |
| `step` | `html`, `png`, `webp`, `jpeg`, `glb`, `usda`, `usdz`, `u3d`, `pdf3d`, `prc`, `dxf`, `svg`, `pdf`, `scng`, `model` |
| `iges` | `html`, `png`, `webp`, `jpeg`, `glb`, `usda`, `usdz`, `u3d`, `pdf3d`, `prc`, `dxf`, `svg`, `pdf`, `scng`, `model` |
| `brep` | `html`, `png`, `webp`, `jpeg`, `glb`, `usda`, `usdz`, `u3d`, `pdf3d`, `prc`, `dxf`, `svg`, `pdf`, `scng`, `model` |
| `stl` | `html`, `png`, `webp`, `jpeg`, `glb`, `usda`, `usdz`, `u3d`, `pdf3d`, `prc`, `dxf`, `svg`, `pdf`, `scng`, `model` |
| `glb` | `html`, `png`, `webp`, `jpeg`, `stl`, `usda`, `usdz`, `u3d`, `pdf3d`, `prc`, `dxf`, `svg`, `pdf`, `scng`, `model` |
| `obj` | `html`, `png`, `webp`, `jpeg`, `glb`, `stl`, `usda`, `usdz`, `u3d`, `pdf3d`, `prc`, `dxf`, `svg`, `pdf`, `scng`, `model` |
| `3mf` | `html`, `png`, `webp`, `jpeg`, `glb`, `stl`, `usda`, `usdz`, `u3d`, `pdf3d`, `prc`, `dxf`, `svg`, `pdf`, `scng`, `model` |
| `ply` | `html`, `png`, `webp`, `jpeg`, `glb`, `stl`, `svg`, `pdf`, `json`, `scng`, `model` |
| `usda` | `html`, `png`, `webp`, `jpeg`, `glb`, `stl`, `usdz`, `u3d`, `pdf3d`, `prc`, `dxf`, `svg`, `pdf`, `scng`, `model` |
| `usdc` | `html`, `png`, `webp`, `jpeg`, `glb`, `stl`, `usdz`, `u3d`, `pdf3d`, `prc`, `dxf`, `svg`, `pdf`, `scng`, `model` |
| `usdz` | `html`, `png`, `webp`, `jpeg`, `glb`, `stl`, `usda`, `u3d`, `pdf3d`, `prc`, `dxf`, `svg`, `pdf`, `scng`, `model` |
| `fits` | `png`, `webp`, `jpeg`, `json`, `svg`, `pdf`, `html`, `scng`, `model` |
| `cdf` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `html`, `json`, `scng`, `model` |
| `las` | `html`, `png`, `webp`, `jpeg`, `glb`, `json`, `scng`, `model` |
| `dicom` | `png`, `webp`, `jpeg`, `json`, `scng`, `model` |
| `netcdf` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `html`, `json`, `scng`, `model` |
| `hdf5` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `html`, `json`, `scng`, `model` |
| `netcdf4` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `html`, `json`, `scng`, `model` |
| `cad` | `html`, `png`, `webp`, `jpeg`, `glb`, `stl`, `3mf`, `usda`, `usdz`, `u3d`, `pdf3d`, `prc`, `dxf`, `md`, `mdz`, `svg`, `pdf`, `json`, `scng`, `model` |
| `xyz` | `html`, `png`, `webp`, `jpeg`, `glb`, `json`, `scng`, `model` |
| `pdb` | `html`, `png`, `webp`, `jpeg`, `glb`, `json`, `scng`, `model` |
| `cif` | `html`, `png`, `webp`, `jpeg`, `glb`, `json`, `scng`, `model` |
| `html` | `png`, `webp`, `jpeg`, `pdf`, `md`, `mdz`, `scng`, `model` |
| `markdown` | `html`, `pdf`, `mdz`, `scng`, `model` |
| `mdz` | `md`, `html`, `pdf`, `svg`, `png`, `webp`, `jpeg`, `json`, `scng`, `model` |
| `ipynb` | `html`, `pdf`, `md`, `mdz`, `scng`, `model` |
| `lean` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `html`, `md`, `mdz`, `glb`, `stl`, `3mf`, `usda`, `usdz`, `u3d`, `pdf3d`, `prc`, `dxf`, `json`, `mathml`, `lean`, `yaml`, `scng`, `model` |
| `yaml` | `svg`, `png`, `webp`, `jpeg`, `pdf`, `html`, `md`, `mdz`, `glb`, `stl`, `3mf`, `usda`, `usdz`, `u3d`, `pdf3d`, `prc`, `dxf`, `json`, `mathml`, `lean`, `yaml`, `scng`, `model` |

## Model file conversion

Each of the 56 inputs above can give a binary `.scng` file or an editable `.scng.json` file.
To draw the saved source again, use `scng` or `model` as the request type.
Each of the **66 stored formats** can give SVG, PNG, WebP, JPEG, PDF, HTML and JSON.
The source determines the additional native outputs and options. For either model type,
use `modelBasicRoutes()` to list the 462 basic routes and `capabilities()` for native stages.

```js
import { render, packSourceFile, unpackSourceFile, MODEL_BASIC_FORMATS } from "@danielsimonjr/sciengjs";

const graph = "digraph { sensor -> display }";
const saved = await render({ type: "dot", source: graph, format: "scng" });
const edit = await render({ type: "scng", source: saved.bytes, format: "model" });
const png = await render({ type: "model", source: edit.bytes, format: "png", options: { scale: 2 } });

const original = unpackSourceFile("graph.scng.json", edit.bytes);
console.log(original.type, original.source);
const image = packSourceFile("png", png.bytes);
const recovered = unpackSourceFile("image.scng", image.bytes);
console.log(recovered.type, recovered.source.length);

// Set SCIENG_BROWSER for browser outputs. Use edit.bytes with type "model" for .scng.json.
for (const format of MODEL_BASIC_FORMATS) {
  const output = await render({ type: "scng", source: image.bytes, format });
  console.log(format, output.mime, output.bytes.length, output.warnings);
}
```

| Operation | API | What the result keeps |
| --- | --- | --- |
| Store a native input | `render` to `scng` or `model` | Source after the usual text byte order mark rule. Lean and YAML also include the structure JSON. |
| Store one file of any non-model format | `packSourceFile(type, source, format)` | Original text or bytes. Use this for exact recovery and output files such as SVG, PNG, PDF and PRC. The default is `scng`. |
| Recover a file | `unpackSourceFile(path, data)` | Original type and source. This also works for inputs that have no writer. |
| Render a stored source | `render` or `renderAll` from `scng` or `model` | A basic output or a native output. A saved STEP file can also give GLB or DXF. |
| Convert a model | `render` between model formats or `convertModelFile` | A checked model. Conversion to text rejects a container with separate binary data. |

The file functions check the model and the encoding. They do not run or validate the stored program.
Treat recovered text and bytes as untrusted. Each file stores a single source. External resources stay external.
Use a model with one stored source. An unrelated model cannot supply a native source.
Native routes retain their options. A new view takes no options. Check the warnings before use.
An SVG can contain a raster image. A PDF view can show only the first page or a poster.
JSON gives native data if available, the original JSON for a JSON file, or a record with the complete source.
Do not share the record if the source is private. See the [stage requirements and limits](docs/superpowers/specs/basic-exports.md).
A request for a missing conversion gives `E_UNSUPPORTED`.

The model holds up to 10 MiB of original text or bytes. The model file itself can use up to 64 MiB on input to `render`.
The render limit `maxSourceBytes` applies to the restored source.
If a Lean or YAML structure would exceed the budget, the writer stores the source alone and warns.
Render the saved source to `json` to get the structure again.
The synchronous file functions run on the calling thread. Use a worker for untrusted files.
See the [format and limits](docs/superpowers/specs/source-files.md).

## Lean and YAML files

Use `lean` for a `.lean` file and `yaml` for `.yaml` and `.yml`.
Each input can go to every format in the table. For example, save a model and a drawing from the same file.

```js
import { readFile, writeFile } from "node:fs/promises";
import { render } from "@danielsimonjr/sciengjs";

const source = await readFile("settings.yaml", "utf8");
for (const [format, file] of [["scng", "settings.scng"], ["model", "settings.scng.json"], ["svg", "settings.svg"]]) {
  const result = await render({ type: "yaml", source, format });
  await writeFile(file, result.bytes);
}
```

- Both model files keep the source and the structure JSON as two code blocks. Use `json` for the structure alone.
- Lean to YAML keeps the module and its outline. YAML to Lean checks this outline before it restores the source.
  Review the source before you run Lean. The check does not verify proofs or make the code safe.
- Other YAML data becomes a Lean definition that calls `Lean.Json.parse` on a string.
  Convert the unchanged definition back to YAML to get the data. Comments and spacing can change.
- YAML accepts one data document with string keys. Tags, aliases, duplicate keys and multiple documents give errors.
  The top-level key `sciengLean` identifies a Lean source document for translation.
- An outline shows at most 200 rows. Mesh and CAD outputs show the order, depth and text lengths as bars.
  They cannot preserve the source. See the [supported syntax and output details](docs/superpowers/specs/lean-yaml.md).

## Install

```sh
npm install @danielsimonjr/sciengjs
# or
bun add @danielsimonjr/sciengjs
```

The package needs Node 22 or later. The package is an ES module.

## Quick start

```js
import { writeFile } from "node:fs/promises";
import { render } from "@danielsimonjr/sciengjs";

const source = `digraph G {
  rankdir=LR;
  sensor -> filter -> controller -> actuator;
  controller -> sensor [label="feedback", style=dashed];
}`;

const svg = await render({ type: "dot", source, format: "svg" });
await writeFile("loop.svg", svg.bytes);

const png = await render({ type: "dot", source, format: "png", options: { scale: 2 } });
await writeFile("loop.png", png.bytes);

console.log(png.mime, png.backend, png.warnings);
// image/png graph/viz+raster/resvg []
```

`render` returns a `RenderResult`:

| Field | Holds |
|---|---|
| `bytes` | the output, as a `Uint8Array` |
| `mime` | the media type, for example `image/svg+xml` |
| `backend` | the backend that rendered, for example `graph/viz` |
| `warnings` | one string for each thing that the engine removed or could not draw |

The `png` format takes one option, `scale` (a number greater than 0, default 1). Any other option rejects with `E_INPUT`.

## Check what this machine can render

```js
import { capabilities } from "@danielsimonjr/sciengjs";

for (const pair of await capabilities()) {
  if (pair.ready) console.log(pair.type, "->", pair.format);
}
```

`capabilities` reports each input and output pair of the design, the stage that the pair needs, and whether the stage is ready here. Ready pairs include `dot -> svg`, `dot -> png`, `math -> svg` and `math -> png`. A pair that needs the browser stage is ready only when a browser is configured. A pair whose inputs need different stages lists one route for each stage, with the readiness of the route. The pairs `mermaid -> svg` and `mermaid -> png` list the diagram types of each route, and `html -> md` lists the route that the option `browser` starts.

## Render many sources in one call

```js
import { renderAll } from "@danielsimonjr/sciengjs";

const settled = await renderAll([
  { type: "dot", source: "digraph { a -> b }", format: "svg" },
  { type: "math", source: "x^2", format: "png" },
]);
for (const item of settled) {
  if (item.ok) console.log(item.result.mime, item.result.bytes.length);
  else console.log(item.error.code, item.error.message);
}
```

- `renderAll` gives one settled result for each request, in the order of the requests.
- A settled result is `{ ok: true, result }` or `{ ok: false, error }`. The `error` is a `RenderError`.
- One request that fails does not stop the other requests.
- Each request is one `render` call, with its own worker, its own time limit and its own memory limit.
- Not more than `batchConcurrency` renders run at one time. The default is 4.
- The call rejects in three cases only: a list that is not an array (`E_INPUT`), a bad configuration (`E_CONFIG`), and too many requests (`E_LIMIT`).
- The limit of the number of requests is `maxBatchRequests`. The default is 100.
- Each request that needs the browser stage starts its own browser. The requests share no browser, so that one render cannot read the state of another render.

## WebP and JPEG

Each input type that has `png` also has `webp` and `jpeg`. The two formats come from a screenshot of the browser stage, so each pair needs `SCIENG_BROWSER`. Without a browser, the pair rejects with `E_STAGE_MISSING`.

```js
const out = await render({ type: "dot", source: "digraph { a -> b }", format: "webp", options: { quality: 80, scale: 2 } });
```

- `quality` is a whole number from 1 to 100. The default is 90. A larger number gives a larger file with less loss.
- `scale` is a number above 0 and not more than 8. The image has the pixel size of the `png` of the same request, to one pixel for each side.
- The background is white. JPEG has no transparency, and WebP gets the same background.
- The browser draws the text with the fonts of the host, as for `pdf`. The `png` of an SVG stage uses the bundled font, so the glyphs can differ.
- A `webp` side is at most 16383 pixels. A `jpeg` side is at most 65535 pixels. A longer side rejects with `E_LIMIT`.
- An image of more than 67108864 pixels rejects with `E_INPUT`. Pixels that need more than `maxMemoryMb` reject with `E_LIMIT`.
- A `fits` image has no option `scale`: one pixel of the file is one pixel of the image. A figure of a `fits` table has no option `scale` also.
- Measured for one graph at 2607 by 1363 pixels: the `png` has 266307 bytes, the `webp` 151314 bytes and the `jpeg` 288184 bytes.

## Options

Each pair takes its own options. The type of `options` follows the pair, so an unknown name is a compile error. The engine also checks the options at run time. The package exports the table as `OPTION_TABLE`, frozen at every level, so that an adapter can read the options of a pair.

<!-- options:start -->
The table below comes from the options table of the engine (`src/options.ts`). A test compares it with the README. Run `node tools/options-readme.ts --write` to update it.

A pair is written as the input type, a colon and the output format. A name that a pair does not list rejects with `E_INPUT`. A value that the option does not allow rejects with `E_INPUT`. A value of `undefined` counts as absent.

| Pairs | Option | Allowed values | Meaning |
|---|---|---|---|
| `html:md`, `html:mdz` | `browser` | true or false | Loads the page in the browser stage first, so that the converter reads the DOM after the page scripts run. |
| `modelica:svg`, `modelica:png`, `modelica:webp`, `modelica:jpeg`, `modelica:pdf`, `modelica:json` | `class` | a string of 1 to 1024 characters | The full name of the class that the view `connections` draws, for example `Plant.Tank`. The default is the first class with a `connect`. |
| `ipynb:html`, `ipynb:pdf`, `ipynb:md`, `ipynb:mdz` | `code` | true or false | Shows the code cells. The default is true. With false, the result holds the text and the outputs only. |
| `las:html`, `las:png`, `las:webp`, `las:jpeg`, `las:glb` | `color` | class, elevation or rgb | The colour method of the points. The default is `class`. The method `rgb` needs a colour in the file. |
| `sdf:svg`, `sdf:png`, `sdf:webp`, `sdf:jpeg`, `sdf:pdf` | `columns` | a whole number from 1 to 8 | The number of columns of a grid. With it, the image is a grid of the first 64 records. |
| `dmn:json`, `dmn:md`, `dmn:mdz` | `decision` | a string of 1 to 256 characters | The `id` of the one decision whose table the output holds. The default is each decision table of the file. |
| `dmn:svg`, `dmn:png`, `dmn:webp`, `dmn:jpeg`, `dmn:pdf` | `decision` | a string of 1 to 256 characters | The `id` of the decision whose table the engine draws. |
| `html:md`, `html:mdz` | `downloadImages` | true or false | Saves each image as an asset. The download follows the network rules of the configuration. |
| `dicom:png`, `dicom:webp`, `dicom:jpeg` | `frame` | a whole number from 1 to 10000 | The frame of the image, from 1. The default is 1. |
| `vcd:svg`, `vcd:png`, `vcd:webp`, `vcd:jpeg`, `vcd:pdf`, `vcd:json` | `from` | a whole number from 0 to 9007199254740991 | The first time of the window, in the time units of the dump. The default is the first time of the dump. |
| `geojson:svg`, `geojson:png`, `geojson:webp`, `geojson:jpeg`, `geojson:pdf`, `wkt:svg`, `wkt:png`, `wkt:webp`, `wkt:jpeg`, `wkt:pdf`, `gpx:svg`, `gpx:png`, `gpx:webp`, `gpx:jpeg`, `gpx:pdf` | `graticule` | true or false | Draws a frame, meridians and parallels at a round step, with degree labels. The default is false. |
| `fits:png`, `fits:webp`, `fits:jpeg` | `hdu` | a whole number from 0 to 999 | The index of the unit to draw: an image or a table. The primary unit is 0. The default is the first image of two or three axes, or the first table of a file with no such image. |
| `fits:svg`, `fits:pdf`, `fits:html` | `hdu` | a whole number from 0 to 999 | The index of the table unit. The primary unit is 0. The default is the first table of the file. |
| `csv:svg`, `csv:png`, `csv:webp`, `csv:jpeg`, `csv:pdf`, `csv:html`, `csv:json`, `tsv:svg`, `tsv:png`, `tsv:webp`, `tsv:jpeg`, `tsv:pdf`, `tsv:html`, `tsv:json` | `header` | true or false | The first record holds the column names. The default is true. Without a header, the name of column N is `column N`. |
| `dxf:svg`, `dxf:png`, `dxf:webp`, `dxf:jpeg`, `dxf:pdf` | `height` | a whole number from 64 to 8192 | The height of the page in CSS pixels. Without it, the height follows the shape of the drawing. |
| `geojson:svg`, `geojson:png`, `geojson:webp`, `geojson:jpeg`, `geojson:pdf`, `wkt:svg`, `wkt:png`, `wkt:webp`, `wkt:jpeg`, `wkt:pdf`, `gpx:svg`, `gpx:png`, `gpx:webp`, `gpx:jpeg`, `gpx:pdf` | `height` | a whole number from 200 to 4096 | The height of the map page in CSS pixels. The default is 600. |
| `step:png`, `step:webp`, `step:jpeg`, `iges:png`, `iges:webp`, `iges:jpeg`, `brep:png`, `brep:webp`, `brep:jpeg`, `stl:png`, `stl:webp`, `stl:jpeg`, `glb:png`, `glb:webp`, `glb:jpeg`, `usda:png`, `usda:webp`, `usda:jpeg`, `usdc:png`, `usdc:webp`, `usdc:jpeg`, `usdz:png`, `usdz:webp`, `usdz:jpeg`, `obj:png`, `obj:webp`, `obj:jpeg`, `ply:png`, `ply:webp`, `ply:jpeg`, `3mf:png`, `3mf:webp`, `3mf:jpeg`, `las:png`, `las:webp`, `las:jpeg`, `cad:png`, `cad:webp`, `cad:jpeg`, `xyz:png`, `xyz:webp`, `xyz:jpeg`, `pdb:png`, `pdb:webp`, `pdb:jpeg`, `cif:png`, `cif:webp`, `cif:jpeg`, `html:png`, `html:webp`, `html:jpeg` | `height` | a whole number from 1 to 16384 | The height of the page in CSS pixels. |
| `xyz:html`, `xyz:png`, `xyz:webp`, `xyz:jpeg`, `xyz:glb`, `pdb:html`, `pdb:png`, `pdb:webp`, `pdb:jpeg`, `pdb:glb`, `cif:html`, `cif:png`, `cif:webp`, `cif:jpeg`, `cif:glb` | `hydrogens` | true or false | Shows the hydrogen atoms and their bonds. The default is `true`. |
| `geojson:svg`, `geojson:png`, `geojson:webp`, `geojson:jpeg`, `geojson:pdf`, `wkt:svg`, `wkt:png`, `wkt:webp`, `wkt:jpeg`, `wkt:pdf`, `gpx:svg`, `gpx:png`, `gpx:webp`, `gpx:jpeg`, `gpx:pdf` | `label` | a string of 1 to 256 characters | The name of a property of the features. Its value, a string or a number, is the label of each feature. |
| `graphml:svg`, `graphml:png`, `graphml:webp`, `graphml:jpeg`, `graphml:pdf`, `graphml:json`, `gexf:svg`, `gexf:png`, `gexf:webp`, `gexf:jpeg`, `gexf:pdf`, `gexf:json` | `label` | a string of 1 to 256 characters | The name of the node attribute that each node shows. The default is `label` or `name` when the file declares it, else the id of the node. |
| `sdf:svg`, `sdf:png`, `sdf:webp`, `sdf:jpeg`, `sdf:pdf` | `label` | a string of 1 to 80 characters | The name of a data field. The grid shows the value of that field under each structure. It needs `columns`. |
| `dxf:svg`, `dxf:png`, `dxf:webp`, `dxf:jpeg`, `dxf:pdf` | `layers` | a string of 1 to 4096 characters | The names of the layers to draw, with a comma between the names. Without it, each layer draws that is on and not frozen. |
| `graphml:svg`, `graphml:png`, `graphml:webp`, `graphml:jpeg`, `graphml:pdf`, `gexf:svg`, `gexf:png`, `gexf:webp`, `gexf:jpeg`, `gexf:pdf` | `layout` | dot, neato, fdp, circo or twopi | The layout engine of Graphviz. The default is `dot`. Each engine has its own node limit and edge limit. |
| `modelica:svg`, `modelica:png`, `modelica:webp`, `modelica:jpeg`, `modelica:pdf`, `modelica:json` | `layout` | auto or placement | The layout of the view `connections`. `placement` puts each component at the position of its annotation. The default is `auto`. |
| `newick:svg`, `newick:png`, `newick:webp`, `newick:jpeg`, `newick:pdf` | `layout` | rectangular or cladogram | The layout of the tree. `rectangular` draws each branch at the scale of its length. `cladogram` puts each leaf at the same position. The default is `rectangular`. |
| `mermaid:svg`, `mermaid:png`, `mermaid:webp`, `mermaid:jpeg`, `mermaid:pdf`, `mermaid:json`, `plot:svg`, `plot:png`, `plot:webp`, `plot:jpeg`, `plot:pdf`, `plot:html`, `plot:json`, `sysml:svg`, `sysml:png`, `sysml:webp`, `sysml:jpeg`, `sysml:pdf`, `sysml:json` | `lenient` | true or false | Skips a construct outside the supported grammar and reports a warning. Without it, the construct rejects the render. |
| `step:html`, `step:png`, `step:webp`, `step:jpeg`, `step:glb`, `step:usda`, `step:usdz`, `step:u3d`, `step:pdf3d`, `step:prc`, `iges:html`, `iges:png`, `iges:webp`, `iges:jpeg`, `iges:glb`, `iges:usda`, `iges:usdz`, `iges:u3d`, `iges:pdf3d`, `iges:prc` | `linearUnit` | millimeter, centimeter, meter, inch or foot | The length unit of the output. The reader converts the unit that the file declares. |
| `tikz:svg`, `tikz:png`, `tikz:webp`, `tikz:jpeg`, `tikz:pdf` | `margin` | a finite number of at least 0 | The margin around the picture, in points. |
| `fits:png`, `fits:webp`, `fits:jpeg` | `max` | a finite number | The pixel value that draws white. The default is a percentile of the pixel values. |
| `las:html`, `las:png`, `las:webp`, `las:jpeg`, `las:glb` | `maxPoints` | a whole number from 1 to 1000000 | The maximum number of points to draw. The default is 100000. |
| `fits:png`, `fits:webp`, `fits:jpeg` | `min` | a finite number | The pixel value that draws black. The default is a percentile of the pixel values. |
| `cad:md`, `cad:mdz` | `minGap` | a finite number greater than 0 | The narrowest gap that the check accepts, in millimeters. |
| `cad:md`, `cad:mdz` | `minWall` | a finite number greater than 0 | The thinnest wall that the check accepts, in millimeters. |
| `step:pdf3d`, `iges:pdf3d`, `brep:pdf3d`, `stl:pdf3d`, `glb:pdf3d`, `usda:pdf3d`, `usdc:pdf3d`, `usdz:pdf3d`, `obj:pdf3d`, `3mf:pdf3d`, `cad:pdf3d`, `lean:pdf3d`, `yaml:pdf3d` | `modelFormat` | u3d or prc | The model in the PDF. The default is `u3d`. |
| `ipynb:html`, `ipynb:pdf`, `ipynb:md`, `ipynb:mdz` | `outputs` | true or false | Shows the stored outputs of the code cells. The default is true. With false, the result holds no output. |
| `cad:md`, `cad:mdz` | `overhang` | a finite number greater than 0 and less than 90 | The overhang angle in degrees. A face that leans more than this angle needs support. |
| `touchstone:svg`, `touchstone:png`, `touchstone:webp`, `touchstone:jpeg`, `touchstone:pdf`, `touchstone:html`, `touchstone:json` | `params` | a string of 1 to 200 characters | The parameters to draw, with a comma between them, such as `S11,S21`. Without it, the figure shows each parameter of the view. |
| `fits:png`, `fits:webp`, `fits:jpeg` | `percentile` | a finite number greater than 50 and not more than 100 | The percentile of the pixel values that draws white. The value 100 less this number gives the percentile that draws black. The default is 99.5. |
| `fits:png`, `fits:webp`, `fits:jpeg` | `plane` | a whole number of at least 1 | The plane of a cube, from 1. The default is 1. |
| `touchstone:svg`, `touchstone:png`, `touchstone:webp`, `touchstone:jpeg`, `touchstone:pdf`, `touchstone:html`, `touchstone:json` | `ports` | a whole number from 1 to 4 | The port count of the file. Without it, the count comes from the first data line. |
| `geojson:svg`, `geojson:png`, `geojson:webp`, `geojson:jpeg`, `geojson:pdf`, `geojson:json`, `wkt:svg`, `wkt:png`, `wkt:webp`, `wkt:jpeg`, `wkt:pdf`, `wkt:json`, `gpx:svg`, `gpx:png`, `gpx:webp`, `gpx:jpeg`, `gpx:pdf`, `gpx:json` | `projection` | equirectangular or mercator | The projection of the map. `equirectangular` scales the longitude by the cosine of the middle latitude of the data. `mercator` cuts a latitude beyond 85.05113 degrees. The default is `equirectangular`. |
| `dot:webp`, `dot:jpeg`, `mermaid:webp`, `mermaid:jpeg`, `math:webp`, `math:jpeg`, `tikz:webp`, `tikz:jpeg`, `plot:webp`, `plot:jpeg`, `csv:webp`, `csv:jpeg`, `tsv:webp`, `tsv:jpeg`, `jcamp:webp`, `jcamp:jpeg`, `smiles:webp`, `smiles:jpeg`, `mol:webp`, `mol:jpeg`, `sdf:webp`, `sdf:jpeg`, `sysml:webp`, `sysml:jpeg`, `wavedrom:webp`, `wavedrom:jpeg`, `vcd:webp`, `vcd:jpeg`, `bpmn:webp`, `bpmn:jpeg`, `scxml:webp`, `scxml:jpeg`, `cmmn:webp`, `cmmn:jpeg`, `modelica:webp`, `modelica:jpeg`, `touchstone:webp`, `touchstone:jpeg`, `newick:webp`, `newick:jpeg`, `dmn:webp`, `dmn:jpeg`, `mathml:webp`, `mathml:jpeg`, `graphml:webp`, `graphml:jpeg`, `gexf:webp`, `gexf:jpeg`, `geojson:webp`, `geojson:jpeg`, `wkt:webp`, `wkt:jpeg`, `gpx:webp`, `gpx:jpeg`, `dxf:webp`, `dxf:jpeg`, `step:webp`, `step:jpeg`, `iges:webp`, `iges:jpeg`, `brep:webp`, `brep:jpeg`, `stl:webp`, `stl:jpeg`, `glb:webp`, `glb:jpeg`, `usda:webp`, `usda:jpeg`, `usdc:webp`, `usdc:jpeg`, `usdz:webp`, `usdz:jpeg`, `obj:webp`, `obj:jpeg`, `ply:webp`, `ply:jpeg`, `3mf:webp`, `3mf:jpeg`, `fits:webp`, `fits:jpeg`, `dicom:webp`, `dicom:jpeg`, `cdf:webp`, `cdf:jpeg`, `las:webp`, `las:jpeg`, `netcdf:webp`, `netcdf:jpeg`, `hdf5:webp`, `hdf5:jpeg`, `netcdf4:webp`, `netcdf4:jpeg`, `cad:webp`, `cad:jpeg`, `xyz:webp`, `xyz:jpeg`, `pdb:webp`, `pdb:jpeg`, `cif:webp`, `cif:jpeg`, `html:webp`, `html:jpeg`, `mdz:webp`, `mdz:jpeg`, `lean:webp`, `lean:jpeg`, `yaml:webp`, `yaml:jpeg` | `quality` | a whole number from 1 to 100 | The quality of the image. A larger number gives a larger file with less loss. The default is 90. |
| `graphml:svg`, `graphml:png`, `graphml:webp`, `graphml:jpeg`, `graphml:pdf`, `gexf:svg`, `gexf:png`, `gexf:webp`, `gexf:jpeg`, `gexf:pdf` | `rankdir` | TB, LR, BT or RL | The direction of the ranks. The option is permitted only with the layout `dot`. |
| `sdf:svg`, `sdf:png`, `sdf:webp`, `sdf:jpeg`, `sdf:pdf` | `record` | a whole number from 1 to 1000 | The number of the record to draw. The default is 1. It cannot be used with `columns`. |
| `sysml:svg`, `sysml:png`, `sysml:webp`, `sysml:jpeg`, `sysml:pdf`, `sysml:json` | `root` | a string of at least 1 character | The name of the part definition that the ibd view draws. The ibd view needs it. Other views reject it. |
| `dot:png`, `math:png`, `plot:png`, `csv:png`, `tsv:png`, `jcamp:png`, `smiles:png`, `mol:png`, `sdf:png`, `wavedrom:png`, `vcd:png`, `touchstone:png`, `newick:png`, `mathml:png`, `geojson:png`, `wkt:png`, `gpx:png`, `dxf:png`, `cdf:png` | `scale` | a finite number greater than 0 | The size of the image as a factor of the diagram size. |
| `dot:webp`, `dot:jpeg`, `mermaid:png`, `mermaid:webp`, `mermaid:jpeg`, `math:webp`, `math:jpeg`, `tikz:png`, `tikz:webp`, `tikz:jpeg`, `plot:webp`, `plot:jpeg`, `csv:webp`, `csv:jpeg`, `tsv:webp`, `tsv:jpeg`, `jcamp:webp`, `jcamp:jpeg`, `smiles:webp`, `smiles:jpeg`, `mol:webp`, `mol:jpeg`, `sdf:webp`, `sdf:jpeg`, `sysml:png`, `sysml:webp`, `sysml:jpeg`, `wavedrom:webp`, `wavedrom:jpeg`, `vcd:webp`, `vcd:jpeg`, `bpmn:png`, `bpmn:webp`, `bpmn:jpeg`, `scxml:png`, `scxml:webp`, `scxml:jpeg`, `cmmn:png`, `cmmn:webp`, `cmmn:jpeg`, `modelica:png`, `modelica:webp`, `modelica:jpeg`, `touchstone:webp`, `touchstone:jpeg`, `newick:webp`, `newick:jpeg`, `dmn:png`, `dmn:webp`, `dmn:jpeg`, `mathml:webp`, `mathml:jpeg`, `graphml:png`, `graphml:webp`, `graphml:jpeg`, `gexf:png`, `gexf:webp`, `gexf:jpeg`, `geojson:webp`, `geojson:jpeg`, `wkt:webp`, `wkt:jpeg`, `gpx:webp`, `gpx:jpeg`, `dxf:webp`, `dxf:jpeg`, `step:png`, `step:webp`, `step:jpeg`, `iges:png`, `iges:webp`, `iges:jpeg`, `brep:png`, `brep:webp`, `brep:jpeg`, `stl:png`, `stl:webp`, `stl:jpeg`, `glb:png`, `glb:webp`, `glb:jpeg`, `usda:png`, `usda:webp`, `usda:jpeg`, `usdc:png`, `usdc:webp`, `usdc:jpeg`, `usdz:png`, `usdz:webp`, `usdz:jpeg`, `obj:png`, `obj:webp`, `obj:jpeg`, `ply:png`, `ply:webp`, `ply:jpeg`, `3mf:png`, `3mf:webp`, `3mf:jpeg`, `cdf:webp`, `cdf:jpeg`, `las:png`, `las:webp`, `las:jpeg`, `cad:png`, `cad:webp`, `cad:jpeg`, `xyz:png`, `xyz:webp`, `xyz:jpeg`, `pdb:png`, `pdb:webp`, `pdb:jpeg`, `cif:png`, `cif:webp`, `cif:jpeg`, `html:png`, `html:webp`, `html:jpeg`, `lean:png`, `lean:webp`, `lean:jpeg`, `yaml:png`, `yaml:webp`, `yaml:jpeg` | `scale` | a finite number greater than 0 and not more than 8 | The size of the image as a factor of the diagram size. |
| `geojson:svg`, `geojson:png`, `geojson:webp`, `geojson:jpeg`, `geojson:pdf`, `wkt:svg`, `wkt:png`, `wkt:webp`, `wkt:jpeg`, `wkt:pdf`, `gpx:svg`, `gpx:png`, `gpx:webp`, `gpx:jpeg`, `gpx:pdf` | `scaleBar` | true or false | Draws a scale bar of a round length in km. Only the projection `equirectangular` has a scale bar. The default is false. |
| `html:png`, `html:webp`, `html:jpeg` | `selector` | a string of 1 to 512 characters | A CSS selector. The image shows the box of the first element that matches it, not the page. |
| `vcd:svg`, `vcd:png`, `vcd:webp`, `vcd:jpeg`, `vcd:pdf`, `vcd:json` | `signals` | a string of 1 to 16384 characters | The signals to show, as a comma list of names or of paths such as `top.cpu.clk`: 64 at most. The default is the first 8 signals of the dump. |
| `netcdf:svg`, `netcdf:png`, `netcdf:webp`, `netcdf:jpeg`, `netcdf:pdf`, `netcdf:html`, `hdf5:svg`, `hdf5:png`, `hdf5:webp`, `hdf5:jpeg`, `hdf5:pdf`, `hdf5:html`, `netcdf4:svg`, `netcdf4:png`, `netcdf4:webp`, `netcdf4:jpeg`, `netcdf4:pdf`, `netcdf4:html` | `slice` | a whole number of at least 0 | The row of a plot or the plane of an image, from 0. The default is 0. |
| `vcd:svg`, `vcd:png`, `vcd:webp`, `vcd:jpeg`, `vcd:pdf`, `vcd:json` | `step` | a whole number from 1 to 9007199254740991 | The time of one cell. The default is the smallest time between two changes of the signals in the window. |
| `fits:png`, `fits:webp`, `fits:jpeg` | `stretch` | linear, log, sqrt or asinh | The curve from a pixel value to a grey level. The default is `linear`. |
| `ipynb:html`, `ipynb:pdf` | `strict` | true or false | Rejects the render when a diagram block, an image or a formula fails. Without it, the fault becomes a warning and a fallback. |
| `markdown:html`, `markdown:pdf`, `mdz:html`, `mdz:pdf`, `mdz:svg`, `mdz:png`, `mdz:webp`, `mdz:jpeg` | `strict` | true or false | Rejects the render when a diagram block fails. Without it, the block becomes an error box and a warning. |
| `xyz:html`, `xyz:png`, `xyz:webp`, `xyz:jpeg`, `xyz:glb`, `pdb:html`, `pdb:png`, `pdb:webp`, `pdb:jpeg`, `pdb:glb`, `cif:html`, `cif:png`, `cif:webp`, `cif:jpeg`, `cif:glb` | `style` | ball-stick, spacefill or stick | The style of the drawing. `ball-stick` draws small spheres and thin bonds. `spacefill` draws spheres of the display radius and no bond. `stick` draws thick bonds. The default is `ball-stick`, or `stick` for more than 2000 atoms. |
| `cdf:svg`, `cdf:png`, `cdf:webp`, `cdf:jpeg`, `cdf:pdf`, `cdf:html` | `time` | seconds or date | The form of a time variable on the horizontal axis: seconds from its first value, or dates in UTC. The default is `seconds`. |
| `csv:svg`, `csv:png`, `csv:webp`, `csv:jpeg`, `csv:pdf`, `csv:html`, `csv:json`, `tsv:svg`, `tsv:png`, `tsv:webp`, `tsv:jpeg`, `tsv:pdf`, `tsv:html`, `tsv:json`, `touchstone:svg`, `touchstone:png`, `touchstone:webp`, `touchstone:jpeg`, `touchstone:pdf`, `touchstone:html`, `touchstone:json`, `cdf:svg`, `cdf:png`, `cdf:webp`, `cdf:jpeg`, `cdf:pdf`, `cdf:html` | `title` | a string of 1 to 200 characters | The title of the figure. |
| `fits:png`, `fits:webp`, `fits:jpeg`, `fits:svg`, `fits:pdf`, `fits:html` | `title` | a string of 1 to 200 characters | For a table: the title of the figure. |
| `markdown:mdz` | `title` | a string of 1 to 200 characters | The document title. The default is the first level-one heading or Untitled. |
| `step:svg`, `step:pdf`, `iges:svg`, `iges:pdf`, `brep:svg`, `brep:pdf`, `usda:svg`, `usda:pdf`, `usdc:svg`, `usdc:pdf`, `usdz:svg`, `usdz:pdf`, `stl:svg`, `stl:pdf`, `glb:svg`, `glb:pdf`, `obj:svg`, `obj:pdf`, `ply:svg`, `ply:pdf`, `3mf:svg`, `3mf:pdf`, `cad:svg`, `cad:pdf` | `title` | a string of 1 to 80 characters | The title of the drawing. The default is the name of the model, or `model`. |
| `vcd:svg`, `vcd:png`, `vcd:webp`, `vcd:jpeg`, `vcd:pdf`, `vcd:json` | `to` | a whole number from 1 to 9007199254740991 | The time where the window ends. The default is 32 steps after `from`, and not after the last time of the dump plus 1 step. |
| `csv:svg`, `csv:png`, `csv:webp`, `csv:jpeg`, `csv:pdf`, `csv:html`, `csv:json`, `tsv:svg`, `tsv:png`, `tsv:webp`, `tsv:jpeg`, `tsv:pdf`, `tsv:html`, `tsv:json` | `type` | line, scatter or bar | The trace type. The default is `line`. |
| `fits:png`, `fits:webp`, `fits:jpeg`, `fits:svg`, `fits:pdf`, `fits:html` | `type` | line, scatter or bar | For a table: the trace type. The default is `line`. |
| `step:usdz`, `iges:usdz`, `brep:usdz`, `stl:usdz`, `glb:usdz`, `usda:usdz`, `usdc:usdz`, `obj:usdz`, `3mf:usdz`, `cad:usdz`, `lean:usdz`, `yaml:usdz` | `upAxis` | Z or Y | The up axis of the USD package. Use `Y` for ARKit. The default is `Z`. |
| `netcdf:svg`, `netcdf:png`, `netcdf:webp`, `netcdf:jpeg`, `netcdf:pdf`, `netcdf:html`, `hdf5:svg`, `hdf5:png`, `hdf5:webp`, `hdf5:jpeg`, `hdf5:pdf`, `hdf5:html`, `netcdf4:svg`, `netcdf4:png`, `netcdf4:webp`, `netcdf4:jpeg`, `netcdf4:pdf`, `netcdf4:html` | `variable` | a string of 1 to 256 characters | The numeric variable to draw. The default is the first array other than a coordinate. |
| `dmn:svg`, `dmn:png`, `dmn:webp`, `dmn:jpeg`, `dmn:pdf` | `view` | auto, diagram or table | The view to draw. The default is `auto`: the table of a file with one decision table, else the requirements diagram. |
| `modelica:svg`, `modelica:png`, `modelica:webp`, `modelica:jpeg`, `modelica:pdf`, `modelica:json` | `view` | connections, inheritance or package | The view to draw. The default is `connections`. |
| `sysml:svg`, `sysml:png`, `sysml:webp`, `sysml:jpeg`, `sysml:pdf`, `sysml:json` | `view` | bdd, ibd or requirements | The view to draw. |
| `touchstone:svg`, `touchstone:png`, `touchstone:webp`, `touchstone:jpeg`, `touchstone:pdf`, `touchstone:html`, `touchstone:json` | `view` | db, phase or vswr | The value of the vertical axis: the magnitude in dB, the phase in degrees or the VSWR. The default is `db`. |
| `pdb:html`, `pdb:png`, `pdb:webp`, `pdb:jpeg`, `pdb:glb` | `water` | true or false | Shows the atoms of the water molecules (the residue `HOH`) and their bonds. The default is `false`. |
| `dxf:svg`, `dxf:png`, `dxf:webp`, `dxf:jpeg`, `dxf:pdf` | `width` | a whole number from 64 to 8192 | The width of the page in CSS pixels. The default is 800. |
| `geojson:svg`, `geojson:png`, `geojson:webp`, `geojson:jpeg`, `geojson:pdf`, `wkt:svg`, `wkt:png`, `wkt:webp`, `wkt:jpeg`, `wkt:pdf`, `gpx:svg`, `gpx:png`, `gpx:webp`, `gpx:jpeg`, `gpx:pdf` | `width` | a whole number from 200 to 4096 | The width of the map page in CSS pixels. The default is 800. |
| `step:png`, `step:webp`, `step:jpeg`, `iges:png`, `iges:webp`, `iges:jpeg`, `brep:png`, `brep:webp`, `brep:jpeg`, `stl:png`, `stl:webp`, `stl:jpeg`, `glb:png`, `glb:webp`, `glb:jpeg`, `usda:png`, `usda:webp`, `usda:jpeg`, `usdc:png`, `usdc:webp`, `usdc:jpeg`, `usdz:png`, `usdz:webp`, `usdz:jpeg`, `obj:png`, `obj:webp`, `obj:jpeg`, `ply:png`, `ply:webp`, `ply:jpeg`, `3mf:png`, `3mf:webp`, `3mf:jpeg`, `las:png`, `las:webp`, `las:jpeg`, `cad:png`, `cad:webp`, `cad:jpeg`, `xyz:png`, `xyz:webp`, `xyz:jpeg`, `pdb:png`, `pdb:webp`, `pdb:jpeg`, `cif:png`, `cif:webp`, `cif:jpeg`, `html:png`, `html:webp`, `html:jpeg` | `width` | a whole number from 1 to 16384 | The width of the page in CSS pixels. |
| `dicom:png`, `dicom:webp`, `dicom:jpeg` | `windowCenter` | a finite number | The centre of the grey window. Give the width also. |
| `dicom:png`, `dicom:webp`, `dicom:jpeg` | `windowWidth` | a finite number of at least 1 | The width of the grey window. Give the centre also. |
| `cdf:svg`, `cdf:png`, `cdf:webp`, `cdf:jpeg`, `cdf:pdf`, `cdf:html` | `x` | a string of 1 to 256 characters | The variable of the horizontal axis. Without it, the horizontal value is the record number, from 0. |
| `csv:svg`, `csv:png`, `csv:webp`, `csv:jpeg`, `csv:pdf`, `csv:html`, `csv:json`, `tsv:svg`, `tsv:png`, `tsv:webp`, `tsv:jpeg`, `tsv:pdf`, `tsv:html`, `tsv:json` | `x` | a string of at least 1 character | The column of the horizontal axis: a column name, or a column number from 1. Without it, the value is the record number. |
| `fits:png`, `fits:webp`, `fits:jpeg`, `fits:svg`, `fits:pdf`, `fits:html` | `x` | a string of at least 1 character | For a table: the column of the horizontal axis, as a column name or a column number from 1. Without it, the value is the row number. |
| `netcdf:svg`, `netcdf:png`, `netcdf:webp`, `netcdf:jpeg`, `netcdf:pdf`, `netcdf:html`, `hdf5:svg`, `hdf5:png`, `hdf5:webp`, `hdf5:jpeg`, `hdf5:pdf`, `hdf5:html`, `netcdf4:svg`, `netcdf4:png`, `netcdf4:webp`, `netcdf4:jpeg`, `netcdf4:pdf`, `netcdf4:html` | `x` | a string of 1 to 256 characters | The horizontal coordinate of a plot. The default is the coordinate of the last dimension, then the index. |
| `cdf:svg`, `cdf:png`, `cdf:webp`, `cdf:jpeg`, `cdf:pdf`, `cdf:html` | `y` | a string of 1 to 1000 characters | One or more variables to draw, with a comma between the names. A render needs this option. |
| `csv:svg`, `csv:png`, `csv:webp`, `csv:jpeg`, `csv:pdf`, `csv:html`, `csv:json`, `tsv:svg`, `tsv:png`, `tsv:webp`, `tsv:jpeg`, `tsv:pdf`, `tsv:html`, `tsv:json` | `y` | a string of at least 1 character | One or more columns to draw, as one CSV record. Without it, the figure shows each column that is not the `x` column. |
| `fits:png`, `fits:webp`, `fits:jpeg`, `fits:svg`, `fits:pdf`, `fits:html` | `y` | a string of at least 1 character | For a table: one or more columns to draw, as one CSV record. Without it, the figure shows each number column that is not the `x` column. |
| `step:dxf`, `iges:dxf`, `brep:dxf`, `stl:dxf`, `glb:dxf`, `usda:dxf`, `usdc:dxf`, `usdz:dxf`, `obj:dxf`, `3mf:dxf`, `cad:dxf`, `lean:dxf`, `yaml:dxf` | `z` | a finite number | The height of a section of the solid, in millimeters. Without it, the drawing is the outline of the solid. |

These pairs take no option:

- `dot:svg`, `dot:pdf`, `dot:json`, `dot:scng`, `dot:model`
- `math:svg`, `math:pdf`, `math:mathml`, `math:scng`, `math:model`
- `jcamp:svg`, `jcamp:pdf`, `jcamp:html`, `jcamp:json`, `jcamp:scng`, `jcamp:model`
- `smiles:svg`, `smiles:pdf`, `smiles:scng`, `smiles:model`
- `mol:svg`, `mol:pdf`, `mol:scng`, `mol:model`
- `sdf:json`, `sdf:scng`, `sdf:model`
- `wavedrom:svg`, `wavedrom:pdf`, `wavedrom:scng`, `wavedrom:model`
- `bpmn:svg`, `bpmn:pdf`, `bpmn:scng`, `bpmn:model`
- `scxml:svg`, `scxml:pdf`, `scxml:json`, `scxml:scng`, `scxml:model`
- `cmmn:svg`, `cmmn:pdf`, `cmmn:json`, `cmmn:scng`, `cmmn:model`
- `newick:json`, `newick:scng`, `newick:model`
- `mathml:svg`, `mathml:pdf`, `mathml:scng`, `mathml:model`
- `dxf:json`, `dxf:scng`, `dxf:model`
- `brep:html`, `brep:glb`, `brep:usda`, `brep:u3d`, `brep:prc`, `brep:scng`, `brep:model`
- `stl:html`, `stl:glb`, `stl:usda`, `stl:u3d`, `stl:prc`, `stl:scng`, `stl:model`
- `glb:html`, `glb:stl`, `glb:usda`, `glb:u3d`, `glb:prc`, `glb:scng`, `glb:model`
- `usda:html`, `usda:glb`, `usda:stl`, `usda:u3d`, `usda:prc`, `usda:scng`, `usda:model`
- `usdc:html`, `usdc:glb`, `usdc:stl`, `usdc:u3d`, `usdc:prc`, `usdc:scng`, `usdc:model`
- `usdz:html`, `usdz:glb`, `usdz:stl`, `usdz:usda`, `usdz:u3d`, `usdz:prc`, `usdz:scng`, `usdz:model`
- `obj:html`, `obj:glb`, `obj:stl`, `obj:usda`, `obj:u3d`, `obj:prc`, `obj:scng`, `obj:model`
- `ply:html`, `ply:glb`, `ply:stl`, `ply:json`, `ply:scng`, `ply:model`
- `3mf:html`, `3mf:glb`, `3mf:stl`, `3mf:usda`, `3mf:u3d`, `3mf:prc`, `3mf:scng`, `3mf:model`
- `fits:json`, `fits:scng`, `fits:model`
- `dicom:json`, `dicom:scng`, `dicom:model`
- `cdf:json`, `cdf:scng`, `cdf:model`
- `las:json`, `las:scng`, `las:model`
- `netcdf:json`, `netcdf:scng`, `netcdf:model`
- `hdf5:json`, `hdf5:scng`, `hdf5:model`
- `netcdf4:json`, `netcdf4:scng`, `netcdf4:model`
- `cad:html`, `cad:glb`, `cad:stl`, `cad:3mf`, `cad:usda`, `cad:u3d`, `cad:prc`, `cad:json`, `cad:scng`, `cad:model`
- `xyz:json`, `xyz:scng`, `xyz:model`
- `pdb:json`, `pdb:scng`, `pdb:model`
- `cif:json`, `cif:scng`, `cif:model`
- `html:pdf`, `html:scng`, `html:model`
- `mdz:md`, `mdz:json`, `mdz:scng`, `mdz:model`
- `lean:svg`, `lean:pdf`, `lean:html`, `lean:md`, `lean:mdz`, `lean:glb`, `lean:stl`, `lean:3mf`, `lean:usda`, `lean:u3d`, `lean:prc`, `lean:json`, `lean:mathml`, `lean:lean`, `lean:yaml`, `lean:scng`, `lean:model`
- `yaml:svg`, `yaml:pdf`, `yaml:html`, `yaml:md`, `yaml:mdz`, `yaml:glb`, `yaml:stl`, `yaml:3mf`, `yaml:usda`, `yaml:u3d`, `yaml:prc`, `yaml:json`, `yaml:mathml`, `yaml:lean`, `yaml:yaml`, `yaml:scng`, `yaml:model`
- `mermaid:scng`, `mermaid:model`
- `tikz:scng`, `tikz:model`
- `plot:scng`, `plot:model`
- `csv:scng`, `csv:model`
- `tsv:scng`, `tsv:model`
- `sysml:scng`, `sysml:model`
- `vcd:scng`, `vcd:model`
- `modelica:scng`, `modelica:model`
- `touchstone:scng`, `touchstone:model`
- `dmn:scng`, `dmn:model`
- `graphml:scng`, `graphml:model`
- `gexf:scng`, `gexf:model`
- `geojson:scng`, `geojson:model`
- `wkt:scng`, `wkt:model`
- `gpx:scng`, `gpx:model`
- `step:scng`, `step:model`
- `iges:scng`, `iges:model`
- `markdown:scng`, `markdown:model`
- `ipynb:scng`, `ipynb:model`
<!-- options:end -->

## Errors

```js
import { render, RenderError } from "@danielsimonjr/sciengjs";

try {
  await render({ type: "dot", source: "digraph { a -> }", format: "svg" });
} catch (err) {
  if (err instanceof RenderError) console.log(err.code, err.message);
}
```

| Code | Means |
|---|---|
| `E_INPUT` | the source or an option is not valid |
| `E_UNSUPPORTED` | this build has no backend for the pair, for example `tikz` to `svg` |
| `E_LIMIT` | the source, the heap or the PNG pixels are over a limit |
| `E_TIMEOUT` | the render took longer than `timeoutMs` |
| `E_STAGE_MISSING` | a file that a stage needs, for example the bundled font, is missing |
| `E_CONFIG` | a configuration value is not valid |
| `E_INTEGRITY` | a downloaded file does not have its expected hash |
| `E_INTERNAL` | a defect in the engine. Please report the defect |

For `E_LIMIT`, the `limit` field names the limit, for example `maxSourceBytes`.
An older stage can give `unregistered` until its check has an entry in the limit registry.
The diagnostics of `check` give the same field.

An error can also carry `line` and `column`. Both are one-based. The column counts UTF-16 code units of the source line. A stage sets the column only when it knows the position. SysML, the native Mermaid layouts and the TeX package check set it. DOT and the TeX engine give the line only.

## Check a source

The call `check` reads a source and returns its faults as a list of diagnostics. The call makes no output file. Use it to correct a source before a render, in an editor or in CI.

```js
import { check } from "@danielsimonjr/sciengjs";

const { diagnostics } = await check({ type: "mermaid", source: "classDiagram\n  ??? one\n  class A\n  !!! two\n" });
for (const d of diagnostics) console.log(d.severity, d.code, d.line, d.column, d.message);
// error E_INPUT 2 3 line 2: a construct is outside the supported grammar: "??? one"
// error E_INPUT 4 3 line 4: a construct is outside the supported grammar: "!!! two"
```

A diagnostic has a `code`, a `message` and a `severity` (`error`, `warning` or `info`). A diagnostic has a `line` and a `column` when the stage knows the position. A source with no fault gives an empty list.

| Code | Severity | Means |
|---|---|---|
| `E_INPUT` | error | the source has a fault of syntax or of a value |
| `E_UNSUPPORTED` | error | the source needs a part that the stage does not hold |
| `E_LIMIT` | error | the source is over a limit, for example `maxSourceBytes` or the nesting limit |
| `E_TIMEOUT` | error | the check took longer than `timeoutMs` |
| `W_STAGE` | warning | the stage changed or ignored a part of the source |
| `I_NO_CHECK` | info | the stage of the source has no check |

The list of codes is a public contract, and the constant `DIAGNOSTIC_CODES` holds it. A later release can add a code.

| Input | Faults in one call |
|---|---|
| `mermaid` (class, state, sequence) | each fault: the reader continues after a bad line |
| `plot` | each fault of a key or a value |
| `dot`, `jcamp`, `sysml`, `bpmn`, `scxml`, `cmmn`, `modelica`, `dmn`, `graphml`, `gexf`, `touchstone`, `newick`, `wavedrom`, `vcd`, `geojson`, `wkt`, `gpx`, `dxf`, `cad`, `math`, `mathml`, `fits`, `cdf`, `las`, `dicom`, `netcdf`, `hdf5`, `netcdf4`, `xyz`, `pdb`, `cif`, `mdz` | the first fault: the reader stops there |
| `sdf` | the first fault of the record reader, or one fault for each record with a bad Molfile |
| `tikz`, `html`, `step`, `iges`, `brep`, the other Mermaid types | none: one `I_NO_CHECK` diagnostic |

- `check` uses the limits of `render`: `maxSourceBytes`, `timeoutMs`, `maxMemoryMb` and the nesting limit. The reader runs in a worker.
- `check` reads the strict grammar and takes no options. It starts no browser and makes no network request.
- A bad request or a bad configuration rejects with a `RenderError`, as in `render`.
- Some faults show only in a render. Example: `check` does not find a glyph that the math font does not hold.
- `render` also returns its warnings as diagnostics, in the optional field `diagnostics` of the result. The field `warnings` does not change.

`toSarif` writes a list of diagnostics as a SARIF 2.1.0 log, for a code scanning tool:

```js
import { check, toSarif } from "@danielsimonjr/sciengjs";

const { diagnostics } = await check({ type: "sysml", source });
const log = toSarif(diagnostics, { uri: "model/system.sysml" });
```

## Structure output

The JSON output keeps the options that change the content. The fields have the names of the options.
CSV and TSV use `x`, `y`, `type`, `header` and `title`. Touchstone uses `view`, `ports`, `params` and `title`.
GraphML and GEXF use `label`. Plot, Mermaid and SysML keep `lenient` when the request gives it.
Each warning for a skipped construct gives its number and the total, including skips beyond the warning limit.

The output format `json` gives the parsed source as data. Use it to read the nodes and the edges of a diagram, or to compare two versions of a source in a test. A tool can also write a text for a screen reader from it. The output has no layout position. The call starts no browser and makes no network request.

**Experimental.** The `json` output and the schema files are experimental. A field can change in a minor release of the package. Each such change has an entry in the changelog.

**Scieng Universal Model.** The experimental [model file API](#danielsimonjrsciengjsmodel) checks version 0.1 of a common model for the input types.
It checks names, references, array sizes and binary data. A loss record can identify content that a conversion omits.
The tests map one sample of each of the 56 input types into the model and back to the data from its reader.
The comparison starts after the reader parses the file. The model can lose details of the original file.
Each native input can give `scng` or `model`. See [model file conversion](#model-file-conversion).
See the [coverage and limits](docs/ROADMAP.md#universal-model).

```js
import { render } from "@danielsimonjr/sciengjs";

const result = await render({ type: "dot", source: "digraph G { a -> b [label=\"go\"]; }", format: "json" });
const graph = JSON.parse(new TextDecoder().decode(result.bytes));
console.log(graph.nodes, graph.edges);
// [ { id: "a" }, { id: "b" } ] [ { from: "a", to: "b", label: "go" } ]
```

Each output is one object of one schema. For PLY, select the schema `ply` by input type. The PLY summary has no tags. For each other output, the field `schema` names the schema, the field `version` holds its version and the field `source` holds the input type.

| Schema | Input types | Content |
|---|---|---|
| `graph` | `dot`, `mermaid` (class and state diagrams), `sysml`, `graphml`, `gexf`, `scxml`, `cmmn`, `modelica` | `directed`, `nodes`, `edges` and `groups` |
| `lean` | `lean` | `imports` and `declarations` with kind, name and line number |
| `mdz` | `mdz` | `manifest`, `entryPoint`, `markdown` and the list of `files` with sizes in bytes |
| `yaml` | `yaml` | `value` holds the data of one document |
| `sequence` | `mermaid` (sequence diagrams) | `actors`, `messages` and `notes` |
| `plot` | `plot`, `csv`, `tsv`, `touchstone`, `jcamp` | `traces` with the number of points of each trace, and `axes`. A `jcamp` source adds `records` |
| `solid` | `cad` | `nodes` (the CSG tree as a flat list), `bounds`, `volume` and `area` |
| `tree` | `newick` | `nodes` (the tree as a flat list), each with `name`, `length`, `support` and `children` |
| `records` | `sdf` | `records`, each with its `number`, `atoms`, `bonds` and data `fields` |
| `waveform` | `vcd` | `timescale`, `scopes` (a flat list with parents), `variables`, `window` and `signals` |
| `fits` | `fits` | `units`: for each unit of the file its `kind`, `bitpix`, `axes`, `dataBytes` and header `cards`, and the `columns` of a table |
| `las` | `las` | The header of the tile. The check also verifies the record sizes. The reader skips coordinate system records. |
| `ply` | `ply` | `elements` holds the count of each element. `triangles` gives the count after the split of each face, or zero for a point cloud. |
| `dicom` | `dicom` | The permitted tags of the image, with no patient or study fields. |
| `cdf` | `cdf` | `format`, `encoding`, `majority`, `attributes` (the global attributes) and `variables`, each with its type, its sizes and its attribute entries |
| `dataset` | `hdf5`, `netcdf4` | The header, dimensions, variables and fixed attributes. |
| `dataset` | `netcdf` | `format`, `dimensions`, `attributes` and `variables`, without the array data |
| `map` | `geojson`, `wkt`, `gpx` | `projection`, `bounds`, `features`, `positions` and `geometries` (the count of each geometry type) |
| `decision` | `dmn` | `nodes` and `edges` (the requirements graph), and `tables`: each decision table with its hit policy, columns and rules |
| `molecule` | `xyz`, `pdb`, `cif` | `atoms` with the element and the position of each atom, `bonds` as pairs of atom positions, `counts`, and the `cell` of a crystal |
| `drawing` | `dxf` | `units`, `layers`, `blocks`, `entities` and `skipped` (the counts by kind) and `bounds` |

- A field that the source does not give is absent. A field named `line` is the source line of the item.
- A DOT subgraph is one group. The engine reads the graph through Graphviz with no layout, and maps the result to the schema.
- A SysML source gives the graph of one view. The options are `view`, `root` and `lenient`, as for a drawing.
- A Mermaid type of the browser stage, for example `flowchart`, rejects with `E_UNSUPPORTED`.
- An SCXML source gives each state as a node and each transition as an edge. A compound state is also a group. The section "SCXML" gives the fields.
- A CMMN source gives each plan item and each case file item as a node. Each on part of a sentry is an edge. A stage is also a group.
- A Modelica source gives the graph of one view. The options are `class`, `view` and `layout`, as for a drawing. The section "Modelica" gives the fields.
- The `tree` output gives the root first and a parent before its children. `children` holds the positions of the children in the list.
- The `decision` output gives each expression of a decision table as text. The section "DMN" shows the fields.
- The `fits` output reads the headers only. A card has a `keyword`, and a `value` and a `comment` when the file gives them.
- A table unit of the `fits` output has `columns`. A column has its `format`, and its `name` and its `unit` when the file gives them.
- The `cdf` output reads the records of the file and no value of a variable. A value of an attribute entry is one string or a list. The section "CDF files" gives the rules.
- The `solid` output builds the solid, and gives its bounding box in millimeters, its volume and its surface area.
- The `records` output gives each record of an SD file. A data field has a `name`, a `value` and a `line`. The toolkit does not load.
- The `waveform` output gives the scope tree of a VCD dump and the sample of the selected window. The options are those of the drawing.
- The `molecule` output gives each atom of an XYZ, PDB or CIF source. A bond is a pair of positions in `atoms`, counted from 0. The explicit bonds of a PDB file are first, and `counts.explicitBonds` gives their number. Each other bond is computed from a distance. The output takes no option.
- Each string goes through the rule for forbidden characters, and the result has a warning when the rule changed a string. An output over `maxMemoryMb` rejects with `E_LIMIT`.

The package ships each schema as a JSON Schema file (draft 2020-12). The schema files are experimental. Each file is a subpath of the package with the name `schemas/<name>.schema.json`. The names are `graph`, `sequence`, `plot`, `solid`, `tree`, `records`, `waveform`, `fits`, `cdf`, `las`, `ply`, `dicom`, `dataset`, `map`, `decision`, `molecule`, `drawing`, `lean`, `yaml` and `mdz`. The root entry exports the same schemas as the object `STRUCTURE_SCHEMAS`. It also exports the TypeScript types `GraphStructure`, `SequenceStructure`, `PlotStructure`, `SolidStructure`, `TreeStructure`, `FitsStructure`, `CdfStructure`, `LasStructure`, `PlySummary`, `DicomStructure`, `DatasetStructure`, `MapStructure`, `DecisionStructure`, `MoleculeStructure`, `DrawingStructure`, `LeanStructure` and `YamlStructure`.

The version of a schema is a whole number. A new optional field does not change the version, so a reader must ignore a field that it does not know. A removed field, a renamed field or a changed meaning raises the version.

## Configuration

Each render takes an optional configuration as its second argument. An environment variable or a configuration file can also set each value.

| Key | Environment variable | Default |
|---|---|---|
| `browser` | `SCIENG_BROWSER` | not set. The path of Chrome or Chromium. The browser stage needs it. |
| `cacheDir` | `SCIENG_CACHE_DIR` | the `scieng` folder in the cache folder of the platform: `%LOCALAPPDATA%` on Windows, `~/Library/Caches` on macOS, `$XDG_CACHE_HOME` or `~/.cache` on Linux. The downloaded TeX bundles are kept there. |
| `texBundleUrl` | `SCIENG_TEX_BUNDLE_URL` | the download folder of the release that matches the engine version, on GitHub. The TeX bundles load from there on first use. |
| `timeoutMs` | `SCIENG_TIMEOUT_MS` | 60000 |
| `maxSourceBytes` | `SCIENG_MAX_SOURCE_BYTES` | 10485760 (10 MiB) |
| `maxMemoryMb` | `SCIENG_MAX_MEMORY_MB` | 2048 |
| `rasterFont` | `SCIENG_RASTER_FONT` | the bundled Liberation Serif |
| `assetsUrl` | `SCIENG_ASSETS_URL` | the `assets/` folder of the package. If you use a custom folder, copy all the files after each upgrade. The 3D viewer needs the `fourjs.*.js` files for local rendering. A `file:` URL with a host other than `localhost` rejects with `E_CONFIG`. |
| `imageTimeoutMs` | `SCIENG_IMAGE_TIMEOUT_MS` | 15000 (the time limit of one remote image download, over all its redirects) |
| `maxImageBytes` | `SCIENG_MAX_IMAGE_BYTES` | 10485760 (the size limit of the body of one remote image, in bytes) |
| `allowNetwork` | `SCIENG_ALLOW_NETWORK` | `tex-bundles` (the DOT path makes no request) |
| `maxCadNodes` | `SCIENG_MAX_CAD_NODES` | 10000 |
| `maxCadFacets` | `SCIENG_MAX_CAD_FACETS` | 2000000 |
| `profileRemoveMs` | `SCIENG_PROFILE_REMOVE_MS` | 15000 (the longest wait to remove the profile folder of a browser after the kill) |
| `maxChemChars` | `SCIENG_MAX_CHEM_CHARS` | 1000 (the sum of the `\ce` and `\pu` argument lengths of one math source) |
| `maxMathChars` | `SCIENG_MAX_MATH_CHARS` | 8000 (the length of one math source, in characters) |
| `maxDrawingFacets` | `SCIENG_MAX_DRAWING_FACETS` | 100000 (the triangles of a solid for the pdf drawing of a CAD model) |
| `maxBatchRequests` | `SCIENG_MAX_BATCH_REQUESTS` | 100 (the most requests of one `renderAll` call; the largest value is 10000) |
| `batchConcurrency` | `SCIENG_BATCH_CONCURRENCY` | 4 (the most renders of one `renderAll` call that run at one time; the largest value is 64) |

`SCIENG_CONFIG` names a JSON configuration file. `loadConfig` returns the resolved configuration.

The default `timeoutMs` of 60 s covers a STEP part of 1.7 MiB with a wide margin. The sample `linkrods.step` has 1793282 bytes and 8772 triangles. It renders to GLB in 7.2 s to 7.6 s in three runs. The host is a laptop with an Intel Core i7-8850H and 12 logical cores. The render time grows with the size of the file. This measure does not give the largest file that fits. A render that passes `timeoutMs` ends with `E_TIMEOUT`. At `timeoutMs` 2000, the same file ends with the message "render did not finish within 1999 ms". The section "Graph size and `timeoutMs`" of [API.md](docs/architecture/API.md) gives the figures of the graph stage.

```js
await render({ type: "dot", source, format: "png" }, { timeoutMs: 10000, maxMemoryMb: 512 });
```

The heap limit holds under Node. Bun runs the engine, but Bun does not enforce the heap limit of a worker.

## Package entry points

The root entry holds `render`. The other module entries give access to one stage or the model file API. The entry `./package.json` exports the file `package.json` and holds no module.

A caller that needs only one stage can import the entry of that stage:

```js
import { dotToSvg } from "@danielsimonjr/sciengjs/graph";
import { svgToPng } from "@danielsimonjr/sciengjs/raster";

const { svg, warnings } = await dotToSvg("digraph { a -> b }");
const png = await svgToPng(svg, { scale: 1, maxMemoryMb: 512 });
```

A subpath call runs in the calling thread, without the worker and its limits. Use `render` for input that you do not trust.

### `@danielsimonjr/sciengjs`

```js
import { render, renderAll, capabilities } from "@danielsimonjr/sciengjs";
```

Main exports: `render`, `renderAll`, `check`, `toSarif`, `capabilities`, `loadConfig`, `RenderError`, `OPTION_TABLE`, `DIAGNOSTIC_CODES`, `INPUT_TYPES`, `OUTPUT_FORMATS`, `MODEL_INPUT_TYPES`, `MODEL_BASIC_FORMATS`, `modelBasicRoutes`, `packSourceFile` and `unpackSourceFile`.

Use it when you render any supported pair. `render` picks the stage from the input type and the output format. It runs the stage in a worker with a time limit and a memory limit. `renderAll` renders a list of requests and gives one result or one error for each request. `capabilities` reports which pairs this machine can render. `OPTION_TABLE` lists the options of each pair.

### `@danielsimonjr/sciengjs/lean`

```js
import { parseLean } from "@danielsimonjr/sciengjs/lean";

console.log(parseLean("def answer : Nat := 42").declarations);
```

Main exports: `parseLean`, `LeanOutline` and `LeanDeclaration`.

Use it when you need imports and named declarations from a Lean 4 module.
The reader does not check proofs or load imports.

### `@danielsimonjr/sciengjs/mdz`

```js
import { readMdz, writeMdz } from "@danielsimonjr/sciengjs/mdz";

const name = "assets/data/results.csv";
const bytes = new TextEncoder().encode("x,y\n1,2\n");
const file = writeMdz("# Results\n\n[Table](assets/data/results.csv)", {
  title: "Results",
  assets: [{ name, bytes, mime: "text/csv" }],
});
const doc = readMdz(file);
console.log(doc.entryPoint, doc.markdown, doc.files.get(name));
```

Main exports: `readMdz`, `writeMdz`, `MdzDocument` and `MdzOptions`.

Use it when you need the files in an archive or want to pack Markdown with local resources.
Use `MdzOptions` for the title and optional files under `assets/`. The writer reserves `assets/by-hash/`.
The `MdzDocument` result includes the manifest, file map and warnings. A stored file can share its input buffer.

### `@danielsimonjr/sciengjs/yaml`

```js
import { parseYaml } from "@danielsimonjr/sciengjs/yaml";

console.log(parseYaml("temperatures: [21, 22.5, null]"));
```

Main exports: `parseYaml` and `YamlValue`.

Use it when you need the values of one YAML data document with string keys.

### `@danielsimonjr/sciengjs/model`

```js
import { readFile, writeFile } from "node:fs/promises";
import { convertModelFile, modelFileName, readModelFile } from "@danielsimonjr/sciengjs/model";

const path = "pump.v2.scng.json";
const result = convertModelFile(path, await readFile(path));
const output = modelFileName(path); // pump.v2.scng
await writeFile(output, result.bytes, { flag: "wx" });
const file = readModelFile(output, result.bytes);
console.log(file.model.root.type, file.warnings);
```

Main exports: `MODEL_FILE_FORMATS`, `modelFormatFromPath`, `modelFileName`, `readModelFile` and `convertModelFile`.

Use it when you read or convert a [Scieng Universal Model](docs/superpowers/specs/scng-files.md).
Use `.scng` for the binary container and `.scng.json` for UTF-8 text.
The API accepts a file name and data in memory. The caller reads and writes the file.
To get JSON, call `convertModelFile(output, result.bytes, "model")`.
A file with binary data must stay in the container. A conversion to text gives `E_UNSUPPORTED` for that file.
For untrusted input, run the file operations in a worker with time and memory limits.

### `@danielsimonjr/sciengjs/graph`

```js
import { dotToSvg } from "@danielsimonjr/sciengjs/graph";
```

Main exports: `dotToSvg` and the type `DotSvgResult`.

Use it when you need only the SVG of a DOT graph. `dotToSvg` gives `{ svg, warnings }`. The call uses no worker and returns no `RenderResult`.

### `@danielsimonjr/sciengjs/raster`

```js
import { svgToPng } from "@danielsimonjr/sciengjs/raster";
```

Main exports: `svgToPng`, `isFontFile`, `MAX_PNG_PIXEL_MB` and the type `SvgToPngOptions`.

Use it when you already hold SVG text from any source and want PNG bytes. `svgToPng` needs the options `scale` and `maxMemoryMb`. The option `font` takes the bytes of one font file. A PNG that needs more pixel memory than `maxMemoryMb` or `MAX_PNG_PIXEL_MB` rejects with `E_LIMIT`.

### `@danielsimonjr/sciengjs/browser`

```js
import { renderHtmlPage } from "@danielsimonjr/sciengjs/browser";
```

Main exports: `renderHtmlPage`, `CdpConnection`, `forcedBrowserFlags`, `startRefusingProxy` and the types `HtmlPageRequest` and `HtmlPageResult`.

Use it when you draw one HTML page with a browser that you name. The request of `renderHtmlPage` holds the path of the browser (`browser`), the time limit (`timeoutMs`) and the format: `png`, `pdf`, `svg` or `dom`. The client refuses each request that is not the page. The result holds the bytes and the refused URLs.

### `@danielsimonjr/sciengjs/mermaid`

```js
import { renderMermaidSvg } from "@danielsimonjr/sciengjs/mermaid";
```

Main exports: `renderMermaidSvg`, `prepare`, `parseClassDiagram`, `parseStateDiagram`, `parseSequenceDiagram`, `layoutSequence`, `classToDot` and `stateToDot`.

Use it when you draw a class, state or sequence diagram without a browser, or when you read the model of such a diagram. `renderMermaidSvg` gives `{ svg, warnings }`. A Mermaid type that the native layouts do not draw rejects with `E_UNSUPPORTED`. `render` sends those types to the browser stage.

### `@danielsimonjr/sciengjs/math`

```js
import { mathToMathml, mathToSvg, mathmlToSvg, readMathml } from "@danielsimonjr/sciengjs/math";
```

Main exports: `mathToSvg`, `mathToMathml`, `mathmlToSvg`, `readMathml` and the type `MathOptions`.

Use it when you need the SVG of one formula in inline style. `render` always draws display style. `mathToSvg(source, { display: false })` draws inline style and returns the SVG text. `mathToMathml` gives the MathML text of LaTeX math. `mathmlToSvg` draws a MathML source. `readMathml` checks a MathML source and loads no MathJax module.

### `@danielsimonjr/sciengjs/plot`

```js
import { plotToSvg, bode } from "@danielsimonjr/sciengjs/plot";
```

Main exports: `plotToSvg`, `readPlotFigure`, `tableToFigure`, `touchstoneToFigure`, `readTouchstone`, `jcampToFigure`, `bode`, `step`, `impulse`, `poleZero`, `nyquist`, `rootLocus`, `linearTicks` and `logTicks`.

Use it when you compute a control plot or read a Plotly figure in your own code. Each control helper returns `{ figure, numbers }`. See [Control helpers](#control-helpers). `plotToSvg` returns the SVG text of a figure and its warnings.

### `@danielsimonjr/sciengjs/html`

```js
import { htmlToMarkdown } from "@danielsimonjr/sciengjs/html";
```

Main exports: `htmlToMarkdown`.

Use it when you need only the Markdown text of an HTML string. `htmlToMarkdown(html)` reads the page with parse5 and starts no browser. The option `assetPrefix` sets the path prefix of each asset link.

### `@danielsimonjr/sciengjs/mesh`

```js
import { cad, readCad, writeGlb } from "@danielsimonjr/sciengjs/mesh";
```

Main exports: `cad`, `readCad`, `writeGlb`, `writeStl`, `write3mf`, `writeUsda`, `writeUsdz`, `writeDxf`, `buildCad`, `drawCad`, `measureCad` and `parseCadDocument`.

Use it when you build a CAD document with the `cad` builder, or when you read STEP, IGES or BREP bytes to meshes. `writeGlb`, `writeStl`, `write3mf`, `writeUsda` and `writeUsdz` turn meshes into bytes. `writeDxf` turns contours into DXF bytes. `buildCad`, `drawCad` and `measureCad` run a CAD document without the worker.

### `@danielsimonjr/sciengjs/sysml`

```js
import { parseSysml, renderSysmlSvg } from "@danielsimonjr/sciengjs/sysml";
```

Main exports: `renderSysmlSvg`, `parseSysml`, `sysmlToDot`, `readSysmlOptions`, `tokenize` and `baseChain`.

Use it when you read a SysML source into a model for your own tool, or when you draw a view without the worker. `parseSysml` gives a `SysmlModel`. `renderSysmlSvg` takes the options `view`, `root` and `lenient`.

### `@danielsimonjr/sciengjs/bpmn`

```js
import { readBpmn, readXml, renderBpmnSvg } from "@danielsimonjr/sciengjs/bpmn";
```

Main exports: `renderBpmnSvg`, `readBpmn`, `bpmnToDot`, `drawBpmn`, `readXml`, `xmlAttribute` and `xmlPosition`.

Use it when you read a BPMN 2.0 file into a model for your own tool, or when you draw a process without the worker. `readBpmn` gives a `BpmnModel`, with the pools and lanes in `frames` and the complete positions of the file in `diagram`. `drawBpmn` draws a model that has a `diagram`. `readXml` is the strict XML reader of the stage. It gives a tree of elements with a namespace URI on each element.

### `@danielsimonjr/sciengjs/dmn`

```js
import { drawDmnTable, readDmn, renderDmnSvg } from "@danielsimonjr/sciengjs/dmn";
```

Main exports: `renderDmnSvg`, `readDmn`, `dmnToDot`, `drawDmnTable`, `readDmnOptions`, `wrapCell`, `dmnToStructure`, `writeDmnMarkdown` and `escapeDmnMarkdown`.

Use it when you read a DMN file into a model for your own tool, or when you draw a decision table without the worker. `readDmn` gives a `DmnModel` with the nodes, the requirements and each decision table. `renderDmnSvg` takes the options `decision` and `view`.

### `@danielsimonjr/sciengjs/network`

```js
import { readGraphml, readGexf, renderNetworkSvg } from "@danielsimonjr/sciengjs/network";
```

Main exports: `renderNetworkSvg`, `readGraphml`, `readGexf`, `readNetwork`, `selectLabel`, `networkToDot`, `networkToGraph`, `checkLayoutLimits` and `LAYOUT_LIMITS`.

Use it when you read a GraphML or GEXF file into a model for your own tool. Use it also when you draw a network without the worker. `readGraphml` and `readGexf` give a `NetworkGraph`. `renderNetworkSvg` takes the options `layout`, `label` and `rankdir`.

### `@danielsimonjr/sciengjs/scxml`

```js
import { readScxml, renderScxmlSvg, scxmlToGraph } from "@danielsimonjr/sciengjs/scxml";
```

Main exports: `renderScxmlSvg`, `readScxml`, `scxmlToDot`, `scxmlToGraph` and `transitionLabel`.

Use it when you read a state chart into a model for your own tool, or when you draw a chart without the worker. `readScxml` gives a `ScxmlModel` with the states, the initial states and the transitions. `scxmlToGraph` gives the `graph` structure. `renderScxmlSvg(source)` gives the SVG and the warnings. No function runs the chart.

### `@danielsimonjr/sciengjs/cmmn`

```js
import { readCmmn, renderCmmnSvg, cmmnToGraph } from "@danielsimonjr/sciengjs/cmmn";
```

Main exports: `renderCmmnSvg`, `readCmmn`, `cmmnToDot`, `cmmnToGraph`, `arrowLabel` and `markerRow`.

Use it when you read a case model into a model for your own tool, or when you draw a case without the worker. `readCmmn` gives a `CmmnModel` with the items of the case plan model and the arrows of the sentries. `cmmnToGraph` gives the `graph` structure. `renderCmmnSvg(source)` gives the SVG and the warnings. No function runs the case.

### `@danielsimonjr/sciengjs/modelica`

```js
import { parseModelica, modelicaToGraph, readModelicaOptions, renderModelicaSvg } from "@danielsimonjr/sciengjs/modelica";
```

Main exports: `renderModelicaSvg`, `parseModelica`, `tokenize`, `readModelicaOptions`, `modelicaToGraph`, `modelicaToDot`, `readPlacement` and `placementFactor`.

Use it when you read a Modelica text into a model for your own tool, or when you draw a view without the worker. `parseModelica` gives a `ModelicaModel` with the classes, the components, the `extends` clauses and the `connect` equations. `modelicaToGraph` gives the `graph` structure of one view. `renderModelicaSvg(source, options)` gives the SVG and the warnings. No function simulates a model or evaluates a text of the source.

### `@danielsimonjr/sciengjs/chem`

```js
import { chemToSvg, checkSmiles } from "@danielsimonjr/sciengjs/chem";
```

Main exports: `chemToSvg`, `checkSmiles`, `checkMolfile` and the four limits `MAX_SMILES_CHARS`, `MAX_CHEM_ATOMS`, `MAX_ATOM_BONDS` and `MAX_CHEM_RINGS`. For an SD file, the exports are `readSdf`, `selectSdfRecord`, `checkSdfRecord`, `sdfToSvg`, and limits such as `MAX_SDF_RECORDS` and `MAX_SDF_GRID`.

Use it when you draw a chemical structure without the worker, or when you check a source for your own tool. `chemToSvg(type, source)` gives the SVG and its warnings. The import of the subpath does not load the toolkit. The first call of `chemToSvg` loads it. Without the worker, no time limit stops the toolkit.

### `@danielsimonjr/sciengjs/wavedrom`

```js
import { readWaveJson, renderWavedromSvg } from "@danielsimonjr/sciengjs/wavedrom";
```

Main exports: `renderWavedromSvg`, `readWaveJson`, `parseWave` and `drawWaveDiagram`. The constant `EDGE_SHAPES` is the list of the edge shapes.

Use it when you draw a timing diagram without the worker, or when you read a WaveJSON source for your own tool. `readWaveJson` gives the rows of the diagram. `renderWavedromSvg` gives the SVG, its size and the warnings.

### `@danielsimonjr/sciengjs/newick`

```js
import { readNewick, renderNewickSvg } from "@danielsimonjr/sciengjs/newick";
```

Main exports: `renderNewickSvg`, `readNewick`, `layoutTree`, `drawNewickTree`, `scaleBarLength` and `newickToTree`.

Use it when you draw a tree without the worker, or when you read a Newick source for your own tool. `readNewick` gives the flat node list of the tree. `renderNewickSvg(source, layout)` gives the SVG, its size and the warnings.

### `@danielsimonjr/sciengjs/geojson`

```js
import { readGeoJson, renderGeoJsonSvg } from "@danielsimonjr/sciengjs/geojson";
```

Main exports: `renderGeoJsonSvg`, `readMapOptions`, `readGeoJson`, `readWkt`, `readGpx`, `readMapSource`, `drawMap`, `fitMap`, `projectX`, `projectY`, `mercatorY`, `ringCentroid`, `scaleBar` and `geoJsonToMap`.

Use it when you draw a map without the worker, or when you read a GeoJSON source for your own tool. `readGeoJson` gives the features, the bounds and the counts. `renderGeoJsonSvg(source, readMapOptions(options))` gives the SVG, its size and the warnings. `readWkt` and `readGpx` give the same model for a WKT source and for a GPX source. A third argument of `renderGeoJsonSvg`, `"wkt"` or `"gpx"`, selects the reader of that type.

### `@danielsimonjr/sciengjs/dxf`

```js
import { readDxf, renderDxfSvg } from "@danielsimonjr/sciengjs/dxf";
```

Main exports: `renderDxfSvg`, `readDxf`, `expandDrawing`, `drawDxf`, `bulgeArc`, `decodeMtext` and `dxfToDrawing`.

Use it when you draw a DXF drawing without the worker, or when you read a DXF file for your own tool. `readDxf` gives the layers, the blocks and the entities. `renderDxfSvg(source, options)` gives the SVG, its size and the warnings.

### `@danielsimonjr/sciengjs/vcd`

```js
import { readVcd, renderVcdSvg, sampleVcd } from "@danielsimonjr/sciengjs/vcd";
```

Main exports: `renderVcdSvg`, `readVcd`, `sampleVcd`, `sampleToDiagram`, `waveText`, `hexOf` and `vcdToStructure`.

Use it when you draw a window of a VCD dump without the worker, or when you read a dump for your own tool. `readVcd(source, options)` gives the scopes, the variables, the window and the kept changes. `sampleVcd` gives the cells of each selected signal. `renderVcdSvg(source, options)` gives the SVG, its size and the warnings.
### `@danielsimonjr/sciengjs/fits`

```js
import { readFits, renderFitsPng } from "@danielsimonjr/sciengjs/fits";
```

Main exports: `readFits`, `renderFitsPng`, `chooseImage`, `readPlane`, `limitsOf`, `stretchOf`, `writeGreyPng`, `describeTable`, `readColumn` and `fitsTableToFigure`.

Use it when you read the headers of a FITS file without the worker, or when you need the pixel values for your own tool. `readFits` gives the units of a file. `readPlane` gives the pixel values of one image. `writeGreyPng` writes a grey image of 8 bits as a PNG file. `describeTable` gives the columns of a table unit, and `readColumn` gives the values of one column. `fitsTableToFigure` gives the figure of a table for the plot stage.

### `@danielsimonjr/sciengjs/cdf`

```js
import { readCdf, readValues, cdfToFigure } from "@danielsimonjr/sciengjs/cdf";
```

Main exports: `readCdf`, `readValues`, `cdfToFigure`, `cdfStructure`, `valuesInRecord`, `epochToUnixMs`, `epoch16ToUnixMs` and `tt2000ToUnixMs`.

Use it when you read a CDF file without the worker, or when you need the values of a variable for your own tool. `readCdf` gives the variables and the attributes of a file. `readValues` gives the values of one variable in row order. `cdfToFigure` gives the figure of the plot stage.

### `@danielsimonjr/sciengjs/tex`

```js
import { renderTikzSvg, detectBundles } from "@danielsimonjr/sciengjs/tex";
```

Main exports: `renderTikzSvg`, `renderTex`, `detectBundles`, `loadBundles`, `TexTree`, `TexHost`, `runProgram` and `dviToSvg`.

Use it when you run the TeX engine in your own program. `renderTikzSvg(source, options, settings)` takes the bundle folder, the bundle URL, `allowNetwork` and the time limit as arguments. The other exports give the engine parts: the file tree, the host, the DVI reader and the bundle manager.

## Mermaid

The `mermaid` input draws class, state and sequence diagrams without a browser. A line outside the grammar rejects the render with `E_INPUT`, and the message names the line. Set `lenient` to `true` to skip such a line and get a warning instead.

Other Mermaid types, for example `flowchart` and `gantt`, need the browser stage. A `png` takes the option `scale` (above 0, not more than 8, default 1) on both paths. The browser path sizes the page from the `viewBox` of the diagram. The `svg` of the browser path has an explicit `width` and `height`. Any other `png` option rejects with `E_INPUT`.

```js
import { render } from "@danielsimonjr/sciengjs";

const source = "sequenceDiagram\nAlice->>Bob: Hello Bob\nBob-->>Alice: Hi Alice";
const { bytes, warnings } = await render({ type: "mermaid", source, format: "svg" }, {});
```

Other Mermaid diagram types (for example flowchart and gantt) go through the browser stage. They need `SCIENG_BROWSER`. Without it they reject with `E_STAGE_MISSING`. The pinned Mermaid build ships in the package, and the browser stage serves it to the page, so no request leaves the process.

## Math

The `math` input renders LaTeX math through MathJax. The output draws each glyph as a path, so it needs no font. The packages `ams`, `boldsymbol`, `color` and `mhchem` are loaded. A `\require` of a loaded package has no effect. A `\require` of a different package rejects with `E_UNSUPPORTED`. A character that the math font does not hold also rejects with `E_UNSUPPORTED`. The message names the character.

A formula with a tag (`\tag`, `\tag*`, or a tag in an `align`) gives a picture at the smallest width that MathJax states for it. The formula is at the center and each tag is at the right edge, so the left margin is as wide as the right one. An `equation` environment gets no automatic number.

A `png` takes the option `scale` (a finite number above 0, default 1). The `svg` takes no option.

```js
import { render } from "@danielsimonjr/sciengjs";

const svg = await render({ type: "math", source: "\\frac{a}{b}", format: "svg" });
const png = await render({ type: "math", source: "\\ce{H2O + CO2 -> H2CO3}", format: "png", options: { scale: 2 } });
```

### MathML

The format `mathml` gives a formula as data. The output is presentation MathML as text, from the TeX parser that the SVG uses. A browser shows MathML, and a screen reader speaks it.

```js
const result = await render({ type: "math", source: "\\frac{a}{b}", format: "mathml" });
const text = new TextDecoder().decode(result.bytes);
// <math xmlns="http://www.w3.org/1998/Math/MathML" display="block"> ... </math>
```

- The root has the MathML namespace and `display="block"`. The MIME type is `application/mathml+xml`.
- The text is ASCII. Each character outside ASCII is a numeric reference, for example `&#x3B1;`.
- The output holds no link, no `id`, no `class`, no `maction` element and no `data-` attribute.
- An arrow of `\ce{}` is the standard Unicode arrow. A chemical bond that has no Unicode character rejects with `E_UNSUPPORTED`.
- The output does not find a character that the math font does not hold. Only the SVG finds it.

The `mathml` input draws presentation MathML with the font of the `math` input. The output formats are `svg`, `png`, `webp`, `jpeg` and `pdf`.

```js
const source = `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block">
  <mfrac><mi>a</mi><mn>2</mn></mfrac><mo>+</mo><msqrt><mi>x</mi></msqrt>
</math>`;
const svg = await render({ type: "mathml", source, format: "svg" });
```

- The root must be `math` with `xmlns="http://www.w3.org/1998/Math/MathML"`. Each prefix is permitted: `m:`, `mml:` or none.
- A source with `display="block"` gets the display style. Each other source gets the inline style.
- A strict XML reader reads the source first. A DOCTYPE, an entity declaration and a processing instruction reject with `E_INPUT`.
- A named entity such as `&InvisibleTimes;` rejects with `E_INPUT`. Write the character, or a numeric reference such as `&#x2062;`.
- The engine reads 29 presentation elements. Each other element rejects with `E_INPUT` and the line. Some examples are `maction`, `annotation`, `annotation-xml`, `mglyph`, `mlabeledtr` and each content element.
- A `semantics` element has one child. Remove each `annotation` before the render.
- The engine reads 53 attributes, each with a rule for its value. Each other attribute rejects, for example `href`, `id`, `class`, `style`, `alttext` and `onclick`.
- A source has not more than `maxMathChars` elements, and its token text has not more than `maxMathChars` characters. The default is 8000.
- A character that the math font does not hold rejects with `E_UNSUPPORTED`, as for the `math` input.
- The design file lists the elements, the attributes and the value rules.
- `check` on a `mathml` source runs the reader and the checker. It draws nothing.

## TikZ

The `tikz` input runs an own WASM build of `tex.web` with `etex.ch`. The output formats are `svg`, `png` and `pdf`. A source is a bare picture or a full document.

- A bare source is the body of a document. The engine adds the `standalone` class and the `document` environment. The source can start with preamble statements: `\usepackage`, `\usetikzlibrary`, `\tikzset`, `\definecolor`, `\newcommand` and the other commands of the table in `src/tex/preamble.ts`. The `document` environment starts after the last of these statements. A statement that comes after the first drawing command belongs to the body.
- A source with a `\documentclass` is a full document. The engine adds the class option `dvisvgm` and nothing else.
- The engine adds no line break. A line number in an error is a line number of your source.
- A package or library that no bundle holds rejects with `E_UNSUPPORTED` before TeX runs. The message names the package or library and the line.
- Specials: the converter reads `\special{dvisvgm:raw ...}`, `dvisvgm:rawdef`, `dvisvgm:rawset`, `dvisvgm:endrawset`, `dvisvgm:rawput`, `dvisvgm:bbox` and `color push`/`color pop`. It ignores all other specials (`dvisvgm:img`, `ps:`, `html:` and the rest). The SVG goes through the shared output sanitiser (`src/svg/safe.ts`), as the SVG of the other stages does. The drawing markup of the pgf driver keeps its bytes. When that markup holds an `xlink:` attribute, the root of the SVG gets the `xlink` declaration. The sanitiser removes a script, an event handler, a `foreignObject`, an `image`, and a remote or script-scheme reference, with a warning. Markup that is not well-formed rejects with `E_INPUT`.
- The bundles download on first use from `SCIENG_TEX_BUNDLE_URL`. Each bundle has a pinned sha256. The core bundle is 9.4 MB and loads once for each process. The other bundles are small: `tikzlibs` 123 KB, `tikzlibs-extra` 110 KB, `diagrams` 72 KB, `science` 90 KB, `math` 722 KB and `color` 5 KB. The bundle `lmodern` holds the Latin Modern fonts and is 7.6 MB. It loads only for a source with the T1 or TS1 option of `fontenc`, or with the package `lmodern`.

<!-- tex-libraries:start -->
The generated lists below come from the detection table of the tex stage (`src/tex/detect.ts` and `src/tex/libraries.json`). A test compares them with the table. Run `node tools/tex/readme-libraries.ts --write` to update them.

Packages. A bundle loads only when the source needs one of its packages or libraries.

| Bundle | Packages |
|---|---|
| `lmodern` | `lmodern` |
| `core` | `array`, `calc`, `circuitikz`, `color`, `etoolbox`, `fontenc`, `graphicx`, `ifthen`, `inputenc`, `pgf`, `standalone`, `textcomp`, `tikz`, `xcolor`, `xkeyval`, `xspace` |
| `diagrams` | `smartdiagram`, `tikz-3dplot`, `tikz-cd` |
| `science` | `bussproofs`, `chemfig`, `chemgreek`, `l3packages`, `mhchem`, `simplekv` |
| `math` | `amsbsy`, `amscd`, `amsfonts`, `amsgen`, `amsmath`, `amsopn`, `amssymb`, `amstext`, `amsthm`, `eucal` |

The xcolor name tables `dvipsnames`, `svgnames`, `x11names` load the bundle `color`. A package option, a class option or `\PassOptionsToPackage` can name a table.

A package with the GPL as its only licence rejects with `E_UNSUPPORTED`. The message names the replacement:

| Package | Replacement |
|---|---|
| `pgfplots` | the plotly input type and the plot stage |
| `pgf-umlsd` | a Mermaid sequence diagram |
| `xy` | tikz-cd |
| `esvect` | \vec or \overrightarrow |
| `mathrsfs` | \mathscr from the AMS eucal package |

TikZ libraries. `\usetikzlibrary{...}` accepts 83 libraries of the pinned PGF release, as one name or in a comma list. The table gives the bundles that each library needs.

| Bundles | Libraries |
|---|---|
| `core` | `arrows.meta`, `bending`, `calc`, `curvilinear`, `fpu`, `topaths` |
| `core` + `diagrams` | `3d`, `arrows`, `backgrounds`, `cd`, `fadings`, `hobby`, `matrix`, `quotes`, `shadows`, `shapes.arrows`, `shapes.symbols` |
| `core` + `tikzlibs` | `angles`, `automata`, `babel`, `chains`, `decorations`, `decorations.footprints`, `decorations.fractals`, `decorations.markings`, `decorations.pathmorphing`, `decorations.pathreplacing`, `decorations.shapes`, `decorations.text`, `er`, `fit`, `fixedpointarithmetic`, `graphs`, `graphs.standard`, `intersections`, `lindenmayersystems`, `math`, `mindmap`, `patterns`, `patterns.meta`, `perspective`, `petri`, `plothandlers`, `plotmarks`, `positioning`, `scopes`, `shadings`, `shapes.geometric`, `shapes.misc`, `shapes.multipart`, `snakes`, `spy`, `svg.path`, `through`, `trees`, `turtle`, `views` |
| `core` + `tikzlibs-extra` | `calendar`, `folding`, `rdf`, `shapes.gates.ee`, `shapes.gates.ee.IEC`, `shapes.gates.logic`, `shapes.gates.logic.IEC`, `shapes.gates.logic.US` |
| `core` + `diagrams` + `tikzlibs` | `arrows.spaced`, `shapes`, `shapes.callouts` |
| `core` + `diagrams` + `tikzlibs-extra` | `datavisualization`, `datavisualization.3d`, `datavisualization.barcharts`, `datavisualization.formats.functions`, `datavisualization.polar`, `datavisualization.sparklines` |
| `core` + `tikzlibs` + `tikzlibs-extra` | `animations`, `circuits`, `circuits.ee`, `circuits.logic`, `circuits.logic.CDH`, `circuits.logic.IEC`, `circuits.logic.US`, `timelines` |
| `core` + `diagrams` + `tikzlibs` + `tikzlibs-extra` | `circuits.ee.IEC` |

`\usepgflibrary{...}` accepts 40 pgf libraries. The table gives the bundles that each pgf library needs.

| Bundles | Libraries |
|---|---|
| `core` | `arrows.meta`, `curvilinear`, `fpu`, `plothandlers` |
| `core` + `diagrams` | `arrows`, `fadings`, `hobby`, `shapes.arrows`, `shapes.symbols` |
| `core` + `tikzlibs` | `decorations.footprints`, `decorations.fractals`, `decorations.markings`, `decorations.pathmorphing`, `decorations.pathreplacing`, `decorations.shapes`, `decorations.text`, `fixedpointarithmetic`, `intersections`, `lindenmayersystems`, `patterns`, `patterns.meta`, `plotmarks`, `shadings`, `shapes.geometric`, `shapes.misc`, `shapes.multipart`, `snakes`, `svg.path` |
| `core` + `tikzlibs-extra` | `datavisualization.barcharts`, `datavisualization.formats.functions`, `datavisualization.polar`, `shapes.gates.ee`, `shapes.gates.ee.IEC`, `shapes.gates.logic`, `shapes.gates.logic.IEC`, `shapes.gates.logic.US` |
| `core` + `diagrams` + `tikzlibs` | `arrows.spaced`, `shapes`, `shapes.callouts` |
| `core` + `tikzlibs` + `tikzlibs-extra` | `timelines` |

A library that needs LuaTeX or a second program rejects with `E_UNSUPPORTED`. The message names the library and the line:

| Library | Reason |
|---|---|
| `graphdrawing` and its sub-libraries | it needs LuaTeX, and the engine is not LuaTeX |
| `luamath` and its sub-libraries | it needs LuaTeX, and the engine is not LuaTeX |
| `profiler` and its sub-libraries | it needs pdfTeX |
| `external` and its sub-libraries | it runs a second TeX program through write18, and write18 is off |

A library that is in no bundle rejects with `E_UNSUPPORTED` in the same way.
<!-- tex-libraries:end -->

## Plots

The `plot` input draws a chart from JSON. The source is a JSON text with the keys `data` and `layout`. The output formats are `svg`, `png`, `pdf` and `html`. The `svg` and `png` outputs make no network request. The `pdf` output prints the figure in the browser stage, so the render needs `SCIENG_BROWSER`. The pdf has one page with the size of the figure: `layout.width` by `layout.height`, 700 by 450 CSS pixels by default. The page holds vector paths and text, and no image. A figure side over 16384 CSS pixels rejects with `E_LIMIT` before the browser starts.

```js
import { render } from "@danielsimonjr/sciengjs";

const source = JSON.stringify({
  data: [{ type: "scatter", mode: "lines+markers", x: [0, 1, 2], y: [0, 1, 4], name: "y = x^2" }],
  layout: { title: { text: "Square" } },
});
const { bytes } = await render({ type: "plot", source, format: "svg" }, {});
```

The engine reads a subset of the Plotly figure format. The subset holds `scatter` traces, page and grid layout keys, `line` and `rect` shapes, and linear or log axes. A key outside the subset rejects with `E_INPUT` and the key path. Set `lenient` to `true` to skip such a key and get a warning. The `html` output is a page that draws the figure with Plotly Basic 4.3.1, the pinned build. This smaller build supports all the scatter plots that the reader accepts. The page loads that build from a CDN, with a subresource integrity hash. The package does not ship Plotly. The full subset is in the [design](docs/superpowers/specs/2026-11-01-scieng-engine-design.md), section PLOT.

The reader applies these rules:

- A figure has the top-level keys `data` and `layout` only.
- The first axis of each letter is `xaxis` or `yaxis`. The other axes are `xaxis2`, `xaxis3` and up, with no leading zero. Plotly also accepts `xaxis1` for the first axis. This reader rejects `xaxis1`, so that each axis has one name.
- An axis key must name an axis of a subplot in `layout.grid`.
- `tickformat` is `.Nf` only, with N from 0 to 20. N sets the fixed decimals of the tick labels.
- `dtick`, `width` and `height` must be above zero.
- One axis has 1000 ticks at most. A `dtick` that gives more ticks rejects with `E_INPUT` and the key path, for example `layout.xaxis.dtick`.

A tick label that needs more than 20 decimals uses exponent form, for example `1e-300`. A log axis that spans too many decades for minor ticks shows major ticks only.

An axis with `type: "date"` shows dates in UTC:

- A value is a number: the count of milliseconds from 1 January 1970, 00:00 UTC. A date as a string rejects.
- Each value and each end of a `range` must be in the years 1 to 9999.
- The axis has 6 ticks or less. The step is a round count of milliseconds, seconds, minutes, hours, days, months or years.
- A label is `YYYY`, `YYYY-MM` or `YYYY-MM-DD` for a step of a day or more. For a smaller step, the label is the time, and the first label has the date too.
- A date axis takes no `dtick` and no `tickformat`. A date axis has no zero line. A count has no leap second.

### Tables: CSV and TSV

The `csv` and `tsv` inputs draw a table of numbers as a plot. The output formats are `svg`, `png`, `pdf` and `html`, as for the `plot` input.

```js
import { render } from "@danielsimonjr/sciengjs";

const source = "time,force,temperature\n0,1.5,20\n1,2.5,21\n2,2.0,22\n";
const { bytes } = await render({ type: "csv", source, format: "svg", options: { x: "time", y: "force,temperature", type: "line" } }, {});
```

The reader follows RFC 4180. The separator of `csv` is a comma, and the separator of `tsv` is a tab. The reader does not guess the separator.

- The first record holds the column names. Set `header` to `false` for a table with no names. The name of column N is then `column N`.
- `x` selects the column of the horizontal axis. Without `x`, the horizontal value is the record number, from 1.
- `y` selects one or more columns. Write the columns as one CSV record, for example `force,"load, max"`. Without `y`, the figure shows each column that is not the `x` column.
- A selector is a column name, or a column number from 1. A name that agrees with a column has priority over a number.
- `type` is `line` (the default), `scatter` or `bar`. `title` sets the title of the figure.
- Each cell of a selected column must be a decimal number, such as `12`, `-0.5` or `1.5e-3`. A cell that is not a number rejects with `E_INPUT` and its line.
- The reader does not read a column that is not selected. That column can hold text.
- The reader never evaluates a cell. A cell that starts with `=`, `+`, `-` or `@` is text or a number, and never a formula.
- The plot stage has no date axis. A selected column of dates rejects with `E_INPUT`. Convert each date to a number first.
- A field in double quotes can hold the separator, a line end and a quote pair. A bad quote rejects with `E_INPUT` and its line.
- Each record must have the field count of the first record.
- The limits are 100000 data records, 256 fields in a record, 1024 characters in a field and 5000 bars. More rejects with `E_LIMIT`.

A `bar` figure draws each bar as a rectangle from zero. A square marker at the top of each bar gives the series its legend entry.

The function `tableToFigure` of the `./plot` subpath returns the figure of a table. Use it to change the figure before a `plot` render.

### Touchstone files

The `touchstone` input draws the network parameters of a Touchstone file as a plot. A network analyzer writes such a file, with the endings `.s1p` to `.s4p`. The output formats are `svg`, `png`, `webp`, `jpeg`, `pdf`, `html` and `json`, as for the `plot` input.

```js
import { render } from "@danielsimonjr/sciengjs";

const source = "# GHz S MA R 50\n1.0 0.10 -20 0.95 -40 0.95 -40 0.12 -25\n2.0 0.30 -45 0.80 -85 0.80 -85 0.28 -50\n";
const { bytes, warnings } = await render({ type: "touchstone", source, format: "svg", options: { view: "db", params: "S11,S21" } }, {});
```

The reader reads version 1 of the format. The horizontal axis is the frequency in the unit of the file.

- The option line starts with `#`, for example `# GHz S MA R 50`. The defaults are `GHz`, `S`, `MA` and 50 ohms. The tokens can be in any order and in any case.
- The parameter kinds are `S`, `Y` and `Z`. The number formats are `MA`, `DB` and `RI`.
- The character `!` starts a comment.
- `ports` gives the port count, from 1 to 4. Without it, the count comes from the count of numbers of the first data line.
- A file of two ports has the order `S11`, `S21`, `S12`, `S22` on one line. A file of three or of four ports has the row order, with continuation lines.
- `view` is `db` (the default), `phase` or `vswr`. The view `db` is 20 times the base-10 logarithm of the magnitude. The view `phase` is in degrees.
- The view `vswr` is for a reflection parameter of the kind `S` only, such as `S11`. Another parameter rejects with `E_INPUT`.
- `params` selects the parameters, for example `S11,S21`. Without it, the figure shows each parameter of the view. `title` sets the title of the figure.
- A magnitude of 0 has no value in dB. The reader drops such a point and reports one warning with the line of the first point.
- A fault of the source rejects with `E_INPUT` and its line. Two examples are a token that is not a number and a line with a wrong count of numbers.
- A keyword of version 2, the kinds `G` and `H`, and noise data reject with `E_UNSUPPORTED`.
- The limits are 100000 data records and 4096 characters in a line. More rejects with `E_LIMIT`.
- The figure shows the numbers of the file. The reader does not scale the frequency or the values.

The function `touchstoneToFigure` of the `./plot` subpath returns the figure of a file and the warnings. The function `readTouchstone` returns the numbers of the file.

### Spectra: JCAMP-DX

The `jcamp` input draws one spectrum of a JCAMP-DX file (`.jdx` or `.dx`) as a plot. The output formats are `svg`, `png`, `webp`, `jpeg`, `pdf`, `html` and `json`.

```js
import { readFileSync } from "node:fs";
import { render } from "@danielsimonjr/sciengjs";

const source = readFileSync("ethanol-infrared.jdx", "utf8");
const { bytes } = await render({ type: "jcamp", source, format: "svg" }, {});
```

The reader is a part of the engine, and the engine gets no new dependency. The reader stops at the first fault and gives the line.

- A file holds labelled data records such as `##TITLE=` and `##XUNITS=`, then one data table, then `##END=`.
- The reader compares a label with no difference of case. It ignores each blank, `-`, `/` and `_` of a label. The characters `$$` start a comment.
- `##XYDATA=(X++(Y..Y))` gives a curve. Each data line holds one X value and then the Y values.
  - The Y values can use the forms AFFN, PAC, SQZ, DIF and DUP of the standard, and a line can mix them.
  - The X of a point comes from `FIRSTX`, `LASTX` and `NPOINTS`. The X value of each line is a check, with a tolerance of half a point distance.
  - After a line that ends with a DIF form, the first Y of the next line is the Y check. A check that fails rejects with `E_INPUT` and the line.
  - In a number, `E` before a sign and a digit is an exponent. With no sign, `E` is the SQZ character of +5.
- `##PEAK TABLE=(XY..XY)` gives one bar for each peak, as a mass spectrum has it.
- The count of the points or peaks must be equal to `NPOINTS`.
- `TITLE` is the title of the figure. `XUNITS` and `YUNITS` are the titles of the axes.
- With `XUNITS` equal to `1/CM`, the horizontal axis is reversed, as for an infrared spectrum. Each other unit keeps the default direction.
- The reader does not reduce the points, so the peaks of the figure are the peaks of the file.
- The `json` output is the `plot` schema with the field `records`: each labelled data record with `label`, `value` and `line`.
- The input takes no option of its own. `png`, `webp` and `jpeg` take `scale`, and `webp` and `jpeg` take `quality`.
- The limits are 100000 points, 5000 peaks, 1024 characters in a line and 1000 records. A record value has at most 4096 characters. More rejects with `E_LIMIT`.
- A compound file (`##DATA TYPE=LINK`, `##BLOCKS=`) and `##NTUPLES=` data reject with `E_UNSUPPORTED`. Peak assignments are not supported.

The function `jcampToFigure` of the `./plot` subpath returns the figure and the records of a file. `decodeAsdfLine` decodes one data line.

### Control helpers

The `./plot` subpath has six helpers. Each helper takes a transfer function `{ num, den }` with the coefficients of the numerator and the denominator, highest power first. Each helper returns `{ figure, numbers }`. The `figure` is a plot figure. Pass it to `render` as JSON text to draw it. The `numbers` hold the key values that the analysis derives from the same model.

Frequencies are in rad/s. Margins and phases are in degrees. Overshoot is in percent.

`bode` returns the crossover frequencies and the margins:

```js
import { bode } from "@danielsimonjr/sciengjs/plot";

const { figure, numbers } = bode({ num: [10], den: [1, 1, 0] });
// numbers.gainCrossover is about 3.08, numbers.phaseMargin is about 17.96
```

`step` returns the final value, the rise time, the settling time, the overshoot and the peak time:

```js
import { step } from "@danielsimonjr/sciengjs/plot";

const { figure, numbers } = step({ num: [1], den: [1, 0.6, 1] });
// numbers.overshoot is about 37.2, numbers.riseTime is about 1.32
```

The step helper measures the peak and the overshoot in the direction of the final value, so a negative DC gain gives a correct overshoot. A response with no peak before the end of the time grid has a `peakTime` of `null` and an `overshoot` of 0. A system with a pole on or right of the imaginary axis has no final value: each number is `null`. The rise and settling times are interpolated between samples.

The helpers reject with `E_INPUT` when the roots of the model do not converge, or when a computed value is not finite. A pole or a zero at 0 is exact and does not set the frequency range.

`impulse` returns the peak value and its time:

```js
import { impulse } from "@danielsimonjr/sciengjs/plot";

const { figure, numbers } = impulse({ num: [1], den: [1, 1] });
// numbers.peak is 1, numbers.peakTime is 0
```

`nyquist` returns the least distance from the curve to the point -1:

```js
import { nyquist } from "@danielsimonjr/sciengjs/plot";

const { figure, numbers } = nyquist({ num: [10], den: [1, 1, 0] });
// numbers.minDistanceToMinusOne is about 0.299
```

`poleZero` returns the poles and the zeros:

```js
import { poleZero } from "@danielsimonjr/sciengjs/plot";

const { figure, numbers } = poleZero({ num: [1, 3], den: [1, 2, 5] });
// the poles are -1 + 2j and -1 - 2j, the zero is -3
```

`rootLocus` returns the breakaway points and the gain at each point:

```js
import { rootLocus } from "@danielsimonjr/sciengjs/plot";

const { figure, numbers } = rootLocus({ num: [1], den: [1, 3, 2] });
// numbers.breakawayPoints[0] is { re: -1.5, k: 0.25 }
```

To draw a helper figure, pass it to `render`:

```js
import { render } from "@danielsimonjr/sciengjs";
import { bode } from "@danielsimonjr/sciengjs/plot";

const { figure } = bode({ num: [10], den: [1, 1, 0] });
const { bytes } = await render({ type: "plot", source: JSON.stringify(figure), format: "html" }, {});
```

## HTML

The `html` input is an HTML document. The `png` and `pdf` outputs use the browser stage, so the render needs `SCIENG_BROWSER`. The page can load no other resource. The browser stage refuses each request that is not the page, and each refused URL gives a warning.

The `png` output takes the options `width` and `height`. They set the viewport in CSS pixels (800 by 600 by default, at most 16384). The option `scale` sets the device scale (1 by default, at most 8). The option `selector` takes a CSS selector of 1 to 512 characters. The png then shows the box of the first element that matches, at the option `scale`, and not the page.

```js
import { render } from "@danielsimonjr/sciengjs";

const source = '<div id="card" style="width:120px;height:80px;background:#c00"></div>';
const { bytes } = await render({ type: "html", source, format: "png", options: { selector: "#card", scale: 2 } }, {});
// A png of 240 by 160 pixels.
```

The `selector` option follows these rules:

- No match rejects with `E_INPUT`, and so does a selector that is not CSS. An element with no size rejects with `E_INPUT`, and so does an element that starts left of or above the page. Each message names the selector.
- A box with a side over 16384 CSS pixels rejects with `E_LIMIT`. A box over 67108864 device pixels at the scale also rejects with `E_LIMIT`. The check runs before the capture.
- More than one match gives a warning, and the png shows the first match.
- The selector reaches the page as data, never as script text. A selector with quotes or a closing script tag runs no code.
- The `pdf` output takes no option.

## MDZ documents

An [MDZ file](https://danielsimonjr.com/mdz-format/) stores Markdown, a manifest and resources in a ZIP archive.
Use `mdz` as the input type for bytes. To create a file, use the `mdz` output with Markdown, HTML, Jupyter, CAD, DMN, Lean or YAML.
Each input with an `md` output uses the same options for `mdz`. For HTML, `downloadImages: true` puts saved images under `assets/images/`.

```js
import { readFile, writeFile } from "node:fs/promises";
import { check, render } from "@danielsimonjr/sciengjs";

const source = await readFile("workbook.mdz");
const { diagnostics } = await check({ type: "mdz", source });
console.log(diagnostics);
const page = await render({ type: "mdz", source, format: "html" });
await writeFile("workbook.html", page.bytes);
const report = await render({ type: "markdown", source: "# Results\n\nMass = 2 kg\n", format: "mdz" });
await writeFile("report.mdz", report.bytes);
```

- `md` returns the primary Markdown bytes. The other files except the manifest are in `assets` with their archive paths.
  Treat all extracted files as untrusted. Use `json` for the manifest, Markdown text, entry point and file sizes.
- Both model formats keep the complete archive. Use `unpackSourceFile` for an exact copy.
- The static page displays code cells as text. It runs no scripts or kernels and follows no includes.
  Images can use local PNG, JPEG, still WebP and sanitized SVG files. The reader makes no network requests.
  PDF, PNG, WebP, JPEG and SVG need a browser. SVG embeds a PNG of the page.
- The [reader](docs/superpowers/specs/mdz.md) accepts a subset of MDZ 2.0 RC1 and 1.1 with stored or deflated files.
  It checks ZIP paths, CRCs, SHA-256 and SHA-512. It warns about unverified BLAKE3 digests and signatures.
  The limits are 1024 entries and 32 MiB after expansion. The configured source limit also applies.
  A page can have 100000 lines and 100000 table cells. The image limits are 4 MiB per file and 16 MiB in total.
- The writer produces reproducible MDZ 2.0 files with the media type `application/vnd.mdz-container+zip`.
  It uses a fixed date and a document ID derived from the title, content and assets. It reads no files from Markdown links.

## Markdown documents

The `markdown` input is one Markdown document with diagram blocks. One call renders the text and each diagram. The page formats are `html` and `pdf`. The `mdz` output stores the source.

````js
import { render } from "@danielsimonjr/sciengjs";

const source = [
  "# Report",
  "",
  "The unit has *two* parts.",
  "",
  "```dot",
  "digraph { pump -> tank }",
  "```",
  "",
  "```math",
  "Q = A \\cdot v",
  "```",
].join("\n");
const { bytes, warnings } = await render({ type: "markdown", source, format: "html" }, {});
// One HTML file with two inline SVG diagrams.
````

- **Diagram blocks.** A fenced block with the language `dot`, `mermaid`, `math`, `sysml`, `plot` or `wavedrom` becomes an inline SVG. A `mermaid` block takes the class, state and sequence diagrams only. A fenced block with any other language is a normal code block.
- **A block that fails.** The page shows an error box in place of the diagram, and the result has a warning with the line of the block. Set the option `strict` to `true` to reject the render. The error then has the code of the block error and the line of the opening fence.
- **The page.** The `html` output is one self-contained file: inline SVG, one inline style element, no script and no remote reference. A `meta` element gives the Content-Security-Policy of the engine pages. The `pdf` output prints the same page in the browser stage, so the render needs `SCIENG_BROWSER`.
- **Check mode.** The call `check` has no check for a `markdown` source. The call gives one `I_NO_CHECK` diagnostic.
- **Round trip.** Each diagram keeps its source in the page. The `html` to `md` pair gives each fenced block again.
- **Limits.** The whole document renders in one worker, under the one `timeoutMs` and the one `maxMemoryMb` of the call. A document holds 64 diagram blocks or fewer. The page holds 32 MiB or less. The result holds 100 warnings or fewer, and one more line counts the others.

The reader takes a subset of CommonMark:

- headings with `#`, paragraphs and line breaks;
- emphasis, strong text and inline code;
- fenced code blocks, block quotes and thematic breaks;
- ordered and unordered lists with one nested level;
- links and pipe tables.

The page shows each construct outside the subset as text. These constructs are setext headings, indented code blocks, link reference definitions, autolinks, link titles and character references.

The reader obeys these safety rules:

- Raw HTML in the source is text. The page shows the tag and never runs it.
- A link becomes a hyperlink only when its URL starts with `http://`, `https://`, `mailto:` or `#`. Any other link becomes its text, with a warning.
- The engine loads no image. An image becomes its alt text, with a warning.

## Jupyter notebooks

The `ipynb` input is one Jupyter notebook of format 4. The engine shows the notebook as the file holds it, for a reader with no Jupyter. The output formats are `html`, `pdf`, `md` and `mdz`.

```js
import { readFileSync } from "node:fs";
import { render } from "@danielsimonjr/sciengjs";

const source = readFileSync("analysis.ipynb", "utf8");
const { bytes, warnings } = await render({ type: "ipynb", source, format: "html" }, {});
// One HTML file with the text, the code and the stored outputs of the notebook.
```

- **No code runs.** The engine never runs a cell. Each output is the output that the file holds.
- **No HTML of the notebook.** The page shows each text of the notebook as escaped text. The engine never uses a `text/html` value, an `application/javascript` value or a widget.
- **Cells.** A Markdown cell goes through the Markdown reader of the section "Markdown documents", so a diagram block is drawn. A code cell becomes a code block with the language of the notebook and the label `In [n]:`. A raw cell becomes preformatted text.
- **Text outputs.** A stream and an error become preformatted text. The engine removes each ANSI escape sequence, so a traceback with colours is plain text.
- **Results.** From one result, the engine takes the first form that it can show: `image/png`, `image/jpeg`, `image/svg+xml`, one formula of `text/latex`, then `text/plain`. A result with none of these forms becomes the line `output not shown`, and the result of the render has one warning for each MIME type.
- **Images.** A PNG or JPEG goes into the page as a `data:` image after its checks. The checks are strict base64, the signature and the pixel size from the header. An image holds 4 MiB or less, 8192 pixels or fewer on a side and 16777216 pixels or fewer. A notebook holds 256 images or fewer and 16 MiB of images or less. An SVG goes through the sanitiser.
- **An output that fails.** An image that fails a check becomes a warning, and the next form of the result is shown. Set the option `strict` to `true` to reject the render. The option also applies to a diagram block and to a formula.
- **Options.** `outputs: false` hides each output. `code: false` hides each code cell. The `md` pair takes these two options and no `strict`.
- **The `md` output.** A Markdown cell is copied as it is. A code cell and each text output become fenced blocks. An image becomes the line `[image output not shown]`.
- **The page.** The `html` output is the page of the section "Markdown documents", with the same Content-Security-Policy and no script. The `pdf` output prints that page in the browser stage, so the render needs `SCIENG_BROWSER`.
- **Check mode.** The call `check` reads the JSON and the structure of the notebook. A fault of the structure names its cell, and the first cell is cell 1. A fault of the JSON has a line and a column when the JSON parser of the runtime gives a position.
- **Limits.** A notebook holds 2000 cells or fewer, 200 outputs or fewer in a cell and 8388608 characters of text or fewer. The diagram blocks and the formulas are 64 or fewer together. The source obeys `maxSourceBytes`, and many notebooks with plots are larger than its default.
- **Not read.** The engine does not draw a formula in the text of a Markdown cell. The engine does not read the attachments of a cell. A notebook of format 3 rejects with `E_UNSUPPORTED`.

## CAD

A CAD document is a CSG model in JSON. The engine reads the document as data. The engine runs no code from the document. The node types are:

- the primitives `cube`, `cylinder`, `sphere` and `polyhedron`;
- the 2D profiles `rectangle`, `circle` and `polygon`, only as the child of `extrude` or `revolve`;
- the operations `union`, `difference` and `intersection`;
- the transforms `translate`, `rotate`, `scale` and `mirror`.

Each node can have a `name` and a `color`.

The builder functions of the `./mesh` subpath write the same document from a TypeScript program:

```js
import { cad } from "@danielsimonjr/sciengjs/mesh";
import { render } from "@danielsimonjr/sciengjs";

const plate = cad.difference([
  cad.cube([40, 20, 4], { color: [0.7, 0.7, 0.7] }),
  cad.translate([10, 10, -1], cad.cylinder(6, 3, { color: [0.2, 0.4, 1] })),
]);
const source = JSON.stringify(cad.cadDocument(plate, { segments: 48 }));
const { bytes } = await render({ type: "cad", source, format: "stl" }, {});
```

- The faces keep the colour of the primitive that made them. The cut face of a `difference` has the colour of the cutter.
- The faces keep the name of the primitive that made them. A primitive takes the name of the nearest named node above it, up to a child of the root. The name of the root node is the name of the mesh. A name has 256 characters or fewer. The `glb`, `3mf`, `html` and `png` outputs carry the name of a face group as the name of its material. The other formats carry no face name.
- STL holds no colour and no name. A coloured model gives a warning in STL.
- `format: "3mf"` gives a 3MF package that keeps the colours and the names. The unit is millimeter.
- `format: "usda"` gives a USD text file, and `format: "usdz"` gives a USD package. The section "USD output" gives the rules.
- `format: "dxf"` gives a 2D drawing in the X-Y plane: the outline of the model, or with the option `z` the section at that height. Each closed contour is one closed polyline, in millimetres.
- `format: "pdf"` gives a one-page third-angle drawing on A4 landscape: the front, top and right views, three dimensions and a title block. Each view draws the feature edges: a visible edge is a solid line and a hidden edge is a dashed line. A round hole whose axis is the X, the Y or the Z axis gets a callout, for example `Ø8 THRU` or `2X Ø4 THRU`. The option `title` (1 to 80 characters) sets the title. A long title gets a smaller text height. The browser stage prints the drawing, so the render needs `SCIENG_BROWSER`. The pdf holds no colour. A solid with more than `maxDrawingFacets` triangles rejects with `E_LIMIT` before the views are drawn.
- `format: "svg"` gives the same drawing as an SVG, with no browser. The option `title`, the limit `maxDrawingFacets` and the warnings are those of the `pdf` output.
- A STEP, IGES or BREP file also renders to `svg` and to `pdf`, as the same third-angle drawing. The drawing is in millimeters, and its one option is `title`. Each mesh of the file must be a closed solid.
- `format: "md"` gives a report of the design for manufacture in Markdown: the size, the volume and the surface area, and three checks. The overhang check gives the area that needs support for a print along +Z (option `overhang`, default 45 degrees from the vertical). The wall check finds the walls thinner than the option `minWall` (default 0.8 mm) in 32 sections on each axis. The sections use a frame from the flat faces of the part, so the verdicts do not change when the model is turned or moved. The gap check finds the slots, holes and clearances narrower than the option `minGap` (default 0.5 mm) in the same sections. A failed check does not reject the render.
- A document with more than `maxCadNodes` nodes rejects with `E_LIMIT` before the solid operations start. The depth of a document has no limit of its own: no walk over the document uses the call stack in proportion to its depth. A model with more than `maxCadFacets` facets also rejects with `E_LIMIT`.
- A bad value rejects with `E_INPUT`. The message gives the JSON path, for example `model.children[1].radius`.
- Every number is finite. A length is at most 1e6 mm. A `size`, a `radius`, a `height` and a scale `factor` are at least 1e-6 mm. A mirror `normal` has a length from 1e-100 to 1e100. An angle is any finite number.
- A node that reaches more than 1e6 mm from the origin through its transforms rejects with `E_INPUT` at that node. A scale that shrinks a primitive below 1e-6 mm rejects the same way.
- Every output format holds finite numbers only. A value that is not finite, or that a single-precision float cannot hold, rejects with `E_INPUT`. The message names the format.

### Mesh files: STL and glTF binary

The input types `stl` and `glb` read a mesh file. The source is the file bytes, as a `Uint8Array`.

```js
import { readFileSync } from "node:fs";
import { render } from "@danielsimonjr/sciengjs";

const part = new Uint8Array(readFileSync("part.stl"));
const page = await render({ type: "stl", source: part, format: "html" });
const model = await render({ type: "stl", source: part, format: "glb" });
const print = await render({ type: "glb", source: model.bytes, format: "stl" });
```

- An `stl` file is binary or ASCII. The reader finds the kind from the byte length, because the header of a binary file can start with `solid`.
- A `glb` file is glTF 2.0 binary with its buffer in the file. A buffer or an image with a `uri` rejects with `E_INPUT`. The reader makes no network request and reads no other file.
- The reader of a `glb` file applies the transforms of the nodes. It keeps the colour and the name of each material.
- These features of a `glb` file reject with `E_INPUT`: a required extension, a sparse accessor, and a primitive that is not a list of triangles.
- The readers read no texture, no animation and no normal. They do not repair a mesh.
- The readers keep the numbers of the file and convert no unit. The `dxf`, `usda` and `usdz` outputs read the numbers as millimeters.
- The `dxf`, `svg` and `pdf` outputs need a closed solid. A mesh that is not closed rejects with `E_INPUT`.
- The `svg` and `pdf` outputs are the third-angle drawing, with the option `title`.
- The limits are `maxSourceBytes` for the file and `maxCadFacets` for the triangles. A file over a limit rejects with `E_LIMIT`.
- The functions `readStl` and `readGlb` of `@danielsimonjr/sciengjs/mesh` give the meshes of a file. Each takes the bytes and the triangle limit.

### LAS point clouds

Give the bytes of a small LAS tile to `render` or `check` with `type: "las"`.
The engine reads LAS 1.2 to 1.4 (point formats 0 to 3, and 6 to 8 in 1.4).
It skips coordinate system records. It rejects LAZ compression and waveform formats.
The limit `maxSourceBytes` applies to the whole file before the reader selects points.

Use `json` for the header. The check reads the header and checks record sizes.
For the viewer or GLB, `maxPoints` limits the number of points to draw.
The reader takes point zero and then each Nth point, where N is the point count
divided by the limit and rounded up. The default limit is 100000.
The default `color` is `class`. Use `elevation` for blue at the bottom and red at the top.
Use `rgb` for stored colour in formats 2, 3, 7 and 8.
The viewer uses the coordinates of the file after scale and offset, with 32-bit precision.

### PLY meshes and point clouds

Give the bytes of a PLY 1.0 file to `render` or `check` with `type: "ply"`.
The reader takes ASCII and binary data in both byte orders.
It reads the vertex positions, normals and RGB colours (three unsigned bytes).
A face with more than three vertices gives a fan of triangles. Use convex faces.
The limit `maxCadFacets` applies to the vertex count and the triangle count separately.
The `svg` and `pdf` drawings need a closed solid.
A file with no faces gives a point cloud. Use `html`, `png` or `glb` to see the points.
For either kind of file, use `json` for the counts of the elements and the triangle count.

### Mesh files: OBJ and 3MF

The input types `obj` and `3mf` read a mesh file too. An `obj` source is text. A `3mf` source is the file bytes.

```js
import { readFileSync } from "node:fs";
import { render } from "@danielsimonjr/sciengjs";

const model = await render({ type: "obj", source: readFileSync("part.obj", "utf8"), format: "glb" });
const print = await render({ type: "3mf", source: new Uint8Array(readFileSync("part.3mf")), format: "stl" });
console.log(print.warnings);
```

- Each type goes to `html`, `png`, `webp`, `jpeg`, `glb`, `stl`, `usda`, `usdz`, `u3d`, `pdf3d`, `prc`, `dxf`, `svg` and `pdf`. The `stl` options apply.
- A warning of a reader is a warning of each output of the file.
- The limits are `maxSourceBytes` for the file and `maxCadFacets` for the triangles. A vertex count over three times `maxCadFacets` also rejects with `E_LIMIT`.
- The functions `readObj` and `read3mf` of `@danielsimonjr/sciengjs/mesh` give the meshes and the warnings of a file.

OBJ:

- The reader reads `v` and `f`. A face reference is `i`, `i/t`, `i//n` or `i/t/n`. A negative index counts from the last vertex.
- A face with more than three vertices becomes a fan of triangles, with one warning. The fan is correct for a convex face only.
- `o` and `g` start a new mesh with a name. A backslash at the end of a line joins the line with the next line.
- The reader reads no material file. `mtllib` and `usemtl` give one warning, and the model has no colour.
- Lines, points and free-form geometry are skipped with a warning. Texture vertices and normals are skipped with no warning.
- An index of 0, an index out of range and a number that is not finite reject with `E_INPUT` and the line. A statement that the reader does not know rejects too.

3MF:

- A 3MF file is a ZIP archive. The engine has its own ZIP reader, with no other package. The reader writes no file. A `usdz` package uses the same ZIP reader.
- The reader accepts stored and deflated entries. It checks each offset and each size against the file, and it checks the CRC-32 of each part that it reads.
- The central directory must end at the end record. The local header of each entry must agree with the directory. Each entry starts after the end of the entry before it, so two entries cannot use the same bytes. An archive with no entry rejects with `E_INPUT`.
- These features reject with `E_UNSUPPORTED`: ZIP64, encryption, an archive of more than one disk and each other compression method.
- An entry name with a `..` segment, a leading `/`, a backslash or a drive letter rejects with `E_INPUT`.
- An archive has 1024 entries or fewer, and the declared sizes of its entries are 1 GiB or less in sum. The model part has 256 MiB or less.
- The reader inflates a part only up to its declared size. Thus a small file cannot expand to a large one.
- The reader reads the 3D model part that `_rels/.rels` names, or `3D/3dmodel.model`. It reads no texture and no thumbnail.
- The model part goes through the strict XML reader. A DOCTYPE or an entity rejects with `E_INPUT`.
- The reader converts the unit of the model to millimetres. The reader applies the transforms of the build items and of the components.
- The reader keeps the colour and the name of each base material. Each other property is ignored with one warning.
- An extension is ignored with one warning for its namespace. A model with a required extension rejects with `E_UNSUPPORTED`.
- An index out of range rejects with `E_INPUT` and the line in the model part. A cycle of components rejects too.

### Interactive 3D PDF

The experimental `pdf3d` format writes a PDF 1.7 page with an embedded U3D model by default. Set `modelFormat` to `prc` for Adobe extension level 3 and a PRC 8137 model. The browser draws a poster of the same model. A viewer without 3D support shows that poster. A compatible viewer can activate the model on request. The views are isometric, front, top and right. The file has no script. This output has no PDF/E certification. The `pdf` format keeps the flat drawing.

Acrobat Reader disables 3D content by default. Only activate files that you trust. Keep the default security settings.
See the [3D reader checks and sample files](docs/analysis/3d-exchange.md).

### Experimental U3D output

The output format `u3d` gives a Universal 3D file (ECMA-363, third edition).
The writer uses the profile with no compression and with defined units.
Each mesh has one level of detail. The file holds the triangles, normals, face group colours, a view and a light.
The writer omits textures, vertex colours and animation. A person has yet to check the output in a second viewer.
STEP and IGES use the unit of `linearUnit`. The other inputs use millimetres.

### PRC output

The output format `prc` gives an Adobe PRC 8137 file (`model/prc`). It takes `cad`, `step`, `iges`, `brep`, `stl`, `glb`, `obj`, `3mf`, `usda`, `usdc` and `usdz`.

- The writer gives each mesh a part with its name, triangles, face colours and normals. A missing normal list gives one normal per triangle.
- A STEP file keeps the product groups of the reader. A CAD document gives one part after the solid operations.
- The default unit is the millimetre. STEP and IGES take `linearUnit`. Each other pair takes no option.
- The geometry size estimate and each section have the limit of `maxMemoryMb`. The product tree has a depth limit of 256.
- The writer gives no exact surfaces, annotations or product manufacturing information. The writer makes no claim of conformance to PRC 10001 (ISO 14739-1). See the [reader checks](docs/analysis/prc-check.md).

### USD output

The output formats `usda` and `usdz` give a Universal Scene Description (USD) file. Both take `cad`, `step`, `iges`, `brep`, `stl`, `glb`, `obj`, `3mf` and `usdc`. You can also convert between `usda` and `usdz`.

```js
import { writeFileSync } from "node:fs";
import { render } from "@danielsimonjr/sciengjs";

const source = JSON.stringify({ version: 1, model: { type: "cube", size: [40, 20, 10], name: "block", color: [0.9, 0.3, 0.1] } });
const text = await render({ type: "cad", source, format: "usda" });
const pack = await render({ type: "cad", source, format: "usdz", options: { upAxis: "Y" } });
writeFileSync("block.usdz", pack.bytes);
```

- `usda` is USD as text. `usdz` is a ZIP package with one file, `model.usda`.
- By default the model uses millimeters with Z up. The package then holds the same text as the `usda` output.
- For an ARKit viewer, select `upAxis: "Y"` on `usdz`. The writer turns the root by −90 degrees about X. Each local mesh keeps its points, normals and face order.
- A STEP or IGES render takes the option `linearUnit`. The value of `metersPerUnit` follows the option.
- Each mesh is one `Xform` with one `Mesh`, below the root prim `model`. A mesh with normals keeps them.
- A USD name holds ASCII letters, digits and the underscore only. The writer puts an underscore in the place of each other character. A second prim with the same name gets a number at its end. The first name stays as the `displayName`.
- The colours are `primvars:displayColor` and one `UsdPreviewSurface` material for each group of faces.
- The package entry is stored with no compression, and its data starts at byte 64. The same model always gives the same bytes.
- The engine writes no binary USD (`usdc`), no texture, no animation, no camera and no light.
- See the [OpenUSD checks](docs/analysis/3d-exchange.md). Checks in AR Quick Look and Preview remain open.
- The functions `writeUsda` and `writeUsdz` of `@danielsimonjr/sciengjs/mesh` turn meshes into the bytes of each format.

### USD input

The input type `usda` reads a Universal Scene Description (USD) file as text. The source is a string. The input type `usdz` reads a USD package. The source is the file bytes, as a `Uint8Array`.

```js
import { readFileSync } from "node:fs";
import { check, render } from "@danielsimonjr/sciengjs";

const scene = readFileSync("scene.usda", "utf8");
const page = await render({ type: "usda", source: scene, format: "html" });
const model = await render({ type: "usda", source: scene, format: "glb" });
const faults = await check({ type: "usda", source: scene });

const pack = new Uint8Array(readFileSync("scene.usdz"));
const text = await render({ type: "usdz", source: pack, format: "usda" });
```

- The reader is the engine's own code, with no other package. It reads a stated subset of the USD text form. The [design](docs/superpowers/specs/2026-11-01-scieng-engine-design.md) gives the full grammar in the section "USD input".
- The reader opens no file and makes no network request. A file that needs another file rejects with `E_UNSUPPORTED`. The message names a reference, a payload, a sublayer, an inherit arc, a specialize arc or a variant set.
- An asset path, for example the path of a texture, does not change the shape. The reader ignores it and gives one warning with the count.
- The reader reads `def` prims of the types `Xform`, `Mesh` and `Scope`, and prims with no type. It skips each other prim with its children. A skipped type that can hold a shape gives a warning.
- A `Mesh` gives its `points`, `faceVertexCounts` and `faceVertexIndices`. A face with more than three points becomes a fan of triangles. A face that is not convex gives a warning.
- The transform ops are `translate`, `scale`, `rotateX`, `rotateY`, `rotateZ`, the six rotations about three axes such as `rotateXYZ`, and `transform`. The attribute `xformOpOrder` gives their sequence.
- An op that the reader does not read rejects with `E_UNSUPPORTED` when `xformOpOrder` names it. `orient`, an inverted op and `!resetXformStack!` are such ops.
- The reader converts the lengths to millimeters with `metersPerUnit`, and turns a file with the Y axis up to the Z axis up. The defaults are those of USD: 0.01 and `"Y"`.
- `primvars:displayColor` gives the colour of a mesh (`constant`) or of each face (`uniform`). Each other interpolation gives no colour and a warning.
- The name of a mesh is the `displayName` of the `Mesh` prim or of its parent, or the name of the `Mesh` prim.
- Not read: normals, textures, materials, animation, instances and holes of a face. A subdivision surface gives its control mesh and a warning.
- An error of the text has the line and the column. `check` runs the reader with no render.
- The limits are `maxSourceBytes` for the text and `maxCadFacets` for the triangles. The prims and the brackets nest to 256 levels. A file over a limit rejects with `E_LIMIT`.
- The outputs are those of an `stl` file, with `stl` and `usdz` in the place of `usda`. The `dxf`, `svg` and `pdf` outputs need a closed solid.
- A `usda` output of the engine comes back with the same points, triangles, colours and mesh names. A face with no colour comes back with the default grey of the writer.
- The functions `readUsda` and `readUsdz` of `@danielsimonjr/sciengjs/mesh` give the meshes and the warnings of a source. Each takes the source and the triangle limit.

The `usdc` input takes binary USD bytes. Use the same options and outputs as for `usda`.
The reader accepts the crate format of versions 0.7 and 0.8 with single LZ4 blocks.
The tests compare the geometry, display colours and transforms of version 0.7 and 0.8 files from OpenUSD with their text sources.
The reader rejects composition arcs and time samples. It reads no external file.
The limit of each table is 262144 entries. The limit of all decoded data is 128 MiB.

A `usdz` package is a ZIP archive from outside, so the reader does not trust it:

- The reader reads the first entry only. A `.usda` entry gives text. A `.usdc` entry gives a binary layer. A `.usd` entry can give either form.
- The ZIP reader of a 3MF file reads the package, with the same rules and limits: see the part "3MF" above.
- Each entry is stored, with no compression. A compressed entry and an entry with a data descriptor reject with `E_UNSUPPORTED`. So do an encrypted entry and a ZIP64 archive.
- A package holds 1024 entries or fewer. A larger count rejects with `E_LIMIT`.
- An entry name with a `..` part, a name that starts with `/`, and a name with a backslash or a colon reject with `E_INPUT`.
- The reader extracts no file and writes nothing to a disk. Each other entry, for example a texture, gives one warning with the count.
- The outputs are those of a `usda` source, with `usda` in the place of `usdz`.

## SysML

The `sysml` input reads a subset of the SysML v2 text notation. The subset holds `package`, `part def`, `part`, `attribute`, `port def`, `port`, `connect`, `interface def`, `interface`, `requirement def`, `requirement`, `satisfy`, `:>` and comments. The [design](docs/superpowers/specs/2026-11-01-scieng-engine-design.md) gives the exact grammar.

The option `view` selects the drawing:

- `bdd` (the default): the definitions, the composition and the specialization;
- `ibd`: the parts, ports and connections of the part def that the option `root` names;
- `requirements`: the requirements and the `satisfy` relations.

```js
import { render } from "@danielsimonjr/sciengjs";

const source = "part def Car { part wheels : Wheel [4]; } part def Wheel;";
const { bytes } = await render({ type: "sysml", source, format: "svg" }, {});
```

- A construct outside the subset rejects with `E_INPUT`, and the message names the line.
- Set `lenient` to `true` to skip a statement with an unknown keyword and get a warning.
- A `png` takes the option `scale`. A `pdf` needs the browser stage.

## BPMN

The `bpmn` input draws a BPMN 2.0 file: the first process, or the pools of a collaboration. The output formats are `svg`, `png`, `webp`, `jpeg` and `pdf`. A file with complete diagram positions keeps its layout. For each other file, the graph stage sets the layout, from left to right.

```js
import { render } from "@danielsimonjr/sciengjs";

const source = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
  <bpmn:process id="order" name="Order">
    <bpmn:startEvent id="start" name="Order received"/>
    <bpmn:userTask id="check" name="Check the order"/>
    <bpmn:endEvent id="done" name="Order closed"/>
    <bpmn:sequenceFlow sourceRef="start" targetRef="check"/>
    <bpmn:sequenceFlow sourceRef="check" targetRef="done"/>
  </bpmn:process>
</bpmn:definitions>`;
const { bytes, warnings } = await render({ type: "bpmn", source, format: "svg" }, {});
```

- A task of each kind is a box with round corners and its name. A call activity has a thick border.
- A start event is a circle with a thin border. An end event has a thick border. An intermediate event and a boundary event have a double border.
- A gateway is a diamond with a marker: `X` (exclusive), `+` (parallel), `O` (inclusive), `E` (event-based) or `*` (complex).
- A sub-process is a frame around its elements. A sub-process with no element is a box with the marker `[+]`.
- A sequence flow is an arrow, with its name as the label. A boundary event has a dotted line to its element.
- The engine reads an element by its namespace, so each prefix is permitted: `bpmn:`, `bpmn2:`, `semantic:` or none.
- A participant of a collaboration is a pool: a frame around the elements of its process. A participant with no process is one box.
- A lane is a frame in its pool or in the drawing. A `childLaneSet` gives lanes in a lane.
- A message flow is a dashed arrow with an open arrowhead and a small circle at its start. Its two ends must be in two pools.
- This release does not draw data objects and text annotations. Each kind gives one warning.

The engine uses the diagram positions of the file (`BPMNDiagram`) when each drawn element has a position:

- Each element, each pool and each lane needs a `BPMNShape` with `Bounds`. Each flow needs a `BPMNEdge` with two or more `waypoint` elements.
- The engine then writes its own SVG at those positions. One unit of the file is one pixel. A `BPMNLabel` with `Bounds` sets the place of a name.
- A sub-process is open only when its shape has `isExpanded="true"`. A closed sub-process is one box, and the elements in it need no position.
- When some positions are missing, the graph stage sets the layout and one warning gives the counts.
- A number that is not a decimal number rejects with `E_INPUT`. So does a `bpmnElement` that names no element of the file.
- A number outside the range from -1000000 to 1000000 rejects with `E_LIMIT`. So does a page that is wider or higher than 20000.
- To get the layout of the graph stage for such a file, remove its `BPMNDiagram` element.
- A sequence flow that names no drawn element rejects with `E_INPUT`, the line and the column.
- A `png` takes the option `scale`. A `pdf`, a `webp` and a `jpeg` need the browser stage.

The XML reader is a reader of the engine, with no dependency. It opens no file and makes no request.

- A DOCTYPE, an entity declaration and a processing instruction reject with `E_INPUT`. So does each entity reference other than `&lt;`, `&gt;`, `&amp;`, `&quot;` and `&apos;`.
- A tag that does not close, an end tag with another name and an attribute that is on an element two times reject with `E_INPUT`.
- The count limits are 256 nested elements, 20000 elements and 64 attributes on an element. More rejects with `E_LIMIT`.
- The length limits are 256 characters in a name, 4096 in an attribute value and 65536 in the text of an element.

## SCXML

The `scxml` input draws a state chart of the W3C standard State Chart XML. The output formats are `svg`, `png`, `webp`, `jpeg`, `pdf` and `json`. The graph stage sets the layout, from the top to the bottom. The [design](docs/superpowers/specs/2026-11-01-scieng-engine-design.md) gives the subset and the limits.

```js
import { render } from "@danielsimonjr/sciengjs";

const source = `<scxml xmlns="http://www.w3.org/2005/07/scxml" version="1.0" initial="off">
  <state id="off">
    <transition event="switch" cond="power" target="on"/>
  </state>
  <state id="on" initial="dim">
    <state id="dim">
      <transition event="more" target="bright"/>
    </state>
    <state id="bright"/>
    <transition event="switch" target="off"/>
  </state>
</scxml>`;
const { bytes, warnings } = await render({ type: "scxml", source, format: "svg" }, {});
```

- The engine draws the chart and never runs it. The engine runs no script and evaluates no expression of the file.
- A state with no child state is a box with round corners and its `id`. A state with child states is a frame around them.
- A `parallel` state is a frame with a dashed border. Its child states are regions that are active together.
- A `final` state is a filled double circle. A `history` state is a circle with `H`, or with `H*` for the type `deep`.
- A filled dot shows the initial state of the chart and of each state with child states.
  - The initial state comes from the `initial` attribute, from the `initial` child, or from the first child state.
- A transition is an arrow. Its label is the event, then the condition in square brackets, for example `switch [power]`.
  - The condition is text only.
- A transition with two or more targets has one arrow for each target. A transition with no target is a loop at its state.
- A state with `onentry` content shows the fixed row `entry / ...`, and a state with `onexit` content shows `exit / ...`.
  - The drawing shows no text of a `script`, `assign`, `send`, `log` or `invoke` element. The engine does not read these elements.
- The engine reads an element by its namespace, so each prefix is permitted.
- A `target` or an `initial` that names no state rejects with `E_INPUT`, the line and the column. So does an `id` that two states share.
- The limits are 500 states, 1000 arrows, 256 characters in an `id` and 256 characters in an event or a condition. More rejects with `E_LIMIT`.
- The strict XML reader of the section "BPMN" reads the file. Thus a DOCTYPE and an entity declaration reject, and its limits apply.
- An arrow between a state and a state inside it ends at a small point in the frame. Graphviz cannot stop such an arrow at the border.
- `format: "json"` gives the states, the initial dots, the transitions and the frames as data, in the `graph` schema.
  - A state with no `id` has the id `[state N]`. The dot of the chart has the id `[chart initial]`.
  - An edge has the kind `transition` or `initial`. Its attributes hold `event`, `cond` and `type`.
- A `png` takes the option `scale`. A `pdf`, a `webp` and a `jpeg` need the browser stage.

## CMMN

The `cmmn` input draws the case plan model of a CMMN 1.1 file. The output formats are `svg`, `png`, `webp`, `jpeg`, `pdf` and `json`. A complete CMMN diagram sets the layout. The [design](docs/superpowers/specs/2026-11-01-scieng-engine-design.md) gives the subset and the limits.

```js
import { render } from "@danielsimonjr/sciengjs";

const source = `<definitions xmlns="http://www.omg.org/spec/CMMN/20151109/MODEL">
  <case name="Claim">
    <casePlanModel name="Handle a claim">
      <planItem id="register" definitionRef="t_register"/>
      <planItem id="assess" definitionRef="s_assess">
        <entryCriterion sentryRef="registered"/>
      </planItem>
      <sentry id="registered">
        <planItemOnPart sourceRef="register"><standardEvent>complete</standardEvent></planItemOnPart>
        <ifPart><condition>amount &gt; 100</condition></ifPart>
      </sentry>
      <humanTask id="t_register" name="Register"/>
      <stage id="s_assess" name="Assess">
        <planItem id="decide" definitionRef="t_decide"/>
        <decisionTask id="t_decide" name="Decide"/>
      </stage>
    </casePlanModel>
  </case>
</definitions>`;
const { bytes, warnings } = await render({ type: "cmmn", source, format: "svg" }, {});
```

- The engine draws the case and never runs it. The engine evaluates no expression and no condition of the file.
- The engine draws the case plan model of the first case. A file with more cases gives a warning.
- Each `planItem` is one element of the drawing. Its `definitionRef` names its definition, and the definition gives the kind.
- A task is a box with round corners. A human, process, case or decision task has the row `<<human>>`, `<<process>>`, `<<case>>` or `<<decision>>`.
- A stage is a frame around its plan items. A stage with no plan item is an octagon. The case plan model is the frame around all.
- A milestone is an oval. An event listener is a double circle, with `T` for a timer and `U` for a user event.
- A case file item is a note shape.
- Each on part of the sentry of a criterion is a dashed arrow from its source to the element with the criterion.
  - The arrow of an entry criterion ends with an empty diamond. The arrow of an exit criterion ends with a filled diamond.
  - The label is the standard event, then the condition of the sentry in square brackets, for example `complete [amount > 100]`.
  - The condition is text only.
- A criterion of a sentry with no on part has a short arrow from a small point.
- The markers are a row of ASCII text below the name:

| Marker | Meaning |
|---|---|
| `!` | required |
| `#` | repetition |
| `\|>` | manual activation |
| `[]` | auto complete |

- The engine reads an element by its namespace, so each prefix is permitted. A file of CMMN 1.0 rejects.
- Each reference has a check: `definitionRef`, `sentryRef`, `sourceRef` and `exitCriterionRef`. A bad reference rejects with `E_INPUT`, the line and the column.
- One stage has one plan item at most. A stage that holds a plan item of itself rejects.
- A stage that no plan item names is not in the drawing. A warning gives the count.
- The limits are 500 items, 1000 arrows, 256 characters in an `id` and 256 characters in a name, an event or a condition. More rejects with `E_LIMIT`.
- The strict XML reader of the section "BPMN" reads the file. Thus a DOCTYPE and an entity declaration reject, and its limits apply.
- Each shape of the first `CMMNDiagram` needs bounds. Each edge needs two or more points. Without a complete diagram, the graph stage sets the layout. Partial positions give one warning. The planning table and the discretionary items give a warning.
- `format: "json"` gives the items, the arrows and the frames as data, in the `graph` schema.

## Modelica

The `modelica` input draws the structure of a Modelica model. The output formats are `svg`, `png`, `webp`, `jpeg`, `pdf` and `json`. The engine reads a subset of Modelica 3.6 with its own tokenizer and its own parser. The [design](docs/superpowers/specs/2026-11-01-scieng-engine-design.md) gives the grammar of the subset, the skip list and the limits.

The engine draws the structure only. The engine does not simulate a model. The engine has no solver, and it gives no plot of a simulation result.

```js
import { render } from "@danielsimonjr/sciengjs";

const source = `model LowPass
  Source source(amplitude = 5);
  Resistor resistor(R = 1000);
  Capacitor capacitor(C = 1e-6);
  Ground ground;
equation
  connect(source.p, resistor.p);
  connect(resistor.n, capacitor.p);
  connect(capacitor.n, ground.p);
  connect(source.n, ground.p);
end LowPass;`;
const { bytes, warnings } = await render({ type: "modelica", source, format: "svg" }, {});
```

- The engine never evaluates an expression and never runs an equation or an algorithm. A modification such as `R = 1000` is text.
- The engine opens no file and no address of the source. An `external` clause, an `import` clause and a `loadResource` call open nothing.
- The engine has no Modelica Standard Library. A type name such as `Resistor` is a label only. The engine does not look up a type name.
- The parser reads the classes `class`, `model`, `block`, `connector`, `package`, `record`, `function` and `type`, also in each other.
  - It reads the component clauses, the `extends` clauses and the `connect` equations. It keeps a modification and a condition as text.
- The parser skips these constructs and gives one warning for each kind, with the count:
  - an `import` clause, an equation that is not a `connect`, an algorithm section, an `external` clause and an annotation.
- A class with the prefix `operator`, and `class extends`, reject with `E_UNSUPPORTED`. Each other fault rejects with `E_INPUT`.
  - Each rejection has the line and the column.
- The option `view` selects the view. The default is `connections`.
  - `connections` draws one class as a frame. Each component is a node with the label `name : Type`. Each `connect` is a line.
    - A node has one field for each port that a `connect` names. The line ends at that field.
    - The option `class` names the class, with the classes around it, for example `Plant.Tank`.
    - Without `class`, the engine draws the first class that holds a `connect`.
  - `inheritance` draws each `extends` clause as an arrow from a class to its base. A base that the source does not hold has a dashed border.
  - `package` draws each class of the source. A line with a diamond goes from a class to each class in it.
- An array of components is one node, for example `r[10] : Resistor`. The engine never expands an array.
- A `connect` in a `for`, `if` or `when` equation gives one dashed line and a warning. The engine does not evaluate the range or the condition.
- A `connect` must name a component of its class. If it does not, the render rejects with `E_INPUT`.
  - A class with an `extends` clause can get a component from its base. There, the name is a node with a dashed border, with a warning.
  - The engine does not collect the components of a base class. The engine does not check a type name or a base name.
- The option `layout` with the value `placement` puts each component at the position of its annotation.
  - The engine reads `annotation(Placement(transformation(extent = {{x1, y1}, {x2, y2}}, origin = {x, y})))` with number literals only.
  - The positions keep their proportions, and the y axis goes up. The engine draws no icon and no line of an annotation.
  - There, a line ends at the border of a node, and the names of the two ports are at the ends of the line.
  - A component with no readable placement and no `connect` is not drawn, with a warning. A `connect` to such a component rejects with `E_INPUT`.
- The limits are 200 000 tokens, 256 characters in an identifier, 256 levels of brackets and of classes, 500 nodes and 1000 edges. More rejects with `E_LIMIT`.
- `format: "json"` gives the graph of the view in the `graph` schema, with the options of the drawing.
  - A node of the view `connections` has the attributes `type`, `prefixes`, `subscripts`, `modification`, `condition` and `description`.
  - A node with a readable placement has the attributes `x`, `y`, `width` and `height`.
- The call `check` runs the tokenizer and the parser on each class. The call draws nothing.
- A `png` takes the option `scale`. A `pdf`, a `webp` and a `jpeg` need the browser stage.

## DMN

The `dmn` input draws a DMN decision model. The picture formats are `svg`, `png`, `webp`, `jpeg` and `pdf`. The data formats are `json` and `md`. A DMN file has two views: the decision requirements diagram, and the decision table of a decision.

```js
import { render } from "@danielsimonjr/sciengjs";

const source = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" name="Discount">
  <inputData id="order" name="Order"/>
  <decision id="rate" name="Discount rate">
    <informationRequirement><requiredInput href="#order"/></informationRequirement>
    <decisionTable hitPolicy="FIRST">
      <input label="Total"><inputExpression><text>order.total</text></inputExpression></input>
      <output label="Rate" name="rate"/>
      <rule><inputEntry><text>&gt; 1000</text></inputEntry><outputEntry><text>0.1</text></outputEntry></rule>
      <rule><inputEntry><text>-</text></inputEntry><outputEntry><text>0</text></outputEntry></rule>
    </decisionTable>
  </decision>
</definitions>`;
const table = await render({ type: "dmn", source, format: "svg" }, {});
const diagram = await render({ type: "dmn", source, format: "svg", options: { view: "diagram" } }, {});
const data = await render({ type: "dmn", source, format: "json" }, {});
const document = await render({ type: "dmn", source, format: "md" }, {});
console.log(new TextDecoder().decode(document.bytes));
```

The `md` output of this source is:

```md
# Discount

## Discount rate

Hit policy: FIRST

| # | in: Total (order.total) | out: Rate (rate) |
|---|---|---|
| 1 | > 1000 | 0.1 |
| 2 | - | 0 |

## Requirements

- decision Discount rate requires input data Order (information)
```

- The engine reads DMN 1.1, DMN 1.2 and DMN 1.3. It reads an element by its namespace, so each prefix is permitted.
- A file with one decision table gives that table. A file with no table or with two or more tables gives the requirements diagram.
- The option `decision` holds the `id` of a decision, and the engine draws the table of that decision.
- The option `view` is `auto` (the default), `diagram` or `table`. The value `diagram` gives the requirements diagram of a file with one table.
- The requirements diagram goes through the graph stage. A decision is a box, and an input data element is an oval.
- A business knowledge model is a box with cut corners. A knowledge source is a sheet with a folded corner.
- An information requirement is a solid arrow. A knowledge requirement is a dashed arrow. An authority requirement is a dashed line that ends in a dot.
- A decision table is an SVG of the engine. The header shows the letter of the hit policy, then the label and the expression of each column.
- Each rule is one row with its number. An input entry with no text shows `-`. An annotation of a rule has its own column.
- A cell shows the text of the file. The engine never evaluates a FEEL expression. The engine does not check one.
- A column is 32 characters wide at most. A longer text continues on the next line. A cell shows 3 lines at most, and a longer text ends with `...` and gives a warning.
- A table has 500 rules, 32 columns and 1000 characters in a cell at most. More rejects with `E_LIMIT`.
- A requirement whose `href` names no element of the file rejects with `E_INPUT`, the line and the column.
- An `href` to another file gives a warning and no arrow. The engine opens no file.
- This release does not draw decision services, text annotations and the logic of a decision that is not a decision table. Each gives a warning. The engine does not use the diagram positions of the file.
- The XML reader is the reader of the `bpmn` input. A DOCTYPE and an entity declaration reject with `E_INPUT`.
- A `png` takes the option `scale`. A `pdf`, a `webp` and a `jpeg` need the browser stage.

The data outputs `json` and `md` use the same reader, the same limits of a table and the same rejections. They load no graph engine.

- The `json` output is the `decision` schema. `nodes` holds each node with its `name`, its `kind` and its `id` when the file gives one.
- The `kind` of a node is `decision`, `inputData`, `businessKnowledgeModel` or `knowledgeSource`.
- `edges` holds each requirement with `source`, `target` and `kind`. The kind is `information`, `knowledge` or `authority`.
- `source` and `target` are positions in `nodes`, from 0. The source is the node that is necessary.
- `tables` holds each decision table: `node`, `hitPolicy`, `aggregation`, `inputs`, `outputs`, `annotations` and `rules`.
- An input has `label`, `expression` and `typeRef`. An output has `label`, `name` and `typeRef`. An empty text is absent.
- A rule has `inputs`, `outputs` and `annotations`. Each entry is the text of the file, and the engine never evaluates it.
- The `md` output is a Markdown document: a heading with the name of the file, then one pipe table for each decision table.
- A header cell starts with `in`, `out` or `note`, because Markdown has one header row. The last section lists the requirements.
- A text of the file cannot write markup into the document. A backslash goes before each of ``\ ` * _ [ ] < | & ~ #``.
- A line end of a cell becomes a space. The document holds no raw HTML.
- The two outputs take the option `decision` only. With it, the output holds the table of that one decision.
- With the option, the `json` output still holds the whole graph. The `md` output lists the requirements of that decision only.

## GraphML and GEXF

The `graphml` input draws the first graph of a GraphML file. The `gexf` input draws the first graph of a GEXF 1.2 or 1.3 file. The output formats are `svg`, `png`, `webp`, `jpeg`, `pdf` and `json`. Graphviz sets the layout.

```js
import { render } from "@danielsimonjr/sciengjs";

const source = `<?xml version="1.0" encoding="UTF-8"?>
<graphml xmlns="http://graphml.graphdrawing.org/xmlns">
  <key id="d0" for="node" attr.name="name" attr.type="string"/>
  <key id="d1" for="edge" attr.name="weight" attr.type="double"/>
  <graph edgedefault="undirected">
    <node id="n0"><data key="d0">Ada</data></node>
    <node id="n1"><data key="d0">Ben</data></node>
    <node id="n2"><data key="d0">Cy</data></node>
    <edge source="n0" target="n1"><data key="d1">3</data></edge>
    <edge source="n1" target="n2"><data key="d1">1</data></edge>
  </graph>
</graphml>`;
const { bytes, warnings } = await render({ type: "graphml", source, format: "svg", options: { layout: "neato" } }, {});
```

- A node shows one attribute. Without the option `label`, the attribute is `label` when the file declares it, else `name`, else the id of the node.
- The option `label` names another declared attribute. The value `id` selects the id. A name that the file does not declare rejects with `E_INPUT`.
- An edge shows its attribute `label`. Its attribute `weight` sets the line width, from 1 for the smallest weight to 4 for the largest weight.
- A GraphML edge takes the direction of `edgedefault`, or its own `directed`. A GEXF edge takes `defaultedgetype`, or its own `type`. A `mutual` edge has two arrows.
- A node that holds a graph (GraphML) or nodes (GEXF) is a frame around them. Only the layouts `dot` and `fdp` draw the frame. Each other layout gives a warning.
- The engine reads an element by its namespace, so each prefix is permitted.
- An edge that names no node rejects with `E_INPUT`, the line and the column. So does an id that two nodes share.
- Hyperedges, ports, a dynamic GEXF graph and each element of another namespace are ignored. Each kind gives one warning. An example is the shapes of yEd in the prefix `y:`.
- The `json` output is the `graph` schema. Each node and each edge has its declared attributes and its line. A node that holds nodes is also a group.
- The strict XML reader of the `bpmn` input reads the file. A DOCTYPE, an entity declaration and a processing instruction reject with `E_INPUT`.

The option `layout` selects the layout engine of Graphviz. Each engine has a node limit and an edge limit, because the time of a layout grows fast. A graph above a limit rejects with `E_LIMIT` before the layout starts, and the message names the layouts that take the graph.

| `layout` | Drawing | Nodes | Edges |
|---|---|---|---|
| `dot` (the default) | ranks from top to bottom; the option `rankdir` changes the direction | 300 | 400 |
| `neato` | springs between the nodes | 1000 | 2000 |
| `fdp` | forces between the nodes, with frames | 250 | 1000 |
| `circo` | circles | 150 | 300 |
| `twopi` | rings around one node | 2000 | 5000 |

- A file holds 2000 nodes and 5000 edges at most, and 64 declared attributes for the nodes and for the edges. A label holds 256 characters at most.
- The `json` output has the limits of the file only, not those of a layout.
- `neato`, `fdp` and `twopi` make the drawing larger until no node covers another node. So a drawing of many nodes is large.
- `sfdp` is not a layout of the option. The Graphviz build has no triangulation library, so `sfdp` puts nodes on top of each other.
- A `png` takes the option `scale`. A `pdf`, a `webp` and a `jpeg` need the browser stage.

## Chemical structures

The `smiles` input draws a chemical structure from a SMILES text. The `mol` input draws a structure from a V2000 Molfile. The toolkit [OpenChemLib](https://github.com/cheminfo/openchemlib-js) (BSD-3-Clause) computes the layout and draws the structure. The [design](docs/superpowers/specs/2026-11-01-scieng-engine-design.md) lists the checks and the limits in the section "Chemical structures".

```js
import { render } from "@danielsimonjr/sciengjs";

const { bytes } = await render({ type: "smiles", source: "Cn1cnc2c1c(=O)n(C)c(=O)n2C", format: "svg" }, {});
```

- The SVG is cropped to the structure. An atom label is text in a sans-serif font.
- A `png` takes the option `scale`. The raster stage draws each label in its one font. A `pdf`, a `webp` and a `jpeg` need the browser stage.
- A source has at most 500 atoms, 8 bonds on one atom and 32 rings. A SMILES text has at most 4000 characters. A source over a limit rejects with `E_LIMIT`.
- A control character, a reaction, a V3000 Molfile and a source that the toolkit cannot read reject with `E_INPUT`.
- A SMILES render takes approximately 1 s, because the toolkit builds its layout templates in each worker. A Molfile has its own atom positions and renders faster.
- The time limit `timeoutMs` stops a structure that the toolkit cannot finish.
- Not supported: a reaction, a model in three dimensions, the name of a compound and a search.

### SD files

The `sdf` input takes an SD file: many V2000 Molfiles in one text. Each record is one Molfile, then its data fields, then a line `$$$$`.

```js
import { render } from "@danielsimonjr/sciengjs";

// One record. The default is record 1.
const one = await render({ type: "sdf", source, format: "svg", options: { record: 2 } }, {});
// A grid of the first records, with the value of the data field NAME under each structure.
const grid = await render({ type: "sdf", source, format: "svg", options: { columns: 4, label: "NAME" } }, {});
// The data fields of each record, as the `records` schema.
const data = await render({ type: "sdf", source, format: "json" }, {});
```

- Without `columns`, the image is one record. Its bytes are the bytes of a `mol` render of that Molfile.
- With `columns`, the image is a grid of the first 64 records. A file with more records gives a warning.
- `label` names a data field. A record without that field has no label, and the render gives a warning.
- `record` and `columns` cannot be used together. `label` needs `columns`.
- Each structure of a grid is a nested `svg` element with its own `id`, for example `chem-3` for record 3.
- The limits are 1000 records, 64 data fields in a record, 80 characters in a field name and 1000 in a value.
- A file over a limit rejects with `E_LIMIT`. An error of a line has that `line`.
- A record whose Molfile fails a check rejects with the number of the record. A render checks only the records that it draws.
- One time limit, `timeoutMs`, bounds the whole grid.
- A header line of a data field needs the field name in angle brackets, for example `>  <NAME>`.
- Two fields with the same name in one record reject with `E_INPUT`.
- Not supported: a V3000 block, a search in the fields, a sort of the records and a grid that starts after record 1.

### Molecules and crystals in three dimensions: XYZ, PDB and CIF

The input types `xyz`, `pdb` and `cif` take the atom positions of a molecule or of a crystal as text. The mesh stage draws each atom as a sphere and each bond as a cylinder.

```js
import { readFileSync } from "node:fs";
import { render } from "@danielsimonjr/sciengjs";

const water = readFileSync("water.xyz", "utf8");
const page = await render({ type: "xyz", source: water, format: "html" });
const model = await render({ type: "xyz", source: water, format: "glb", options: { style: "spacefill" } });
```

- The outputs are `html` (the viewer page), `png`, `webp`, `jpeg`, `glb` and `json`. A molecule has no drawing, no STL, no DXF and no USD output.
- `format: "json"` gives the atoms, the bonds, the cell and the counts as data: the `molecule` schema of the section "Structure output".
- The call `check` reads a source of each of the three types. It gives the first fault with its line. It computes no bond and builds no mesh.
- An XYZ file has no bonds. **The engine computes each bond from the distance of two atoms.** A computed bond is a guess. A computed bond can be wrong.
- Two atoms have a bond when their distance is under 1.2 times the sum of their covalent radii, and over 0.4 angstrom.
- Line 1 of an XYZ file is the atom count. Line 2 is a comment, and it becomes the name of the model. Each next line is an element and the x, y and z values in angstrom.
- The element is a symbol or an atomic number. The engine reads the first frame of a file with many frames, and gives a warning.
- The option `style` is `ball-stick`, `spacefill` or `stick`. With no `style`, a source of more than 2000 atoms draws as `stick`, with a warning.
- The option `hydrogens` is `true` by default. The value `false` hides the hydrogen atoms and their bonds.
- The colours follow the CPK convention. The radii are common textbook values. An unknown element symbol draws in pink, with a warning.
- The mesh gets less detail when the source has more atoms, so that the triangle count stays under `maxCadFacets`. A source that is too large rejects with `E_LIMIT`.
- The limits are 100000 atoms, 1024 characters in a line and `maxSourceBytes` for the file.
- A PDB file has fixed columns. The engine reads the `ATOM`, `HETATM` and `CONECT` records of the first model. It draws no ribbon and no surface.
- A `CONECT` record gives explicit bonds. The engine keeps them, and it computes the bonds of each atom that has no `CONECT` record.
- The element of a PDB atom is in the columns 77 and 78. When they are blank, the element comes from the atom name.
- The engine keeps an atom with a blank alternate location or with the location `A`.
- The option `water` of a `pdb` render is `false` by default. The value `true` shows the water molecules (the residue `HOH`).
- A CIF file gives the unit cell and the atom sites of one data block. The engine reads the core dictionary: the six `_cell_` items and the loop of `_atom_site_` items.
- The engine converts fractional positions to angstrom with the cell. It draws the unit cell as 12 thin edges.
- **The engine applies no symmetry operation of a CIF file.** The drawing shows only the atoms that the file lists. A file with a space group other than `P 1` gives a warning.
- The bonds of a crystal are those of the listed atoms. The engine makes no bond to an atom of the next cell.
- The engine reads the first data block, and a second block gives a warning. An mmCIF file rejects with `E_UNSUPPORTED`.
- The limits of a CIF file are 100000 rows and 64 columns in a loop, and 65536 characters in a text field.
- The name `molecule` of `@danielsimonjr/sciengjs/mesh` holds the readers `readXyz`, `readPdb` and `readCif`, the bond search `findBonds` and the mesh builder `buildMoleculeMesh`.

## WaveDrom

The `wavedrom` input draws a timing diagram of digital signals from a WaveJSON source. The engine has its own renderer, so the diagram differs from the diagram of the original tool in details. The [design](docs/superpowers/specs/2026-11-01-scieng-engine-design.md) gives the subset and the limits.

```js
import { render } from "@danielsimonjr/sciengjs";

const source = JSON.stringify({
  signal: [
    { name: "clk", wave: "p......" },
    { name: "data", wave: "x.34.x.", data: ["head", "body"] },
    ["control", { name: "valid", wave: "0.1..0." }, { name: "ready", wave: "0..1.0." }],
  ],
});
const { bytes, warnings } = await render({ type: "wavedrom", source, format: "svg" }, {});
```

- The source is strict JSON. A source with a key that has no quotes rejects with `E_INPUT`, and the message tells that the source must be JSON.
- A row of `signal` is a signal object or a group. A group is a list that starts with its name.
- A signal has the keys `name`, `wave`, `data`, `period`, `phase` and `node`. A signal with no name and no wave gives an empty row.

Each character of `wave` is one cell:

| Character | Drawing |
|---|---|
| `0`, `1` | a low level and a high level, with a slope at a change |
| `l`, `h` | a low level and a high level, with a vertical edge at a change |
| `d`, `u` | a dashed low level and a dashed high level, for a line with a pull resistor |
| `x` | an unknown value, as a hatched band |
| `z` | high impedance, as a line at mid height |
| `=`, `2` to `9` | a bus value, as a band. `3` to `9` each have a fill color. `data` gives the labels |
| `p`, `n` | a clock cycle that starts high, and a clock cycle that starts low |
| `P`, `N` | the same clocks, with an arrow on the active edge |
| `.` | the cell continues the cell before it |
| `\|` | the cell continues the cell before it and shows a gap mark |

- `period` is the width of a cell in columns, above 0 and not more than 64. `phase` moves the wave to the left, in columns.
- A wave character outside the table rejects with `E_INPUT`. The message names the signal and the position of the character.
- The limits are 256 rows, 1024 characters in a wave, 32768 cells in all waves, 4096 columns and 8 levels of groups. A source over a limit rejects with `E_LIMIT`.
- A bus label that is wider than its bus value is shortened and ends with `…`.
- A top-level key other than `signal`, `edge`, `head`, `foot` and `config` gives a warning, and the diagram ignores the key.

The keys `node`, `edge`, `head`, `foot` and `config` add notes to the diagram:

```js
const source = JSON.stringify({
  signal: [
    { name: "req", wave: "0.1..0..", node: "..a..b.." },
    { name: "ack", wave: "0...1.0.", node: "....C.d." },
  ],
  edge: ["a~>C t_ack", "b-|->d", "a<->b request"],
  head: { text: "Handshake", tick: 0 },
  foot: { text: "One transfer", tock: 1, every: 2 },
  config: { hscale: 2 },
});
```

- `node` is a text with one character for each cell. A `.` gives no node. A letter or a digit names a node at the start of its cell.
- A lower-case letter is a hidden node. An upper-case letter or a digit shows its name next to the node. Each name is unique in the source.
- `edge` is a list of texts of the form `<from><shape><to>`, then optionally a blank and a label. `<from>` and `<to>` are node names.
- The label is at the middle of the edge, on a white box.
- `head.text` is a centered title above the waves, and `foot.text` is a centered caption below the waves. Each is plain text.
- `tick` numbers the borders of the columns from its value. `tock` numbers the middles of the columns. `every` keeps each n-th number.
- `config.hscale` is a whole number from 1 to 8. It multiplies the width of a column. The key `config.skin` gives a warning.

| Shape | Line |
|---|---|
| `-` | a straight line |
| `~` | a curve that leaves and arrives along the time axis |
| `-~`, `~-` | a curve at one end only |
| `-\|`, `\|-`, `-\|-` | a step line: along the time axis first, along the other axis first, or with the step at the middle |

Each shape takes an arrowhead with `>` at its end, with `<` at its start, or with the two: `->`, `<~`, `<-|->`. The list has 28 shapes.

- An edge that names a node that no signal declares rejects with `E_INPUT`. The message gives the index of the edge and the node.
- A shape outside the list rejects with `E_INPUT`, and the message names the shape. The same node name two times rejects with `E_INPUT`.
- A `head.text` or a `foot.text` with JsonML markup rejects with `E_UNSUPPORTED`. The reader reads only plain text.
- The limits of the notes are 256 edges and 256 characters in an edge text, a title and a caption.
- The call `check` reads a `wavedrom` source and gives the first fault. The message has the place of the fault and no line number.
- A `png` takes the option `scale`. A `pdf` needs the browser stage.

## Newick

The `newick` input draws one tree of species or of sequences from a Newick text. The output formats are `svg`, `png`, `webp`, `jpeg`, `pdf` and `json`. The engine has its own reader and its own layout. The [design](docs/superpowers/specs/2026-11-01-scieng-engine-design.md) gives the grammar and the limits.

```js
import { render } from "@danielsimonjr/sciengjs";

const source = "((Human:0.11,Chimpanzee:0.12)95:0.05,(Gorilla:0.18,'Pongo abelii':0.31)80:0.03,Macaque:0.56);";
const { bytes, warnings } = await render({ type: "newick", source, format: "svg", options: { layout: "rectangular" } }, {});
```

- A node is a leaf, or a group in round brackets. A node can have a name, and then a `:` with a branch length.
- An `_` in a name with no quotes is a blank. A name in single quotes keeps each character, and `''` gives one quote.
- A name of a group that is a number is a support value. The drawing shows the value at the node.
- The reader skips each comment in square brackets, also an NHX comment.
- The tree ends at the first `;`. A source holds one tree, so text after that `;` rejects with `E_INPUT`.
- An error has the line and the column of the fault. The call `check` gives the same fault with no render.

The option `layout` selects the drawing:

| Value | Drawing |
|---|---|
| `rectangular` | Each branch has the scale of its length. A scale bar below the tree shows a round length. This value is the default. |
| `cladogram` | Each leaf is at the same position. The drawing ignores the branch lengths and has no scale bar. |

- When no branch has a length, `rectangular` counts each branch as 1 and draws no scale bar.
- When some branches have a length, a branch with no length counts as 0. The result has one warning.
- A negative branch length draws as 0. The result has one warning. The `json` output keeps the number of the source.
- Each leaf has one row, and the name column is as wide as the longest name.
- The `png` output takes the option `scale`. The `webp` and `jpeg` outputs take `scale` and `quality`. The `json` output takes no option.
- The limits are 2000 leaves, 8000 nodes, 256 levels of groups and 256 characters in a name. A source over a limit rejects with `E_LIMIT`.
- A `pdf` page is at most 16384 CSS pixels high. That height holds 907 leaves with the scale bar.
- Not supported: the Nexus container, more than one tree in a source, a radial layout and a colour for a clade.

## GeoJSON

The `geojson` input draws a map of the features of one GeoJSON text (RFC 7946). The output formats are `svg`, `png`, `webp`, `jpeg`, `pdf` and `json`. The map shows the features only, with no coastline and no background tiles. The engine has its own reader and its own projections. The [design](docs/superpowers/specs/2026-11-01-scieng-engine-design.md) gives the rules and the limits.

```js
import { render } from "@danielsimonjr/sciengjs";

const source = JSON.stringify({
  type: "Feature",
  properties: { name: "Survey area", fill: "#2ca02c", "fill-opacity": 0.4 },
  geometry: { type: "Polygon", coordinates: [[[100, 0], [104, 0], [104, 3], [100, 3], [100, 0]]] },
});
const options = { label: "name", graticule: true, scaleBar: true };
const { bytes, warnings } = await render({ type: "geojson", source, format: "svg", options }, {});
```

- The source is a `FeatureCollection`, a `Feature` or one of the seven geometry types. A position is a longitude and a latitude in degrees.
- A longitude outside -180 to 180, or a latitude outside -90 to 90, rejects with `E_INPUT`. The message has the path of the member, for example `features[3].geometry.coordinates[0][7]`.
- A member `crs` rejects with `E_UNSUPPORTED`, because RFC 7946 has the WGS 84 datum only. A TopoJSON source rejects with the same code.
- A polygon draws as one path with the even-odd fill rule, so each hole shows. A point draws as a circle.
- One point, and data on one line, also give a map: a direction with no extent takes the extent of the other direction.
- The antimeridian has no special handling. A line or a polygon whose longitudes span more than 180 degrees gives one warning.
- The call `check` runs the reader and gives the same fault with no render. The fault has no line number.

The option `projection` selects the projection:

| Value | Projection |
|---|---|
| `equirectangular` | `x` is the longitude times the cosine of the middle latitude of the data, and `y` is the latitude. A shape near the middle of the data keeps its proportion. This value is the default. |
| `mercator` | `y` is `ln(tan(pi/4 + lat/2))`. A latitude beyond 85.05113 degrees is cut to that value, with one warning. |

- The options `width` and `height` give the page in CSS pixels, from 200 to 4096. The defaults are 800 and 600. The map keeps the aspect ratio of the data.
- The option `label` names a property. Its value, a string or a number, is the label of each feature. A label over 64 characters is cut.
- The label is at the point, at the middle of the line, or at the centroid of the outside ring of the polygon.
- The option `graticule` draws a frame, meridians and parallels at a round step, with degree labels.
- The option `scaleBar` draws a bar of a round length in km. Only `equirectangular` has a scale bar, and the bar is correct near the middle latitude.

The style of a feature comes from its `properties`, with the names of the simplestyle specification:

| Property | Applies to | Value | Default |
|---|---|---|---|
| `stroke` | lines and polygons | `#rgb` or `#rrggbb` | `#555555` |
| `stroke-width` | lines and polygons | a number from 0 to 20 | 2 |
| `stroke-opacity` | lines and polygons | a number from 0 to 1 | 1 |
| `fill` | polygons | `#rgb` or `#rrggbb` | `#555555` |
| `fill-opacity` | polygons | a number from 0 to 1 | 0.6 |
| `marker-color` | points | `#rgb` or `#rrggbb` | `#7e7e7e` |

- A value outside its pattern is never written into the SVG. The default applies, and the result has one warning for each property name.
- A colour name such as `red` is outside the pattern.
- The `png` output takes the option `scale`. The `webp` and `jpeg` outputs take `scale` and `quality`. The `json` output takes `projection` only.
- The `json` output has the `map` schema: the projection, the bounds, and the counts of the features, of the positions and of each geometry type.
- The limits are 5000 features, 100000 positions, 20000 positions in one ring or line, and 8 levels of `GeometryCollection`. A source over a limit rejects with `E_LIMIT`.
- Not supported: each other projection, a reprojection from another reference system, background tiles and TopoJSON.

## WKT and GPX

The `wkt` input and the `gpx` input draw a map on the stage of `geojson`. Each type has its own reader and gives the same model. Thus each output format and each option of the section "GeoJSON" applies: `svg`, `png`, `webp`, `jpeg`, `pdf` and `json`. A WKT source and a GPX source have no style properties, so each shape has the default style.

```js
import { render } from "@danielsimonjr/sciengjs";

const wkt = "POLYGON ((100 0, 104 0, 104 3, 100 3, 100 0))\nPOINT (102 1.5)";
const area = await render({ type: "wkt", source: wkt, format: "svg", options: { graticule: true } }, {});

const gpx = `<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">
  <wpt lat="47.05" lon="8.31"><name>Start</name></wpt>
  <trk><name>Walk</name><trkseg><trkpt lat="47.05" lon="8.31"/><trkpt lat="47.02" lon="8.43"/></trkseg></trk>
</gpx>`;
const track = await render({ type: "gpx", source: gpx, format: "png", options: { label: "name", scaleBar: true } }, {});
```

The `wkt` input reads the Well-Known Text of the OGC Simple Feature Access standard:

- The keywords are `POINT`, `LINESTRING`, `POLYGON`, `MULTIPOINT`, `MULTILINESTRING`, `MULTIPOLYGON` and `GEOMETRYCOLLECTION`, in each letter case. The word `EMPTY` gives a geometry that draws nothing.
- A position is the X ordinate and then the Y ordinate. X is the longitude and Y is the latitude, in degrees.
- `MULTIPOINT (1 2, 3 4)` and `MULTIPOINT ((1 2), (3 4))` are equal.
- A source can hold more than one geometry. Each geometry starts on a new line and gives one feature.
- A tag `Z`, `M` or `ZM` is accepted, as in `POINT Z (8.5 47.4 408)`. The reader drops each extra ordinate, and the result has one warning.
- The prefix `SRID=4326;` of EWKT is accepted. Another SRID rejects with `E_UNSUPPORTED`, because the engine does not change coordinates.
- A number has an optional sign, digits with an optional decimal point, and an optional exponent. A hexadecimal number and `Infinity` reject.
- A fault rejects with `E_INPUT`, and the error has the line and the column of the token. The message starts with them, for example `line 3, column 14:`.
- Not supported: `CIRCULARSTRING`, `COMPOUNDCURVE`, `CURVEPOLYGON`, `MULTICURVE`, `MULTISURFACE`, `POLYHEDRALSURFACE`, `TIN` and `TRIANGLE`. Each rejects with `E_UNSUPPORTED`.

The `gpx` input reads a GPX 1.1 document:

| Element | Result |
|---|---|
| `wpt` | one feature with one point |
| `rte` with its `rtept` elements | one feature with one line |
| `trk` with its `trkseg` and `trkpt` elements | one feature with one line for each segment |
| `name` of a `wpt`, a `rte` or a `trk` | the property `name` of the feature: the option `label` with the value `name` shows it |

- The root must be `gpx` in the namespace `http://www.topografix.com/GPX/1/1`. Another root rejects with `E_INPUT`, and a GPX 1.0 root rejects with `E_UNSUPPORTED`.
- The attributes `lat` and `lon` are decimal numbers inside their ranges. An exponent, a space or a value outside its range rejects with `E_INPUT`.
- The reader ignores each other element, for example `ele`, `time`, `desc`, `metadata` and `extensions`. Thus the map and the `json` output hold no elevation and no time.
- The engine follows no address of the source. A `link` element is text only.
- A DOCTYPE, an entity declaration and a processing instruction reject, because the strict XML reader of the engine reads the text.
- A route or a track segment with fewer than two points draws nothing, and the result has one warning.
- A fault has the line and the column of its element. The message starts with the line, for example `line 12:`.

The limits of the two types are the limits of `geojson`: 5000 features, 100000 positions, and 20000 positions in one ring or line. A WKT number has no more than 64 characters. A GPX source has no more than 200000 elements. The member `source` of the `json` output is `wkt` or `gpx`. The call `check` runs the reader of the type and gives the fault with its line and its column.

## DXF

The `dxf` input draws one 2D drawing from ASCII DXF text or binary DXF bytes. The output formats are `svg`, `png`, `webp`, `jpeg`, `pdf` and `json`. The engine has its own reader and its own SVG writer. The [design](docs/superpowers/specs/2026-11-01-scieng-engine-design.md) has the full rules in the section "DXF".

```js
import { render } from "@danielsimonjr/sciengjs";

const source = ["0", "SECTION", "2", "ENTITIES", "0", "CIRCLE", "8", "holes", "10", "50", "20", "25", "40", "10", "0", "ENDSEC", "0", "EOF", ""].join("\n");
const { bytes, warnings } = await render({ type: "dxf", source, format: "svg", options: { width: 600, layers: "holes" } }, {});
```

- The name `dxf` is also an output format of the CAD inputs. The engine writes a drawing there, and it reads a drawing here.
- The reader reads the sections `HEADER`, `TABLES` (the layers), `BLOCKS` and `ENTITIES`.
- The engine draws `LINE`, `CIRCLE`, `ARC`, `LWPOLYLINE`, `POLYLINE`, `ELLIPSE`, `INSERT`, `TEXT`, `MTEXT` and `SPLINE`.
- A bulge of a polyline vertex is an arc. An insert draws its block with the scale, the rotation and the grid of the insert.
- A `SPLINE` draws as straight lines between its points. The result has one warning that the curve is approximate.
- A text shows as plain text in the font of the engine. The engine removes the format codes of an `MTEXT`.
- Each other kind, for example `DIMENSION` and `HATCH`, is not drawn. The result has one warning for each kind, with the number.
- The colour comes from the entity, or from its layer. The engine has the colours 1 to 9 of the index. Each other index draws black, with one warning.
- A layer that is off or frozen is not drawn. The option `layers` names the layers to draw. The option can name a layer that is off or frozen.
- An error has the line of the fault. The call `check` gives the same fault with no render.

| Option | Value |
|---|---|
| `width` | The width of the page in CSS pixels, from 64 to 8192. The default is 800. |
| `height` | The height of the page, from 64 to 8192. Without it, the height follows the shape of the drawing. |
| `layers` | The names of the layers to draw, with a comma between the names. |

- The drawing fits the page with a margin of 16 pixels. The Y axis of the file goes up.
- The `png` output takes the option `scale`. The `webp` and `jpeg` outputs take `scale` and `quality`. The `json` output takes no option.
- The `json` output gives the units, the layers, the blocks, the entity counts by kind and the box of the geometry.
- The limits are 2 000 000 groups, 100 000 entities, 10 000 vertices in one polyline, 1000 layers and 1000 blocks.
- The inserts nest 16 blocks deep at most. The expansion of the inserts stops at a size of 500 000. A source over a limit rejects with `E_LIMIT`.
- A block that inserts itself rejects with `E_INPUT`.
- For binary DXF, give the file bytes as a `Uint8Array`. Keep the 22 bytes of the signature.
  The reader accepts one-byte codes through R12 and two-byte codes from R13.
  Text uses Windows-1252 before R2007 and UTF-8 from R2007. The text limit is 16384 bytes per group.
  A fault in `check` gives a zero-based `byteOffset` in place of a line number.
- Not supported: DWG, dimensions, hatches, 3D entities, line types, attributes and the fonts of the file.

## VCD

The `vcd` input draws a window of a value change dump as a timing diagram. A simulator of digital hardware writes such a dump (IEEE 1364, the four-state format). The WaveDrom stage draws the window, so you do not write the signals again by hand. The [design](docs/superpowers/specs/2026-11-01-scieng-engine-design.md) gives the subset and the limits.

```js
import { render } from "@danielsimonjr/sciengjs";
import { readFileSync } from "node:fs";

const source = readFileSync("run.vcd", "utf8");
const options = { signals: "top.clk,top.cpu.state,data", from: 100, to: 260, step: 5 };
const { bytes, warnings } = await render({ type: "vcd", source, format: "svg", options }, {});
```

- A dump larger than `maxSourceBytes` (10 MB by default) rejects with `E_LIMIT`. Thus the feature helps for a small dump, or for a part of a dump.
- The reader makes one scan of the source. It keeps only the changes of the selected signals inside the window.
- `signals` is a comma list. An item is the name of a variable, or its path, for example `top.cpu.clk`. An item can have the range at its end, for example `data[7:0]`.
- A name that fits two variables rejects with `E_INPUT`. Give the path then.
- Without `signals`, the diagram shows the first 8 variables of the dump. A warning tells when the dump holds more.
- `from`, `to` and `step` are whole numbers, in the time units of the dump. The window is the times from `from` up to, but not including, `to`.
- Without `from`, the window starts at the first time of the dump. Without `to`, the window has 32 steps, and it stops 1 step after the last time of the dump.
- Without `step`, the step is the smallest time between two changes of the selected signals in the window.
- A cell shows the value at its start. A change inside a cell shows at the start of the next cell.
- Two or more changes in one cell hide a value. The render then gives one warning for that signal, with the time of the cell. A smaller `step` shows each value.
- A signal of 1 bit shows as a level: `0`, `1`, `x` or `z`. A signal of more bits shows as a bus value with its hex text.
- The diagram shows no `real` variable and no `string` variable. Their value changes give one warning.
- The extended VCD is not supported. A value character other than `0`, `1`, `x` and `z` rejects with `E_INPUT`.
- The limits are 64 signals, 512 cells in a row, 1024 bits in a signal, 32 levels of scopes and 256 characters in a name. A source or a window over a limit rejects with `E_LIMIT`.
- A fault of the source rejects with `E_INPUT`, with the line and the column of the word.
- `format: "json"` gives the scopes, the variables and the sample of the window as data. A `png` takes the option `scale`. A `pdf` needs the browser stage.
## FITS files

The `fits` input reads a file of the Flexible Image Transport System (FITS), the data format of astronomy. The source is the file bytes, as a `Uint8Array`. The engine has its own reader and its own PNG writer, so the stage adds no package. The [design](docs/superpowers/specs/2026-11-01-scieng-engine-design.md) gives the subset and the limits.

```js
import { readFileSync } from "node:fs";
import { render } from "@danielsimonjr/sciengjs";

const source = new Uint8Array(readFileSync("image.fits"));
const image = await render({ type: "fits", source, format: "png", options: { stretch: "asinh" } }, {});
const headers = await render({ type: "fits", source, format: "json" }, {});
const { units } = JSON.parse(new TextDecoder().decode(headers.bytes));
console.log(units[0].bitpix, units[0].axes, units[0].cards);
```

- `json` gives each unit of the file, with its header cards and the shape of its data. See the section "Structure output".
- `png` gives one image of two axes as a grey image of 8 bits. One pixel of the file is one pixel of the image. `webp` and `jpeg` need the browser stage.
- The engine shows pixels only. The image has no coordinate axes, and the engine does not read the world coordinate system of the file.
- Row 1 of a FITS image is the bottom row, so the image has that row at the bottom.
- The reader reads `BITPIX` 8, 16, 32, 64, -32 and -64, and applies `BSCALE` and `BZERO`. A `BLANK` pixel and a value that is not finite draw black, with one warning.

The options of an image:

| Option | Meaning |
|---|---|
| `hdu` | The index of the unit, from 0 for the primary unit. The default is the first unit with an image of two or three axes. |
| `plane` | The plane of a cube, from 1. The default is 1, with a warning when the cube has more planes. |
| `stretch` | `linear` (the default), `log`, `sqrt` or `asinh`. `log` and `asinh` show faint detail. |
| `min`, `max` | The pixel values that draw black and white. |
| `percentile` | A number above 50 and not more than 100. The default is 99.5. |

- Without `max`, the white level is the percentile `percentile` of the pixel values. Without `min`, the black level is the percentile 100 minus `percentile`.
- The default of 99.5 draws the 0.5 percent of the pixels with the largest values white. Thus detail inside a bright star is lost. Set `percentile` to 100 to see each value.
- A file is at most `maxSourceBytes` (10 megabytes by default), as each source is. A large survey image is over that limit, and is thus out of reach for now.
- An image of more than 67108864 pixels rejects with `E_LIMIT`. So does a side of more than 65535 pixels, and a work memory over `maxMemoryMb`.
- The reader checks the size of each data unit against the size of the file before it makes an array. A file that declares more data than it holds rejects with `E_INPUT`.
- A tile image in a binary table uses the same image options. The reader supports `GZIP_1`, `GZIP_2` and `RICE_1`.
  The Rice reader accepts samples of 1, 2 or 4 bytes, in blocks of 16 or 32 pixels.
  Quantized images use `ZSCALE`, `ZZERO` and the dither method of `ZQUANTIZ`.
  The reader checks the P and Q heap descriptors before it reads the selected plane.
  The limits are 1000000 tiles and 16 MiB of decoded data per tile.
  A JSON render gives the original binary table header. A check verifies the tile layout without inflation.
  The reader rejects `HCOMPRESS_1`, `PLIO_1` and separate null masks.
- Random groups also reject with `E_UNSUPPORTED`.
- `check` reads the headers, the size of each data unit and the keywords of each table. It reads no data value, and it gives the first fault.

### A table of a FITS file

A binary table (`BINTABLE`) and an ASCII table (`TABLE`) draw as a figure of the plot stage. A light curve is such a table.

```js
const curve = await render({ type: "fits", source, format: "svg", options: { x: "TIME", y: "FLUX" } }, {});
```

- `svg`, `pdf` and `html` draw a table only. `png`, `webp` and `jpeg` draw an image or a table. `pdf`, `webp` and `jpeg` need the browser stage.
- The option `hdu` names the unit, from 0. The kind of that unit decides the output: an image or a figure.
- Without `hdu`, `svg`, `pdf` and `html` use the first table of the file.
- Without `hdu`, `png`, `webp` and `jpeg` use the first image. A file with no image and with a table gives the figure of its first table.
- An image unit with `svg`, `pdf` or `html` rejects with `E_INPUT`.

The options of a table:

| Option | Meaning |
|---|---|
| `hdu` | The index of the table unit, from 0 for the primary unit. |
| `x` | The column of the horizontal axis: a `TTYPEn` name, or a column number from 1. Without it, the value is the row number. |
| `y` | One or more columns, as one CSV record of names or numbers. Without it, the figure shows each number column that is not the `x` column. |
| `type` | `line` (the default), `scatter` or `bar`. |
| `title` | The title of the figure. |

- An option of the other kind rejects with `E_INPUT`: for example `stretch` with a table, or `x` with an image.
- A figure shows these column types of a binary table: `B`, `I`, `J`, `K`, `E` and `D`, with the repeat count 1.
- A figure shows these column forms of an ASCII table: `I`, `F`, `E` and `D`.
- A selected column of another type rejects with `E_INPUT`. The message names the column and its format.
- The engine does not read a variable-length array (`P` or `Q`) from the heap. Such a selected column rejects with `E_UNSUPPORTED`.
- A `K` column with a value that is not a safe integer rejects with `E_UNSUPPORTED`.
- The value of a point is `TZEROn` plus `TSCALn` times the stored value.
- A missing value is a stored integer equal to `TNULLn`, a NaN, or a blank field of an ASCII table. The figure drops such a point and gives one warning with the count.
- An axis title is the `TTYPEn` name, with the `TUNITn` value in parentheses.
- A table of more than 100000 rows rejects with `E_LIMIT`. So does a selection of more than 1000000 points.
- The figure has no date axis and no error bars. The engine does not read the time keywords of the file.

## DICOM images

Use `type: "dicom"` with the bytes of a Part 10 image. The preview is **not a diagnostic image**.
The output can still show personal details in the pixels. Check the image before you share it.

The engine reads implicit VR little endian, explicit VR little or big endian and RLE.
It reads MONOCHROME1 and MONOCHROME2 with 8 or 16 bits and RGB with 8 bits per channel.
It rejects JPEG transfer syntaxes. The total size of the decoded samples cannot exceed 64 MiB.
The limit is 10000 frames and 32 levels of items and sequences. The source and worker limits apply.

For an image, select one `frame` from 1. A grey preview uses the rescale slope and intercept.
The first window of the file applies, or the full range if the file gives no window.
To change the window, give both `windowCenter` and `windowWidth`. The width must be at least 1.
The engine uses the DICOM LINEAR rule.

The `json` output gives only these fields. It gives the transfer syntax, rows, columns, frame count and photometric
interpretation. The other fields are samples per pixel, bits allocated, bits stored, pixel representation and
planar configuration (RGB only). A check verifies the element lengths and all frames.
The reader makes no network request and gives no tag value in a warning or an error.
## HDF5 and netCDF-4 files

Give file bytes to `hdf5` or `netcdf4`. Both use the same TypeScript reader.
Set `variable` to the path of a numeric dataset from the root, for example `scan/image`.
For `svg`, `pdf` or `html`, `slice` selects a row from zero and `x` selects the coordinate variable.
For `png`, `webp` and `jpeg`, a dataset with two or more dimensions gives an image.
The last two dimensions give the height and width. The `slice` option selects the plane from zero.
The `json` header has the names and shapes of the variables. The check reads the object graph and the chunks.

The reader accepts superblocks 0 to 3 with eight-byte addresses and sizes at the start of the file.
It reads groups with a symbol table or compact links. The storage of an array can be contiguous or compact.
For chunks, the reader accepts a version 1 B-tree, a single chunk or a fixed array without pages.
The filters are shuffle and deflate. Each chunk can hold up to 16 MiB.
The reader uses `_Netcdf4Dimid` and `_Netcdf4Coordinates` for the dimensions of a netCDF-4 file.
The subset excludes dense groups, repeated links, external files, sparse chunks, virtual data and other filters.
The reader does not verify the checksums of the metadata. It never opens a path in a file.

## Classic netCDF files

The `netcdf` input reads the classic formats CDF-1, CDF-2 and CDF-5. Give the file as bytes. Use `json` to list the dimensions, attributes and variables. Use `cdf` for NASA CDF files.

```ts
const header = await render({ type: "netcdf", source, format: "json" }, {});
const plot = await render({ type: "netcdf", source, format: "svg", options: { variable: "temperature", x: "time" } }, {});
const plane = await render({ type: "netcdf", source, format: "png", options: { variable: "grid", slice: 0 } }, {});
```

SVG, HTML and PDF show a plot of the last dimension. A vector also gives a PNG plot. With two or more dimensions, PNG, WEBP and JPEG show the last two dimensions as an image. The first row is at the top. Blue shows the minimum and red shows the maximum. A missing value gives no point or a black pixel. The option `slice` selects a row or a plane from 0. The axis titles use `long_name` and `units`. Time stays in the numeric units of the file.

## CDF files

The `cdf` input reads a file of the Common Data Format (CDF) of the NASA Goddard Space Flight Center. Missions of space physics give their data in this format. The source is the file bytes, as a `Uint8Array`. The engine has its own reader, so the stage adds no package. The [design](docs/superpowers/specs/2026-11-01-scieng-engine-design.md), section "CDF", holds each rule.

The [test files](test/corpus/cdf/nasa/README.md) come from the NASA CDF library 3.9.2 through SpacePy. The tests compare the values of an integer variable and the attributes of files of versions 2 and 3 with each compression.

```js
import { readFileSync } from "node:fs";
import { render } from "@danielsimonjr/sciengjs";

const source = new Uint8Array(readFileSync("data.cdf"));
const list = await render({ type: "cdf", source, format: "json" }, {});
const { variables } = JSON.parse(new TextDecoder().decode(list.bytes));
console.log(variables.map((v) => `${v.name}: ${v.type}, ${v.records} records`));
const plot = await render({ type: "cdf", source, format: "svg", options: { y: "B_gse", x: "Epoch", time: "date" } }, {});
```

- `json` gives the global attributes and each variable, with its type, its sizes and its attribute entries. The output holds no value of a variable. See the section "Structure output".
- `svg`, `png` and `html` give a plot of one or more variables. `webp`, `jpeg` and `pdf` need the browser stage.
- The reader reads a CDF of version 2 or 3 in one file. It reads each number type, the two byte orders, the row majority and the column majority. The whole file or a variable can have RLE, Huffman, adaptive Huffman or gzip compression.
- A CDF in many files, the VAX number format, sparse records and other types of compression reject with `E_UNSUPPORTED`.

The options of a plot:

| Option | Meaning |
|---|---|
| `y` | One or more variable names, with a comma between them. A plot needs this option. Without it, the error message gives the names of the variables. |
| `x` | The variable of the horizontal axis. Without it, the horizontal value is the record number, from 0. |
| `time` | `seconds` (the default) or `date`: the form of a time variable on the horizontal axis. |
| `title` | The title of the figure. |

- A variable with one value in a record gives one trace. A variable with N values in a record gives N traces, with names such as `B_gse[0]`. A figure has 16 traces at most.
- A value that is not finite gives no point. A value that is equal to the first value of the `FILLVAL` attribute of its variable gives no point. The result then has a warning with the count.
- A time variable has the type `CDF_EPOCH`, `CDF_EPOCH16` or `CDF_TIME_TT2000`. As `x`, it gives seconds from its first value. For `CDF_TIME_TT2000`, that count includes each leap second.
- `time: "date"` gives dates in UTC on a date axis. The engine reads `CDF_EPOCH` and `CDF_EPOCH16` as UTC.
- A `CDF_TIME_TT2000` date needs the table of leap seconds of the engine. The table ends with the leap second at the end of 2016.
  - A value after 30 June 2026 gives a warning, because the table can be old then. The engine uses 37 seconds for such a value.
  - A value before 1972 uses 10 seconds and gives a warning. A value in a leap second shows as the last millisecond of its day.
- A whole number of 64 bits becomes a JavaScript number in a plot. A value above 2 to the power 53 can thus lose its last digits. The `json` output gives such a number as a decimal string.
- Each offset in the file is checked against the size of the source before a read, and a loop of records rejects with `E_INPUT`. The engine never follows a path or a URL in the file.
- A file has 100000 records, 4096 variables and 4096 attributes at most. The stored values of one variable have 16777216 bytes at most. A variable of a plot has 100000 records at most.
- A stream cannot expand to more bytes than its records need. The limit of a whole file after expansion is 64 MiB. The limit of a version 2 file after the conversion to 64-bit offsets is 128 MiB.
- A file is at most `maxSourceBytes` (10 megabytes by default), as each source is. Many mission files are over that limit, and are thus out of reach for now.
- `check` reads the records and the index of each variable. It reads no value, and it gives the first fault.

## Roadmap

The [build plan](docs/superpowers/plans/2026-11-01-scieng-engine-build.md) gives the order of the increments. Each increment adds one input type, its tests and one release. The [design](docs/superpowers/specs/2026-11-01-scieng-engine-design.md) gives the API, the stages, the security controls and the licence of each engine.

| Input type | Stage | Status |
|---|---|---|
| DOT | graph, raster | released in 0.1.0 |
| Mermaid | graph, mermaid, browser | class, state and sequence: released in 0.2.0; other types: released in 0.3.0 |
| LaTeX math | math (MathJax) | svg, png and pdf: released in 0.4.0; pdf needs the browser stage. mathml: not released yet |
| MathML | math (MathJax) | svg, png, webp, jpeg and pdf: not released yet; pdf, webp and jpeg need the browser stage. Content MathML and MathML in a Markdown document: not released yet |
| TikZ, circuitikz, LaTeX | tex (an own WASM build of `tex.web`) | svg, png and pdf: released in 0.10.0; the bundles come from `texBundleUrl`. The TikZ and pgf libraries, the xcolor name tables and the preamble lines of a bare source: not released yet |
| Plots | plot | svg, png and html: released in 0.5.0; pdf: released in 1.1.0, needs the browser stage. webp, jpeg and json: not released yet |
| CSV and TSV tables | plot | svg, png, webp, jpeg, pdf, html and json: not released yet; pdf, webp and jpeg need the browser stage |
| SysML v2 | sysml, graph | svg, png and pdf: released in 0.9.0 |
| BPMN 2.0 process diagrams | bpmn, graph | svg, png, webp, jpeg and pdf: not released yet; pdf, webp and jpeg need the browser stage. Pools, lanes, message flows and the diagram positions of the file: not released yet |
| DMN decision models | dmn, graph | the requirements diagram and the decision table to svg, png, webp, jpeg, pdf, json and md: not released yet; pdf, webp and jpeg need the browser stage. DMN 1.4 and 1.5: not released yet |
| GraphML and GEXF network graphs | network, graph | svg, png, webp, jpeg, pdf and json: not released yet; pdf, webp and jpeg need the browser stage |
| SCXML state charts | scxml, graph | svg, png, webp, jpeg, pdf and json: not released yet; pdf, webp and jpeg need the browser stage. The run of a chart and the data model: not planned |
| CMMN 1.1 case models | cmmn, graph | svg, png, webp, jpeg, pdf and json: not released yet; pdf, webp and jpeg need the browser stage. The positions of the file, the planning table and the discretionary items: not released yet. The run of a case: not planned |
| Modelica models (a subset) | modelica, graph | svg, png, webp, jpeg, pdf and json: not released yet; pdf, webp and jpeg need the browser stage. The icon graphics and the connection lines of an annotation: not released yet. Simulation and flattening: not planned |
| Chemical structures (SMILES, Molfile) | chem (`openchemlib`) | svg, png, webp, jpeg and pdf: not released yet; pdf, webp and jpeg need the browser stage |
| JCAMP-DX spectra | plot | svg, png, webp, jpeg, pdf, html and json: not released yet; pdf, webp and jpeg need the browser stage. Compound files and NTUPLES data: not supported |
| Newick trees | newick | svg, png, webp, jpeg, pdf and json: not released yet; pdf, webp and jpeg need the browser stage. The Nexus container and a radial layout: not planned |
| GeoJSON, WKT and GPX maps | geojson | svg, png, webp, jpeg, pdf and json for the inputs `geojson`, `wkt` and `gpx`: not released yet; pdf, webp and jpeg need the browser stage. Each other projection, background tiles and the elevation of a GPX point: not released yet |
| DXF drawings | dxf | svg, png, webp, jpeg, pdf and json: not released yet; pdf, webp and jpeg need the browser stage. Dimensions, hatches and line types: not released yet |
| Touchstone files | plot | svg, png, webp, jpeg, pdf, html and json: not released yet; pdf, webp and jpeg need the browser stage. Version 2, noise data and a Smith chart: not released yet |
| SD files (`sdf`) | chem (`openchemlib`) | svg, png, webp, jpeg, pdf and json: not released yet; pdf, webp and jpeg need the browser stage |
| WaveDrom timing diagrams | wavedrom | svg, png and pdf: not released yet; pdf needs the browser stage. Nodes, edge arrows, `head`, `foot` and `config.hscale`: not released yet. JsonML markup in a title and the skins: not supported |
| VCD waveform dumps | wavedrom | svg, png, webp, jpeg, pdf and json: not released yet; pdf, webp and jpeg need the browser stage. The extended VCD, real and string variables: not released yet |
| Molecules and crystals (XYZ, PDB, CIF) | mesh | html, png, webp, jpeg, glb and json: not released yet; png, webp and jpeg need the browser stage. The symmetry operations of a space group, mmCIF, ribbons and surfaces: not released yet |
| STEP, IGES, BREP | mesh (OpenCascade WASM), SCNG, MODEL | glb, html and png: released in 0.7.0; dxf: released in 1.0.8; svg and pdf (third-angle drawing): not released yet; usda and usdz: not released yet |
| CAD documents | mesh (`manifold-3d`) | glb, stl, html and png: released in 0.8.0; 3mf: released in 1.0.4; dxf: released in 1.0.5; md (design for manufacture): released in 1.0.6; pdf (third-angle drawing): released in 1.0.8; svg (the same drawing, with no browser): not released yet; usda and usdz: not released yet |
| PLY | mesh | The browser stage draws png, webp, jpeg and pdf. The mesh stage gives glb, html, stl, svg and json. |
| Mesh files (STL, `glb`, OBJ, 3MF) | mesh | html, png, webp, jpeg, glb or stl, usda, usdz, dxf, svg and pdf: not released yet; png, webp, jpeg and pdf need the browser stage. The material file of OBJ: not read |
| USD text (`usda`), binary USD (`usdc`) and USD packages (`usdz`) | mesh | See [USD input](#usd-input) for the supported layers. The browser stage draws the page and the images. |
| Structure output (`json`) | each stage with a `json` pair | dot, mermaid (class, state, sequence), sysml, graphml, gexf, plot, csv, tsv, touchstone, jcamp, sdf, vcd, scxml, cmmn, modelica, dmn, newick, geojson, wkt, gpx, dxf, fits, cdf, las, dicom, cad, xyz, pdb and cif: not released yet |
| FITS files | fits | json, png, webp and jpeg of an image: not released yet; webp and jpeg need the browser stage. A table to svg, png, pdf, html, webp and jpeg through the plot stage: not released yet |
| LAS | mesh | The browser stage draws png, webp and jpeg. The mesh stage gives glb, html and json. |
| DICOM images | dicom | The browser stage writes webp and jpeg. The reader writes png and json. |
| CDF files | cdf, plot | json, svg, png, webp, jpeg, pdf and html: not released yet; webp, jpeg and pdf need the browser stage. Versions 2 and 3 with RLE, Huffman, adaptive Huffman and gzip. Sparse records: not supported |
| HTML to PNG, PDF and Markdown | html, browser | PNG and PDF: released in 0.3.0; Markdown: released in 0.6.0 |
| MDZ documents | markdown, browser | Static pages, Markdown and embedded files. See [MDZ documents](#mdz-documents). |
| Markdown documents | markdown, browser | html and pdf: not released yet; pdf needs the browser stage |
| Jupyter notebooks | markdown, browser | html, pdf and md: not released yet; pdf needs the browser stage |
| 3D documents: U3D, PRC, and 3D PDF with the PDF/E-1 profile | mesh | experimental, with PDF/E-1 pending. See ranks 39 to 41 of the [roadmap file](docs/ROADMAP.md), issues [#266](https://github.com/danielsimonjr/sciengjs/issues/266), [#267](https://github.com/danielsimonjr/sciengjs/issues/267) and [#268](https://github.com/danielsimonjr/sciengjs/issues/268) |
| Universal model | file API | Experimental. The model reader accepts `.scng` and `.scng.json`. See the [results and limits](docs/ROADMAP.md#universal-model) and [#276](https://github.com/danielsimonjr/sciengjs/issues/276). |

The [roadmap file](docs/ROADMAP.md) lists the implemented work that the table does not show. The [change log](CHANGELOG.md) lists each release.

## Use from an agent

[`scieng-mcp`](https://github.com/danielsimonjr/scieng-mcp) gives the engine to an agent harness as MCP tools, slash commands and a skill. The engine itself knows nothing about MCP.

## Development

Install Bun 1.4.4 and Node 22 or later. Then run `bun install --frozen-lockfile`.

| Command | Does |
|---|---|
| `bun test` | runs the full test suite |
| `bun run typecheck` | typechecks `src/` and `test/` |
| `bun run build` | writes the ESM package into `dist/` |
| `bun run tools:deps` | refreshes the [architecture reports](docs/README.md) with the version of repo-tools in the lockfile |
| `bun run docs:site` | builds the [website and API reference](docs/README.md#website) in `site/` |
| `bun run smoke` | packs the build, installs it in a new folder and runs it under Node |
| `bun test/corpus/gallery.ts --out <folder>` | renders every corpus fixture and writes `gallery.html` to the folder. Set `SCIENG_BROWSER` and `SCIENG_TEX_BUNDLE_DIR` for the browser and TeX fixtures. Do not commit the page |

| Path | Holds |
|---|---|
| `src/` | the engine: the API, the configuration, the worker, the registry and the stages |
| `test/` | the unit tests, the corpus tests, the Node tests and the smoke test |
| `docs/superpowers/` | the design and the build plan |
| [`docs/architecture/`](docs/architecture/) | [Engine overview](docs/architecture/OVERVIEW.md), guides and generated reports |
| `docs/analysis/` | the reports of the trial builds and the reviews |
| `test/corpus/` | the corpus fixtures, their regenerators and the fixture gallery command |
| `trials/` | the trial builds of later stages. The package does not ship them |

See [`CONTRIBUTING.md`](CONTRIBUTING.md). Report a security problem as [`SECURITY.md`](SECURITY.md) tells you.

## Licence

MIT. See [`LICENSE`](LICENSE). Each borrowed engine keeps its own licence. [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) lists them: Graphviz (EPL-2.0), resvg (MPL-2.0) and Liberation Serif (SIL Open Font License 1.1).

# Roadmap

The status of each released input type is in the [README](../README.md#roadmap). See the [build plan](superpowers/plans/2026-11-01-scieng-engine-build.md) for the completed increments.

## Planned features

The first table ranks seventeen features by feasibility. Rank 1 is the most feasible: it needs the least new code and no new dependency. Each feature has a tracking issue with the problem statement, the plan and the gates. No feature has a release date.

| Rank | Feature | Formats | Feasibility | Issue |
|---|---|---|---|---|
| 1 | CAD drawing as SVG, and drawings for STEP, IGES and BREP | `cad` to `svg`; `step`, `iges`, `brep` to `svg` and `pdf` | High. The SVG writer is in the code. | [#195](https://github.com/danielsimonjr/sciengjs/issues/195) |
| 2 | Check mode: diagnostics for a source, with no render | a JSON list of diagnostics; SARIF 2.1.0 | High for the stages with an own parser. | [#196](https://github.com/danielsimonjr/sciengjs/issues/196) |
| 3 | CSV and TSV as an input of the plot stage | `csv`, `tsv` to `svg`, `png`, `pdf`, `html` | High. One new parser. | [#197](https://github.com/danielsimonjr/sciengjs/issues/197) |
| 4 | Structure output: the parsed source as JSON | `json` for `dot`, `mermaid`, `sysml`, `plot`, `cad` | Medium. Each stage needs a public shape for its model. | [#198](https://github.com/danielsimonjr/sciengjs/issues/198) |
| 5 | Mesh files as input | `stl`, `obj`, `glb`, `3mf` | Medium. Four new parsers of binary input. | [#199](https://github.com/danielsimonjr/sciengjs/issues/199) |
| 6 | WaveDrom timing diagrams | `wavedrom` to `svg`, `png`, `pdf` | Medium. An own renderer is necessary. | [#200](https://github.com/danielsimonjr/sciengjs/issues/200) |
| 7 | Markdown documents with diagrams | `markdown` to `html`, `pdf` | Medium to low. The feature joins each stage with the browser stage. | [#201](https://github.com/danielsimonjr/sciengjs/issues/201) |
| 8 | WebP and JPEG output, and a batch call | `webp`, `jpeg`; the call `renderAll` | Medium to low. The feature starts with a measure and can stop there. | [#202](https://github.com/danielsimonjr/sciengjs/issues/202) |
| 9 | BPMN 2.0 process diagrams | `bpmn` to `svg`, `png`, `pdf` | Low. XML from outside is a new attack surface. | [#203](https://github.com/danielsimonjr/sciengjs/issues/203) |
| 10 | Chemical structures | `smiles`, `mol` to `svg`, `png`, `pdf` | Low. The feature needs a new runtime dependency and its approval. | [#204](https://github.com/danielsimonjr/sciengjs/issues/204) |
| 11 | USD output from the mesh stage | `usda`, `usdz` for `cad`, `step`, `iges`, `brep`, `stl`, `glb` | High. One text writer, and the ZIP code of the 3MF writer. | [#217](https://github.com/danielsimonjr/sciengjs/issues/217) |
| 12 | FITS files: images and tables | `fits` to `png`, `webp`, `jpeg`; tables to `svg`, `png`, `pdf`, `html`; headers to `json` | Medium to high. Blocks of 2880 bytes with text headers; an own reader and an own PNG writer. | [#220](https://github.com/danielsimonjr/sciengjs/issues/220) |
| 13 | DMN 1.3 decision tables and decision requirements diagrams | `dmn` to `svg`, `png`, `webp`, `jpeg`, `pdf`, `json` and `md` | Medium to high. The XML reader of the BPMN stage reads the file; the table drawing is new. | [#213](https://github.com/danielsimonjr/sciengjs/issues/213) |
| 14 | CMMN 1.1 case diagrams | `cmmn` to `svg`, `png`, `webp`, `jpeg`, `pdf`, `json` | Medium to low. The XML reader is in the code; the layout of a case plan is new work. | [#214](https://github.com/danielsimonjr/sciengjs/issues/214) |
| 15 | CDF files: variables as plots | `cdf` to `svg`, `png`, `pdf`, `html`, `json` | Medium to low. Many record kinds, a time encoding of its own and compressed variables. | [#221](https://github.com/danielsimonjr/sciengjs/issues/221) |
| 16 | USD input | `usda` (a subset), `usdz` that holds it | Low to medium. An own parser of a subset; the binary form `usdc` is rank 37. | [#218](https://github.com/danielsimonjr/sciengjs/issues/218) |
| 17 | Modelica models: components and connections | `modelica` to `svg`, `png`, `webp`, `jpeg`, `pdf`, `json` | Low. An own parser of a subset of a full language; no simulation. | [#215](https://github.com/danielsimonjr/sciengjs/issues/215) |

Status on 2026-12-17, not released yet. Ranks 1, 2, 3, 4, 7, 8 and 10 are on `main`. Ranks 5, 6 and 9 are on `main` in part: the issue of each rank names the part that is open. Ranks 11, 12 and 13 have code on `main`. Rank 14 is on `main` in part: the positions of the CMMNDI part are not done, and the issue stays open for them. Ranks 15, 16 and 17 have code in full: each part of the issue of each rank is done.

Ranks 13 and 14 use the strict XML reader of rank 9. Ranks 14, 15, 16 and 17 each start with a record of the demand or a decision of the owner. Rank 12 shows the pixels of an image, with no coordinate axes. Rank 16 reads the text form of USD only. Rank 17 draws the structure of a model only: the engine does not simulate a model.

### Formats that reuse a stage

The second table holds twelve more formats. Each one reuses a stage that is in the code and needs an own reader, with no new dependency. The ranks continue from the first table. The order inside this table is by feasibility; the two tables are not merged into one order. Ranks 18 to 29 have code in full: the todo list records each part of the issue of each rank as done.

| Rank | Feature | Formats | Feasibility | Issue |
|---|---|---|---|---|
| 18 | SDF files: many molecules in one file | `sdf` through the chem stage | High. A row of Molfiles, which the chem stage reads. | [#222](https://github.com/danielsimonjr/sciengjs/issues/222) |
| 19 | MathML: an output of the math stage, and an input | `math` to `mathml`; `mathml` to `svg`, `png`, `pdf` | High for the output. MathJax converts and reads MathML. | [#223](https://github.com/danielsimonjr/sciengjs/issues/223) |
| 20 | Touchstone files: S-parameters as plots | `touchstone` through the plot stage | High. Lines of numbers after one option line. | [#224](https://github.com/danielsimonjr/sciengjs/issues/224) |
| 21 | VCD files: simulator waveforms | `vcd` through the WaveDrom stage | Medium to high. A window of a dump becomes timing cells. | [#225](https://github.com/danielsimonjr/sciengjs/issues/225) |
| 22 | Newick trees | `newick` to `svg`, `png`, `pdf`, `json` | Medium to high. A small reader and an own tree layout. | [#226](https://github.com/danielsimonjr/sciengjs/issues/226) |
| 23 | JCAMP-DX files: spectra as plots | `jcamp` through the plot stage | Medium. The compressed number forms need care. | [#227](https://github.com/danielsimonjr/sciengjs/issues/227) |
| 24 | GraphML and GEXF: network graphs | `graphml`, `gexf` through the graph stage | Medium. The XML reader is in the code; the attribute mapping is the work. | [#228](https://github.com/danielsimonjr/sciengjs/issues/228) |
| 25 | SCXML state charts | `scxml` through the graph stage | Medium. Nested and parallel states map to clusters. | [#229](https://github.com/danielsimonjr/sciengjs/issues/229) |
| 26 | Jupyter notebooks | `ipynb` to `html`, `pdf`, `md` | Medium. The Markdown document stage builds the page; the stored outputs are the work. | [#230](https://github.com/danielsimonjr/sciengjs/issues/230) |
| 27 | GeoJSON maps as SVG | `geojson`, `wkt` and `gpx` to `svg`, `png`, `pdf` | Medium. A projection, a fit to the page and a path writer. | [#231](https://github.com/danielsimonjr/sciengjs/issues/231) |
| 28 | XYZ, PDB and CIF in the 3D viewer | `xyz`, `pdb`, `cif` to `html`, `png`, `glb` | Medium to low. A ball-and-stick mesh and the detection of bonds. | [#232](https://github.com/danielsimonjr/sciengjs/issues/232) |
| 29 | DXF input: 2D drawings as SVG | `dxf` to `svg`, `png`, `pdf`, `json` | Medium to low. Many entity kinds, blocks and text styles. | [#233](https://github.com/danielsimonjr/sciengjs/issues/233) |

The demand for each format of the second table is an assumption. The engine has 46 input types and no release of them yet. Each new type adds a reader, a corpus, a mutant list and a review of its limits.

### Binary formats

The third table holds nine binary formats for later work. Each one needs an own reader of bytes, with a check of each offset and size before an array exists. The ranks continue from the second table, and the order inside this table is by feasibility. Ranks 30 to 38 have no code.

| Rank | Feature | Formats | Feasibility | Issue |
|---|---|---|---|---|
| 30 | Binary DXF input | `dxf` in its binary form | High. The same groups as the text form, in a binary encoding. | [#246](https://github.com/danielsimonjr/sciengjs/issues/246) |
| 31 | PLY meshes and point clouds | `ply` to the mesh outputs; point clouds to `html`, `png`, `glb` | Medium to high. A text header, then a table of values. | [#247](https://github.com/danielsimonjr/sciengjs/issues/247) |
| 32 | FITS tile-compressed images | `fits` units with `ZIMAGE = T` | Medium. Rice and GZIP tiles in the heap of a binary table. | [#248](https://github.com/danielsimonjr/sciengjs/issues/248) |
| 33 | CDF: version 2 files and the other compressions | `cdf` version 2; RLE, Huffman and whole-file compression | Medium to low. Each compression is an own decoder. | [#249](https://github.com/danielsimonjr/sciengjs/issues/249) |
| 34 | netCDF classic files: variables as plots | `netcdf` (CDF-1, CDF-2, CDF-5) to plots, images and `json` | Medium to high. A short public specification. | [#250](https://github.com/danielsimonjr/sciengjs/issues/250) |
| 35 | DICOM images | `dicom` to `png`, `webp`, `jpeg`, `json` | Medium for uncompressed images. JPEG forms need a dependency. | [#251](https://github.com/danielsimonjr/sciengjs/issues/251) |
| 36 | LAS point clouds | `las` to `html`, `png`, `glb`, `json` | Medium. Fixed records; LAZ is out of scope. | [#252](https://github.com/danielsimonjr/sciengjs/issues/252) |
| 37 | Binary USD (usdc crate files) | `usdc`, and `usdc` layers in `usdz` | Low. No public specification; LZ4 and an own integer compression. | [#253](https://github.com/danielsimonjr/sciengjs/issues/253) |
| 38 | HDF5 and netCDF-4 files | `hdf5`, `netcdf4` to plots, images and `json` | Low. B-trees, heaps and filters; a decision of the owner first. | [#254](https://github.com/danielsimonjr/sciengjs/issues/254) |

Ranks 30, 32, 33 and 37 extend a reader of an earlier rank. Rank 36 uses the point clouds of rank 31. Ranks 35, 37 and 38 each start with a record of the demand. Rank 38 also starts with a decision of the owner, because a WASM build of the HDF5 library is a new runtime dependency.

### 3D documents

The fourth table holds three outputs that put a 3D model into a document. A PDF can hold an interactive 3D model in a 3D annotation, with U3D or PRC data. The browser stage cannot write such a PDF, so each rank needs an own writer. The ranks continue from the third table, and the order inside this table is by feasibility. Ranks 39 to 41 have writers and [independent reader checks](analysis/3d-exchange.md).

| Rank | Feature | Formats | Feasibility | Issue |
|---|---|---|---|---|
| 39 | U3D output: Universal 3D files from the mesh stage | each mesh input type to `u3d` (ECMA-363) | The experimental writer uses the uncompressed profile with fixed-width indices. | [#266](https://github.com/danielsimonjr/sciengjs/issues/266) |
| 40 | PRC output: Product Representation Compact files from the mesh stage | each mesh input type to `prc` (ISO 14739-1), with tessellated geometry | The writer gives Adobe PRC 8137. The ISO edition needs a separate check. | [#267](https://github.com/danielsimonjr/sciengjs/issues/267) |
| 41 | 3D PDF and PDF/E-1: a PDF page with an interactive 3D model | each mesh input type to a 3D PDF, with an option for the PDF/E-1 profile (ISO 24517-1) | The writer gives PDF 1.7 with an annotation and a poster. The PDF/E-1 profile remains open. | [#268](https://github.com/danielsimonjr/sciengjs/issues/268) |

Rank 41 needs the U3D data of rank 39, or the PRC data of rank 40. Each rank starts with a record of the demand. Adobe Acrobat and Acrobat Reader show the 3D model of a 3D PDF. Most other viewers, the browsers too, show only the poster image. No viewer in the CI shows a 3D annotation, so a person must check the files of each rank in a second tool.

## MDZ documents

The [MDZ reader and writer](superpowers/specs/mdz.md) handle static documents and files in memory ([issue 352](https://github.com/danielsimonjr/SciengJS/issues/352)).

## Universal model

The [research](analysis/universal-model/decision.md) examined a common model for the data from different readers.
The internal reader checks version 0.1. It checks the structure of a document, the references between its elements,
the sizes of arrays and the checksums of binary data. The render API writes both model file formats for every input and can draw the saved source again.
All 66 stored formats have [seven basic outputs](superpowers/specs/basic-exports.md).
[Issue 344](https://github.com/danielsimonjr/SciengJS/issues/344) covers [file recovery and rendering](superpowers/specs/source-files.md).
The 36 pairs with JSON output use 20 schemas.

The [file API](superpowers/specs/scng-files.md) reads and converts `.scng` and `.scng.json` files.
[Issue #339](https://github.com/danielsimonjr/SciengJS/issues/339) covers the file API and the local tool in scieng-mcp.

[Issue #276](https://github.com/danielsimonjr/sciengjs/issues/276) lists the results by topic.
The [first fit check](../trials/t7-universal-fit/README.md) used 177 JSON outputs from 13 schemas.
The [second fit check](analysis/universal-model/fit2-results.md) used one sample for each of 56 native input types.
In these samples, each value from the reader came back from the model. A reader can omit data before this check.
The [six drawing and document tests](analysis/universal-model/slice-probes.md) cover selected files only.

| Topic | Test coverage | Issue |
|---|---|---|
| Internal core | [Reader](../test/model/reader.test.ts), [version and error checks](../test/model/conformance.test.ts) and [GPX loss records](../test/model/slice/gpx/gpx.test.ts) | [#270](https://github.com/danielsimonjr/sciengjs/issues/270) |
| Structures | [Graphs, records and molecules](../test/model/fit2/structures.test.ts) and [DOT drawings](../test/model/slice/dot/route.test.ts) | [#271](https://github.com/danielsimonjr/sciengjs/issues/271) |
| Arrays and time | [Samples and tables](../test/model/fit2/science.test.ts) and image data from three FITS files | [#272](https://github.com/danielsimonjr/sciengjs/issues/272) |
| Documents and math | [Cells, blocks and formulas](../test/model/fit2/documents.test.ts) and a [diagram in Markdown](../test/model/slice/markdown/route.test.ts) | [#273](https://github.com/danielsimonjr/sciengjs/issues/273) |
| Internal input | [Checks in workers](../test/model/safety/routes.test.ts) for network requests and scripts | [#274](https://github.com/danielsimonjr/sciengjs/issues/274) |
| Geometry | [Mesh data](../test/model/fit2/geometry.test.ts), [drawing coordinates](../test/model/slice/drawing/drawing.test.ts) and [DXF blocks](../test/model/slice/dxf/blocks.test.ts) | [#275](https://github.com/danielsimonjr/sciengjs/issues/275) |

Run `bun test test/model` to repeat the tests of the internal reader and the sample conversions.

## Implemented

- Viewer reload for CAD, STEP, IGES and BREP. See the [viewer reload tool](../tools/viewer/README.md).
- Thin-wall correction for notches in turned CAD models with faces on three common orthogonal axes. See the [change log](../CHANGELOG.md).
- Thin-wall correction for turned straight cylinders with upright box or cylinder cuts from the top. See the [design for manufacture report](superpowers/specs/2026-11-01-scieng-engine-design.md#cad).

- The wall check and the gap check cut the sections in a frame that comes from the flat faces of the part. The verdict and the section counts do not change when the part is turned or moved. A face exactly at the overhang angle passes at each exact angle. A solid thinner than the minimum wall fails the wall check at each size. See the [change log](../CHANGELOG.md).

Limits that stay: the checks do not find a thin wall or a narrow gap between two sections. They also do not find a region shorter than 0.75 × the limit and narrower than a quarter of the limit. Two flat face groups of equal area that are not perpendicular can give two different frames for one part. A part with no flat face uses the model axes. Then a conical shell with a wall of 2 mm fails the wall check near its side. That gave 4 false results in 52 verdicts of 13 curved parts. A slot of 0.3 mm in a rim of 0.4 mm passes the gap check by the corner rule.

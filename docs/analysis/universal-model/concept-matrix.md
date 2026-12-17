# Concept matrix of the input types and the output formats

**Status:** research, phase R0 (issue #269). **Specification:** [`../../superpowers/specs/2026-12-17-universal-model-research.md`](../../superpowers/specs/2026-12-17-universal-model-research.md).

## Purpose and method

This file answers question 1 of the research specification. The data comes from the code of `src/`, not from the standards of the formats.

The method:

1. The input types come from `INPUT_TYPES` in `src/types.ts` (46 types). The output formats come from `OUTPUT_FORMATS` in `src/types.ts` (15 formats). The pairs come from `PAIRS` in `src/pairs.ts`.
2. For each input type, the matrix names the reader function and the in-memory model that the reader gives.
3. A mark tells what the model of the engine holds after the read. The mark does not tell what the file format can hold.
4. The 13 schemas come from `src/structure/types.ts` and from the 13 files in `src/structure/schemas/`.

Marks:

- **Y**: the model holds the concept.
- **P**: the model holds a part of the concept, or holds it only as text, or holds it only for a time during the read.
- Blank: the model does not hold the concept.

A third-party engine parses some types: Graphviz (`@viz-js/viz`), MathJax (`@mathjax/src`), `openchemlib`, `occt-import-js`, `manifold-3d` and `parse5`. The names come from `package.json`. For these types, the mark tells what the engine code keeps, not what the third-party tree holds.

## The concepts

The first 21 concepts come from the brief. The last 5 concepts are new. The code shows each new concept, and the reason is in the table.

| Code | Concept | Note |
|---|---|---|
| ID | Identity: ids and names | A name that a relation can use as a reference. |
| KND | Kind or type of an element | For example the kind `decision` of DMN or the entity kind `ARC` of DXF. |
| ATR | Attributes and properties | Name and value pairs that have no field of their own. |
| NST | Containment and nesting | A tree of elements. |
| REL | Relations and edges | A link between two or more elements. |
| GRP | Layers and groups | A set of elements that is not a tree level, for example a DXF layer or a FITS unit. |
| ORD | Order and sequence | The order carries meaning, not only the file order. |
| TIM | Time axis | A time value or a time unit. |
| ARR | Numeric arrays | Lists of numbers. `Float32Array` and `Float64Array` are typed; `number[]` is not typed. |
| DIM | Dimensions and shape | Axis lengths, counts of components, rows and columns. |
| UNI | Units | A unit of a value. P marks a unit that the code fixes and the model does not name. |
| TAB | Tables (new) | Rows and columns of cells. DMN, CSV, FITS, Markdown and HTML each have tables. No concept of the brief holds the row and column structure. |
| G2D | 2D geometry and positions | |
| G3D | 3D geometry | |
| TXT | Text with markup | Emphasis, links, headings, or labels with markup. |
| MTH | Math | A formula as TeX, as MathML or as a tree. |
| STY | Style and presentation | Colour, line type, marker, font. |
| LAY | Layout positions that the file gives | Not a layout that the engine computes. |
| PRV | Source provenance | Line, column or byte offset. |
| OPQ | Opaque or unparsed payload | Text that the engine keeps or passes on, and does not parse. |
| MET | Metadata and header cards | |
| BIN | Embedded binary | An encoded image or file inside the source. |
| EMB | Embedded source of another input type (new) | A Markdown fence `mermaid` or a notebook cell holds a source of another input type of the engine. The list is `DIAGRAM_LANGUAGES` in `src/markdown/blocks.ts`. |
| DEF | Definition and use (new) | One element defines, other elements use the definition: `part def` and part of SysML, class and component of Modelica, block and `INSERT` of DXF, definition and plan item of CMMN, object and build item of 3MF. |
| XPR | Expression text that the engine does not evaluate (new) | A small opaque payload inside a known element: a FEEL entry of DMN, `cond` of SCXML, a modification of Modelica, a sentry condition of CMMN. OPQ holds a whole source. XPR holds one field. |
| FRM | Frame, transform or projection (new) | A coordinate frame, a transform matrix, an up axis or a unit cell. glTF nodes, USD `xformOp`, 3MF transforms, DXF `INSERT` and the CIF cell each have one. |

## Readers and models of the 46 input types

The column "json" names the schema of the pair `<type>` to `json`. A dash tells that `src/pairs.ts` has no `json` pair for the type.

| Type | Reader (function, file) | Model (type, file) | json |
|---|---|---|---|
| `dot` | `dotToGraph`, `src/graph/dot.ts` (Graphviz `dot_json`, engine `nop`) | `GraphStructure`, `src/structure/types.ts` (mapped by `graphOfDotJson`, `src/graph/structure.ts`) | graph |
| `mermaid` | `parseClassDiagram`, `src/mermaid/class.ts`; `parseStateDiagram`, `src/mermaid/state.ts`; `parseSequenceDiagram`, `src/mermaid/sequence.ts` | `ClassModel`, `StateModel`, `SequenceModel` (same files). Other diagram types go as text to the browser stage. | graph (class, state), sequence |
| `math` | `checkMath` and `mathToSvg`, `src/math/tex.ts` (MathJax) | TeX text; MathJax keeps its own tree | - |
| `tikz` | `detectBundles`, `src/tex/detect.ts`; `renderTikzSvg`, `src/tex/stage.ts`; `dviToSvg`, `src/tex/dvi.ts` | TeX text plus `Detection` (`src/tex/detect.ts`) | - |
| `plot` | `readPlotFigure`, `src/plot/reader.ts` | `PlotFigure` (`data`, `layout`), `src/plot/structure.ts` | plot |
| `csv` | `tableToFigure` and `scanTable`, `src/plot/table.ts` | `TableFigure`, `src/plot/table.ts` | plot |
| `tsv` | `tableToFigure` and `scanTable`, `src/plot/table.ts` | `TableFigure`, `src/plot/table.ts` | plot |
| `jcamp` | `readJcamp`, `src/plot/jcamp.ts` | `JcampSpectrum` and `JcampRecord`, `src/plot/jcamp.ts` | plot |
| `smiles` | `checkSmiles`, `src/chem/source.ts`; then `openchemlib` (`src/chem/draw.ts`) | `ChemSource` (text and counts), `src/chem/source.ts` | - |
| `mol` | `checkMolfile`, `src/chem/source.ts`; then `openchemlib` | `ChemSource`, `src/chem/source.ts` | - |
| `sdf` | `readSdf`, `src/chem/sdf.ts` | `SdfRecord` and `SdfField`, `src/chem/sdf.ts` | records |
| `sysml` | `parseSysml`, `src/sysml/parse.ts` | `SysmlModel`, `src/sysml/parse.ts` | graph |
| `wavedrom` | `readWaveJson`, `src/wavedrom/reader.ts` | `WaveDiagram`, `src/wavedrom/reader.ts`; `WaveNode`, `WaveEdge`, `WaveCaption`, `src/wavedrom/annotations.ts` | - |
| `vcd` | `readVcd`, `src/vcd/reader.ts`; `sampleVcd`, `src/vcd/sample.ts` | `VcdDump`, `src/vcd/reader.ts`; `VcdSample`, `src/vcd/sample.ts` | waveform |
| `bpmn` | `readBpmn`, `src/bpmn/model.ts`; `readDiagram`, `src/bpmn/di.ts` | `BpmnModel`, `src/bpmn/model.ts`; `BpmnDiagram`, `src/bpmn/di.ts` | - |
| `scxml` | `readScxml`, `src/scxml/model.ts` | `ScxmlModel`, `src/scxml/model.ts` | graph |
| `cmmn` | `readCmmn`, `src/cmmn/model.ts` | `CmmnModel`, `src/cmmn/model.ts` | graph |
| `modelica` | `parseModelica`, `src/modelica/parse.ts`; `readPlacement`, `src/modelica/annotation.ts` | `ModelicaModel`, `src/modelica/parse.ts`; `Placement`, `src/modelica/annotation.ts` | graph |
| `touchstone` | `readTouchstone`, `src/plot/touchstone.ts` | `TouchstoneData`, `src/plot/touchstone.ts` | plot |
| `newick` | `readNewick`, `src/newick/reader.ts` | `NewickTree`, `src/newick/reader.ts` | tree |
| `dmn` | `readDmn`, `src/dmn/model.ts` | `DmnModel`, `src/dmn/model.ts` | decision |
| `mathml` | `readMathml`, `src/math/mathml.ts` | `CheckedMathml` (checked MathML text), `src/math/mathml.ts` | - |
| `graphml` | `readGraphml`, `src/network/graphml.ts` | `NetworkGraph`, `src/network/model.ts` | graph |
| `gexf` | `readGexf`, `src/network/gexf.ts` | `NetworkGraph`, `src/network/model.ts` | graph |
| `geojson` | `readGeoJson`, `src/geojson/reader.ts` | `GeoData`, `src/geojson/reader.ts` | map |
| `wkt` | `readWkt`, `src/geojson/wkt.ts` | `GeoData`, `src/geojson/reader.ts` | map |
| `gpx` | `readGpx`, `src/geojson/gpx.ts` | `GeoData`, `src/geojson/reader.ts` | map |
| `dxf` | `readDxf`, `src/dxf/reader.ts`; `expandDrawing`, `src/dxf/expand.ts` | `DxfDrawing`, `src/dxf/reader.ts` | drawing |
| `step` | `readCad`, `src/mesh/read.ts` (`occt-import-js`) | `CadMesh[]`, `src/mesh/read.ts` | - |
| `iges` | `readCad`, `src/mesh/read.ts` (`occt-import-js`) | `CadMesh[]`, `src/mesh/read.ts` | - |
| `brep` | `readCad`, `src/mesh/read.ts` (`occt-import-js`) | `CadMesh[]`, `src/mesh/read.ts` | - |
| `stl` | `readStl`, `src/mesh/read-stl.ts` | `CadMesh[]`, `src/mesh/read.ts` | - |
| `glb` | `readGlb`, `src/mesh/read-glb.ts` | `CadMesh[]`, `src/mesh/read.ts` | - |
| `obj` | `readObj`, `src/mesh/read-obj.ts` | `MeshFile`, `src/mesh/read.ts` | - |
| `3mf` | `read3mf`, `src/mesh/read-3mf.ts`; `read3mfModel`, `src/mesh/threemf-model.ts` | `MeshFile`, `src/mesh/read.ts` | - |
| `usda` | `parseUsda`, `src/mesh/usda-parse.ts`; `readUsda`, `src/mesh/usda-mesh.ts` | `UsdaLayer` (during the read), then `CadMesh[]` | - |
| `usdz` | `readUsdz`, `src/mesh/usdz-read.ts` | `UsdzLayer`, then `UsdaLayer`, then `CadMesh[]` | - |
| `fits` | `readFits`, `src/fits/reader.ts`; `describeTable`, `src/fits/table.ts`; `readPlane`, `src/fits/image.ts` | `FitsFile` and `FitsUnit`, `src/fits/reader.ts`; `FitsCard`, `src/fits/cards.ts`; `FitsTable`, `src/fits/table.ts` | fits |
| `cdf` | `readCdf`, `src/cdf/records.ts`; `readValues`, `src/cdf/values.ts` | `CdfFile` and `CdfVariable`, `src/cdf/records.ts`; `CdfValues`, `src/cdf/values.ts` | cdf |
| `cad` | `parseCadDocument`, `src/mesh/cad-document.ts`; `buildCad`, `src/mesh/cad-build.ts` (`manifold-3d`) | `CadDocument` (a CSG tree), `src/mesh/cad-document.ts` | solid |
| `xyz` | `readXyz`, `src/molecule/read-xyz.ts` | `Molecule`, `src/molecule/model.ts` | molecule |
| `pdb` | `readPdb`, `src/molecule/read-pdb.ts` | `Molecule`, `src/molecule/model.ts` | molecule |
| `cif` | `readCif`, `src/molecule/read-cif.ts` | `Molecule` and `MoleculeCell`, `src/molecule/model.ts` | molecule |
| `html` | `convertHtml`, `src/html/convert.ts` (`parse5`) | No model of the engine: the walk goes from the `parse5` tree to Markdown text and `Asset[]` | - |
| `markdown` | `readMarkdown`, `src/markdown/reader.ts`; `readInline`, `src/markdown/inline.ts` | `MarkdownDocument`, `Block`, `Inline` (same files) | - |
| `ipynb` | `readNotebook`, `src/ipynb/reader.ts`; `planNotebook`, `src/ipynb/plan.ts` | `Notebook`, `src/ipynb/reader.ts`; `NotebookPlan` and `Part`, `src/ipynb/plan.ts` | - |

The 27 types with a `json` pair:

- `dot`
- `mermaid`
- `plot`
- `csv`
- `tsv`
- `jcamp`
- `sdf`
- `sysml`
- `vcd`
- `scxml`
- `cmmn`
- `modelica`
- `touchstone`
- `newick`
- `dmn`
- `graphml`
- `gexf`
- `geojson`
- `wkt`
- `gpx`
- `dxf`
- `fits`
- `cdf`
- `cad`
- `xyz`
- `pdb`
- `cif`

The 19 types with no `json` pair:

- `math`
- `tikz`
- `smiles`
- `mol`
- `wavedrom`
- `bpmn`
- `mathml`
- `step`
- `iges`
- `brep`
- `stl`
- `glb`
- `obj`
- `3mf`
- `usda`
- `usdz`
- `html`
- `markdown`
- `ipynb`

## Table A: input types and structure concepts

| Type | ID | KND | ATR | NST | REL | GRP | ORD | TIM | ARR | DIM | UNI | TAB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `dot` | Y |  | Y | Y | Y | Y |  |  |  |  |  |  |
| `mermaid` | Y | P | P |  | Y | P | Y |  |  |  |  |  |
| `math` |  |  |  |  |  |  |  |  |  |  |  |  |
| `tikz` |  |  |  |  |  |  |  |  |  |  |  |  |
| `plot` | P | Y | Y |  |  | P | Y | P | Y | P |  |  |
| `csv` | P |  |  |  |  |  | Y |  | Y | P |  | Y |
| `tsv` | P |  |  |  |  |  | Y |  | Y | P |  | Y |
| `jcamp` |  | P | Y |  |  |  | Y |  | Y | P | Y |  |
| `smiles` |  |  |  |  | P |  |  |  |  |  |  |  |
| `mol` |  |  |  |  | P |  |  |  |  |  |  |  |
| `sdf` | P |  | Y |  | P | Y | P |  |  |  |  |  |
| `sysml` | Y | Y | Y | Y | Y | P |  |  |  |  |  |  |
| `wavedrom` | Y | Y |  | Y | Y | Y | Y | Y | P |  |  |  |
| `vcd` | Y | Y |  | Y |  | Y | Y | Y | P | Y | Y |  |
| `bpmn` | P | Y | P | Y | Y | Y |  |  |  |  |  |  |
| `scxml` | Y | Y | P | Y | Y |  | P |  |  |  |  |  |
| `cmmn` | Y | Y | Y | Y | Y |  |  |  |  |  |  |  |
| `modelica` | Y | Y | Y | Y | Y |  |  |  |  |  |  |  |
| `touchstone` |  | P |  |  |  |  | Y |  | Y | Y | Y |  |
| `newick` | P |  | P | Y | P |  | P |  |  |  |  |  |
| `dmn` | Y | Y | P | P | Y |  | Y |  |  | P |  | Y |
| `mathml` |  |  |  | P |  |  |  |  |  |  |  |  |
| `graphml` | Y |  | Y | Y | Y | Y |  |  |  |  |  |  |
| `gexf` | Y |  | Y | Y | Y | Y |  | P |  |  |  |  |
| `geojson` |  | Y | Y |  |  | P |  |  | Y | P | P |  |
| `wkt` |  | Y |  |  |  |  |  |  | Y | P | P |  |
| `gpx` |  |  | P |  |  | P | Y | P | Y |  | P |  |
| `dxf` | P | Y | P | Y | P | Y |  |  | P |  | Y |  |
| `step` | P |  |  |  |  | P |  |  | Y | P | P |  |
| `iges` | P |  |  |  |  | P |  |  | Y | P | P |  |
| `brep` | P |  |  |  |  | P |  |  | Y | P | P |  |
| `stl` | P |  |  |  |  |  |  |  | Y | P |  |  |
| `glb` | P |  |  | P |  | P |  |  | Y | P |  |  |
| `obj` | P |  |  |  |  | P |  |  | Y | P |  |  |
| `3mf` | P |  |  | P |  | P |  |  | Y | P | Y |  |
| `usda` | Y | P | P | P |  |  |  |  | Y | P | Y |  |
| `usdz` | Y | P | P | P |  |  |  |  | Y | P | Y |  |
| `fits` | P | Y | Y |  |  | Y | P |  | Y | Y | P | Y |
| `cdf` | Y | P | Y |  |  | P | Y | Y | Y | Y | P |  |
| `cad` | P | Y | Y | Y |  |  |  |  | P |  | P |  |
| `xyz` | P | Y |  |  |  |  | P | P |  |  | P |  |
| `pdb` | P | Y | P |  | P |  |  | P |  |  | P |  |
| `cif` | P | Y |  |  |  |  |  |  |  |  | P |  |
| `html` | P | Y | P | Y |  |  | Y |  |  |  |  | Y |
| `markdown` |  | Y | P | Y |  |  | Y |  |  |  |  | Y |
| `ipynb` |  | Y |  | P |  |  | Y |  |  |  |  |  |
| **Y / P** | 14/20 | 20/6 | 13/12 | 15/7 | 11/6 | 9/12 | 14/5 | 3/5 | 19/4 | 4/16 | 7/12 | 6/0 |

## Table B: input types and content concepts

| Type | G2D | G3D | TXT | MTH | STY | LAY | PRV | OPQ | MET | BIN | EMB | DEF | XPR | FRM |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `dot` |  |  | P |  | P | P |  |  | P |  |  |  |  |  |
| `mermaid` |  |  |  |  | P | P | Y | P |  |  |  |  |  |  |
| `math` |  |  | P | Y |  |  |  | P |  |  |  |  |  |  |
| `tikz` | P |  | P | P |  |  |  | Y | P |  |  |  |  |  |
| `plot` | P |  | P |  | Y | Y |  |  | P |  |  |  |  |  |
| `csv` |  |  |  |  |  |  | P |  | P |  |  |  |  |  |
| `tsv` |  |  |  |  |  |  | P |  | P |  |  |  |  |  |
| `jcamp` |  |  |  |  |  |  | Y | P | Y |  |  |  |  |  |
| `smiles` |  |  |  |  |  |  |  | Y |  |  |  |  |  |  |
| `mol` | P |  |  |  |  |  |  | Y |  |  |  |  |  |  |
| `sdf` |  |  |  |  |  |  | Y | Y | Y |  |  |  |  |  |
| `sysml` |  |  |  |  |  |  | Y |  |  |  |  | Y | P |  |
| `wavedrom` |  |  | P |  | P | P |  |  | P |  |  |  |  |  |
| `vcd` |  |  |  |  |  |  | Y |  | P |  |  |  |  |  |
| `bpmn` | Y |  |  |  |  | Y |  |  |  |  |  |  |  |  |
| `scxml` |  |  |  |  |  |  | Y | P |  |  |  |  | Y |  |
| `cmmn` |  |  |  |  |  |  | Y |  |  |  |  | Y | Y |  |
| `modelica` | P |  | P |  |  | Y | Y | P |  |  |  | Y | Y |  |
| `touchstone` |  |  |  |  |  |  | P |  | Y |  |  |  |  |  |
| `newick` |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| `dmn` |  |  |  |  |  | P |  |  |  |  |  |  | Y |  |
| `mathml` |  |  | P | Y | P |  |  |  |  |  |  |  |  |  |
| `graphml` |  |  |  |  |  |  | Y |  |  |  |  |  |  |  |
| `gexf` |  |  |  |  | P | P | Y |  |  |  |  |  |  |  |
| `geojson` | Y |  |  |  |  |  |  |  | P |  |  |  |  | P |
| `wkt` | Y | P |  |  |  |  |  |  |  |  |  |  |  |  |
| `gpx` | Y | P |  |  |  |  |  |  |  |  |  |  |  |  |
| `dxf` | Y |  | P |  | Y | Y | Y |  | Y |  |  | Y |  | Y |
| `step` |  | Y |  |  | P |  |  | P |  |  |  |  |  |  |
| `iges` |  | Y |  |  | P |  |  | P |  |  |  |  |  |  |
| `brep` |  | Y |  |  | P |  |  | P |  |  |  |  |  |  |
| `stl` |  | Y |  |  |  |  |  |  |  |  |  |  |  |  |
| `glb` |  | Y |  |  | P |  |  |  |  |  |  |  |  | P |
| `obj` |  | Y |  |  |  |  |  |  |  |  |  |  |  |  |
| `3mf` |  | Y |  |  | P |  |  |  |  |  |  | P |  | P |
| `usda` |  | Y |  |  | P |  | P |  |  |  |  |  |  | P |
| `usdz` |  | Y |  |  | P |  | P |  |  | P |  |  |  | P |
| `fits` |  |  |  |  |  |  | Y |  | Y |  |  |  |  |  |
| `cdf` |  |  |  |  |  |  | Y | P | Y |  |  |  |  |  |
| `cad` | P | Y |  |  | P |  |  |  |  |  |  |  |  |  |
| `xyz` |  | Y |  |  |  |  |  |  | P |  |  |  |  |  |
| `pdb` |  | Y |  |  |  |  |  |  | P |  |  |  |  |  |
| `cif` |  | Y |  |  |  |  |  |  | Y |  |  |  |  | Y |
| `html` |  |  | Y | P | P |  |  |  |  | Y | P |  |  |  |
| `markdown` |  |  | Y | P |  |  | P |  |  |  | Y |  |  |  |
| `ipynb` |  |  | Y | Y |  |  | P | P | Y | Y | Y |  |  |  |
| **Y / P** | 5/5 | 13/2 | 3/8 | 3/3 | 2/14 | 4/5 | 13/7 | 4/10 | 8/10 | 2/1 | 2/1 | 4/1 | 4/1 | 2/5 |

### Notes on the marks

The notes give the evidence for the marks that are not clear from the model type.

| Type | Note |
|---|---|
| `dot` | `graphOfDotJson` removes the layout attributes `pos`, `bb`, `width`, `height` and others (`LAYOUT_ATTRIBUTES`, `src/graph/structure.ts`). The graph model holds no source line. |
| `mermaid` | Only class, state and sequence diagrams have an engine model. The other diagram types go as text to the browser stage (`MERMAID_NOTE`, `src/pairs.ts`). The `direction` field is a layout hint, not a position. |
| `math`, `tikz` | The engine keeps the TeX text. MathJax and the TeX engine parse the text. The TikZ output is SVG from DVI (`src/tex/dvi.ts`), so 2D geometry exists only after the run. |
| `plot` | `x` and `y` are `number[]` (`TRACE_SPECS`, `src/plot/reader.ts`). An axis can have the type `date`, but the values stay numbers. |
| `csv`, `tsv` | A date cell rejects with a message: "The plot stage has no date axis" (`src/plot/table.ts`). The source line exists only in the scan and in error messages. |
| `smiles`, `mol` | `ChemSource` holds the text, the atom count and the bond count only. `openchemlib` parses the text. |
| `wavedrom` | The time is logical: cells, `period` and `phase` of `SignalRow`. No time unit. |
| `vcd` | `VcdSignal` holds `times: number[]` and `values: string[]`. The values are bit strings, not numbers. |
| `bpmn` | `BpmnNode` holds a `key`, not the XML id. The XML offsets exist only during the read and in errors. |
| `scxml` | The reader reads no executable content (`src/scxml/model.ts`, line 4). `event` and `cond` stay as text. |
| `modelica` | The reader skips equations, algorithm sections and import clauses with a warning (`SKIP_TEXTS`, `src/modelica/parse.ts`). |
| `dmn` | The reader sees `DMNDI` and does not read the positions (`src/dmn/model.ts`, about line 305). |
| `gexf` | A dynamic graph gives a warning: "the time of a dynamic graph" (`src/network/gexf.ts`, line 123). |
| `graphml` | Each `hyperedge` and each `port` gives a warning and the reader ignores it (`src/network/graphml.ts`, lines 38 and 39). |
| `geojson` | `refuseCrs` refuses a `crs` member (`src/geojson/reader.ts`). Degrees are the fixed unit. |
| `wkt` | The reader drops the Z, M and ZM ordinates with a warning (`src/geojson/wkt.ts`). |
| `gpx` | The reader keeps the longitude, the latitude and the `name` only. The reader does not read the time or the elevation of a point, and gives no warning (`src/geojson/gpx.ts`). |
| `dxf` | The engine draws 10 entity kinds (`DXF_KINDS`, `src/dxf/reader.ts`). The other kinds go to `skipped` with a count. |
| `step`, `iges`, `brep` | `occt-import-js` gives triangles. The exact B-rep surfaces are not in the model. The unit becomes the option `linearUnit` (`src/mesh/read.ts`). |
| `stl` | The reader does no unit conversion (`src/mesh/read-stl.ts`). The mesh stage works in millimetres (`UsdOptions`, `src/mesh/usd.ts`), so the file values count as millimetres. |
| `glb` | The reader applies the node transforms and gives flat meshes. The reader does no unit conversion (`src/mesh/read-glb.ts`). |
| `obj` | The reader skips texture vertices and normals with no warning. A material name gives a warning (`OBJ_MATERIAL_WARNING`, `src/mesh/read-obj.ts`). The statements `o` and `g` give mesh names. |
| `3mf` | The reader converts the `unit` to millimetres and applies each transform and each copy (`src/mesh/threemf-model.ts`). |
| `usda`, `usdz` | `UsdaLayer` holds a prim tree with line and column. `readUsda` flattens the tree into `CadMesh[]` in millimetres. |
| `fits` | `FitsUnit.dataOffset` is a byte offset. `readPlane` and `readColumn` give `Float64Array` values on demand. TUNITn gives a unit for a table column only. |
| `cdf` | The types `epoch`, `epoch16` and `tt2000` are time types (`src/cdf/time.ts`). A unit is only a raw attribute: the code reads no `UNITS` attribute. |
| `cad` | The CSG tree holds parameters, not a mesh. `buildCad` gives the mesh. The unit is the millimetre by design. |
| `xyz`, `pdb` | The reader reads the first frame of an XYZ file and the first model of a PDB file. A second frame or model gives a warning. |
| `cif` | The reader applies no symmetry operation and gives a warning. The reader reads no bond. |
| `html` | The engine has no model of its own. The `parse5` tree goes straight to Markdown text and assets. |
| `markdown` | The reader loads no image and gives a warning (`IMAGE_WARNING`, `src/markdown/inline.ts`). A fence of a diagram language holds a source of another input type. |
| `ipynb` | The reader keeps the MIME types `image/png`, `image/jpeg`, `image/svg+xml`, `text/latex` and `text/plain` (`USED_MIME_TYPES`, `src/ipynb/reader.ts`). Other MIME types stay as names only. |


## Table C: output formats and the concepts that the writers need

The marks tell what a writer reads from its input. Y: the writer needs the concept. P: some writers of the format need the concept.

| Format | Writers (files) | Writer input | ID | NST | REL | GRP | ORD | TIM | ARR | UNI | TAB | G2D | G3D | TXT | MTH | STY | LAY | BIN | EMB | XPR | FRM |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `svg` | Graphviz through `src/graph/`; `src/bpmn/svg.ts`; `src/wavedrom/draw.ts`; `src/newick/draw.ts`; `src/geojson/draw.ts`; `src/dxf/draw.ts`; `src/plot/plotter.ts`; `openchemlib` through `src/chem/draw.ts`; MathJax through `src/math/tex.ts`; `src/math/mathml-draw.ts`; `src/tex/dvi.ts`; `src/mesh/drawing.ts` | A graph, a drawing or a figure of the stage | P | P | Y | P | P | P | P | P |  | Y | P | Y | P | Y | Y |  |  |  | P |
| `png` | `svgToPng`, `src/raster/index.ts` (`@resvg/resvg-wasm`); `src/browser/backend-png.ts` for the browser pairs | The SVG of the stage, or an HTML page |  |  |  |  |  |  |  |  |  | Y | P | Y | P | Y | Y |  |  |  |  |
| `webp` | `src/browser/backend-png.ts` | An SVG or an HTML page in the browser |  |  |  |  |  |  |  |  |  | Y | P | Y | P | Y | Y |  |  |  |  |
| `jpeg` | `src/browser/backend-png.ts` | An SVG or an HTML page in the browser |  |  |  |  |  |  |  |  |  | Y | P | Y | P | Y | Y |  |  |  |  |
| `pdf` | `src/browser/backend-pdf.ts`; the `backend-pdf.ts` file of each stage | An SVG or an HTML page in the browser |  | P |  |  | P |  |  |  | P | Y | P | Y | P | Y | Y | P |  |  |  |
| `html` | `src/plot/backend-html.ts` (Plotly page); `src/mesh/backend-html.ts` and `src/mesh/viewer.ts` (glb in a page); `src/markdown/backend-html.ts` and `src/markdown/document.ts`; `src/ipynb/backend-html.ts` | A Plotly figure, a glb, or a document | P | Y |  |  | Y | P | Y |  | Y |  | Y | Y | Y | Y | P | Y | Y |  |  |
| `md` | `src/html/convert.ts`; `src/ipynb/markdown.ts`; `src/dmn/md.ts`; `src/mesh/dfm.ts` | A `parse5` tree, a notebook, a `DmnModel`, or `CadMeasures` | P | Y | P |  | Y |  |  | P | Y |  |  | Y | P |  |  | Y |  | Y |  |
| `glb` | `writeGlb`, `src/mesh/glb.ts` | `CadMesh[]` | Y |  |  | Y |  |  | Y |  |  |  | Y |  |  | Y |  |  |  |  |  |
| `stl` | `writeStl`, `src/mesh/stl.ts` | `CadMesh[]` |  |  |  |  |  |  | Y |  |  |  | Y |  |  |  |  |  |  |  |  |
| `3mf` | `write3mf`, `src/mesh/threemf.ts` | `CadMesh[]` | Y |  |  | Y |  |  | Y | P |  |  | Y |  |  | Y |  |  |  |  |  |
| `usda` | `writeUsda`, `src/mesh/usd.ts` | `CadMesh[]` and `metersPerUnit` | Y | P |  | Y |  |  | Y | Y |  |  | Y |  |  | Y |  |  |  |  | P |
| `usdz` | `writeUsdz`, `src/mesh/usd.ts` | `CadMesh[]` and `metersPerUnit` | Y | P |  | Y |  |  | Y | Y |  |  | Y |  |  | Y |  |  |  |  | P |
| `dxf` | `writeDxf`, `src/mesh/dxf.ts` | Closed 2D contours (`number[][][]`) |  |  |  |  |  |  |  |  |  | Y |  |  |  |  |  |  |  |  |  |
| `json` | the structure writers of each stage; see the section "The 13 schemas" | The model of the stage | Y | Y | Y | Y | Y | Y | P | Y | Y |  | P | P |  | P | P |  |  | Y | P |
| `mathml` | `mathToMathml`, `src/math/mathml-write.ts` (MathJax) | The TeX text | | Y |  |  |  |  |  |  |  |  |  |  | Y | P |  |  |  |  |  |

Notes on Table C:

- The 3MF writer writes `unit="millimeter"` (`src/mesh/threemf.ts`, line 30). The USD writer writes `metersPerUnit` and `upAxis = "Z"` (`src/mesh/usd.ts`, line 264). The glb writer applies no unit scale (`src/mesh/glb.ts`).
- The DXF writer writes each contour as one closed `POLYLINE` on layer 0 (`src/mesh/dxf.ts`). The writer needs no layer, no style and no text.
- The `md` writer of `cad` writes a report of computed measures (`writeDfmReport`, `src/mesh/dfm.ts`). The report holds derived values, not source content.
- Most writers do not read the input model. A writer reads a lowered form of the model. The section "Lowering in the engine now" lists the lowered forms.

## The 13 schemas

Each schema has the fields `schema`, `version` and `source`. `STRUCTURE_VERSION` is 1 for each schema (`src/structure/types.ts`). The JSON Schema files are in `src/structure/schemas/` and `STRUCTURE_SCHEMAS` lists them (`src/structure/schemas.ts`).

| Schema | Input types (`source`) | Writer | Concepts that the schema holds | Concepts that the schema does not hold |
|---|---|---|---|---|
| `graph` | `dot`, `mermaid` (class, state), `sysml`, `graphml`, `gexf`, `scxml`, `cmmn`, `modelica` | `src/graph/structure.ts`, `src/mermaid/structure.ts`, `src/sysml/structure.ts`, `src/network/structure.ts`, `src/scxml/structure.ts`, `src/cmmn/structure.ts`, `src/modelica/structure.ts` | ID (`id`), KND (`kind`), ATR (`attributes`), NST and GRP (`groups`, `parent`), REL (`edges`, `fromPort`, `toPort`), TXT as plain text (`label`, `members`), PRV (`line`), MET (`name`, `diagram`, `direction`, `directed`) | LAY (Modelica placement is in `attributes` as strings), DEF, XPR |
| `sequence` | `mermaid` (sequence) | `src/mermaid/structure.ts` | ID (`actors[].id`), REL (`messages`), ORD (the list order), GRP (`blocks`), STY (`token`, `dashed`, `arrowhead`), PRV (`line`) | The activations of `SequenceModel` |
| `plot` | `plot`, `csv`, `tsv`, `touchstone`, `jcamp` | `plotStructure`, `src/plot/structure.ts` | KND (`traces[].type`, `mode`), ID (`name`), DIM as a count (`points`), GRP (`axes`), TIM as an axis type (`date`), MET (`title`, `records`), PRV (`records[].line`) | ARR: no data value. UNI: no unit, also for `jcamp` and `touchstone` |
| `solid` | `cad` | `solidNodes`, `src/mesh/structure.ts`; `src/mesh/backend-json.ts` | NST (`children`), KND (`type`), ATR (each other field), ID (`name`), derived values (`bounds`, `volume`, `area`) | UNI as a field: the unit is the millimetre in the doc comment only |
| `tree` | `newick` | `src/newick/backend-json.ts` | NST (`children`), ID (`name`), ATR (`length`, `support`) | PRV |
| `records` | `sdf` | `src/chem/backend-json.ts` | GRP (`records`), ID (`number`, `name`), ATR and MET (`fields`), PRV (`line`), derived counts (`atoms`, `bonds`) | The Molfile of a record |
| `waveform` | `vcd` | `src/vcd/structure.ts` | NST and GRP (`scopes`, `parent`, `scope`), ID (`code`, `path`), KND (`kind`, `type`), DIM (`size`, `range`), TIM and UNI (`timescale`, `start`, `end`, `window`), sampled values as text (`wave`, `data`), PRV (`line`) | The raw change times |
| `fits` | `fits` | `src/fits/structure.ts` | GRP (`units`), KND (`kind`), ID (`name`), DIM (`axes`, `bitpix`), MET and ATR (`cards`), TAB and UNI (`columns`), derived (`dataBytes`) | ARR: no data value. PRV: the byte offset of the data |
| `cdf` | `cdf` | `src/cdf/structure.ts` | ID (`name`, `number`), KND (`kind`, `type`), DIM (`dims`, `dimVarys`, `records`), ATR (`attributes` with typed entries), MET (`format`, `encoding`, `majority`), storage (`compression`, `sparse`) | ARR: no data value |
| `map` | `geojson`, `wkt`, `gpx` | `src/geojson/backend-json.ts` | derived values only (`bounds`, `features`, `positions`, `geometries`), a request option (`projection`) | G2D: no coordinate. ATR: no property |
| `decision` | `dmn` | `src/dmn/structure.ts` | ID (`id`, `name`), KND (`kind`), REL (`edges` as list positions), TAB (`tables`, `rules`), XPR (`expression`, rule entries), ORD (`rules` order, `hitPolicy`) | PRV, LAY |
| `molecule` | `xyz`, `pdb`, `cif` | `src/molecule/backend-json.ts` | KND (`element`), G3D (`position`), REL (`bonds` as list positions), ID (`label`), ATR (`residue`), FRM (`cell`, `vectors`), MET (`title`), derived (`counts`) | PRV |
| `drawing` | `dxf` | `src/dxf/backend-json.ts` | GRP (`layers`), STY (`colour`), UNI (`units.code`, `units.name`), DEF (`blocks`), derived (`extents`, `bounds`, `entities`, `skipped`) | G2D: no entity geometry. TXT |

Observations on the schemas:

- Four schemas hold no data value: `plot`, `fits`, `cdf` and `map`. The `drawing` schema holds no entity geometry. These five schemas describe a source. They do not carry the source.
- Two schemas hold a request option as content: `map` (`projection`) and `graph` (`diagram` is the option `view` for `sysml` and `modelica`). `waveform.window` comes from the options `from`, `to` and `step` (`VcdOptions`, `src/vcd/reader.ts`).
- The doc comment at the top of `src/structure/types.ts` says "twelve schemas". The `Structure` union and `STRUCTURE_SCHEMAS` have 13. The comment is out of date.

## Lowering in the engine now

The engine already lowers one model to another model before most writers. The table lists the lowerings that the code shows.

| From | To | Evidence |
|---|---|---|
| `sysml`, `scxml`, `cmmn`, `modelica`, `bpmn`, `dmn`, Mermaid class and state | DOT text, then Graphviz | `sysmlToDot`, `src/sysml/views.ts`; `src/scxml/dot.ts`, `src/cmmn/dot.ts`, `src/modelica/dot.ts`, `src/bpmn/dot.ts`, `src/dmn/dot.ts`, `stateToDot` in `src/mermaid/state.ts` |
| `csv`, `tsv`, `jcamp`, `touchstone`, FITS table, CDF variables | Plotly figure (`TableFigure`) | `tableToFigure`, `jcampToFigure`, `touchstoneToFigure` in `src/plot/`; `src/fits/table-figure.ts`; `cdfPlotInput`, `src/cdf/plot-input.ts` |
| `vcd` | `WaveDiagram` of `wavedrom` | `sampleToDiagram`, `src/vcd/sample.ts` |
| `xyz`, `pdb`, `cif` | `CadMesh[]` of spheres and cylinders | `buildMoleculeMesh`, `src/molecule/build.ts` |
| `cad` | `CadMesh[]` | `buildCad`, `src/mesh/cad-build.ts` |
| Each mesh type | 2D views (SVG) and 2D contours (DXF) | `drawCadViews`, `src/mesh/cad-build.ts`; `writeCadDrawingSvg`, `src/mesh/drawing.ts` |
| `math`, `tikz`, `mathml` | SVG paths | MathJax; `dviToSvg`, `src/tex/dvi.ts`; `drawMathml`, `src/math/mathml-draw.ts` |
| Each 2D type | SVG, then raster or a browser page | `svgToPng`, `src/raster/index.ts`; `src/browser/` |

## Analysis

### Frequency of the concepts

The counts come from Tables A and B. "Types" is the count of the types with Y or P, out of 46.

| Group | Concepts (types with Y or P) |
|---|---|
| Common: 20 types or more | ID (34), KND (26), ATR (25), ARR (23), NST (22), GRP (21), PRV (20), DIM (20) |
| Medium: 10 to 19 types | UNI (19), ORD (19), MET (18), REL (17), STY (16), G3D (15), OPQ (14), TXT (11), G2D (10) |
| Rare: fewer than 10 types | LAY (9), TIM (8), FRM (7), TAB (6), MTH (6), XPR (5), DEF (5), EMB (3), BIN (3) |

Findings:

1. No concept is in each of the 46 types. ID is the most common concept, and 20 of its 34 marks are P. Many types have only a position in a list, a name with no uniqueness rule, or a `key` number.
2. DIM has 4 Y marks and 16 P marks. Most types give a shape only as a fixed rule of the format, for example 3 values for each vertex.
3. UNI has 7 Y marks and 12 P marks. A P mark is mostly a unit that the code fixes: millimetres for meshes, angstrom for molecules, degrees for maps. The model does not name these units.
4. STY has 2 Y marks and 14 P marks. Most readers keep only a colour or a line type. The 2D drawing stages compute the style.
5. Time is rare. Only `vcd`, `wavedrom` and `cdf` hold time as Y. Four readers drop a time axis of the source. `gpx` drops the point time with no warning. `gexf` drops a dynamic graph time with a warning. `xyz` and `pdb` drop each frame or model after the first, with a warning.
6. The engine has two kinds of time. `vcd` and `cdf` have a physical time with a unit or an epoch. `wavedrom` has logical cells with no unit. Mermaid sequence diagrams have an order, but no time.
7. Opaque content is not rare: 14 types. The scale changes. `math`, `tikz`, `smiles` and `mol` are opaque as a whole. `dmn`, `scxml`, `cmmn` and `modelica` hold small opaque expressions inside known elements (XPR).

### One concept, many field names

The 13 schemas use different names for the same concept. The table lists the field names from `src/structure/types.ts`.

| Concept | Field names in the schemas |
|---|---|
| Identity | `id` (graph, sequence actor, decision node), `name` (tree, solid, waveform, fits, cdf, drawing layer), `code` and `path` (waveform), `number` (records, cdf), `label` (molecule atom), a list position (decision, molecule, tree, solid, waveform scope) |
| Label or title | `label` (graph, sequence actor, decision input), `title` (plot, molecule), `text` (sequence message and note), `name` (decision node, records) |
| Kind | `kind` (graph, waveform scope, fits unit, cdf variable, decision node and edge, drawing entity count), `type` (plot trace, plot axis, solid node, waveform variable, sequence block, cdf data type), `element` (molecule atom) |
| Relation ends | `from` and `to` as ids (graph, sequence), `source` and `target` as list positions (decision), a pair of positions (molecule `bonds`), `children` as positions (tree, solid) |
| Parent | `parent` as an id (graph group), `parent` as a position (waveform scope), `scope` as a position (waveform variable), `node` as a position (decision table) |
| Attributes | `attributes` as a string map (graph), `fields` of name, value and line (records), `records` of label, value and line (plot), `cards` of keyword, value and comment (fits), `attributes` with typed `entries` (cdf), free fields (solid node) |
| Data type of a value | `type` with a CDF name such as `CDF_REAL4` (cdf), `bitpix` and `format` (fits), `typeRef` (decision), `type` such as `wire` (waveform) |
| Shape | `axes` (fits), `dims` and `dimVarys` (cdf), `size` and `range` (waveform), `points` (plot) |
| Unit | `timescale.unit` (waveform), `columns[].unit` (fits), `units.code` and `units.name` (drawing); no field for millimetre (solid), angstrom (molecule) or degree (map) |
| Box | `bounds` as `west`, `south`, `east`, `north` (map), `extents` and `bounds` as `min` and `max` pairs (drawing), `bounds` as `min` and `max` lists (solid), `range` (plot axis) |
| Counts | `counts` (molecule), `features`, `positions`, `geometries` (map), `entities`, `skipped` (drawing), `atoms`, `bonds` (records), `dataBytes` (fits) |
| Provenance | `line` (graph, sequence, records, waveform, plot records); no field in tree, map, decision, molecule, fits, cdf, solid or drawing |

### Concepts that the hypotheses do not cover

H1 names elements, typed values, relations, containment and arrays. H2 names levels and lowering. H3 names ordered axes. H4 names arrays outside the text. The code shows these concepts outside H1 to H4:

1. **Provenance.** 20 types hold a line, a column or a byte offset. Requirement R8 names provenance, but no hypothesis puts provenance in the core. The forms differ. `graph` has a line. `sysml`, `modelica` and `usda` have a line and a column. `fits` and `cdf` have a byte offset. `ipynb` has a cell number.
2. **Units and frames.** H4 gives an array a type and a shape. R7 adds a unit. No hypothesis covers the unit of a scalar or the fixed unit of a format. No hypothesis covers a frame (FRM): a transform, an up axis, a unit cell or a projection.
3. **Tables.** Six types have rows and columns (TAB). A table is not a tree, not an array of numbers and not a set of relations. A DMN rule holds text cells, so a numeric array cannot hold the table.
4. **Definition and use.** Five types (DEF) have a definition and its uses. The relation is not containment, because one definition has many uses. DXF `INSERT` and 3MF build items also add a transform to each use.
5. **Relations with more than two ends, and ports.** H1 names relations, but not their arity. SCXML `targets` is a list (`ScxmlTransition`). The graph schema has `fromPort` and `toPort`. SysML `End` has a part and a port. GraphML hyperedges and ports give a warning and the reader drops them.
6. **Expressions that the engine does not evaluate.** XPR is opaque content at the level of one field. H2 puts an opaque source at the lowest level of a whole element. A DMN rule entry is opaque, but its table cell is known.
7. **Embedded sources of other input types.** Markdown and notebooks hold sources of `dot`, `mermaid`, `math`, `sysml`, `plot` and `wavedrom` (`DIAGRAM_LANGUAGES`, `src/markdown/blocks.ts`). A notebook output can hold an image or TeX (`USED_MIME_TYPES`, `src/ipynb/reader.ts`). The model needs a document of one vocabulary inside a document of another vocabulary.
8. **Derived values.** Seven schemas hold values that the engine computes: bounds, counts, volume, area and the sampled wave of `waveform`. A derived value is not source content. The model must mark a derived value, or a lossless return (R3) fails to tell source from result.
9. **Request options in the content.** `map.projection`, `graph.diagram` and `waveform.window` come from the request. R3 needs a place for them.
10. **Storage encoding.** `cdf` keeps `encoding`, `majority`, `compression` and `sparse`. `touchstone` keeps its number format `MA`, `DB` or `RI`. H4 covers binary chunks, but not the encoding of the source file.
11. **Loss records.** R2 needs a warning for each dropped detail. Many readers already give one, and `gpx` does not. The warnings are free text in a `warnings` list, so the model has no typed record of a loss.

### Facts for the decision record

- The `json` output exists for 27 types. The 19 types with no `json` pair have four groups. The groups are documents, formulas, molecules as text (`smiles`, `mol`) and 9 mesh types. The list also has `wavedrom` and `bpmn`.
- The 9 mesh file types meet in one model, `CadMesh` (`src/mesh/read.ts`). `cad` and the molecule types reach the same model after a build. `CadMesh` holds `name`, `positions` (`Float32Array`), `normals`, `indices` (`Uint32Array`) and `faces` with a colour and a name. `CadMesh` is already a typed array model.
- The geography types meet in one model, `GeoData` (`src/geojson/reader.ts`), with flat `number[]` rings.
- The graph types use three models: `GraphStructure`, `NetworkGraph` and one model for each process type (BPMN, SCXML, CMMN, DMN). All meet in DOT text before a drawing.
- The engine already lowers models (section "Lowering in the engine now"). The pattern supports H2. The lowered forms are DOT text, a Plotly figure, `WaveDiagram`, `CadMesh[]` and SVG.

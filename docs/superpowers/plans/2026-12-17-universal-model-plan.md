# Plan: the universal model

**Research specification:** [`../specs/2026-12-17-universal-model-research.md`](../specs/2026-12-17-universal-model-research.md). **Tracking:** umbrella issue [#276](https://github.com/danielsimonjr/sciengjs/issues/276).

## How to read this plan

The work has one research phase and six build phases. Each phase has a tracking issue, a scope and a gate. A phase starts only after the gate of the phase before it passes. The research can change the scope of each build phase. Then this plan changes in its own commit.

No build phase starts before the owner accepts the decision record of the research.

## Phases

| Phase | Issue | Scope | Gate |
|---|---|---|---|
| R0 Research | [#269](https://github.com/danielsimonjr/sciengjs/issues/269) | The concept matrix, the survey of the prior art and the decision record | The owner accepts `docs/analysis/universal-model/decision.md`. |
| P1 Design and core | [#270](https://github.com/danielsimonjr/sciengjs/issues/270) | The design of the core in the design file, in its own commit. The core types, the version rule, the limits, the strict check and the opaque element. | The core passes its unit tests and its mutant list. The prototype holds each type of the varied set. |
| P2 Graphs | [#271](https://github.com/danielsimonjr/sciengjs/issues/271) | The vocabularies of graphs, trees, records and molecules. The readers of the types of the schemas `graph`, `sequence`, `tree`, `records`, `molecule`, `decision`, `solid` and `map` write the model. | The lossless return passes for each of these schemas. |
| P3 Arrays and time | [#272](https://github.com/danielsimonjr/sciengjs/issues/272) | The array part of the core: dimensions, typed variables, units and binary chunks. The types of the schemas `plot`, `waveform`, `fits` and `cdf` write the model. | The lossless return passes for each of these schemas. A large array stays out of the JSON text. |
| P4 Documents | [#273](https://github.com/danielsimonjr/sciengjs/issues/273) | The vocabulary of documents. The types `markdown`, `ipynb` and `html`, and math as a formula tree with its TeX text. | Each type of the phase has a `json` output in the model. |
| P5 The model as an input | [#274](https://github.com/danielsimonjr/sciengjs/issues/274) | A new input type reads the model. The existing stages render it to each output format that its content permits. | Each limit of R10 has a test. A document of each vocabulary renders to `svg` or `html`. |
| P6 Geometry and lowering | [#275](https://github.com/danielsimonjr/sciengjs/issues/275) | Meshes as arrays, the drawing level, and `tikz` at the drawing level from the SVG of the TeX stage. The 13 current schemas retire after a deprecation period. | Each of the 46 input types has a `json` output in the model. The deprecation note is in the change log. |

## The rules of each phase

- Each phase follows the rules of `AGENTS.md`. The design comes first, then the failing test. Each phase passes the gates of the build plan, with one change fragment and one five-axis line in `todo.md`.
- Each new reader and each new numeric routine gets a mutant list with a baseline.
- The current `json` schemas stay valid and unchanged until P6. A change to them needs its own decision.
- The model adds no runtime dependency without the approval of the owner.

## The research team of R0

Four researchers work in parallel. Each writes one file in `docs/analysis/universal-model/`, in Simplified Technical English.

| Researcher | File | Task |
|---|---|---|
| Matrix | `concept-matrix.md` | Read the readers, the models and the 13 schemas in `src/`. List the concepts of each input type and of each output format. |
| Graphs and meaning | `survey-graphs.md` | Survey RDF and JSON-LD, property graphs and GQL, GraphML, and STEP with EXPRESS against the criteria. |
| Arrays and data | `survey-arrays.md` | Survey netCDF with CF, HDF5, Zarr, Apache Arrow and ONNX against the criteria. |
| Documents, scenes and compilers | `survey-documents.md` | Survey the Pandoc AST, unist, OpenUSD, glTF and MLIR against the criteria. |

The lead then writes `decision.md` from the four files, and the owner reviews it.

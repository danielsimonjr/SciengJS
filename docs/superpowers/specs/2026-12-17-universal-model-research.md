# Research specification: a universal model of the input types

**Status:** research. This file is not the design of the engine. The [design](2026-11-01-scieng-engine-design.md) stays the authority for the API, the stages and the security controls. When the research ends, a decision record goes into the design file in its own commit, and only then can code start.

**Tracking:** umbrella issue [#276](https://github.com/danielsimonjr/sciengjs/issues/276), research issue [#269](https://github.com/danielsimonjr/sciengjs/issues/269). **Plan:** [`../plans/2026-12-17-universal-model-plan.md`](../plans/2026-12-17-universal-model-plan.md).

## Purpose

The engine reads 46 input types and writes 15 output formats. Each input type has its own model in the code, and the `json` output has 13 schemas. The owner asked for one universal model that can hold the content of each input type. The same model must later feed each output format.

The research must find the structure of that model before any schema exists. The structure is the hardest part to change later.

The owner gave Pandoc and netCDF as examples of ideas. They are not a framework. The research must find a model that is more flexible and more universal than each one of them.

## Questions

The research answers these questions:

1. Which concepts do the 46 input types and the 15 output formats need? Which of these concepts are in each type, and which are in a few types only?
2. Which structure of a core holds each concept, with no special case for one input type?
3. How does the model hold the meaning, the layout and the presentation of an element? How do the three levels link?
4. How does the model hold time, order and sequences?
5. How does the model hold a large array with no slow JSON? Examples are an image, a mesh and a long time series.
6. How does a new input type add its words without a new version of the core?
7. How does the model hold content that the engine does not parse, for example a TeX source?
8. How do versions, validation and limits work, so that the model is safe as an input?
9. Can a person or a model host write the model by hand?

## Requirements

The model must satisfy these requirements. The research can propose a change to a requirement, with the reason.

- **R1 Coverage.** Each of the 46 input types maps into the model. The research shows the map for each type.
- **R2 No silent loss.** A reader that drops a detail of a source gives a warning that names the detail.
- **R3 Lossless return for the current schemas.** The output of each of the 13 current `json` schemas converts into the model and back to the same JSON.
- **R4 Extension with no new core version.** A new input type adds a vocabulary. The core does not change.
- **R5 Levels.** The model can hold meaning, layout and presentation as separate levels of one element.
- **R6 Axes.** Time and order are axes of the model, not special cases of one input type.
- **R7 Arrays.** A large typed array stays out of the JSON text, with its type, its shape and its unit.
- **R8 Provenance.** Each element can hold its position in the source, for the check mode and for messages.
- **R9 Opaque content.** The model can carry a source that the engine does not parse, at the level where the engine can use it.
- **R10 Safety.** The model is safe as an input: limits on size, depth and counts, and a strict check before a stage runs.
- **R11 Versions.** Each document of the model names its version. A reader refuses a version that it does not know. Section 9 of the [decision record](../../analysis/universal-model/decision.md) refines this rule. After 1.0, a reader knows each version of its own major version from the `minVersion` of the document.
- **R12 No new runtime dependency** without the approval of the owner.

## Working hypotheses

The research tests these hypotheses. The research does not assume them.

- **H1 A small core and vocabularies.** The core knows a few things only: elements, typed values, relations, containment and arrays. The words of each domain are in vocabularies with namespaces. Each document describes its vocabularies.
- **H2 Levels with lowering.** One element can have a level of meaning, a level of layout and a level of drawing. A writer reads the level that it needs. A source that the engine cannot parse enters at the lowest level, for example TeX as vector paths from the SVG of the TeX stage.
- **H3 Axes.** A waveform, a notebook, a sequence diagram and an animation each put content along an ordered axis.
- **H4 Arrays out of the text.** The JSON text describes an array. Binary chunks hold the values, as in Zarr and glTF.

## Prior art to study

The research studies each item for lessons. The research does not adopt an item as the model.

| Group | Items | The question for the group |
|---|---|---|
| Graphs and meaning | RDF and JSON-LD, property graphs and GQL (ISO/IEC 39075), GraphML, STEP and EXPRESS (ISO 10303) | How do these models give meaning to elements and relations, and what does each one cost to use? |
| Arrays and data | netCDF and the CF conventions, HDF5, Zarr, Apache Arrow, ONNX tensors | How do these models describe typed arrays, dimensions, units and chunks? |
| Documents, scenes and compilers | the Pandoc AST, unist, OpenUSD, glTF, MLIR | How do these models handle trees, layers, schemas as data, extensions and levels of lowering? |

## Criteria

The survey scores each item against these criteria. The decision record uses the same criteria.

| Criterion | The question |
|---|---|
| Expressiveness | Which concepts of the matrix does the item hold? |
| Extension | How does a user add new words or new kinds? |
| Versions | How does the item change with no break of old documents? |
| Arrays and speed | How does the item hold large data? |
| Streams | Can a reader read a part before the whole document? |
| Validation | How does a reader check a document? |
| Ease of use | Can a person or a model host read and write it? |
| Tools | Which tools read and write it? |
| Licence | Can the project use the idea or the code? |

## Deliverables

The research gives these files in `docs/analysis/universal-model/`:

1. `concept-matrix.md`: the concepts of each input type and of each output format, from the code.
2. `survey-graphs.md`, `survey-arrays.md` and `survey-documents.md`: the prior art of each group, scored against the criteria.
3. `decision.md`: the decision record. It gives the chosen structure, the reasons, the rejected options and the open risks.
4. A prototype of the core on a varied set of types, after the owner accepts the decision record.

## The varied set of the prototype

The prototype proves the core on these types, because they differ the most:

- `dot`: a graph.
- `csv` and `vcd`: arrays and time.
- `markdown`: a document.
- `stl`: geometry.
- `bpmn`: meaning and layout in one file.
- `tikz`: a source that enters at the lowest level.

The core passes when it holds each type of the set with no special case. The lossless return of R3 must also pass for each type of the set that has a schema now.

## Decisions of the owner

The owner decided these points:

- The universal model becomes the hub of the engine. The 13 current schemas stay as views of the model (decision Q2 of the review R1, which replaces the first plan to retire them).
- The research comes first, then a decision record, then the code.
- Pandoc and netCDF are examples of ideas, not a framework.
- People, model hosts and tools write the model. The model thus needs a readable text form, and a binary form for arrays.
- A separate specification of the model, for other tools, does not come before phase P6.
- The owner accepted the decision record on 2026-12-17. A fit check against the 13 current schemas comes before phase P1.
- The fit check passed. The owner accepted its 13 changes of the core on 2026-12-17.

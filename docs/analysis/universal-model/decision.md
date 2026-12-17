# Decision record: the structure of the universal model

**Status:** accepted by the owner on 2026-12-17. This file is not the design. Before phase P1, a fit check tests the core against the 13 current schemas. Then the design file gets the core in its own commit (phase P1, issue [#270](https://github.com/danielsimonjr/sciengjs/issues/270)).

**Research issue:** [#269](https://github.com/danielsimonjr/sciengjs/issues/269). **Specification:** [`../../superpowers/specs/2026-12-17-universal-model-research.md`](../../superpowers/specs/2026-12-17-universal-model-research.md).

**Inputs:** [`concept-matrix.md`](concept-matrix.md), [`survey-graphs.md`](survey-graphs.md), [`survey-arrays.md`](survey-arrays.md) and [`survey-documents.md`](survey-documents.md). Each fact of this record comes from one of these files. The surveys mark each fact that they did not check.

## Summary

The research supports a small core with namespaced vocabularies, levels side by side, axes for order and time, and arrays in a binary section. The four files agree on each of these points. No surveyed format can be the model as it is. Each one holds only a part of the concepts of the engine.

| Hypothesis | Verdict | Change from the research |
|---|---|---|
| H1 A small core and vocabularies | Supported | The core holds order and provenance too. Vocabularies need namespaces, a version each, and shared base vocabularies first. |
| H2 Levels with lowering | Supported with a change | An element keeps each level side by side. Each level is valid alone. The link between levels is explicit. |
| H3 Time and order as axes | Supported with a change | An order axis has no unit. A time axis is an order axis with a unit, an epoch and a calendar. |
| H4 Arrays out of the JSON text | Supported | A small array can stay in the text, up to a limit. One file holds the JSON text and one binary section, with no paths. |

## Evidence from the concept matrix

- No concept is in each of the 46 types. The most common concepts are identity (34 types), kind (26), attributes (25), arrays (23), containment (22), groups (21), provenance (20) and dimensions (20).
- The 13 current schemas use different field names for one concept. For example, the ends of a relation are `from` and `to` ids in `graph`, but `source` and `target` list positions in `decision`. One core removes this difference.
- The code shows 11 concepts outside H1 to H4:
  - provenance; units and frames; tables; definition and use;
  - relations with more than two ends or with ports;
  - expressions that the engine does not evaluate; embedded sources of other types;
  - derived values; request options in the content; storage encoding; loss records.
- The engine already lowers each model before a drawing: to DOT text, a Plotly figure, `WaveDiagram`, `CadMesh[]` or SVG. Levels are thus a pattern of the code now, not a new idea.
- The 9 mesh file types share one typed-array model, `CadMesh` (`src/mesh/read.ts`). The geography types share `GeoData` (`src/geojson/reader.ts`).

## The chosen structure

### 1. The node

The core has one element form, close to the unist node of the documents survey. A person or a model host can write the form with no tool.

| Field | Meaning |
|---|---|
| `type` | A namespaced kind, for example `graph:node` or `doc:heading`. |
| `id` | A unique name in the document. Optional when no element refers to the element. |
| `children` | An ordered list of elements. Order is a core concept. |
| `props` | Typed properties that the vocabulary of `type` defines and checks. |
| `data` | Namespaced properties of other vocabularies, for example layout or style. Each vocabulary checks its own keys. |
| `levels` | Other forms of the same element, for example a drawing next to the meaning. |
| `position` | The source position: start and end, each with a line, a column and an offset. A generated element has no position. |

### 2. Relations

A relation is an element of its own, with a list of ends. Each end has a reference, a role and an optional port. Thus one form holds an edge, a hyperedge, a bond, a message and a transition with many targets. A definition and its uses are a relation of kind `use`, with an optional transform on each use.

### 3. Values and units

A typed property holds a number, a text, a boolean or a quantity. A quantity is a value with a unit. Some units are fixed in the code now: millimetres for meshes, angstrom for molecules and degrees for maps. Each such unit becomes an explicit unit in the model.

### 4. Axes, arrays and tables

- An axis has a name and a length. A stream of unknown length has a symbol in place of the length.
- An axis has an optional coordinate array. A regular axis has a start and a step only.
- A time axis adds a unit, an epoch and a calendar, as in the CF conventions.
- An array has a closed data type, a shape, one axis name for each dimension, a fill value and its values.
- The values of an array are inline in the JSON text up to a limit. A larger array points to chunks of the binary section.
- A table is a set of columns that share one row axis. A column can hold text, so a DMN rule table fits.
- Value-change data, such as a VCD signal, can use a run-end form.

### 5. Vocabularies

- Each vocabulary has a namespace, a version and a definition file. The definition file is data: kinds, typed properties, closed or open slots, and simple checks.
- The header of each document lists the vocabularies that it uses and the vocabularies that a reader must know, as glTF does with its extensions.
- A reader refuses a document with a required vocabulary that the reader does not know. A reader keeps an element of an optional unknown vocabulary as opaque data, and gives a warning.
- Shared base vocabularies come first: `doc`, `graph`, `data`, `geom`, `draw` and `unit`. An input type adds a vocabulary only for words that no base vocabulary has. Rules of storage, such as the encoding of a CDF file, go into the vocabulary of that input type.
- In the first phases, the engine loads only the definition files that it ships. The engine never fetches a definition from the network.

### 6. Levels and lowering

- An element can hold several levels side by side: meaning, layout and drawing.
- Each level is valid alone. A writer that reads only the drawing level does not need the meaning level.
- A lowering converts elements of one vocabulary into elements of a lower vocabulary, for example `graph` into `draw`. A partial lowering keeps each element that has no conversion and gives a warning.
- A lowered element keeps a link to its source element and each source position.
- A source that the engine does not parse enters at the lowest level. For example, `tikz` enters as a drawing from the SVG of the TeX stage, with the TeX text as opaque content.

### 7. Opaque content and embedded sources

- An opaque element holds content that the engine does not parse: a media type or an input type, and the text or a binary chunk.
- An opaque field holds a short expression that the engine does not evaluate: a language name and the text. DMN, SCXML, CMMN and Modelica need this form.
- An element can hold a document of another vocabulary. A Markdown document can thus hold a graph, a plot or a formula.

### 8. Derived values, request options and losses

- The model marks each value that the engine computes, such as a bound, a count or a sampled wave. The lossless return of R3 then can tell source content from a result.
- The options of the request, such as a projection or a time window, go into a separate `request` part. The content holds only content of the source.
- Each loss is a typed record in the model: a code, the detail, the path of the element and a count. The free text of the `warnings` list comes from these records.

### 9. The two forms

- **The text form** is one JSON document. A person or a model host can read and write the text form.
- **The container form** is one file with a header, the JSON text and one binary section, as GLB is. A chunk reference holds an offset and a length only, never a path or a URL.
- The array survey gives 13 checks for each chunk before a stage runs. The checks cover the bounds, an element count that cannot overflow, alignment, overlap, an exact decoded length and a checksum. The design takes these checks as its base.

### 10. Validation and versions

- A check is declarative only: types, counts, closed lists, ranges, and closed or open slots. A check that needs code stays in the engine, and the definition names the check.
- The core has a strict check. An optional vocabulary has a loose check with warnings.
- The validation report is data in the same model.
- The core has a version and a minimum version, as glTF does. Each vocabulary has a version of its own.
- A reader refuses a core version or a required vocabulary version that it does not know.

## A small example of the text form

The example is a sketch for the review. The design names the final fields.

```json
{
  "scieng": { "version": "0.1", "minVersion": "0.1" },
  "vocabularies": { "used": ["graph@1", "draw@1"], "required": ["graph@1"] },
  "source": { "type": "dot", "bytes": 52 },
  "root": {
    "type": "graph:graph",
    "props": { "directed": true },
    "children": [
      { "type": "graph:node", "id": "a", "props": { "label": "A" },
        "position": { "start": { "line": 1, "column": 11, "offset": 10 }, "end": { "line": 1, "column": 12, "offset": 11 } } },
      { "type": "graph:node", "id": "b", "props": { "label": "B" } },
      { "type": "graph:edge", "props": { "ends": [{ "ref": "a", "role": "tail" }, { "ref": "b", "role": "head" }] } }
    ]
  },
  "losses": []
}
```

## Rejected options

| Option | Reason |
|---|---|
| Keep 13 schemas and add more | The schemas already use different names for one concept. Each new type adds one more schema. |
| Take RDF and JSON-LD as the model | The core holds only triples. Order, lists, relations with many ends and binary data need patterns. JSON-LD fetches remote contexts, which breaks the network rule of the engine. |
| Take the Pandoc AST as the model | The kinds are fixed, and the model holds documents only. The manual of Pandoc says that the model is less expressive than many formats. |
| Take netCDF, HDF5 or Zarr as the model | These models hold arrays well, but they have no graph and no document structure. |
| Take STEP and EXPRESS as the model | The standard has about 700 parts. The checks can be any procedure. The texts are for sale. |
| Take USD composition | One value can come from many layers. A reader and a model host cannot easily predict a value. The model takes schemas as data from USD, but not composition. |
| Take MLIR SSA values | The input types of the engine have no control flow. The model takes dialects and lowering from MLIR, but not SSA values. |
| A directory of files for arrays | A path can escape its folder. One file with offsets has no paths. |
| Procedural checks in definitions | A procedure in an input is not safe. |

## The two open points

- **Who writes the model:** the owner decided on 2026-12-17. People, model hosts and tools write the model. Thus the text form must stay readable, and the container form holds large arrays.
- **A specification apart from the engine:** the owner decided on 2026-12-17. A separate specification does not come before phase P6. The design file of the engine holds the model. A separate specification can come after P6, when the model is stable.

## Open risks

| Risk | Mitigation |
|---|---|
| The definition language grows into a second programming language. | A small JSON definition form with declarative checks only. |
| Too many vocabularies, with no shared words. | Base vocabularies first. A new vocabulary only for words that no base vocabulary has. |
| The versions of vocabularies drift. | A version for each vocabulary, an upgrade step for each version, and a refusal of an unknown major version. |
| The text form becomes slow for large content. | The container form for arrays, and limits from the configuration. |
| A lowering loses meaning. | The higher level stays next to the lower level. |
| Some facts of the surveys are not checked. | Each such fact is marked in its survey. The design checks each fact that it uses against a primary source. |
| The texts of GQL, STEP, PRC and PDF/E are for sale. | The model takes ideas only and copies no text. |
| The checksum algorithm is open: SHA-256 or CRC32C. | The design chooses. SHA-256 detects more, and CRC32C is faster. |

## Findings for the engine now

The research found these points in the code. Each point is independent of the model.

- The comment at the top of `src/structure/types.ts` says "twelve schemas". The code has 13.
- The `gpx` reader drops the time and the elevation of each point and gives no warning (`src/geojson/gpx.ts`). The design leaves the elevation out of the `json` output by intent, but names no warning. The `wkt` reader gives a warning when it drops an extra ordinate.
- Three schemas hold request options in the content: `map.projection`, `graph.diagram` and `waveform.window`.

## Changes from the fit check

The fit check ([`fit-check.md`](fit-check.md)) tested the core against the 13 current schemas. The check used 177 real outputs of the engine from 27 input types. Each output passed the strict check, the lossless return and the walk that finds content with no typed place. The core held each schema only with 13 changes. The owner accepted the 13 changes on 2026-12-17, each with the note of the lead.

| No. | Change | Kind | Recommendation of the lead |
|---|---|---|---|
| 1 | `ends` becomes a field of each relation kind. Each end can have properties. | Core | Accept. Also permit a typed reference value in a property, for example a trace that names its axes. The validator checks that each reference names an element. |
| 2 | `id` is a handle of the document. The identifier of the source is a property `key`. | Core | Accept. |
| 3 | An array form with no values, for data that the engine does not read. | Core | Accept. The same form serves a lazy read of the container form. |
| 4 | A field `derived` on the node lists the derived properties. A whole element can be derived. | Core | Accept, with `derived: true` for a whole element. |
| 5 | An array has an optional unit. | Core | Accept. |
| 6 | An inline 64-bit whole number is a decimal text. `NaN`, `Infinity` and `-Infinity` are texts. | Rule | Accept. |
| 7 | An array has an optional validity mask. The closed list of data types has `string` and `bool`. | Core | Accept. |
| 8 | In a position, only the start line is necessary. | Core | Accept. |
| 9 | An axis is in scope in the subtree of its parent. A small vector can use a local dimension name. Axes and tables are core forms with core checks. | Core | Accept. |
| 10 | The request part holds each option that changes the content. | Rule | Accept. This change needs the engine to write three options that it does not write now: `decision` of DMN, `signals` of VCD and `root` of SysML. |
| 11 | An open slot declares the type of its values. | Rule | Accept. A reader keeps the value type of GraphML and GEXF when the source gives one. |
| 12 | `chart` becomes a base vocabulary: figure, axis and trace. | Rule | Accept. Five input types use the words. |
| 13 | The `unit` vocabulary defines units with a factor. A unit or a frame can apply to a whole subtree. | Core | Accept. The frame also holds the FRM concept of the concept matrix. |

No current schema holds some parts of the core, so the check did not test them:

- levels and lowering;
- the container form and its chunk checks;
- loss records, embedded sources, and definition with use.

Phase P1 must test each one with the prototype on the varied set.

## Next step

The owner accepted this record. The fit check passed with 13 changes, and the owner accepted each change. Phase P1 starts with the design of the core in the design file, in its own commit.

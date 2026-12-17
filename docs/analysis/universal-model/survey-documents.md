# Survey: documents, scenes and compilers

**Phase:** R0 research, issue [#269](https://github.com/danielsimonjr/sciengjs/issues/269). **Specification:** [`../../superpowers/specs/2026-12-17-universal-model-research.md`](../../superpowers/specs/2026-12-17-universal-model-research.md).

**Status:** research. The survey studies each item for lessons. The survey does not adopt an item as the model.

## Scope and method

The survey covers five items: the Pandoc AST, unist and its family, OpenUSD, glTF 2.0 and MLIR. Two short notes add JATS and the Jupyter notebook format.

The method has three rules:

- Each fact about an item names its source. The list of sources is at the end of the file.
- A fact that comes from memory has the mark "(from memory, not checked)".
- Some facts come from a local run of `pandoc` 3.1.3 on the research machine. The text names each such fact as "local run".

The survey uses these words:

- **Core:** the part of a model that each document uses.
- **Vocabulary:** a set of words of one domain, with a namespace.
- **Lowering:** a change of an element to an element of a lower level, for example from meaning to drawing.

## 1. The Pandoc AST

### Description

Pandoc converts documents between many markup formats. Each reader writes one tree, and each writer reads the same tree. The package `pandoc-types` defines the tree [P1]. The survey reads version 1.24 of `pandoc-types` [P1].

### Trees, layers and levels

- The root holds `meta` and a list of `blocks` [P1].
- `Block` has 14 constructors: `Plain`, `Para`, `LineBlock`, `CodeBlock`, `RawBlock`, `BlockQuote`, `OrderedList`, `BulletList`, `DefinitionList`, `Header`, `HorizontalRule`, `Table`, `Figure` and `Div` [P1].
- `Inline` has 20 constructors, for example `Str`, `Emph`, `Math`, `RawInline`, `Link`, `Image`, `Note` and `Span` [P1].
- `Attr` is a triple: an identifier, a list of classes and a list of key-value pairs [P1]. Most containers carry an `Attr`.
- `RawBlock` and `RawInline` each hold a `Format` and a text [P1]. The writer of that format copies the text. Other writers drop it.
- `Math` holds TeX text, not a formula tree. The source comment says "TeX math (literal)" [P1].
- `Image` holds a target, which is a pair of a URL and a title [P1]. The image bytes stay out of the tree.
- The tree has one level only: the structure of the document. Layout and drawing are the work of each writer.

### Extension

- Pandoc has no namespace for new node kinds. A new kind goes into a `Div` or a `Span` with a class and attributes [P1].
- Filters change the tree between the reader and the writer. A JSON filter reads the tree on standard input and writes it on standard output [P2]. A JSON filter can use any language [P2].
- Lua filters run inside pandoc and are "usually faster than JSON filters" [P2].

### Versions

- The JSON form has the key `pandoc-api-version`, for example `[1,23,1]` (local run).
- The decoder refuses a document with no version. The decoder also refuses a document with a different major and minor version [P3]. One exception lets version 1.24 read 1.23 [P3].
- The version is the version of the Haskell package, not of a separate specification [P3].

### Validation

- The only check is the JSON decoder of the Haskell types [P3]. No JSON Schema is part of the package (from memory, not checked).

### Arrays and large data

- The tree has no typed array. Images and other media stay outside the tree as URLs [P1].

### Streams

- The JSON form is one object. A reader must parse the whole object before a filter runs [P2].

### Provenance

- The extension `sourcepos` adds positions for `commonmark` and `djot` sources [P4].
- The positions go into the key-value list of `Attr` as `data-pos`, for example `"1:3-1:5"` (local run). A `Span` wraps the inline text to carry the position (local run).
- Other readers add no position [P4].

### Ease of use

- The JSON form is compact but hard to read. Each node is an object with a tag `t` and positional content `c` (local run). Positional arrays need the type definitions to make sense.
- A model host can write simple trees, but tables are deep and positional [P1].

### Stated limits

The manual of pandoc states the limits of the model [P4]:

- The model "is less expressive than many of the formats it converts between".
- "Complex tables may not fit into pandoc's simple document model."
- "Conversions from formats more expressive than pandoc's Markdown can be expected to be lossy."

### Tools

- `pandoc` reads about 40 or more formats and writes more (from memory, not checked). Filters exist in many languages [P2].

### Licence

- `pandoc-types` uses the BSD 3-clause licence [P5].
- `pandoc` uses the GPL, version 2 or later, with some exceptions [P6]. The engine must not copy code from `pandoc`. The engine can use the ideas.

## 2. unist and its family

### Description

unist is a specification for syntax trees, with a set of JavaScript tools [U1]. The family has mdast for Markdown, hast for HTML, xast for XML and nlcst for natural language [U1]. The unified processor uses these trees [U2].

### Trees, layers and levels

- A `Node` has a `type`, an optional `data` and an optional `position` [U1].
- A `Parent` adds `children`. A `Literal` adds a `value` of any type [U1].
- The specification "can express both abstract and concrete syntax trees" [U1].
- Each family member is one tree of one syntax. A conversion between members, for example from mdast to hast, is a separate tool. The levels are separate trees, not levels of one element.

### Extension

- A family member is a vocabulary of `type` values on the same small core. The core does not change for a new member [U1].
- `data` is a reserved field. unist and its family "will never define" `data`, so tools can use it [U1].
- unified has three phases: parse, run and stringify [U2]. Plugins add parsers, transformers and compilers [U2]. Presets group plugins and settings [U2].

### Versions

- A unist tree has no version field. The `Node` interface has only `type`, `data` and `position` [U1]. The version is in the npm package of each tool (from memory, not checked).

### Validation

- The specification gives TypeScript-style interfaces [U1]. A runtime check exists in a separate package, `unist-util-assert` (from memory, not checked).

### Arrays and large data

- No typed array. A `Literal` value can be any value, but no binary form exists [U1].

### Streams

- No stream form. The processor works on the whole tree [U2].

### Provenance

- A `Position` has `start` and `end`. A `Point` has `line` and `column` from 1 and `offset` from 0 [U1].
- The end point is the first character after the region. A character is one UTF-16 code unit [U1].
- "A generated node must not have a position" [U1]. This rule keeps a true difference between parsed and generated nodes.
- unified keeps messages on a `vfile`, with the position of each message [U1] [U2].

### Ease of use

- Very easy. A node is a plain JSON object with a `type`. A person or a model host can read and write a node with no special tool.

### Tools

- remark, rehype and retext use the trees [U1]. Many utilities exist for each step (from memory, not checked).

### Licence

- The unist specification uses CC-BY-4.0 [U1]. unified uses the MIT licence [U2].

## 3. OpenUSD

### Description

OpenUSD (Universal Scene Description) describes 3D scenes. Many layers compose into one stage. The Alliance for OpenUSD announced the Core Specification 1.0 in December 2025 [O5].

### Trees, layers and levels

- A prim is "the primary container object in USD" [O1]. Prims make a tree. A path names a location in the namespace [O1].
- Attributes hold values. An attribute can have a default value and time samples [O1]. Time is part of each attribute, not a special node.
- A relationship holds paths to other objects [O1].
- A layer is "the atomic persistent container of scene description" [O1]. A spec in a layer is an uncomposed prim [O1].
- Composition arcs join layers and prims: sublayers, inherits, variant sets, relocates, references, payloads and specializes [O1]. The strength order is LIVERPS [O1].
- Each authored value is an opinion. Value resolution picks the strongest opinion [O1].
- A payload is a reference that the reader can load later or unload [O1].

### Extension

- A schema defines a prim type or adds properties. An IsA schema gives the role of a prim. An API schema is a "has a" schema [O1].
- An API schema can be single-apply or multiple-apply. A multiple-apply schema uses an instance name in each property name [O2].
- Schemas are data. A file `schema.usda` defines the schemas of a library [O2].
- A codeless schema needs no compiled code. The tool writes only `generatedSchema.usda` and `plugInfo.json`, so users need not compile USD again [O2].
- At run time, the schema registry publishes each schema definition. The registry is introspectable [O2]. The registry gives fallback values to properties with no authored value [O2].
- File format plugins teach USD to read other formats, for example Alembic [O3].

### Versions

- Schemas can carry a version. "The newest version of a versioned schema is the strongest" in the order of auto-applied schemas [O2].
- The full rule for the version of a document is not known to this survey.

### Validation

- The schema registry defines the expected properties and their types [O2].
- A checker tool `usdchecker` exists (from memory, not checked).

### Arrays and large data

- Attributes hold typed arrays, for example point arrays (from memory, not checked).
- The binary form `usdc` is "Crate", a random-access binary format [O3]. The text form `usda` is UTF-8 text [O3].
- Crate converts to and from text with no loss [O1].
- A payload defers the load of a large part of a scene [O1].

### Streams

- Random access in Crate lets a reader read a part of a file [O3]. Value clips split time samples into many files (from memory, not checked).

### Provenance

- Each opinion comes from one layer. The layer stack tells which layer gave the value (from memory, not checked).
- No position in a foreign source is part of the core (from memory, not checked).

### Ease of use

- The text form is readable. Composition is hard to understand, because one value can come from many layers.
- A model host can write a simple `usda` file. A model host cannot easily predict a composed value.

### Tools

- The reference implementation gives C++ and Python libraries and tools such as `usdcat` [O3].

### Licence

- OpenUSD uses the Tomorrow Open Source Technology License 1.0. This licence is the Apache License 2.0 with a different Section 6 on trademarks [O4].
- The licence of the AOUSD Core Specification text is not known to this survey.

## 4. glTF 2.0

### Description

glTF is the Khronos format for 3D assets that a client loads at run time [G1]. A JSON part describes the scene. Binary buffers hold the data.

### Trees, layers and levels

- Nodes make "a set of disjoint strict trees". The hierarchy must not contain cycles [G1].
- Objects refer to each other by index in top-level arrays, for example `nodes`, `meshes` and `accessors` [G1].
- The model has one level: the data that a renderer needs. Meaning of a part comes only from names and `extras`.

### Extension

- Each object can have an `extensions` property [G1].
- Each extension that an asset uses must be in `extensionsUsed`. Each extension that a client needs to load or render the asset must be in `extensionsRequired` [G1].
- A client can ignore an extension of `extensionsUsed` that is not in `extensionsRequired`. Thus an asset degrades in a known way.
- Extension names have a prefix. `KHR` is the reserved prefix of Khronos. `EXT` is for multi-vendor extensions. Other prefixes are for one vendor [G2].
- A public registry lists ratified, multi-vendor and vendor extensions [G2].
- Each object can also have `extras` for application data, with no defined type [G1].
- An extension can define the source of the elements of an accessor [G1]. `EXT_meshopt_compression` is an example in the registry [G2].

### Versions

- The `asset` object must have a `version`. An optional `minVersion` gives the minimum version that a client must support [G1].
- A minor version must be backward and forward compatible. A minor version must not remove a feature [G1].
- The GLB header has its own container version, apart from the glTF version [G1].

### Validation

- The specification gives JSON Schema files, draft 2020-12 [G3].
- The Khronos glTF-Validator checks an asset and writes a JSON report of each issue [G4].
- The specification uses BCP 14 words (MUST, SHOULD, MAY) for each rule [G1].

### Arrays and large data

- A buffer is a block of bytes. A buffer view is a byte range in a buffer. An accessor gives a typed sequence of elements [G1].
- Buffers and buffer views "do not contain type information". The accessor gives `count`, `type` and `componentType` [G1].
- Component types are 8, 16 and 32-bit integers and 32-bit floats. All multi-byte types are little-endian [G1].
- A sparse accessor replaces some elements of a base accessor [G1].
- Accessors for vertex positions and animation inputs must give `min` and `max` [G1].
- A buffer should not be larger than 2^53-1 bytes, because some JSON parsers cannot read a larger `byteLength` [G1].

### Streams

- GLB has a 12-byte header and then chunks. The first chunk is JSON. The next chunk can be the binary buffer [G1].
- A reader can parse the JSON chunk first and then read only the buffer views that it needs.

### Provenance

- No position in a source file is part of the format. `extras` can hold such data.

### Ease of use

- The JSON part is easy to read. The index references are hard to follow for a person.
- A model host can write the JSON part, but cannot write the binary data as text. Base64 data URIs exist for small buffers (from memory, not checked).

### Tools

- Many engines and libraries read and write glTF. The validator is free (from memory, not checked).

### Licence

- Khronos gives a conditional copyright licence to use and copy the unmodified specification [G1].
- Khronos posts the AsciiDoc source of the specification under CC-BY 4.0 for feedback and remixing [G1].
- The engine already reads GLB. The engine can use the ideas of the format with no new dependency.

## 5. MLIR

### Description

MLIR is a compiler framework in the LLVM project. One IR holds many dialects at the same time [M1].

### Trees, layers and levels

- Operations are nodes. Values are edges. Each value comes from one operation or one block argument [M1].
- Operations are in blocks. Blocks are in regions. An operation can contain regions [M1]. Thus the IR is a tree of regions with a graph of values.
- The containing operation defines the meaning of its regions. MLIR has SSACFG regions and graph regions [M1].
- An operation has a unique name, operands, results, properties, a dictionary of attributes, successors and regions [M1].
- Many dialects "co-exist together within one module" [M1]. A document can hold high-level and low-level operations at the same time.

### Extension

- A dialect defines new operations, attributes and types. Each dialect has a namespace, for example `affine` [M1].
- Attributes are inherent or discardable. An inherent attribute belongs to the operation. A discardable attribute has a dialect prefix, and that dialect checks it [M1].
- IRDL defines a dialect as an MLIR program [M2]. Thus a dialect definition is data, as in USD.
- Traits and interfaces describe the semantics of an operation in general terms. Passes then work on unknown operations [M1].
- The tool `mlir-opt` refuses an unregistered dialect by default. The option `allow-unregistered-dialect` changes that default [M3].

### Lowering

- The dialect conversion framework changes illegal operations into operations of a target [M4].
- A partial conversion legalizes as many operations as it can. Operations with no known conversion stay unconverted [M4].
- A full conversion succeeds only if each operation becomes legal [M4].
- The phrase "progressive lowering" comes from the MLIR paper (from memory, not checked).

### Versions

- The bytecode form "is versioned and stable" [M5].
- A dialect can encode its own version. A dialect can upgrade old IR after the parse with `upgradeFromVersion` [M5].
- The format keeps compatibility only "when nothing in a dialect changes" [M5].
- Versioning works only for the bytecode form, not for the text form [M1].

### Validation

- Traits often describe verification constraints [M1].
- A dialect can refuse a bytecode version that loses information, with `verifyVersion` [M5].

### Arrays and large data

- A builtin type describes shaped data, for example `tensor<100x?xf32>` [M1].
- `dense_resource` attributes refer to a resource blob by a handle. The text form puts the blobs in a separate `dialect_resources` section at the end [M6].
- The bytecode form has a resource section and a resource offset section [M5].

### Streams

- The bytecode has sections. Each section has a length, so a reader can skip a section. Sections help "lazy-loading" [M5].

### Provenance

- Each operation has a location. The builtin dialect gives `FileLineColRange`, `CallSiteLoc`, `FusedLoc`, `NameLoc`, `OpaqueLoc` and `UnknownLoc` [M7].
- `FusedLoc` joins many locations. Thus a lowered operation can keep the positions of each source operation.
- Diagnostics use these locations [M8].

### Ease of use

- The generic text form is regular, but hard for a person to read. Custom assembly forms are easier, but need the dialect to parse [M1].
- A model host can write simple generic forms. The SSA values and the types need care.

### Tools

- `mlir-opt` and the C++ libraries of LLVM. Python bindings exist (from memory, not checked).

### Licence

- The LLVM project uses the Apache License 2.0 with LLVM Exceptions [M9].

## 6. Short notes: JATS and Jupyter notebooks

### JATS

- JATS is NISO Z39.96-2024, also called JATS 1.4. JATS defines XML elements for journal articles [J1].
- JATS has three tag sets: Archiving and Interchange (the most permissive), Publishing and Article Authoring (the most prescriptive) [J1].
- The tag library has the element `tex-math` and the element `alternatives` [J2]. `alternatives` holds the same content in more than one form, for example MathML and TeX.
- **Lesson:** one element can hold the same content at more than one level. A reader picks the form that it can use. This pattern supports H2.

### Jupyter notebooks

- The schema of format 4 is JSON Schema draft 4. The keys `nbformat`, `nbformat_minor`, `metadata` and `cells` are required [N1].
- The schema has `unrecognized_cell` and `unrecognized_output` definitions [N1]. A reader thus keeps unknown cell kinds with no failure.
- The reference implementation uses the BSD 3-clause licence [N2].
- **Lesson:** a major and minor version pair, plus a defined place for unknown kinds, keeps old readers useful.

## 7. Scores

Each cell gives a score from 0 to 3 and a short reason. 3 is strong, 2 is partial, 1 is weak and 0 is absent.

| Criterion | Pandoc AST | unist family | OpenUSD | glTF 2.0 | MLIR |
|---|---|---|---|---|---|
| Expressiveness | 2: documents only; one level | 2: any syntax tree; no relations or arrays | 3: tree, typed values, relations, time | 2: scenes, meshes, animation; no meaning level | 3: tree plus graph, many levels at once |
| Extension | 1: classes on `Div` and `Span`; no namespace | 2: new `type` values and `data`; no namespace rule | 3: schemas as data, registry, API schemas | 3: named extensions, required list, registry | 3: dialects with namespaces; IRDL |
| Versions | 2: strict version key; package-bound | 0: no version in the tree | 2: schema versions; document rule not known | 3: version, `minVersion`, minor rules | 2: bytecode only; dialect upgrades |
| Arrays and speed | 0: no arrays | 0: no arrays | 3: typed arrays, binary Crate | 3: typed accessors over byte buffers | 2: shaped types, resource blobs |
| Streams | 0: whole JSON object | 0: whole tree | 2: random access, payloads | 2: JSON chunk first, then views | 2: sections with lengths, lazy load |
| Validation | 1: decoder only | 1: interfaces; separate assert tool | 2: registry types; checker tool | 3: JSON Schema plus validator | 3: verifiers and traits per dialect |
| Ease of use | 2: compact, positional JSON | 3: plain objects with `type` | 1: composition is hard to predict | 2: readable JSON; index links | 1: SSA text needs care |
| Tools | 3: pandoc and filters in many languages | 3: large JavaScript set | 2: C++ and Python; heavy | 3: many engines; validator | 2: LLVM toolchain; heavy |
| Licence | 2: types BSD; pandoc GPL | 3: CC-BY and MIT | 2: Apache-style with trademark change | 2: spec terms of Khronos; ideas free | 3: Apache 2.0 with exceptions |

The scores compare the items for the needs of the universal model only. A low score does not mean a bad design for the own purpose of the item.

## 8. Lessons for the universal model

1. **Keep the node small and plain.** unist shows that `type`, `children`, `data` and `position` are enough for a tree [U1]. A model host can write such nodes with no tool.
2. **Give each vocabulary a namespace.** MLIR prefixes each operation, attribute and type with a dialect name [M1]. Pandoc has no namespace and must hide new kinds in `Div` and `Span` [P1].
3. **Define vocabularies as data.** USD codeless schemas [O2] and MLIR IRDL [M2] define new kinds as data. The engine can then load a vocabulary with no new code and no new core version (R4).
4. **Declare the vocabularies of a document.** glTF lists `extensionsUsed` and `extensionsRequired` [G1]. A reader knows at the start if it can read the document. A reader can ignore an optional vocabulary and warn (R2).
5. **Split attributes into inherent and discardable.** MLIR lets other dialects attach prefixed attributes, and each dialect checks its own [M1]. The universal model can use the same rule for layout and style data on a meaning element.
6. **Keep arrays as typed views over bytes.** glTF separates buffers, byte views and typed accessors [G1]. MLIR keeps blobs in a separate resource section, also in text form [M6]. Both patterns satisfy R7 and H4.
7. **Put time on values and axes, not in special nodes.** USD time samples sit on each attribute [O1]. glTF animation inputs are accessors of times [G1]. Both support H3 and R6.
8. **Version the core and each vocabulary separately.** MLIR versions each dialect in the bytecode and upgrades old IR [M5]. glTF uses `version` and `minVersion` [G1]. Pandoc refuses each other minor version, which is strict but fragile [P3].
9. **Keep a defined place for unknown content.** Pandoc `RawBlock` [P1], notebook `unrecognized_cell` [N1] and JATS `alternatives` [J2] each keep content that a reader cannot parse.
10. **Keep provenance in the core.** unist forbids a position on a generated node [U1]. MLIR `FusedLoc` keeps many source positions after a lowering [M7]. Pandoc adds positions only for two readers, inside attributes [P4].
11. **Give a text form and a binary form of the same model.** USD has `usda` and `usdc` with no loss between them [O1] [O3]. MLIR has text and bytecode [M5]. glTF has JSON and GLB [G1].
12. **Avoid composition of opinions in the core.** USD layers and LIVERPS give great power [O1]. But a reader and a model host cannot easily predict a resolved value. The universal model needs no such power for the input types of the engine.

## 9. The hypotheses and the requirement R8

### H1: a small core and vocabularies

The group supports H1 strongly.

- unist proves that a small core with many vocabularies works for documents [U1].
- MLIR proves that one core can hold many dialects in one document [M1].
- USD proves that vocabularies can be data, loaded at run time [O2].
- Pandoc shows the cost of the other choice: a fixed set of kinds, and lossy conversion from richer formats [P4].

H1 needs three additions from the group: a namespace rule, a list of the vocabularies in each document, and a version for each vocabulary.

### H2: levels with lowering

The group supports H2, with one change.

- MLIR is the clearest model of levels. High-level and low-level dialects live in one module, and conversion lowers one into the other [M1] [M4].
- A partial conversion leaves unknown operations as they are [M4]. Thus a model with levels can lower only the parts that a writer needs.
- JATS `alternatives` keeps two forms of one element side by side [J2]. Thus a lower level can sit next to a higher level, not replace it.
- **Proposed change:** an element keeps all its levels at the same time, not only the lowest that remains after a lowering. A writer reads the highest level that it understands. The `tikz` case enters with only the drawing level, plus the TeX text as opaque content (R9).

### R8: provenance

The group supports R8 and gives a shape for it.

- Use the unist `Position`: start and end, each with line, column and offset [U1].
- Mark generated elements. A generated element has no position, as in unist [U1].
- After a lowering, keep the source positions of each element, as MLIR `FusedLoc` does [M7].
- Store positions in a fixed core field, not in free attributes as in Pandoc (local run).

## 10. MLIR dialects with USD schemas as data

The owner asked for a model that is flexible and universal. The combination of two ideas from this group can give such a model.

### The combination

1. **Dialects for vocabularies.** Each domain has a vocabulary with a namespace: for example `doc`, `graph`, `array`, `geom`, `draw`. Elements of many vocabularies live in one document, as dialects in one MLIR module [M1].
2. **Schemas as data.** Each vocabulary has a definition file. The file lists the element kinds, their typed properties, their fallback values and their checks. The engine loads the file into a registry, as USD loads `generatedSchema.usda` [O2] and as IRDL defines a dialect [M2].
3. **Applied schemas for cross-cutting data.** A layout or style vocabulary adds properties to an element of another vocabulary. A USD API schema does the same [O1] [O2]. The prefix tells which vocabulary checks the properties, as MLIR discardable attributes do [M1].
4. **Lowering as conversions between vocabularies.** A lowering maps `graph` elements to `draw` elements. A partial lowering keeps each element that has no conversion and gives a warning [M4]. The lowered elements keep a link to their source element and its position [M7].
5. **One model, two forms.** A JSON text form for people and model hosts. A binary form for arrays, with typed views over byte chunks as in glTF [G1].

### Why the combination is flexible

- A new input type adds a definition file, not a new core (R4).
- The registry checks each element against its definition before a stage runs (R10).
- Each writer picks the level that it can use. A writer for SVG reads `draw`. A writer for `json` reads the meaning level.
- An unknown vocabulary does not stop a reader. The reader keeps the elements as opaque data and warns (R2, R9).

### Risks

| Risk | Cause | Mitigation |
|---|---|---|
| Too much power | USD composition lets one value come from many layers [O1]. Readers and model hosts cannot easily predict a value. | Take schemas as data from USD, but not layers or composition arcs. One document holds each value once. |
| A schema language becomes a second language | IRDL and `schema.usda` are full languages [M2] [O2]. The engine must parse and check them. | Use a small JSON definition form, checked by a fixed schema of the core. Limit the checks to types, counts, enumerations and ranges. |
| Code in definitions | A check that needs code cannot be data. USD codeless schemas "cannot support schemas that require custom code" [O2]. | Keep complex checks in TypeScript in the engine. Mark each such check in the definition by name only. |
| Version drift of vocabularies | MLIR bytecode keeps compatibility only when a dialect does not change [M5]. | Give each vocabulary its own version, and an upgrade function for each version step. Refuse an unknown major version (R11). |
| Too many vocabularies | Each input type can make its own vocabulary. The hub then holds 46 islands with no shared words. | Require shared vocabularies first (`doc`, `graph`, `array`, `geom`, `draw`). An input type adds a vocabulary only for words that no shared vocabulary has. |
| Lowering loses meaning | A lowered drawing cannot return to the graph. | Keep the higher level next to the lower level in the same element, as JATS `alternatives` does [J2]. |
| Untrusted definitions | A definition file is an input. A large or deep definition can harm the engine. | Load only definitions that ship with the engine in the first phases. Apply the R10 limits to each definition. |
| Ease of use falls | MLIR text and USD composition are hard for people [M1] [O1]. | Keep the JSON form close to unist: plain objects with `type`, `children`, `data` and `position` [U1]. |

### Recommendation for the decision record

Take the small node of unist and the namespaces and lowering of MLIR. Take the schemas as data and applied schemas of USD. Take the binary arrays and extension lists of glTF. Do not take the composition arcs of USD. Do not take the SSA values of MLIR, because the input types of the engine have no control flow.

## Sources

| Key | Source |
|---|---|
| P1 | `pandoc-types` 1.24, module `Text.Pandoc.Definition`: https://hackage.haskell.org/package/pandoc-types-1.24/docs/Text-Pandoc-Definition.html and source https://github.com/jgm/pandoc-types/blob/master/src/Text/Pandoc/Definition.hs |
| P2 | Pandoc filters: https://pandoc.org/filters.html |
| P3 | `FromJSON Pandoc` and `versionError` in `Text/Pandoc/Definition.hs`: https://github.com/jgm/pandoc-types/blob/master/src/Text/Pandoc/Definition.hs |
| P4 | Pandoc user manual, introduction and the extensions `raw_attribute`, `raw_tex` and `sourcepos`: https://pandoc.org/MANUAL.html |
| P5 | `pandoc-types` licence: https://github.com/jgm/pandoc-types/blob/master/LICENSE |
| P6 | Pandoc copyright file: https://github.com/jgm/pandoc/blob/main/COPYRIGHT |
| U1 | unist specification: https://github.com/syntax-tree/unist |
| U2 | unified: https://github.com/unifiedjs/unified |
| O1 | OpenUSD glossary: https://openusd.org/release/glossary.html |
| O2 | OpenUSD, generating new schema classes: https://openusd.org/release/api/_usd__page__generating_schemas.html |
| O3 | OpenUSD FAQ: https://openusd.org/release/usdfaq.html |
| O4 | OpenUSD licence: https://github.com/PixarAnimationStudios/OpenUSD/blob/release/LICENSE.txt |
| O5 | Linux Foundation press release on the AOUSD Core Specification 1.0: https://www.linuxfoundation.org/press/alliance-for-openusd-announces-core-specification-1.0-the-universal-language-for-building-3d-worlds |
| G1 | glTF 2.0 specification, AsciiDoc source: https://github.com/KhronosGroup/glTF/blob/main/specification/2.0/Specification.adoc (published at https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) |
| G2 | glTF extension registry: https://github.com/KhronosGroup/glTF/blob/main/extensions/README.md |
| G3 | glTF JSON Schema: https://github.com/KhronosGroup/glTF/blob/main/specification/2.0/schema/glTF.schema.json |
| G4 | glTF-Validator: https://github.com/KhronosGroup/glTF-Validator |
| M1 | MLIR Language Reference: https://mlir.llvm.org/docs/LangRef/ |
| M2 | MLIR IRDL dialect: https://mlir.llvm.org/docs/Dialects/IRDL/ |
| M3 | `mlir-opt` option `allow-unregistered-dialect`, in `mlir/lib/Tools/mlir-opt/MlirOptMain.cpp`: https://github.com/llvm/llvm-project |
| M4 | MLIR dialect conversion: https://mlir.llvm.org/docs/DialectConversion/ |
| M5 | MLIR bytecode format: https://mlir.llvm.org/docs/BytecodeFormat/ |
| M6 | `DenseResourceElementsAttr` in `mlir/include/mlir/IR/BuiltinAttributes.td`: https://github.com/llvm/llvm-project |
| M7 | Builtin location attributes in `mlir/include/mlir/IR/BuiltinLocationAttributes.td`: https://github.com/llvm/llvm-project |
| M8 | MLIR diagnostics: https://mlir.llvm.org/docs/Diagnostics/ |
| M9 | LLVM licence: https://github.com/llvm/llvm-project/blob/main/LICENSE.TXT |
| J1 | JATS home page: https://jats.nlm.nih.gov/ |
| J2 | JATS Publishing tag library 1.4, element `tex-math`: https://jats.nlm.nih.gov/publishing/tag-library/1.4/element/tex-math.html |
| N1 | nbformat v4 JSON Schema: https://github.com/jupyter/nbformat/blob/main/nbformat/v4/nbformat.v4.schema.json |
| N2 | nbformat repository: https://github.com/jupyter/nbformat |

The research read the sources on 2026-12-17.

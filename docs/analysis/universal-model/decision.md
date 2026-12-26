# Decision record: the structure of the universal model

**Status:** The owner accepted the record on 2026-12-17. Round 10 of [#296](https://github.com/danielsimonjr/sciengjs/issues/296) meets the stop rule of Q13. The five reviews found 0 critical, 0 high, 9 medium and 7 low findings. Each review confirmed the change for I9-01. The owner accepted the defaults of Q15, Q16 and Q22. P1 waits for the owner controls of Q23 and the signature of the kill criterion. The section "History" lists each change. Phase P1 puts the core into the design file in its own commit (issue [#270](https://github.com/danielsimonjr/sciengjs/issues/270)).

**Research issue:** [#269](https://github.com/danielsimonjr/sciengjs/issues/269). **Adversarial review:** [#278](https://github.com/danielsimonjr/sciengjs/issues/278). **Specification:** [`../../superpowers/specs/2026-12-17-universal-model-research.md`](../../superpowers/specs/2026-12-17-universal-model-research.md). **Plan:** [`../../superpowers/plans/2026-12-17-universal-model-plan.md`](../../superpowers/plans/2026-12-17-universal-model-plan.md).

**Inputs:** [`concept-matrix.md`](concept-matrix.md), [`survey-graphs.md`](survey-graphs.md), [`survey-arrays.md`](survey-arrays.md), [`survey-documents.md`](survey-documents.md), [`fit-check.md`](fit-check.md) and [`challenge-register.md`](challenge-register.md). Each fact of this record comes from one of these files. The surveys mark each fact that they did not check. A theme id such as R1-03 or R2-05 names a theme of the challenge register.

## Summary

The research supports a small core with namespaced vocabularies, levels side by side, axes for order and time, and arrays in a binary section. The four research files agree on each of these points. No surveyed format can be the model as it is. Each one holds only a part of the concepts of the engine.

The fit check tested the core against 177 real outputs of the 13 original schemas. The core held each schema with 13 changes. Round 1 of the adversarial review found 109 problems in 32 themes. Round 2 found 60 new problems in 36 themes. Round 3 found 74 new problems in 35 themes. Round 4 found 65 new problems in 27 themes. Round 5 found 55 new problems in 17 themes. Round 6 found 58 new problems in 17 themes. Round 7 found 52 new problems in 16 themes. Round 8 found 41 new problems in 15 themes. Round 9 found 49 new problems in 13 themes. Round 10 found 16 problems in 12 themes. This record holds each change and each mitigation in its normal section.

| Hypothesis | Verdict | Change from the research |
|---|---|---|
| H1 A small core and vocabularies | Supported | The core holds order, identity and provenance too. Vocabularies need namespaces, a `MAJOR.MINOR` version each, and shared base vocabularies first. |
| H2 Levels with lowering | Supported with a change | Levels are an ordered list on an element. Each level is valid alone. A lowered element links to its source with the field `from`. A writer uses the lowest current level. |
| H3 Time and order as axes | Supported with a change | An order axis has no unit. A time axis is an order axis with a time scale, an epoch, and a tick or the pair form of section 6. |
| H4 Arrays out of the JSON text | Supported | A small array can stay in the text, up to a limit. One file holds a fixed header, the JSON text and one binary section, with no paths. A byte specification defines the file. |

## Evidence from the concept matrix

- No concept is in each of the 46 types. The most common concepts are identity (34 types), kind (26), attributes (25), arrays (23), containment (22), groups (21), provenance (20) and dimensions (20).
- The 13 original schemas use different field names for one concept. For example, the ends of a relation are `from` and `to` ids in `graph`, but `source` and `target` list positions in `decision`. One core removes this difference.
- The code shows 11 concepts outside H1 to H4:
  - provenance; units and frames; tables; definition and use;
  - relations with more than two ends or with ports;
  - expressions that the engine does not evaluate; embedded sources of other types;
  - derived values; request options in the content; storage encoding; loss records.
- The engine already lowers each model before a drawing: to DOT text, a Plotly figure, `WaveDiagram`, `CadMesh[]` or SVG. Levels are thus a pattern of the code now, not a new idea.
- The 9 mesh file types share one typed-array model, `CadMesh` (`src/mesh/read.ts`). The geography types share `GeoData` (`src/geojson/reader.ts`).

## The chosen structure

### 1. The document and its header

A document of the text form is one JSON object with these top-level fields.

| Field | Meaning |
|---|---|
| `scieng` | The core version: `version`, `minVersion` and an optional `mustUnderstand` list. See section 9. |
| `vocabularies` | A map from a local prefix to `{id, version, minVersion, required}`. See section 8. |
| `source` | The input type and the byte count of the source, when the document comes from a source. The type is open text (section 16, R7-12). The root holds no source text. |
| `positionEncoding` | The unit of each column and offset: `utf16` (the default), `utf8` or `bytes`. See section 14. |
| `root` | The root element. The root is never an embed (section 11). |
| `losses` | The loss records of the stages `read` and `lower`. See section 14. |
| `request` | A record of the options of the render that made the document. See section 13. |

The header also holds reserved fields (section 18). A reader finds each top-level field with an own-property lookup (section 3). An unknown top-level field follows the version rule of section 9.

### 2. The element

The core has one element form, close to the unist node of the documents survey. A person or a model host can write the form with no tool.

| Field | Meaning |
|---|---|
| `type` | A namespaced kind, for example `graph:node` or `doc:heading`. The prefix is a key of `vocabularies`, or `core`. |
| `id` | A handle of the element in its id scope. Optional when no field names the element (section 10, R7-07). See section 3. |
| `key` | The identifier of the element in the source, for example the node name of a DOT file. Optional. |
| `children` | An ordered list of elements. Order is a core concept. |
| `props` | Typed properties that the vocabulary of `type` defines and checks. |
| `data` | Namespaced properties of other vocabularies, for example style. Each vocabulary checks its own keys. A layout is a level, never `data`. |
| `ends` | The ends of a relation. Only a relation kind has `ends`. See section 4. |
| `levels` | Other forms of the same element, as an ordered list. See section 10. |
| `from` | On a lowered element: a list of links to its source elements. See section 10. |
| `derived` | `true` for a whole derived element, or a list of the derived names. See section 12. |
| `position` | The source position. See section 14. A generated element has no position. |

The core kinds have the prefix `core`. The prefix needs no header entry. The core kinds are `core:embed`, `core:error`, `core:opaque`, `core:use`, `core:comment`, `core:axis`, `core:table`, `core:view` and `core:unlowered`. The list is closed, as each list of kinds is. A `core:view` element has an optional `name` and an optional reference `target` to the element that its diagram shows (section 10). Some elements have more core fields: `basePoint` of a definition, `transform` and `repeat` of a `core:use` (section 4), and `at` of a `core:comment` (section 14).

The embed is the one element with header fields. A `core:embed` element has the fields of the table above and these fields:

| Field | Meaning |
|---|---|
| `source` | The input type, the byte count, and the source text or a byte range of the text of the parent embed. See section 11. |
| `scieng`, `vocabularies`, `positionEncoding` | The header of the nested scope, with the meaning of section 1. |
| `root` | The root element of the nested scope. |
| `losses`, `request` | The loss records and the request part of the nested scope. |

A writer omits an empty map and an empty list. Four lists are exceptions, because an empty list has a meaning there: `values`, `shape` and `dims` of an array, and `ends`. A CSV with no rows thus gives `values: []`, and a scalar gives `shape: []`. The rule covers the core fields. A vocabulary declares, for each list prop, whether an empty list has a meaning, and such a list stays (R3-35). The pretty form puts one element on each line, so that a diff shows one changed element as one changed line.

### 3. Names and identity

The definitions and the document maps are hostile input. A name from a document never reaches the JavaScript prototype chain (R1-02).

- The engine loads definitions into `Map` objects or null-prototype objects.
- Each lookup with a name from a document uses `Map.get` or `Object.hasOwn`. No walk copies a document map with `Object.assign` or a spread into a plain object.
- The names `__proto__`, `constructor` and `prototype` give `E_INPUT` in each name slot that a definition or the core fixes. The slots are the vocabulary prefix, the kind, a prop, a data key, a request key, the role and the level name. A written id and a written axis name are slots too. This rule is a second line of defence.
- A key and an open-slot key can hold each of the three names, because a source can hold them (R3-03). DOT and GraphML sources with such names render today with no warning. The engine keeps such a name only in a `Map` or a null-prototype object. A reader never makes an id or an axis name from it (rules 1 and 7 below).

The model keeps two kinds of names apart (R2-02). An id is a handle that the model makes. A key is the text of the source. The views read keys, so the model never refuses or merges a name that the engine accepts today.

| Name | Grammar | Reason |
|---|---|---|
| Vocabulary prefix | `^[a-z][a-z0-9]{0,31}$`, ASCII only. The prefixes `core`, `doc`, `graph`, `data`, `chart`, `geom`, `draw` and `unit` bind only to the ids of the project. | A prefix is part of each type string. ASCII stops a look-alike prefix. A fixed binding stops a document that gives `core` another meaning. |
| Version | `MAJOR.MINOR`, each part `0` or `[1-9][0-9]{0,5}` | One version has one text. `01` is refused. |
| Id and axis name | `^[A-Za-z0-9_.:#%~/-]{1,1024}$`, ASCII only | ASCII ids have no invisible character, no look-alike letter of another script, no normal form and no dependence on the Unicode version of a runtime. Two ids that look equal are thus equal. |
| Key | Any text that the source permits, at most `maxStringBytes`. A lone surrogate gives `E_INPUT`. | A Persian name with U+200C, an emoji with U+200D and the two forms of `café` stay three distinct keys, as in the source. |
| Open-slot local name | Printable, no C0, C1 or bidi control, at most 256 code points | An open-slot key becomes an attribute name in DOT, GraphML or HTML. |

Keys and open-slot names compare by code point, with no normalisation. Ids compare by byte. Each writer quotes and escapes a key with the rule of its format, and each writer has a test with hostile keys (issue #284). A character that XML forbids can stay in a key, and an XML writer replaces it and writes a loss record (section 5).

A reader makes the id of each element with one pure function (R2-03, R3-04). No global counter makes ids. The function binds readers only. On input, an id is any id of the grammar that is unique in its scope. The engine checks the grammar and the uniqueness, and never computes the id of an input document again (G4).

On a model input, the engine makes an id only for an element that it adds (R4-06). It also makes an id for an input element with no id that a new `from` link names (R5-06). The added elements are a lowered element, a placeholder and a copy of an expansion. The function gives each such id, with these steps:

- The engine first removes the ids of each level entry that it replaces from the id set. Two renders of one stale model thus give the same ids. A level that the cache rule of section 10 drops keeps its index, and the new level goes to the same index (R6-11).
- The engine makes the ids in document order, each parent before its children. A child path form starts with the final id of its parent. A parent with no id gives the id that the function makes for it to the path of its child. The function makes that id with each step of this list, the suffix included (R7-16). The parent itself gets no written id (R6-11).
- In a copy of an expansion, each element gets the path form of rule 2, never an id of rule 1. The top element of the copy has its use as the parent. A copy in a level follows the same rule, under the final id of its use (R6-11).
- The candidate id is the path form, or the form of rule 6 when the path form has more than 1,024 characters. The engine compares the candidate with each id of the scope (R6-11). A written id with `~` or of the form `h:` is an id like each other id.
- When the candidate equals an id of the scope, the engine adds `~` and a number and compares the result again. Rule 6 applies again to a result over 1,024 characters. A counter for each candidate gives 1, then 2 and so on, until the result is free. The cost stays linear.
- Each id that the engine makes thus obeys the grammar and is unique in its scope.

The root of each scope has the fixed id `#root`. A written id on a root must be `#root`, and another element with the id `#root` gives `E_INPUT`. A present key is a key, the empty key `""` too.

1. The vocabulary of the root of a scope can declare one key space. The key space is a set of kinds with keys that are unique together in the scope. For `graph`, the key space is `graph:node`. An element of the key space gets its key as its id under three conditions. The key obeys the id grammar. The key holds none of `/`, `:`, `#` and `%`. The key is not a refused name. Otherwise rule 2 applies.
2. Otherwise the id is the path form: the id of the parent, a `/` and one segment. A child of the root has no parent part.
3. A segment starts with the kind, for example `graph.edge`. A `.` replaces the `:` of the kind, and rule 4 escapes the local name. Then comes `:` and the escaped key. With no key, `#` and an index replace the `:` and the key. The index counts the earlier siblings of the same kind with no key, from 0. A later sibling with the same key gets `#1` after its segment. The next such sibling gets `#2`, and so on.
4. The escape writes each UTF-8 byte of a character outside `[A-Za-z0-9_.~-]` as `%` and two upper-case hexadecimal digits.
5. The node of the level entry at index i of `levels` is a child of the element with the entry. Its segment is `core.level#` and i. Lowered elements thus get path forms inside their level. A copy of an expansion in a level is the exception (R7-16). The copy gets the path form under its use.
6. A path form can be longer than 1,024 characters. The id is then `h:` and 32 lower-case hexadecimal digits. The digits start the SHA-256 of the UTF-8 bytes of the path form.
7. A reader makes an axis name from a source name with the same rules. The axis name is the source name under the three conditions of rule 1. Otherwise the axis name is `axis:` and the escaped name, or the form of rule 6.

An id from rule 6 is exactly `h:` and 32 digits, with no `/` and no `.`. A path form with a parent part holds a `/`. A path form with no parent part holds a `.` before its first `:` or `#`. An id from rule 1 holds no `:`, no `#` and no `/`. The root id starts with `#`, as no other form does. The forms thus never collide, and a segment never holds a `/`. For example, SysML `part def Car { part engine; }` and `part def Truck { part engine; }` give two different ids for the two `engine` usages. The design file holds these test vectors, and a second implementation of the rules gives the same ids. The vectors use the words of the test vocabulary `test` of the plan, whose key space is `test:node` (R7-05). A change of a base vocabulary thus changes no vector:

| Element | Id |
|---|---|
| `test:node` with the key `a`, a child of the root | `a` |
| `test:node` with the key `New York` | `test.node:New%20York` |
| `test:node` with the key `__proto__` | `test.node:__proto__` |
| `test:node` with the empty key, a child of the root | `test.node:` |
| The root of a scope | `#root` |
| The first `test:edge` with no key, a child of the root | `test.edge#0` |
| `test:axis` and `core:axis`, each with the key `x`, children of the element `f` | `f/test.axis:x` and `f/core.axis:x` |
| Two `test:trace` siblings with the key `x`, children of the element `t` | `t/test.trace:x` and `t/test.trace:x#1` |
| The node of the first level entry of the element `a` | `a/core.level#0` |
| The path form `test.group:` and 1,094 times `s`, 1,105 characters | `h:598b914a3568d94b2bb1988b90b5a7d3` |

The vector file of the id function also holds a case for each step of the ids on a model input (R5-06). The cases are a replaced level, a child of a suffixed parent and 1,000 copies of one element of the key space. A suffixed path form of 1,024 characters is a case too. Round 6 adds five cases (R6-11). Two cases have a written id equal to a suffixed or to a hashed candidate. The other cases are a child of a parent with no id, a copy in a drawing level and a dropped level. Round 7 adds a parent with no id whose function id equals a written id (R7-16).

Identity has these further rules (change 2, R1-13):

- A vocabulary declares whether `key` is unique, and in which scope. The validator checks the rule. When keys collide, a writer makes names from `id` and writes a loss record.
- An element with a key keeps its id when the source gets a new element. An element with no key has a positional id. A new element moves the ids of the later siblings of the same kind with no key in the same parent. For XYZ atoms the index is the identity in the source too. The register accepts this risk (R2-03).
- Ids are unique in one id scope. The document is one scope, and each embedded document is a nested scope (section 11). Ids are global over all levels of one scope.
- A merge of two documents renames the ids and writes a loss record.

### 4. Relations, references, definition and use

A relation is an element of its own with a list of `ends`. Each end has a reference, a role, an optional port and optional properties (change 1). Thus one form holds an edge, a hyperedge, a bond, a message and a transition with many targets.

An association with a meaning of its own is a relation. A reference property is only for a use: an axis, a definition or an element kind that the vocabulary names. For example, a trace names its axes with reference properties (R1-14). A unit is a code of the unit table, not a reference (section 6).

A reference has one of two forms:

- An id of the same id scope and the same level.
- An object `{up, id}`. `up` is the number of scopes to go out, from 1 to the depth of the scope of the reference. A larger `up` gives `E_INPUT` (R3-18). The form links an embedded document to an outer scope (section 11).

A reference never goes into an inner scope. A link between levels uses `from` (section 10). The field `view` of a level entry is the one other link between levels.

The definition language types each reference (R1-14):

- Each role of a relation kind has a `min` and a `max` count of ends and a set of allowed target kinds. A `chem:bond` thus has exactly 2 ends, and each end names a `chem:atom`.
- Each reference property declares its target kinds. A trace that names a node as its x axis gives `E_INPUT`.
- A reference property that names an element inside an opaque subtree gives `E_INPUT` (R2-17). The validator cannot check the kind of an element that it does not interpret.
- A relation with an end inside an opaque subtree is not rendered. The reader gives one loss record for each such relation. No writer draws an implicit node for such an end.
- The order of `ends` has a meaning when the vocabulary says so. The `chem` vocabulary gives an atom with stereo an explicit neighbour order, or keeps only the derived CIP labels.

A definition and its uses are a relation of the core kind `core:use`. A `core:use` element is one placement. The use has exactly one end, with the role `definition`. The use sits in the tree where its copies go. A use with no copy is also the form of instancing. A `core:use` is a placement that a writer can expand, such as a DXF block insert or a glTF, 3MF or USD instance (R4-07). SysML typing places no copy. A SysML usage thus names its definition with a reference prop of the `sysml` vocabulary, not with a `core:use`. Definition and use have these rules (R1-04, R2-16, R3-10, R3-18):

- The use graph has the elements of the document as nodes, over all scopes. Each element has an edge to each child and to the root of its nested scope, and each use has an edge to its definition. The use graph is acyclic. The validator checks the graph with an iterative depth-first search with three colours. A cycle gives `E_INPUT`, and the message names at most 8 ids of the cycle. A use inside its own definition is thus a cycle.
- The use depth is at most 16, the same as `MAX_DXF_DEPTH` of `src/dxf/expand.ts`.
- A use names a definition of the document. A type of a library outside the document, such as the SysML type `Real`, is a vocabulary prop, not a `core:use`.
- A vocabulary declares the kinds that can be the definition of a `core:use`. A use whose end names another kind gives `E_INPUT` (R5-09).
- A definition has an optional core field `basePoint`: the point that a use places, such as the base point of a DXF block. The expander subtracts `basePoint` first. The name differs from the field `origin` of a level entry (section 10).
- A use has an optional `transform`: an ordered list of typed steps. The steps are `translate`, `rotate` in degrees, `scale` and `matrix`. The expander applies the steps in list order, the first step first. Each step keeps the numbers of the source, so the DXF rotation `50` and the scale texts return exactly.
- A use has an optional core `repeat`: for each dimension, a count, a step and a `frame` word of the vocabulary. A count is a whole number from 1 to `maxExpansion`. A step is a finite number. The `frame` word names an engine function that places each copy (section 8). For DXF, the function does what `src/dxf/geometry.ts` does today, so the DXF MINSERT fits.
- The validator computes the instance count before any expansion, over the use graph, with saturating products. Each placed copy at each level of nesting counts 1, with repeats. For example, a use of B repeats B 10 times, and B holds a use of C with a repeat of 10. The count is 10 + 100 = 110. The count must be at most `maxExpansion`, default 500,000.
- The count and the expansion start at the drawn tree (R4-07). The level node of each level entry counts as a child here (section 3, rule 5). The use graph, the acyclic check and the count thus cover each level, a stale level too (R5-09). A vocabulary marks each kind that holds definitions, such as `dxf:block`, as a definition container. A writer never draws a definition container in place. A use inside a definition container counts once for each placement of its definition, and not at all when no use places it.
- `maxExpansion` has the number of `MAX_DXF_EXPANSION`, but another unit. The DXF stage also counts each entity, vertex and text line of a copy, as the flattened cost of the next rule. A DXF model thus meets both limits.
- A writer that must flatten the uses computes the flattened cost before it expands. The cost counts each element of each placed copy, with the cost unit of its kind (R5-09). Each vocabulary declares the cost unit of each kind. Examples are 1 for each vertex of a mesh and 1 for each text line of DXF. The budget is the limit of the target stage, for example `maxCadFacets`. When the target stage has no count limit, such as the graph stage, the budget is `maxModelElements`. Over the budget, the writer gives `E_LIMIT` that names the budget, before it expands. An expander checks the same budget while it runs.
- A writer that keeps instances, such as a glTF writer, counts each use as one instance. One glTF node with a mesh of 600,000 vertices thus passes, and `maxCadFacets` still applies to the mesh.
- An SVG writer flattens each `core:use`, with the flattened cost of the rule above. Reason: the sanitiser refuses an SVG `use` that names an element that holds a `use` (section 11).
- A prop or a data value of an element inside a definition can hold the value `{"byUse": true}`. At expansion, the value comes from the same prop or data key of the use. The use resolves its own value first, with the resolver that the vocabulary names (section 8). The DXF layer `0`, the colour BYBLOCK and BYLAYER after inheritance thus fit.
- An end can have a `path`: a list of ids, at most `maxUseDepth` long. `ref` names the target element inside its definition. `path` lists the hops from the owner of the relation to that definition, the outermost hop first (R5-07). A hop goes from a `core:use` to its definition. A hop also goes from an element to a definition that its `typing` or `inherits` relation or reference prop names. The next entry, or `ref` at the end, is inside that definition. SysML connections to usages from typing and from specialization (`:>`) thus resolve.
- The validator follows only the hops that `path` lists, and never searches a chain of `typing` or `inherits` edges. `maxUseDepth` thus bounds the work of each path. The `inherits` edges alone form no cycle. The validator checks them with a separate iterative search over the `inherits` edges only, and a cycle gives `E_INPUT` (R6-13). The instance count follows only the use edges. A `typing` edge can close a cycle, because a part can have the type of its own definition. Neither edge places a copy.
- A reference inside a definition that names an element of the same definition resolves, in each copy, to the element of the same copy (R7-16). A reference to an element outside the definition keeps its target. The expander adds to its `up` the number of scopes between the definition and the use. The vector file of the expansion order holds both cases.
- An end names a port with `port` only when the vocabulary declares the port as a name on the target kind. A port that is an element of its own is reached with `ref` and `path`. One port thus has one form.
- Readers that flatten instancing today, such as glTF and 3MF, keep their limits until they write `core:use`.

### 5. Values, numbers and equality

The value types are a closed list. The list is a number, a text, a boolean, a quantity, a reference and a `url` (section 11). The list also holds an inline array (section 7), a list of scalars of one type and a list of typed steps (section 4). A list prop of a vocabulary is a list of scalars, so the empty-list flag of section 8 applies to it (R4-26). The marker `{"byUse": true}` and an opaque field (section 11) complete the list. The compile to JSON Schema covers each one (section 8). A quantity is a value with a unit (section 6). A vocabulary prop has one type. A union of number and text is not permitted. A value with a varying type, such as a FITS card, holds an explicit dtype field.

Each number has one canonical text (change 6, R1-11, R2-14). The engine writes the canonical text. On input, the engine accepts each lexeme that the table permits and compares values.

| Data type | Text form | Reason |
|---|---|---|
| int64 | Always a JSON text that matches `^(0\|-?[1-9][0-9]{0,18})$`, with a `BigInt` range check | A JSON number above 2^53 − 1 loses digits. |
| uint64 | Always a JSON text that matches `^(0\|[1-9][0-9]{0,19})$`, with a `BigInt` range check from 0 to 2^64 − 1 | The largest value has 20 digits. |
| float64 | A finite JSON number other than zero with a sign, or one of the texts `"NaN"`, `"Infinity"`, `"-Infinity"` and `"-0"` | JSON has no non-finite number. The number −0 has only the text `"-0"`. |
| float32 | As float64. The value is `Math.fround` of the number. A value whose `Math.fround` is not finite gives `E_INPUT`. A lexeme other than zero whose `Math.fround` is zero gives `E_INPUT`. | `3.4028235e38`, the float32 maximum as NumPy prints it, is valid. `1e-46` gives `E_INPUT`. The text rule follows the table. |
| Other whole numbers | A JSON number whose value is a whole number in the range of the data type | The range fits in a JSON number. |

The scanner of section 17 checks each number lexeme before `JSON.parse`:

- A lexeme with a value of −0, such as `-0`, `-0.0` or `-1e-400`, gives `E_INPUT`. The text form of −0 is `"-0"` only.
- A lexeme that is not zero but gives zero, such as `1e-400`, gives `E_INPUT`.
- A lexeme that gives a value that is not finite, such as `1e400`, gives `E_INPUT`.

The engine writes each number with the `Number.prototype.toString` text of ECMAScript, which RFC 8785 (JCS) uses too. A float32 value v gets one canonical text (R3-21, R4-25). The text is `String(Number(v.toPrecision(p)))` for the smallest p from 1 to 9 whose `Math.fround` is v. A float32 `0.1` thus stays `0.1`, not `0.10000000149011612`. The rule, not the length, defines the text. For 2^−96, 2^87 and 2^90 and their negatives, a shorter text also gives v, and the design file lists these six values as test vectors. The engine computes JCS on these canonical texts. The pretty form and JCS thus share each number text and each string text. They differ only in white space and key order.

Some core fields of a chunk reference, a column, a position or a loss record hold a count, a length or a byte offset. Each such field is a JSON number with a whole value from 0 to 2^53 − 1. Examples are a chunk `offset`, `length` and `decodedLength`, a `byteStride`, a loss `count` and a position `offset`. The array fields `scale` and `offset` of section 7 are not such fields (R4-09). The int64 and uint64 text rule applies only to values of an array or a prop with such a data type (R3-05).

The non-finite texts apply to each numeric place: a prop, a quantity and an array. The P1 design commit amends the non-finite rules of the engine design for the model. The rules are in "The thirteen schemas" and "Limits and safety of the output" of the section "Structure output". `fill` has the type of its `dtype`. A lone surrogate in any text gives `E_INPUT`. A character that XML forbids stays in the model, and an XML writer replaces it and writes a loss record.

The design defines `equal(a, b)` and a canonical text. `equal` compares values after the conversion of the data type with `Object.is`, so `NaN` equals `NaN` and −0 differs from 0. `equal` compares keys by code point, and ignores white space and key order. Two derived numbers a and b are equal when |a − b| ≤ 2^−40 × max(|a|, |b|, s) (section 12, R4-16). The engine function of the derived value declares s: the largest absolute value of its inputs, such as the longest edge of a cell. A value that cancels to near zero thus compares at the scale of its inputs. The canonical text for a hash is JCS. Requirement R3 ("the same JSON") means `equal`. The lossless-return gate compares the bytes of the pretty text that the engine writes with the expected files.

The `Math` functions of ECMAScript can give another last digit on Node and on Bun. Over 20,000 inputs, `sin`, `exp`, `pow` and `hypot` differed on 3 % to 38 % of the inputs (R3-24). A derived value and a unit conversion can thus differ in the last digit between runtimes. The expected files of the model gates come from Bun, the runtime of the tests. A test on Node compares through `equal`. A stored hash and a path result of the conformance corpus hold no derived value (R6-01, R7-04). No such result depends on the output of a transcendental function, such as `Math.sin` (R8-12). `Math.fround` is exact, so the float32 texts obey the rule. The conformance test on Node thus gives the results of Bun.

### 6. Units and time

Each unit that the code fixes now becomes an explicit unit in the model: millimetres for meshes, angstrom for molecules and degrees for maps. The `unit` vocabulary defines units, and a unit or a frame can apply to a whole subtree (change 13). The frame of `unit` gives the unit of a subtree. The spatial part of the FRM concept of the concept matrix is a word of `geom` (R7-16). An example is the up axis or the free scale factor of a scene. `geom` goes to 1.0 at the P6 gate, with the types that use the words. The units have these rules (R1-19, R2-21, R3-23):

- A unit is a code from a closed table that the project ships. The codes are UCUM case-sensitive codes (lead default of Q5), with the exception of the rows `B` and `dB` below. A code is one table row. The engine does not parse the UCUM grammar, so `mm/s2` is a unit only when the table has a row for it.
- Each row gives the code, the dimension vector, the factor, an optional offset, the kind and an optional log reference. The kind is `linear`, `affine` (such as `Cel`) or `log` (such as `dB`).
- A conversion to the base unit uses float64 arithmetic in this order. Linear: `x × factor`. Affine: `(x + offset) × factor`. Log: `reference × 10^(x × factor ÷ k)`, with the factor in bels.
- `k` comes from the quantity, not from the unit code. `k` is 1 for a power quantity and 2 for a field quantity. Each vocabulary declares each log property as `power` or `field`. A Touchstone S-parameter magnitude in `dB` is a field quantity, so −60 dB gives 10^−3.
- UCUM defines `B` as a level of a power-type ratio and gives separate codes such as `B[V]` for field-type levels (unverified). The table thus marks the rows `B` and `dB` as rows of the project: their `k` comes from the property. A UCUM tool reads −60 `dB` as a power level and gets 10^−6. The project documents this difference.
- A log unit can be on a value with no `power` or `field` declaration, such as a CSV header `dB`. The value keeps its code. A conversion of such a value gives a loss record and no result.
- A vocabulary declares the dimension of a property, never one fixed unit. A reader converts.
- Precedence: an explicit unit on the value wins over the nearest frame, and the frame wins over the vocabulary default. A nested frame replaces the outer frame. A frame applies only to props and arrays with a dimension.
- A source unit text that the table does not hold stays as `unitText`, with a loss record. A FITS or CDF unit text thus never throws.
- A part axis can hold `units`: one code for each coordinate, for example `dB` and `deg`. Such an axis has a declaration, a `core:axis` with the local name `_part` (section 7). A code in `units` wins over the `unit` of the array for its coordinate.
- A document that holds a unit code names the `unit` vocabulary in its header, and each unit code counts as a use of `unit` (R4-15). One rule decides what a reader does with a unit code that it does not know (R5-04). A unit code never raises `minVersion`. In a document of the version of the reader or lower, an unknown code gives `E_INPUT`, as a typo does. In a document of a higher minor version of `unit` 1.x, an unknown code stays as `unitText` with a loss record. A source unit text gets the same result. The reader table of section 9 has a row for this case before the row of unknown values. While `unit` is at 0.y, the exact-version rule of section 9 applies. A document with a unit code thus stays experimental until the P3 gate (section 16).
- `unitText` applies only to the `unit` of a value or of an array (R6-14). A document can have a higher minor version of `unit` than the reader. An unknown code in a `tick` or in `units` then gives `E_UNSUPPORTED`, as row 8 of section 9 does. A reader turns a `unitText` that equals a code of its table back into that code, with no loss record.
- No units library comes in (R12). The table is data.

A time axis has these fields (R1-19, R2-12, R3-22):

- `timescale` from the closed list `utc`, `tai`, `tt`, `gps` and `none`. A calendar is not a time scale, so TT, TAI and GPS stay apart.
- A `utc` time counts days of 86,400 seconds, as POSIX time does. A leap second has no count of its own in `utc`. CDF_EPOCH, FITS MJD in UTC, GPX, USD and the time of JavaScript use this form. A source with exact leap seconds, such as CDF TT2000, uses `tt` or `tai`.
- An epoch as ISO 8601 extended text with an explicit offset, in that scale.
- A `tick`: a unit code and a ratio `[num, den]` of whole numbers from 1 to 2^32 − 1, with no common factor. The VCD timescale 10 ps gives the unit `ps` and the ratio `[10, 1]`. USD at 24 time codes for each second gives the unit `s` and the ratio `[1, 24]`.
- Time coordinates in one of three forms:
  - int64 counts of the tick. The form is exact, so a leap second such as 2016-12-31T23:59:60 in `tai` or `tt` returns exactly.
  - float64 values in ticks. CDF_EPOCH milliseconds, FITS MJD days and USD time codes with a fraction use this form.
  - A pair of int64 seconds and int64 picoseconds, as a `_part` dimension of length 2 with the `units` `s` and `ps`. An axis with the pair form has no `tick`. CDF EPOCH16 uses this form, because its picoseconds since year 0 overflow int64.
- A fill value of the source that does not fit the data type, such as the EPOCH16 fill of −1.0E31, goes into the mask. The source value stays as a word of the vocabulary of the input type.
- A reader also masks each time value that the source marks as fill or as no date, also when the value fits (R4-26). The CDF_EPOCH fill −1.0E31 is an example.
- A time coordinate with `scale` or `offset` (section 7) gives the time epoch + (offset + scale × stored) × tick.

The word `step` names the step of a regular axis (section 7) and the step of a `repeat` (section 4). The manifest keys the two by their owners, as `axis.step` and `repeat.step` (R5-03). The tick of a time axis is not a step.

### 7. Axes, arrays and tables

Axes and tables are core forms, `core:axis` and `core:table`, with core checks. They version with the core. An axis has these rules (change 9, R1-21):

- An axis has a name and a length. A stream of unknown length has a symbol in place of the length. All arrays on one symbol axis have the same length.
- An axis has an optional coordinate array. A regular axis has a start and a step only. A time axis adds the fields of section 6.
- An axis is in scope in the subtree of its declaring parent, and the parent is in the scope. A shared axis is declared at the nearest common ancestor. A repeated declaration gives `E_INPUT`.
- An inner axis with the name of an outer axis gives `E_INPUT`. No shadowing is permitted.
- A small vector can use a local dimension name. A local name comes from a closed reserved list, for example `xyz`, `rgb` and `corner`, or has the marked form `_name`. A misspelled axis name thus gives `E_INPUT` and does not become a local dimension. A local name needs no declaration. A `core:axis` with a local name can declare it, to hold `units` or coordinates (section 6).
- The axis scope is a parent-linked lookup with no copy.

An array has these fields (changes 3, 5 and 7, R1-20, R1-22, R3-12):

| Field | Meaning |
|---|---|
| `dtype` | A data type of the closed list below. |
| `shape` | The length of each dimension, from the slowest to the fastest. `[]` is a scalar. |
| `dims` | One axis name for each dimension, in the order of `shape`. |
| `unit` | An optional unit code. |
| `scale`, `offset` | Optional and finite. The physical value is `offset + scale × stored`. See below. |
| `fill` | The value written at a masked place, in the type of `dtype`. |
| `mask` | An optional validity mask. |
| `layout` | `dense` (the default) or a reserved layout. |
| `values` or `chunks` | Inline values, or chunk references into the binary section. An array has exactly one of the two, or neither. Inline `values` is one flat list in C order, and a scalar has the list `[x]`. |

The data types follow the names of Zarr v3, plus `string`:

| Group | Data types | v1 status |
|---|---|---|
| Boolean and text | `bool`, `string` | Implemented. |
| Whole numbers | `int8`, `int16`, `int32`, `int64`, `uint8`, `uint16`, `uint32`, `uint64` | Implemented. |
| Floats | `float32`, `float64` | Implemented. |
| Floats | `float16` | Reserved. |
| Complex | `complex64`, `complex128` | Reserved in P1, implemented in P3 for Touchstone. |
| Raw | `r<bits>` | Reserved. |

A complex value in the text form is a pair `[re, im]`, and its shape gets no extra dimension. Time is a numeric data type with time data on the axis. No input type gets a data type name of its own. An unknown data type gives `E_UNSUPPORTED` that names it.

The values have one order and one byte order (R1-20):

- Values are in C order: row-major, and the last dimension varies fastest. `dims` go from the slowest to the fastest dimension.
- Chunk bytes are little-endian, unless the chunk reference states `endian` (section 15).
- FITS and column-major CDF hold arrays in Fortran order. Each of the two readers reverses the order of the dimensions and copies no value. `majority` is a storage word of the `cdf` vocabulary only.
- The mask wins. A masked place has no value, and `fill` is only the value written at that place.
- An inline mask is a list of booleans in C order, and `true` marks a valid place. A mask in a chunk is bit-packed (R3-05). Bit i is bit (i mod 8) of byte floor(i / 8), with the least significant bit first, and 1 marks a valid place.

A value stays in its stored form (R3-12). The FITS reader thus copies no value of an image, and the order rule above holds for the values too. The values of a FITS binary table come in P3 (R7-16). They are record chunks with `byteOffset` and `byteStride`, or a copy of each column with its memory counted. The P3 design commit states the choice.

- The optional fields `scale` (default 1) and `offset` (default 0) give the physical value `offset + scale × stored`.
- FITS BSCALE and BZERO, FITS TSCALn and TZEROn, and CF `scale_factor` and `add_offset` go into these two fields. A FITS BLANK value goes into the mask. A NaN of a FITS float image is a value, not a masked place.
- `scale` and `offset` are finite, and `scale` is not 0, as in FITS (R4-09). `scale` is a JSON number. `scale` and `offset` apply only to a numeric `dtype`, and on a `bool` or `string` array they give `E_INPUT` (R5-05).
- On an `int64` or `uint64` array, `offset` is always a JSON string. A whole value matches `^(0|-?[1-9][0-9]{0,19})$` and is from −2^64 to 2^64. Another value is the `Number.prototype.toString` text of a finite float64. The FITS BZERO 2^63 thus stays exact. A text with a whole value must match the whole grammar (R5-16). A whole value in a text with an exponent, such as `1e+21`, thus gives `E_INPUT`. On each other array, `offset` is a JSON number.
- A stage computes the physical value in float64. For `int64` and `uint64` with `scale` 1 and a whole `offset`, the stage computes with `BigInt`, so an unsigned 64-bit FITS image stays exact. A stage computes each physical value when it needs it, and never keeps a list of them.
- `fill` and the mask apply to the stored form. `equal` compares the stored values and the two fields.

An array with neither `values` nor `chunks` holds data that the engine does not read (change 3). An array with the shape `[0]` has `values: []` and is not such an array. The element-count check also applies to an array with no values. A stage that needs values and gets an array with no values gives `E_INPUT`. A FITS or CDF array can break the rank rule of section 17, or go over `maxArrayElements` or `maxArrayDim`. The reader then writes the array as its axes only, with a loss record (R6-12, R7-16, R8-10). FITS permits 999 axes, and a CDF variable can declare 2^31 − 1 virtual records. P3 states the form of the axes, and the `fits` and `cdf` views read it.

The array layouts are a closed list. `dense` is implemented in v1. `ragged` comes in P6 with the field `offsets`: an offsets array that starts at 0, increases and ends at the value count. `sparse` and `runEnd` are reserved. The run-end form has the fields `runEnds` and `values`, for value-change data such as a VCD signal.

A table is a set of columns that share one row axis. A column can hold text, so a DMN rule table fits. The NAXIS1 of a FITS table HDU is a storage word `fits:rowBytes`, not an axis.

### 8. Vocabularies and the definition language

- Each vocabulary has an id, a version and a definition file. The definition file is data: kinds, typed properties, closed or open slots, and checks.
- The header maps a local prefix to `{id, version, minVersion, required}`. Type strings keep the short prefix. Two documents can thus bind the prefix `chem` to two different ids (R1-18). The reserved prefixes of section 3 are the exceptions. Two prefixes that bind one id in one scope give `E_INPUT` (R3-08).
- The project reserves the short ids that it owns. Another id is a URI or a reverse-DNS name, at most 256 ASCII characters (lead default of Q4). The engine never fetches an id.
- An open slot declares the type of its values (change 11). A reader keeps the value type of GraphML and GEXF when the source gives one.
- Shared base vocabularies come first: `doc`, `graph`, `data`, `chart`, `geom`, `draw` and `unit`. `chart` holds the figure, the axis and the trace, because five input types use these words (change 12). `data` holds records and named values. Axes, arrays and tables are core forms. P1 ships the definition files of the seven base vocabularies, because the pilot, P1b and the base words of the slice use them. `data` 0.1 holds the words for records and named values that the fit check uses (R6-03).
- The domain words of a slice producer, such as the DXF words of slice part 6, go into a domain vocabulary of `src/` (R4-02). Such a vocabulary has a version 0.y and stays at 0.y at the core freeze.
- An input type adds a vocabulary only for words that no base vocabulary has. Rules of storage, such as the encoding of a CDF file, go into the vocabulary of that input type.
- `draw` is small. A separate `svg` vocabulary holds the rest of SVG (lead default of Q8). The layout words of BPMN shapes and routes go into `draw`.
- The engine loads only the definition files that it ships. The engine never fetches a definition from the network.
- R4 means: a new input type adds a shipped vocabulary with no new core version. Extension by third parties uses the ids above. The header reserves a field for embedded definitions, and a later decision opens the field.

A definition file declares these facts for each kind and property:

- The level names in which the kind can appear (section 10). A `graph:` element in a drawing level thus gives `E_INPUT`.
- For each derivable prop, the name of the engine function that computes it (section 12).
- For each number that drives an allocation, a loop count or an output size, a mandatory range. The range belongs to the vocabulary and the kind, never to the input type of the document (section 17).
- For each log property, `power` or `field` (section 6).
- An engine function for each resolver of `byUse` values, each `frame` word and each cost unit of a flattening writer (section 4).
- For each kind, each prop and each value of a closed list, the version that added it, `since` (section 9).
- The key space of rule 1 of section 3, when the vocabulary has one.
- For each kind and level name, whether a source of the input type can hold that level (section 10). The BPMN DI holds a layout level, for example.
- For each list prop, whether an empty list has a meaning (section 2).
- For each kind, whether it is a definition container, and for each relation or reference prop, whether it is `typing` or `inherits` (section 4). For an `inherits` relation, the definition names the role of its specific end (R6-13).
- For each derivable number, the scale s of its tolerance (section 5).
- For each kind, whether it can be the definition of a `core:use` (section 4).
- For each lowering from the vocabulary, the options that the lowering reads (section 10).

The definition language is declarative (R1-18). The core manifest holds its check kinds and its combinators as entries, so a change of the language is a change of the core (R7-15):

- A check is one of: a type, a closed list, a range, a count, a closed or open slot, or a named combinator.
- The combinators are a closed set: `xor`, `together`, `implies`, `refKind`, `count` and `sameLength`.
- The language holds no procedure and no regular expression. A text check comes from a closed list of named checks that run in linear time. A definition file with a `pattern` key fails to load.
- A check that needs code stays in the engine, and the definition names the check.
- Each definition file compiles to JSON Schema 2020-12. The project ships the generated schemas, so a model host can use constrained decoding. The schema lists each engine check that it cannot express, in `description` and `$comment`.
- The generated schemas use only a closed set of keywords. The set is `$schema`, `$id`, `$ref`, `$defs`, `type`, `const`, `enum`, `properties` and `required`. The set also holds `additionalProperties`, `propertyNames`, `items`, `prefixItems`, `minItems`, `maxItems`, `minimum` and `maximum`. The last keywords are `minLength`, `maxLength`, `pattern`, `oneOf`, `not`, `if`, `then`, `dependentRequired`, `description` and `$comment`. A `pattern` comes only from a grammar of section 3 or section 5, never from a definition file. P1 adds these keywords to the test validator `test/support/json-schema.ts` and makes its walk iterative (R3-35, R4-26).

### 9. Versions

The version model is open for additions and strict for typos (R1-01, R2-01, R3-07, R3-08, R3-09). Each document names its version, as R11 requires. The core, each vocabulary and the container (section 15) have a version `MAJOR.MINOR`.

The versions have two periods. The period is a property of each versioned item: the core, each vocabulary and the container. In this record, "v1" means the core and the container of P1: the versions 0.y and 1.0.

- An item at major version 0 is in the first period, also after the core freeze. Each minor version of the item is a breaking version. A reader reads only a document with exactly its own version of that item. A writer sets `minVersion` equal to `version` for that item. The vocabularies of the project start at 0.1.
- In the first period, the reader first compares `minVersion` with `version` of the document, and a difference gives `E_INPUT` (R6-01). The reader then compares the version with its own. A document with another version of a known item gives `E_UNSUPPORTED` that names the item and both versions (R4-24). The rule also applies to a vocabulary that the document marks as optional.
- An item at 1.0 or higher is in the second period. A minor version adds only three sorts of items. The first sort is a field that an older reader can ignore and still give a correct render. The second sort is a new value of a closed list, such as a new kind. The third sort is a reserved name of section 18, with the fields that it needs. A minor version can also change the default of a limit with a key, as the next item states (R5-16). Each other change is a new major version.
- A changed default of a limit that has a key in the limits table of section 17 is a minor change, not a break (R4-01). A changed value of a core rule with no key, such as the JSON depth bound, is a break. The core manifest holds each such rule as an entry, so the count sees the change (R7-02).
- At the core freeze, only the core and the container go to 1.0 (R4-02). Each base vocabulary stays at 0.y until the gate of the phase that designs it. `graph` goes to 1.0 at the P2 gate, and `chart`, `data` and `unit` at the P3 gate (R6-03). `doc` goes to 1.0 at the P4 gate, and `draw` and `geom` at the P6 gate (R5-11). Reason: P2 to P6 design these vocabularies after the freeze. P3 designs the named values of FITS and CDF with `data`, and P6 designs the drawing level of each type. A fault that a phase finds in a word before the gate of that word thus needs no major version.
- Each other vocabulary goes to 1.0 at a release that the owner names. Until then, the vocabulary is experimental (section 16). At that release, the vocabulary joins the second part of the core manifest, with a committed entry file and the break check of CI (R9-13).

This rule refines requirement R11 of the specification, "a reader refuses a version that it does not know". In the second period, a reader knows each version of its own major version from the `minVersion` of the document.

The header gives, for the core and for each vocabulary:

- `version`: the version that the writer used. A writer writes its own version.
- `minVersion`: the lowest reader version that gives a correct render. A writer computes it as the lowest version that holds each entry of the meaning tree and of the source levels. The entries are each kind, each value of a closed list and each reserved name. A lowered level and a unit code never raise `minVersion` (sections 6 and 10, R5-04, R5-11). The `since` versions of the core manifest and of the definition files give the version of each entry (section 8). An optional field never raises `minVersion`. A writer can give a higher `minVersion`.
- `mustUnderstand`: an optional list of features. A feature is a name of the feature list that the core manifest and each definition file hold, for example `core:tick.unit`. Each feature has one name. A writer lists a feature here when an older reader must not ignore it.

A reader with version R reads a document with version D of an item in the second period as follows. The rows apply to the core and to each known vocabulary. The first row that applies wins.

| Case | Action of the reader |
|---|---|
| The major version of D is not the major version of R | `E_UNSUPPORTED` that names both versions. A known vocabulary with an unknown major version gives the same, also when the document marks the vocabulary as optional. |
| `minVersion` of D is higher than D | `E_INPUT`. |
| `minVersion` of D is higher than R | `E_UNSUPPORTED` that names `minVersion`. |
| A `mustUnderstand` feature is unknown to R | `E_UNSUPPORTED` that names the feature. |
| A reserved name: a name of section 18 that R does not implement, or an entry that the core manifest of R marks as reserved | `E_UNSUPPORTED` that names it. |
| D is equal to R or lower than R | Strict check. An unknown field, kind or value of a closed list gives `E_INPUT`. An entry whose `since` version is higher than D gives `E_INPUT` too. A reader knows each entry of its own version and of each lower version, so an unknown name is a typo. |
| D is higher than R, and a unit code of a value or of an array is unknown to R | The value keeps the code as `unitText`, with one loss record (section 6, R5-04, R6-14). |
| D is higher than R, and a kind or a value of a closed list is unknown to R | `E_UNSUPPORTED` that names it. |
| D is higher than R, and a field is unknown to R | The field stays in place as opaque data. The reader gives one warning for each unknown field name, under the cap `maxWarnings`. The data counts against the limits of section 17. |

The document cannot lower the strictness of a reader. A document can only raise it, with `minVersion` and `mustUnderstand`. A document that claims a higher version skips only the typo check of fields. The reader keeps such fields as inert data and never renders them.

Further rules:

- An element of an unknown optional vocabulary is not a case of the table. Such a vocabulary stays as opaque data. The ids inside an opaque subtree go into the id set, so the uniqueness check covers them. The kinds inside the subtree are not interpreted, and an opaque element is never rendered. The reader gives one loss record for each unknown vocabulary.
- An unknown required vocabulary gives `E_UNSUPPORTED`.
- Inside an embedded document, each refusal of this section gives one `core:error` element in place of the embed. The other blocks stay (section 11).
- An `E_UNSUPPORTED` refusal of this section inside a lowered level follows the cache rule of section 10. An element of an unknown vocabulary inside a lowered level follows the cache rule too, also when the vocabulary is optional (R6-10). A `data` key of an unknown vocabulary on an element of a lowered level follows it too (R7-16). The reader drops each lowered level of the scope, as section 10 states, and does not refuse the document (R5-11). An `E_INPUT` result stays an error.
- The limits of section 17 apply to opaque subtrees and to unknown fields.
- A writer that read a document with unknown fields drops each such field with one loss record `core:unknownField`, and writes its own version. The engine thus never writes a document that it refuses to read (section 17).
- The fields of a chunk reference are fields of the JSON text, so they version with the core. A new codec is a new value of a closed list of the core. The container version covers only the 64-byte header and the regions, and its flags carry the container features (section 15).
- The P1 design commit amends the ignore rule of the engine design for the model: "The version rule" in the section "Structure output". The views of P1 keep the integer version rule of the engine design.

The core freeze fixes the content of core 1.0 with one rule (R3-10, R4-03, R5-03):

- An entry of this rule is a core kind or a core field. A field has the name of its owner in the manifest, such as `end.path` and `loss.path`. A value of a closed list is not an entry of this rule. Each value that P1 implements stays in 1.0, such as `deflate`, `int64` and `uint64`. The conformance corpus and the container vectors test each such value.
- At the core freeze, each entry that the risky slice did not use becomes a reserved name of section 18. The keep-list below names the exceptions.
- An entry is used when a producer of the slice writes it from a corpus source. A stage after the validator must also read it in a render of the slice. A read is an access to the field after the parse by a lowering, a view or a writer (R6-06). A writer of `model` or `scng` is not a read. The validator, the container decode and the digest are not reads either. The keep-list covers the fields that only they read. A use in P1b or in the conformance corpus does not count.
- Before the end snapshot of the slice, the slice suite checks each entry that a producer writes. The suite fails when no stage reads the entry and the keep-list does not name it. The lead then adds a read to a slice case, or the producer drops the entry with a loss record. The freeze thus never reserves an entry that a slice route writes.
- A recorder in the slice suite logs each used entry into `test/model/slice-used.json`. CI makes the file again from the slice suite and fails on a difference. A docs test compares the file and the keep-list with the reserved marks of the manifest, with no network. The freeze issue copies the list.
- The keep-list names the entries that the core keeps with no use. The list names each field, so the list has one reading (R6-06).
  - The first group is `scieng` with `version`, `minVersion` and `mustUnderstand`, and `vocabularies` with `id`, `version`, `minVersion` and `required`. The group also holds `source` with its fields, `positionEncoding`, `losses` with each field of a loss record, and `request`. The list never expands `root`: each field of an element follows the rule above.
  - The second group is `position` with each of its fields, `source`, `start`, `end`, `line`, `column` and `offset` included. The group also holds `derived`, and `core:error` and `core:comment` with each of their fields, `at` included (R7-16).
  - The third group is each field of a chunk reference of section 15: `offset`, `length`, `decodedLength`, `codecs`, `endian` and `checksum`.
  - The fourth group is the references `offsets` and `bytes` of a `string` array. Reason: the data type `string` stays in 1.0, so its chunk form stays too.
  - The record column fields `byteOffset` and `byteStride` are not in the list (R6-06). The freeze thus reserves them when no slice producer writes them. P3 or P6 then brings them back as a reserved name, with its design commit (R8-15).
- The freeze commit marks each reserved entry in the manifest and turns off its code path. A 1.0 reader thus refuses it with row 5 of the table above.
- In the freeze commit, each conformance file and each fit-check map moves to core 1.0 and container 1.0 (R5-03). The bad files of a version rule keep their versions (R6-02). Each good conformance file that holds a reserved entry becomes a bad file. The bad file expects `E_UNSUPPORTED` that names the entry, and the corpus index names each reserved entry of the file.
- The fit2 test of P1b retires at the freeze, and its last result stays committed, as the re-score test of the pilot does. Until the P2 gate, the fit-check test runs on each sample whose map uses only core entries of 1.0. The test names each other sample.
- A reserved entry comes back later as a minor version of the third sort, with its conformance files. In the same commit, each bad file whose last reserved entry comes back moves to the good set (R5-01, R6-02). The moved file gets the fields that the new design needs. Sections 2 to 15 describe the core of P1, so the freeze issue names each entry of those sections that the freeze reserves.

The conformance corpus keeps its expected results across versions (R5-01, R6-01, R7-04). The plan gives the full count in its section "The core manifest":

- The stored hash of a conformance file covers the canonical model document as stored. An embed with source text enters as its source text, not as the output of a reader, and the hash holds no derived value. The hash leaves out the version fields of each header: `version` and `minVersion` of `scieng` and of each entry of `vocabularies`.
- A good file also has the results of fixed render paths, so the corpus tests meaning, not only validity (R7-04). The paths of a core file are `values`, `expand`, `digest` and `model`. A base corpus adds the `json` view of its schemas from the gate of its vocabulary. The corpus of `draw` also adds the `svg` writer of its current drawing level (R8-05). The plan defines the input of each path (R8-12). A path result is evidence and never counts.
- The core corpus and the vector files of the named core rules hold only core words and `test` words (R6-02, R7-05). The core corpus holds no word of a base vocabulary, also after the gate of that vocabulary. A frozen unit table of the plan replaces `unit` at 0.y in the core corpus.
- Each base vocabulary has a corpus of its own, under its own 0.y rules until the gate of its phase. A file of such a corpus holds no word of a vocabulary whose gate is later (R7-05).
- For an item at 0.y, the reader takes the version of the file as its own for that item. A version bump that changes nothing else thus changes no file and no expected result.
- A test of a document with a higher version computes that version from the version of the reader. No test names a fixed higher version (R6-01, R7-15). Such forward files exist only for items at 1.0 or higher.
- After the freeze, each good file keeps its stored hash and its path results, and each bad file gives the same rule id. The five planned events of the plan are the only exceptions, and no planned event counts as a break (R7-03, R8-05). The plan states the condition of each event. The events are the 1.0 gate of an item, the return of a reserved name, a fix, a correction and `view`. A fix makes the code obey an anchored section of the design file. The section must be the same at the start tag of each row that holds the record (R9-01). The fix adds a test that fails before the fix and changes no manifest entry and no vector. A correction changes one conformance file and no code of `src/`. A `view` event changes only the result of a view path (R9-05). A view path is the `json` path of a file of a base corpus, or the `svg` path of a `draw` file. The four core paths never take a `view` event. After the 1.0 gate of a vocabulary, the pull request changes no file of its folder.
- A break counts one decision. A unit is the stable key of one manifest entry, or one named core rule, so a rename keeps its unit (R6-01, R8-03). A change record of a pull request names the units of its diff, and a check fails when the record leaves out one (R7-01). The check runs again after each push to `main` (R8-04). The tag workflow checks each commit of its range again before it makes a tag (R9-03). A late repair is an erratum record, which only adds units, adds and links.
- The count of a row of the kill criterion is the union of the units of the change records that its range adds (R7-01). The range runs from one snapshot tag to another, and the kill job makes each snapshot again from its tagged tree (R8-02). No file holds a snapshot, so no merge can race a snapshot. One changed entry or one changed named rule thus counts once, however many files, vectors and pull requests it touches. Each rule reads an entry against the start tree of the row (R9-04). A split of the changes into pull requests thus never lowers the count. A revert never lowers the count, and a fired row stays fired.
- The manifest holds each check once and each core rule with no key (R7-02). One decision about a shared check thus counts once. The text of the design file is not part of the manifest (R8-01). An edit of the text alone thus changes no count and no version. The hash of an anchored section only guards a link to a fix, at the start tag of each row (R9-01). The kill job prints the diff of the core section between the two tags of a row, and the diff never counts.
- A changed expected result never counts. CI checks that a change record links each changed result to a counted unit or to a planned event. A change of a base vocabulary counts only in the row of the base vocabularies.

### 10. Levels and lowering

An element can hold several levels side by side: meaning, layout and drawing. The levels have these rules (R1-15, R2-11, R3-11):

- `levels` is an ordered list of entries. An entry has the fields `name`, `node`, `origin`, an optional `digest`, an optional `options`, an optional `view` and an optional `input` (R5-05, R7-07).
- `name` comes from the closed ordered list `meaning`, `layout` and `drawing`.
- `origin` is `source` when the source file holds the level itself, such as the BPMN DI. `origin` is `lowering` when the engine made the level, also when a stage made it from content of the same document. The SVG of the TeX stage for `tikz` thus has the origin `lowering`.
- On a model input, `origin` is a field of G4. The engine accepts `source` only for a kind and a level name that the vocabulary declares as a source level (section 8). The BPMN DI layout is such a level. Each other level with the origin `source` counts as a lowered level with no digest, so the level is stale. A level with the origin `source` whose kinds come from a vocabulary that the reader does not know stays in place as opaque data (R7-16). A writer does not draw such a level and writes it back. A new lowering goes into a new entry.
- `view` is the id of a `core:view` element on the root. A `core:view` element names one diagram of the source, for example one BPMN diagram. The layouts of two BPMN diagrams thus pair with their diagrams by id, not by list position. A writer draws the first `core:view` of the root, as the engine draws the first diagram of a BPMN file today (`src/bpmn/di.ts`).
- A level cannot hold levels.
- The drawing level is one tree on the root, in paint order. A layout level can sit on each element.
- Each level is valid alone: the validator checks a level with its own vocabularies only. Each vocabulary declares the level names of its kinds (section 8).
- A lowering converts elements of one vocabulary into elements of a lower vocabulary, for example `graph` into `draw`. Lowered elements get path forms inside their level (section 3, rule 5).
- A lowered element has the core field `from`: a list of 1 to 16 links. Each link has the id of an element of a higher level in the same scope and an optional position.
- A pass after the check of each level resolves each `from` link. A link with no target gives one warning, and the writers treat the element as one with no source.
- A partial lowering puts a `core:unlowered` placeholder where an element has no conversion. The placeholder names the element with `from`, not with a reference. The placeholder keeps the paint position. A writer skips the placeholder and writes a loss record.

A lowered level carries a digest of its input:

- `digest` is `sha256:` and the lower-case hexadecimal SHA-256 of the JCS text of the digest input.
- The digest input is the meaning tree of the scope, with each source level of the scope. An element has an id in the input only when a field of a closed list names it (R7-07, R8-06). The core 1.0 lists the fields by path. The fields are `ref` and `path` of each end, `target` of a `core:view` and `at` of a `core:comment` (R9-07). The list also holds `view` of a source level entry. The list also holds each reference prop of version M.0 of a required vocabulary at major version M. At major version 0, each reference prop of its version is in the list, by the exact-version rule of section 9. A field of the list decides at each version, also after the freeze reserves it and a later version brings it back. A reference of the form `{up, id}` decides the id of its target in the input of the target scope. The input must hold the reference. A `from` link and each other field of a lowered level never decide. A hand edit of a drawing level thus never changes the digest, and a second view never makes the first view stale.
- Each known field has the form that the model writer writes (R6-10). No empty map or list enters (section 2), and an absent default stays absent. Some data enter as stored, in JCS with the canonical texts of section 5, and never decide an id (R7-07, R8-06). The data are an unknown field and the opaque data of the last row of the reader table of section 9 (R9-07). The data also hold each element and each `data` key of a vocabulary that the header does not mark `required`. Each reader applies the rule, the newest reader too. A unit code that the reader keeps as `unitText` enters as its code in the field `unit`. For a document that the engine wrote, each reader thus computes one digest, because the model writer writes the canonical form. A host can write a later field in another form. An older reader then lowers again, with a loss record.
- An array form is an object with the fields `dtype` and `shape`. Each array form enters by the array rule below, also in such data (R9-07). An inline, a chunked, a coded and a repacked array thus give one digest on each reader. The digest decodes such a chunk in blocks, and counts the decoded bytes against `maxArrayBytes`.
- A reader can find an unknown codec, `dtype` or layout in such data, or a chunk over that bound. Each lowered level of the scope is then "not checked": neither current nor stale. A writer keeps such a level with its stored digest and gives one warning (R9-07). The option check below still applies (K10-02). A hand edit thus stays. When an older writer drops an unknown field, the lowered levels of the scope are stale at the next read. The loss record `core:unknownField` already marks the drop.
- A source level has the origin `source`, and the vocabulary declares its kind and level name as a source level (section 8). A level with the origin `source` whose vocabulary the reader does not know is a source level for the digest too (R8-06). Each other level is a lowered level and is not in the input (R4-04). The `levels` list of an element keeps its source entries in their order, and the lowered entries leave the list (R5-05). A moved DI shape or an edited TeX text thus makes each lowered level of the scope stale.
- The options of a lowering are not in the digest input (R5-05). The level entry records them, as the rules after this list state.
- The input is in the canonical form: each value in its canonical text of section 5. Each namespaced name enters as the pair of the vocabulary id and the local name, in place of its prefixed text (R5-05, R6-15). The names are each type string and each `data` key, and no other text changes. A new prefix for one vocabulary thus keeps the digest.
- Each array enters as a JSON object with its fields. The fields `dtype`, `shape`, `dims`, `unit`, `scale`, `offset`, `fill`, `mask` and `layout` enter with their defaults when they are absent (R5-05). A field with no default, such as `unit`, `fill` or `mask`, enters as `null` when it is absent. On an `int64` or `uint64` array, the default of `offset` is the text `"0"`. On a `bool` or `string` array, `scale` and `offset` do not enter. A field that a later minor version adds to an array enters only when it is present (R8-06). A known such field enters in the form of the model writer, and an unknown one as stored. An array in such a field, such as the `offsets` of the ragged layout of P6, enters by this array rule (R9-07). The values never enter as decimal text and never as chunk references (R4-04).
- The key `values` holds `sha256:` and the lower-case hexadecimal SHA-256 of the canonical bytes of the values, for an inline and a chunked array alike. An array with no values has no key `values`. The canonical bytes are the decoded values in C order, little-endian, at the width of `dtype`. A complex value gives its real part, then its imaginary part. A `bool` value is one byte, 0 or 1.
- In the canonical bytes, each NaN is the quiet NaN with sign 0 and no payload (R5-05). Its bit pattern is `0x7FC00000` for `float32` and `0x7FF8000000000000` for `float64`. A masked place has the bytes of `fill`, or zero bytes when the array has no `fill`. A masked place of a `string` array is the empty string (R6-15). The key `mask` holds `sha256:` and the lower-case hexadecimal SHA-256 of the bit-packed bytes of the mask (section 7). The key `values` of a `string` array holds `sha256:` and the SHA-256 of its `uint32` offsets, then its UTF-8 bytes (section 15). Each such key holds `sha256:` and 64 lower-case hexadecimal digits. The binary chunk of a `core:opaque` element enters as `sha256:` and the SHA-256 of its decoded bytes.
- An inline array, a chunked array, an array with a codec and a repacked container thus give one digest (R9-07). The engine feeds the bytes to the hash as a stream and never makes a text of the values. The engine also writes the JCS text of the digest input into the hash as a stream. The cost is about one SHA-256 pass over the array bytes.
- An embed enters with its `source` when it has source text, and with its nested meaning tree otherwise.
- The input leaves out each `position`, `from` and `derived` field and each derived value. Ids stay in the input, by the rule above. The engine makes each id of the render before it computes the digest (R6-10).
- The digest covers the whole meaning tree, because a layout such as Graphviz is global. The lowered levels of one lowering in one scope thus share one digest. The engine computes the digest of a scope once for each render, after the last lowering of the render. The engine also computes the digest input of each input level L once for each render. Each level that names L reuses it (S9-07).
- The digest that the engine stamps equals the digest of the written model when the engine reads the model back (R6-10). A round-trip test of the slice checks the rule: a native read, a lowering, a write, a read and an equal digest. The test is not a vector of the named core rule of the digest input (R7-02). A change of a reader or of a lowering thus changes no core vector.
- A level that a lowering makes from a lowered level L has L as its digest input. The field `input` of its entry holds the id of the node of L (R7-07). L must be a lowered level entry of the same `levels` list, with a lower index, or the validator gives `E_INPUT` (R8-09). The inputs thus form no cycle, and one pass in list order checks them. The digest input is the whole level entry of L in the canonical form of this list, with its digest and its options (R6-10, I9-08). A new prefix or a repack of the container thus keeps the digest. The level is current only when L is current too. A changed option of L or a hand edit of L thus makes the level stale.
- A level with the origin `source` has no digest.
- The model writer keeps each id that the read document holds (R8-12). The writer also keeps the id of each element that a field names (R7-07). The fields are each reference and each end, `from`, `view` and `input` of a level entry, `target` of a `core:view` and `at` of a `core:comment`. The fields also include `position.source`, and `path` and `level` of a loss record. The writer keeps each element of an unknown optional vocabulary as opaque data, with its header entry.

A lowering reads a fixed set of options (R4-05, R5-05):

- Each lowering declares the options that it reads, in the definition of its vocabulary (section 8). The set belongs to the lowering, not to the pair. Two pairs that run one lowering thus share one name and one value type for each option of the set. A flag of `OptionSpec` marks each such option (issue #282). Examples are a Graphviz `layout`, a map `projection` and a SysML `view`.
- A lowered level entry records the set in its field `options`: each option of the set with the value that the lowering used. A writer leaves out an option that a minor version added when the option has its default value (R8-06). An older lowering thus finds no unknown option in such a record. A default that depends on the content, such as the `style` of a large molecule, enters as the marker `{"default": true}` (R6-10). With an equal digest, the content is the same, so the default resolves to the same value.
- An option of a lowering has one record in its scope (R6-10). The field `options` of a level entry of the lowering is the record. When the scope has no such level, the request part is the record (section 13). A writer never writes both. On a model input with both, the level entry wins for each writer and each view, with one warning.
- The options of a render for the set are the options of the set that the caller gives. When the caller gives none of them, the record applies, for a view and for a new lowering alike (R6-10). When the caller gives at least one, the options of the caller replace the record as a whole. The lowering then resolves each absent option to its default.
- The rule applies to each option set apart: the set of each lowering, and the set of the other content options of the pair (R7-14). An option of the caller in one set thus never replaces the record of another set. The options of a render can then fail the option check of the pair. The render then uses the options of the caller alone, with one warning.
- The level entries of one lowering in one scope carry one `options` value. When two such entries differ, each level of that lowering is stale (R7-14).
- `options` is a field of G4. Each recorded value passes the option check of the lowering before a new lowering uses it. A refused value makes the level stale, and the lowering resolves that option to its default. No limit, setting or network use comes from the record.
- A stored drawing of another layout or projection is stale when the caller asks for another value.

A lowered level is a cache of a lowering. A reader that does not support a lowered level thus drops the level and does not refuse the document (R5-11):

- The entries of a lowered level never raise `minVersion`. A vocabulary that only lowered levels use is never `required`, and a feature that only lowered levels use is never in `mustUnderstand`.
- A rule of section 9 can give `E_UNSUPPORTED` for a vocabulary, a kind or a value that only lowered levels use. The reader then drops each lowered level of the scope with the loss record `core:staleLevel`, and a writer lowers again. The document stays valid. An `E_INPUT` result in a lowered level stays an error.
- The reader drops the levels only when it has a lowering for the meaning of the scope (R7-16). Otherwise the writer draws the known elements of the level outside each opaque subtree, with one loss record for each unknown vocabulary (R8-08). The writer never draws an element of an unknown vocabulary or of an unknown kind, or its descendants, not even as a box. Reason: the size and the place of a box would come from content that no check read. The validator checks each element that the writer draws, as in the meaning tree. A meaning in a vocabulary that the reader does not know thus keeps its drawing.

A writer chooses its level with one rule, so one fact has one winner:

1. A source level is current when it covers each element that its view draws. A lowered level is current when its digest equals the digest of the input now. Its `options` must also equal the options of the render (R5-05). The comparison fills each absent option with its default on both sides (I9-08). When a digest cannot be checked, only the digest comparison passes by default (K10-02). A difference of options still makes the level stale for this choice. The engine computes the digest again for the comparison (G4).
2. A writer takes the lowest current level. When its format cannot draw that level, the writer lowers that level, not the meaning level. A current BPMN DI layout thus becomes the drawing with no Graphviz layout.
3. When no level is current, the writer lowers again from the meaning level. The choice applies to the whole view, never to single elements, so the coordinates of two layouts never mix. The new level goes to the index of the stale or dropped entry in `levels` (R6-11). A new lowering of a chain writes its levels from the index of the first replaced entry (I9-08). Each input comes before the level that names it. The writer drops each loss record of the stage `lower` that names the replaced or dropped level (R6-10).
4. When a lowered level was stale, the writer writes the loss record `core:staleLevel`. A source layout can cover only a part of its view. The writer then writes the loss record `core:partialLayout`. The record has the text of the warning of `src/bpmn/di.ts` today. The text of each record goes into `warnings` as a `W_STAGE` diagnostic.

The BPMN DI of a file is thus used before a new Graphviz layout, as the engine does today (`src/bpmn/di.ts`). A hand edit of a current drawing level renders as edited. A changed label, a moved DI shape or an edited TeX text gives a new lowering and a loss record, never a silent old drawing.

A digest is not authentication. A level is content of the document, as an SVG file is. Each level passes each check and each sanitiser of its vocabularies. The digest only tells a writer whether its input changed after the lowering. On a model input, a drawing with a valid digest can thus differ from its meaning, as a hand edit does. The threat model lists this risk. The views of P1 read only the meaning level (section 16).

A source that the engine does not parse enters at the lowest level. For example, `tikz` enters as opaque TeX text in the meaning tree. The SVG of the TeX stage gives a drawing with the origin `lowering` and a digest. The lost glyph text of the SVG is a loss record.

### 11. Opaque content, embedded documents and content with effects

- A `core:opaque` element holds content that the engine does not parse: a media type or an input type, and the text or a binary chunk.
- An opaque field holds a short expression that the engine does not evaluate: a language name and the text. DMN, SCXML, CMMN and Modelica need this form.
- A `core:embed` element holds a document of another input type (section 2). A Markdown document can thus hold a graph, a plot or a formula.

An embedded document is a nested scope (R1-07, R2-06, R2-07, R3-17):

- The scope has its own ids and its own header. The scope can have its own losses and its own request part. Two `dot` fences with a node `pump` thus fit in one Markdown document.
- The source text of an embed is the one source of truth. On input, the engine drops the parsed subtree of an embed with source text and reads the text again (G4). A model host thus edits an embed through its text. A document subtree that differs gives one warning, which says that the engine used the text. The engine compares the two subtrees as two JCS texts, with an iterative byte compare (R5-16). The dropped subtree is outside the use graph and the id set, and a chunk reference inside it gives `E_INPUT`.
- An embed with no source text is permitted only for a language whose subtree the engine can render and write back as source text. From the slice, `dot` is such a language. Each other language gives `E_UNSUPPORTED` that names it, until a phase adds both routes.
- An embed inside the subtree of another embed gives its text as a byte range of the text of that embed, not as a copy. The budget thus counts each byte of source text once.
- A reference goes from an inner scope to an outer scope only through the form `{up, id}` (section 4). A reference never goes into an inner scope.
- `position.source` names the embed whose text holds the position, with the reference form `{up, id}` of section 4, because the embed is in an outer scope. A position with no `source` counts in the source of the document.
- An embed with source text gets no check of its nested header and tree, because the engine reads the text again (R4-14). The reader checks only its `source` field.
- An embed with no source text can have an unknown required vocabulary or a version that section 9 refuses. Such an embed becomes one `core:error` element with the code. The other blocks stay.
- The root element is never an embed, and a model writer never embeds the whole input source. A writer embeds only a source that the input source holds itself, such as a fence or a formula. Reason: the model of a source is never its own text.
- A cell of a notebook is a `doc` element, not an embed. A fence and a formula inside a cell are embeds. `maxEmbeds` thus counts what `MAX_DIAGRAM_BLOCKS` counts today.
- The embed routes are the languages of the Markdown document stage, `DIAGRAM_LANGUAGES` of `src/markdown/blocks.ts`: `dot`, `mermaid`, `math`, `sysml`, `plot` and `wavedrom`. These stages need no browser. Another embedded input type gives `E_UNSUPPORTED` that names it, until a phase adds its route with its memory counted.
- For each vocabulary, the design states which levels render without the source. The capability answer of the model input lists one route for each embedded type, with its stage.
- The no-cheat walk counts the text bytes of an embed as opaque, except an embed that the input source holds itself.

The embeds of one document share one set of budgets:

- At most `maxEmbeds` embeds, default 64, the same as `MAX_DIAGRAM_BLOCKS` of `src/markdown/document.ts`. The reader counts the embeds before the first embed renders.
- At most `maxEmbedDepth` nested embeds, default 4.
- The embedded source text counts against the content budget `maxSourceBytes` of section 17, each byte once.
- All embeds render in the one worker of the document, under one `timeoutMs` and one `maxMemoryMb`, as the Markdown document stage does today. The route list above makes this statement true.
- Each embedded source runs under the network policy of the request.

Content with effects is never executed (R1-06, R2-08, R3-15, R3-16). A writer shows content only through an allowlist:

- Opaque content is inert. No stage executes opaque content.
- A writer matches a media type after it changes the type to lower case and removes its parameters. `Text/HTML; charset=x` is thus `text/html`.
- A writer shows `image/png` and `image/jpeg` content as a `data:` image only after the image check of the notebook stage (`checkImage` of `src/ipynb/image.ts`). The check covers the signature, at most 4 MiB, sides of at most 8,192 pixels and at most 16,777,216 pixels. A document shows at most 256 images and 16 MiB of images.
- The same check applies to a raster image inside SVG content (R7-06). The check also applies to a `data:` value of the type `url` when the engine has a header reader for its image type. PNG and JPEG have one today. An image over a limit gives a loss record, not a failed render. With the notebook option `strict`, an image over a limit gives `E_LIMIT`, as the notebook stage does. As opaque content, `image/gif` and `image/webp` are reserved until the engine has a header reader for each (section 18). Each other image data type of the list of the engine stays a URL that a writer passes on and never decodes (R6-07, R7-06).
- A writer shows `image/svg+xml` content only through `sanitizeSvg` (`src/svg/safe.ts`). The output of `sanitizeSvg` reads the same under an XML parser and under an HTML parser (PR #290).
- The run time of `sanitizeSvg` is linear in its input, and the sanitiser has a nesting limit and an element limit. The sanitiser drops each document type declaration. The sanitiser refuses an SVG `use` that names an element that holds a `use`. A refused opaque SVG gives a loss record, not a failed render. When `sanitizeSvg` refuses the SVG of a model writer at a limit, the render gives `E_LIMIT` that names the limit (R5-09).
- A writer writes each other type as escaped text, or leaves it out with a loss record. The other types include `text/html`, `text/javascript`, `application/javascript`, `application/xhtml+xml`, the XML types and widget JSON.
- The output context chooses the escape, never the declared type.

An embedded source renders only through the full pipeline of its input type: the reader, the limits, the sanitiser and the engine-page CSP. The pipeline of the `html` type makes a user page with script (engine design, section "Stages", the item "Content-Security-Policy" of "browser"). An embedded `html` source thus never uses that pipeline. The engine reads it into the outline of the `doc` vocabulary, or writes it as escaped text.

The URL rules are output rules, so a URL in any string, style text or open slot is covered (R2-09):

- Each SVG that a model writer makes goes through `sanitizeSvg`. The sanitiser also refuses a CSS `url()` that is not a fragment, `@import` and the other CSS loads.
- Each HTML page that a model writer makes carries the engine-page CSP `default-src 'none'`, with the exceptions of the same item of the engine design. No model writer makes a user page.
- The core has a value type `url`. Two functions of the engine in `src/svg/safe.ts` decide its forms: `linkUrlAllowed` for a link and `imageUrlAllowed` for an image (R4-12, R6-07, R7-06). The list "HTML to Markdown" of the section "HTML" of the engine design states the link rule. The list of release 1.3.1 states the image rule and names `imageUrlAllowed` (R8-13). PR #293 of that release is merged, so `main` holds the list. This record copies no list of schemes or image types.
- The model takes the forms of the engine release that the P1 design commit names, release 1.3.1 or a later one (R7-06). The core manifest holds them as a closed list, so the core freeze fixes them. The closed list is a frozen copy in `src/`, apart from the two functions (R8-13). A later engine release can thus change the two functions, and the manifest stays the same. A writer of that release then applies its own functions as an output filter. A target that they refuse becomes text with a loss record, never `E_INPUT`. A new form of the engine is a new value of the closed list, in a minor core version.
- The `url` check of the model also refuses a relative reference that starts with `//` or `\`. The check refuses a control character or a space at either end of a value (R5-12). The check refuses a tab or a line break at any place too. The check accepts a form of either list, and each writer filters a value by its use (R8-13). A `url` value of another form gives `E_INPUT`.
- A model writer of `md` follows the rules of the engine design for Markdown output (R6-07, R7-06). The rules are the list "HTML to Markdown", with the functions `linkUrlAllowed` and `imageUrlAllowed`. That list and its two functions decide the output forms of a URL, the escapes of a destination and the escapes of a label. The two writers of `md` thus keep one rule.
- The rules cover each place where a CommonMark or GFM reader can make a link or an element (R6-07, R7-06). The places are a link or image destination, also with angle brackets, and the text and the title of a link or an image. A code span, the text of a formula, a footnote, a reference definition and a table cell are places too. So is the body of a fenced block or of another block with raw content. Plain text in general is a place, with the plain text that a GFM reader links by itself.
- The list can have no rule for one of these places, or a rule that lets the place make a link or an element. The P4 design commit then changes the list first. The model writer and the HTML to Markdown converter then use the same rule.
- The writer takes the target of each link and each image only from a `url` value. A target of another form becomes text alone, with a loss record. The writer escapes each raw HTML text of a `doc` element.
- The writer writes an opaque SVG image through `sanitizeSvg`, and a checked raster image, as an asset file with an image link (R6-07). The form of the asset follows the converter. An image target can be a remote `http` or `https` URL, as in the converter. A reader of the `md` output can then load it.
- Each other output format writes a URL only from a `url` value, through the escape of the format (R5-12). A writer of a 3D format, such as `glb` or `usda`, writes no external reference. The writer embeds the data, or it drops the reference with a loss record.
- An engine page loads the pinned files of the engine design, such as Plotly and Three.js (R6-07). These URLs are resources of the engine, not URLs of a document. P5 states the rule for the text that an engine page gives to a library that reads markup.
- The engine never fetches a `url` value of a document. A fetch needs the options of the caller and `allowNetwork`, as for each other source.

### 12. Derived values

The model marks each value that the engine computes, such as a bound, a count or a sampled wave (change 4). The lossless return can then tell source content from a result.

- `derived` is `true` for a whole element, or a list of names. A name is a prop, a data key or the reserved word `ends`.
- A vocabulary declares each prop that can be derived, with the engine function that computes it (section 8). A document that marks another name as derived gives `E_INPUT`. The engine can thus compute each derived value.
- A derived value in an input document is untrusted (R1-10). The engine drops each derived value and computes it again. No check is skipped because of `derived`.
- A mismatch between a document value and the engine value gives one warning. The engine value wins. A model host that edits content and forgets a derived value thus gets a render, not a refusal.
- A derived number that `equal` finds equal to the engine value, within 2^−40 of the scale of section 5, gives no warning. Reason: the `Math` functions can give another last digit on Node and on Bun (R3-24, R4-16).
- A name that a stage makes and the source does not hold is a derived value of that stage. An example is the Graphviz name `%5` of an anonymous DOT subgraph.
- A derived value never sizes an allocation, a viewport or a raster.

### 13. The request part

The options of the request, such as a projection or a time window, go into a separate `request` part. The content holds only content of the source. One fact has one place: an axis takes its values from the content, and a request window stays in the request part (R1-09).

The request part is complete (change 10, R1-08):

- The request part holds each option that changes the content and that the option table of the pair accepts. Each `OptionSpec` of `src/options.ts` gets a flag that marks an option that changes the content (issue #282). A test derives the list from the flag.
- The engine writes the options `decision` of DMN, `signals` of VCD and `root` of SysML into the request part.
- An option of a lowering goes into the request part only when no level entry of its scope records the option (section 10, R6-10).
- A content value that comes from an option is in `request` only. Content does not copy the value. For example, the `title` option does not become the source prop `title`.
- The request part also records each configuration value that changed the content. Such values are the version of the TeX bundle, and the network policy when a network use changed the content.
- Each skip of the `lenient` option gives a loss record.

The request part has one direction (R1-08):

- On input, the request part is a record of the earlier render only. The engine never applies it as live options. The options of the caller and the configuration always win.
- A caller can replay the request of a document only with an explicit option. The normal option checks then apply.
- A view of section 16 uses the recorded request part set by set, with the rule of section 10 (R7-14). For each option set, the options of the caller replace the recorded set as a whole, never key by key (R3-25). A set of which the caller gives no option comes from the record. When the result fails the option check, the view uses the options of the caller alone. No limit, setting or network use comes from the request part.
- Engine settings never come from a document. The vocabulary loader refuses a request word that names a configuration key, a limit, a timeout or a network setting.

### 14. Loss records, coverage and positions

Each loss is a typed record (R1-16):

| Field | Meaning |
|---|---|
| `code` | A code from the closed list of a vocabulary, or a `core:` code. Each code has one text template. |
| `kind` | `loss`, `approximation` or `refusal`. |
| `stage` | `read`, `lower` or `write`. |
| `level` | On a record of the stage `lower`: the id of the node of its level entry (section 3, rule 5, R6-10). |
| `detail` | The values for the template. |
| `count` | The number of cases, at least 1. |
| `path` | Optional: `{id}` or `{pointer}` with an RFC 6901 JSON Pointer, to the nearest element that remains. The validator resolves the path. A path with no target gives one warning, as a `from` link with no target does (R6-10). |
| `position` | Optional: the source position of the first case. |

- The model stores only records of the stages `read` and `lower`. A writer makes its `write` records at render time.
- The free text of the `warnings` list comes from the records. The text stays byte-equal to the current text when a phase moves a reader to loss codes, except each value from the document (R5-15). Such a value gets the quote of section 17, so the quoting rule wins. A loss template holds document text only through the quote function, and a scan test fails on a template that does not.
- Losses and reports in an input document are content (R1-10). The engine never copies them into its own `warnings` or diagnostics.
- Engine warnings use a closed list of codes with text that the engine writes. Section 17 gives the rule for each quoted value.

Each reader knows what it drops (R1-17, R2-31, R3-26). Each reader gets an explicit drop list. The source-coverage walk counts bytes, so one rule covers text and binary formats:

- For each corpus source, the reader reports byte ranges. A range is mapped to a model place, mapped to opaque content, dropped with a loss record, or syntax. The opaque budget of the plan bounds the bytes that map to opaque content. The TeX text of `tikz` and the expressions of DMN, SCXML, CMMN and Modelica are thus not gaps.
- Syntax comes from a fixed list for each format, such as white space and delimiters. A comment, a header card or the 80-byte header of a binary STL is not syntax.
- A byte in no range is a gap, and a gap fails the gate. The default is thus a gap, so a reader cannot pass the gate with a drop that its parser never shows.
- A model place is a typed place: not opaque content, not an embed text and not a loss record. Section 11 counts opaque bytes.
- A parser of a third party gives no byte ranges. Such parsers serve `dot` (Graphviz), `step`, `iges` and `brep` (`occt-import-js`), `math` and `mathml` (MathJax) and `tikz` (TeX). The phase of each such type adds a tokenizer of its own with a mutant list, or states an opaque budget with a reason. The slice adds the DOT tokenizer.
- The DOT model holds the attributes as Graphviz resolves them. A default statement such as `node [shape=box]` maps to the props that it sets on each node.
- The no-cheat walk compares the model with the internal model of the reader as a bag of leaves. A closed and reviewed list names each leaf that a reader changes on purpose. The P1 design commit puts the walk into the design file.

Comments are a `core:comment` node, because SysML v2 treats comments as model elements (lead default of Q10). A comment between the values of an array, such as a Touchstone `!` line, is a `core:comment` node next to the array. Its field `at` names the place of the comment (R4-26). The field holds the id of the element with the array, the name of the array prop and the index of the next value.

A position has these rules (change 8, R1-26):

- A position has a `start` and an optional `end`. Each has a `line`, a `column` and an `offset`. At least one of `line` and `offset` is necessary. A `column` comes only with a `line`, as the section "Error positions" of the engine design states.
- A binary source, such as FITS, CDF, binary STL or GLB, uses `offset` only.
- `offset` counts from 0, after the BOM. Lines and columns count from 1.
- The unit of `column` and `offset` comes from the header field `positionEncoding`. The default `utf16` is the unit of the engine diagnostics. Another tool declares `utf8` or `bytes`, as LSP does.
- On input, a position is provenance only. A diagnostic uses a position from the document only when the source bytes are present and the offsets fall inside them.

### 15. The two forms

**The text form** is one JSON document. A person or a model host can read and write the text form (R1-25, R2-04):

- The text form has one encoding. No second profile leaves out fields or puts elements into columns. A model host that needs a small text asks for a view (section 16). A part of a model is a reserved option (section 18).
- An array is inline in the text form up to `maxInlineBytes`, default 1 MiB of text for each array. A larger array makes the text form refuse with a pointer to the container form. Reason: a large array costs tokens and adds no structure for a model host.
- A rule that does not protect a reader is a warning, not an error. An example is a vocabulary in the header with no use.
- A document over a limit gives `E_LIMIT` with a clear message, not a crash.
- A stream form (RFC 7464 JSON text sequence) is reserved as a framing of one text-form document (section 18).

**The container form** is one file with a fixed header, the JSON text, one binary section and an optional trailer, in that order. A chunk reference holds an offset and a length, never a path or a URL. The array survey gives 13 checks for each chunk before a stage runs. The checks cover the bounds, an element count that cannot overflow, alignment, overlap, an exact decoded length and a checksum. The byte specification below completes the checks (R1-23, R2-13, R3-05, R3-06). Each choice of the specification has one answer, and the conformance corpus holds hexadecimal test vectors in `test/corpus/model/container/`.

The header is 64 bytes. Each number of the header is little-endian.

| Bytes | Field | Rule |
|---|---|---|
| 0 to 7 | Signature | The hexadecimal bytes `89 53 43 4E 47 0D 0A 1A`. |
| 8 to 11 | Container version | The major version and the minor version, as two u16 numbers. The period rule of section 9 applies. An unknown major version gives `E_UNSUPPORTED`. |
| 12 to 15 | Flags | A u32. v1 defines no flag. In a file of the version of the reader or lower, a set bit gives `E_INPUT`. In a file of a higher minor version, an unknown critical bit (0 to 15) gives `E_UNSUPPORTED` that names the bit, and an unknown ignorable bit (16 to 31) gives one warning. An ignorable flag never changes which bytes a reader renders. |
| 16 to 31 | JSON region | Offset and length, as u64 numbers. The offset is 64. |
| 32 to 47 | Binary region | Offset and length, as u64 numbers. The offset is a multiple of 64. |
| 48 to 63 | Trailer region | Offset and length, as u64 numbers. A v1 writer writes 0 and 0. A v1 reader accepts a trailer only in a file of a higher minor version with an ignorable flag set. The reader checks the bounds of the trailer and never reads its bytes. The trailer never holds chunk data (section 18). |

The byte rules:

| Rule | Value | Reason |
|---|---|---|
| Check order | The signature, the version, the flags, the regions, the JSON text with the scanner, rows 1 to 5 of the reader table of section 9, the chunk references, then the decode of each chunk (R7-08). The first check that fails gives the error. Before the first decode, the reader adds the file length, the `decodedLength` of each chunk with a codec, 96 bytes for each value of a chunked `string` array and each counted copy (R4-08, R5-09, R6-09). A chunk makes at most one counted copy. The reader checks the sum against `maxArrayBytes`. A chunk with no codec is a view and adds nothing. In the manifest, rows 1 to 5, the chunk references and the charge of 96 bytes are core rules (R8-15). | Each file gives one error on each build. A file with an unknown critical flag gives the refusal that names the flag, not an error of a later region. |
| Lengths and offsets | u64. The reader reads each one with `getBigUint64` and checks it as a `BigInt` before it makes a number. | A 32-bit length stops at 4 GiB. |
| Largest file | `maxArrayBytes`, checked before the worker starts. The JSON region is also at most `maxModelBytes`. | The file is the input buffer, and `maxArrayBytes` counts the input buffer (section 17). |
| Regions | Inside the file, in the order of the header, with no overlap. No byte follows the last region. | Each byte of the file has a known role. |
| JSON region | Starts at offset 64. Holds the text form in UTF-8 with no BOM, then 0 to 63 spaces (0x20) up to the binary region. The length counts the spaces. The reader decodes with a fatal decoder: bad UTF-8 gives `E_INPUT` with its offset. | A reader finds the JSON text at a fixed offset. The pretty form and JCS can each fill the region. |
| Chunk start | A file offset that is a multiple of 64 | 64 bytes covers each data type and the alignment that Apache Arrow uses. |
| Padding | After each chunk, at most 63 zero bytes up to the next chunk or the end of the region. A byte that no chunk names and that is not padding gives `E_INPUT` with its offset. | The chunks and the padding tile the binary region exactly. |
| `maxChunks` | 65,536, a key of the limits table with a range up to 2^24 (R9-12) | The overlap check sorts by offset in O(n log n). A glb with 33,000 meshes renders natively, and its model needs 66,000 chunks. A caller can thus raise the key, as for `maxArrayElements`. A changed default is a minor change. The key versions with the core, not with the container (R5-16). |
| Chunk use | The byte ranges of two chunks never overlap. The columns of one record chunk share the chunk, and their field ranges inside the stride are disjoint. No chunk has length zero. An array with no value bytes, such as the shape `[0]`, holds `values: []`. | One change touches one array, and no byte reads as two types. |

Each byte of the file is thus named, or is padding. The content of a chunk is still bytes that the writer chose. A file can therefore also be a valid file of another format, such as ZIP. The design makes no claim against such a polyglot file. Hosts serve the container with its own MIME type and the header `X-Content-Type-Options: nosniff`, and never by sniffing.

A chunk reference has these fields. Each number is a JSON number of section 5.

| Field | Rule |
|---|---|
| `offset` | The offset of the chunk from the start of the file. |
| `length` | The count of stored bytes, from 1. |
| `decodedLength` | The count of bytes after the codecs, from 1. With no codec, the value equals `length`. |
| `codecs` | A list of codec objects `{name}`. v1 permits the empty list or the one object `{"name": "deflate"}`. |
| `endian` | `little` (the default) or `big`. |
| `checksum` | Necessary. `sha256:` and 64 lower-case hexadecimal digits: the SHA-256 of the decoded bytes. |

- `deflate` is the zlib format of RFC 1950, through `inflateSync` of `node:zlib` with `maxOutputLength` equal to `decodedLength` and `info: true`. The stream ends at the last byte of the chunk: a byte after the end of the stream gives `E_INPUT`. The `RangeError` of `node:zlib` for an output over the bound gives `E_LIMIT`. A `RangeError` of the runtime for an allocation gives `E_LIMIT` that names `maxArrayBytes` too (R9-12). Bun 1.4.4 refuses one `ArrayBuffer` of more than 2^32 bytes. An output shorter than `decodedLength` gives `E_INPUT`.
- The checksum covers the decoded bytes, so one array has one checksum in each container. Deflate gives other bytes on Node and on Bun (R3-24). A writer of the engine thus writes no codec by default, and its bytes do not depend on the runtime. A writer stores each NaN that it computes as the canonical NaN of section 10 (R5-05). A byte swap uses integer operations, never a float value. A writer copies stored values as bytes, never through a float element (R6-15).
- The typed arrays of JavaScript use the byte order of the platform. The reader thus makes one swapped copy of each big-endian chunk with values wider than one byte, and the copy counts against `maxArrayBytes` (R5-09). For a chunk with a codec, the reader swaps the inflate output in place. For a chunk that needs an alignment copy, that copy is the swapped copy (R6-09). The digest swaps the bytes in blocks of at most 1 MiB, with no full copy. Each build thus gives one result for one file.
- The caller gives the container as a `Uint8Array`, which can start at any `byteOffset`. When the start of a chunk in memory is not a multiple of its element size, the reader makes one copy that counts against `maxArrayBytes`. A `RangeError` from a view never occurs.
- A `string` array has two chunk references, `offsets` and `bytes`. The offsets are `uint32` values that start at 0, never decrease and end at the byte count, so an empty string is valid. The bytes are UTF-8. The reader decodes each string with a fatal decoder, so an offset inside a UTF-8 sequence gives `E_INPUT` (R4-08). When each string is empty, `bytes` is absent. A string array of more than 2^32 − 1 bytes gives `E_LIMIT`. A chunked `string` array counts 96 bytes for each value against `maxArrayBytes`, because the decode makes one string for each value (R5-09, R6-09). A decoded string of 12 characters took about 94 bytes on Bun. The P1 benchmark confirms the charge.
- `bool` is one byte for each value, 0 or 1, and another byte gives `E_INPUT` (R6-15). A mask is bit-packed in exactly ceil(n / 8) bytes, in the bit order of section 7. Its tail bits are zero, and a tail bit of 1 gives `E_INPUT`.
- A column can name a record chunk with `byteOffset` and `byteStride`, as a glTF accessor does. The checks cover each stride and offset. A stride smaller than the element gives `E_INPUT`.
- A reader finds each chunk reference by its JSON form alone, in each place of the text (R6-09). The places include opaque data, an unknown field, a lowered level that the reader drops and the dropped subtree of an embed. The reader checks and counts each such chunk. Only a chunk that the dropped subtree of an embed with source text names gives `E_INPUT` (section 11). Each vocabulary reserves the keys of the form, so a prop never has the form by chance.
- A reader does not interpret some places (R7-08). In such a place, the reader checks the bounds, the tiling and the overlap of each chunk. Such a chunk adds only its stored bytes to the pre-count, as a part of the file length (R8-15). The reader skips the decode and the checksum there, and does not read `codecs`. A later codec in such a place thus refuses nothing. The places are opaque data, an unknown field, a lowered level that the reader drops and an element of an unknown optional vocabulary. The digest decodes such a chunk in blocks only when it knows the codec, and counts the decoded bytes (section 10, R9-07).
- A match of the form allows extra keys (R7-08). A chunk form with a key of a reserved name, such as the chunk grid, gives `E_UNSUPPORTED` that names it.
- The model writer runs the file check of the reader on its output. The engine thus never writes a container that it refuses to read.
- Some byte choices are still open (R4-08). The P1 design commit gives each one answer and one bad vector. The choices are the empty binary region and the padding after the JSON text. The JSON forms of `chunks`, of a chunked mask and of a string array are choices too. So are a record chunk that two columns share and the limit id of each core bound. Such a record chunk gets one chunk reference, which each column names, so a reader finds one chunk and no overlap (R7-08).

The container comes with the risky slice of the plan, with a small FITS image as its first producer. FITS image values follow in P3 and meshes in P6. The engine reads the container into memory. A lazy read waits until a source can be larger than memory.

### 16. API delivery and the schemas as views

A caller asks for the model with two new output formats (R1-24):

- A text form format and a container format. Each format has its own MIME type. The lead defaults of Q6 are `model` with `application/vnd.scieng.model+json`, and `scng` with `application/vnd.scieng.model`.
- `model` and `scng` join `OUTPUT_FORMATS` only after the go of the plan (R2-35). Before the go, they exist only in tests.
- P5 adds `model` and `scng` as input types. Before P5, the model input is a test route only. The route is not in `INPUT_TYPES` and not in `capabilities()` (R2-10).
- A model input has the limits of section 17, never limits that a header field chooses.
- Before the go, the model limits have no configuration key. The test route sets them through an internal table. The keys join `SciengConfig` and the environment names only after the go (R3-30).
- The `model` output reserves options for a part of a model: a subtree, a depth limit and an element cap (section 18, R3-27). Each cut gives a loss record.

The schemas in `src/structure/schemas/` at P1 stay (P10-03). They are views of the model (owner decision Q2, R2-18):

- From P2, the readers write the model. One projection module for each schema makes the schema from the model.
- A view is a function `view(model, request)`. For each option set, `request` holds the options of the caller when the caller gives an option of the set (R7-14). Otherwise `request` holds the recorded set: the request part of the model, or the one record of a lowering (section 10, R6-10). The options of the caller replace a recorded set as a whole (section 13).
- A view reads only the meaning level. A view needs a model whose `source` names a type of the view, with each position that the view schema requires. Otherwise `json` gives `E_UNSUPPORTED` that names the missing part.
- `source.type` and the type in the `source` of an embed are open text (R7-12). The text has 1 to 32 characters: ASCII lower-case letters, digits, `-` and `_`. The core manifest holds no list of input types. A reader never refuses a document for an unknown type. A view of an unknown type gives `E_UNSUPPORTED` that names the type, and an embed of an unknown type gives one `core:error` element. A new input type thus needs no new core version (requirement R4).
- The `json` output format gives the schemas of P1. `json` never switches to the model.
- After P1, no new schema comes. A new input type gets a `model` pair. Before the go, only the test route has this pair (K10-03). The type gets a `json` pair only when one of the views of P1 fits (Q20).
- While the views are experimental, a view can widen its `source` list and add optional fields for a new type. The owner decides each case (Q21, R3-27). `molecule` for `mol` and `graph` for `bpmn` are candidates.
- At N0, compare `INPUT_TYPES`, each `json` pair of `PAIRS` and the source lists of the schemas (V10-01, V10-02). One source can have two views. A summary such as the PLY counts can have a pair without a schema. Name its route before the freeze. For a type with no such pair, the model is the only structure output unless a wider view fits.
- The pairs of `html` to `png`, `webp`, `jpeg` and `pdf` render the page itself in the browser. The model of an `html` source is the `doc` outline (section 11), so these four pairs stay native routes with no model route (R6-07). The capability answer of a model says so.
- Each pair with a model output gets the parity gate of the plan from P5 (R7-13). Otherwise the capability answer lists the pair as native only, with the reason. P4 decides the `md` pairs of `dmn`, `cad`, `html` and `ipynb`, the `pdf` of documents and `mathml`. P4 also maps the options `browser` and `downloadImages` of `html` to `md`, or keeps them native only.
- P5 decides the pages of `html` with Plotly, Three.js and notebooks, with item V6-10 of the register. P6 decides the pairs to `glb`, `stl`, `3mf`, `usda`, `usdz` and `dxf`, and the page rasters of the mesh and molecule types. P2 states the model of the Mermaid diagram types that need a browser, with the corpus files of `test/corpus/mermaid-browser/` (R9-13). For a mesh, parity covers point clouds and triangles. A pair that needs faces must give the same error code for a point cloud (V10-04).
- PR #291 marks `json` and `./schemas/*` as experimental, with a note in the README and the documents (owner decision Q1, issue #283). Release 1.3.0 is never published. The owner chose to publish release 1.3.1 in its place. PR #293 of that release is merged, and its change log marks them as experimental (R6-17). The views leave experimental at a release that the owner names. After that release, the semver rules of the engine decide each change of a view (Q19, R9-05). The model formats stay experimental until the core freeze. After the freeze, a vocabulary at version 0.y stays experimental, and the README names the stable vocabularies (section 9). A document is stable only when each item that it names is at 1.0 or higher. A domain vocabulary at 1.0 has a committed entry file and the break check of CI (section 9, R9-13). A vocabulary that only lowered levels name does not count, because a reader can drop such a level (R6-10). A document with a unit code thus stays experimental until `unit` goes to 1.0 at the P3 gate (R5-04).

### 17. Validation, limits and safety

The model reader is a reader of hostile input (R1-03, R2-05). These general rules apply to each part of the model:

- G1. The rules of the engine design for other readers apply to the model reader too.
- G2. Each walk over a model document is iterative, with an explicit stack. No walk uses the call stack in proportion to the depth. The validator builds a path string only for an error, from parent links. No writer calls `JSON.stringify` on a whole document. The text writer is iterative too.
- G3. The validator is a total function. A hostile document gives `E_INPUT`, `E_LIMIT` or `E_UNSUPPORTED`. The tests require zero `E_INTERNAL` results on the fuzz run and the bad corpus.
- G4. A field that an input document carries, but that the engine normally makes, is untrusted. The engine computes the field again, checks it, or ignores it.
- G5. Each limit has a default and a test at the limit and at the limit plus one. From the go, each limit that a caller can need to change has a configuration key with a range. A core rule has no key.

The scanner runs before `JSON.parse` (R1-09, R2-14, R3-20):

- The scanner is a full iterative RFC 8259 tokenizer with no dependency.
- The scanner decodes the escapes of each key and compares the decoded keys. A duplicate name in any JSON object gives `E_INPUT` at the line of the second name, as I-JSON (RFC 7493) requires. `{"label":"A","lab\u0065l":"B"}` thus gives `E_INPUT`.
- The duplicate check of one object with k keys costs at most O(k log k) on each runtime. A sort of the decoded keys is an example. The cost thus does not depend on the hash function of a runtime.
- The scanner checks for a lone surrogate after it decodes the escapes of a string. An escaped high surrogate and a raw low surrogate thus make one valid pair.
- The scanner refuses each text that `JSON.parse` refuses. The two never disagree on a token.
- The scanner checks each number lexeme (section 5).
- The scanner counts the JSON values and the JSON depth. A value is an object, an array, a string, a number or a literal. A key is not a value. The top value has depth 1. A text over `maxJsonValues` or over the JSON depth gives `E_LIMIT`, and `JSON.parse` never runs.
- The scanner gets a mutant list. The list includes the escape decoder.

Each engine text that holds text from a document follows one rule (R2-15, R3-20, R6-07). Such texts are messages, diagnostics, warnings, report records and the loss details in an output.

- The engine puts each value from a document in double quotes. A `\` goes before each `"` and each `\` of the value, so the value cannot close its quote.
- The escapes of the other characters and the cut of a long text follow the engine design (R6-07). The source is its section "The text of a warning", with the function `returnedWarning`. That section is the one source of the escaped characters, the form of an escape and the length of a text. The record copies none of its numbers. The escapes and the cut are rules of the output text, not of validity (R7-06). An engine release can thus change them, and no model document changes.
- `returnedWarning` runs once on each text, because its cut is not idempotent (R7-06). For a warning and a warning diagnostic of `check`, the model applies only the quote, and the API boundary of the engine applies the function. For each other text of the list above, the model applies the quote and then the function.
- A list in a message names at most 8 items, then the count of the others. A cycle of 1,000 ids thus gives a short message.
- A render gives at most `maxWarnings` warnings, then one warning "and K more".

Further rules:

- The core has a strict check. An unknown optional vocabulary gets a loose check with warnings (section 9).
- The validation report is data in the same model.
- Each validator rule has a rule id, and each rule id has at least one file in `test/corpus/model/bad/`. A rule that applies to several name slots has one file for each slot.
- A seeded fuzz harness with no dependency mutates good documents. Its dictionary holds the prototype names. The harness has depth and width amplifiers. The model reader gets a mutant list with a baseline.
- P1 writes a threat model and a new row of the Security table into the design file.

The model as an input calls the same limits as each native reader (R1-05, R2-19, R2-29, R3-19):

- Each stage exposes one limit function. The native reader and the model entry both call that function. A limit such as `maxCadNodes` thus applies to a model input too.
- Each limit has an id in one registry `LIMITS` of `src/`, with its stage, its key and its default. Each `E_LIMIT` error carries the id in an optional field `limit` of `RenderError`. The P1 design commit adds the field. The type of the `RenderError` constructor requires a limit id with the code `E_LIMIT`, so the typecheck finds each site with no id. A site that no phase has moved yet passes the id `unregistered`, which is not in `LIMITS` (R4-23). A committed list holds those sites, and the list only shrinks.
- The worker protocol carries the field `limit` to the parent, and `check` puts it into the `Diagnostic`.
- For a model input, `maxSourceBytes` bounds the content. The content is the UTF-8 bytes of each key, free text value and embedded source text, each byte once. A free text value is a `string` prop, a text of a `data` value or a `url` value (R8-07, R9-08). A `unitText`, a `string` array value and an opaque text are free text values too. Ids and type strings do not count here, and `maxModelBytes` bounds them. A native source and the content of a model thus have one bound of work. Reason: the work of the DOT layout grows with the content. The graph stage has no count limit of its own.
- A writer that flattens the uses counts the content of each placed copy again, before it expands, whatever stage it targets (R5-09, R6-08, R7-10). The SVG writer of a drawing level and a writer for the graph stage are such writers. The content of a copy is the JCS bytes of the subtree of its definition, with each number and literal (R8-07, R9-08). The content also holds the decoded bytes of each chunk that the subtree names. A resolved `byUse` value counts with the JCS bytes of its value. A later field thus needs no new entry of a list. The writer sums them with saturating products over the use graph, as for the instance count, against `maxSourceBytes`.
- A target stage can have an expansion limit of its own (R6-08, R7-10). The stage uses that limit in place of the count only when the limit also counts the bytes of the copied text. The DXF stage has such a byte budget for its text, `MAX_DXF_TEXT_BYTES` of release 1.3.1. PR #293 of the release is merged. The native route does the same. Each embed in a placed copy counts against `maxEmbeds` once for each copy.
- The budget of a model input is the limits of this section and the limits of each stage that renders the model. A header field, such as `source.type`, never chooses a budget.
- Each number that drives an allocation, a loop count or an output size has a mandatory range in the definition of its vocabulary and kind.

The memory of a model render has these rules (R2-05, R3-01, R3-02):

- The heap limit of the worker (`resourceLimits`) does not count the memory of an `ArrayBuffer`, as it does not count WebAssembly memory. The P1 design commit states the fact in the engine design (issue #287).
- `maxArrayBytes` counts each byte once: the input buffer of a container, and each byte that a reader or a stage allocates for array values. A decode, a swap copy, an alignment copy, a stage copy and the output buffer of the container writer count. A view into a counted buffer adds nothing.
- The default of `maxArrayBytes` is a quarter of `maxMemoryMb`, rounded down to a whole MiB. With the default `maxMemoryMb` of 2048, the default is 512 MiB. A value that a caller sets must be from 1 MiB to `maxMemoryMb` minus 16 MiB, or the configuration gives `E_CONFIG`.
- `maxMemoryMb` counts MiB (2^20 bytes), as `resourceLimits` does. For a model input and for a render to `scng`, the worker gets the heap limit `maxMemoryMb` minus `maxArrayBytes` in MiB, rounded up (R4-23).
- When that heap limit is under 16 MiB, the value of `MIN_MAX_MEMORY_MB` of `src/config.ts`, the render gives `E_LIMIT` that names `maxMemoryMb` before the worker starts. A heap limit of 2 MiB or less ends the whole Node process, so the check protects each render of a batch.
- On Node, the heap and the array memory of a model render thus stay inside `maxMemoryMb`. WebAssembly memory has its own bound of `maxMemoryMb` (engine design, invariant I2). On Bun, `resourceLimits` has no effect (`src/worker/run.ts`), so only the explicit counters bound a model render.
- A `Uint8Array` can be a view of a larger buffer. The parent copies such a view into a buffer of its own length before the worker starts (issue #289). The worker thus gets only the bytes of the file. The worker sends the output buffer of a container to the parent as a transfer, with no copy.

The size of a model and the size of its source are linked (R2-05):

- A model input has its own size key, `maxModelBytes`. The check before the worker uses `maxModelBytes` in place of `maxSourceBytes` for a model input.
- The model writer checks the same keys and core rules as the model reader. The engine thus never writes a model that it refuses to read with the same configuration. Over a limit, the write gives `E_LIMIT` that names the key.
- The model of a source can be much larger than the source. A DOT source like the corpus gave a model 2.6 times its size with no positions, and 4.9 times with positions. A 10 MiB DOT source of bare names, with 300,000 nodes, gave 70.4 MiB of model with no positions and 164 MiB with positions. An XYZ source gave a schema 15.9 times its size, because the engine computes the bonds.
- P1b measures the ratio of the kill criterion for each input type (R4-17). The ratio is the growth of the model over the growth of the source, from the generator of `kill.md`. P1b then states, for each type, the largest source whose model fits the defaults. A larger source still renders to each other format.

The limits table (the numbers are lead defaults that P1 confirms with a benchmark on Node and on Bun):

| Limit | Key | Default | What counts | Reason |
|---|---|---|---|---|
| Model text | `maxModelBytes` | 64 MiB | The text form, or the JSON region of the container | The default holds the model of a 10 MiB DOT source like the corpus, with positions (49.8 MiB). For DOT of short names with positions, the bound is 1.3 to 3.1 MiB, by the generator (R4-17). P1 confirms the heap and the time at the limit. |
| JSON values | `maxJsonValues` | 8,000,000 | Each object, array, string, number and literal of the text, counted by the scanner | `JSON.parse` kept about 64 bytes of heap for each value: 22.4 million empty objects took 1,429 MiB on Node. 8 million values thus take about 512 MiB. |
| JSON depth | none (core rule) | 32,768 | Nested JSON objects and arrays | One step of model depth takes at most 3 JSON levels. Elements in 5 scopes at the largest `maxModelDepth` of 1,024 thus need fewer than 16,000 levels. An unknown field and an opaque value can nest to the bound, so each walk is iterative (G2, R4-11). `JSON.parse` handled a depth of 10^6 on both runtimes. The worker protocol posts bytes, never a deep object: Node gives `messageerror` for a message deeper than about 4,000 levels. |
| Model depth | `maxModelDepth` | 288 for each id scope, range 1 to 1,024 | Children and levels in one scope. The root has depth 1, and each child and each level node adds 1 (R4-24). | `MAX_NESTING` of `src/nesting.ts` is 256, plus 32 for the root, the levels and the wrappers. The DOT reader gets the same nesting limit (issue #285). |
| Elements | `maxModelElements` | 1,000,000 | Each element of each level, embed and opaque subtree | A bound of the walk of each check. |
| One text value | `maxStringBytes` | 10 MiB | The UTF-8 bytes of one text or key | The same as `maxSourceBytes`: no text of an accepted source is longer than the source. |
| Ends of one relation | `maxEnds` | 1,024 | The ends | The limit bounds the end checks of a hyperedge. P1b confirms that no corpus relation comes near the limit. |
| Vocabularies in one document | `maxVocabularies` | 64 | Header entries over all scopes | The fit check used 23 vocabularies over all 177 samples. One document uses far fewer. |
| Id length | none (grammar) | 1,024 characters | Ids and axis names | A path form of a deep SysML usage fits. A longer path form becomes a hash (section 3). |
| Open-slot name length | none (grammar) | 256 code points | Open-slot keys | An open-slot key becomes an attribute name. |
| Axes in one scope | `maxAxes` | 1,024 | Declared axes on the path to the root | FITS permits at most 999 axes. |
| Rank of an array | none (core rule) | 32 | Dimensions | A bound of the work of each stage that reads a shape. NumPy 1 had the same limit. The reader writes a FITS array with more axes as its axes only (section 7, R6-12, R7-16). |
| One dimension or axis length | `maxArrayDim` | 2^31 − 1 | The length | The largest signed 32-bit count, as a bound of work. Node 22 holds a longer typed array, and Bun 1.4.4 holds one `ArrayBuffer` of at most 2^32 bytes (R9-12). A caller can raise the key (R8-10). An allocation that the runtime refuses gives `E_LIMIT` that names `maxArrayBytes`. A shape `[0, 2^60]` fails here. A FITS or CDF array with a longer axis gets the form of its axes (section 7, R7-16), and P3 states how that form holds the length. |
| Elements of one array | `maxArrayElements` | 2^31 − 1, with a range up to 2^53 − 1 | The exact product of the shape, computed with `BigInt`, also with no values (R9-12) | A bound of work, as the row above (R8-10). A caller can raise the key for a large FITS cube. The reader writes a larger CDF variable as its axes only (section 7, R6-12). |
| Array memory | `maxArrayBytes` | A quarter of `maxMemoryMb`, rounded down to a whole MiB: 512 MiB at the default | The container buffer, decodes, counted copies, 96 bytes for each value of a chunked `string` array, stage copies and the container output, each byte once (R6-09) | Array memory is outside the heap limit, so the worker heap gets `maxMemoryMb` minus this value. The range is 1 MiB to `maxMemoryMb` minus 16 MiB. |
| Container file | none (derived) | `maxArrayBytes` | The file bytes, before the worker starts | The file is the input buffer (section 15). |
| Chunks | `maxChunks` | 65,536, with a range up to 2^24 | Chunk entries | See section 15. A model of a scene with many meshes can need more chunks than the default (R9-12). |
| Inline array text | `maxInlineBytes` | 1 MiB | The text of one inline array | See section 15. |
| Use depth | `maxUseDepth` | 16 | Nested uses, and the length of a `path` | The same as `MAX_DXF_DEPTH`. |
| Instances | `maxExpansion` | 500,000 | Placed copies at each level of nesting, with repeats | The number of `MAX_DXF_EXPANSION`, in another unit (section 4). |
| Flattened cost | none (stage limit) | The limit of the target stage, or `maxModelElements` for a stage with no count limit | The cost units of section 4, for each element of each placed copy | A flattening writer has the budget of its stage, for example `maxCadFacets`. The graph stage has no count limit (R5-09). |
| Embeds | `maxEmbeds` | 64 | Embeds over the whole document, once for each placed copy (R5-09) | The same as `MAX_DIAGRAM_BLOCKS`. |
| Embed depth | `maxEmbedDepth` | 4 | Nested embeds | A fence in a Markdown document or in a notebook cell has depth 1. Depth 4 leaves room for later routes. |
| Model content | `maxSourceBytes` | 10 MiB | The UTF-8 bytes of each key, free text value and embedded source text, each byte once. A flattening writer counts the JCS bytes and the decoded chunk bytes of each copy, unless its stage limit counts the bytes of text too (R5-09, R6-08, R7-10, R8-07, R9-08). | The work of a stage grows with the content. A native source and a model thus have one bound. |
| Images | none (stage limits) | 4 MiB, sides of 8,192, 16,777,216 pixels; 256 images and 16 MiB for each document | Each shown raster image | The limits of the notebook stage (`src/ipynb/image.ts`, `src/ipynb/plan.ts`). |
| Errors in one report | `maxReportErrors` | 100, then one record "and K more" | Report records | A report grows with no bound otherwise. A 255 KB input gave a 150 MB report. |
| Warnings | `maxWarnings` | 100, then one warning "and K more" | Warnings of one render | The same as `MAX_DOCUMENT_WARNINGS` of the Markdown document. |
| Links of a lowered element | none (core rule) | 16 | `from` links | A lowered element keeps its sources, but a forged list stays small. |
| Quoted text | none (engine output rule) | The length of the section "The text of a warning" of the engine design | One engine text | A document cannot put long text for a model host into the engine texts (R6-07). An engine release can change the rule, and no model document changes (R7-06). |
| Items of a list in a message | none (engine output rule) | 8 | The items of one list in one message | A cycle of 1,000 ids gives a short message. An engine release can change the rule, and no model document changes (R8-13). |
| Digest time | benchmark | Under 5 s for a scope with one array of 512 MiB, and at each shape of the row "Validation time", on Node and on Bun (R5-05). The shapes include many level entries that name one input level (S9-07). | The digest of section 10, with the hash of the array bytes | The digest hashes the canonical bytes of each array as a stream, at about 1 GB/s on both runtimes. The decimal text of each float32 value took about 1 µs, so 512 MiB took about 140 s, over `timeoutMs` (R4-04). |
| Validation time | benchmark | Under 10 s at each byte and count limit, on Node and on Bun | Deep, wide, many-axes, many-values, many-keys-in-one-object and many-unknown-fields shapes | `timeoutMs` is 60 s by default. The validation stays a small part of it. One object with 5 million keys took 13.4 s on Node with an untuned scanner, so P1 measures this shape. |

The budgets of this table apply to the whole document, over all scopes and all levels. Only the model depth counts in each id scope. The P1 design commit gives each key of the table a range (G5, R4-23).

### 18. Reserved forward fields

The owner decided to reserve the names of Q11 now. Q11 names ragged and sparse arrays, codecs, the chunk grid, the footer index, alternatives, sampled values and the stream form. The lead added the other rows, and the column "Decided by" names the source of each row (R4-22). A row of Q11 refuses in a v1 reader, as Q11 states. The "v1 reader" column gives the action of a reader that does not implement the name. Each name can then come later as a minor version of the third sort (section 9). Each reserved name below is concrete, so the core manifest holds it, and a writer that uses it raises `minVersion` (R3-09).

| Reserved name | Purpose | v1 reader | Decided by | Theme |
|---|---|---|---|---|
| Array `layout`: `ragged`, `sparse`, `runEnd` | Arrays that are not dense and rectangular. `ragged` comes in P6 with the field `offsets`. | Refuses, as an unknown value of a closed list | Q11 for `ragged` and `sparse`; lead default for `runEnd` | R1-22 |
| Data types `float16`, `r<bits>`, and `complex64` and `complex128` before P3 | Half floats, raw bytes and complex values | Refuses, as an unknown value of a closed list | Lead default | R1-22 |
| Codec objects other than `{"name": "deflate"}`, the codec field `params`, and a list of more than one codec | Compression and filters. A chain of codecs needs a bound for each step. A parameter goes only into `params`, so a writer that uses one raises `minVersion` (R4-22). | Refuses, as an unknown value of a closed list or a reserved name | Q11 | R1-23, R2-13, R3-09, R4-22 |
| The array field `grid` | Arrays in many chunks, for reads of a part | Refuses | Q11 | R1-23, R3-09 |
| Footer index | The offset and the length of the JSON region in the trailer, for a writer that streams the JSON region after the binary region. The index never names chunk bytes. The index comes only with the critical flag of the next row (R4-22). | Refuses, through the critical flag of the next row | Q11 | R1-23, R2-13, R3-06, R4-22 |
| JSON region after the binary region | A writer that streams the chunks and writes the offsets last | Refuses, through a critical flag | Lead default | R1-23, R2-13 |
| `core:alternatives` element | A set of forms with an optional selection: USD variants, ipynb mime bundles, CAD configurations | Refuses, as an unknown kind | Q11 | R1-27 |
| The value form `samples` | Inline times or a time-axis reference, the values and an interpolation word: USD time samples. The form covers a prop and the steps of a `core:use`. A definition marks each prop that can hold samples with the reserved flag `sampleable`, and the flag has a `since` version. Such a prop has two value forms. | Refuses | Q11 | R1-27, R2-12, R3-09, R4-22 |
| Core kinds and core fields that the slice did not use and the keep-list does not name | The manifest marks them, and the freeze issue copies the list (section 9) | A 1.0 reader refuses each one, as a reserved name (R5-16) | Lead default (Q16) | R2-27, R3-10, R4-03, R5-03 |
| Stream form | A framing of one text-form document as an RFC 7464 sequence. Each line holds one element with `parent` and an order key, with each definition before its use. The assembled tree is the document: `equal`, the digest and each pointer apply to it. | Refuses: the stream form is not a document form of v1 (R5-17) | Q11 | R1-25, R3-27 |
| The header field `definitions` | A vocabulary definition inside a document | Refuses | Lead default (Q4) | R1-18, R3-09 |
| The options `pointer`, `depth` and `maxElements` of the `model` output | A part of a model: a subtree, a depth limit and an element cap, with a loss record for each cut | Refuses, as an unknown option | Lead default | R3-27 |
| Array steps of `core:use` on an `_instance` dimension | N instances in one use, counted as N instances (section 4) | Refuses | Lead default | R3-09 |
| The raster types `image/gif` and `image/webp` | Images through a header reader for each type | Writes escaped text, or leaves the content out with a loss record | Lead default | R3-16 |

## A small example of the text form

The example is a sketch for the review. The design names the final fields.

```json
{
  "scieng": { "version": "0.1", "minVersion": "0.1" },
  "vocabularies": {
    "graph": { "id": "graph", "version": "0.1", "minVersion": "0.1", "required": true }
  },
  "source": { "type": "dot", "bytes": 52 },
  "root": {
    "type": "graph:graph",
    "props": { "directed": true },
    "children": [
      { "type": "graph:node", "id": "a", "key": "a", "props": { "label": "A" },
        "position": { "start": { "line": 1, "column": 11, "offset": 10 }, "end": { "line": 1, "column": 12, "offset": 11 } } },
      { "type": "graph:node", "id": "b", "key": "b", "props": { "label": "B" } },
      { "type": "graph:edge", "ends": [{ "ref": "a", "role": "tail" }, { "ref": "b", "role": "head" }] }
    ]
  }
}
```

The example has no `losses` and no `request`, because a writer omits an empty list and an empty map. The node ids equal the keys, because `graph:node` is the key space of the `graph` vocabulary (section 3). The edge has no id, because nothing names it. Its id would be `graph.edge#0`.

## Rejected options

| Option | Reason |
|---|---|
| Keep 13 schemas and add more | The schemas already use different names for one concept. Each new type adds one more schema. The 13 schemas stay only as views of the model. |
| Retire the 13 schemas in P6 | The owner rejected the retirement (Q2). The views cost little, and a model host can still ask for the smaller schema. |
| Take RDF and JSON-LD as the model | The core holds only triples. Order, lists, relations with many ends and binary data need patterns. JSON-LD fetches remote contexts, which breaks the network rule of the engine. |
| Take the Pandoc AST as the model | The kinds are fixed, and the model holds documents only. The manual of Pandoc says that the model is less expressive than many formats. |
| Take netCDF, HDF5 or Zarr as the model | These models hold arrays well, but they have no graph and no document structure. |
| Take STEP and EXPRESS as the model | The standard has about 700 parts. The checks can be any procedure. The texts are for sale. |
| Take USD composition | One value can come from many layers. A reader and a model host cannot easily predict a value. The model takes schemas as data from USD, but not composition. |
| Take MLIR SSA values | The input types of the engine have no control flow. The model takes dialects and lowering from MLIR, but not SSA values. |
| A directory of files for arrays | A path can escape its folder. One file with offsets has no paths. |
| Procedural checks or regular expressions in definitions | A procedure in an input is not safe. A regular expression can take exponential time. |
| One extension slot for unknown fields | After an upgrade, one field has two places. Minor versions keep unknown fields in place (section 9). |
| Embedded vocabularies hoisted into the outer header | Two fences with the node `pump` need separate id scopes, and one bad fence must not refuse the document (section 11). |
| A tagged form for 64-bit numbers | A second encoding makes equality hard. One text form for each data type is simpler (section 5). |
| A compact profile with columns of nodes and edges | A second encoding of one content needs its own equality, references into rows and its own loss paths. The views give a small form for the plot family, and the reserved part option gives a part of a model (R2-04, R3-27, Q14). |
| A critical mark in the name of each later field | A minor version adds only fields that a reader can ignore, new values of closed lists or reserved names. A reader thus needs no mark (section 9). |
| Unicode ids with NFC and a list of refused categories | The categories depend on the Unicode version of the runtime, and look-alike letters still pass. ASCII ids and exact keys close both problems (section 3). |
| Always lower again and never reuse a stored level | The writer then throws away a layout of the source, such as BPMN DI, and each hand edit of a drawing (section 10). |
| Transpose column-major CDF values | A reversal of the dimensions holds the same values with no copy, as for FITS (section 7). |
| A units library | R12 permits no new runtime dependency. A closed table is data (section 6). |
| Apply the request part of an input document | A document must not choose its own options or engine settings (section 13). |
| Merge the options of the caller with the recorded request part, key by key | Two valid option sets can merge into a refused set. Each option set comes whole from the caller or whole from the record, and a refused result falls back to the options of the caller (sections 10 and 13, R3-25, R7-14). |
| Store the physical values of FITS | Each value needs a copy, and a BSCALE that is not a whole number gives back other stored integers. `scale` and `offset` keep the stored values (section 7, R3-12). |
| Keep `core:use` reserved until P6 | P1b and P2 map DXF with `core:use` before P6. The risky slice tries `core:use` instead (section 9, R3-10). |
| SysML typing as `core:use` | Typing places no copy. A SysML file of 987 bytes gave an instance count of 1,111,111, and a recursive part definition was a cycle. A `sysml` reference prop holds typing (section 4, R4-07). |
| A checksum of the stored bytes of a chunk | Two writers or two runtimes give other stored bytes for one array. The checksum covers the decoded bytes (section 15, R3-05). |
| The text of a float32 value as a float64 value | The text doubles the length of float32 data and shows digits that the source does not hold. The canonical float32 text is short and gives the same float32 value (section 5, R3-21). |
| The decimal text of each array value in the digest input | The text took about 1 µs for each float32 value, so an array of 512 MiB took about 140 s, over `timeoutMs`. The digest hashes the canonical bytes (section 10, R4-04). |
| Each base vocabulary that the slice used goes to 1.0 at the core freeze | P2 to P6 design these vocabularies after the freeze, so a fault would need a major version. Each base vocabulary goes to 1.0 at the gate of its phase (section 9, R4-02). |
| A heap limit of `maxMemoryMb` minus a fixed `maxArrayBytes` | For each `maxMemoryMb` up to 514, the heap limit is 2 MiB or less, and Node ends the whole process. The default is a quarter of `maxMemoryMb` (section 17, R3-01). |
| The options of a lowering in the digest input | The option tables differ between the pairs of one type, so a level of one pair was stale in each other pair. The level entry records the options of its lowering (section 10, R5-05). |
| One break for each changed vector or conformance file | One decision then counted once for each test file that it touched, and a deleted file counted nothing. A break counts one entry or one named rule (section 9, R5-01). |
| `draw` and `geom` go to 1.0 at the P2 gate | P6 designs the drawing level of each type after P2, so a fault would need a major version (section 9, R5-11). |
| A `DataView` or a swapped copy for a big-endian chunk, by build | The two builds gave two results for one file at the limit. The reader makes one counted copy (section 15, R5-09). |
| A changed expected output counts the unit that the corpus index names for its file | The count then depended on the reading of "holds" and on the order of the files. One new required field counted 30 units, and a second change lowered the count. The count reads only the manifest diff and the vector files (section 9, R6-01). |
| Words of the base vocabularies at 0.y in the core corpus | Each 0.y change of such a word then changed a result of the 1.0 corpus after the freeze. Each base vocabulary has a corpus of its own (section 9, R6-02). |
| `data` goes to 1.0 at the P2 gate | P3 designs the named values of FITS and CDF with `data` words, so a fault would need a major version (section 9, R6-03). |
| The recorded options never drive a new lowering | After an edit, the drawing then went back to the defaults, while the view kept the recorded options. The record drives both, after the option check (section 10, R6-10). |
| The count of a row is the diff of its two snapshots | A revert inside a row then failed the record check for good or lowered the count, and a later end snapshot could undo a fired row. The count of a row is the union of the units of its change records (section 9, R7-01). |
| Net the records of a row, so that a change and its revert cancel | The net needs an order of the records and a rule for each pair of records. The union is monotone and needs neither (section 9, R7-01). |
| A check inside each entry that it applies to | One decision about a shared check then counted once for each entry. Each check is one entry of the manifest (section 9, R7-02). |
| A frozen SVG route of a layout engine as a path of the core corpus | A new release of the layout engine or of a font would then change a result of the 1.0 corpus. The paths of a core file use only core code (section 9, R7-04). |
| The model `url` check calls the live functions of the engine | An engine release that drops a form would then make a valid 1.0 document invalid. The model takes the forms of a named release, and a writer filters its output (section 11, R7-06). |
| The digest input in the exact form that the model writer writes | An older writer drops each unknown field, so each cached drawing of a newer document was stale on each older reader. Unknown fields enter as stored (section 10, R7-07). |
| A hash of each section of the design file as a part of the manifest | Each edit of the text, such as an STE fix, then counted a unit and raised the core version. One decision counted once for each section that stated it. The hash only guards a link to a fix (section 9, R8-01). |
| A committed file of each snapshot, with a line in `SHA256SUMS` | A merge between the snapshot pull request and its tag then put a change in no row, and the file did not show the tagged tree. The kill job makes each snapshot at its tag (section 9, R8-02). |
| An id in the digest input for each reference that the reader knows | A reference prop of a later minor version then put an id into the input of a newer reader only. A closed list of fields decides each id (section 10, R8-06). |
| A box for an element of an unknown vocabulary in a drawing | The size and the place of the box would come from content that no check read. The writer draws no such element (section 10, R8-08). |
| The hash of a section at the two tags of a row guards a link to a fix | An STE edit of the section after the fix then made the link illegal, so an editorial edit counted a unit. A text change between two pull requests also passed each pull request check. The hash at the start tag of each row guards the link (section 9, R9-01). |
| The base of each pull request is the old state of its units | A split of one change into two pull requests then gave another count, and a revert of an add counted a unit. Each rule reads the start tree of the row (section 9, R9-04). |
| A later field enters the digest as stored on each reader | The text form of a known later field then differed between two readers, and an id swap behind it had no guard. A known field enters in the form of the model writer (section 10, R9-07). |
| The stored bytes of a chunk in the digest input | A codec or a repack then changed the digest of an unknown field. Each array form enters with the hash of its decoded bytes (section 10, R9-07). |
| A `view` event for each path of a file of a base corpus | A change of core code with no other effect then counted 0. Only the `json` path and the `svg` path of `draw` take the event (section 9, R9-05). |

## The open points

- **Who writes the model:** the owner decided on 2026-12-17. People, model hosts and tools write the model. Thus the text form must stay readable, and the container form holds large arrays.
- **A specification apart from the engine:** the owner decided on 2026-12-17. A separate specification does not come before phase P6. The design file of the engine holds the model. A separate specification can come after P6, when the model is stable.
- **Owner decisions.** The owner accepted the defaults of Q15, Q16 and Q22. The owner must still set up the controls of Q23. Q15 replaces the default of Q3. The other lead defaults stay as in the challenge register.

## Open risks

| Risk | Mitigation |
|---|---|
| The definition language grows into a second programming language. | A closed set of declarative checks and combinators. No procedure and no regular expression. |
| Too many vocabularies, with no shared words. | Base vocabularies first. A new vocabulary only for words that no base vocabulary has. |
| The versions of vocabularies drift. | `MAJOR.MINOR` with `minVersion`, the reader table of section 9, and a refusal of an unknown major version. |
| The text form becomes large for model hosts. | The views give a small form for the plot family only. For graph and molecule, a view is only 1.2 to 1.4 times smaller than the model. A model host with 200,000 tokens reads the model of a DOT source of about 0.2 MiB. The container form, the limits of section 17, a measured ratio for each type and the reserved part option of section 18 bound the cost (R3-27). |
| The model of a large accepted source is over `maxModelBytes`. | The write gives `E_LIMIT` that names the key. P1b states the largest source for each type. The other output formats still work. |
| The ids of elements with no key move after an insertion. | Accepted. An element with a key keeps its id. A diff tool matches elements with no key through their content. |
| A lowering loses meaning. | The higher level stays next to the lower level. A placeholder and a loss record mark each element with no conversion. |
| The core freezes before the hard areas are tried. | The second fit check, the security gates, the risky slice and the pilot come before the core freeze. A core kind or field that the slice does not use becomes a reserved name. The base vocabularies stay at 0.y until the gate of their phase (R4-02). A kill criterion can stop the work. |
| A drawing level of a model input differs from its meaning. | Accepted: a hand edit of a drawing has this form. A level is content and passes each sanitiser. The threat model lists the risk (R3-11). |
| A value from a `Math` function differs in the last digit between Node and Bun. | A derived number compares within a tolerance. The container writer writes no codec by default, and the checksum covers decoded bytes (R3-24). |
| The move of the warnings to loss records is large. | Each phase moves the readers that it touches. The `warnings` text stays byte-equal. Each phase issue estimates the files and the mutant rebase. |
| A change record links a changed result to a fix of the code, with no unit. | The link names an anchored section of the design file. The pull request changes no manifest entry and no vector, and adds a test that fails before the fix. The hash of the section must be the same at the base, at the head and at the start tag of each row that holds the record (R7-03, R9-01). Otherwise an erratum record adds a unit. No check can prove that the fix serves the section, so the owner reviews each link that the kill job prints. |
| After the freeze, a pull request changes the text of a rule, and a later pull request fixes the code to the new text. | An edit of the design text alone is not a break and needs no record and no version (R8-01). A fix changes no manifest entry and no vector, so a fix cannot change a frozen entry. The kill job prints the diff of the core section between the two tags of each row, and each link to a fix with its section text (R9-01). The owner reviews each pull request as a code owner (Q23, R7-03). |
| A view or a writer of a base vocabulary changes after the gate of the vocabulary. | The planned event `view` lets the result of a view path change (R8-05, R9-05). The pull request changes no manifest, no vector, no stored hash, no result of a core path and no file of the folder of a vocabulary after its 1.0 gate. The kill job prints the link. |
| A host writes a later field of a vocabulary in a form that the model writer does not write. | Accepted. An older reader then reads another digest and lowers again, with a loss record. A document that the engine wrote gives one digest on each reader (section 10, R9-07). |
| A swap of the ids of two elements behind a reference prop of a later minor version keeps the digest. | Accepted. Only the fields of the closed list decide ids, so each reader computes one digest. The drawing stays current, as after a hand edit. The next major version puts the prop into the list (section 10, R9-07). |
| A record names a unit that the row already counts, for a second decision. | Accepted. The count never falls, and the kill job prints each record with its units and the files that link to each unit. The owner reviews the list (R9-10). |
| A change of meaning that no render path of the corpus shows. | The four paths of a core file and the views of a base corpus show the common cases, such as a changed default or formula. A meaning that no path computes stays a risk, and the owner reviews each change record (R7-04). |
| Some facts of the surveys are not checked. | Each such fact is marked in its survey. The design checks each fact that it uses against a primary source. |
| The texts of GQL, STEP, PRC and PDF/E are for sale. | The model takes ideas only and copies no text. |

## Findings for the engine now

The research and the review found these points in the code. Each point is independent of the model.

- Three schemas hold request options in the content: `map.projection`, `graph.diagram` and `waveform.window`. The views keep these fields. The model puts the options in the request part.
- Some readers drop content with no warning (item N2 of the challenge register, issue #281). Examples are the waypoint names of `gpx`, the `<title>` of `html` and the header of binary STL. The `gpx` reader warns for the elevation and the time of each point since PR #279.
- Some `json` outputs do not record each option that changes the content, for example the `view` option of `touchstone` (item N3, issue #282). `OptionSpec` has no flag that marks such an option.
- The prototype validator of the fit check is not for reuse. Prototype names and deep nesting crash it (item N8).
- `dot` to `json` with 3,000 nested subgraphs gives `E_INTERNAL` from the Graphviz WASM. 1,000 nested subgraphs work. The DOT reader has no nesting limit below that depth (item N9, issue #285).
- The engine design states that the heap limit of a worker does not count WebAssembly memory. The design does not state the same fact for an `ArrayBuffer`. The current readers bound typed arrays through count limits, such as `maxCadFacets` (item N10, issue #287).
- `render` has no general cap on its `warnings` list (item N12, issue #288).
- A `Uint8Array` source that is a view of a larger buffer reaches the worker by structured clone. The clone copies the whole buffer on Node and on Bun, past the check of `maxSourceBytes` (item N13, issue #289).
- The current engine had an SVG sanitiser gap. PR #290 fixed the gap and is merged (item N14, closed).
- The run time of `sanitizeSvg` grows with the element count times the depth. The sanitiser has no element limit and no bound on the fan-out of SVG `use`. The image check of the notebook stage does not apply to a raster image inside SVG content (item N15). Release 1.3.1 changes the sanitiser, and its PR #293 is merged. Item N15 thus measures the cost again on `main` (R6-17).
- The `Math` functions give another last digit on Node and on Bun for some inputs. `cellVectors` of `src/molecule/cell.ts` gave other cell vectors for 9 of 244 triclinic cells (item N16).
- The engine has no DOT parser of its own. The structure of `dot` comes from Graphviz, with no byte ranges, so the slice adds a DOT tokenizer (section 14).
- `dot` to `json` drops each attribute whose name starts with `_`, with no warning (item N19, issue #281).

## The fit check

The fit check ([`fit-check.md`](fit-check.md)) tested the core against the 13 original schemas. The check used 177 real outputs of the engine from 27 input types. Each output passed the strict check, the lossless return and the walk that finds content with no typed place. The core held each schema only with 13 changes. The owner accepted the 13 changes on 2026-12-17, each with the note of the lead. PR #279 mapped three new schema fields, and the check is back at 177 of 177.

These 177 cases stay as the evidence of the first check. They do not cover all the pairs at P1. The N0 inventory includes the dataset view of netCDF classic, HDF5 and netCDF-4, and the views of DICOM and LAS. New cases use the input kind of the registry, with both forms of DXF (V10-03).

| No. | Change | Section of this record |
|---|---|---|
| 1 | `ends` is a field of each relation kind. Each end can have properties. A property can hold a typed reference. | 2, 4 |
| 2 | `id` is a handle of the document. The identifier of the source is `key`. | 2, 3 |
| 3 | An array form with no values, for data that the engine does not read. | 7 |
| 4 | A field `derived` lists the derived names, or is `true` for a whole element. | 12 |
| 5 | An array has an optional unit. | 7 |
| 6 | An inline 64-bit whole number is a decimal text. `NaN`, `Infinity` and `-Infinity` are texts. | 5 |
| 7 | An array has an optional validity mask. The closed list of data types has `string` and `bool`. | 7 |
| 8 | In a position, only the start is necessary. | 14 |
| 9 | An axis is in scope in the subtree of its parent. A small vector can use a local dimension name. Axes and tables are core forms. | 7 |
| 10 | The request part holds each option that changes the content. | 13 |
| 11 | An open slot declares the type of its values. | 8 |
| 12 | `chart` is a base vocabulary: figure, axis and trace. | 8 |
| 13 | The `unit` vocabulary defines units. A unit or a frame can apply to a whole subtree. | 6 |

No current schema holds levels, the container form, loss records, embedded sources or definition with use. The second fit check (P1b) and the risky slice test these parts before the core freeze. A core kind or field that no part of the risky slice uses becomes a reserved name (sections 9 and 18). A use in P1b does not count.

## Next step

The owner accepted the defaults of Q15, Q16 and Q22. The owner must still set up the controls of Q23. The owner signs the kill criterion in `signatures/kill.md` before P1 starts. Phase P1 then starts with the design of the core in the design file, in its own commit. After P1, the plan gives this order. The second fit check, the security gates and the risky slice come first. The pilot, the go or no-go and the core freeze follow.

## History

| Date | Event | Sections changed |
|---|---|---|
| 2026-12-17 | The owner accepted the record. | All. |
| 2026-12-17 | The fit check passed with 13 changes, and the owner accepted each change. | 2, 3, 4, 5, 6, 7, 8, 12, 13, 14 (changes 1 to 13). |
| 2026-12-17 | Round 1 of R1 (issue #278) changed the record. The owner decided Q1, Q2, Q11 and Q12. | See the first table below. |
| 2026-12-17 | Round 2 of R1 changed the record. The owner decided Q13: the review stops only after a round with zero critical and zero high findings. | See the second table below. |
| 2026-12-17 | Round 3 of R1 changed the record. Round 3 had 13 high findings, so round 4 follows (Q13). | See the third table below. |
| 2026-12-17 | Round 4 of R1 changed the record. Round 4 had 3 high findings, so round 5 follows (Q13). | See the fourth table below. |
| 2026-12-17 | Round 5 of R1 changed the record. Round 5 had 3 high findings, so round 6 follows (Q13). | See the fifth table below. |
| 2026-12-17 | Round 6 of R1 changed the record. Round 6 had 2 high findings, so round 7 follows (Q13). | See the sixth table below. |
| 2026-12-17 | Round 7 of R1 changed the record. Round 7 had 1 high finding, so round 8 follows (Q13). | See the seventh table below. |
| 2026-12-17 | Round 8 of R1 changed the record. Round 8 had 3 high findings, so round 9 follows (Q13). | See the eighth table below. |
| 2026-12-18 | Round 9 of R1 changed the record. Round 9 had 1 high finding, so the stop rule of Q13 is not met. The owner paused the review after round 9, and the record is a draft. Round 10 comes before phase P1 starts. | See the ninth table below. |
| 2026-12-26 | Round 10 met the stop rule of Q13. The owner accepted the defaults of Q15, Q16 and Q22. Q23 stays open. | See the tenth table below. |

The sections that round 1 of R1 changed, with the themes of the challenge register:

| Section | Themes |
|---|---|
| Summary | R1-15, R1-19, R1-23 |
| 1. The document and its header | R1-01, R1-18, R1-26 |
| 2. The element | R1-10, R1-13, R1-14, R1-15 |
| 3. Names and identity | R1-02, R1-12, R1-13 |
| 4. Relations, references, definition and use | R1-04, R1-14 |
| 5. Values, numbers and equality | R1-11 |
| 6. Units and time | R1-19 |
| 7. Axes, arrays and tables | R1-05, R1-09, R1-20, R1-21, R1-22 |
| 8. Vocabularies and the definition language | R1-18 |
| 9. Versions | R1-01, R1-29 |
| 10. Levels and lowering | R1-15 |
| 11. Opaque content, embedded documents and content with effects | R1-06, R1-07 |
| 12. Derived values | R1-10 |
| 13. The request part | R1-08, R1-09 |
| 14. Loss records and positions | R1-10, R1-16, R1-17, R1-26 |
| 15. The two forms | R1-23, R1-24, R1-25 |
| 16. API delivery and the 13 schemas as views | R1-24, R1-28, R1-32 |
| 17. Validation, limits and safety | R1-03, R1-04, R1-05, R1-09 |
| 18. Reserved forward fields | R1-18, R1-22, R1-23, R1-25, R1-27 |
| Rejected options, open points, open risks | R1-01, R1-07, R1-11, R1-19, R1-25, R1-29, R1-31, R1-32 |
| Findings for the engine now | R1-08, R1-17 |

The sections that round 2 of R1 changed, with the themes of the challenge register:

| Section | Themes |
|---|---|
| Status, Summary | R2-11, R2-12, R2-13, Q13 |
| 1. The document and its header | R2-01, R2-07 |
| 2. The element | R2-07, R2-11, R2-20, R2-22 |
| 3. Names and identity | R2-02, R2-03, R2-22 |
| 4. Relations, references, definition and use | R2-02, R2-16, R2-17, R2-21 |
| 5. Values, numbers and equality | R2-14 |
| 6. Units and time | R2-12, R2-21 |
| 7. Axes, arrays and tables | R2-20, R2-22, R2-23 |
| 8. Vocabularies and the definition language | R2-11, R2-16, R2-19, R2-21, R2-22 |
| 9. Versions | R2-01, R2-27 |
| 10. Levels and lowering | R2-07, R2-11 |
| 11. Opaque content, embedded documents and content with effects | R2-02, R2-06, R2-07, R2-08, R2-09, R2-24 |
| 12. Derived values | R2-07 |
| 13. The request part | R2-18 |
| 14. Loss records, coverage and positions | R2-02, R2-23, R2-24, R2-31 |
| 15. The two forms | R2-04, R2-13, R2-23 |
| 16. API delivery and the 13 schemas as views | R2-10, R2-18, R2-35 |
| 17. Validation, limits and safety | R2-05, R2-06, R2-14, R2-15, R2-16, R2-19, R2-29, R2-30 |
| 18. Reserved forward fields | R2-01, R2-12, R2-13, R2-27 |
| Example, rejected options, open points, open risks | R2-01, R2-02, R2-03, R2-04, R2-05, R2-11, R2-23 |
| Findings for the engine now | R2-05, R2-33 |

The sections that round 3 of R1 changed, with the themes of the challenge register:

| Section | Themes |
|---|---|
| Status, Summary | R3-35 |
| 2. The element | R3-04, R3-11, R3-35 |
| 3. Names and identity | R3-03, R3-04 |
| 4. Relations, references, definition and use | R3-10, R3-11, R3-18 |
| 5. Values, numbers and equality | R3-05, R3-21, R3-24, R3-35 |
| 6. Units and time | R3-22, R3-23 |
| 7. Axes, arrays and tables | R3-05, R3-12, R3-23 |
| 8. Vocabularies and the definition language | R3-04, R3-08, R3-10, R3-11, R3-35 |
| 9. Versions | R3-07, R3-08, R3-09, R3-10 |
| 10. Levels and lowering | R3-11 |
| 11. Opaque content, embedded documents and content with effects | R3-04, R3-15, R3-16, R3-17 |
| 12. Derived values | R3-24, R3-26 |
| 13. The request part | R3-25 |
| 14. Loss records, coverage and positions | R3-23, R3-26 |
| 15. The two forms | R3-02, R3-05, R3-06, R3-24 |
| 16. API delivery and the 13 schemas as views | R3-07, R3-27, R3-30 |
| 17. Validation, limits and safety | R3-01, R3-02, R3-10, R3-11, R3-16, R3-19, R3-20, R3-30 |
| 18. Reserved forward fields | R3-06, R3-09, R3-10, R3-16, R3-27 |
| Example, rejected options, open points, open risks | R3-01, R3-04, R3-05, R3-10, R3-11, R3-12, R3-21, R3-24, R3-25, R3-27 |
| Findings for the engine now | R3-02, R3-15, R3-16, R3-24, R3-26, R3-34 |
| Next step | R3-32, R3-35 |

The sections that round 4 of R1 changed, with the themes of the challenge register:

| Section | Themes |
|---|---|
| Status, Summary | R4-26, R4-27 |
| 2. The element | R4-26 |
| 3. Names and identity | R4-06 |
| 4. Relations, references, definition and use | R4-07, R4-26 |
| 5. Values, numbers and equality | R4-09, R4-16, R4-25, R4-26, R4-27 |
| 6. Units and time | R4-15, R4-26 |
| 7. Axes, arrays and tables | R4-09, R4-26 |
| 8. Vocabularies and the definition language | R4-02, R4-07, R4-16, R4-26 |
| 9. Versions | R4-01, R4-02, R4-03, R4-24, R4-27 |
| 10. Levels and lowering | R4-04, R4-05, R4-06 |
| 11. Opaque content, embedded documents and content with effects | R4-12, R4-14, R4-26, R4-27 |
| 12. Derived values | R4-16 |
| 14. Loss records, coverage and positions | R4-26, R4-27 |
| 15. The two forms | R4-08, R4-23 |
| 16. API delivery and the 13 schemas as views | R4-27 |
| 17. Validation, limits and safety | R4-04, R4-11, R4-17, R4-23, R4-24 |
| 18. Reserved forward fields | R4-03, R4-22 |
| Rejected options, open points, open risks | R4-02, R4-04, R4-07, R4-19 |
| Findings for the engine now | R4-27 |
| The fit check, Next step | R4-03, R4-19 |

The sections that round 5 of R1 changed, with the themes of the challenge register:

| Section | Themes |
|---|---|
| Status, Summary | R5-17 |
| 3. Names and identity | R5-06 |
| 4. Relations, references, definition and use | R5-07, R5-09 |
| 6. Units and time | R5-03, R5-04 |
| 7. Axes, arrays and tables | R5-05, R5-16 |
| 8. Vocabularies and the definition language | R5-05, R5-09 |
| 9. Versions | R5-01, R5-03, R5-04, R5-11, R5-16 |
| 10. Levels and lowering | R5-05, R5-11 |
| 11. Opaque content, embedded documents and content with effects | R5-09, R5-12, R5-16 |
| 14. Loss records, coverage and positions | R5-15 |
| 15. The two forms | R5-05, R5-09, R5-16 |
| 16. API delivery and the 13 schemas as views | R5-04, R5-17 |
| 17. Validation, limits and safety | R5-05, R5-09 |
| 18. Reserved forward fields | R5-03, R5-16, R5-17 |
| Rejected options | R5-01, R5-05, R5-09, R5-11 |

The sections that round 6 of R1 changed, with the themes of the challenge register:

| Section | Themes |
|---|---|
| Status, Summary | R6-17 |
| 3. Names and identity | R6-11 |
| 4. Relations, references, definition and use | R6-13 |
| 5. Values, numbers and equality | R6-01 |
| 6. Units and time | R6-14 |
| 7. Axes, arrays and tables | R6-12 |
| 8. Vocabularies and the definition language | R6-03, R6-13 |
| 9. Versions | R6-01, R6-02, R6-03, R6-06, R6-10, R6-14 |
| 10. Levels and lowering | R6-10, R6-11, R6-15 |
| 11. Opaque content, embedded documents and content with effects | R6-07 |
| 13. The request part | R6-10 |
| 14. Loss records, coverage and positions | R6-10 |
| 15. The two forms | R6-09, R6-15 |
| 16. API delivery and the 13 schemas as views | R6-07, R6-10, R6-17 |
| 17. Validation, limits and safety | R6-07, R6-08, R6-09, R6-12 |
| Rejected options, open risks | R6-01, R6-02, R6-03, R6-10 |
| Findings for the engine now | R6-17 |

The sections that round 7 of R1 changed, with the themes of the challenge register:

| Section | Themes |
|---|---|
| Status, Summary | R7-01 |
| 1. The document and its header | R7-12 |
| 2. The element | R7-07 |
| 3. Names and identity | R7-05, R7-16 |
| 4. Relations, references, definition and use | R7-16 |
| 5. Values, numbers and equality | R7-04 |
| 6. Units and time | R7-16 |
| 7. Axes, arrays and tables | R7-16 |
| 8. Vocabularies and the definition language | R7-15 |
| 9. Versions | R7-01, R7-02, R7-03, R7-04, R7-05, R7-15, R7-16 |
| 10. Levels and lowering | R7-02, R7-07, R7-14, R7-16 |
| 11. Opaque content, embedded documents and content with effects | R7-06 |
| 13. The request part | R7-14 |
| 15. The two forms | R7-08 |
| 16. API delivery and the 13 schemas as views | R7-12, R7-13, R7-14 |
| 17. Validation, limits and safety | R7-06, R7-10, R7-16 |
| Rejected options, open risks | R7-01, R7-02, R7-03, R7-04, R7-06, R7-07, R7-14 |

The sections that round 8 of R1 changed, with the themes of the challenge register:

| Section | Themes |
|---|---|
| Status, Summary | R8-01 |
| 5. Values, numbers and equality | R8-12 |
| 7. Axes, arrays and tables | R8-10 |
| 9. Versions | R8-01, R8-02, R8-03, R8-04, R8-05, R8-12, R8-15 |
| 10. Levels and lowering | R8-06, R8-08, R8-09, R8-12 |
| 11. Opaque content, embedded documents and content with effects | R8-13 |
| 15. The two forms | R8-15 |
| 17. Validation, limits and safety | R8-07, R8-10, R8-15 |
| Rejected options, open risks | R8-01, R8-02, R8-05, R8-06, R8-08 |

The sections that round 9 of R1 changed, with the themes of the challenge register:

| Section | Themes |
|---|---|
| Status, Summary | R9-01 |
| 9. Versions | R9-01, R9-03, R9-04, R9-05, R9-13 |
| 10. Levels and lowering | R9-07, R9-13 |
| 11. Opaque content, embedded documents and content with effects | R9-13 |
| 15. The two forms | R9-07, R9-12 |
| 16. API delivery and the 13 schemas as views | R9-05, R9-13 |
| 17. Validation, limits and safety | R9-08, R9-12, R9-13 |
| Rejected options, open risks | R9-01, R9-04, R9-05, R9-07, R9-10 |
| Findings for the engine now | R9-13 |

The sections that round 10 of R1 changed, with the themes of the challenge register:

| Section | Themes |
|---|---|
| Status, Summary, History | R10-04 |
| 10. Levels and lowering | R10-05 |
| 16. API delivery and the schemas as views | R10-03, R10-06, R10-10, R10-12 |
| The open points, the next step | R10-07 |
| The fit check | R10-10, R10-11 |

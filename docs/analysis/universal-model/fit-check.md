# Fit check: the accepted core against the 13 schemas of the json output

**Status:** research result for issue [#269](https://github.com/danielsimonjr/sciengjs/issues/269), before phase P1. **Specification of the check:** [`decision.md`](decision.md), the accepted structure of the core.

## Result in short

- The prototype maps 177 real `json` outputs of the engine into the core and back.
- 177 of 177 core documents pass the strict validator.
- 177 of 177 documents come back exactly equal to the original output (lossless return).
- 177 of 177 documents pass the "no cheating" walk. No part of a schema is a JSON text, a blob or an untyped bag.
- The core holds the 13 schemas, but only with 13 changes to the decision record. The section "Changes the core needs" lists each change.
- The two largest changes are these. The core `id` cannot be the source identifier: 24 of 35 graph groups share their identifier with a node. The array form cannot describe an array with no values, so FITS and CDF data use axes and type words in place of an array.

## Method

### The prototype

The prototype is TypeScript that Bun runs. The prototype is in the folder `trials/t7-universal-fit/` of the repository:

| File | Purpose |
|---|---|
| `core.ts` | The types of the core and the strict validator. |
| `vocab.ts` | The vocabularies as data: kinds, typed properties, relation roles, allowed children, data words, request words, open slots. |
| `mappings.ts` | `toCore` and `fromCore` for each of the 13 schemas. |
| `gen.ts`, `gen-cad.ts`, `gen-opts.ts` | The sample generators. They call `render` of `src/index.ts` with the format `json`. |
| `check.ts` | The checks, for each sample. The script writes `results.json` and the core documents in `core/`. |
| `sanity.ts` | The negative controls: mutations that each check must catch. |
| `stats.ts` | The counts of this report. |
| `run-all.sh` | Runs all the scripts in order. |

The folder also holds the 3 own CAD sources in `own-cad/`. The scripts write the samples, the core documents and the results into the folder, and git ignores these files. To run the check again, do these steps:

1. Install Bun and run `bun install --frozen-lockfile` in the repository.
2. Run `trials/t7-universal-fit/run-all.sh`.

The prototype changes no other file of the repository. The prototype is research code, not engine code.

### The core of the prototype

The prototype follows the sections of the decision record:

- A document has the header `scieng` (version and minimum version), `vocabularies` (used and required), `source`, `root`, an optional `request` part and a `losses` list.
- A node has `type`, `id`, `children`, `props`, `data`, `levels` and `position`. The prototype adds `derived` (see change 4).
- A relation kind holds its ends in the reserved property `ends`, as the example of the decision record does. Each end has `ref`, `role` and an optional `port`.
- A value is a number, a text, a boolean, a quantity (`value` and `unit`), an inline array or an opaque field (`language` and `text`).
- An inline array has `dtype`, `shape`, `dims`, an optional `fill` and its `values`. The prototype adds `unit` and `mask` (changes 5 and 7).
- An axis is an element of kind `data:axis`, with `name`, `length` or `symbol`, `coordinates`, `start` and `step`, and `unit`, `epoch` and `calendar`.
- A table is an element of kind `data:table`, with columns of kind `data:column` and one row axis.

### The strict validator

The validator refuses each of these faults:

- a field of a document, of a node, of an end or of an array that the core does not have;
- an unknown core version, an unknown vocabulary or an unknown vocabulary version;
- a required vocabulary that is not in the used list, or a used vocabulary with no use;
- a `type` that is not of the form `vocab:kind`, or a kind that its vocabulary does not define;
- a property that the kind does not define, or a value of the wrong type;
- a child kind that the parent kind does not allow;
- an id that is not unique, or an end whose `ref` names no element;
- a role that the relation kind does not define;
- a data key or a request key that is not namespaced, or whose vocabulary does not define the word;
- an array whose value count is not the product of the shape, or whose `dims` count is not the rank;
- a value that does not fit the `dtype`, for example a text in an `int16` array;
- an array dimension with the name of an axis in scope, but a different length;
- an axis with both a length and a symbol, or with neither;
- a table column that does not use the row axis of the table;
- a derived mark that names no property;
- a loss record without `code`, `detail`, `path` and `count`.

The validator runs on the JSON text of each core document, not on objects in memory.

### The lossless return

For each sample, the check compares `fromCore(toCore(x))` with `x`. The comparison is `isDeepStrictEqual` of Node. The key order of an object does not count, and the order of a list counts. The check normalises nothing else.

The check does not store the fields `schema` and `version`. `fromCore` writes `version: 1` as a constant, and finds `schema` from the root type and the source type.

### The "no cheating" walk

The walk has two parts:

1. A walk of the core document finds each value. The walk fails on three faults:
   - a text that holds JSON;
   - an object that is not a typed value form;
   - an object in an array.
2. A walk of the original schema JSON lists each leaf value. Each map key that is content is also a leaf, for example a key of `attributes` or of `geometries`. Each leaf must take one occurrence of an equal value from a typed place of the core.

The typed places are these:

- an id, a source line and the source type;
- a property value, a data value, a request value and the key of an open slot;
- a quantity value or unit, and an array value or unit;
- an end reference or port;
- an opaque text and a loss record.

Some leaves become structure, not values. The walk counts these leaves apart, and only the lossless return proves them:

| Schema | Leaves that become structure |
|---|---|
| graph | `groups[].parent` becomes an end of a membership relation. |
| sequence | `messages[].blocks[]` becomes nesting in block elements. |
| solid | `nodes[].children[]` becomes nesting. `nodes[].type` becomes the element type. |
| tree | `nodes[].children[]` becomes nesting. |
| waveform | `scopes[].parent` and `variables[].scope` become nesting. `signals[].wave` becomes one array cell for each character. |
| decision | `edges[].source`, `edges[].target` and `tables[].node` become ends and nesting. |
| molecule | `bonds[][]` becomes the ends of bond relations. |

The match is by value, so the walk is a lower bound. A leaf can take an equal value from a different place, for example `true` or `0`.

### Negative controls

The script `sanity.ts` mutates core documents. Each mutation must fail a check:

- The validator catches 12 of 12 mutations. Examples are a duplicate id, an end to no element, a type with no namespace and a property that the vocabulary does not define.
- One document puts the whole plot output as one JSON text in the `title` of a figure. The validator accepts this document. The "no cheating" walk finds the JSON text, and 47 of 50 leaves have no typed place.
- One document loses one node label. The walk finds 1 leaf with no typed place, and the lossless return fails.

## The samples

The generators call `render({ type, source, format: "json", options })` of `src/index.ts`, with the engine from source. No pair needs the browser or TeX. The check skips no sample for that reason.

The generators take each input file of the corpus folders of the 27 types with a `json` pair. The folders `bad/` and the expected files are not inputs. One input fails, and the check does not use it: `csv/text-column.csv` rejects with `E_INPUT`, by intent of the corpus.

Three CAD sources are not from the corpus. The corpus has only two CAD sources, and they use 5 of the 16 node kinds. The three own sources use each node kind, a name, a colour and a polyhedron.

Eleven samples use request options: four of `sysml`, two of `modelica`, two of `dmn`, one of `geojson` and two of `vcd`.

| Schema | Samples | Input types | Inputs |
|---|---|---|---|
| graph | 52 | dot, mermaid, sysml, graphml, gexf, scxml, cmmn, modelica | each file of `dot/` (8), the class and state files of `mermaid/` (5), `sysml/` (8, and 4 with the options of `approval.json`), `graphml/` (5), `gexf/` (5), `scxml/` (4), `cmmn/` (4), `modelica/` (7, and 2 with a `view`) |
| sequence | 4 | mermaid | each sequence file of `mermaid/` |
| plot | 24 | plot, csv, tsv, touchstone, jcamp | `plot/` (6), `csv/` (3), `tsv/` (2), `touchstone/` (6), `jcamp/` (7) |
| solid | 5 | cad | `cad/` (2) and three own sources |
| tree | 7 | newick | each file of `newick/` |
| records | 3 | sdf | each file of `sdf/` |
| waveform | 5 | vcd | each file of `vcd/` (3), and 2 with a window and signals |
| fits | 17 | fits | `fits/` (11) and `fits/tables/` (6) |
| cdf | 9 | cdf | each file of `cdf/` |
| map | 27 | geojson, wkt, gpx | `geojson/` (10, and 1 with `projection: mercator`), `wkt/` (11), `gpx/` (5) |
| decision | 7 | dmn | each file of `dmn/` (5), and `loan.dmn` with `decision: approval` and with `decision: risk` |
| molecule | 11 | xyz, pdb, cif | each file of `molecule/` |
| drawing | 6 | dxf | each file of `dxf/` |

The file `sample-list.json`, which each run writes, names each sample, its input and its options.

## Summary table

"Type-specific words" are the words of vocabularies that are not base vocabularies. An entry `dot:*` is an open slot: any key, with a text value.

| Schema | Samples | Validator pass | Lossless pass | No-cheat pass | Vocabularies used | Type-specific words added | Opaque uses |
|---|---|---|---|---|---|---|---|
| graph | 52 | 52 | 52 | 52 | graph, draw, dot, mermaid, sysml, graphml, gexf, scxml, cmmn, modelica | `sysml:view`, `modelica:view` (request); open slots `dot:*`, `mermaid:*`, `graphml:*`, `gexf:*`, `scxml:*`, `cmmn:*`, `modelica:*` | 0 |
| sequence | 4 | 4 | 4 | 4 | graph, seq | `seq:diagram`, `seq:message`, `seq:block`, `seq:note` | 0 |
| plot | 24 | 24 | 24 | 24 | chart, data | `chart:figure`, `chart:axis`, `chart:trace` | 0 |
| solid | 5 | 5 | 5 | 5 | geom | none | 0 |
| tree | 7 | 7 | 7 | 7 | graph, newick | `newick:support` | 0 |
| records | 3 | 3 | 3 | 3 | data, chem | `chem:atoms`, `chem:bonds` | 0 |
| waveform | 5 | 5 | 5 | 5 | wave, data | `wave:dump`, `wave:scope`, `wave:variable`, `wave:signal`; request `wave:from`, `wave:to`, `wave:step` | 0 |
| fits | 17 | 17 | 17 | 17 | fits, data | `fits:file`, `fits:hdu`, `fits:format` | 0 |
| cdf | 9 | 9 | 9 | 9 | cdf, data | `cdf:file`; data words `type`, `kind`, `number`, `elements`, `compression`, `sparse`, `varies` | 0 |
| map | 27 | 27 | 27 | 27 | geom, data | none | 0 |
| decision | 7 | 7 | 7 | 7 | graph, data, dmn | `dmn:hitPolicy`, `dmn:aggregation`, `dmn:typeRef` | 12 |
| molecule | 11 | 11 | 11 | 11 | chem, data | `chem:molecule`, `chem:atom`, `chem:bond`, `chem:cell` | 0 |
| drawing | 6 | 6 | 6 | 6 | draw, data, dxf | `dxf:insunits`, `dxf:colour`, `dxf:frozen` | 0 |
| **Total** | **177** | **177** | **177** | **177** | 4 base vocabularies of 6, and 19 other vocabularies | | **12** |

The 12 opaque uses are all of one kind: the input expression of a column of a DMN decision table. The samples are `discount.dmn` (2), `dish.dmn` (2) and `routing.dmn` (2). `loan.dmn` gives 3, and 2 and 1 with a `decision` option. The engine never evaluates this text, so the opaque field of section 7 of the decision record fits.

The samples do not use the base vocabularies `doc` and `unit`. A unit is a text in the prototype (see change 13).

The first run of the check gave 176 of 177. The sample of `routing.dmn` failed, because one rule has fewer annotation cells than the table has columns. Change 7 (a mask) made the sample pass. The other 176 samples passed at the first run.

The core text is 1.5 to 5 times the size of the schema text. The molecule documents are the largest, because each atom is an element with an id. A table of atoms is a smaller form, which the check did not try.

## Field-to-core tables

Each table gives each field of the schema, the core construct and the vocabulary word. A word in `props` has no namespace in the document. A word in `data` and in `request` has its namespace. "Derived" means that the node marks the property in `derived`.

All schemas: `source` goes to the header `source.type`. `schema` and `version` are not stored (see "The lossless return"). `line` goes to `position.start.line`.

### graph

| Field | Core construct |
|---|---|
| root | element `graph:graph` |
| `name`, `directed` | props `name`, `directed` |
| `diagram` | prop `diagram` for mermaid, scxml and cmmn; request `sysml:view` or `modelica:view` |
| `direction` | data `draw:direction` |
| `nodes[]` | element `graph:node`; the core `id` is the source id |
| `nodes[].label`, `.kind` | props `label`, `kind` |
| `nodes[].members` | prop `members`, array of dtype `string` |
| `*.attributes` | data in the open slot of the source type, for example `dot:shape` |
| `edges[]` | relation `graph:edge` with roles `tail` and `head` |
| `edges[].from`, `.to`, `.fromPort`, `.toPort` | the `ref` and the `port` of the two ends |
| `edges[].label`, `.kind`, `.fromLabel`, `.toLabel` | props `label`, `kind`, `tailLabel`, `headLabel` |
| `groups[]` | element `graph:group` with a new core id; prop `key` holds the source id |
| `groups[].label` | prop `label` |
| `groups[].nodes`, `.parent` | relation `graph:membership` with roles `group`, `parent` and `member` |

Problems:

- 24 of 35 groups have the id of a node. Examples are an SCXML compound state, which is a node and a group. The core id must be unique, so the group needs a new id (change 2).
- `fromLabel` and `toLabel` are text at one end of an edge. The prototype puts them on the edge as `tailLabel` and `headLabel`, as DOT does. A label on the end itself needs properties on an end (change 1).
- The attributes are a map of texts. The schema already turns the typed values of GraphML and GEXF into text. The open slots keep each key and value, but the type is only "text" (change 11).
- An empty attribute map and an absent map are the same in `data`. No sample has an empty map, so the check does not prove the difference.

### sequence

| Field | Core construct |
|---|---|
| root | element `seq:diagram` |
| `actors[]` | element `graph:node`, id and prop `label` |
| `messages[]` | relation `seq:message` with roles `sender` and `receiver`; props `text`, `token`, `dashed`, `arrowhead` |
| `messages[].blocks[]` | the message is a child of nested elements `seq:block` with props `kind` and `label` |
| `notes[]` | relation `seq:note` with one end of role `about` for each actor; props `placement`, `text` |

Problems:

- The schema gives the block list of each message, but not the identity of a block. The prototype puts neighbour messages with the same block list into one block. The return is lossless, but two neighbour blocks with the same label become one. The schema already loses this difference.
- The field `position` of a note has the name of a core field. The prototype uses the word `placement`.

### plot

| Field | Core construct |
|---|---|
| root, `title` | element `chart:figure`, prop `title` |
| `axes[]` | element `chart:axis`; core id = axis id; props `scale`, `title`, `range` (array of 2) |
| `traces[]` | relation `chart:trace` with roles `x` and `y` that refer to the axes; props `kind`, `name`, `mode`, `points` (derived) |
| `records[]` | element `data:field`, props `name` (the label) and `value` |

Problems:

- No base vocabulary has a figure, a chart axis or a trace. Five input types share these words (change 12).
- A trace refers to its axes. The core has no reference value in a property, so the trace becomes a relation with two ends. A reviewer can call this a stretch (change 1).
- The schema says "`records` only for `jcamp`". The prototype finds the presence of `records` from the source type, not from the document.
- `points` is a count of data that the schema drops. The prototype marks the count as derived.

### solid

| Field | Core construct |
|---|---|
| root | element `geom:solid` |
| `nodes[]` | nested elements; `type` becomes the kind, for example `geom:cube` |
| `size`, `radius`, `radius1`, `radius2`, `height` | quantity in `mm`, or an array with the unit `mm` |
| `offset` | array of 3, unit `mm` |
| `angles`, `twist`, `degrees` | array or quantity in `deg` |
| `scale`, `factor`, `normal`, `color` | number or array with no unit |
| `center`, `segments`, `divisions`, `name` | boolean, whole number, text |
| `points`, `faces` | whole number, derived (the schema keeps only the count) |
| `bounds` | prop `bounds`, array of shape 2 by 3, unit `mm`, derived |
| `volume`, `area` | quantities in `mm3` and `mm2`, derived |

Problems:

- `size` is a number or a list. The vocabulary must allow a union of a quantity and an array.
- A unit on an array is not in the decision record (change 5).
- The 16 CAD kinds are in the base vocabulary `geom` here. A reviewer can prefer a vocabulary `csg`. The decision is open.

### tree

| Field | Core construct |
|---|---|
| root | element `graph:tree` |
| `nodes[]` | nested elements `graph:node` |
| `name`, `length` | props `name`, `length` |
| `support` | data `newick:support` |

Problems: none. The flat list of the schema is the preorder of the nesting, in each sample.

### records

| Field | Core construct |
|---|---|
| root | element `data:records` |
| `records[]` | element `data:record`; props `number` (derived) and `name`; data `chem:atoms`, `chem:bonds` |
| `fields[]` | element `data:field`, props `name` and `value` |

Problems: none.

### waveform

| Field | Core construct |
|---|---|
| root | element `wave:dump` |
| `timescale` | quantity, for example value 10 and unit `ps` |
| `start`, `end` | numbers |
| `scopes[]` | nested elements `wave:scope`, props `name`, `kind` |
| `variables[]` | element `wave:variable` in its scope; props `name`, `vtype`, `size`, `code`, `range`, `path` (derived) |
| `window` | request `wave:from`, `wave:to`, `wave:step` |
| the sample cells | axis `cell` with `length`, `start` and `step`, all derived |
| `signals[]` | element `wave:signal`, all derived; `wave` is an array of dtype `string` on the axis `cell`; `data` is an array of dtype `string` |

Problems:

- The schema has two flat lists. The nesting of variables between scopes needs the file order. The prototype takes the order from the source line, which the schema gives.
- A time is a count of timescale units, for example of 10 ps. The axis `cell` has no unit, because the core has no unit with a factor (change 13).
- The window of the request also gives the start and the step of the axis `cell`. The values are thus in two places: the request and the derived axis.
- The option `signals` selects the signals, but the output does not keep the option (change 10).

### fits

| Field | Core construct |
|---|---|
| root | element `fits:file` |
| `units[]` | element `fits:hdu`; props `index` (derived), `kind`, `name` (derived, a copy of EXTNAME), `bitpix`, `dataBytes` (derived) |
| `axes[]` | child axes `data:axis` with the names `NAXIS1` to `NAXISn` |
| `columns[]` | element `data:table` with row axis `NAXIS2`; columns `data:column` with props `name`, `unit` and data `fits:format` |
| `cards[]` | element `data:field`; props `name` (the keyword), `value`, `comment` |

Problems:

- The output holds the shape and the type of the data, but no value. The core array needs values, so the prototype cannot use an array. The axes and `bitpix` describe the data in place of an array (change 3).
- The axis names `NAXIS1` repeat in each unit. The scope of an axis is the subtree of its parent (change 9).
- `name` is a copy of the card `EXTNAME`. The prototype marks the copy as derived.
- A column unit such as `count/s` is free text of the file. The prototype keeps the unit as text.

### cdf

| Field | Core construct |
|---|---|
| root | element `cdf:file`; props `version`, `release`, `increment`, `encoding`, `majority` |
| `attributes[]` | element `data:attribute`, prop `name` |
| `attributes[].entries[]` | element `data:value`; props `index` and `value`; data `cdf:type` |
| `value` | a text, or an array with the dtype of the CDF type |
| `variables[]` | element `data:variable`; prop `name`; data `cdf:kind`, `cdf:number`, `cdf:type`, `cdf:elements`, `cdf:compression`, `cdf:sparse` |
| `records`, `recordVariance` | axis `record` with `length`; data `cdf:varies` |
| `dims`, `dimVarys` | axes `dim1` to `dimn` with `length`; data `cdf:varies` |
| `variables[].attributes[]` | element `data:attribute`; props `name`, `value`; data `cdf:type` |

Problems:

- CDF dimensions have no names. The prototype makes the names `record`, `dim1` and so on. `fromCore` does not use the names.
- A 64-bit value and a value that is not finite are texts in the schema, for example `"9007199254740993"` and `"NaN"`. JSON has no other way. The core needs an encoding rule for such inline values (change 6).
- The variables hold no values, as in FITS (change 3).
- The storage words go into the vocabulary `cdf`, as section 5 of the decision record says.

### map

| Field | Core construct |
|---|---|
| root | element `geom:geography` |
| `projection` | request `geom:projection` |
| `bounds` | prop `bounds`, array of shape 2 by 2, unit `deg`, derived |
| `features`, `positions` | whole numbers, derived |
| `geometries` | prop `geometryCounts`, array of dtype `int32` on an axis `geometryType`; the axis coordinates hold the 7 type names; all derived |

Problems: the map output holds no source content. Each value is derived or comes from the request.

### decision

| Field | Core construct |
|---|---|
| root, `name` | element `graph:graph`, prop `name` |
| `nodes[]` | element `graph:node` with a new core id; props `key` (the DMN id), `label` (the name), `kind` |
| `edges[]` | relation `graph:edge`, roles `tail` (the source) and `head` (the target); prop `kind` |
| `tables[]` | element `data:table`, a child of its decision node; row axis `rule`; data `dmn:hitPolicy`, `dmn:aggregation` |
| `inputs[]` | column with role `input`; prop `label`; prop `expression` as an opaque field; data `dmn:typeRef` |
| `outputs[]` | column with role `output`; props `label`, `name`; data `dmn:typeRef` |
| `annotations[]` | column with role `annotation`; prop `name` |
| `rules[]` | the cells of the columns, arrays of dtype `string` on the axis `rule` |

Problems:

- The DMN id is optional, so the core id cannot be the DMN id (change 2).
- A rule of `routing.dmn` has fewer cells than the table has columns. A column of text needs a mark for a missing cell (change 7).
- The schema does not give the expression language. The opaque field has the language `dmn:unknown`.
- The option `decision` keeps only one table, but the output does not keep the option (change 10).
- A rule cell is also an expression that the engine does not evaluate. The prototype keeps a cell as text, not as an opaque field. The decision record says "a DMN rule entry is opaque, but its table cell is known", and the text column follows that sentence.

### molecule

| Field | Core construct |
|---|---|
| root, `title` | element `chem:molecule`, prop `title` |
| `atoms[]` | element `chem:atom` with a new id; props `element`, `position` (array of 3, unit `angstrom`), `label`, `residue` |
| `bonds[]` | relation `chem:bond` with two ends of role `atom`; a bond after the explicit bonds marks `ends` as derived |
| `cell` | element `chem:cell`; quantities `a`, `b`, `c` in `angstrom`; `alpha`, `beta`, `gamma` in `deg`; `vectors` as an array of shape 3 by 3 |
| `counts` | props `atomCount`, `bondCount`, `explicitBondCount`, all derived |
| `counts.elements` | prop `elementCounts` on an axis `element` with the element symbols as coordinates, derived |

Problems:

- 49 bonds of the samples come from the engine, not from the source. The prototype marks the ends of such a bond as derived. A mark on a whole element is not in the decision record (change 4).
- An atom needs an id only because a bond refers to it. The list position of the schema becomes a new id.

### drawing

| Field | Core construct |
|---|---|
| root | element `draw:drawing` |
| `units.name`, `units.code` | prop `unit`; data `dxf:insunits` |
| `extents` | prop `extents`, array of shape 2 by 2 |
| `bounds` | prop `bounds`, array of shape 2 by 2, derived |
| `layers[]` | element `draw:layer`; props `name`, `visible` (from `on`), `entityCount` (derived); data `dxf:colour`, `dxf:frozen` |
| `blocks[]` | element `draw:block`; props `name`, `entityCount` (derived) |
| `entities[]`, `skipped[]` | props `entityCounts` and `skippedCounts` on the axes `entityKind` and `skippedKind`; the axis coordinates hold the kinds |

Problems:

- The unit of the drawing applies to each coordinate of the drawing. The core has no unit for a subtree, so the arrays `extents` and `bounds` have no unit (change 13).
- A block is a definition, but the output has no use of a block. The check does not test definition and use.

## Changes the core needs

Each change names what the prototype added or bent, and a proposal for the decision record. A change marked "core" changes the core. A change marked "rule" adds a rule of use.

| No. | Where the core did not hold a field cleanly | What the prototype did | Proposal for the decision record |
|---|---|---|---|
| 1 | The ends of a relation have no place in the node table. The example puts `ends` in `props`. An end has no properties, so an end label (`fromLabel`) goes on the edge. A plot trace refers to axes, and the core has no reference value. | `ends` is a reserved property of a relation kind. End labels are edge properties. A trace is a relation with roles `x` and `y`. | Core: add `ends` to the node table as a field of relation kinds. Give an end optional `props`. Decide if a property can hold a typed reference, or if each reference is a relation. |
| 2 | The source identifier cannot be the core `id`. 24 of 35 graph groups share an id with a node. DMN ids are optional. | Groups, DMN nodes and atoms get new core ids. The source id goes to the property `key`. | Core: state that `id` is a handle of the document. A source identifier is a property. Name one shared word for it in a base vocabulary. |
| 3 | The core array needs values. FITS and CDF outputs give a shape and a type, but no value. | Axes and type words describe the data. The core array is not used for this data. | Core: add an array form with no values, for data that the engine does not read. The form also serves a lazy read of the container form. |
| 4 | The record asks for a mark on each derived value, but names no field. A whole element can be derived, for example an inferred bond. | A node field `derived` lists the names of derived properties. An inferred bond marks `ends`. | Core: add `derived` to the node, as a list of property names. Decide how to mark a whole element. |
| 5 | An array has no unit. Atom positions, offsets, angles and bounds need one. | An optional `unit` on the array. | Core: add `unit` to the array. |
| 6 | JSON has no 64-bit whole number and no NaN. CDF values hold such values as texts. | Inline `int64` and `uint64` values can be decimal texts. Float values can be `NaN`, `Infinity` and `-Infinity` as texts. | Rule: write this encoding into the definition of inline values. |
| 7 | A column of text has no mark for a missing cell. A ragged rule of `routing.dmn` fails. A fill value does not work for text. | An optional `mask` of booleans on the array. | Core: add a validity mask to the array, or allow a missing item in `values`. Name the closed list of data types with `string`, which 6 schemas need, and `bool`. |
| 8 | `position` needs a line, a column and an offset at the start and the end. The schemas give a line only. | Only `start.line` is required. | Core: make the column, the offset and the end optional. |
| 9 | Axis names repeat: `NAXIS1` in each FITS unit, `record` in each CDF variable. Small vectors (`xyz`, `rgb`, `corner`) need dimension names with no axis. The check counted 235 such local dimension uses. | An axis is in scope in the subtree of its parent. A dimension name with no axis in scope is a local dimension. | Core: state the scope rule of axes. Allow local dimensions, or reserve common names in the `data` vocabulary. Say if `data:axis` and `data:table` are core forms or base kinds with core checks. |
| 10 | Some request options change the content, but the output does not keep them: `decision` of DMN, `signals` of VCD and `root` of SysML. | Nothing. The request part holds only what the output gives. | Rule: the request part holds each option that changes the content. The engine must write these options. |
| 11 | Graph attributes are a map of texts. The schema has already lost the value types of GraphML and GEXF. | An open slot of text values in the vocabulary of each source type: 7 such vocabularies. | Rule: allow open slots, each with a declared value type. A reader keeps the type of the source when the source gives one. |
| 12 | No base vocabulary has a figure, a chart axis or a trace. Five input types need them. | A vocabulary `chart` with three kinds. | Rule: add `chart` to the base vocabularies, or name the vocabulary that holds these words. |
| 13 | A unit is a text. The VCD time unit has a factor (10 ps). A drawing unit applies to a whole subtree. | Units are free texts. The axis `cell` and the drawing arrays have no unit. | Core: define units in the vocabulary `unit`, with a factor. Add a unit for a subtree, or a frame (the FRM concept of the matrix). |

The prototype also has two smaller bends that need no change of the core:

- The presence of `records` in the `plot` schema follows from the source type.
- The order of VCD variables between scopes comes from the source line.

## The 11 concepts outside H1 to H4

The concept matrix lists 11 concepts that the hypotheses do not cover. The table shows which concepts the 13 schemas use, and how the core held each one.

| Concept | Used by the schemas | How the core held the concept |
|---|---|---|
| Provenance | Yes: `line` in 63 of 177 samples | `position.start.line`. The core needs a partial position (change 8). |
| Units and frames | Units yes; frames in part | Quantities and array units held each unit. No frame was needed. A unit with a factor and a unit for a subtree are missing (changes 5 and 13). |
| Tables | Yes: DMN rules, FITS columns | `data:table` with a row axis held both. A ragged row needs a mask (change 7). FITS columns have no values (change 3). |
| Definition and use | No | DXF blocks are definitions, but the output has no use. The check does not test the `use` relation. |
| Relations with more than two ends, and ports | Yes | `graph:membership` has one end for each member. `seq:note` has one end for each actor. Graph edges keep `fromPort` and `toPort` as end ports. |
| Expressions that the engine does not evaluate | Yes: 12 DMN input expressions | The opaque field held each one. The schema does not give the language. |
| Embedded sources | No | No `json` output holds a document of another type. |
| Derived values | Yes: 8 schemas | The `derived` list held each one (change 4). |
| Request options in the content | Yes: `projection`, `diagram` (as a view), `window` | The `request` part held each one. Options that the output drops are change 10. |
| Storage encoding | Yes: CDF and FITS | `cdf:*` and `fits:format`, as section 5 of the record says. The Touchstone number format is not in the schema. |
| Loss records | No | The schemas hold no warnings. The `losses` list stays empty in each sample. |

## Honest limits

- The check covers the 13 schemas of the `json` output and 27 input types. The 19 input types with no `json` output are not in the check. These types include the documents, the formulas and the 9 mesh types.
- A schema is a summary of a source. A lossless return of the schema does not prove a lossless return of the source. For example, the map output holds no coordinate.
- The samples come from the own corpus of the project and from three own CAD sources. The corpus is small for some schemas: 3 `records` samples and 4 `sequence` samples.
- Levels, lowering, the binary section, the container form, chunk checks and loss records are not tested. No schema holds them.
- The vocabulary definitions are TypeScript objects in the prototype, not definition files. The check does not test a definition language.
- The units are free texts. The check does not test a unit vocabulary.
- The "no cheating" walk matches by value, so the walk is a lower bound. The lossless return proves the leaves that become structure.
- The prototype makes some choices that a design can make in another way. Examples are the CAD kinds in `geom`, a trace as a relation and one element for each atom.

## Later changes

The engine now writes the three options of change 10: `decision` of DMN, `selection` (the items of `signals`) of VCD and `root` of a SysML `ibd` view. The trial puts each one in the `request` part: `dmn:decision`, `wave:signals` as a list of texts, and `sysml:root`. A new run of `run-all.sh` gives 177 of 177 for each of the three checks again.

The check is not part of CI. A change of a schema can thus break the trial with no failed check. Phase R1 (#278) records this risk.

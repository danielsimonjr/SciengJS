# Plan: the universal model

**Research specification:** [`../specs/2026-12-17-universal-model-research.md`](../specs/2026-12-17-universal-model-research.md). **Tracking:** umbrella issue [#276](https://github.com/danielsimonjr/sciengjs/issues/276).

**Design record:** [`../../analysis/universal-model/decision.md`](../../analysis/universal-model/decision.md). **Challenge register:** [`../../analysis/universal-model/challenge-register.md`](../../analysis/universal-model/challenge-register.md).

## How to read this plan

The work has two research phases and a step for the current code. Then come a signed kill criterion and a core phase. Five steps then test the core before the freeze: P1b, the security gates, the risky slice, the pilot and the go or no-go. Five build phases follow the freeze. Each phase has a tracking issue, a scope and a gate. A phase starts only after the gates of the phases before it pass. P3 and P4 are the one exception: they run in parallel after P2, with the rule of the section "Parallel phases".

The research and the adversarial review can change the scope of each build phase. Then this plan changes in its own commit.

In this plan, "the design file" is the engine design, `../specs/2026-11-01-scieng-engine-design.md`. "The core section" is the section with the heading "The model core" that the P1 design commit adds to the design file (R4-26, R5-17). A "unit" of the break count is one entry of the manifest or one named core rule (R5-01). The section "The core manifest" defines the count and the coverage check of the change records (R6-01, R7-01).

No build phase starts before the owner accepts the decision record of the research. The owner accepted the record on 2026-12-17. The owner accepted the phase order of round 1 of R1 on 2026-12-17 (question Q12 of the challenge register). The adversarial review R1 stops only after a round with zero critical and zero high findings (owner decision Q13). No fixed number of rounds applies.

## Phases

| Phase | Issue | Scope | Gate |
|---|---|---|---|
| R0 Research | [#269](https://github.com/danielsimonjr/sciengjs/issues/269) | The concept matrix, the survey of the prior art and the decision record. | The owner accepts `docs/analysis/universal-model/decision.md`. Done on 2026-12-17. |
| R1 Adversarial review | [#278](https://github.com/danielsimonjr/sciengjs/issues/278) | Rounds of adversaries attack the design and the plan. After each round, the lead merges the findings into the challenge register and changes the record and the plan. | Each finding is in one theme, and each theme has a decision. The last round has zero critical and zero high findings (Q13). The owner answers the questions that block P1: Q15, Q16, Q22 and Q23. |
| N0 Current code | [#280](https://github.com/danielsimonjr/sciengjs/issues/280) to [#285](https://github.com/danielsimonjr/sciengjs/issues/285), [#287](https://github.com/danielsimonjr/sciengjs/issues/287) to [#289](https://github.com/danielsimonjr/sciengjs/issues/289), and PRs [#290](https://github.com/danielsimonjr/sciengjs/pull/290) and [#291](https://github.com/danielsimonjr/sciengjs/pull/291) | The items of the current code, in the order of the section "Current code and plan tests". The docs tests of the plan and the release guard. | Each item is done before the step that needs it. |
| Kill criterion | Issue to come | The owner signs the kill criterion and its numbers in the file `signatures/kill.md` (Q15, Q22, Q23). See the section "Signatures". | The file is on `main` before the first commit of P1. A docs test fails when the design file holds the core section and `kill.md` is absent. |
| P1 Core | [#270](https://github.com/danielsimonjr/sciengjs/issues/270) | The core in the design file, in its own commit: the version rule, the name rules with the id vectors, the scanner, the limits table, the threat model, inline arrays with units, axes and tables, loss records, the rules of levels and of use, and the container byte specification with its test vectors. `core:use` with its validator and its expander. The registry `LIMITS` and the field `limit` of `RenderError`. The definition files of the seven base vocabularies, `data` included (R6-03). The core corpus with its test vocabulary and its frozen unit table (R7-05), a corpus for each base vocabulary (R6-02), and the keywords of the generated schemas in `test/support/json-schema.ts`. | See the section "Gates". The core manifest has a snapshot with its tag, which P1b counts against (R7-01). |
| P1b Second fit check | Issue to come | The internal model of each type of `INPUT_TYPES` maps into the P1 core of `src/`, as a CI test in `test/model/fit2/`. The domain vocabularies of P1b stay in `test/model/fit2/`. The prototype of `trials/` takes no part. | One case for each entry of `INPUT_TYPES` other than `model` and `scng`. Each mapping uses only manifest fields and defined vocabulary words. Zero `BEND:` notes, no branch for one type in the validator, and an opaque share under its budget. The no-cheat walk runs on the internal model of each type and fails on each leaf with no place and no loss record (R4-20). The loss budget applies from P1b in leaves: the leaves under loss records are at most 5 % of the leaves of the walk of each type (R5-14). The fit2 scan of the section "The core manifest" passes (R5-08). The fit2 report lists each core entry that P1b uses. The lead reports the breaks of the core and of the base vocabularies, and the size ratios. The manifest gets a second snapshot, which the slice counts against. |
| Security gates | Issue to come | The route table `test/model/routes.ts`, the hostile corpus and the tests of limit parity, no network, no script and the output sanitiser. At the step, the table holds the validator route. #284, #285, #288 and item N15 are done, and PR #290 is merged. | Each security test reads the route table and passes on the hostile corpus. See the section "Gates". |
| Risky slice | Issue to come | One producer for each risky area: (1) `dot` in and out, with a DOT tokenizer and its mutant list; (2) a Markdown document with a `dot` fence; (3) a small FITS image in the container; (4) `gpx` with loss records for its known drops; (5) a graph lowered to a `draw` level with `from`, rendered to SVG; (6) `blocks.dxf` with `core:use`, through the generic expander. Each part adds its route and its hostile cases to the route table. The model input is a test route only. The domain words of each producer go into a domain vocabulary of `src/` at 0.y, such as `dxf` (R4-02). A recorder logs each used core kind and core field into `test/model/slice-used.json` (R4-03). The slice suite fails when a producer writes an entry that no stage reads and the keep-list of section 9 of the decision record does not name (R5-03). The `gpx` part of #281, item N19, steps 2 to 4 of #287 and #289 are done before the slice. | See "Slice equivalence" in the section "Gates". The opaque budget, the loss budget, source coverage and the security tests of its route for each part. The lead counts the breaks from the P1b snapshot to the end snapshot of the slice. The end snapshot comes before the reservations of the freeze. After the end snapshot, the core changes only by the reservations of the freeze. A change that the pilot needs, of the core or of a pilot vocabulary, goes back to the slice, with a slice case and a new end snapshot with the next number (R5-02, R6-04, R7-09). A gate test at the pilot, the go and the freeze checks the first part, the container part and the entries of the pilot vocabularies of the live manifest. They must equal the end snapshot, apart from the reserved marks of the freeze (R7-09). |
| Pilot | Issue to come | Model hosts write documents from plain prompts, with the design of the section "The pilot". The writer guide and the contract review of `scieng-mcp` (Q7) come before the pilot commit. | A CI test scores the committed outputs again, offline, and gives the recorded numbers. |
| Go or no-go | Issue to come | The owner decides from the committed numbers. | The owner signs `signatures/go.md` with "go" or "no-go". See the kill criterion below. |
| Core freeze | Issue to come | The core and the container go to 1.0. The base vocabularies and the domain vocabularies of the slice stay at 0.y (R4-02). Each core kind and core field that `test/model/slice-used.json` does not list and the keep-list of section 9 of the decision record does not name becomes a reserved name, and its code path turns off (R4-03, R5-03). The freeze issue copies the list. In the freeze commit, each conformance file and each fit-check map moves to core 1.0 and container 1.0. Each good conformance file with a reserved entry becomes a bad file, and the fit2 test retires with its last result committed. | The owner signs `signatures/freeze.md`. The freeze test of the section "Gates" runs in CI, and CI passes on the freeze commit. |
| P2 Structure schemas | [#271](https://github.com/danielsimonjr/sciengjs/issues/271) | The vocabularies of graphs, trees, records, molecules, solids, maps and drawings, with the `data` base vocabulary. The readers of the schemas `graph`, `sequence`, `tree`, `records`, `molecule`, `decision`, `solid`, `map` and `drawing` write the model, DXF with `core:use` and SysML with typing references included (R4-07). The types `smiles`, `mol` and `bpmn` write the model too. One projection module for each schema makes the schema as a view of the model. P2 adds each reserved entry that its readers need as a minor version, for example the end field `path` for SysML. The bad files of such an entry move to the good set in the same commit (R5-01). P2 states the model of the Mermaid diagram types that need a browser, and adds one corpus file of such a type (R7-13). #281 is done before P2. | The lossless return passes with byte equality for each of these schemas. The projection test passes. Source coverage passes. Each reader warning has a loss record. The import-graph test passes. `graph` goes to 1.0 (R4-02, R5-11, R6-03). |
| P3 Arrays and time | [#272](https://github.com/danielsimonjr/sciengjs/issues/272) | FITS image values and CDF variables in the container. The complex data types, the three forms of time coordinates, and the rows of the unit table that the readers of P3 need. The type `wavedrom` writes the model. The schemas `plot`, `waveform`, `fits` and `cdf` become views. The FITS cards BSCALE, BZERO and BLANK get one place next to `scale`, `offset` and the mask (R4-09). The `data` words of FITS cards and CDF attributes get a fixture of each value type (R6-03). A FITS or CDF array over the rank rule, the element rule or `maxArrayDim` gets the form of its axes (R6-12, R7-16). The values of a FITS binary table come as record chunks with `byteOffset` and `byteStride`, or as a copy of each column with its memory counted. The P3 design commit states the choice (R7-16). | As P2. A large array stays out of the JSON text. The array-order test passes for FITS and CDF. Source coverage uses byte ranges for the binary types. `chart`, `data` and `unit` go to 1.0 (R4-02, R6-03). |
| P4 Documents | [#273](https://github.com/danielsimonjr/sciengjs/issues/273) | The vocabulary of documents. The types `markdown`, `ipynb` and `html`, and `math` and `mathml` as a formula tree with its TeX text (R4-21). Embedded documents as nested scopes, with ranges into the text of the parent embed. | As P2. Each type of the phase has a model output. The embed tests pass, the `maxEmbeds` test included. `doc` goes to 1.0 (R4-02). |
| P5 The model as an input | [#274](https://github.com/danielsimonjr/sciengjs/issues/274) | `model` and `scng` join `INPUT_TYPES` and `capabilities()`. The existing stages render a model to each output format that its content permits. | Limit parity, SVG equivalence, the no-network test and the no-script test for each type that has a model output at P5. |
| P6 Geometry and lowering | [#275](https://github.com/danielsimonjr/sciengjs/issues/275) | Meshes as arrays in the container for `step`, `iges`, `brep`, `stl`, `glb`, `obj`, `3mf`, `usda` and `usdz` (R4-21), the ragged layout, the drawing level of each type, `core:use` for the instancing of glTF and 3MF, and `tikz` at the drawing level. The 13 schemas stay as views (Q2). | Each entry of `INPUT_TYPES` has a model output. The four tests of the P5 gate pass for each type that P6 adds. The opaque share of each type stays under its budget. A writer that flattens uses keeps the budget of its target stage. `draw` and `geom` go to 1.0 (R5-11). |

## Gates

These gates apply from the phase that each one names. A gate that applies from one phase applies to each later phase too.

- **P1 core gates.** Unit tests and a mutant list for the model reader and the scanner. One bad-corpus file for each pair of rule id and name slot. A seeded fuzz harness with zero `E_INTERNAL`. Its dictionary holds `__proto__`, `constructor`, `prototype`, `toString` and `hasOwnProperty`. The harness has depth and width amplifiers. CI runs a small seed count on each pull request and a large count each week.
- **Id vectors (P1).** The id vectors of the decision record (section 3) are a test. They use the words of the test vocabulary (R7-05). DOT and GraphML sources with the names `constructor`, `prototype`, `__proto__`, `New York` and the empty name return through the model to byte-equal `json`.
- **Container vectors (P1).** Each good vector of `test/corpus/model/container/` reads, and each bad vector gives its named error. Each choice of the byte table has one bad vector, the open choices of R4-08 included. Each container vector is a conformance file of the corpus index (R6-04).
- **Float32 texts (P1).** A test compares the float32 texts of 10^6 random values on Node and on Bun. The six values of the decision record (section 5) are the vectors of the named core rule of the number texts (R4-25, R7-02).
- **Memory of a model render (P1).** A test runs a model render in a child process with `maxMemoryMb` 16, 20, 24, 512, 514 and 2048. The process exits with 0 each time. The result is a render or `E_LIMIT`, never the end of the process. At P1, the render is the validator route of a container. From the slice, the slice routes run too, `fits` to `scng` included (R4-23). A table test checks the derived heap limit for each `maxMemoryMb` from 16 to 2048.
- **Deep documents (P1).** One test sets `maxModelDepth` to its maximum and nests embeds to `maxEmbedDepth`. A second document nests a prop of an element of an unknown optional vocabulary to exactly the JSON depth bound of 32,768 (R4-11). Such a prop stays as opaque data (decision record, section 9), so the document is valid at P1 and each walk meets the depth (R5-14). After the freeze, a third document nests an unknown field to the bound. Its core version is the version of the reader with the minor version plus one, which the test writes (R6-01). The reader thus keeps the field as opaque data. The test runs the validator, the digest, the text writer, `equal`, the model writer and each view. Each runs in a worker and on the main thread. A full `render` also runs through the worker protocol. Each run gives a result, `E_INPUT` for an invalid variant, or `E_LIMIT`, never a throw. A mutant with a recursive walk fails the test through `render` on each runtime.
- **Digest cost (P1).** A test computes the digest of a scope with one lowered level and one `float32` array of 512 MiB, the default of `maxArrayBytes`. The test calls the digest directly, because no container of `maxArrayBytes` holds an array of that size (R5-09). The digest ends in under 5 s, well inside the default `timeoutMs` of 60 s (R4-04). The test also runs the digest at each shape of the row "Validation time" of the limits table (R5-05). An inline array, a chunked array and a repacked container give one digest.
- **Runtimes (P1).** The float32 test, the deep test, the digest test and the memory test run under `bun test` and in `test:node` (R4-11). CI thus runs them on Bun, Node 22 and Node 24.
- **Conformance (P1).** The core corpus `test/corpus/model/{good,bad}` holds the good and bad documents of the core, with the test vocabulary. Each base vocabulary has a corpus in `test/corpus/model/base/<id>/` (R6-02). A test validates each file with the generated JSON Schema and with the engine validator. The two agree on each file, except the listed engine checks. Each good file also has the results of its render paths (R7-04). The coverage check of the change records runs on each pull request, and the lint test checks the form of the manifest (R6-01, R7-02).
- **The fit check as a CI test (P1).** The 177-sample round trip of the fit check moves into `test/` and maps into the P1 core of `src/` (#280). A change to a schema or to a `json` backend updates the model mapping in the same pull request. An import scan fails when a file of `test/` imports `trials/`. After P2, the projection test replaces these mappings.
- **Limit registry (P1).** The type of `RenderError` requires a limit id with the code `E_LIMIT`, and each helper that throws `E_LIMIT` takes one. The typecheck thus fails on a site with no id. A site that is not moved yet passes the id `unregistered`, which is not in `LIMITS` (R4-23). A committed list holds those sites, and a scan fails on an `unregistered` site that the list does not hold. Each phase moves the stages that it touches to one limit function and to registered ids. The list only shrinks. At the P5 gate, the list is empty.
- **Limit parity (from the security gates).** The test iterates `LIMITS` and the route table. Take each id whose stage has a model route. A native source and a model document over the limit give the same `code` and the same `limit` id. The field `limit` arrives through the worker. A pair can have two ids when the design says so, for example `maxSourceBytes` of a source and `maxModelBytes` of a model. The test lists each such pair. The heap of `maxMemoryMb` is not a parity row, because it differs by design.
- **No network and no script (from the security gates).** A test model has a URL to `127.0.0.1:9` in each string prop, open slot, style text and `svg:style` text. The model renders to each format of each route of the route table with `allowNetwork: none`. The network test records no request. A model with active content of each media type of the decision record (section 11) renders with no script run. A test fails when a route of the table has no hostile case for one of its formats. A source scan fails when `src/` has a model entry that is not in the table. A model entry is an exported function of `src/` that reads or writes the model (R4-26). An `md` case renders the `md` output of a hostile `doc` model with a Markdown renderer that has no URL filter. The result holds no link outside the `url` list and no raw HTML (R4-12). The hostile model holds a case for each place of the `md` writer of section 11 of the decision record (R5-12, R6-07). The renderer has GFM on. The hostile model also holds a case for each other output format that writes a URL.
- **Sanitiser and escaping (from the security gates).** Each SVG of a model writer passes `sanitizeSvg`. For each SVG of the hostile corpus, an XML parser and an HTML parser read the output of the sanitiser the same (PR #290). The sanitiser meets its time, nesting and element limits. A model with hostile keys renders to escaped output (#284).
- **Slice equivalence (from the slice).** Parts 1, 4, 5 and 6: `render(T to svg)` equals `render(T to model to svg)` after the SVG normaliser of the corpus. Part 2: `render(markdown to html)` equals `render(markdown to model to html)`. Also, a model with the fence text removed renders the fence from its subtree, and that fence SVG equals the native fence SVG. Part 3: the PNG bytes of `render(fits to png)` and `render(fits to scng to png)` are equal on the test route. Part 3 uses BITPIX 16 with BZERO, BITPIX −32, `float64.fits` with BSCALE 2 (R5-14), and one container that starts at an odd `byteOffset`. The bad corpus of the chunk checks passes too. Each part has a forcing case that the native route cannot pass (R4-10):
  - Part 3 also renders with a fixed `min` and `max` in physical units. A generic read of the container gives the physical values of each file: a blank, then 2000 to 22000, for `bitpix16.fits`.
  - Part 5 also renders a model with one hand-edited coordinate in its drawing level, and the SVG shows the edit. Part 5 also checks each `from` link against a fixed table.
  - Part 6 checks that the model holds at least one `core:use`. The instance count of the generic expander equals the count of the INSERT copies that the DXF stage places, 26 for `blocks.dxf`. A test of the DXF stage gives that count (R5-14).
- **SVG equivalence (from P5).** `render(T to svg)` equals `render(T to model to svg)` after the SVG normaliser. The gate covers each type with an `svg` pair that has a model output.
- **Parity (from P5).** For each pair with a model output, `render(T to F)` equals `render(T to model to F)` after a normaliser of F (R7-13). The normaliser compares bytes for `md`, the arrays for a 3D format and the figure JSON for a Plotly page. A pair with no such test is native only, and the capability answer gives the reason. A test iterates `PAIRS` and fails on a pair with a model output that has neither. Section 16 of the decision record names the phase of each group of pairs.
- **Opaque budget (from the slice).** A no-cheat walk compares the model with the internal model of the reader. The P1 design commit defines the walk. The lead default budget is 5 % of the source bytes. A type with an opaque source by design, such as the TeX text of `tikz`, states its own budget. The text of an embed counts as opaque, except an embed that the input source holds itself. A root embed gives `E_INPUT`.
- **Loss budget (from the slice).** The bytes that loss records cover are at most 5 % of the corpus source bytes of each type. A type can state its own budget with a reason.
- **Source coverage (from the slice).** The reader reports byte ranges for each corpus source. A range maps to a typed model place, to opaque content, to a loss record, or to syntax of the format. The opaque budget bounds the opaque bytes. A byte in no range fails the gate. The same rule covers text and binary formats. A type with a parser of a third party needs a tokenizer of its own, or an opaque budget with a reason. Its phase issue states the choice. Such types are `dot`, `step`, `iges`, `brep`, `math`, `mathml` and `tikz`.
- **Projection test (P2).** Each corpus source and each content-changing option give `json` bytes equal to the expected file. A closed option takes each value. A number or text option takes its bounds and one middle value. Each output passes `validate` and `undeclaredFields`. The 13 TypeScript view types and their schema files agree, through generation or a test.
- **Import graph (P2).** No projection module imports a reader or a parser. After P2, no reader imports `structure/types`. Only the 13 projection modules import it.
- **Freeze test (core freeze).** CI generates `test/model/core-manifest.json` from the exports of `src/`. See the section "The core manifest". A docs test compares the reserved marks of the manifest with a list (R4-03, R5-03). The list holds each core kind and core field that `test/model/slice-used.json` does not list and the keep-list does not name. The test runs with no network. CI makes `slice-used.json` again from the slice suite and fails on a difference with the committed file. With a fixture file that has no `core:use`, the docs test fails while the manifest keeps `core:use` in 1.0. With a fixture file that has no `codecs` and no `core:error`, both stay in 1.0. With a fixture slice that writes no record column, `byteOffset` and `byteStride` become reserved names (R6-06).
- **Each phase issue** gives a file count, an estimate of the mutant rebase and an audit task for no silent loss (R2). The issue also counts the artifacts that one additive change touches. Each step before the go also gives an estimate of its lines, and the work that a no-go removes.

## The core manifest

The manifest is the frozen contract of the core. CI generates it from `src/` and from the core section of the design file (R7-02). The manifest thus cannot drift from the code or from the text. The manifest holds:

- the core fields and their types, the core kinds and the closed lists of the core, each value as its own entry. A field has the name of its owner, such as `end.path`, `loss.path`, `chunk.offset` and `array.offset` (R5-03);
- for each entry, its required mark, its default value and its formula (R6-01). Examples are the default `utf16` of `positionEncoding`, the default `little` of `endian` and the formula `offset + scale × stored`. A change of one of them is a change of the entry;
- each check once, as a check entry (R7-02). A check entry holds its rule id, its error code, its kind, its parameters and the list of the entries that it applies to. Examples are the range check of the count fields of section 5 of the decision record and the name grammar. An entry names its checks by rule id. The generator makes that list from the check entries, so the count reads a change of a check only at the check entry;
- each core rule with no key of the limits table of section 17 of the decision record, as an entry with its value (R7-02). Examples are the JSON depth bound, the rank, the element count of one array and `maxChunks`. The rows of the reader table of section 9 of the decision record are one entry too, in their order;
- the check kinds and the combinators of the definition language of section 8 of the decision record (R7-15);
- for each rule entry, the section of the core section that states the rule, with the SHA-256 of its text (R7-02, R7-03). A rule entry is a check entry, a core rule with no key or a named core rule. The P1 design commit gives each rule a section of its own, so one section states one rule. Each other section of the core section is an entry of its own, with the SHA-256 of its text;
- the version that added each entry, `since`, and the feature names of `mustUnderstand`;
- the loss codes of the core, the canonical number texts and the reserved names;
- the format names, the MIME types and the limit keys with their defaults and ranges;
- the named core rules, each with a committed vector file. The rules are the id function, the expansion order of `core:use`, the digest input and the canonical number texts. The vectors of the number texts are the six float32 values of section 5 of the decision record (R7-02);
- in the container part, the container constants: the signature, the header layout, the alignment of 64, the u64 lengths and the flags. The check order, the padding rule and the pre-count are entries too (R6-04). The first part holds no container constant (R7-02). `maxChunks` is a core rule, so it versions with the core, not with the container (R5-16);
- in a second part, the entries of the base vocabularies `doc`, `graph`, `data`, `chart`, `draw`, `geom` and `unit`. Each kind, each prop and each value of a closed list is one entry, with its required mark, its default and its check entries.

A lint test checks the form of the manifest (R7-02). The test fails on a check that two entries hold apart, and on a core rule with no key that is not an entry. The test also fails on a rule entry with no section, and on two rule entries that name one section.

The conformance corpus has an index, `test/corpus/model/index.json` (R5-01). For each conformance file, the index gives a fixed file id and the path (R6-01). The index also names the entry or the named core rule that the file tests. A bad file also names its rule id, and each reserved entry that it holds. A test checks each name. The container vectors of `test/corpus/model/container/` are conformance files of the index too (R6-04).

The corpora have these rules (R6-02, R7-05):

- The core corpus holds only core kinds, core fields and the words of one test vocabulary, `test`. Its definition file, `test/corpus/model/test-vocabulary.json`, starts at version 1.0 in P1. The file changes only by adds (R7-15). Each add is a new minor version of `test`, with a committed file of its own under `SHA256SUMS`. A core file keeps the version of `test` that it names.
- The test vocabulary declares each fact that a core rule needs. The facts are a key space `test:node`, a definition container, a `byUse` resolver, a `frame` word and a cost unit. The test vocabulary also declares a source level and a lowering with one option (R7-05). The conformance test loads the file through an internal test parameter.
- The core corpus uses a frozen unit table, `test/corpus/model/test-units.json`, in place of `unit` at 0.y (R7-05). The conformance test loads the table through the same parameter. The table holds a few rows: a time unit, a unit for a ratio of ticks, a log unit and an angle. A core file can thus test a tick, a time axis, a part axis with `units` and a unit precedence.
- The vector files of the named core rules follow the rule of the core corpus. A vector holds only core words and `test` words, so a change of a base vocabulary changes no vector of a named core rule (R7-05).
- The core corpus holds no word of a base vocabulary, also after the gate of that vocabulary (R7-05). Each base vocabulary has a corpus of its own, `test/corpus/model/base/<id>/`, with an index of the same form.
- A file of the corpus of a vocabulary V holds only core words, `test` words and words of V (R7-05). The file can also hold the words of a base vocabulary whose 1.0 gate is not later than the gate of V. A file with a word of a later vocabulary goes into the corpus of that vocabulary. A `graph` file with a lowered `draw` level thus goes into the corpus of `draw`.
- The 0.y rules of a vocabulary apply to its corpus until the gate of its phase. From the gate, the rules of the 1.0 corpus below apply.
- A conformance file of a limit with a key names its limit value in the index, and the test sets that value in the configuration. A changed default thus changes no expected result. The commit of a changed default adds two files of the new default, at the limit and at the limit plus one (G5, R7-15).

The committed files and the snapshots have these rules (R4-19, R5-02, R6-04, R7-01):

- Each core version has one committed file of the first part, `test/model/manifests/<version>.json`. Each container version has one committed file of the container part, `test/model/manifests/container/<version>.json`. Each version of a base vocabulary has one committed file of its entries, `test/model/manifests/vocab/<id>-<version>.json`. A change of an item thus needs a raised version of that item, and a new container flag raises only the container version (R7-02).
- A snapshot holds the three parts of the manifest, the vector files, the corpus indexes and the expected results of each conformance file. The snapshots are the P1 snapshot, the P1b snapshot and the end snapshots of the slice. The end snapshots have the names `slice-end-1`, `slice-end-2` and so on. Each end snapshot also holds `test/model/slice-used.json`. "The end snapshot" is the end snapshot with the highest number.
- Each snapshot has a git tag `model-snapshot-<name>` on `main`, such as `model-snapshot-p1b` and `model-snapshot-slice-end-2` (R7-01). The tag names the commit of `main` that adds the line of the snapshot to `SHA256SUMS`.
- `test/model/manifests/SHA256SUMS` holds one line for each snapshot and each committed manifest file. A test fails when a file differs from its line.
- The history job of CI checks out the full history. The job fails when a committed line or a change record changes or goes away. The job also fails when a snapshot tag names another commit. A new end snapshot thus adds a line and changes no line.

The count has these rules (R6-01, R7-01). The count reads only git and files, so two people get the same count from one history (R4-01). A break counts a decision, not the test files that the decision touches (R5-01).

The units of one diff of the manifest, from an old state to a new state (R6-01, R7-02):

- A unit of the core row is one entry of the first part or of the container part, or one named core rule. A unit of the base row is one entry of the second part.
- Each entry that changes or goes away counts one unit. A change of an entry is a new name, type, required mark, default or formula. A change of a check entry is a new kind, parameter, error code or list of entries. A change of a rule entry is also a new text of its section, and a change of another section is a new text. A rename counts one unit when the entry carries `renamedFrom`.
- An entry that goes away counts one unit, also when an earlier record of the same range added the entry (R7-01).
- A new entry is an add, and counts no unit. A new required entry of a kind or a header of the old state counts one unit.
- A changed result of a file of the old state never links to an add. Its link to a new entry makes that entry a unit, because the meaning of the file changes (R7-03).
- A new check entry counts one unit when its list names an entry of the old state. The same check under an existing rule id counts one unit too, at that check entry. A check entry whose list gains only the entries that the same pull request adds is part of that add.
- A rule and the text of its section are one entry, so a change of both counts one unit (R7-02). The text and its rule are one decision.
- An add that replaces an entry marks the old entry with `replacedBy`. The mark is a change of the old entry, so the old entry counts one unit.
- A named core rule counts one unit when a vector of its file changes or goes away, however many vectors change. A vector is its input and its expected value, so a move or a new format of the file changes nothing (R6-01). A new vector is an add. The manifest entry of a named rule adds no second unit.
- A change of a base vocabulary counts only in the base row, never in the core row.
- A new value of a closed list, a new named core rule and the return of a reserved entry are adds. A changed default or range of a limit with a key is an add too, before and after the freeze. Reason: a limit is a budget of the configuration, not a rule of validity.
- A domain kind of P1b that uses a core form counts 0, such as a `chem:bond` with core `ends`.
- The fit2 scan reads each domain prop that its definition does not type as a reference (R5-08). The scan fails on such a prop when a value equals an id of the same document. A reviewed allow list in `test/model/fit2/` can name such a prop with a reason, such as a label that equals its node name. A declared reference prop is the core form of a reference, so a SysML typing prop passes. The scan also runs on the domain vocabularies of the slice.

The change records (R6-01, R7-01):

- Each pull request that changes the manifest, a vector file or an expected result adds one change record, `test/model/changes/<name>.json`. The folder only grows, and a record never changes.
- A record has four fields. `units` lists the units of the diff from the base of the pull request to its head. `adds` lists the adds of that diff. `results` lists each changed result with its file id, its old result, its new result and its link. `note` gives a short reason.
- The coverage check runs on each pull request, in the history job. The check computes the units and the adds of the diff of the pull request again. The check fails when `units` or `adds` of the record differ from them. Only this check compares a record with a diff (R7-01).
- The coverage check also fails on a changed result with no link, and on a link that breaks a rule of the links below.
- A revert is a new pull request with a new record. The record names the units of the revert, which are the units of the reverted change. A `git revert` of a merged pull request deletes its record file, so the revert pull request restores that file, or the history job fails.

The links of a record have these rules (R6-01, R7-03):

- A link names a unit or a new entry of the record, or a planned event of the list below.
- A link to an entry passes when the file holds that entry or its owner at one end of the pull request. A link to a check entry passes when the file holds an entry of the list of the check. A link to a section passes when a link to the rule of that section passes.
- A link to the id function or to the digest input passes for each file. A link to the expansion order passes for a file with a `core:use`. A link to the number texts passes for a file with a number.
- A link to the planned event of a fix names a section of the core section. The link passes only when the pull request changes neither that section, nor the manifest, nor a vector file.
- A link to the planned event of a correction names the corrected file and the reason. The link passes only when the pull request changes that file and changes no file of `src/`.

The count of a row of the kill criterion has these rules (R7-01):

- A row has a start snapshot and an end snapshot. Its range is the commit range between their two tags on `main`.
- The records of a row are the files of `test/model/changes/` that the range adds. The kill job lists them with this command:

  ```sh
  git diff --name-only --diff-filter=A model-snapshot-<start> model-snapshot-<end> -- test/model/changes/
  ```

- The core count of a row is the number of distinct core units in the union of the `units` of its records. The base count is the number of distinct base units. The adds of a row are the union of the `adds` of its records.
- The kill job runs in CI with the full history, as the history job does. Each row thus comes from git and from files alone.
- The union makes the count monotone. A revert names a unit that the union already holds, so the count stays the same. A later end snapshot only adds records to the range of a row, so a fired row stays fired.
- The kill job never compares the records of a row with the diff of its two snapshots. The job checks only that each result that differs between the two ends of the row has a link in a record of the row.
- The kill job also checks each link of a row to a fix. When the section of the link changed in the range, the link counts the unit of that section: its rule entry, or the section entry. The record of the pull request that changed the section already names that unit, so the count stays the same.
- The kill job prints the live count from the last snapshot tag to the head of `main`, also before the P1b snapshot exists (R6-04).
- A break is each unit that counts. The kill criterion counts breaks and reports adds. The kill job prints each add, each link to a fix and each correction of each row, with its record. The owner reads the list at the go, and the job prints each new such link after the go too (R7-03).

The conformance corpus keeps its expected results across versions (R5-01, R6-01, R7-04):

- An expected result of a good file is its stored hash and the result of each of its render paths. An expected result of a bad file is its rule id. A result changes when it differs between the two ends of a commit range, or when its file id goes away. The check compares file ids, not paths.
- The stored hash is the SHA-256 of the JCS text of the canonical model document as stored (R6-01). The core read writes each number and each string in its canonical text and changes nothing else. An embed with source text enters as its `source`, with no subtree, so a hash never holds the output of a reader. The readers of the embedded types have their own corpus in the slice and in their phase.
- The render paths test the meaning of a good file, not only its validity (R7-04). A core file has four paths, each with a SHA-256 as its result. `values` gives the physical value of each array place, after `scale`, `offset`, `endian` and the mask. `expand` gives the tree after the generic expander places each copy of each `core:use`, with each transform kept as its list of steps. `digest` gives the digest of each scope of section 10 of the decision record. `model` gives the text that the model writer writes after a read.
- In each path, an embed with source text enters as its source, with no subtree. A reader change of an embedded type thus changes no result of a core file.
- A file of a base corpus adds the `json` view of each schema that reads its vocabulary, from the gate of that vocabulary. A file of the corpus of `draw` also adds the `svg` writer of its drawing level. Other SVG routes are not paths of the corpus, because a layout engine and the fonts decide them. The gates "Slice equivalence" and "SVG equivalence" test those routes.
- No path calls a `Math` function, so Node and Bun give one result. A changed path result needs a link, as each other changed result does. The path results are evidence and never count.
- Each hash and each path leaves out each derived value and the version fields: `version` and `minVersion` of `scieng` and of each entry of `vocabularies`. The rule applies to the header of the document and to the header of each embed. The hash of a container vector also leaves out each chunk `offset`, and covers the decoded bytes of each chunk (R6-02).
- For each item that a file holds at 0.y, the conformance test gives the reader an internal test parameter. The parameter makes the reader take the version of the file as its own version of that item. The test thus checks the content rules of the current version. A version bump that changes nothing else changes no file and no expected result.
- The version rules have their own bad files, which read with no such parameter. A bad file of the exact-version rule names the version 0.0, which no reader has. In the first period, the reader checks `minVersion` against `version` before it compares the version with its own (section 9 of the decision record). These bad files thus keep their results at each raised 0.y version (R6-01).
- A forward file tests a document of a higher version than the version of the reader. Forward files exist only for items at 1.0 or higher, and they read with no test parameter (R7-15). The index marks the file, its item and its row of the reader table.
- Before the read, the test writes the version of the reader with the minor version plus one into the `version` field of that item. For row 3, the test writes the same version into `minVersion`. For row 2, the test writes that version with the minor version plus one into `minVersion` (R7-15). For a container vector, the test writes the version into bytes 8 to 11. No file and no test names a fixed higher version, such as core 1.1 (R6-01).
- Before the freeze, the manifest records the core changes. Each row of the kill criterion names the start snapshot and the end snapshot of its count.
- After the freeze, CI fails on each break of the first part. A changed section is not a break by itself (R7-03). Reason: the text of each add and of each return of a reserved name goes into the core section. Its pull request raises the minor core version and adds a record that names the section. The kill job prints the record.
- From the 1.0 gate of a base vocabulary, CI also fails on each break of its entries (R5-02). CI compares them with the committed file of the vocabulary version 1.0.
- The corpus of version 1.0 stays green. Each good file stays valid with the same stored hash and the same path results, and each bad file gives the same rule id. Only four planned events change an expected result, and no planned event counts as a break:
  - The 1.0 gate of an item: the freeze for the core and the container, and the gate of its phase for a base vocabulary. The gate commit writes 1.0 into the version fields of the item in each file of each corpus that names the item (R7-05). The bad files of a version rule keep their versions (R6-02). The stored hashes and the path results stay the same. Each bad file of the first-period version rule of the item gets the rule id of row 1 of the reader table.
  - The return of a reserved name in a minor core version, before or after the freeze. The name is a name of section 18 of the decision record, or an entry that the freeze reserved. In the same commit, each bad file whose last reserved entry comes back moves to the good set (R6-02). The moved file gets the fields that the new design needs. The commit writes the new core version into each moved file and records the results of its read.
  - A fix of the code to the text of the design file (R6-01). The link names the section of the core section that the old result did not obey. The pull request changes neither that section, nor the manifest, nor a vector file, and the kill job checks the section over each row (R7-03).
  - A correction of a conformance file (R7-03). The link names the file and the reason. The pull request changes that file and no file of `src/`, and the file keeps its id.
- CI fails on each other change of an expected result.
- An add needs a raised minor version of its item and a change record. The add also needs a name from section 18 of the decision record, or a design commit. A design commit for a new field states that an older reader can ignore the field (R3-09).
- A test pull request that changes the alignment constant fails. A test pull request that adds `ragged` with `offsets` in the next minor core version passes. The bad files of `ragged` move to the good set with `offsets`. A fixture that changes one id vector counts 1, and a fixture that adds a value of `dtype` counts 0.

The worked examples of the count (R5-01, R6-01, R7-01). The kill test holds each example as a fixture. A range can hold one pull request or many, and the counts stay the same.

| Case | Core row | Base row | Adds | Why |
|---|---|---|---|---|
| A new optional core entry with a raised 0.y core version. The corpus holds 40 good files. | 0 | 0 | 1 | Each valid document stays valid. No stored hash and no path result changes, so the entry is an add. |
| A new required header field. Each of the 40 good files gets the field. | 1 | 0 | 0 | A new required entry of a header of the old state counts one unit. The change record links each of the 40 changed results to that entry (I6-01). |
| The case above, and a rename of the core field `element.type` with `renamedFrom` in the same range | 2 | 0 | 0 | The union holds the two entries once each, in one pull request or in two. |
| A changed default value, such as the default `utf16` of `positionEncoding` | 1 | 0 | 0 | The default is part of the entry, so the entry changes (P6-02). |
| One fix of id rule 3 that changes 8 vectors of the id vector file | 1 | 0 | 0 | One named core rule counts once, however many of its vectors change. |
| A new format of the id vector file, or a move of the good files into a subfolder | 0 | 0 | 0 | The vectors keep their inputs and expected values, and the files keep their ids (P6-10). |
| A rename of the core field `basePoint` with `renamedFrom`. 5 good files hold the field. | 1 | 0 | 0 | The entry counts once. The change record links the 5 changed results to that entry. |
| A new field `origin` that replaces `basePoint` | 1 | 0 | 1 | The add marks `basePoint` with `replacedBy`, so the old entry counts one unit (P6-02). |
| The DOT model reader of slice part 1. Core files hold `dot` embeds with source text. | 0 | 0 | 0 | The stored hash and each path take the source text of each embed, not the output of the reader (P6-01, K6-04). |
| A removed prop of `graph:edge`. 6 files of the `graph` corpus hold the prop. | 0 | 1 | 0 | A change of a base vocabulary counts only in the base row. The core corpus holds no word of `graph`. |
| A deleted good file that tests `core:axis`, with no unit and no event in the range | 0 | 0 | 0 | The coverage check fails, because the result of the file id goes away with no link. A move keeps the file id. |
| A fix of the JCS code to the text of its section. The section does not change. 6 good files get a new hash. | 0 | 0 | 0 | Each changed result links to the planned event of a fix. The section is the same at the two ends of the row, and the kill job prints the link. |
| A raised default of `maxEmbeds` | 0 | 0 | 1 | A limit default is an add. The limit files set their limit in the configuration, so no result changes (P6-04). |
| The P2 gate: `graph` goes to 1.0, and the end field `path` comes back in the next minor core version | 0 | 0 | 1 | Both events are planned. The stored hashes and the path results stay the same. The bad files of `end.path` move to the good set, and the entry comes back. |
| The P3 gate: `chart`, `data` and `unit` go to 1.0 | 0 | 0 | 0 | A planned event. The stored hashes stay the same. The bad files of the first-period version rule of each item get the rule id of row 1. |
| A change of the default of `positionEncoding` in one pull request, and its revert in a later pull request of the same range | 1 | 0 | 0 | Each of the two records names the entry, so the union holds one unit. A revert never lowers the count (P7-01). |
| A new optional entry `array.order` in one pull request, and its removal in a later pull request of the same range | 1 | 0 | 1 | The add counts no unit. An entry that goes away counts one unit, also when the same range added it (P7-01). |
| A new optional entry in one pull request, and a change of its default in a later pull request of the same range | 1 | 0 | 1 | The second pull request changes an entry of its old state (K7-03). |
| `slice-end-1` holds 4 core units, so row 2 fires. Before `slice-end-2`, one pull request reverts `end.ref`, and another adds `end.target` with no `replacedBy`. | 4 | 0 | 1 | The revert names `end.ref` again, and the add counts no unit. The range of `slice-end-2` holds each record of `slice-end-1`, so row 2 stays fired (P7-01). |
| One change of the range check that 8 count fields share, with the text of its section | 1 | 0 | 0 | The check is one entry, and the rule and its text count once together. The 8 fields name the check and add no unit (K7-01). |
| The same new check on 7 entries of the old state, under a new rule id or under an existing rule id | 1 | 0 | 0 | Each form changes one check entry (P7-03). |
| A lower JSON depth bound | 1 | 0 | 0 | The bound is an entry of the first part (I7-01, P7-02). |
| A new text of the section of the duplicate-key rule, and the code that follows the text, in one pull request or in two | 1 | 0 | 0 | The section is part of the rule entry. A link of the second pull request to a fix does not lower the union (K7-02). |
| A corrected typo in a good file, with no change of `src/` | 0 | 0 | 0 | The changed result links to the planned event of a correction, and the kill job prints the link (I7-03). |
| A rename of `chart:trace` at 0.y | 0 | 1 | 0 | The id vectors use `test` words, so no vector of a named core rule changes (K7-04). |
| A changed result of a file that holds no entry of the diff, with a link to an entry of the diff | 0 | 0 | 0 | The link breaks the rule of links, so the coverage check fails (P7-02). |

The thresholds of the kill criterion count units again, as in round 2, when a break was one entry. The owner signs the thresholds in `kill.md` (Q15). `kill.md` also states the units that the lead expects from each part of the slice (R6-16).

## Parallel phases

P3 and P4 run in parallel after P2. Both can need a core addition. The rule:

1. A core addition lands first as its own pull request on `main`.
2. That pull request raises the core minor version and adds the manifest file of the new version.
3. The other branch then rebases on `main`.
4. The core version of the manifest must rise strictly.
5. After the P3 gate, P4 only adds words to `data` (R7-16). P4 states its `data` words before the P3 gate, or adds them in a minor version.

A second pull request with the same core version adds the same manifest file, so git gives a conflict. The test reads files, not the git history. The design file, `src/types.ts`, `src/pairs.ts` and the reports of `bun run docs:map` change only in a pull request that is rebased on `main`.

## Signatures

Each act of the owner is a file in `docs/analysis/universal-model/signatures/`: `kill.md`, `go.md`, `freeze.md` and `pilot-<n>.md` (Q22, R7-09).

- Each file has a fixed form: the act, the numbers, the date and the commit of the plan. `go.md` also names the SHA-256 of the P1 snapshot, the P1b snapshot and each end snapshot of the slice (R6-04). It names the SHA-256 of the results file of the kill test too (R5-02).
- The control of Q23 proves each signature file, and the lead never merges such a pull request (R4-19).
- While the lead acts on GitHub with the account of the owner, no control protects a signature, the kill test or `ci.yml` (R5-10). The owner account is an admin of the repository, and an admin can change or turn off a ruleset. GitHub does not count an approval from the author of a pull request. A check in CI runs under the control of the same account, so no CI test can prove a signed tag either (R6-16). Q23 thus blocks P1.
- The lead default of Q23 (R5-10, R6-05, R7-11): the lead acts through an account of its own, with write access and no admin role. Before `kill.md` merges, the owner makes the settings below. The answer of Q23 must protect each path that CI and the kill job run, the release tags, the releases and the publish credential.
  - A ruleset on `main` requires a pull request and the review of a code owner. The ruleset dismisses an approval after a new push. The ruleset requires the checks of `ci.yml` other than the kill job, on a branch that is up to date with `main`. Each required check must come from the GitHub Actions app. The ruleset forbids a force push and a delete. The owner account is the one bypass actor, in the mode "for pull requests only" (R7-11). The owner can thus merge a pull request of its own, and no push to `main` skips a pull request.
  - A file `CODEOWNERS` names the owner account for each path of the repository. Each pull request of the lead thus needs the review of the owner. The tests, the scripts, the test configuration, the package files and the workflows are thus protected.
  - A tag ruleset lets only the owner account create, move or delete a release tag `v*`. The ruleset also lets no other account move or delete a tag `model-snapshot-*` (R7-01).
  - The publish credential lives in a protected environment with the owner as the required reviewer, and the environment accepts only a `v*` tag. Trusted publishing with no stored token meets the requirement only under two conditions (R7-11). The configuration of the registry names that environment, and the publish job runs in it.
  - Immutable releases are on, or the release workflow is the one writer of a release and its assets (R7-11). The engine downloads the TeX bundles from a release, so the answer protects the assets too.
  - The sessions of the lead reach GitHub only through the lead account (R7-11). The owner removes each connection of the owner account from them. The answer of Q23 lists each app that the repository has, with its permissions.
  - No app can write the administration, the environments, the secrets or the workflows of the repository, and no app is a bypass actor. No deploy key has write access (R7-11).
- The signed tag of round 4 goes. Reason: a check in CI runs under the control of the same account (R6-16).
- The test job of CI checks out at depth 1 and reads only files. The history job and the kill job check out the full history (R7-01). The history job checks `SHA256SUMS`, the change records, the snapshot tags and the coverage of each pull request. The job also checks that the commit of the plan in each signature file is on `main`. The kill job computes the rows from git and files.
- The kill test runs from P1b on, in a CI job of its own (R5-02). The job fails when a stop row of the kill criterion has fired. The gate of each later step of the model requires the job, and the ruleset does not. A fired row thus never blocks a pull request of the current code. The job also fails when `go.md` says "go" and a stop row has fired. The job prints the live count against the last snapshot tag, also before the P1b snapshot exists (R6-04).
- From the first pilot signature on, the kill job compares the versions of the end snapshot with the last pilot signature file (R7-09). The job fails when the core version or the version of a pilot vocabulary differs. A change that the pilot needs thus needs a second run.
- At the go, the kill test writes the numbers of each row into the results file `signatures/kill-results.json`, with row 4 for each pilot run (R7-09). `go.md` names the SHA-256 of the file. After the go, the test checks that file against `go.md`, and prints each link to a fix and each correction of each new record (R7-03). Reason: the data of the pilot row and the size row retire with the re-score test and the fit2 test.
- The no-go pull request removes the kill test with the model code.

## The pilot

The pilot measures whether model hosts can write the text form. The design:

- The lead runs the pilot outside the engine, as a manual step. The engine gets no network code and no MCP code.
- Before each run, a pre-run commit holds the prompts, the vocabularies, the model-host ids, the temperature, the scoring rules and the checklist of each prompt. The prompts are `.json` files. The commit names the arm of the kill and holds each of the 50 prompts of each arm (R4-18).
- The run uses a raw API of each host with no tools and no repository. The lead runs one time and commits each attempt with its request id and its time. Before run n, the owner signs `signatures/pilot-<n>.md` (R7-09). The file names the pre-run commit, the core version and the version of each pilot vocabulary.
- After a change of the core or of a pilot vocabulary, the lead runs a second time from a new pre-run commit (R6-04, R7-09). Row 4 then fires when either run meets a stop condition, so a second run is never a second chance. No third run comes. After the second run, a further change of the core or of a pilot vocabulary before the go fires row 4.
- After an API error or an empty reply, the lead sends the prompt one more time, and the record holds both request ids. A second such failure is a failed first try (R5-14).
- The vocabularies are `graph`, `chart`, `draw`, `doc` and the core table and array forms. Each has a definition file in `src/` from P1. These four vocabularies are the pilot vocabularies of this plan.
- Two arms. The first arm gives the host the writer guide and no schema. The second arm gives the host the guide and the generated JSON Schema. Constrained decoding, where a host has it, is a third arm. The arm of the kill exists on both hosts.
- Two model hosts (Q7). Each arm has 50 distinct prompts, and each prompt goes to each host of the arm. An arm on both hosts thus has 100 documents, 50 for each host. The third arm has 50 documents for each host with constrained decoding (R6-16).
- A valid document on the first try gives no error, no warning of an unknown vocabulary and no warning of an unknown field. The document also meets the checklist of its prompt: the expected kinds and counts.
- The repair rate is the share of documents that are valid after at most two repairs from the validator messages.
- The raw outputs go into `docs/analysis/universal-model/pilot/`. A CI test scores them again, offline. The count of first tries must be 50 times the count of the pairs of host and arm in the pre-run commit (R5-14). A host with no constrained decoding thus has no third arm. The test also checks that each failed first try has at most two repairs.
- The re-score test pins the core version and the vocabulary versions of the pilot commit. A later change of one of these versions retires the test, and its last result stays committed.
- The kill criterion uses the arm that the tool contract of the Q7 review gives. With no such decision, the kill uses the first arm.

## The kill criterion

The owner signs the criterion and its numbers in `signatures/kill.md` before P1 starts. The work stops in each of these cases:

| Measure | Stop when | Reason |
|---|---|---|
| Breaks of the core that P1b needs | More than 5 units, from the P1 snapshot to the P1b snapshot | P1b maps all types. More breaks show that the P1 core does not hold the internal models. The section "The core manifest" defines a unit: one entry of the first part or of the container part, or one named core rule. |
| Breaks of the core that the risky slice needs | More than 3 units, from the P1b snapshot to the end snapshot of the slice | The slice tries each risky area. The changes of P1b do not count here. The end snapshot comes before the reservations of the freeze. |
| Breaks of the base vocabularies that P1b and the slice need | More than 10 units, from the P1 snapshot to the end snapshot of the slice | The second part of the manifest (R4-01). Many breaks of the base words show that the shared vocabularies of the core do not hold the types. A change of a base vocabulary counts only in this row (R5-01). |
| First-try validity of the pilot arm of the kill | Fewer than 70 of 100 valid, or one host with fewer than 32 of its 50 | One stage of 50 prompts goes to both hosts (R4-18). The lower bound of the 95 % Wilson interval at 70 of 100 is 60.4 %. The floor for each host stops a weak host. |
| Size of the model at scale | More than 3 measured input types with a ratio over 16 | The ratio is the growth of the model text over the growth of the source, from a generated source of about 100 KiB to one of about 1 MiB. The model uses the P1 core through the mappings of P1b, as the engine writes it. The 177 samples are 19 bytes to about 3 KB, so their ratio measures the header. |

A test computes each number from committed data and prints it. The numbers are lead defaults (questions Q3 and Q15). The owner can change them only in the signed file before P1. The plan names three tests apart (R5-17). "The kill test" computes the stop rows. "The size test" prints the size row. "The kill-file test" checks that `kill.md` exists when the design file holds the core section.

- The go probability of the pilot row is 0.023, 0.162, 0.525, 0.879 and 0.991 at a true rate of 60, 65, 70, 75 and 80 %. With one host at 50 % and the other at 95 %, the go probability is 0.03.
- With two independent runs, the go probability is 0.001, 0.026, 0.276, 0.773 and 0.982 at the same true rates (R7-09). `kill.md` states the numbers of one run and of two runs.
- Each prompt goes to both hosts, so the two documents of one prompt are not independent (R5-14). At a prompt correlation of 0.3, the go probability at a true rate of 60 % is 0.041. `kill.md` states this effect.
- For each entry of `INPUT_TYPES`, `kill.md` names a source file of `test/corpus/` by path and SHA-256 (R4-17, R5-13). It also names the generator, the two sizes, the configuration and a state. The source file is the largest source file of the type, never an expected output or a script. A type with no folder of its own names a file of another folder. The generator repeats the content of the source file with new names, up to the size.
- A type whose cap is a limit with a key measures at a value of the key that `kill.md` states (R6-16). Such a type counts in the row. Examples are `maxChemChars` of `smiles` and `mol`, and `maxMathChars` of `math`.
- The state is "measured", "capped at N bytes" or "not measured", with a reason. A type is capped when its stage refuses a generated source under 1 MiB, by any limit. N is the largest generated source that the stage accepts, and the ratio of a capped type goes from N/10 to N. Examples are `newick`, `wavedrom` and `graphml`.
- A type capped by a limit with no key prints its ratio but does not count in the row (lead default). Reason: its stage keeps each source under N, so its model stays far under `maxModelBytes`. `kill.md` states the least count of measured types, and the size test fails under it (R6-16).
- The ratio measures the JCS text of the model, so the indent of the pretty form does not change it. A type with arrays measures the container: the JSON region and the array bytes together.
- The model holds each position that the reader has at P1b. `kill.md` names each type whose reader has no positions at P1b. A type whose reader gets positions in the slice, such as `dot`, measures again at the end snapshot with positions, and that ratio counts (R6-16).
- The size test prints a state for each entry of `INPUT_TYPES`. The test fails on a row with no state, or on a source file whose SHA-256 differs from `kill.md`. The test also computes each state again and fails when a state differs from `kill.md` (R6-16).
- At a ratio of 16, the model of a 3.9 MiB source fits `maxModelBytes` of 64 MiB. For a type over the ratio, P1b states the largest source that fits.

On a no-go:

- `model` and `scng` never joined `OUTPUT_FORMATS`, because they join only after the go. The model keys never joined `SciengConfig`, for the same reason.
- `RenderError.limit`, `LIMITS`, the limit functions, the byte ranges of the readers and the loss records of the readers stay. A release can thus hold them with no break.
- The validator, the scanner, the container, the vocabularies and the model routes leave `src/` in one pull request.
- `json` stays the 13 schemas, made as today. The readers do not write the model, so no second `json` family exists.
- `json` and `./schemas/*` leave experimental at the next release.
- The rule "no new schema" lapses. A new type can get a schema of its own again, under the version rule of the engine design.

## The 13 changes of the fit check by phase

| Changes | Phase |
|---|---|
| 1 to 9, 11 and 13 (ends, id and key, arrays, derived, units, numbers, mask, positions, axes, open slots, unit vocabulary) | P1, as core rules and base vocabularies |
| 10 (the request part) | P1 for the rule, #282 for the option flag, P2 to P4 for each pair |
| 12 (`chart` as a base vocabulary) | P1 for the definition file, P3 for the readers |

## Current code and plan tests

The items of the current code come in this order:

| Item | Issue | Before |
|---|---|---|
| The flags of `OptionSpec` for an option that changes the content and for an option that changes a lowering, and the record of each such option (R4-05) | [#282](https://github.com/danielsimonjr/sciengjs/issues/282) | #280, and the request test of P1 |
| The fit check as a CI test on the P1 core | [#280](https://github.com/danielsimonjr/sciengjs/issues/280) | The end of P1 (P1 gate) |
| The statement in the engine design that an `ArrayBuffer` is outside the heap limit of a worker, step 1 of the issue | [#287](https://github.com/danielsimonjr/sciengjs/issues/287) | The P1 design commit |
| A bound for each stage that allocates typed arrays, steps 2 to 4 of the issue | [#287](https://github.com/danielsimonjr/sciengjs/issues/287) | The risky slice |
| A general cap of 100 warnings in `render` | [#288](https://github.com/danielsimonjr/sciengjs/issues/288) | The security gates |
| A copy of a `Uint8Array` view to a buffer of its own length before the worker | [#289](https://github.com/danielsimonjr/sciengjs/issues/289) | The risky slice |
| An SVG sanitiser gap in the current engine | PR [#290](https://github.com/danielsimonjr/sciengjs/pull/290) | Done: the pull request is merged. |
| The cost and the bounds of `sanitizeSvg`, and the image check inside SVG content (item N15) | Issue to come | The security gates |
| One result on Node and on Bun for the `Math` values of the stages (item N16) | Issue to come | P2 |
| The escaping tests of each writer with hostile keys | [#284](https://github.com/danielsimonjr/sciengjs/issues/284) | The security gates |
| A nesting limit for DOT subgraphs, and no `E_INTERNAL` at depth 3,000 | [#285](https://github.com/danielsimonjr/sciengjs/issues/285) | The security gates |
| A warning or a loss record for each silent drop of `gpx` | [#281](https://github.com/danielsimonjr/sciengjs/issues/281) | The risky slice |
| A warning or a loss record for each `dot` attribute whose name starts with `_` (item N19) | [#281](https://github.com/danielsimonjr/sciengjs/issues/281) | The risky slice |
| A warning or a loss record for each silent drop of the other readers | [#281](https://github.com/danielsimonjr/sciengjs/issues/281) | P2, because source coverage needs the drop lists |
| The section "The text of a warning" and the list "HTML to Markdown" of the engine design, and the functions `returnedWarning`, `linkUrlAllowed` and `imageUrlAllowed` of `src/` (R7-06) | PR [#293](https://github.com/danielsimonjr/sciengjs/pull/293), release 1.3.1 | This plan and the decision record merge to `main`. The decision record names them, and `main` holds them only after PR #293 merges. The P1 design commit adds the rule of `imageUrlAllowed` to the list. |
| The experimental label of `json` and `./schemas/*` | [#283](https://github.com/danielsimonjr/sciengjs/issues/283) | Done: PR [#291](https://github.com/danielsimonjr/sciengjs/pull/291) is merged. Release 1.3.0 is never published. Release 1.3.1 (PR [#293](https://github.com/danielsimonjr/sciengjs/pull/293)) ships the label in its place (R6-17). |

The plan-level tests have these phases:

| Test | Phase |
|---|---|
| Each file of `src/structure/schemas/` is in exactly one build phase scope, P2 to P6 (R5-14). Each change 1 to 13 maps to a phase. Each roadmap gate cell is a link to this plan. Each open item N of the register is in a row of this plan, with its issue or "Issue to come" (R4-21). | N0 |
| Each entry of `INPUT_TYPES` is in exactly one build phase scope, P2 to P6 (R5-14). The test reads only names in backticks. A schema name in a scope stands for each type of the `source` list of its schema file. The slice scope does not count, because its types come back in the phase of their schema. | N0 |
| Each base vocabulary `doc`, `graph`, `data`, `chart`, `draw`, `geom` and `unit` goes to 1.0 in exactly one gate of the phase table (R5-11). | N0 |
| A docs test resolves each section of the engine design and each function of `src/` that the decision record names (R7-06). | N0 |
| The release guard: `./schemas/*` ships only with the experimental note. `OUTPUT_FORMATS` holds `model` or `scng`, and `SciengConfig` holds a model key, only when `signatures/go.md` says "go". | N0 |
| The kill-file test: the design file holds the core section only when `signatures/kill.md` exists. | Kill criterion |
| The conformance corpus and its agreement with the generated JSON Schema | P1 |
| The writer guide with examples | Pilot |
| The signature tests of the section "Signatures", the pilot signature files included (R7-09) | Pilot, go or no-go |
| The coverage check: each changed expected result of a conformance file has a link in a change record (R6-01). The units and the adds of each record equal the diff of its pull request (R7-01). | P1 |
| The lint test of the form of the manifest (R7-02) | P1 |
| The parity test: each pair with a model output has a parity test or a native-only entry (R7-13) | P5 |
| The import-graph test | P2 |

The contract review of `scieng-mcp` (Q7) is a recorded review in the pilot step, not a test of this repository.

## The rules of each phase

- Each phase follows the rules of `AGENTS.md`. The design comes first, then the failing test. Each phase passes the gates of the build plan, with one change fragment and one five-axis line in `todo.md`.
- Each new reader, each new tokenizer and each new numeric routine gets a mutant list with a baseline.
- Each phase moves the warnings of the readers that it touches to loss codes. The `warnings` text comes from the records and stays byte-equal, except each value from the document (R5-15). Such a value gets the quote of section 17 of the decision record. The migration test compares the text after it quotes the same values.
- After P1, no new schema comes. A new input type gets a `model` pair. The type gets a `json` pair only when one of the 13 views fits. While the views are experimental, the owner can widen the `source` list of a view for a new type (Q21).
- The 13 current schemas stay. From P2, the projection modules make them as views of the model. The schemas do not retire.
- A change to a current schema needs its own decision. An additive optional field is permitted when the model round trip stays green.
- Each gate that counts input types counts `INPUT_TYPES` from `src/types.ts`, not a constant.
- The roadmap links the gates of this plan. The roadmap does not copy them.
- The model adds no runtime dependency without the approval of the owner.

## Release and semver

- PR #291 marks the `json` output and the `./schemas/*` exports as experimental in the README (question Q1, #283). Release 1.3.0 is never published. The owner chose to publish release 1.3.1 in its place (PR #293), and its change log marks them as experimental (R6-17).
- `model` and `scng` join `OUTPUT_FORMATS`, and the model keys join `SciengConfig`, only after the go. Before the go, no release holds them.
- The model output formats stay experimental until the core freeze. After the freeze, each vocabulary at version 0.y stays experimental, and the README names the stable vocabularies. A document is stable only when each item that it names is at 1.0 or higher (R5-04). A vocabulary that only lowered levels name does not count, because a reader can drop such a level (R6-10). A document with a unit code thus stays experimental until the P3 gate.
- The views leave experimental at a release that the owner names (Q19). On a no-go, they leave experimental at the next release. After that release, a change of a view schema follows semver. A removed or changed field is a major version.
- The change log names the core version and the vocabulary versions of each release.

## The research team of R0

Four researchers work in parallel. Each writes one file in `docs/analysis/universal-model/`, in Simplified Technical English.

| Researcher | File | Task |
|---|---|---|
| Matrix | `concept-matrix.md` | Read the readers, the models and the 13 schemas in `src/`. List the concepts of each input type and of each output format. |
| Graphs and meaning | `survey-graphs.md` | Survey RDF and JSON-LD, property graphs and GQL, GraphML, and STEP with EXPRESS against the criteria. |
| Arrays and data | `survey-arrays.md` | Survey netCDF with CF, HDF5, Zarr, Apache Arrow and ONNX against the criteria. |
| Documents, scenes and compilers | `survey-documents.md` | Survey the Pandoc AST, unist, OpenUSD, glTF and MLIR against the criteria. |

The lead then writes `decision.md` from the four files, and the owner reviews it.

## The adversaries of R1

R1 runs in rounds. In each round, adversaries work in parallel, and each writes one report. The lead merges the reports into `challenge-register.md` and changes the record and the plan. A new round starts after each round with a critical or a high finding (Q13).

Round 1 had five adversaries:

| Adversary | Role | Findings |
|---|---|---|
| Hacker | Attacks the model as a hostile input, with proof scripts. | 25 |
| Challenger | Challenges the specification: contradictions, gaps and two readings of one rule. | 24 |
| Futurist | Tests the design against the formats and the users of the next 5 to 10 years. | 19 |
| Coverage | Writes real corpus sources in the core form and finds the input types that do not fit. | 20 |
| Plan | Challenges the phase order, the gates, the release and the migration. | 21 |

Round 2 had four adversaries. Each checked the round-1 themes of its area and attacked the rewritten text:

| Adversary | Role | Findings | High |
|---|---|---|---|
| Security | Attacks the rewritten design as a hostile input, with proof scripts. | 15 | 5 |
| Consistency | Reads the rewritten design line by line for contradictions and two readings. | 15 | 6 |
| Coverage and future | Writes the round-1 sketches again in the new form and tests later formats. | 15 | 5 |
| Plan and gates | Challenges the new phase order, the gates, the kill criterion and the pilot. | 15 | 8 |

Round 3 had five adversaries. Each checked the earlier themes of its area and attacked the text of round 2:

| Adversary | Role | Findings | High |
|---|---|---|---|
| Implementer | Builds the core algorithms from the design text alone, on Node and on Bun. | 14 | 4 |
| Consistency | Reads the design line by line for contradictions and two readings. | 15 | 2 |
| Security | Attacks the design as a hostile input, with proof scripts. | 15 | 2 |
| Plan and gates | Checks that each gate and each number of the plan can be measured. | 15 | 2 |
| Coverage and future | Writes seven real documents in the new form and tests later formats. | 15 | 3 |

Round 4 had five adversaries. Each checked the earlier themes of its area and attacked the text of round 3:

| Adversary | Role | Findings | High |
|---|---|---|---|
| Plan and gates | Checks that each gate and each number of the plan can be measured. | 12 | 1 |
| Consistency | Reads the design line by line for contradictions and two readings. | 15 | 1 |
| Security | Attacks the design as a hostile input, with proof scripts. | 13 | 1 |
| Implementer | Builds the core algorithms from the design text alone, on Node and on Bun. | 14 | 0 |
| Coverage and future | Writes eight real documents in the new form and tests later formats. | 11 | 0 |

Round 5 had five adversaries. Each checked the earlier themes of its area and attacked the text of round 4:

| Adversary | Role | Findings | High |
|---|---|---|---|
| Plan and gates | Checks that each gate and each number of the plan can be measured. | 11 | 1 |
| Consistency | Reads the design line by line for contradictions and two readings. | 13 | 0 |
| Security | Attacks the design as a hostile input, with proof scripts. | 9 | 0 |
| Implementer | Builds the core algorithms from the design text alone, on Node and on Bun. | 13 | 1 |
| Coverage and future | Writes real documents in the new form and tests later formats. | 9 | 1 |

Round 6 had five adversaries. Each checked the earlier themes of its area and attacked the text of round 5:

| Adversary | Role | Findings | High |
|---|---|---|---|
| Plan and gates | Checks that each gate and each number of the plan can be measured. | 13 | 1 |
| Consistency | Reads the design line by line for contradictions and two readings. | 12 | 0 |
| Security | Attacks the design as a hostile input, with proof scripts. | 8 | 0 |
| Implementer | Builds the core algorithms from the design text alone, on Node and on Bun. | 15 | 1 |
| Coverage and future | Writes real documents in the new form and tests later formats. | 10 | 0 |

Round 7 had five adversaries. Each checked the earlier themes of its area and attacked the text of round 6:

| Adversary | Role | Findings | High |
|---|---|---|---|
| Plan and gates | Checks that each gate and each number of the plan can be measured. | 6 | 1 |
| Consistency | Reads the design line by line for contradictions and two readings. | 14 | 0 |
| Security | Attacks the design as a hostile input, with proof scripts. | 10 | 0 |
| Implementer | Builds the core algorithms from the design text alone, on Node and on Bun. | 13 | 0 |
| Coverage and future | Writes real documents in the new form and tests later formats. | 9 | 0 |

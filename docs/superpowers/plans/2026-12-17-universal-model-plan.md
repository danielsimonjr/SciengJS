# Plan: the universal model

The [roadmap](../../ROADMAP.md#universal-model) gives the current scope of issues #270 to #276.
The steps and gates below record the original plan. They add no requirements to those issues.

**Research record.** Round 10 of [#296](https://github.com/danielsimonjr/sciengjs/issues/296) meets the stop rule of Q13. The five reviews found 0 critical, 0 high, 9 medium and 7 low findings. Each review confirmed the change for I9-01. The owner accepted the defaults of Q15, Q16 and Q22. The owner approved P1 in chat and then selected the [interim P1 baseline](#interim-p1-baseline).

**Research specification:** [`../specs/2026-12-17-universal-model-research.md`](../specs/2026-12-17-universal-model-research.md). **Tracking:** umbrella issue [#276](https://github.com/danielsimonjr/sciengjs/issues/276).

**Design record:** [`../../analysis/universal-model/decision.md`](../../analysis/universal-model/decision.md). **Challenge register:** [`../../analysis/universal-model/challenge-register.md`](../../analysis/universal-model/challenge-register.md).

## How to read this plan

The work has two research phases and a step for the current code. Then come a signed kill criterion and a core phase. Five steps then test the core before the freeze: P1b, the security gates, the risky slice, the pilot and the go or no-go. Five build phases follow the freeze. Each phase has a tracking issue, a scope and a gate. A phase starts only after the gates of the phases before it pass. P3 and P4 are the one exception: they run in parallel after P2, with the rule of the section "Parallel phases".

The research and the adversarial review can change the scope of each build phase. Then this plan changes in its own commit.

In this plan, "the design file" is the engine design, `../specs/2026-11-01-scieng-engine-design.md`. "The core section" is the section with the heading "The model core" that the P1 design commit adds to the design file (R4-26, R5-17). A "unit" of the break count is the stable key of one entry of the manifest, or one named core rule (R5-01, R8-03). A section of the design file is never a unit (R8-01). The section "The core manifest" defines the count and the coverage check of the change records (R6-01, R7-01).

No build phase starts before the owner accepts the decision record of the research. The owner accepted the record on 2026-12-17. The owner accepted the phase order of round 1 of R1 on 2026-12-17 (question Q12 of the challenge register). The adversarial review R1 stops only after a round with zero critical and zero high findings (owner decision Q13). No fixed number of rounds applies. Round 10 meets that rule. The signature gates of P1 still apply.

## Phases

| Phase | Issue | Scope | Gate |
|---|---|---|---|
| R0 Research | [#269](https://github.com/danielsimonjr/sciengjs/issues/269) | The concept matrix, the survey of the prior art and the decision record. | The owner accepts `docs/analysis/universal-model/decision.md`. Done on 2026-12-17. |
| R1 Adversarial review | [#278](https://github.com/danielsimonjr/sciengjs/issues/278) and [#296](https://github.com/danielsimonjr/sciengjs/issues/296) | Rounds of adversaries attack the design and the plan. After each round, the lead merges the findings into the challenge register and changes the record and the plan. | Each finding is in one theme, and each theme has a decision. The last round has zero critical and zero high findings (Q13). Round 10 meets the stop rule. The owner accepted the defaults of Q15, Q16 and Q22. The owner approved P1 in chat and then selected the [interim P1 baseline](#interim-p1-baseline). |
| N0 Current code | [#280](https://github.com/danielsimonjr/sciengjs/issues/280) to [#285](https://github.com/danielsimonjr/sciengjs/issues/285), [#287](https://github.com/danielsimonjr/sciengjs/issues/287) to [#289](https://github.com/danielsimonjr/sciengjs/issues/289), and PRs [#290](https://github.com/danielsimonjr/sciengjs/pull/290), [#291](https://github.com/danielsimonjr/sciengjs/pull/291) and [#293](https://github.com/danielsimonjr/sciengjs/pull/293) | The items of the current code, in the order of the section "Current code and plan tests". The docs tests of the plan and the release guard. | Each item is done before the step that needs it. |
| Kill criterion | Issue to come | The lead records the P1 approval and the accepted Q15 numbers in `signatures/kill.md`. See the section "Signatures". | The file is on `main` before the first commit of P1. A docs test fails when the design file holds the core section and `kill.md` is absent. |
| P1 Core | [#270](https://github.com/danielsimonjr/sciengjs/issues/270) | The core in the design file, in its own commit: the version rule, the name rules with the id vectors, the scanner, the limits table, the threat model, inline arrays with units, axes and tables, loss records, the rules of levels and of use, and the container byte specification with its test vectors. `core:use` with its validator and its expander. The registry `LIMITS` and the field `limit` of `RenderError`. The definition files of the seven base vocabularies, `data` included (R6-03). The core corpus with its test vocabulary and its frozen unit table (R7-05), a corpus for each base vocabulary (R6-02), and the keywords of the generated schemas in `test/support/json-schema.ts`. | See the section "Gates". P1b counts against the verified [interim P1 baseline](#interim-p1-baseline) (R7-01). |
| P1b Second fit check | [#270](https://github.com/danielsimonjr/SciengJS/issues/270) | The internal model of each type of `INPUT_TYPES` maps into the P1 core of `src/`, as a CI test in `test/model/fit2/`. The domain vocabularies of P1b stay in `test/model/fit2/`. The prototype of `trials/` takes no part. | One case for each entry of `INPUT_TYPES` other than `model` and `scng`. Each mapping uses only manifest fields and defined vocabulary words. Zero `BEND:` notes, no branch for one type in the validator, and an opaque share under its budget. The no-cheat walk runs on the internal model of each type and fails on each leaf with no place and no loss record (R4-20). The loss budget applies from P1b in leaves: the leaves under loss records are at most 5 % of the leaves of the walk of each type (R5-14). The fit2 scan of the section "The core manifest" passes (R5-08). The fit2 report lists each core entry that P1b uses. The lead reports the breaks of the core and of the base vocabularies, and the size ratios. The manifest gets a second snapshot, which the slice counts against. |
| Security gates | Issue to come | The route table `test/model/routes.ts`, the hostile corpus and the tests of limit parity, no network, no script and the output sanitiser. At the step, the table holds the validator route. #284, #285, #288 and item N15 are done, and PR #290 is merged. | Each security test reads the route table and passes on the hostile corpus. See the section "Gates". |
| Risky slice | Issue to come | One producer for each risky area: (1) `dot` in and out, with a DOT tokenizer and its mutant list; (2) a Markdown document with a `dot` fence; (3) a small FITS image in the container; (4) `gpx` with loss records for its known drops; (5) a graph lowered to a `draw` level with `from`, rendered to SVG; (6) `blocks.dxf` with `core:use`, through the generic expander. Each part adds its route and its hostile cases to the route table. The model input is a test route only. The domain words of each producer go into a domain vocabulary of `src/` at 0.y, such as `dxf` (R4-02). A recorder logs each used core kind and core field into `test/model/slice-used.json` (R4-03). The slice suite fails when a producer writes an entry that no stage reads and the keep-list of section 9 of the decision record does not name (R5-03). The `gpx` part of #281, item N19, steps 2 to 4 of #287 and #289 are done before the slice. | See "Slice equivalence" in the section "Gates". The opaque budget, the loss budget, source coverage and the security tests of its route for each part. The lead counts the breaks from the P1b snapshot to the end snapshot of the slice. The end snapshot comes before the reservations of the freeze. After the end snapshot, the core changes only by the reservations of the freeze. A change that the pilot needs, of the core or of a pilot vocabulary, goes back to the slice, with a slice case and a new end snapshot with the next number (R5-02, R6-04, R7-09). A gate test at the pilot, the go and the freeze checks the first part, the container part and the entries of the pilot vocabularies of the live manifest. They must equal the end snapshot, apart from the reserved marks of the freeze (R7-09). The kill job runs this gate test, with the generator of the head on both trees (R9-06). |
| Pilot | Issue to come | Model hosts write documents from plain prompts, with the design of the section "The pilot". The writer guide and the contract review of `scieng-mcp` (Q7) come before the pilot commit. | A CI test scores the committed outputs again, offline, and gives the recorded numbers. |
| Go or no-go | Issue to come | The owner decides from the committed numbers. | The owner signs `signatures/go.md` with "go" or "no-go". See the kill criterion below. |
| Core freeze | Issue to come | The core and the container go to 1.0. The base vocabularies and the domain vocabularies of the slice stay at 0.y (R4-02). Each core kind and core field that `test/model/slice-used.json` does not list and the keep-list of section 9 of the decision record does not name becomes a reserved name, and its code path turns off (R4-03, R5-03). The freeze issue copies the list. In the freeze commit, each conformance file and each fit-check map moves to core 1.0 and container 1.0. Each good conformance file with a reserved entry becomes a bad file, and the fit2 test retires with its last result committed. | The owner signs `signatures/freeze.md`. The freeze test of the section "Gates" runs in CI, and CI passes on the freeze commit. |
| P2 Structure schemas | [#271](https://github.com/danielsimonjr/sciengjs/issues/271) | The vocabularies of graphs, trees, records, molecules, solids, maps and drawings, with the `data` base vocabulary. The readers of the schemas `graph`, `sequence`, `tree`, `records`, `molecule`, `decision`, `solid`, `map` and `drawing` write the model, DXF with `core:use` and SysML with typing references included (R4-07). The types `smiles`, `mol` and `bpmn` write the model too. One projection module for each schema makes the schema as a view of the model. P2 adds each reserved entry that its readers need as a minor version, for example the end field `path` for SysML. The bad files of such an entry move to the good set in the same commit (R5-01). P2 states the model of the Mermaid diagram types that need a browser, with the corpus files of `test/corpus/mermaid-browser/` (R7-13, R9-13). #281 is done before P2. | The lossless return passes with byte equality for each of these schemas. The projection test passes. Source coverage passes. Each reader warning has a loss record. The import-graph test passes. `graph` goes to 1.0 (R4-02, R5-11, R6-03). |
| P3 Arrays and time | [#272](https://github.com/danielsimonjr/sciengjs/issues/272) | FITS image values and CDF variables in the container. The complex data types, the three forms of time coordinates, and the rows of the unit table that the readers of P3 need. The type `wavedrom` writes the model. The schemas `plot`, `waveform`, `fits`, `cdf`, `las`, `dicom` and `dataset` become views. The dataset schema covers netCDF classic, HDF5 and netCDF-4 (P10-03). The FITS cards BSCALE, BZERO and BLANK get one place next to `scale`, `offset` and the mask (R4-09). The `data` words of FITS cards and CDF attributes get a fixture of each value type (R6-03). A FITS or CDF array over the rank rule, `maxArrayElements` or `maxArrayDim` gets the form of its axes (R6-12, R7-16, R8-10). The values of a FITS binary table come as record chunks with `byteOffset` and `byteStride`, or as a copy of each column with its memory counted. The P3 design commit states the choice (R7-16). | As P2. A large array stays out of the JSON text. The array-order test passes for FITS and CDF. Source coverage uses byte ranges for the binary types. `chart`, `data` and `unit` go to 1.0 (R4-02, R6-03). |
| P4 Documents | [#273](https://github.com/danielsimonjr/sciengjs/issues/273) | The vocabulary of documents. The inventory also puts the `lean` and `yaml` views in this group. The types `markdown`, `mdz`, `ipynb` and `html`, and `math` and `mathml` as a formula tree with its TeX text (R4-21). Embedded documents as nested scopes, with ranges into the text of the parent embed. | As P2. Each type of the phase has a model output. The embed tests pass, the `maxEmbeds` test included. `doc` goes to 1.0 (R4-02). |
| P5 The model as an input | [#274](https://github.com/danielsimonjr/sciengjs/issues/274) | `model` and `scng` join `INPUT_TYPES` and `capabilities()`. The existing stages render a model to each output format that its content permits. | Limit parity, SVG equivalence, parity, the no-network test and the no-script test for each type that has a model output at P5 (P8-06). |
| P6 Geometry and lowering | [#275](https://github.com/danielsimonjr/sciengjs/issues/275) | Meshes as arrays in the container for `step`, `iges`, `brep`, `stl`, `glb`, `obj`, `3mf`, `ply`, `usda`, `usdc` and `usdz` (R4-21), the ragged layout, the drawing level of each type, `core:use` for the instancing of glTF and 3MF, and `tikz` at the drawing level. The schemas of P1 stay as views (Q2). | Each entry of `INPUT_TYPES` has a model output. The five tests of the P5 gate pass for each type that P6 adds. The opaque share of each type stays under its budget. A writer that flattens uses keeps the budget of its target stage. `draw` and `geom` go to 1.0 (R5-11). |

## Gates

These gates apply from the phase that each one names. A gate that applies from one phase applies to each later phase too.

- **P1 core gates.** Unit tests and a mutant list for the model reader and the scanner. One bad-corpus file for each pair of rule id and name slot. A seeded fuzz harness with zero `E_INTERNAL`. Its dictionary holds `__proto__`, `constructor`, `prototype`, `toString` and `hasOwnProperty`. The harness has depth and width amplifiers. CI runs a small seed count on each pull request and a large count each week.
- **Id vectors (P1).** The id vectors of the decision record (section 3) are a test. They use the words of the test vocabulary (R7-05). DOT and GraphML sources with the names `constructor`, `prototype`, `__proto__`, `New York` and the empty name return through the model to byte-equal `json`.
- **Container vectors (P1).** Each good vector of `test/corpus/model/container/` reads, and each bad vector gives its named error. Each choice of the byte table has one bad vector, the open choices of R4-08 included. Each container vector is a conformance file of the corpus index (R6-04).
- **Float32 texts (P1).** A test compares the float32 texts of 10^6 random values on Node and on Bun. The six values of the decision record (section 5) are the vectors of the named core rule of the number texts (R4-25, R7-02).
- **Memory of a model render (P1).** A test runs a model render in a child process with `maxMemoryMb` 16, 20, 24, 512, 514 and 2048. The process exits with 0 each time. The result is a render or `E_LIMIT`, never the end of the process. At P1, the render is the validator route of a container. From the slice, the slice routes run too, `fits` to `scng` included (R4-23). A table test checks the derived heap limit for each `maxMemoryMb` from 16 to 2048.
- **Deep documents (P1).** One test sets `maxModelDepth` to its maximum and nests embeds to `maxEmbedDepth`. A second document nests a prop of an element of an unknown optional vocabulary to exactly the JSON depth bound of 32,768 (R4-11). Such a prop stays as opaque data (decision record, section 9), so the document is valid at P1 and each walk meets the depth (R5-14). After the freeze, a third document nests an unknown field to the bound. Its core version is the version of the reader with the minor version plus one, which the test writes (R6-01). The reader thus keeps the field as opaque data. The test runs the validator, the digest, the text writer, `equal`, the model writer and each view. Each runs in a worker and on the main thread. A full `render` also runs through the worker protocol. Each run gives a result, `E_INPUT` for an invalid variant, or `E_LIMIT`, never a throw. A mutant with a recursive walk fails the test through `render` on each runtime.
- **Digest cost (P1).** A test computes the digest of a scope with one lowered level and one `float32` array of 512 MiB, the default of `maxArrayBytes`. The test calls the digest directly, because no container of `maxArrayBytes` holds an array of that size (R5-09). The digest ends in under 5 s, well inside the default `timeoutMs` of 60 s (R4-04). The test also runs the digest at each shape of the row "Validation time" of the limits table (R5-05). An inline array, a chunked array, an array with a codec and a repacked container give one digest, also in an unknown field (R9-07).
- **Runtimes (P1).** The float32 test, the deep test, the digest test and the memory test run under `bun test` and in `test:node` (R4-11). CI thus runs them on Bun, Node 22 and Node 24.
- **Conformance (P1).** The core corpus `test/corpus/model/{good,bad}` holds the good and bad documents of the core, with the test vocabulary. Each base vocabulary has a corpus in `test/corpus/model/base/<id>/` (R6-02). A test validates each file with the generated JSON Schema and with the engine validator. The two agree on each file, except the listed engine checks. Each good file also has the results of its render paths (R7-04). The coverage check of the change records runs on each pull request and on each push to `main` (R6-01, R8-04). The tag workflow checks each commit of its range again (R9-03). The lint test checks the form of the manifest, the anchors of the core section and the keys that went away (R7-02, R8-01, R9-02, R9-11).
- **The fit check as a CI test (P1).** Keep the 177 cases of the original fit check as a fixed set (V10-03). The test maps them into the P1 core of `src/` (#280). Add new cases in a separate set. The test reads each source by the input kind of the registry and tries both text and binary DXF. A change to a schema or to a `json` backend updates the model mapping in the same pull request. An import scan fails when a file of `test/` imports `trials/`. After P2, the projection test replaces these mappings.
- **Limit registry (P1).** The type of `RenderError` requires a limit id with the code `E_LIMIT`, and each helper that throws `E_LIMIT` takes one. The typecheck thus fails on a site with no id. A site that is not moved yet passes the id `unregistered`, which is not in `LIMITS` (R4-23). A committed list holds those sites, and a scan fails on an `unregistered` site that the list does not hold. Each phase moves the stages that it touches to one limit function and to registered ids. The list only shrinks. At the P5 gate, the list is empty.
- **Limit parity (from the security gates).** The test iterates `LIMITS` and the route table. Take each id whose stage has a model route. A native source and a model document over the limit give the same `code` and the same `limit` id. The field `limit` arrives through the worker. A pair can have two ids when the design says so, for example `maxSourceBytes` of a source and `maxModelBytes` of a model. The test lists each such pair. The heap of `maxMemoryMb` is not a parity row, because it differs by design.
- **No network and no script (from the security gates).** A test model has a URL to `127.0.0.1:9` in each string prop, open slot, style text and `svg:style` text. The model renders to each format of each route of the route table with `allowNetwork: none`. The network test records no request. A model with active content of each media type of the decision record (section 11) renders with no script run. A test fails when a route of the table has no hostile case for one of its formats. A source scan fails when `src/` has a model entry that is not in the table. A model entry is an exported function of `src/` that reads or writes the model (R4-26). An `md` case renders the `md` output of a hostile `doc` model with a Markdown renderer that has no URL filter. The result holds no link outside the `url` list and no raw HTML (R4-12). The hostile model holds a case for each place of the `md` writer of section 11 of the decision record (R5-12, R6-07). The renderer has GFM on. The hostile model also holds a case for each other output format that writes a URL.
- **Sanitiser and escaping (from the security gates).** Each SVG of a model writer passes `sanitizeSvg`. For each SVG of the hostile corpus, an XML parser and an HTML parser read the output of the sanitiser the same (PR #290). The sanitiser meets its time, nesting and element limits. A model with hostile keys renders to escaped output (#284).
- **Slice equivalence (from the slice).** Parts 1, 4, 5 and 6: `render(T to svg)` equals `render(T to model to svg)` after the SVG normaliser of the corpus. Part 2: `render(markdown to html)` equals `render(markdown to model to html)`. Also, a model with the fence text removed renders the fence from its subtree, and that fence SVG equals the native fence SVG. Part 3: the PNG bytes of `render(fits to png)` and `render(fits to scng to png)` are equal on the test route. Part 3 uses BITPIX 16 with BZERO, BITPIX −32, `float64.fits` with BSCALE 2 (R5-14), and one container that starts at an odd `byteOffset`. The bad corpus of the chunk checks passes too. Each part has a forcing case that the native route cannot pass (R4-10):
  - Part 3 also renders with a fixed `min` and `max` in physical units. A generic read of the container gives the physical values of each file: a blank, then 2000 to 22000, for `bitpix16.fits`.
  - Part 5 also renders a model with one hand-edited coordinate in its drawing level, and the SVG shows the edit. Part 5 also checks each `from` link against a fixed table.
  - Part 6 checks that the model holds at least one `core:use`. The instance count of the generic expander equals the count of the INSERT copies that the DXF stage places, 26 for `blocks.dxf`. A test of the DXF stage gives that count (R5-14).
- **SVG equivalence (from P5).** `render(T to svg)` equals `render(T to model to svg)` after the SVG normaliser. The gate covers each type with an `svg` pair that has a model output.
- **Parity (from P5).** For each pair with a model output, `render(T to F)` equals `render(T to model to F)` after a normaliser of F (R7-13). The normaliser compares bytes for `md`, the arrays for a 3D format and the figure JSON for a Plotly page. The normaliser of a Chromium PDF removes the dates, as `test/support/pdf-inspect.ts` does (P8-06). A pair with no such test is native only, and the capability answer gives the reason. A format with no normaliser of this list stays native only until a phase names one. A test iterates `PAIRS` and fails on a pair with a model output that has neither. Section 16 of the decision record names the phase of each group of pairs. The page rasters of the molecule types stay native only until P6 decides them. For a mesh pair, test a point cloud and a triangle mesh when the reader accepts both (V10-04). Check the native error code when the output needs faces. The same rule applies to pairs that P6 adds.
- **Opaque budget (from the slice).** A no-cheat walk compares the model with the internal model of the reader. The P1 design commit defines the walk. The lead default budget is 5 % of the source bytes. A type with an opaque source by design, such as the TeX text of `tikz`, states its own budget. The text of an embed counts as opaque, except an embed that the input source holds itself. A root embed gives `E_INPUT`.
- **Loss budget (from the slice).** The bytes that loss records cover are at most 5 % of the corpus source bytes of each type. A type can state its own budget with a reason.
- **Source coverage (from the slice).** The reader reports byte ranges for each corpus source. A range maps to a typed model place, to opaque content, to a loss record, or to syntax of the format. The opaque budget bounds the opaque bytes. A byte in no range fails the gate. The same rule covers text and binary formats. A type with a parser of a third party needs a tokenizer of its own, or an opaque budget with a reason. Its phase issue states the choice. Such types are `dot`, `step`, `iges`, `brep`, `math`, `mathml` and `tikz`.
- **Projection test (P2).** Each corpus source and each content-changing option give `json` bytes equal to the expected file. A closed option takes each value. A number or text option takes its bounds and one middle value. Each output passes `validate` and `undeclaredFields`. The 13 TypeScript view types and their schema files agree, through generation or a test.
- **Import graph (P2).** No projection module imports a reader or a parser. After P2, no reader imports `structure/types`. Only the projection modules import it.
- **Freeze test (core freeze).** CI generates `test/model/core-manifest.json` from the exports of `src/`. See the section "The core manifest". A docs test compares the reserved marks of the manifest with a list (R4-03, R5-03). The list holds each core kind and core field that `test/model/slice-used.json` does not list and the keep-list does not name. The test runs with no network. CI makes `slice-used.json` again from the slice suite and fails on a difference with the committed file. With a fixture file that has no `core:use`, the docs test fails while the manifest keeps `core:use` in 1.0. With a fixture file that has no `codecs` and no `core:error`, both stay in 1.0. With a fixture slice that writes no record column, `byteOffset` and `byteStride` become reserved names (R6-06).
- **Each phase issue** gives a file count, an estimate of the mutant rebase and an audit task for no silent loss (R2). The issue also counts the artifacts that one additive change touches. Each step before the go also gives an estimate of its lines, and the work that a no-go removes.

## The core manifest

The manifest is the frozen contract of the core. CI generates it from the exports of `src/` only, so the manifest cannot drift from the code (R8-01). The manifest holds:

- the core fields and their types, the core kinds and the closed lists of the core, each value as its own entry. A field has the name of its owner, such as `end.path`, `loss.path`, `chunk.offset` and `array.offset` (R5-03);
- for each entry, a stable key (R8-03). The key never changes, and no other entry takes it, also after the entry goes away. A rename changes the name of an entry, not its key. The key is a literal of `src/`, never a value that the generator makes from the name of the entry (R9-11);
- for each entry, its required mark, its default value and its formula (R6-01). Examples are the default `utf16` of `positionEncoding`, the default `little` of `endian` and the formula `offset + scale × stored`. A change of one of them is a change of the entry;
- each check once, as a check entry (R7-02). A check entry holds its rule id, its error code, its kind, its parameters and the list of the entries that it applies to. Examples are the range check of the count fields of section 5 of the decision record and the name grammar. An entry names its checks by rule id. The generator makes that list from the check entries, so the count reads a change of a check only at the check entry;
- each core rule with no key of the limits table of section 17 of the decision record, as an entry with its value (R7-02). Examples are the JSON depth bound and the rank. The rows of the reader table of section 9 of the decision record are one entry too, in their order;
- the check kinds and the combinators of the definition language of section 8 of the decision record (R7-15);
- the version that added each entry, `since`, and the feature names of `mustUnderstand`;
- the loss codes of the core, the canonical number texts and the reserved names;
- the formats `model` and `scng` with their MIME types. The keys of the limits table of section 17 of the decision record are entries too, with their defaults and ranges. The stage limits of `LIMITS` and the other output formats are not entries (V8-07);
- the named core rules, each with a committed vector file. The rules are the id function, the expansion order of `core:use`, the digest input and the canonical number texts. The vectors of the number texts are the six float32 values of section 5 of the decision record (R7-02);
- in the container part, the container constants: the signature, the header layout, the alignment of 64, the u64 lengths and the flags. The container steps of the check order, the padding rule and the pre-count are entries too (R6-04). The check order names the core checks as one step, and the charge of 96 bytes for each `string` value is a core rule (K8-06). The first part holds no container constant (R7-02). `maxChunks` is a key of the limits table, so it versions with the core, not with the container (R5-16, R9-12);
- in a second part, the entries of the base vocabularies `doc`, `graph`, `data`, `chart`, `draw`, `geom` and `unit`. Each kind, each prop and each value of a closed list is one entry, with its required mark, its default and its check entries. The entry also holds each other fact that its definition declares for it (section 8 of the decision record, R9-05). Examples are the empty-list flag, `power`, `field`, the level names and the names of its engine functions. A domain vocabulary joins the second part at its 1.0 release (R9-13).

A lint test checks the form of the manifest (R7-02). The test fails on a check that two entries hold apart, and on a core rule with no key that is not an entry. The test also fails on two check entries with the same kind and the same parameters (I8-07), and on two entries with one stable key. The test reads the committed files of `test/model/manifests/` in the order of their versions (R9-11). When a key is in one file and not in a later file of its part, the entry of that key went away. The test fails when a later file or the live manifest holds such a key again. No other file stores the keys that went away.

The design text is not part of the manifest (R8-01). A section of the design file is never a unit, never an entry and never a part of an entry. An edit of the design text alone, such as an STE fix, a typo or a new section, thus changes no count and no version. The hash of a section has one job: the guard of a link to a fix (R9-01). The design file marks such a section with an anchor, and one hash rule with the id `section-sha256-1` gives the bytes of its hash (R9-02):

- An anchor is a line that is exactly `<!-- rule: <name> -->`, on the line before a heading of the core section. The name has 1 to 64 characters of `a` to `z`, `0` to `9` and `-`. The STE check and the Markdown renderer ignore the comment.
- A heading is an ATX heading outside a fenced code block, as CommonMark reads it. A setext heading and a `#` line inside a fenced code block are not headings for this rule. An anchor line inside a fenced code block is not an anchor.
- The section of an anchor starts at its heading line. The section ends before the next heading of the same or a higher level, or at the end of the file. An anchored subsection thus stays a part of its parent section.
- The input of the hash is the lines of the section, with each anchor line removed. A new anchor inside a section thus keeps the hash of the section. Each CRLF becomes LF, and the spaces and tabs at the end of each line go. The blank lines at the end of the section go, and the input ends with exactly one LF.
- The hash is the SHA-256 of the UTF-8 bytes of the input. A record names the rule id next to the hash. A later change of the rule gets a new id, and the kill job keeps the code of each old id. A change of the code of the hash thus never makes an old link illegal.
- The P1 design commit puts an anchor before each heading of the core section, and no such heading starts with a number. Each section thus has its anchor at the P1 tag. A new sibling keeps the hash of the original section. A new subsection changes the hash of its parent (I10-01). The test checks both cases.
- A lint test fails on two anchors with one name. The test also fails on a heading of the core section with no anchor, or that starts with a number. The test holds one vector for each clause of the hash rule. These vectors are files of the test tools, not vectors of a named core rule.
- The anchor lint of a link to a fix reads only the records that a pull request adds. The lint reads such an anchor at the base and at the head of the pull request. A later check never reads that anchor in the head tree, so the anchor can later move, get another name or go.

The conformance corpus has an index, `test/corpus/model/index.json` (R5-01). For each conformance file, the index gives a fixed file id and the path (R6-01). The index also names the entry or the named core rule that the file tests. A bad file also names its rule id, and each reserved entry that it holds. A test checks each name. The container vectors of `test/corpus/model/container/` are conformance files of the index too (R6-04).

The corpora have these rules (R6-02, R7-05):

- The core corpus holds only core kinds, core fields and the words of one test vocabulary, `test`. Its definition file, `test/corpus/model/test-vocabulary.json`, starts at version 1.0 in P1. The file changes only by adds (R7-15). Each add is a new minor version of `test`, with a committed file of its own under `SHA256SUMS`. A core file keeps the version of `test` that it names.
- The test vocabulary declares each fact that a core rule needs. The facts are a key space `test:node`, a definition container, a `byUse` resolver, a `frame` word and a cost unit. The test vocabulary also declares a source level and a lowering with one option (R7-05). The conformance test loads the file through an internal test parameter.
- The core corpus uses a frozen unit table, `test/corpus/model/test-units.json`, in place of `unit` (R7-05). The test vocabulary declares the table as its own unit table. A core file with a unit code thus names `test` in its header, never `unit`, also after the P3 gate (I8-09, K8-04). The conformance test loads the table through the same parameter. The table holds a few rows: a time unit, a unit for a ratio of ticks, a log unit and an angle. A core file can thus test a tick, a time axis, a part axis with `units` and a unit precedence.
- The vector files of the named core rules follow the rule of the core corpus. A vector holds only core words and `test` words, so a change of a base vocabulary changes no vector of a named core rule (R7-05).
- The core corpus holds no word of a base vocabulary, also after the gate of that vocabulary (R7-05). Each base vocabulary has a corpus of its own, `test/corpus/model/base/<id>/`, with an index of the same form.
- A file of the corpus of a vocabulary V holds only core words, `test` words and words of V (R7-05). The file can also hold the words of a base vocabulary whose 1.0 gate is not later than the gate of V. A file with a word of a later vocabulary goes into the corpus of that vocabulary. A `graph` file with a lowered `draw` level thus goes into the corpus of `draw`.
- The 0.y rules of a vocabulary apply to its corpus until the gate of its phase. From the gate, the rules of the 1.0 corpus below apply.
- A conformance file of a limit with a key names its limit value in the index, and the test sets that value in the configuration. A changed default thus changes no expected result. The commit of a changed default adds two files of the new default, at the limit and at the limit plus one (G5, R7-15).

The committed files and the snapshots have these rules (R4-19, R5-02, R6-04, R7-01, R8-02):

- Each core version has one committed file of the first part, `test/model/manifests/<version>.json`. Each container version has one committed file of the container part, `test/model/manifests/container/<version>.json`. Each version of a base vocabulary has one committed file of its entries, `test/model/manifests/vocab/<id>-<version>.json`. A change of an item thus needs a raised version of that item, and a new container flag raises only the container version (R7-02).
- `test/model/manifests/SHA256SUMS` holds one line for each committed manifest file. A test fails when a file differs from its line.
- A snapshot is a function of one tagged commit of `main` (R8-02). The generator of that commit makes it from the tree of that commit. A snapshot holds the three parts of the manifest, the vector files, the corpus indexes and the expected results of each conformance file. An end snapshot also holds `test/model/slice-used.json`. The bytes of a snapshot are the JCS text of one JSON object that holds these parts (R9-06). No file of the repository holds a snapshot, and no test reads a stored snapshot.
- Each comparison of two trees runs one generator on both trees (R9-06). A pull request check runs the generator of its head on its base, on its head and on the start tree of its row. A push uses the generator of the pushed commit. The tag workflow uses the generator of the commit that it tags for the full range (P10-01). The kill job runs the generator of the end tag of a row on both tags of the row. When that generator cannot read the start tree, the kill job fails and prints the reason, and the owner decides. A comparison reads the entries by stable key and by value in JCS, never the bytes of a file.
- The snapshots are the P1 snapshot, the P1b snapshot and the end snapshots of the slice. Their tags are `model-snapshot-p1`, `model-snapshot-p1b`, `model-snapshot-slice-end-01`, `model-snapshot-slice-end-02` and so on. The number has two digits, so the text order and the number order agree (S8-02). "The end snapshot" is the end snapshot with the highest number. `kill.md` fixes this list of names and its order (R9-09).
- One workflow of `main` makes each `model-snapshot-*` tag, at the request of the lead (R8-02). The workflow runs in a protected environment with the owner as the required reviewer, so the owner approves the time of each tag (R9-09). The workflow reads the commit id of the head of `main` once, after CI passed on that commit. The workflow runs each check on that commit and tags that commit, not a later head (K9-06). No tag moves, and no tag goes away. The tag ruleset of the section "Signatures" enforces this rule.
- The workflow refuses a name that is not the next name of the list of `kill.md` (R9-09). The workflow also refuses a commit that does not descend from the previous tag.
- Before it makes a tag, the workflow checks each commit of `main` after the previous tag, up to the commit that it tags (R9-03). The section "The change records" below gives the check of a commit. The workflow then runs the link check of each row that ends at the new tag. The workflow refuses the tag when one such check fails, not when a row fires. For `model-snapshot-p1`, no previous tag exists, and the workflow checks no commit.
- The history job of CI checks out the full history. The job fails when a committed line changes or goes away. The job also fails when the head of `main` does not hold a record that a commit of `main` added, in its first form (K8-09).

No pull request adds a snapshot, so no merge can race a snapshot (I8-01). An example: the lead asks for the P1b tag while the pull request `pr-x` waits for its review. When `pr-x` merges first, the tagged tree holds `pr-x` and its record, and both count in the P1b row. When the tag comes first, `pr-x` and its record are both in the slice row. A squash merge, a rebase merge and a merge commit give the same rows, because a tag names the head of a push to `main`.

The count has these rules (R6-01, R7-01). The count reads only git and files, so two people get the same count from one history (R4-01). A break counts a decision, not the test files that the decision touches (R5-01).

The units of one diff of the manifest, from the base of a pull request to its head (R6-01, R7-02). Each rule classifies an entry against the start tree of the row that holds the record, not against the base of the pull request (R9-04). The start tree of a core entry of the P1b range is the tree of `model-snapshot-p1`. For a core entry of the slice range, the start tree is the tree of `model-snapshot-p1b`. For a base entry, the start tree is the tree of `model-snapshot-p1`. The latest tag gives the range of a pull request. For history before the interim P1 commit, use the base of the pull request. From that commit, use the interim P1 baseline in place of `model-snapshot-p1`. After the go, the start tree is the tree of the end snapshot.

- A unit is the stable key of one entry (R8-03). A unit of the core row is the key of an entry of the first part or of the container part. A named core rule is a unit of the core row too. A unit of the base row is the key of an entry of the second part.
- Each entry of the start tree that the diff changes, removes or brings back counts one unit. A change of an entry is a change of a fact that the manifest holds for it (R9-05). The facts of an entry are its name, its type, its required mark, its default, its formula, its `since` version and each other declared fact. The list of its checks is not such a fact, because the generator derives it. A change of a check entry is a new kind, parameter, error code or list of entries. A rename keeps the stable key, so a rename and a later change of the renamed entry count one unit together (R8-03).
- Two changes of an entry of the start tree are adds, not units. The first is the return of a reserved entry. The second is a changed default or range of a limit with a key.
- An entry that the start tree does not hold is a part of an add, also after a later change in the row (R9-04). Three exceptions each count one unit. The first is a diff that makes the entry a required entry of a kind or a header of the start tree. The second is a diff that gives a check entry a list that names an entry of the start tree. The third is a link to the entry from a changed result of a file of the start tree (R7-03, I8-03). The meaning of that file then changes.
- Sometimes the only change of a check entry of the start tree is new entries in its list. When the start tree holds none of these entries, the change is a part of their add. This rule wins over the rule of a changed entry (I9-07).
- A split of one check entry into two keeps the stable key for one part and gives the other part a new key (I8-07). Each part names entries of the start tree, so the split counts 2. A merge of two check entries counts 2 in the same way. The rule is conservative.
- An add that replaces an entry marks the old entry with `replacedBy`. The mark is a change of the old entry, so the old entry counts one unit.
- A named core rule counts one unit when a vector of its file changes or goes away, however many vectors change. A vector is its input and its expected value, so a move or a new format of the file changes nothing (R6-01). A new vector is an add. The manifest entry of a named rule adds no second unit.
- A change of a base vocabulary counts only in the base row, never in the core row.
- A new value of a closed list, a new named core rule and the return of a reserved entry are adds. A changed default or range of a limit with a key is an add too, before and after the freeze. Reason: a limit is a budget of the configuration, not a rule of validity.
- A domain kind of P1b that uses a core form counts 0, such as a `chem:bond` with core `ends`.
- The fit2 scan reads each domain prop that its definition does not type as a reference (R5-08). The scan fails on such a prop when a value equals an id of the same document. A reviewed allow list in `test/model/fit2/` can name such a prop with a reason, such as a label that equals its node name. A declared reference prop is the core form of a reference, so a SysML typing prop passes. The scan also runs on the domain vocabularies of the slice.

The change records (R6-01, R7-01):

- Each pull request that changes the manifest, a vector file or an expected result adds one change record, `test/model/changes/<name>.json`. The name has 1 to 64 characters of `a` to `z`, `0` to `9` and `-`, so git quotes no name (S8-02). Each file of the folder is a record. The folder only grows, and a record never changes.
- A record has four fields. `units` lists the units of the diff from the base of the pull request to its head, by the rules above. `adds` lists the adds of that diff. `results` lists each changed result with its file id, its old result, its new result and its link. `note` gives a short reason.
- The coverage check runs on each pull request, in the history job. The check computes the units and the adds of the diff of the pull request again. The check fails when `units` of the record leaves out a unit of the diff (R7-01). The check also fails when `adds` leaves out an add of the diff (K9-08). The check of a pull request also fails on a unit or an add that no tree of the check holds. An extra add counts nothing, so no other check fails on it.
- A record can name a unit that its diff does not show (R8-01). An example is a new behaviour of a check with the same parameters: the record names the check entry. An extra unit never lowers the count (S9-02). An extra unit that the row already counts adds nothing to the count, so the kill job prints each record with its units (R9-10).
- The coverage check also fails on a changed result with no link, and on a link that breaks a rule of the links below.
- After each push to `main`, the history job runs the coverage check again on the diff of the push (R8-04). The job uses the check code and the generator of the pushed commit (R9-03). A failure makes that run red. A later green run does not hide the failure, because the tag workflow checks each commit of its range again before a tag. A text of a commit message, such as `[skip ci]`, can skip the run of a push, but not that check of the tag workflow.
- The tag workflow checks a commit of its range with the check code and the generator of the commit that it tags (R9-03). The record of the commit and its errata in the range must hold each unit and each add of the diff of the commit. Each changed result must have a link. Each fix link must pass its own check or have the repair below (K10-01). A change to the manifest, a vector file or an expected result needs a record. When the commit has none, the check requires an erratum for that commit (P10-02).
- An erratum record has a fifth field, `repairs`, with the name of an earlier record (R8-04). For a commit that added no record, `repairs` holds the id of that commit. The erratum adds units, adds and links to the record that it repairs (K9-08). Nothing removes a unit or a link from a record, so a repair never hides a break. A record that names too many units stays as it is. A link to a fix that is not legal stays in its record. The check passes when an erratum of the same record gives each result of that link a unit and a link to it. The check reads the diff of the original commit against its first parent. For a missing record, the id in `repairs` names that commit. The same coverage rules apply.
- An erratum counts in the row whose range adds its file (R9-03). The tag workflow refuses a tag while a commit of its range fails, so the erratum of such a commit lands in the same range. The kill job prints each erratum with the row of the record that it repairs.
- The Q23 answer allows only squash merges on `main` (R8-04). The diff of a push is then the diff of one pull request. No count depends on the merge method.
- A revert is a new pull request with a new record. The record names the units and the adds that the coverage check computes for the diff of the revert (I8-03, R9-04). The revert thus names a key of the start tree in `units`, and a key of an add in `adds`. A `git revert` of a merged pull request deletes its record file, so the revert pull request restores that file, or the history job fails.

The links of a record have these rules (R6-01, R7-03):

- A link names a unit or a new entry of the record, or a planned event of the list below.
- A link to an entry passes when the file holds that entry or its owner at one end of the pull request. A link to a check entry passes when the file holds an entry of the list of the check.
- A link to the id function or to the digest input passes for each file. A link to the expansion order passes for a file with a `core:use`. A link to the number texts passes for a file with a number.
- A link to the planned event of a fix names one anchor of the core section and the hash rule `section-sha256-1` (R8-01, R9-01). The pull request changes no manifest entry, and changes or removes no vector. The pull request adds a fix test, a file of `test/model/fixes/` that names the anchor. A fix test is never an add, never a vector of a named core rule and never a conformance file (P9-09). CI runs the fix test with the test harness of the head. The test fails with the code of `src/` at the base and passes with the code at the head (I8-04, S8-03).
- CI computes the hash of the section of the anchor at the base and at the head of the pull request. The two hashes must be equal, and the record holds the hash. The hash must also equal the hash of the section at the start tag of each row that holds the record (R9-01). The anchor must exist at each such tag. After `model-snapshot-p1`, these tags are the tag of `model-snapshot-p1`. After `model-snapshot-p1b` or an end snapshot, they are the tags of `model-snapshot-p1b` and `model-snapshot-p1`. Before `model-snapshot-p1` and after the go, no row holds the record, and only the base and the head count. The check of the push and the tag workflow apply the same rule, with the same tags.
- The fix test is evidence, not proof. No mechanical check can prove that a fix serves the section of its anchor. The kill job thus prints each link to a fix with its section, its fix test and its changed results (R9-01). The owner compares the test, the changed results and the section (S10-02).
- A link to the planned event of a correction names the corrected file and the reason. The link passes only when the pull request changes that file and changes no file of `src/`. The file keeps its id, its good or bad state, its rule id and its entry of the index. The file also keeps each manifest entry that it holds, and no file goes away (S8-03). A change of the harness of a path can use a correction too (R9-05). The link names the harness file, and the pull request changes no file of `src/`.
- A link to the planned event `view` names the changed path and the reason (R8-05, R9-05). The link passes only for a result of a view path. A view path is the `json` path of a file of a base corpus, or the `svg` path of a `draw` file. The four core paths `values`, `expand`, `digest` and `model` never take a link to `view`. The pull request changes no stored hash, no vector and no result of a core path of any file. The generator of the head also makes the same manifest at the base and at the head, in JCS. Examples are a change of a view, of the SVG writer of `draw`, of `sanitizeSvg` and of the harness of these two paths. For a view harness, either a correction or a `view` link suffices when it meets all its conditions (I10-02).
- Each vocabulary keeps its definition file and the engine functions that the file names in one folder of `src/` (R9-05). The P1 design commit names these folders. From the 1.0 gate of a vocabulary, a link to `view` fails when the pull request changes a file of that folder. A changed function of such a vocabulary counts one base unit: the record names the entry whose definition names the function.

The count of a row of the kill criterion has these rules (R7-01, R8-02):

- A row has a start snapshot and an end snapshot. Its two ends are the trees at their two tags on `main`. Each rule of a row reads these two trees and the records, and no other commit. A squash merge, a rebase merge and a merge commit thus give one reading.
- The records of a row are the files of `test/model/changes/` that the range adds. The kill job lists them with this command, with no rename detection (S8-02):

  ```sh
  git diff --no-renames --diff-filter=A --name-only model-snapshot-<start> model-snapshot-<end> -- test/model/changes/
  ```

- The core count of a row is the number of distinct core units in the union of the `units` of its records. The base count is the number of distinct base units. The adds of a row are the union of the `adds` of its records.
- The kill job runs in CI with the full history. The job checks out each tag in a work tree of its own. For each row, the job runs the generator of the end tag on both tags (R9-06). The job installs the runtime that the CI files of the end tag name, with the packages of its lockfile. The job thus makes each snapshot again, and no file holds the truth of a row.
- The union makes the count monotone. A revert never lowers the count. A later end snapshot only adds records to the range of a row, so a fired row stays fired.
- Take the same start tree and the same changes (P8-02, R9-04). A split of the changes into pull requests never lowers the core count or the base count. When no stable key changes in two of the pull requests, each split gives the same counts. Examples of a key that changes in two pull requests are a change and its revert, and a rename and a later change. The adds of a split can be more, because an entry that a later pull request removes stays in the adds of the earlier record.
- The kill job never compares the records of a row with the diff of its two ends. The link check of a row has two parts (R9-01). First, each result that differs between the two ends must have a link in a record of the row. The rule applies to a core file and to a base file in each row. Second, the job checks each fix link at the start tag of the row. Each link must pass or have the repair below (K10-01). The hash check reads only the record and the tree of the start tag (P9-12). The job trusts each other link to the checks of its pull request, its push and the tag workflow.
- Over a row, a link to a fix is legal only under one condition (R8-01, R9-01). The hash of the section of its anchor at the start tag of the row must equal the hash in its record. The anchor must exist at the start tag. Nothing compares the hash at the end tag. A later edit of the section, a new subsection, a new anchor or another name of the anchor thus changes no count. Each link to a fix is checked alone, and the legal link of another record to the same result never makes it legal. A link that is not legal fails the link check of the row. The check passes again when an erratum of the same record gives each affected result a unit and a link to that unit. The original link stays illegal. A repair that leaves one result of the link without a unit fails.
- The kill job prints the live count from the last snapshot tag to the head of `main`, also before the P1b snapshot exists (R6-04).
- The kill job fails on a tag `model-snapshot-*` that is not in the list of `kill.md` (R9-09). The job also fails when such a tag is out of its order or does not descend from the previous tag.
- A break is each unit that counts. The kill criterion counts breaks and reports adds. For each row, the kill job prints each add, each correction, each link to `view` and each erratum. The job prints each link to a fix with its section text at the start tag, its fix test and its changed results (R9-01). The job prints each record with its units, the files and each result that links to each unit (R9-10, S10-03). The job also prints the diff of the core section between the two tags of the row, and such a diff never counts (R8-01). The owner reads the list at the go, and the job prints each new such item after the go too (R7-03).

The conformance corpus keeps its expected results across versions (R5-01, R6-01, R7-04):

- An expected result of a good file is its stored hash and the result of each of its render paths. An expected result of a bad file is its rule id. A result changes when it differs between the two ends of a commit range, or when its file id goes away. A result that only the later end has is new, not changed, such as a `json` path that the gate of a vocabulary adds (P9-10). The check compares file ids, not paths.
- The stored hash is the SHA-256 of the JCS text of the canonical model document as stored (R6-01). The core read writes each number and each string in its canonical text and changes nothing else. An embed with source text enters as its `source`, with no subtree, so a hash never holds the output of a reader. The readers of the embedded types have their own corpus in the slice and in their phase.
- The render paths test the meaning of a good file, not only its validity (R7-04). A core file has four paths. The result of a path is the SHA-256 of a JCS text, which this list defines (R8-12):
  - `values`: a list with one entry for each array, in the order of the arrays in the JCS text of the document. The entry holds the JSON Pointer of the array and its `dtype` (R9-13). The entry also holds the physical values of the array in C order, after `scale`, `offset`, `endian` and the mask. A number is its canonical float64 text of section 5 of the decision record, as a JSON string. An `int64` or `uint64` array with `scale` 1 and a whole `offset` gives decimal texts. A `bool` value is `true` or `false`, and a `string` value is its string. A complex value is a list of two texts, the real part first. A masked place is `null`. An array with no values gives an entry with no key `values`.
  - `expand`: the tree after the generic expander places each copy of each `core:use`. A transform stays its list of steps. A copy of a `repeat` is its use, its index and its `frame` word, so the path runs no frame function.
  - `digest`: the list of the digests of the scopes of section 10 of the decision record. The order is the document order of their roots, the outer scope first. An embed with source text has no entry of its own.
  - `model`: the text form that the model writer writes after a read. For a container file, the rule of the stored hash below applies.
- In each path, an embed with source text enters as its source, with no subtree. A reader change of an embedded type thus changes no result of a core file.
- A file of a base corpus adds the `json` view of each schema that reads its vocabulary, from the gate of that vocabulary. A file of the corpus of `draw` holds a current drawing level, and also adds the `svg` writer of that level (V8-02). Other SVG routes are not paths of the corpus, because a layout engine and the fonts decide them. The gates "Slice equivalence" and "SVG equivalence" test those routes.
- No expected result depends on the output of a transcendental function, such as `Math.sin` or `Math.cos`, so Node and Bun give one result (R8-12). `Math.fround` is exact, so the float32 texts obey the rule. A frame function, such as the frame function of DXF, never runs in a path. A changed path result needs a link, as each other changed result does. The path results are evidence and never count.
- Each hash and each path leaves out each derived value and the version fields: `version` and `minVersion` of `scieng` and of each entry of `vocabularies`. The rule applies to the header of the document and to the header of each embed. The hash of a container vector also leaves out each chunk `offset`, and covers the decoded bytes of each chunk (R6-02). A reader can find a chunk that it does not decode, such as a chunk of a later codec in an unknown field (R9-07). Such a chunk enters with its stored fields and the SHA-256 of its stored bytes.
- For each item that a file holds at 0.y, the conformance test gives the reader an internal test parameter. The parameter makes the reader take the version of the file as its own version of that item. The test thus checks the content rules of the current version. A version bump that changes nothing else changes no file and no expected result.
- The version rules have their own bad files, which read with no such parameter. A bad file of the exact-version rule names the version 0.0, which no reader has. In the first period, the reader checks `minVersion` against `version` before it compares the version with its own (section 9 of the decision record). These bad files thus keep their results at each raised 0.y version (R6-01).
- A forward file tests a document of a higher version than the version of the reader. Forward files exist only for items at 1.0 or higher, and the test parameter does not apply to the item of the file (R7-15). The parameter still applies to each item at 0.y of the file, such as the core before the freeze (K8-04). The index marks the file, its item and its row of the reader table.
- Before the read, the test writes the version of the reader with the minor version plus one into the `version` field of that item. For row 3, the test writes the same version into `minVersion`. For row 2, the test writes that version with the minor version plus one into `minVersion` (R7-15). For a container vector, the test writes the version into bytes 8 to 11. No file and no test names a fixed higher version, such as core 1.1 (R6-01).
- Before the freeze, the manifest records the core changes. Each row of the kill criterion names the start snapshot and the end snapshot of its count.
- After the freeze, CI fails on each break of the first part. An edit of the design text alone is never a break, and it needs no record and no version (R8-01).
- From the 1.0 gate of a base vocabulary, CI also fails on each break of its entries (R5-02). The same rule applies to a domain vocabulary from its 1.0 release (R9-13). CI compares them with the committed file of the vocabulary version 1.0, by stable key and by value in JCS (R9-06).
- The corpus of version 1.0 stays green. Each good file stays valid with the same stored hash and the same path results, and each bad file gives the same rule id. Only five planned events change an expected result, and no planned event counts as a break:
  - The 1.0 gate of an item: the freeze for the core and the container, and the gate of its phase for a base vocabulary. The gate commit writes 1.0 into the version fields of the item in each file of each corpus that names the item (R7-05). The bad files of a version rule keep their versions (R6-02). The stored hashes and the path results stay the same. The `json` path results that the gate adds are new, not changed, so they need no link (P9-10). Each bad file of the first-period version rule of the item gets the rule id of row 1 of the reader table.
  - The return of a reserved name in a minor core version, before or after the freeze. The name is a name of section 18 of the decision record, or an entry that the freeze reserved. In the same commit, each bad file whose last reserved entry comes back moves to the good set (R6-02). The moved file gets the fields that the new design needs. The commit writes the new core version into each moved file and records the results of its read.
  - A fix of the code to the text of the design file (R6-01). The link names the anchor of the section that the old result did not obey. The fix test fails at the base and passes at the head. The section is the same at the base, at the head and at the start tag of each row that holds the record (R7-03, R9-01).
  - A correction of a conformance file (R7-03). The link names the file and the reason. The pull request changes that file and no file of `src/`. The file keeps its id, its state, its rule id and each entry that it holds (S8-03).
  - `view`: a changed result of a view path (R8-05, R9-05). The pull request changes no manifest, no vector, no stored hash and no result of a core path. The views and the SVG writer are outputs of the model, not rules of it, so their results can change. After the views leave experimental, semver decides the version of a view (Q19, Q21).
- CI fails on each other change of an expected result.
- An add needs a raised minor version of its item and a change record. The add also needs a name from section 18 of the decision record, or a design commit. A design commit for a new field states that an older reader can ignore the field (R3-09).
- A test pull request that changes the alignment constant fails. A test pull request that adds `ragged` with `offsets` in the next minor core version passes. The bad files of `ragged` move to the good set with `offsets`. A fixture that changes one id vector counts 1, and a fixture that adds a value of `dtype` counts 0.

The worked examples of the count (R5-01, R6-01, R7-01, R8-01, R9-01, R9-04). The kill test holds each example as a fixture. Each fixture also holds the edit of the design text that its decision needs, and that edit changes no count (R8-01). When no stable key changes in two pull requests, a range can hold one pull request or many (P8-02, R9-04). The core count and the base count then stay the same.

| Case | Core row | Base row | Adds | Why |
|---|---|---|---|---|
| A new optional core entry with a raised 0.y core version. The corpus holds 40 good files. | 0 | 0 | 1 | Each valid document stays valid. No stored hash and no path result changes, so the entry is an add. |
| A new required header field. Each of the 40 good files gets the field. | 1 | 0 | 0 | A new required entry of a header of the start tree counts one unit. The change record links each of the 40 changed results to that entry (I6-01). |
| The case above, and a rename of the core field `element.type` in the same range | 2 | 0 | 0 | The union holds the two stable keys once each, in one pull request or in two. |
| A changed default value, such as the default `utf16` of `positionEncoding` | 1 | 0 | 0 | The default is part of the entry, so the entry changes (P6-02). |
| One fix of id rule 3 that changes 8 vectors of the id vector file | 1 | 0 | 0 | One named core rule counts once, however many of its vectors change. |
| A new format of the id vector file, or a move of the good files into a subfolder | 0 | 0 | 0 | The vectors keep their inputs and expected values, and the files keep their ids (P6-10). |
| A rename of the core field `basePoint`. 5 good files hold the field. | 1 | 0 | 0 | The rename keeps the stable key, so the entry counts once. The change record links the 5 changed results to that entry. |
| A new field `origin` that replaces `basePoint` | 1 | 0 | 1 | The add marks `basePoint` with `replacedBy`, so the old entry counts one unit (P6-02). |
| The DOT model reader of slice part 1. Core files hold `dot` embeds with source text. | 0 | 0 | 0 | The stored hash and each path take the source text of each embed, not the output of the reader (P6-01, K6-04). |
| A removed prop of `graph:edge`. 6 files of the `graph` corpus hold the prop. | 0 | 1 | 0 | A change of a base vocabulary counts only in the base row. The core corpus holds no word of `graph`. |
| A deleted good file that tests `core:axis`, with no unit and no event in the range | 0 | 0 | 0 | The coverage check fails, because the result of the file id goes away with no link. A move keeps the file id. |
| A fix of the JCS code to the text of its section. The section does not change. 6 good files get a new hash. | 0 | 0 | 0 | Each changed result links to the planned event of a fix. The fix test fails at the base. The section is the same at the base, at the head and at the start tag of each row that holds the record. The kill job prints the link with the section, the fix test and the changed results (R9-01). |
| A raised default of `maxEmbeds` | 0 | 0 | 1 | A limit default is an add. The limit files set their limit in the configuration, so no result changes (P6-04). |
| The P2 gate: `graph` goes to 1.0, and the end field `path` comes back in the next minor core version | 0 | 0 | 1 | Both events are planned. The stored hashes and the path results stay the same, and the new `json` results of the `graph` corpus need no link (P9-10). The bad files of `end.path` move to the good set, and the entry comes back. |
| The P3 gate: `chart`, `data` and `unit` go to 1.0 | 0 | 0 | 0 | A planned event. The stored hashes stay the same. The bad files of the first-period version rule of each item get the rule id of row 1. |
| A change of the default of `positionEncoding` in one pull request, and its revert in a later pull request of the same range | 1 | 0 | 0 | Each of the two records names the entry, so the union holds one unit. A revert never lowers the count (P7-01). |
| A new optional entry `array.order` in one pull request, and its removal in a later pull request of the same range | 0 | 0 | 1 | The start tree does not hold `array.order`, so its removal is a part of its add (R9-04). The two ends of the row agree for this entry. |
| A new optional entry in one pull request, and a change of its default in a later pull request of the same range | 0 | 0 | 1 | The start tree does not hold the entry, so the change is a part of its add (R9-04). One pull request gives the same count. |
| A new optional field of a kind of the start tree in one pull request, and a later pull request that makes it required | 1 | 0 | 1 | The second pull request makes the field a required entry of a kind of the start tree. One pull request with a new required field counts 1 too (R9-04). |
| A new kind in one pull request, and a required field of it in a later pull request of the same range | 0 | 0 | 2 | The start tree holds neither entry, and the kind is not a kind of the start tree. One pull request gives the same count (R9-04). |
| `slice-end-01` holds 4 core units, so row 2 fires. Before `slice-end-02`, one pull request reverts the change of `end.ref`, and another adds `end.target` with no `replacedBy`. | 4 | 0 | 1 | `end.ref` is an entry of the start tree, so the revert names its key again (R9-04). The add counts no unit. The range of `slice-end-02` holds each record of `slice-end-01`, so row 2 stays fired (P7-01). |
| One change of the range check that 8 count fields share, with the text of its section | 1 | 0 | 0 | The check is one entry, and the 8 fields name the check and add no unit (K7-01). The text of the section is not a unit (R8-01). |
| The same new check on 7 entries of the start tree, under a new rule id or under an existing rule id | 1 | 0 | 0 | Each form changes one check entry, or makes a check entry that names entries of the start tree (P7-03, R9-04). |
| A lower JSON depth bound | 1 | 0 | 0 | The bound is an entry of the first part (I7-01, P7-02). |
| A new text of the section of the duplicate-key rule, and the code that follows the text, in one pull request. A good file of the corpus changes its result. | 1 | 0 | 0 | The hash of the section differs between the base and the head, so no link to a fix is legal. The record names the check entry (K7-02, R8-01). |
| The case above in two pull requests: the text first, then the code, with a link to a fix of the section | 1 | 0 | 0 | The stored hash is the hash of the new text, and the start tag holds the old text. The link is thus not legal at the check of the second pull request, and its record names the check entry (I9-01). |
| The case above, and a third pull request of the row with a legal fix of the JCS code that changes the result of the same file | 1 | 0 | 0 | Each link to a fix is checked alone. The legal link of the third record never makes the link of the second record legal (I9-01). |
| A corrected typo in a good file, with no change of `src/` | 0 | 0 | 0 | The changed result links to the planned event of a correction, and the kill job prints the link (I7-03). |
| A rename of `chart:trace` at 0.y | 0 | 1 | 0 | The id vectors use `test` words, so no vector of a named core rule changes (K7-04). |
| A changed result of a file that holds no entry of the diff, with a link to an entry of the diff | 0 | 0 | 0 | The link breaks the rule of links, so the coverage check fails (P7-02). |
| An edit of the core section alone: an STE fix, a typo, a new section or a reworded rule | 0 | 0 | 0 | A section is never a unit, and the edit raises no version. The kill job prints the diff of the core section (K8-01, P8-01). |
| A fix in P1b, then in the slice an STE edit, a new subsection, a new anchor or another name of the anchor of its section | 0 | 0 | 0 | The link compares the stored hash only with the start tag of each row that holds the record. Nothing compares the hash at an end tag (R9-01). |
| An STE edit of a section in P1b, then a fix in the slice that names the section | 1 | 0 | 0 | The hash at `model-snapshot-p1` differs from the stored hash, so the link to a fix is not legal. No check can tell an editorial edit from a new meaning, so the record names a unit, such as the check entry of the rule (R9-01). |
| A rename of `basePoint` to `anchor`, then a change of the default of `anchor` in a later pull request of the same range | 1 | 0 | 0 | The two records name one stable key (I8-03). |
| A rename of `basePoint` to `anchor`, then its revert in a later pull request of the same range | 1 | 0 | 0 | The rename and its revert name one stable key (I8-03). |
| A changed default of `positionEncoding`, a removed core field `basePoint` and a new optional entry `array.order`, as one pull request or as three | 2 | 0 | 1 | No stable key changes in two pull requests, so each split gives the same union (P8-02). |
| A split of the range check of the 8 count fields into a check of 5 fields and a check of 3 fields, with two different parameters | 2 | 0 | 0 | One part keeps the stable key, and the other part gets a new key. Each part names entries of the start tree. A merge of two checks counts 2 in the same way (I8-07). |
| After the P2 gate, a new optional field of the `graph` view changes the `json` result of 6 files of the `graph` corpus | 0 | 0 | 0 | Each changed result links to the planned event `view`. The manifest, the stored hashes and the results of the core paths stay the same (P8-04, R9-05). |
| A change of the code of the expander that changes only the `expand` result of a file of the `draw` corpus | 1 | 0 | 0 | The four core paths never take a link to `view`. The record names the named core rule of the expansion order (R9-05). |
| After the 1.0 gate of `draw`, a new `byUse` resolver of `draw` that changes the `svg` result of 4 files of the `draw` corpus | 0 | 1 | 0 | The pull request changes a file of the folder of `draw`, so no link to `view` is legal. The record names the entry whose definition names the resolver (R9-05). |
| A merged record names no unit, but its diff changes the entry `chunk.length`. A later push is clean. | 1 | 0 | 0 | The check of the push fails, and the later green run does not hide it. The tag workflow checks each commit of its range again and refuses the next tag until an erratum record adds the unit. The erratum is in the same range, so the unit counts in the row of the record (S8-01, R9-03). |

The thresholds of the kill criterion count units again, as in round 2, when a break was one entry. The owner signs the thresholds in `kill.md` (Q15). `kill.md` also states the units that the lead expects from each part of the slice and from the security gates (R6-16, P8-07).

## Parallel phases

P3 and P4 run in parallel after P2. Both can need a core addition. The rule:

1. A core addition lands first as its own pull request on `main`.
2. That pull request raises the core minor version and adds the manifest file of the new version.
3. The other branch then rebases on `main`.
4. The core version of the manifest must rise strictly.
5. After the P3 gate, P4 only adds words to `data` (R7-16). P4 states its `data` words before the P3 gate, or adds them in a minor version.

A second pull request with the same core version adds the same manifest file, so git gives a conflict. The test reads files, not the git history. The design file, `src/types.ts`, `src/pairs.ts` and the reports of `bun run docs:map` change only in a pull request that is rebased on `main`.

## Signatures

### Owner decision for P1 only

On 2026-12-26 the owner approved P1 in chat and waived the separate account requirement for this phase. The lead may record this decision in `signatures/kill.md` and merge that record before the design commit. The record states the method of approval. It proves no independent GitHub review. This exception takes precedence over the earlier requirements for the P1 decision in Q22 and Q23.

The exception covers the core phase only. The stop criteria and technical tests still apply. No change of permissions, protected environments or publication rights follows from the exception. Record the source inventory and the methods for the size test with the P1 decision. Keep unmeasured values explicit. The size evidence and minimum count must be complete before the P1b measurement.

The original exception ended at the P1 boundary. The next decision covers work before the pilot.

### Interim P1 baseline

On 2026-12-27 the owner accepted the [interim record](../../analysis/universal-model/signatures/interim-p1.md) in chat.
Use commit `52d1edef7fdc97f888ab4a7ff0aecc69c529868c` as the start tree of P1b and of the base vocabulary comparison.
The contract SHA-256 is `c7d7978365ac07f8698f38c476d9e5502fe3955c57219549f17b575a6ddc1699`.
Rebuild the contract from this commit and verify the digest. Check that the commit is in the history of the candidate.
Treat each reference to the P1 tag in the comparison rules as this commit, including each fix link.
Stop on a different digest or a P1 tag that conflicts with the commit. Do not create a tag for this exception.

The owner permits the lead to use the current account for pull requests and merges before the pilot.
This decision takes precedence over the P1 tag requirement and the separate account and owner review requirements for those merges.
Keep the checks on each candidate and the stop criteria. No access setting or release permission changes.
The lead may make implementation choices. The protected snapshot design stays inactive.
The exception ends before the first pilot run. The owner decides each pilot run, the go or no-go and the freeze separately.
The independent controls for those decisions remain in force.

### Standard controls

Each act of the owner is a file in `docs/analysis/universal-model/signatures/`: `kill.md`, `go.md`, `freeze.md` and `pilot-<n>.md` (Q22, R7-09).

- Each file has a fixed form: the act, the numbers, the date and the commit of the plan. `go.md` also names the SHA-256 of the P1 snapshot, the P1b snapshot and each end snapshot of the slice (R6-04). The SHA-256 covers the JCS bytes of the snapshot (R9-06). The generator of its tag makes these bytes from the tree of the tag, under the runtime of that tag (R8-02). It names the SHA-256 of the results file of the kill test too (R5-02).
- Except for the P1 record, the control of Q23 proves each signature file, and the lead never merges such a pull request (R4-19).
- While the lead acts on GitHub with the account of the owner, no control protects a signature, the kill test or `ci.yml` (R5-10). The owner account is an admin of the repository, and an admin can change or turn off a ruleset. GitHub does not count an approval from the author of a pull request. A check in CI runs under the control of the same account, so no CI test can prove a signed tag either (R6-16). The owner accepts this risk for P1 and for merges before the pilot.
- The lead default of Q23 (R5-10, R6-05, R7-11): the lead acts through an account of its own, with write access and no admin role. The owner verifies the settings below before the first pilot decision. The answer of Q23 must protect each path that CI and the kill job run, the release tags, the releases and the publish credential.
  - A ruleset on `main` requires a pull request and the review of a code owner. The ruleset dismisses an approval after a new push. The ruleset requires the checks of `ci.yml` other than the kill job, on a branch that is up to date with `main`. Each required check must come from the GitHub Actions app. The ruleset forbids a force push and a delete, and allows only squash merges (R8-04). The owner account is the one bypass actor, in the mode "for pull requests only" (R7-11). The owner can thus merge a pull request of its own, and no push to `main` skips a pull request.
  - A file `CODEOWNERS` names the owner account for each path of the repository. Each pull request of the lead thus needs the review of the owner. The tests, the scripts, the test configuration, the package files and the workflows are thus protected.
  - A tag ruleset lets only the owner account create, move or delete a release tag `v*`. A tag ruleset refuses each create, move and delete of a tag `model-snapshot-*`, apart from the create of the tag workflow of `main` (R8-02). The bypass list of a ruleset names roles, teams and apps, not a workflow file. The answer thus names the mechanism that lets only the tag workflow make such a tag (R9-09). The tag workflow runs in a protected environment with the owner as the required reviewer.
  - No text of a commit message, such as `[skip ci]`, skips a required check of a pull request or the tag workflow. The answer states how (R9-03).
  - The publish credential lives in a protected environment with the owner as the required reviewer, and the environment accepts only a `v*` tag. Trusted publishing with no stored token meets the requirement only under two conditions (R7-11). The configuration of the registry names that environment, and the publish job runs in it.
  - Immutable releases are on, or the release workflow is the one writer of a release and its assets (R7-11). The engine downloads the TeX bundles from a release, so the answer protects the assets too.
  - The sessions of the lead reach GitHub only through the lead account (R7-11). The owner removes each connection of the owner account from them. The answer of Q23 lists each app that the repository has, with its permissions.
  - No app can write the administration, the environments, the secrets or the workflows of the repository, and no app is a bypass actor. No deploy key has write access (R7-11).
  - Write access alone can defeat some requirements of this list: the required checks, the snapshot tags and the releases (S8-07). The answer states how the access of the lead cannot do so. One option is the fork model: the lead account has the read role and works from a fork, and the owner merges each pull request. The answer also states how only the release workflow makes each release.
- For P1 only, the owner chose the [design for a dedicated GitHub App](../../analysis/universal-model/snapshot-app.md). Only `.github/workflows/model-snapshot.yml` on `refs/heads/main` can request the tag. The proposed exception to Q23 lets only this App bypass the creation rule in a separate ruleset for `refs/tags/model-snapshot-p1`. The owner must approve the exception before it takes effect. The owner must then approve the tag in the protected environment. No access changes with this design. The ban on an App bypass still applies to updates, deletion and all other tags. Each later snapshot needs a separate decision.
- Verify each required job on every candidate (S10-01). Before any tag creation, the owner checks that only the approved workflow can create a snapshot tag.
- The signed tag of round 4 goes. Reason: a check in CI runs under the control of the same account (R6-16).
- The test job of CI checks out at depth 1 and reads only files. The history job and the kill job check out the full history (R7-01). The history job checks `SHA256SUMS`, the change records and the coverage of each pull request and of each push to `main` (R8-04). The tag workflow checks each commit of its range again (R9-03). The job also checks that the commit of the plan in each signature file is on `main`. The kill job computes the rows from the two tagged trees of each row and the records (R8-02).
- The kill test runs from P1b on, in a CI job of its own (R5-02). The job fails when a stop row of the kill criterion has fired. The gate of each later step of the model requires the job, and the ruleset does not. A fired row thus never blocks a pull request of the current code. The job also fails when `go.md` says "go" and a stop row has fired. The job prints the live count against the last snapshot tag, also before the P1b snapshot exists (R6-04).
- From the first pilot signature on, the kill job compares the versions of the end snapshot with the last pilot signature file (R7-09). The job fails when the core version or the version of a pilot vocabulary differs. A change that the pilot needs thus needs a second run. The job also fails when a third pilot file exists (P8-05). The job makes snapshots again until the core freeze, or until a later phase that `kill.md` names (V9-07). After that, the job only checks `kill-results.json` against `go.md` and prints the items of each new record.
- At the go, the kill test writes the numbers of each row into the results file `signatures/kill-results.json`, with row 4 for each pilot run (R7-09). `go.md` names the SHA-256 of the file. After the go, the test checks that file against `go.md`. For each new record, the test prints each link to a fix with its section text, each correction and each link to `view` (R7-03, R8-05). The test also prints the diff of the core section from the tag of the end snapshot to the head (R8-01, R9-01). Reason: the data of the pilot row and the size row retire with the re-score test and the fit2 test.
- The no-go pull request removes the kill test with the model code.

## The pilot

The pilot measures whether model hosts can write the text form. The design:

- The lead runs the pilot outside the engine, as a manual step. The engine gets no network code and no MCP code.
- Before each run, a pre-run commit holds the prompts, the vocabularies, the model-host ids, the temperature, the scoring rules and the checklist of each prompt. The prompts are `.json` files. The commit names the arm of the kill and holds each of the 50 prompts of each arm (R4-18).
- The run uses a raw API of each host with no tools and no repository. The lead runs one time and commits each attempt with its request id and its time. Before run n, the owner signs `signatures/pilot-<n>.md` (R7-09). The file names the pre-run commit, the core version and the version of each pilot vocabulary.
- After a change of the core or of a pilot vocabulary, the lead runs a second time from a new pre-run commit (R6-04, R7-09). Row 4 then fires when either run meets a stop condition, so a second run is never a second chance. No third run comes. After the second run, a further change of the core or of a pilot vocabulary before the go fires row 4.
- After an API error or an empty reply, the lead sends the prompt one more time, and the record holds both request ids. A second such failure is a failed first try (R5-14).
- The vocabularies are `graph`, `chart`, `draw`, `doc` and the core table and array forms. Each has a definition file in `src/` from P1. These four vocabularies are the pilot vocabularies of this plan. `unit` is a pilot vocabulary too when a prompt of the pre-run commit holds a unit code (P8-05).
- Two arms. The first arm gives the host the writer guide and no schema. The second arm gives the host the guide and the generated JSON Schema. Constrained decoding, where a host has it, is a third arm. The arm of the kill exists on both hosts.
- Two model hosts (Q7). Each arm has 50 distinct prompts, and each prompt goes to each host of the arm. An arm on both hosts thus has 100 documents, 50 for each host. The third arm has 50 documents for each host with constrained decoding (R6-16).
- A valid document on the first try gives no error, no warning of an unknown vocabulary and no warning of an unknown field. The document also meets the checklist of its prompt: the expected kinds and counts.
- The repair rate is the share of documents that are valid after at most two repairs from the validator messages.
- The raw outputs go into `docs/analysis/universal-model/pilot/`. A CI test scores them again, offline. The count of first tries must be 50 times the count of the pairs of host and arm in the pre-run commit (R5-14). A host with no constrained decoding thus has no third arm. The test also checks that each failed first try has at most two repairs.
- The re-score test pins the core version and the vocabulary versions of the pilot commit. A later change of one of these versions retires the test, and its last result stays committed.
- The kill criterion uses the arm that the tool contract of the Q7 review gives. With no such decision, the kill uses the first arm.

## The kill criterion

The record of the P1 approval and its numbers in `signatures/kill.md` must be on `main` before P1 starts. The work stops in each of these cases:

| Measure | Stop when | Reason |
|---|---|---|
| Breaks of the core that P1b needs | More than 5 units, from the P1 snapshot to the P1b snapshot | P1b maps all types. More breaks show that the P1 core does not hold the internal models. The section "The core manifest" defines a unit: one entry of the first part or of the container part, or one named core rule. |
| Breaks of the core that the risky slice needs | More than 3 units, from the P1b snapshot to the end snapshot of the slice | The slice tries each risky area. The changes of P1b do not count here. The end snapshot comes before the reservations of the freeze. |
| Breaks of the base vocabularies that P1b and the slice need | More than 10 units, from the P1 snapshot to the end snapshot of the slice | The second part of the manifest (R4-01). Many breaks of the base words show that the shared vocabularies of the core do not hold the types. A change of a base vocabulary counts only in this row (R5-01). |
| First-try validity of the pilot arm of the kill | Fewer than 70 of 100 valid, or one host with fewer than 32 of its 50 | One stage of 50 prompts goes to both hosts (R4-18). The lower bound of the 95 % Wilson interval at 70 of 100 is 60.4 %. The floor for each host stops a weak host. |
| Size of the model at scale | More than 3 measured input types with a ratio over 16 | The ratio is the growth of the model text over the growth of the source, from a generated source of about 100 KiB to one of about 1 MiB. The model uses the P1 core through the mappings of P1b, as the engine writes it. The 177 samples are 19 bytes to about 3 KB, so their ratio measures the header. |

A test computes each number from committed data and prints it. The owner accepted the default numbers of Q15. The owner can change them only in the signed file before P1. The plan names three tests apart (R5-17). "The kill test" computes the stop rows. "The size test" prints the size row. "The kill-file test" checks that `kill.md` exists when the design file holds the core section.

- The go probability of the pilot row is 0.023, 0.162, 0.525, 0.879 and 0.991 at a true rate of 60, 65, 70, 75 and 80 %. With one host at 50 % and the other at 95 %, the go probability is 0.03.
- With two independent runs, the go probability is 0.001, 0.026, 0.276, 0.773 and 0.982 at the same true rates (R7-09). `kill.md` states the numbers of one run and of two runs.
- Each prompt goes to both hosts, so the two documents of one prompt are not independent (R5-14). At a prompt correlation of 0.3, the go probability at a true rate of 60 % is 0.041. `kill.md` states this effect.
- A second run uses the same prompts, so the two runs are not independent either (P8-05). At a prompt correlation of 0.3, the go probability of two runs is about 0.008, 0.363 and 0.768. The true rates are 60, 70 and 75 %. `kill.md` states these numbers too.
- The numbers of two runs assume a correlation of 0.3 between the two runs of one host on one prompt (P9-11). The value is the same as between two hosts. The two runs use the same host and temperature, so that correlation is likely higher. At 0.65, the go probability of two runs is about 0.016, 0.417 and 0.797 at the same true rates. At 0.86, the go probability is about 0.025, 0.462 and 0.820. `kill.md` states this range.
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
- `json` keeps the schemas of P1 with their own writers. The readers do not write the model, so no second `json` family exists.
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
| The section "The text of a warning" and the list "HTML to Markdown" of the engine design, and the functions `returnedText`, `linkUrlAllowed` and `imageUrlAllowed` of `src/` (R7-06) | PR [#293](https://github.com/danielsimonjr/sciengjs/pull/293), release 1.3.1 | Done: PR #293 is merged, so `main` holds them. The list states the image rule and names `imageUrlAllowed` (K8-05). Release 1.3.1 is not published yet. |
| The experimental label of `json` and `./schemas/*` | [#283](https://github.com/danielsimonjr/sciengjs/issues/283) | Done: PR [#291](https://github.com/danielsimonjr/sciengjs/pull/291) is merged. Release 1.3.0 is never published. Release 1.3.1 ships the label in its place, and its PR [#293](https://github.com/danielsimonjr/sciengjs/pull/293) is merged (R6-17). |

The plan-level tests have these phases:

| Test | Phase |
|---|---|
| For each `json` pair in `PAIRS`, list its schema or its summary and its phase (V10-01, V10-02). Check every source of every schema against the pairs too. Include the dataset sources, DICOM and LAS. A summary such as the PLY counts needs an explicit route before the freeze. Keep cases of a point cloud and a face that splits into triangles. | N0 |
| Each file of `src/structure/schemas/` is in exactly one build phase scope, P2 to P6 (R5-14). Each change 1 to 13 maps to a phase. Each roadmap gate cell is a link to this plan. Each open item N of the register is in a row of this plan, with its issue or "Issue to come" (R4-21). | N0 |
| Each entry of `INPUT_TYPES` is in exactly one build phase scope, P2 to P6 (R5-14). The test reads only names in backticks. A schema name in a scope stands for each type of the `source` list of its schema file. The slice scope does not count, because its types come back in the phase of their schema. | N0 |
| Each base vocabulary `doc`, `graph`, `data`, `chart`, `draw`, `geom` and `unit` goes to 1.0 in exactly one gate of the phase table (R5-11). | N0 |
| A docs test resolves each section of the engine design and each function of `src/` that the decision record names (R7-06). | N0 |
| The release guard: `./schemas/*` ships only with the experimental note. `OUTPUT_FORMATS` holds `model` or `scng`, and `SciengConfig` holds a model key, only when `signatures/go.md` says "go". | N0 |
| The kill-file test: the design file holds the core section only when `signatures/kill.md` exists. | Kill criterion |
| The conformance corpus and its agreement with the generated JSON Schema | P1 |
| The writer guide with examples | Pilot |
| The signature tests of the section "Signatures", the pilot signature files included (R7-09) | Pilot, go or no-go |
| The coverage check: each changed expected result of a conformance file has a link in a change record (R6-01). The units of each record hold each unit of the diff of its pull request, and its adds equal the adds of the diff (R7-01, R8-01). The check runs again on each push to `main` (R8-04), and the tag workflow checks each commit of its range again (R9-03). | P1 |
| The lint test of the form of the manifest, of the anchors of the core section, of the vectors of the hash rule and of the keys that went away (R7-02, R8-01, R9-02, R9-11) | P1 |
| The tag workflow of the snapshots, with the order of `kill.md`, the check of each commit of its range and the link check of each row that ends at the new tag (R8-02, R9-03, R9-09) | P1 |
| The parity test: each pair with a model output has a parity test or a native-only entry (R7-13) | P5 |
| The import-graph test | P2 |

The contract review of `scieng-mcp` (Q7) is a recorded review in the pilot step, not a test of this repository.

## The rules of each phase

- Each phase follows the rules of `AGENTS.md`. The design comes first, then the failing test. Each phase passes the gates of the build plan, with one change fragment and one five-axis line in `todo.md`.
- Each new reader, each new tokenizer and each new numeric routine gets a mutant list with a baseline.
- Each phase moves the warnings of the readers that it touches to loss codes. The `warnings` text comes from the records and stays byte-equal, except each value from the document (R5-15). Such a value gets the quote of section 17 of the decision record. The migration test compares the text after it quotes the same values.
- After P1, no new schema comes. A new input type gets a `model` pair. Before the go, only the test route has this pair (K10-03). The type gets a `json` pair only when one of the views of P1 fits. While the views are experimental, the owner can widen the `source` list of a view for a new type (Q21).
- The schemas of P1 stay. From P2, the projection modules make them as views of the model. The schemas do not retire.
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

Round 8 had five adversaries. Each checked the earlier themes of its area and attacked the text of round 7:

| Adversary | Role | Findings | High |
|---|---|---|---|
| Plan and gates | Checks that each gate and each number of the plan can be measured. | 7 | 1 |
| Consistency | Reads the design line by line for contradictions and two readings. | 9 | 1 |
| Security | Attacks the design as a hostile input, with proof scripts. | 9 | 0 |
| Implementer | Builds the core algorithms from the design text alone, on Node and on Bun. | 9 | 1 |
| Coverage and future | Writes real documents in the new form and tests later formats. | 7 | 0 |

Round 9 had five adversaries. Each checked the earlier themes of its area and attacked the text of round 8:

| Adversary | Role | Findings | High |
|---|---|---|---|
| Plan and gates | Checks that each gate and each number of the plan can be measured. | 12 | 0 |
| Consistency | Reads the design line by line for contradictions and two readings. | 9 | 0 |
| Security | Attacks the design as a hostile input, with proof scripts. | 8 | 0 |
| Implementer | Builds the core algorithms from the design text alone, on Node and on Bun. | 11 | 1 |
| Coverage and future | Writes real documents in the new form and tests later formats. | 9 | 0 |

Round 10 of [#296](https://github.com/danielsimonjr/sciengjs/issues/296) meets the stop rule of Q13. The five reviews found 0 critical, 0 high, 9 medium and 7 low findings. Each review confirmed the change for I9-01.

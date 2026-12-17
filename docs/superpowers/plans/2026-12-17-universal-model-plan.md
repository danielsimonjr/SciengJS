# Plan: the universal model

**Research specification:** [`../specs/2026-12-17-universal-model-research.md`](../specs/2026-12-17-universal-model-research.md). **Tracking:** umbrella issue [#276](https://github.com/danielsimonjr/sciengjs/issues/276).

**Design record:** [`../../analysis/universal-model/decision.md`](../../analysis/universal-model/decision.md). **Challenge register:** [`../../analysis/universal-model/challenge-register.md`](../../analysis/universal-model/challenge-register.md).

## How to read this plan

The work has two research phases and a step for the current code. Then come a signed kill criterion and a core phase. Five steps then test the core before the freeze: P1b, the security gates, the risky slice, the pilot and the go or no-go. Five build phases follow the freeze. Each phase has a tracking issue, a scope and a gate. A phase starts only after the gates of the phases before it pass. P3 and P4 are the one exception: they run in parallel after P2, with the rule of the section "Parallel phases".

The research and the adversarial review can change the scope of each build phase. Then this plan changes in its own commit.

No build phase starts before the owner accepts the decision record of the research. The owner accepted the record on 2026-12-17. The owner accepted the phase order of round 1 of R1 on 2026-12-17 (question Q12 of the challenge register). The adversarial review R1 stops only after a round with zero critical and zero high findings (owner decision Q13). No fixed number of rounds applies.

## Phases

| Phase | Issue | Scope | Gate |
|---|---|---|---|
| R0 Research | [#269](https://github.com/danielsimonjr/sciengjs/issues/269) | The concept matrix, the survey of the prior art and the decision record. | The owner accepts `docs/analysis/universal-model/decision.md`. Done on 2026-12-17. |
| R1 Adversarial review | [#278](https://github.com/danielsimonjr/sciengjs/issues/278) | Rounds of adversaries attack the design and the plan. After each round, the lead merges the findings into the challenge register and changes the record and the plan. | Each finding is in one theme, and each theme has a decision. The last round has zero critical and zero high findings (Q13). The owner answers the questions that block P1: Q15, Q16 and Q22. |
| N0 Current code | [#280](https://github.com/danielsimonjr/sciengjs/issues/280) to [#285](https://github.com/danielsimonjr/sciengjs/issues/285), [#287](https://github.com/danielsimonjr/sciengjs/issues/287) to [#289](https://github.com/danielsimonjr/sciengjs/issues/289), and PR [#290](https://github.com/danielsimonjr/sciengjs/pull/290) | The items of the current code, in the order of the section "Current code and plan tests". The docs tests of the plan and the release guard. | Each item is done before the step that needs it. |
| Kill criterion | Issue to come | The owner signs the kill criterion and its numbers in the file `signatures/kill.md` (Q15, Q22). See the section "Signatures". | The file is on `main` before the first commit of P1. A docs test fails when the design file holds the core section and `kill.md` is absent. |
| P1 Core | [#270](https://github.com/danielsimonjr/sciengjs/issues/270) | The core in the design file, in its own commit: the version rule, the name rules with the id vectors, the scanner, the limits table, the threat model, inline arrays with units, axes and tables, loss records, the rules of levels and of use, and the container byte specification with its test vectors. `core:use` with its validator and its expander. The registry `LIMITS` and the field `limit` of `RenderError`. The definition files of the base vocabularies `doc`, `graph`, `chart`, `draw`, `geom` and `unit`. The conformance corpus, and the keywords of the generated schemas in `test/support/json-schema.ts`. | See the section "Gates". The core manifest has a snapshot that P1b counts against. |
| P1b Second fit check | Issue to come | The internal model of each type of `INPUT_TYPES` maps into the P1 core of `src/`, as a CI test in `test/model/fit2/`. The domain vocabularies of P1b stay in `test/model/fit2/`. The prototype of `trials/` takes no part. | One case for each entry of `INPUT_TYPES` other than `model` and `scng`. Each mapping uses only manifest fields and defined vocabulary words. Zero `BEND:` notes, no branch for one type in the validator, and an opaque share under its budget. The fit2 report lists each core entry that P1b uses. The lead reports the core changes and the size ratios. The manifest gets a second snapshot, which the slice counts against. |
| Security gates | Issue to come | The route table `test/model/routes.ts`, the hostile corpus and the tests of limit parity, no network, no script and the output sanitiser. At the step, the table holds the validator route. #284, #285, #288 and PR #290 are done. | Each security test reads the route table and passes on the hostile corpus. See the section "Gates". |
| Risky slice | Issue to come | One producer for each risky area: (1) `dot` in and out, with a DOT tokenizer and its mutant list; (2) a Markdown document with a `dot` fence; (3) a small FITS image in the container; (4) `gpx` with loss records for its known drops; (5) a graph lowered to a `draw` level with `from`, rendered to SVG; (6) `blocks.dxf` with `core:use`, through the generic expander. Each part adds its route and its hostile cases to the route table. The model input is a test route only. The `gpx` part of #281, steps 2 to 4 of #287 and #289 are done before the slice. | See "Slice equivalence" in the section "Gates". The opaque budget, the loss budget, source coverage and the security tests of its route for each part. The lead counts the core changes against the P1b snapshot. |
| Pilot | Issue to come | Model hosts write documents from plain prompts, with the design of the section "The pilot". The writer guide and the contract review of `scieng-mcp` (Q7) come before the pilot commit. | A CI test scores the committed outputs again, offline, and gives the recorded numbers. |
| Go or no-go | Issue to come | The owner decides from the committed numbers. | The owner signs `signatures/go.md` with "go" or "no-go". See the kill criterion below. |
| Core freeze | Issue to come | The core, the container and each base vocabulary that the slice used go to 1.0. Each core entry that the slice did not use becomes a reserved name (decision record section 9). The freeze issue lists these entries. | The owner signs `signatures/freeze.md`. The freeze test of the section "Gates" runs in CI. |
| P2 Structure schemas | [#271](https://github.com/danielsimonjr/sciengjs/issues/271) | The vocabularies of graphs, trees, records, molecules, solids, maps and drawings, with the `data` base vocabulary. The readers of the schemas `graph`, `sequence`, `tree`, `records`, `molecule`, `decision`, `solid`, `map` and `drawing` write the model, DXF and SysML with `core:use` included. The types `smiles`, `mol` and `bpmn` write the model too. One projection module for each schema makes the schema as a view of the model. P2 adds each reserved entry that its readers need as a minor version, for example the end field `path` for SysML. #281 is done before P2. | The lossless return passes with byte equality for each of these schemas. The projection test passes. Source coverage passes. Each reader warning has a loss record. The import-graph test passes. |
| P3 Arrays and time | [#272](https://github.com/danielsimonjr/sciengjs/issues/272) | FITS image values and CDF variables in the container. The complex data types, the three forms of time coordinates, and the rows of the unit table that the readers of P3 need. The type `wavedrom` writes the model. The schemas `plot`, `waveform`, `fits` and `cdf` become views. | As P2. A large array stays out of the JSON text. The array-order test passes for FITS and CDF. Source coverage uses byte ranges for the binary types. |
| P4 Documents | [#273](https://github.com/danielsimonjr/sciengjs/issues/273) | The vocabulary of documents. The types `markdown`, `ipynb` and `html`, and math as a formula tree with its TeX text. Embedded documents as nested scopes, with ranges into the text of the parent embed. | As P2. Each type of the phase has a model output. The embed tests pass, the `maxEmbeds` test included. |
| P5 The model as an input | [#274](https://github.com/danielsimonjr/sciengjs/issues/274) | `model` and `scng` join `INPUT_TYPES` and `capabilities()`. The existing stages render a model to each output format that its content permits. | Limit parity, SVG equivalence, the no-network test and the no-script test for each type that has a model output at P5. |
| P6 Geometry and lowering | [#275](https://github.com/danielsimonjr/sciengjs/issues/275) | Meshes as arrays in the container, the ragged layout, the drawing level of each type, `core:use` for the instancing of glTF and 3MF, and `tikz` at the drawing level. The 13 schemas stay as views (Q2). | Each entry of `INPUT_TYPES` has a model output. The four tests of the P5 gate pass for each type that P6 adds. The opaque share of each type stays under its budget. A writer that flattens uses keeps the budget of its target stage. |

## Gates

These gates apply from the phase that each one names. A gate that applies from one phase applies to each later phase too.

- **P1 core gates.** Unit tests and a mutant list for the model reader and the scanner. One bad-corpus file for each pair of rule id and name slot. A seeded fuzz harness with zero `E_INTERNAL`. Its dictionary holds `__proto__`, `constructor`, `prototype`, `toString` and `hasOwnProperty`. The harness has depth and width amplifiers. CI runs a small seed count on each pull request and a large count each week.
- **Id vectors (P1).** The id vectors of the decision record (section 3) are a test. DOT and GraphML sources with the names `constructor`, `prototype`, `__proto__`, `New York` and the empty name return through the model to byte-equal `json`.
- **Container vectors (P1).** Each good vector of `test/corpus/model/container/` reads, and each bad vector gives its named error. Each open choice of round 3 has one bad vector.
- **Float32 texts (P1).** A test compares the float32 texts of 10^6 random values on Node and on Bun.
- **Memory of a model render (P1).** A test runs a model render in a child process with `maxMemoryMb` 16, 20, 24, 512, 514 and 2048. The process exits with 0 each time. The result is a render or `E_LIMIT`, never the end of the process. A table test checks the derived heap limit for each `maxMemoryMb` from 16 to 2048.
- **Deep documents (P1).** One test sets `maxModelDepth` to its maximum and nests embeds to `maxEmbedDepth`, up to the JSON depth bound. The test runs the validator, the digest, the text writer and each view, in a worker and on the main thread. Each run gives a result or `E_LIMIT`, never a throw.
- **Conformance (P1).** The corpus `test/corpus/model/{good,bad}` holds the good and bad documents of the core. A test validates each file with the generated JSON Schema and with the engine validator. The two agree on each file, except the listed engine checks.
- **The fit check as a CI test (P1).** The 177-sample round trip of the fit check moves into `test/` and maps into the P1 core of `src/` (#280). A change to a schema or to a `json` backend updates the model mapping in the same pull request. An import scan fails when a file of `test/` imports `trials/`. After P2, the projection test replaces these mappings.
- **Limit registry (P1).** The type of `RenderError` requires a limit id with the code `E_LIMIT`, and each helper that throws `E_LIMIT` takes one. The typecheck thus fails on a site with no id. A committed list holds the sites that are not moved yet. Each phase moves the stages that it touches to one limit function and to registered ids. The list only shrinks. At the P5 gate, the list is empty.
- **Limit parity (from the security gates).** The test iterates `LIMITS` and the route table. Take each id whose stage has a model route. A native source and a model document over the limit give the same `code` and the same `limit` id. The field `limit` arrives through the worker. A pair can have two ids when the design says so, for example `maxSourceBytes` of a source and `maxModelBytes` of a model. The test lists each such pair. The heap of `maxMemoryMb` is not a parity row, because it differs by design.
- **No network and no script (from the security gates).** A test model has a URL to `127.0.0.1:9` in each string prop, open slot, style text and `svg:style` text. The model renders to each format of each route of the route table with `allowNetwork: none`. The network test records no request. A model with active content of each media type of the decision record (section 11) renders with no script run. A test fails when a route of the table has no hostile case for one of its formats. A source scan fails when `src/` has a model entry that is not in the table.
- **Sanitiser and escaping (from the security gates).** Each SVG of a model writer passes `sanitizeSvg`. For each SVG of the hostile corpus, an XML parser and an HTML parser read the output of the sanitiser the same (PR #290). The sanitiser meets its time, nesting and element limits. A model with hostile keys renders to escaped output (#284).
- **Slice equivalence (from the slice).** Parts 1, 4, 5 and 6: `render(T to svg)` equals `render(T to model to svg)` after the SVG normaliser of the corpus. Part 2: `render(markdown to html)` equals `render(markdown to model to html)`. Also, a model with the fence text removed renders the fence from its subtree, and that fence SVG equals the native fence SVG. Part 3: the PNG bytes of `render(fits to png)` and `render(fits to scng to png)` are equal on the test route. Part 3 uses BITPIX 16 with BZERO and BITPIX −32, and one container that starts at an odd `byteOffset`. The bad corpus of the chunk checks passes too.
- **SVG equivalence (from P5).** `render(T to svg)` equals `render(T to model to svg)` after the SVG normaliser. The gate covers each type with an `svg` pair that has a model output.
- **Opaque budget (from the slice).** A no-cheat walk compares the model with the internal model of the reader. The P1 design commit defines the walk. The lead default budget is 5 % of the source bytes. A type with an opaque source by design, such as the TeX text of `tikz`, states its own budget. The text of an embed counts as opaque, except an embed that the input source holds itself. A root embed gives `E_INPUT`.
- **Loss budget (from the slice).** The bytes that loss records cover are at most 5 % of the corpus source bytes of each type. A type can state its own budget with a reason.
- **Source coverage (from the slice).** The reader reports byte ranges for each corpus source. A range maps to a typed model place, to opaque content, to a loss record, or to syntax of the format. The opaque budget bounds the opaque bytes. A byte in no range fails the gate. The same rule covers text and binary formats. A type with a parser of a third party needs a tokenizer of its own, or an opaque budget with a reason. Its phase issue states the choice. Such types are `dot`, `step`, `iges`, `brep`, `math`, `mathml` and `tikz`.
- **Projection test (P2).** Each corpus source and each content-changing option give `json` bytes equal to the expected file. A closed option takes each value. A number or text option takes its bounds and one middle value. Each output passes `validate` and `undeclaredFields`. The 13 TypeScript view types and their schema files agree, through generation or a test.
- **Import graph (P2).** No projection module imports a reader or a parser. After P2, no reader imports `structure/types`. Only the 13 projection modules import it.
- **Freeze test (core freeze).** CI generates `test/model/core-manifest.json` from the exports of `src/`. See the section "The core manifest". A docs test compares the reserved list of the freeze issue with the manifest entries that the slice did not use.
- **Each phase issue** gives a file count, an estimate of the mutant rebase and an audit task for no silent loss (R2). The issue also counts the artifacts that one additive change touches. Each step before the go also gives an estimate of its lines, and the work that a no-go removes.

## The core manifest

The manifest is the frozen contract of the core. CI generates it from `src/`, so it cannot drift from the code. The manifest holds:

- the core fields and their types, the core kinds and the closed lists of the core;
- the version that added each entry, `since`, and the feature names of `mustUnderstand`;
- the rule ids and their error codes, and the loss codes of the core;
- the name grammar, the canonical number texts and the reserved names;
- the container constants: the signature, the header layout, the alignment of 64, the u64 lengths, the flags and `maxChunks`;
- the format names, the MIME types and the limit keys with their defaults.

The manifest has these rules:

- A core change is an add or a remove of a manifest entry. A change of the name, the type or the value of an entry is a core change too. A changed code of a rule id is a core change too. A rename counts once when the entry carries `renamedFrom`.
- A breaking change is each core change other than an add. The kill criterion counts breaking changes and reports adds.
- Before the freeze, the manifest records the core changes. P1b counts its changes against the P1 snapshot, and the slice counts against the P1b snapshot.
- After the freeze, CI fails on each core change other than an add.
- An add needs a raised core minor version and a change fragment. The add also needs a name from section 18 of the decision record, or a design commit.
- Each core version has one committed manifest file, `test/model/manifests/<version>.json`.
- The conformance corpus of version 1.0 stays green. Each good file stays valid with the same render hash. Each bad file gives the same rule id.
- A test pull request that changes the alignment constant fails. A test pull request that adds `ragged` with `offsets` in core 1.1 passes.

## Parallel phases

P3 and P4 run in parallel after P2. Both can need a core addition. The rule:

1. A core addition lands first as its own pull request on `main`.
2. That pull request raises the core minor version and adds the manifest file of the new version.
3. The other branch then rebases on `main`.
4. The core version of the manifest must rise strictly.

A second pull request with the same core version adds the same manifest file, so git gives a conflict. The test reads files, not the git history. The design file, `src/types.ts`, `src/pairs.ts` and the reports of `bun run docs:map` change only in a pull request that is rebased on `main`.

## Signatures

Each act of the owner is a file in `docs/analysis/universal-model/signatures/`: `kill.md`, `go.md` and `freeze.md` (Q22).

- Each file has a fixed form: the act, the numbers, the date and the commit of the plan.
- A CODEOWNERS rule makes the review of the owner necessary on that path. The lead does not merge such a pull request.
- The tests read the files, not the git history. The test job of CI checks out at depth 1.
- The kill test fails when `go.md` exists and a stop row of the kill criterion has fired.

## The pilot

The pilot measures whether model hosts can write the text form. The design:

- The lead runs the pilot outside the engine, as a manual step. The engine gets no network code and no MCP code.
- Before the run, a commit holds the prompts, the vocabularies, the model-host ids, the temperature, the scoring rules and the checklist of each prompt. The prompts are `.json` files.
- The run uses a raw API of each host with no tools and no repository. The lead runs one time and commits each attempt with its request id and its time.
- The vocabularies are `graph`, `chart`, `draw`, `doc` and the core table and array forms. Each has a definition file in `src/` from P1.
- Two arms. The first arm gives the host the writer guide and no schema. The second arm gives the host the guide and the generated JSON Schema. Constrained decoding, where a host has it, is a third arm.
- Two model hosts (Q7). Each arm has 25 distinct prompts, and each prompt goes to both hosts. Each arm thus has 50 documents, 25 for each host.
- A valid document on the first try gives no error, no warning of an unknown vocabulary and no warning of an unknown field. The document also meets the checklist of its prompt: the expected kinds and counts.
- The repair rate is the share of documents that are valid after at most two repairs from the validator messages.
- The raw outputs go into `docs/analysis/universal-model/pilot/`. A CI test scores them again, offline. The test checks that the count of attempts equals hosts times arms times prompts times the planned tries.
- The re-score test pins the core version and the vocabulary versions of the pilot commit. A later change of one of these versions retires the test, and its last result stays committed.
- The kill criterion uses the arm that the tool contract of the Q7 review gives. With no such decision, the kill uses the first arm.

## The kill criterion

The owner signs the criterion and its numbers in `signatures/kill.md` before P1 starts. The work stops in each of these cases:

| Measure | Stop when | Reason |
|---|---|---|
| Breaking core changes that P1b needs | More than 5, against the P1 snapshot | P1b maps all types. More breaks show that the P1 core does not hold the internal models. A new kind of any vocabulary that holds a relation, an embed, an array, an axis, a level, a use or a loss counts as one break. |
| Breaking core changes that the risky slice needs | More than 3, against the P1b snapshot | The slice tries each risky area. The changes of P1b do not count here. |
| First-try validity of the pilot arm of the kill | 23 or fewer of 50 valid, or one host with fewer than 15 of its 25 | The upper bound of the 95 % Wilson interval is then under 60 %, or one host fails. Go at 37 or more of 50, with 15 or more for each host: the lower bound is then 60 % or more. |
| Second stage of the pilot | Fewer than 70 of 100 valid | Between the two first rows, 25 more prompts go to both hosts. One stage of 50 stops with a probability of 0.67 at a true rate of 70 %. Two stages and the floor for each host stop with 0.44. |
| Size of the model at scale | More than 3 input types with a ratio over 16 | The ratio is the growth of the model text over the growth of the source, from a generated source of about 100 KiB to one of about 1 MiB. The model uses the P1 core through the mappings of P1b, with each position that the reader has, as the engine writes it. The 177 samples are 19 bytes to about 3 KB, so their ratio measures the header. |

A test computes each number from committed data and prints it. The numbers are lead defaults (questions Q3 and Q15). The owner can change them only in the signed file before P1. The go probability at a true rate of 60 % is 0.04. A ratio of 16 keeps the model of a 4 MiB source under `maxModelBytes` of 64 MiB. For a type over the ratio, P1b states the largest source that fits.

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
| The flag of `OptionSpec` for an option that changes the content, and the record of each such option | [#282](https://github.com/danielsimonjr/sciengjs/issues/282) | #280, and the request test of P1 |
| The fit check as a CI test on the P1 core | [#280](https://github.com/danielsimonjr/sciengjs/issues/280) | The end of P1 (P1 gate) |
| The statement in the engine design that an `ArrayBuffer` is outside the heap limit of a worker, step 1 of the issue | [#287](https://github.com/danielsimonjr/sciengjs/issues/287) | The P1 design commit |
| A bound for each stage that allocates typed arrays, steps 2 to 4 of the issue | [#287](https://github.com/danielsimonjr/sciengjs/issues/287) | The risky slice |
| A general cap of 100 warnings in `render` | [#288](https://github.com/danielsimonjr/sciengjs/issues/288) | The security gates |
| A copy of a `Uint8Array` view to a buffer of its own length before the worker | [#289](https://github.com/danielsimonjr/sciengjs/issues/289) | The risky slice |
| An SVG sanitiser gap in the current engine | PR [#290](https://github.com/danielsimonjr/sciengjs/pull/290) | The security gates |
| The escaping tests of each writer with hostile keys | [#284](https://github.com/danielsimonjr/sciengjs/issues/284) | The security gates |
| A nesting limit for DOT subgraphs, and no `E_INTERNAL` at depth 3,000 | [#285](https://github.com/danielsimonjr/sciengjs/issues/285) | The security gates |
| A warning or a loss record for each silent drop of `gpx` | [#281](https://github.com/danielsimonjr/sciengjs/issues/281) | The risky slice |
| A warning or a loss record for each silent drop of the other readers | [#281](https://github.com/danielsimonjr/sciengjs/issues/281) | P2, because source coverage needs the drop lists |
| The experimental label of `json` and `./schemas/*` | [#283](https://github.com/danielsimonjr/sciengjs/issues/283) | The next release |

The plan-level tests have these phases:

| Test | Phase |
|---|---|
| Each file of `src/structure/schemas/` is in exactly one phase gate. Each change 1 to 13 maps to a phase. Each roadmap gate cell is a link to this plan. Each open issue that the register names is in a row of this plan. | N0 |
| Each entry of `INPUT_TYPES` is in exactly one phase scope. | N0 |
| The release guard: `./schemas/*` ships only with the experimental note. `OUTPUT_FORMATS` holds `model` or `scng`, and `SciengConfig` holds a model key, only when `signatures/go.md` says "go". | N0 |
| The kill test: the design file holds the core section only when `signatures/kill.md` exists. | Kill criterion |
| The conformance corpus and its agreement with the generated JSON Schema | P1 |
| The writer guide with examples | Pilot |
| The signature tests of the section "Signatures" | Go or no-go |
| The import-graph test | P2 |

The contract review of `scieng-mcp` (Q7) is a recorded review in the pilot step, not a test of this repository.

## The rules of each phase

- Each phase follows the rules of `AGENTS.md`. The design comes first, then the failing test. Each phase passes the gates of the build plan, with one change fragment and one five-axis line in `todo.md`.
- Each new reader, each new tokenizer and each new numeric routine gets a mutant list with a baseline.
- Each phase moves the warnings of the readers that it touches to loss codes. The `warnings` text comes from the records and stays byte-equal.
- After P1, no new schema comes. A new input type gets a `model` pair. The type gets a `json` pair only when one of the 13 views fits. While the views are experimental, the owner can widen the `source` list of a view for a new type (Q21).
- The 13 current schemas stay. From P2, the projection modules make them as views of the model. The schemas do not retire.
- A change to a current schema needs its own decision. An additive optional field is permitted when the model round trip stays green.
- Each gate that counts input types counts `INPUT_TYPES` from `src/types.ts`, not a constant.
- The roadmap links the gates of this plan. The roadmap does not copy them.
- The model adds no runtime dependency without the approval of the owner.

## Release and semver

- The next release ships the `json` output and the `./schemas/*` exports as experimental. The README and the change log mark them so (question Q1, #283).
- `model` and `scng` join `OUTPUT_FORMATS`, and the model keys join `SciengConfig`, only after the go. Before the go, no release holds them.
- The model output formats stay experimental until the core freeze. After the freeze, each vocabulary at version 0.y stays experimental, and the README names the stable vocabularies.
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

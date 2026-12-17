# Plan: the universal model

**Research specification:** [`../specs/2026-12-17-universal-model-research.md`](../specs/2026-12-17-universal-model-research.md). **Tracking:** umbrella issue [#276](https://github.com/danielsimonjr/sciengjs/issues/276).

**Design record:** [`../../analysis/universal-model/decision.md`](../../analysis/universal-model/decision.md). **Challenge register:** [`../../analysis/universal-model/challenge-register.md`](../../analysis/universal-model/challenge-register.md).

## How to read this plan

The work has two research phases and a step for the current code. Then come a signed kill criterion, a core phase, four proof steps, a freeze and five build phases. Each phase has a tracking issue, a scope and a gate. A phase starts only after the gates of the phases before it pass. P3 and P4 are the one exception: they run in parallel after P2, with the rule of the section "Parallel phases".

The research and the adversarial review can change the scope of each build phase. Then this plan changes in its own commit.

No build phase starts before the owner accepts the decision record of the research. The owner accepted the record on 2026-12-17. The owner accepted the phase order of round 1 of R1 on 2026-12-17 (question Q12 of the challenge register). The adversarial review R1 stops only after a round with zero critical and zero high findings (owner decision Q13). No fixed number of rounds applies.

## Phases

| Phase | Issue | Scope | Gate |
|---|---|---|---|
| R0 Research | [#269](https://github.com/danielsimonjr/sciengjs/issues/269) | The concept matrix, the survey of the prior art and the decision record. | The owner accepts `docs/analysis/universal-model/decision.md`. Done on 2026-12-17. |
| R1 Adversarial review | [#278](https://github.com/danielsimonjr/sciengjs/issues/278) | Rounds of adversaries attack the design and the plan. After each round, the lead merges the findings into the challenge register and changes the record and the plan. | Each finding is in one theme, and each theme has a decision. The last round has zero critical and zero high findings (Q13). The owner answers the questions that block P1. |
| N0 Current code | [#280](https://github.com/danielsimonjr/sciengjs/issues/280) to [#285](https://github.com/danielsimonjr/sciengjs/issues/285), and one issue to come | The items of the current code, in the order of the section "Current code and plan tests". The docs tests of the plan and the release guard. | Each item is done before the step that needs it. |
| Kill criterion | Issue to come | The owner signs the kill criterion and its numbers in its own commit (Q3, Q15). | The commit is on `main` before the first commit of P1. A docs test compares the two dates. |
| P1 Core | [#270](https://github.com/danielsimonjr/sciengjs/issues/270) | The core in the design file, in its own commit: the version rule, the name rules, the scanner, the limits table, the threat model, inline arrays with units, axes and tables, loss records, the rules of levels and of use, and the container byte specification. The registry `LIMITS` and the field `limit` of `RenderError`. The definition files of the base vocabularies `doc`, `graph`, `chart`, `draw` and `unit`. The conformance corpus. P1 also decides how a caller asks for the model. | See the section "Gates". The core manifest has a snapshot that P1b and the slice count against. |
| P1b Second fit check | Issue to come | The internal model of each type of `INPUT_TYPES` maps into the P1 core of `src/`, as a CI test in `test/model/fit2/`. The prototype of `trials/` takes no part. | One case for each entry of `INPUT_TYPES`. Each mapping uses only manifest fields and defined vocabulary words. Zero `BEND:` notes, no branch for one type in the validator, and an opaque share under its budget. The lead reports the core changes and the size ratios. |
| Security gates | Issue to come | The tests of limit parity, no network, no script and the output sanitiser run on the model test route. #284 and #285 are done. | The tests pass on the hostile corpus of the model test route. See the section "Gates". |
| Risky slice | Issue to come | One producer for each risky area: (1) `dot` in and out; (2) a Markdown document with a `dot` fence; (3) a small FITS image in the container; (4) `gpx` with loss records for its known drops; (5) a graph lowered to a `draw` level with `from`, rendered to SVG. The model input is a test route only. | SVG equivalence for parts 1, 2, 4 and 5. The bad corpus of the chunk checks for part 3. The opaque budget, the loss budget and source coverage for each part. The security gates stay green. The lead counts the core changes against the manifest snapshot. |
| Pilot | Issue to come | Model hosts write documents from plain prompts, with the design of the section "The pilot". The writer guide comes with the pilot. | A CI test scores the committed outputs again, offline, and gives the recorded numbers. |
| Go or no-go | Issue to come | The owner decides from the committed numbers. The contract review of `scieng-mcp` (Q7) comes here. | The owner signs "go" or "no-go". See the kill criterion below. |
| Core freeze | Issue to come | The core leaves `0.x`. Each core entry that no step before the freeze used becomes a reserved name (decision record section 18). The plan expects `core:use` to be such an entry. | The freeze test of the section "Gates" runs in CI. |
| P2 Structure schemas | [#271](https://github.com/danielsimonjr/sciengjs/issues/271) | The vocabularies of graphs, trees, records, molecules, solids, maps and drawings. The readers of the schemas `graph`, `sequence`, `tree`, `records`, `molecule`, `decision`, `solid`, `map` and `drawing` write the model. One projection module for each schema makes the schema as a view of the model. #281 is done before P2. | The lossless return passes with byte equality for each of these schemas. The projection test passes. Source coverage passes. Each reader warning has a loss record. The import-graph test passes. |
| P3 Arrays and time | [#272](https://github.com/danielsimonjr/sciengjs/issues/272) | FITS image values and CDF variables in the container. The complex data types, the three forms of time coordinates and the unit table. The schemas `plot`, `waveform`, `fits` and `cdf` become views. | As P2. A large array stays out of the JSON text. The array-order test passes for FITS and CDF. Source coverage uses byte ranges for the binary types. |
| P4 Documents | [#273](https://github.com/danielsimonjr/sciengjs/issues/273) | The vocabulary of documents. The types `markdown`, `ipynb` and `html`, and math as a formula tree with its TeX text. Embedded documents as nested scopes, with ranges into the text of the parent embed. | As P2. Each type of the phase has a model output. The embed tests pass, the `maxEmbeds` test included. |
| P5 The model as an input | [#274](https://github.com/danielsimonjr/sciengjs/issues/274) | `model` and `scng` join `INPUT_TYPES` and `capabilities()`. The existing stages render a model to each output format that its content permits. | Limit parity for each id of `LIMITS` whose stage has a model route. SVG equivalence for each type with an `svg` pair. The no-network test and the no-script test pass for each route. |
| P6 Geometry and lowering | [#275](https://github.com/danielsimonjr/sciengjs/issues/275) | Meshes as arrays in the container, the ragged layout, the drawing level, `core:use` for DXF and SysML as a minor version, and `tikz` at the drawing level. The 13 schemas stay as views (Q2). | Each entry of `INPUT_TYPES` has a model output. The opaque share of each type stays under its budget. A writer that flattens uses keeps the budget of its target stage. |

## Gates

These gates apply from the phase that each one names. A gate that applies from one phase applies to each later phase too.

- **P1 core gates.** Unit tests and a mutant list for the model reader and the scanner. One bad-corpus file for each pair of rule id and name slot. A seeded fuzz harness with zero `E_INTERNAL`. Its dictionary holds `__proto__`, `constructor`, `prototype`, `toString` and `hasOwnProperty`. The harness has depth and width amplifiers. CI runs a small seed count on each pull request and a large count each week.
- **Deep documents (P1).** One test sets `maxModelDepth` to its maximum. The test validates and writes a document of depth 10^5 in a worker and gets `E_LIMIT`, not a throw.
- **Conformance (P1).** The corpus `test/corpus/model/{good,bad}` holds the good and bad documents of the core. A test validates each file with the generated JSON Schema and with the engine validator. The two agree on each file, except the listed engine checks.
- **The fit check as a CI test (P1).** The 177-sample round trip of the fit check moves into `test/` (#280). A change to a schema or to a `json` backend updates the model mapping in the same pull request. After P2, the projection test replaces the trial mappings.
- **Limit registry (P1).** A source scan fails when a `new RenderError("E_LIMIT"` site passes no registered id. Each phase moves the stages that it touches to one limit function and to registered ids.
- **Limit parity (from the security gates).** The test iterates `LIMITS`. Take each id whose stage has a model route. A native source and a model document over the limit give the same `code` and the same `limit` id. The graph stage is the first, because the slice opens its route.
- **No network and no script (from the security gates).** A test model has a URL to `127.0.0.1:9` in each string prop, open slot, style text and `svg:style` text. The model renders to each format of its route with `allowNetwork: none`. The network test records no request. A model with active content of each media type of the decision record (section 11) renders with no script run.
- **Sanitiser and escaping (from the security gates).** Each SVG of a model writer passes `sanitizeSvg`. A model with hostile keys renders to escaped output (#284).
- **SVG equivalence (from the slice).** `render(T to svg)` equals `render(T to model to svg)` after the SVG normaliser of the corpus. The gate covers the slice parts, then each type whose stage has a model route, and from P5 each type with an `svg` pair.
- **Opaque budget (from the slice).** A no-cheat walk compares the model with the internal model of the reader. The lead default budget is 5 % of the source bytes. A type with an opaque source by design, such as the TeX text of `tikz`, states its own budget. The text of an embed counts as opaque, except an embed that the input source holds itself. A root embed gives `E_INPUT`.
- **Loss budget (from the slice).** The bytes that loss records cover are at most 5 % of the corpus source bytes of each type. A type can state its own budget with a reason.
- **Source coverage (from the slice).** The reader reports byte ranges for each corpus source. A range is mapped to a typed model place, dropped with a loss record, or syntax of the format. A byte in no range fails the gate. The same rule covers text and binary formats.
- **Projection test (P2).** Each corpus source and each value of each option that changes the content give `json` bytes equal to the expected file. Each output passes `validate` and `undeclaredFields`. The 13 TypeScript view types and their schema files agree, through generation or a test.
- **Import graph (P2).** No projection module imports a reader or a parser. After P2, no reader imports `structure/types`. Only the 13 projection modules import it.
- **Freeze test (core freeze).** CI generates `test/model/core-manifest.json` from the exports of `src/`. See the section "The core manifest".
- **Each phase issue** gives a file count, an estimate of the mutant rebase and an audit task for no silent loss (R2). The issue also counts the artifacts that one additive change touches.

## The core manifest

The manifest is the frozen contract of the core. CI generates it from `src/`, so it cannot drift from the code. The manifest holds:

- the core fields and their types, the core kinds and the closed lists of the core;
- the rule ids and their error codes, and the loss codes of the core;
- the name grammar, the canonical number texts and the reserved names;
- the container constants: the signature, the header layout, the alignment of 64, the u64 lengths, the flags and `maxChunks`;
- the format names, the MIME types and the limit keys with their defaults.

The manifest has these rules:

- Before the freeze, the manifest records the core changes. A core change is an add, a remove, a rename or a type change of an entry. A change of a rule id or of its code is a core change too. P1b and the slice count their changes against the P1 snapshot.
- After the freeze, CI fails on a remove, a rename or a type change.
- An add needs a raised core minor version and a change fragment. The add also needs a name from section 18 of the decision record, or a design commit.
- The conformance corpus of version 1.0 stays green. Each good file stays valid with the same render hash. Each bad file gives the same rule id.
- A test pull request that changes the alignment constant fails. A test pull request that adds `ragged` with core 1.1 passes.

## Parallel phases

P3 and P4 run in parallel after P2. Both can need a core addition. The rule:

1. A core addition lands first as its own pull request on `main`.
2. That pull request raises the core minor version and updates the manifest.
3. The other branch then rebases on `main`.
4. The core version of the manifest must rise strictly.

CI fails when two commits on `main` carry the same core version with different manifests. The design file, `src/types.ts`, `src/pairs.ts` and the reports of `bun run docs:map` change only in such a rebased pull request.

## The pilot

The pilot measures whether model hosts can write the text form. The design:

- The lead runs the pilot outside the engine, as a manual step. The engine gets no network code and no MCP code.
- Before the run, a commit holds the prompts, the vocabularies, the model-host ids, the scoring rules and the checklist of each prompt.
- The vocabularies are `graph`, `chart`, `draw`, `doc` and the core table and array forms. Each has a definition file in `src/` from P1.
- Two arms. The first arm gives the host no schema. The second arm gives the host the generated JSON Schema, with constrained decoding where the host has it.
- Two model hosts (Q7), with 25 documents for each host in each arm. Each arm thus has 50 documents.
- A valid document on the first try gives no error, no warning of an unknown vocabulary and no warning of an unknown field. The document also meets the checklist of its prompt: the expected kinds and counts.
- The repair rate is the share of documents that are valid after at most two repairs from the validator messages.
- The raw outputs go into `docs/analysis/universal-model/pilot/`. A CI test scores them again, offline.
- At 50 documents, the 95 % Wilson interval is about ±12 points wide on each side. The kill criterion uses the lower bound of the interval of the first arm.

## The kill criterion

The owner signs the criterion and its numbers in its own commit before P1 starts. The work stops in each of these cases:

| Measure | Stop when | Reason |
|---|---|---|
| Core changes that P1b needs | More than 5 | P1b maps all types. More changes show that the P1 core does not hold the internal models. |
| Core changes that the risky slice needs | More than 3 | The slice tries each risky area. More changes show that the core is not stable. |
| First-try validity of the first pilot arm | The lower bound of the 95 % Wilson interval is under 60 % | The bound needs at least 37 valid documents of 50 (74 %). Model hosts are a primary writer. |
| Size of the model text against the view text | The largest ratio over the 177 fit-check samples, with no positions, is over 6 times | The prototype gave 1.48 to 2.93 times for graph and up to 5.01 times for molecule. The P1 core adds fields. |

A test computes each number from committed data and prints it. The numbers are lead defaults (questions Q3 and Q15). The owner can change them only in the signed commit before P1.

On a no-go:

- `model` and `scng` never joined `OUTPUT_FORMATS`, because they join only after the go. No exported type changes.
- The model code leaves `src/` in one pull request.
- `json` stays the 13 schemas, made as today. The readers do not write the model, so no second `json` family exists.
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
| The fit check as a CI test | [#280](https://github.com/danielsimonjr/sciengjs/issues/280) | The end of P1 (P1 gate) |
| The statement in the engine design that an `ArrayBuffer` is outside the heap limit of a worker | Issue to come | The P1 design commit |
| The escaping tests of each writer with hostile keys | [#284](https://github.com/danielsimonjr/sciengjs/issues/284) | The security gates |
| A nesting limit for DOT subgraphs, and no `E_INTERNAL` at depth 3,000 | [#285](https://github.com/danielsimonjr/sciengjs/issues/285) | The security gates |
| A warning or a loss record for each silent drop | [#281](https://github.com/danielsimonjr/sciengjs/issues/281) | P2, because source coverage needs the drop lists |
| The experimental label of `json` and `./schemas/*` | [#283](https://github.com/danielsimonjr/sciengjs/issues/283) | The next release |

The plan-level tests have these phases:

| Test | Phase |
|---|---|
| Each file of `src/structure/schemas/` is in exactly one phase gate. Each change 1 to 13 maps to a phase. Each roadmap gate cell is a link to this plan. Each open issue that the register names is in a row of this plan. | N0 |
| The release guard: `./schemas/*` ships only with the experimental note, and `OUTPUT_FORMATS` holds `model` or `scng` only after the go commit | N0 |
| The kill-criterion commit comes before the first commit of P1 | Kill criterion |
| The conformance corpus and its agreement with the generated JSON Schema | P1 |
| The writer guide with examples | Pilot |
| The contract review of `scieng-mcp` | Go or no-go |
| The import-graph test | P2 |

## The rules of each phase

- Each phase follows the rules of `AGENTS.md`. The design comes first, then the failing test. Each phase passes the gates of the build plan, with one change fragment and one five-axis line in `todo.md`.
- Each new reader and each new numeric routine gets a mutant list with a baseline.
- Each phase moves the warnings of the readers that it touches to loss codes. The `warnings` text comes from the records and stays byte-equal.
- After P1, no new schema comes. A new input type gets a `model` pair. The type gets a `json` pair only when one of the 13 views fits, for example `solid` for a mesh type.
- The 13 current schemas stay. From P2, the projection modules make them as views of the model. The schemas do not retire.
- A change to a current schema needs its own decision. An additive optional field is permitted when the model round trip stays green.
- Each gate that counts input types counts `INPUT_TYPES` from `src/types.ts`, not a constant.
- The roadmap links the gates of this plan. The roadmap does not copy them.
- The model adds no runtime dependency without the approval of the owner.

## Release and semver

- The next release ships the `json` output and the `./schemas/*` exports as experimental. The README and the change log mark them so (question Q1, #283).
- `model` and `scng` join `OUTPUT_FORMATS` only after the go. Before the go, no release holds them.
- The model output formats stay experimental until the core freeze.
- The views leave experimental at a release that the owner names (Q19). After that release, a change of a view schema follows semver. A removed or changed field is a major version.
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

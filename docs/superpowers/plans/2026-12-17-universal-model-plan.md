# Plan: the universal model

**Research specification:** [`../specs/2026-12-17-universal-model-research.md`](../specs/2026-12-17-universal-model-research.md). **Tracking:** umbrella issue [#276](https://github.com/danielsimonjr/sciengjs/issues/276).

**Design record:** [`../../analysis/universal-model/decision.md`](../../analysis/universal-model/decision.md). **Challenge register:** [`../../analysis/universal-model/challenge-register.md`](../../analysis/universal-model/challenge-register.md).

## How to read this plan

The work has two research phases and a step for the current code. Then come a signed kill criterion and a core phase. Five steps then test the core before the freeze: P1b, the security gates, the risky slice, the pilot and the go or no-go. Five build phases follow the freeze. Each phase has a tracking issue, a scope and a gate. A phase starts only after the gates of the phases before it pass. P3 and P4 are the one exception: they run in parallel after P2, with the rule of the section "Parallel phases".

The research and the adversarial review can change the scope of each build phase. Then this plan changes in its own commit.

In this plan, "the design file" is the engine design, `../specs/2026-11-01-scieng-engine-design.md`. "The core section" is the section of the model core that the P1 design commit adds to the design file (R4-26).

No build phase starts before the owner accepts the decision record of the research. The owner accepted the record on 2026-12-17. The owner accepted the phase order of round 1 of R1 on 2026-12-17 (question Q12 of the challenge register). The adversarial review R1 stops only after a round with zero critical and zero high findings (owner decision Q13). No fixed number of rounds applies.

## Phases

| Phase | Issue | Scope | Gate |
|---|---|---|---|
| R0 Research | [#269](https://github.com/danielsimonjr/sciengjs/issues/269) | The concept matrix, the survey of the prior art and the decision record. | The owner accepts `docs/analysis/universal-model/decision.md`. Done on 2026-12-17. |
| R1 Adversarial review | [#278](https://github.com/danielsimonjr/sciengjs/issues/278) | Rounds of adversaries attack the design and the plan. After each round, the lead merges the findings into the challenge register and changes the record and the plan. | Each finding is in one theme, and each theme has a decision. The last round has zero critical and zero high findings (Q13). The owner answers the questions that block P1: Q15, Q16, Q22 and Q23. |
| N0 Current code | [#280](https://github.com/danielsimonjr/sciengjs/issues/280) to [#285](https://github.com/danielsimonjr/sciengjs/issues/285), [#287](https://github.com/danielsimonjr/sciengjs/issues/287) to [#289](https://github.com/danielsimonjr/sciengjs/issues/289), and PRs [#290](https://github.com/danielsimonjr/sciengjs/pull/290) and [#291](https://github.com/danielsimonjr/sciengjs/pull/291) | The items of the current code, in the order of the section "Current code and plan tests". The docs tests of the plan and the release guard. | Each item is done before the step that needs it. |
| Kill criterion | Issue to come | The owner signs the kill criterion and its numbers in the file `signatures/kill.md` (Q15, Q22, Q23). See the section "Signatures". | The file is on `main` before the first commit of P1. A docs test fails when the design file holds the core section and `kill.md` is absent. |
| P1 Core | [#270](https://github.com/danielsimonjr/sciengjs/issues/270) | The core in the design file, in its own commit: the version rule, the name rules with the id vectors, the scanner, the limits table, the threat model, inline arrays with units, axes and tables, loss records, the rules of levels and of use, and the container byte specification with its test vectors. `core:use` with its validator and its expander. The registry `LIMITS` and the field `limit` of `RenderError`. The definition files of the base vocabularies `doc`, `graph`, `chart`, `draw`, `geom` and `unit`. The conformance corpus, and the keywords of the generated schemas in `test/support/json-schema.ts`. | See the section "Gates". The core manifest has a snapshot that P1b counts against. |
| P1b Second fit check | Issue to come | The internal model of each type of `INPUT_TYPES` maps into the P1 core of `src/`, as a CI test in `test/model/fit2/`. The domain vocabularies of P1b stay in `test/model/fit2/`. The prototype of `trials/` takes no part. | One case for each entry of `INPUT_TYPES` other than `model` and `scng`. Each mapping uses only manifest fields and defined vocabulary words. Zero `BEND:` notes, no branch for one type in the validator, and an opaque share under its budget. The no-cheat walk runs on the internal model of each type and fails on each leaf with no place and no loss record (R4-20). The loss budget applies from P1b. The fit2 test fails on a domain prop whose values are ids of the document (R4-01). The fit2 report lists each core entry that P1b uses. The lead reports the breaks of the core and of the base vocabularies, and the size ratios. The manifest gets a second snapshot, which the slice counts against. |
| Security gates | Issue to come | The route table `test/model/routes.ts`, the hostile corpus and the tests of limit parity, no network, no script and the output sanitiser. At the step, the table holds the validator route. #284, #285, #288 and item N15 are done, and PR #290 is merged. | Each security test reads the route table and passes on the hostile corpus. See the section "Gates". |
| Risky slice | Issue to come | One producer for each risky area: (1) `dot` in and out, with a DOT tokenizer and its mutant list; (2) a Markdown document with a `dot` fence; (3) a small FITS image in the container; (4) `gpx` with loss records for its known drops; (5) a graph lowered to a `draw` level with `from`, rendered to SVG; (6) `blocks.dxf` with `core:use`, through the generic expander. Each part adds its route and its hostile cases to the route table. The model input is a test route only. The domain words of each producer go into a domain vocabulary of `src/` at 0.y, such as `dxf` (R4-02). A recorder logs each used core kind and core field into `test/model/slice-used.json` (R4-03). The `gpx` part of #281, item N19, steps 2 to 4 of #287 and #289 are done before the slice. | See "Slice equivalence" in the section "Gates". The opaque budget, the loss budget, source coverage and the security tests of its route for each part. The lead counts the breaks against the P1b snapshot, up to the end snapshot of the slice. The end snapshot comes before the reservations of the freeze. |
| Pilot | Issue to come | Model hosts write documents from plain prompts, with the design of the section "The pilot". The writer guide and the contract review of `scieng-mcp` (Q7) come before the pilot commit. | A CI test scores the committed outputs again, offline, and gives the recorded numbers. |
| Go or no-go | Issue to come | The owner decides from the committed numbers. | The owner signs `signatures/go.md` with "go" or "no-go". See the kill criterion below. |
| Core freeze | Issue to come | The core and the container go to 1.0. The base vocabularies and the domain vocabularies of the slice stay at 0.y (R4-02). Each core kind and core field that `test/model/slice-used.json` does not list becomes a reserved name, and its code path turns off (decision record section 9, R4-03). The freeze issue lists these entries. In the freeze commit, each good conformance file with a reserved entry becomes a bad file, and the fit2 test retires with its last result committed. | The owner signs `signatures/freeze.md`. The freeze test of the section "Gates" runs in CI, and CI passes on the freeze commit. |
| P2 Structure schemas | [#271](https://github.com/danielsimonjr/sciengjs/issues/271) | The vocabularies of graphs, trees, records, molecules, solids, maps and drawings, with the `data` base vocabulary. The readers of the schemas `graph`, `sequence`, `tree`, `records`, `molecule`, `decision`, `solid`, `map` and `drawing` write the model, DXF with `core:use` and SysML with typing references included (R4-07). The types `smiles`, `mol` and `bpmn` write the model too. One projection module for each schema makes the schema as a view of the model. P2 adds each reserved entry that its readers need as a minor version, for example the end field `path` for SysML. #281 is done before P2. | The lossless return passes with byte equality for each of these schemas. The projection test passes. Source coverage passes. Each reader warning has a loss record. The import-graph test passes. `graph`, `draw` and `geom` go to 1.0 (R4-02). |
| P3 Arrays and time | [#272](https://github.com/danielsimonjr/sciengjs/issues/272) | FITS image values and CDF variables in the container. The complex data types, the three forms of time coordinates, and the rows of the unit table that the readers of P3 need. The type `wavedrom` writes the model. The schemas `plot`, `waveform`, `fits` and `cdf` become views. The FITS cards BSCALE, BZERO and BLANK get one place next to `scale`, `offset` and the mask (R4-09). | As P2. A large array stays out of the JSON text. The array-order test passes for FITS and CDF. Source coverage uses byte ranges for the binary types. `chart` and `unit` go to 1.0 (R4-02). |
| P4 Documents | [#273](https://github.com/danielsimonjr/sciengjs/issues/273) | The vocabulary of documents. The types `markdown`, `ipynb` and `html`, and `math` and `mathml` as a formula tree with its TeX text (R4-21). Embedded documents as nested scopes, with ranges into the text of the parent embed. | As P2. Each type of the phase has a model output. The embed tests pass, the `maxEmbeds` test included. `doc` goes to 1.0 (R4-02). |
| P5 The model as an input | [#274](https://github.com/danielsimonjr/sciengjs/issues/274) | `model` and `scng` join `INPUT_TYPES` and `capabilities()`. The existing stages render a model to each output format that its content permits. | Limit parity, SVG equivalence, the no-network test and the no-script test for each type that has a model output at P5. |
| P6 Geometry and lowering | [#275](https://github.com/danielsimonjr/sciengjs/issues/275) | Meshes as arrays in the container for `step`, `iges`, `brep`, `stl`, `glb`, `obj`, `3mf`, `usda` and `usdz` (R4-21), the ragged layout, the drawing level of each type, `core:use` for the instancing of glTF and 3MF, and `tikz` at the drawing level. The 13 schemas stay as views (Q2). | Each entry of `INPUT_TYPES` has a model output. The four tests of the P5 gate pass for each type that P6 adds. The opaque share of each type stays under its budget. A writer that flattens uses keeps the budget of its target stage. |

## Gates

These gates apply from the phase that each one names. A gate that applies from one phase applies to each later phase too.

- **P1 core gates.** Unit tests and a mutant list for the model reader and the scanner. One bad-corpus file for each pair of rule id and name slot. A seeded fuzz harness with zero `E_INTERNAL`. Its dictionary holds `__proto__`, `constructor`, `prototype`, `toString` and `hasOwnProperty`. The harness has depth and width amplifiers. CI runs a small seed count on each pull request and a large count each week.
- **Id vectors (P1).** The id vectors of the decision record (section 3) are a test. DOT and GraphML sources with the names `constructor`, `prototype`, `__proto__`, `New York` and the empty name return through the model to byte-equal `json`.
- **Container vectors (P1).** Each good vector of `test/corpus/model/container/` reads, and each bad vector gives its named error. Each choice of the byte table has one bad vector, the open choices of R4-08 included.
- **Float32 texts (P1).** A test compares the float32 texts of 10^6 random values on Node and on Bun. The six values of the decision record (section 5) are vectors of the test (R4-25).
- **Memory of a model render (P1).** A test runs a model render in a child process with `maxMemoryMb` 16, 20, 24, 512, 514 and 2048. The process exits with 0 each time. The result is a render or `E_LIMIT`, never the end of the process. At P1, the render is the validator route of a container. From the slice, the slice routes run too, `fits` to `scng` included (R4-11). A table test checks the derived heap limit for each `maxMemoryMb` from 16 to 2048.
- **Deep documents (P1).** One test sets `maxModelDepth` to its maximum and nests embeds to `maxEmbedDepth`. A second document nests an unknown field to exactly the JSON depth bound of 32,768 (R4-11). The test runs the validator, the digest, the text writer, `equal`, the model writer and each view. Each runs in a worker and on the main thread. A full `render` also runs through the worker protocol. Each run gives a result or `E_LIMIT`, never a throw. A mutant with a recursive walk fails the test on each runtime.
- **Digest cost (P1).** A test computes the digest of a scope with one `float32` array of `maxArrayBytes` at the defaults (512 MiB) and one lowered level. The digest ends in under 5 s, well inside the default `timeoutMs` of 60 s (R4-04). An inline array, a chunked array and a repacked container give one digest.
- **Runtimes (P1).** The float32 test, the deep test, the digest test and the memory test run under `bun test` and in `test:node` (R4-11). CI thus runs them on Bun, Node 22 and Node 24.
- **Conformance (P1).** The corpus `test/corpus/model/{good,bad}` holds the good and bad documents of the core. A test validates each file with the generated JSON Schema and with the engine validator. The two agree on each file, except the listed engine checks.
- **The fit check as a CI test (P1).** The 177-sample round trip of the fit check moves into `test/` and maps into the P1 core of `src/` (#280). A change to a schema or to a `json` backend updates the model mapping in the same pull request. An import scan fails when a file of `test/` imports `trials/`. After P2, the projection test replaces these mappings.
- **Limit registry (P1).** The type of `RenderError` requires a limit id with the code `E_LIMIT`, and each helper that throws `E_LIMIT` takes one. The typecheck thus fails on a site with no id. A site that is not moved yet passes the id `unregistered`, which is not in `LIMITS` (R4-23). A committed list holds those sites, and a scan fails on an `unregistered` site that the list does not hold. Each phase moves the stages that it touches to one limit function and to registered ids. The list only shrinks. At the P5 gate, the list is empty.
- **Limit parity (from the security gates).** The test iterates `LIMITS` and the route table. Take each id whose stage has a model route. A native source and a model document over the limit give the same `code` and the same `limit` id. The field `limit` arrives through the worker. A pair can have two ids when the design says so, for example `maxSourceBytes` of a source and `maxModelBytes` of a model. The test lists each such pair. The heap of `maxMemoryMb` is not a parity row, because it differs by design.
- **No network and no script (from the security gates).** A test model has a URL to `127.0.0.1:9` in each string prop, open slot, style text and `svg:style` text. The model renders to each format of each route of the route table with `allowNetwork: none`. The network test records no request. A model with active content of each media type of the decision record (section 11) renders with no script run. A test fails when a route of the table has no hostile case for one of its formats. A source scan fails when `src/` has a model entry that is not in the table. A model entry is an exported function of `src/` that reads or writes the model (R4-26). An `md` case renders the `md` output of a hostile `doc` model with a Markdown renderer that has no URL filter. The result holds no link outside the `url` list and no raw HTML (R4-12).
- **Sanitiser and escaping (from the security gates).** Each SVG of a model writer passes `sanitizeSvg`. For each SVG of the hostile corpus, an XML parser and an HTML parser read the output of the sanitiser the same (PR #290). The sanitiser meets its time, nesting and element limits. A model with hostile keys renders to escaped output (#284).
- **Slice equivalence (from the slice).** Parts 1, 4, 5 and 6: `render(T to svg)` equals `render(T to model to svg)` after the SVG normaliser of the corpus. Part 2: `render(markdown to html)` equals `render(markdown to model to html)`. Also, a model with the fence text removed renders the fence from its subtree, and that fence SVG equals the native fence SVG. Part 3: the PNG bytes of `render(fits to png)` and `render(fits to scng to png)` are equal on the test route. Part 3 uses BITPIX 16 with BZERO and BITPIX −32, and one container that starts at an odd `byteOffset`. The bad corpus of the chunk checks passes too. Each part has a forcing case that the native route cannot pass (R4-10):
  - Part 3 also renders with a fixed `min` and `max` in physical units. A generic read of the container gives the physical values of each file: a blank, then 2000 to 22000, for `bitpix16.fits`.
  - Part 5 also renders a model with one hand-edited coordinate in its drawing level, and the SVG shows the edit. Part 5 also checks each `from` link against a fixed table.
  - Part 6 checks that the model holds at least one `core:use`. The instance count of the generic expander equals the DXF count.
- **SVG equivalence (from P5).** `render(T to svg)` equals `render(T to model to svg)` after the SVG normaliser. The gate covers each type with an `svg` pair that has a model output.
- **Opaque budget (from the slice).** A no-cheat walk compares the model with the internal model of the reader. The P1 design commit defines the walk. The lead default budget is 5 % of the source bytes. A type with an opaque source by design, such as the TeX text of `tikz`, states its own budget. The text of an embed counts as opaque, except an embed that the input source holds itself. A root embed gives `E_INPUT`.
- **Loss budget (from the slice).** The bytes that loss records cover are at most 5 % of the corpus source bytes of each type. A type can state its own budget with a reason.
- **Source coverage (from the slice).** The reader reports byte ranges for each corpus source. A range maps to a typed model place, to opaque content, to a loss record, or to syntax of the format. The opaque budget bounds the opaque bytes. A byte in no range fails the gate. The same rule covers text and binary formats. A type with a parser of a third party needs a tokenizer of its own, or an opaque budget with a reason. Its phase issue states the choice. Such types are `dot`, `step`, `iges`, `brep`, `math`, `mathml` and `tikz`.
- **Projection test (P2).** Each corpus source and each content-changing option give `json` bytes equal to the expected file. A closed option takes each value. A number or text option takes its bounds and one middle value. Each output passes `validate` and `undeclaredFields`. The 13 TypeScript view types and their schema files agree, through generation or a test.
- **Import graph (P2).** No projection module imports a reader or a parser. After P2, no reader imports `structure/types`. Only the 13 projection modules import it.
- **Freeze test (core freeze).** CI generates `test/model/core-manifest.json` from the exports of `src/`. See the section "The core manifest". A docs test compares the reserved list of the freeze issue with the core kinds and fields that `test/model/slice-used.json` does not list (R4-03). With a fixture file that has no `core:use`, the docs test fails while the freeze list keeps `core:use` in 1.0.
- **Each phase issue** gives a file count, an estimate of the mutant rebase and an audit task for no silent loss (R2). The issue also counts the artifacts that one additive change touches. Each step before the go also gives an estimate of its lines, and the work that a no-go removes.

## The core manifest

The manifest is the frozen contract of the core. CI generates it from `src/`, so it cannot drift from the code. The manifest holds:

- the core fields and their types, the core kinds and the closed lists of the core, each value as its own entry;
- the version that added each entry, `since`, and the feature names of `mustUnderstand`;
- the rule ids and their error codes, and the loss codes of the core;
- the name grammar, the canonical number texts and the reserved names;
- the container constants: the signature, the header layout, the alignment of 64, the u64 lengths, the flags and `maxChunks`;
- the format names, the MIME types and the limit keys with their defaults;
- the named core rules, each with a committed vector file. The rules are the id function, the expansion order of `core:use` and the digest input;
- in a second part, the entries of the base vocabularies `doc`, `graph`, `chart`, `draw`, `geom` and `unit`. Each kind, each prop and each value of a closed list is one entry.

The manifest has these rules. Each rule is mechanical, so two people count the same breaks (R4-01):

- A core change is an add or a remove of an entry. A change of the name, the type or the value of an entry is a core change too. A changed code of a rule id is a core change too. A rename counts once when the entry carries `renamedFrom`.
- A change of a named core rule is a core change. Each changed or removed vector of its vector file counts as one change. A changed expected output of a conformance file counts as one change. The output is the render hash of a good file, or the rule id of a bad file.
- A break is each core change other than an add. An add is a new entry, a new vector or a new conformance file. A new value of a closed list is an add. A changed default of a limit with a key in the limits table is an add too, before and after the freeze.
- The kill criterion counts breaks and reports adds. The second part of the manifest counts in its own row.
- A domain kind of P1b that uses a core form counts 0, such as a `chem:bond` with core `ends`. The fit2 test fails on a domain prop whose values are ids of the document. Such a prop hides a core relation or a core reference.
- Before the freeze, the manifest records the core changes. P1b counts its changes against the P1 snapshot, and the slice counts against the P1b snapshot.
- After the freeze, CI fails on each break of the first part. From the gate at which a base vocabulary goes to 1.0, CI also fails on each break of its entries.
- An add needs a raised core minor version and a change fragment. The add also needs a name from section 18 of the decision record, or a design commit. A design commit for a new field states that an older reader can ignore the field (R3-09).
- Each core version has one committed manifest file, `test/model/manifests/<version>.json`.
- `test/model/manifests/SHA256SUMS` holds one line for each committed snapshot and manifest file (R4-19). A test fails when a file differs from its line. A CI job with the full history fails when a committed line changes or goes away.
- The render hash of a conformance file is the SHA-256 of the JCS text of the document after the read (R4-26). The conformance corpus of version 1.0 stays green. Each good file stays valid with the same render hash. Each bad file gives the same rule id.
- A test pull request that changes the alignment constant fails. A test pull request that adds `ragged` with `offsets` in core 1.1 passes. A fixture that changes one id vector counts 1, and a fixture that adds a value of `dtype` counts 0.

## Parallel phases

P3 and P4 run in parallel after P2. Both can need a core addition. The rule:

1. A core addition lands first as its own pull request on `main`.
2. That pull request raises the core minor version and adds the manifest file of the new version.
3. The other branch then rebases on `main`.
4. The core version of the manifest must rise strictly.

A second pull request with the same core version adds the same manifest file, so git gives a conflict. The test reads files, not the git history. The design file, `src/types.ts`, `src/pairs.ts` and the reports of `bun run docs:map` change only in a pull request that is rebased on `main`.

## Signatures

Each act of the owner is a file in `docs/analysis/universal-model/signatures/`: `kill.md`, `go.md` and `freeze.md` (Q22).

- Each file has a fixed form: the act, the numbers, the date and the commit of the plan. `go.md` also names the SHA-256 of the P1 snapshot, the P1b snapshot and the end snapshot of the slice.
- The lead acts on GitHub with the account of the owner, so a CODEOWNERS review of the owner cannot prove a signature (R4-19). The control of Q23 proves each signature file, and the lead never merges such a pull request.
- The lead default of Q23: a ruleset on `main` requires a pull request and the checks of `ci.yml`. Before P1, the owner chooses one of two controls. The first is a required review from a second account. The second is a tag that the owner signs with a key that only the owner holds.
- The tests read the files, not the git history. The test job of CI checks out at depth 1.
- The kill test runs from P1b on. The test fails when a stop row of the kill criterion has fired, so the gate of each later step fails too. The test also fails when `go.md` says "go" and a stop row has fired.

## The pilot

The pilot measures whether model hosts can write the text form. The design:

- The lead runs the pilot outside the engine, as a manual step. The engine gets no network code and no MCP code.
- Before the run, a commit holds the prompts, the vocabularies, the model-host ids, the temperature, the scoring rules and the checklist of each prompt. The prompts are `.json` files. The commit names the arm of the kill and holds each of the 50 prompts of each arm (R4-18).
- The run uses a raw API of each host with no tools and no repository. The lead runs one time and commits each attempt with its request id and its time.
- The vocabularies are `graph`, `chart`, `draw`, `doc` and the core table and array forms. Each has a definition file in `src/` from P1.
- Two arms. The first arm gives the host the writer guide and no schema. The second arm gives the host the guide and the generated JSON Schema. Constrained decoding, where a host has it, is a third arm. The arm of the kill exists on both hosts.
- Two model hosts (Q7). Each arm has 50 distinct prompts, and each prompt goes to both hosts. Each arm thus has 100 documents, 50 for each host.
- A valid document on the first try gives no error, no warning of an unknown vocabulary and no warning of an unknown field. The document also meets the checklist of its prompt: the expected kinds and counts.
- The repair rate is the share of documents that are valid after at most two repairs from the validator messages.
- The raw outputs go into `docs/analysis/universal-model/pilot/`. A CI test scores them again, offline. The test checks that the count of first tries equals hosts times arms times prompts. The test also checks that each failed first try has at most two repairs.
- The re-score test pins the core version and the vocabulary versions of the pilot commit. A later change of one of these versions retires the test, and its last result stays committed.
- The kill criterion uses the arm that the tool contract of the Q7 review gives. With no such decision, the kill uses the first arm.

## The kill criterion

The owner signs the criterion and its numbers in `signatures/kill.md` before P1 starts. The work stops in each of these cases:

| Measure | Stop when | Reason |
|---|---|---|
| Breaks of the core that P1b needs | More than 5, against the P1 snapshot | P1b maps all types. More breaks show that the P1 core does not hold the internal models. The section "The core manifest" defines a break of an entry, of a named core rule and of a conformance file. |
| Breaks of the core that the risky slice needs | More than 3, against the P1b snapshot, up to the end snapshot of the slice | The slice tries each risky area. The changes of P1b do not count here. The end snapshot comes before the reservations of the freeze. |
| Breaks of the base vocabularies that P1b and the slice need | More than 10, against the P1 snapshot | The second part of the manifest (R4-01). Many breaks of the base words show that the shared vocabularies of the core do not hold the types. |
| First-try validity of the pilot arm of the kill | Fewer than 70 of 100 valid, or one host with fewer than 32 of its 50 | One stage of 50 prompts goes to both hosts (R4-18). The lower bound of the 95 % Wilson interval at 70 of 100 is 60.4 %. The floor for each host stops a weak host. |
| Size of the model at scale | More than 3 input types with a ratio over 16 | The ratio is the growth of the model text over the growth of the source, from a generated source of about 100 KiB to one of about 1 MiB. The model uses the P1 core through the mappings of P1b, with each position that the reader has, as the engine writes it. The 177 samples are 19 bytes to about 3 KB, so their ratio measures the header. |

A test computes each number from committed data and prints it. The numbers are lead defaults (questions Q3 and Q15). The owner can change them only in the signed file before P1.

- The go probability of the pilot row is 0.023, 0.162, 0.525, 0.879 and 0.991 at a true rate of 60, 65, 70, 75 and 80 %. With one host at 50 % and the other at 95 %, the go probability is 0.03.
- `kill.md` names a committed generator for each type before P1 (R4-17). The generator repeats the content of the largest corpus file of the type, with new names, up to the size.
- The stage limits of some types refuse a source of 100 KiB, such as `smiles`, `mol`, `math`, `newick` and `wavedrom`. Such a type prints "capped" and its ratio at the largest accepted source. The kill test prints a ratio or "capped" for each entry of `INPUT_TYPES`.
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
| The experimental label of `json` and `./schemas/*` | [#283](https://github.com/danielsimonjr/sciengjs/issues/283) | Done: PR [#291](https://github.com/danielsimonjr/sciengjs/pull/291) is merged. Release 1.3.0 is to ship the label. |

The plan-level tests have these phases:

| Test | Phase |
|---|---|
| Each file of `src/structure/schemas/` is in exactly one phase gate. Each change 1 to 13 maps to a phase. Each roadmap gate cell is a link to this plan. Each open item N of the register is in a row of this plan, with its issue or "Issue to come" (R4-21). | N0 |
| Each entry of `INPUT_TYPES` is in exactly one phase scope. The test matches whole type names. | N0 |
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

- PR #291 marks the `json` output and the `./schemas/*` exports as experimental in the README (question Q1, #283). Release 1.3.0 is not published yet. The plan is that it ships them as experimental, and its change log marks them so.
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

Round 4 had five adversaries. Each checked the earlier themes of its area and attacked the text of round 3:

| Adversary | Role | Findings | High |
|---|---|---|---|
| Plan and gates | Checks that each gate and each number of the plan can be measured. | 12 | 1 |
| Consistency | Reads the design line by line for contradictions and two readings. | 15 | 1 |
| Security | Attacks the design as a hostile input, with proof scripts. | 13 | 1 |
| Implementer | Builds the core algorithms from the design text alone, on Node and on Bun. | 14 | 0 |
| Coverage and future | Writes eight real documents in the new form and tests later formats. | 11 | 0 |

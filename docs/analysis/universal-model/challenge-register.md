# Challenge register: phase R1, rounds 1 and 2

**Status:** final for rounds 1 and 2 of phase R1, issue [#278](https://github.com/danielsimonjr/sciengjs/issues/278). The lead made each decision on 2026-12-17. The owner decided questions Q1, Q2 and Q11 to Q13 on 2026-12-17. The other questions have a lead default, and the owner can change each default at the review. The review stops only after a round with zero critical and zero high findings (owner decision Q13). Round 2 had 24 high findings, so round 3 attacks the text of round 2.

**Targets:** the design record [`decision.md`](decision.md), the plan [`../../superpowers/plans/2026-12-17-universal-model-plan.md`](../../superpowers/plans/2026-12-17-universal-model-plan.md) and the project rules in `AGENTS.md`.

**Result:** the design record and the plan now hold each mitigation of this register. The record is one text again. The 13 changes of the fit check and the mitigations of rounds 1 and 2 are in its normal sections. Part 1 (sections 0 to 6) is round 1. Part 2 (sections 7 to 13) is round 2.

## Part 1: round 1

## Method

Five adversaries attacked the accepted design and the plan in parallel. Each adversary had the same brief: break the design and give a concrete attack or failure for each finding. Each adversary marked each fact that it did not check. The adversaries could not edit the repository. Some adversaries ran proof scripts against the prototype of the fit check (`trials/t7-universal-fit/`).

| Adversary | Prefix | Role | Findings |
|---|---|---|---|
| Hacker | H | Attacks the model as a hostile input, with proof scripts. | 25 |
| Challenger | C | Challenges the specification: contradictions, gaps and two readings of one rule. | 24 |
| Futurist | F | Tests the design against the formats and the users of the next 5 to 10 years. | 19 |
| Coverage | V | Writes real corpus sources in the core form and finds the input types that do not fit. | 20 |
| Plan | P | Challenges the phase order, the gates, the release and the migration. | 21 |
| **Total** | | | **109** |

The lead merged the 109 findings into 32 themes. One theme is one root problem. Then the lead gave each theme a decision, a mitigation, a phase and a test. The lead wrote each mitigation into the design record or into the plan.

## 0. How to read this register

- One theme is one root problem. Each finding ID is in exactly one theme. Section 6 proves the coverage.
- Severity is the highest severity of the members, unless the theme row gives a reason for a downgrade.
- "Reviewers" is the number of the five reviewers that found the theme on their own.
- Evidence is "proven" when a reviewer ran a probe or a script that showed the failure. Otherwise the evidence is "argued". "Argued (code-cited)" means that a reviewer cited the source lines but ran nothing.
- The decision is one of mitigate, accept the risk, or reject. No theme is rejected. One theme (R1-27) is an accepted risk with reserved names.
- The phase is P1 to P6, "plan" (a change to the plan only) or "now" (work on the current code, before P1). P1b, the slice, the pilot and the freeze are the new steps of the plan.
- A round-2 theme can replace a rule of a round-1 theme. The line "Round 2" of the round-1 theme then names the rule and the round-2 theme. The design record holds the current text.
- The status tells where the mitigation is now. "Mitigated in the design (round 1)" means that `decision.md` holds the rules. "Mitigated in the plan (round 1)" means that the plan holds the step or the gate. The build phase writes the code and the test.
- Each mitigation obeys the project rules. The rules are: no new runtime dependency, no network request without `allowNetwork`, no MCP code in the engine, erasable TypeScript only, no `Bun.*` in `src/`. A design change goes into the design file in its own commit.

### Common rules for all mitigations

The register uses these rules in many themes. The design record states them once, in its section on validation and limits. The P1 design commit copies them into the design file.

- G1. The model reader is a reader of hostile input. The rules of the engine design for other readers apply to the model reader too.
- G2. Every walk over a model document is iterative. No walk uses the call stack in proportion to the depth (engine design line 2910).
- G3. The validator is a total function. A hostile document gives `E_INPUT`, `E_LIMIT` or `E_UNSUPPORTED`. The tests require zero `E_INTERNAL` results on the fuzz and the bad corpus.
- G4. A field that an input document carries, but that the engine normally makes, is untrusted. The engine computes the field again, or checks it, or ignores it.
- G5. Each limit has a configuration key, a default number and a test at the limit and at the limit plus one.

### Severity summary

| Severity | Themes |
|---|---|
| critical | 7 |
| high | 20 |
| medium | 5 |
| low | 0 |
| Total | 32 |

## 1. Theme index

| Theme | Title | Severity | Reviewers | Evidence | Decision | Phase | Members | Status |
|---|---|---|---|---|---|---|---|---|
| R1-01 | The version model is closed-world | critical | 4 | proven | mitigate | P1 | C-01, F-02, P-18, H-21, C-13 | Open in round 2; mitigated (round 2) |
| R1-02 | Name lookups reach the JS prototype chain | critical | 3 | proven | mitigate | P1 | H-02, C-03, V-10 | Closed in round 2 |
| R1-03 | The model reader has no limits, no iterative walk and no fuzzing | critical | 3 | proven | mitigate | P1 | H-03, C-19, H-15, P-01, P-15 | Partly closed in round 2; mitigated (round 2) |
| R1-04 | Definition and use: no expansion budget and no use semantics | critical | 2 | proven | mitigate | P1 (rules), P6 (DXF) | H-01, V-01, V-12 | Partly closed in round 2; mitigated (round 2) |
| R1-05 | The model as an input skips the stage limits of the readers | critical | 1 | proven | mitigate | P1 (rules), P5 (parity) | H-04, H-09 | Partly closed in round 2; mitigated (round 2) |
| R1-06 | Content with effects: script and URLs in opaque or model content | critical | 2 | argued | mitigate | P1 (rules), P5 (tests) | H-05, V-17, H-22 | Partly closed in round 2; mitigated (round 2) |
| R1-07 | Embedded documents: scope, header and dispatch | high | 3 | proven | mitigate | P1 (rules), P4, P5 | C-17, F-19, V-07, V-08 | Partly closed in round 2; mitigated (round 2) |
| R1-08 | The request part: direction and completeness | high | 3 | argued (code-cited) | mitigate | P1 (rules), now (json pairs) | H-06, C-05, V-16 | Partly closed in round 2; mitigated (round 2) |
| R1-09 | Duplicate JSON keys and two places for one fact | high | 2 | proven | mitigate | P1 | C-04, H-07 | Partly closed in round 2; mitigated (round 2) |
| R1-10 | Writer-supplied engine data is trusted on input | high | 2 | proven | mitigate | P1 (rules), P5 | H-08, C-11, H-19, H-25 | Partly closed in round 2; mitigated (round 2) |
| R1-11 | Number texts, canonical form and equality are undefined | high | 4 | proven | mitigate | P1 | H-10, C-09, C-10, F-18, P-19 | Partly closed in round 2; mitigated (round 2) |
| R1-12 | Names have no grammar: Unicode tricks and unescaped keys | medium | 1 | proven | mitigate | P1 | H-18, H-20, H-24 | Partly closed in round 2; mitigated (round 2) |
| R1-13 | Identity: key uniqueness, stable ids | medium | 3 | proven | mitigate | P1, P2 | H-17, C-16, F-09 | Partly closed in round 2; mitigated (round 2), one accepted risk |
| R1-14 | References: target kinds, cardinality, order | high | 3 | proven | mitigate | P1 | H-16, C-12, V-15 | Partly closed in round 2; mitigated (round 2) |
| R1-15 | Levels contradict themselves | high | 2 | proven | mitigate | P1 (rules), P6 | C-07, V-02, V-03, V-04, V-13, V-14 | Partly closed in round 2; mitigated (round 2) |
| R1-16 | The loss record form does not fit real warnings | high | 3 | proven | mitigate | P1 (form), P2 to P6 (migration) | V-06, C-18, P-13 | Closed in round 2 |
| R1-17 | Readers drop content silently today | high | 1 | proven | mitigate | now, P2 to P6 | V-05, V-20 | Partly closed in round 2; mitigated (round 2) |
| R1-18 | Vocabulary identity and the definition language | high | 3 | argued (code-cited) | mitigate (identity, language); defer (embedded definitions) | P1 | F-01, F-16, C-20, F-15, H-23 | Partly closed in round 2; mitigated (round 2) |
| R1-19 | Units and time scales | high | 4 | proven | mitigate | P1 (rules), P3 | C-06, F-11, P-14, V-11, C-15, F-12 | Partly closed in round 2; mitigated (round 2) |
| R1-20 | Array value order, fill and mask | critical | 1 | argued (order); proven (fill and mask) | mitigate | P1 | C-02, C-23 | Partly closed in round 2; mitigated (round 2) |
| R1-21 | Axis scope accepts typos and shadowing | medium | 1 | proven | mitigate | P1, P3 | C-14, C-24 | Closed in round 2 |
| R1-22 | The array type system is closed: dtypes and layouts | high | 1 | argued (code-cited) | mitigate (reserve now) | P1 (reserve), P3, P6 | F-04, F-03 | Closed in round 2 |
| R1-23 | The container byte format is not specified | high | 3 | proven | mitigate | P1 | H-11, H-12, H-13, H-14, V-19, F-05, F-13, F-14 | Partly closed in round 2; mitigated (round 2) |
| R1-24 | API delivery of the model and the container | high | 2 | argued (code-cited) | mitigate | P1 | P-07, P-08, V-09 | Partly closed in round 2; mitigated (round 2) |
| R1-25 | Text size and scale for model hosts | high | 2 | proven | mitigate | P1 (budget), P2 (slice) | F-06, F-07, P-17 | Partly closed in round 2; mitigated (round 2) |
| R1-26 | Positions have no unit and no binary form | medium | 3 | argued | mitigate | P1, P4 | C-22, F-10, V-18 | Closed in round 2 |
| R1-27 | No concepts for variants and sampled values | medium (from high) | 1 | argued (code-cited) | accept risk now; reserve names | P1 (reserve), P6 | F-08 | Partly closed in round 2; mitigated (round 2) |
| R1-28 | The plan order does not match the accepted changes | high | 2 | argued (code-cited) | mitigate | plan | C-08, P-04, P-21, P-12, P-20 | Partly closed in round 2; mitigated (round 2) |
| R1-29 | The core freezes before the untested areas | high | 1 | argued | mitigate | plan | P-02, P-16 | Partly closed in round 2; mitigated (round 2) |
| R1-30 | The gates measure the wrong thing, and the fit check drifts | high | 2 | proven | mitigate | plan, now | P-05, C-21, P-06 | Partly closed in round 2; mitigated (round 2) |
| R1-31 | No pilot with model hosts and no kill criterion | high | 1 | argued | mitigate | plan | P-10, P-11 | Partly closed in round 2; mitigated (round 2) |
| R1-32 | Migration: semver, release and dual upkeep | high | 2 | proven | mitigate | now, plan | P-03, F-17, P-09 | Partly closed in round 2; mitigated (round 2) |

## 2. Themes in detail

Each theme gives its members, its evidence, the failure, the decision with its reason, the mitigation rules, the phase and the test. Where two adversaries proposed two fixes, the "Conflict" line gives the choice and the reason.

### R1-01 The version model is closed-world

- Status: mitigated in the design (round 1).
- Round 2: open (consistency); partly closed (security, coverage-future); closed (plan-gates). R2-01 replaces rules 2, 3 and 9 and the test with the reader table of section 9 of the design record.
- Members: C-01 (critical), F-02 (high), P-18 (medium), H-21 (medium), C-13 (medium).
- Reviewers: 4 (challenger, futurist, plan, hacker). Evidence: proven. `held.ts` shows that an extra node field is refused and that core 0.2 is refused. Probe P9 shows that an optional `dot@2` is refused, against decision.md line 70.
- Failure: The core refuses each unknown field, and a vocabulary version is one integer. So each additive change is a new major version, and each old reader refuses each new document. Seven of the 13 accepted changes are additive. A writer can also dodge the refusal of an unknown major version: the writer lists `graph@2` as optional, and the content becomes opaque.
- Decision: mitigate. The version rule is the most expensive decision to change after the first stored document.
- Conflict: C-01 accepts unknown fields in place when the minor version is higher. F-02 adds one extension slot for unknown fields. The lead picks C-01. Reason: a slot gives two places for one field after the reader upgrades. The strict check stays for documents of the reader's own minor version, so typos still fail.
- Mitigation rules:
  1. The core and each vocabulary have a version `MAJOR.MINOR`. A minor version adds only optional items.
  2. The header gives, for the core and for each vocabulary, the version that the writer used and a `minVersion`. A writer computes `minVersion` as the lowest version that holds every word of the document.
  3. A reader with the same major version reads a document with a higher minor version. Unknown optional fields stay in place as opaque data, and the reader gives one warning for each unknown field name. When the document's `minVersion` is higher than the reader's version, the reader refuses with `E_UNSUPPORTED`.
  4. When the document's version equals the reader's version, an unknown field is `E_INPUT`. So the strict check still finds typos.
  5. A document can list features in `mustUnderstand`. A reader refuses a document with an unknown `mustUnderstand` feature, and the message names the feature.
  6. A known vocabulary name with an unknown major version gives `E_UNSUPPORTED`, also when the document marks the vocabulary as optional.
  7. An unknown vocabulary name that is optional stays as opaque data. Ids inside an opaque subtree go into the id set, and references to them resolve. Known kinds inside an opaque subtree are not interpreted. The size, depth and count limits of R1-03 apply to opaque subtrees. An opaque element is never rendered. The reader gives one loss record for each unknown vocabulary.
  8. The P1 design commit amends the ignore rule of the engine design (lines 409 to 415) for the model.
  9. Reserved forward fields use rule 5. A v1 reader refuses each reserved field with an error that names it (owner decision Q11).
- Phase: P1.
- Test: A 0.1 reader reads a 0.2 document with `minVersion` 0.1 and one new optional field: one warning, no error. The same document with `minVersion` 0.2 gives `E_UNSUPPORTED`. A document at version 0.1 with an unknown field gives `E_INPUT`. `graph@2` as optional gives `E_UNSUPPORTED`. An unknown optional vocabulary with a known `graph:node` inside: the edge to the node resolves, and one warning results. 10^6 nested unknown elements give `E_LIMIT`.

### R1-02 Name lookups reach the JS prototype chain

- Status: mitigated in the design (round 1).
- Round 2: closed (security, consistency, coverage-future). Rule 4 also covers the axis name.
- Members: H-02 (critical), C-03 (high), V-10 (high).
- Reviewers: 3 (hacker, challenger, coverage). Evidence: proven (`poc1.ts`, `poc2.ts`, probes P1a to P1c, `hostile.ts`).
- Failure: The definitions are plain JS objects, and a lookup by a document name reaches `Object.prototype`. A prop named `toString` or `constructor` crashes the validator with a TypeError. The kinds `graph:constructor` and `graph:hasOwnProperty` are accepted as valid kinds. `Object.assign` of a `__proto__` key sets the prototype, so `.directed` reads `true`.
- Decision: mitigate.
- Conflict: H-02 maps an internal exception to `E_INPUT`. C-03 notes that a crash surfaces as `E_INTERNAL`. The lead keeps `E_INTERNAL` for a true defect (G3) and requires zero `E_INTERNAL` in the tests. Reason: `E_INPUT` for an engine defect hides the defect.
- Mitigation rules:
  1. Definitions load into `Map` objects or null-prototype objects.
  2. Each lookup by a name from the document uses `Map.get` or `Object.hasOwn`.
  3. No walk copies a document map with `Object.assign` or a spread into a plain object.
  4. The names `__proto__`, `constructor` and `prototype` are refused with `E_INPUT` in each name slot. The slots are: vocabulary, kind, prop, data key, request key, role, level name, open-slot key and id. This rule is a second line of defence.
  5. `derived` has one exact type (see R1-10).
- Phase: P1.
- Test: A property test puts each name of `Object.getOwnPropertyNames(Object.prototype)` and of `Function.prototype` into each name slot. Each case gives `E_INPUT` or a valid result. No case throws, and no case gives `E_INTERNAL`.

### R1-03 The model reader has no limits, no iterative walk and no fuzzing

- Status: mitigated in the design (round 1).
- Round 2: partly closed (security, consistency, plan-gates). R2-05 and R2-30 replace the limits table and add the scanner counts.
- Members: H-03 (critical), P-01 (critical), C-19 (medium), H-15 (medium), P-15 (medium).
- Reviewers: 3 (hacker, challenger, plan). Evidence: proven. 12,000 nested nodes (420 KB) overflow the stack. Depth 6,000 holds 280 MB RSS. A 255 KB input gives a 150 MB error report (589 times). 16,000 axes with 16,000 siblings take 4.2 s. No fuzz harness exists (`grep -rli fuzz test`).
- Failure: R10 asks for limits, but the design gives no number and no counting rule. The prototype walks recurse. The error report grows without a bound. The validation time is quadratic in the axis scope. No phase asks for fuzzing or for a negative fixture for each rule.
- Decision: mitigate.
- Mitigation rules (the design record gives the full limits table with a reason for each number):

| Limit | Default | Counts |
|---|---|---|
| Model depth | 256 (`MAX_NESTING` of `src/nesting.ts`) | children, levels and embedded documents together, in one counter |
| Elements | 1,000,000 | each node, relation, level node and opaque element |
| Ends for each relation | 1,024 | ends |
| Vocabularies for each document | 64 | header entries |
| Name length | 256 code points | ids, keys, names, open-slot keys |
| Axes in one scope | 1,024 | declared axes on the path to the root |
| Errors in one report | 100, then one record "and K more" | report records |
| Validation time | 10 MiB document in under 2 s on the CI machine | benchmark |

  1. Each walk is iterative with an explicit stack (G2). The validator builds a path string only when it reports an error, from parent links.
  2. The axis scope is a parent-linked lookup with no copy. Validation is O(n log n) in the document size.
  3. P1 writes a threat model and a new row of the Security table into the design file.
  4. P1 adds a seeded fuzz harness with no dependency. The harness mutates good documents. CI runs a small seed count on each PR and a large count each week.
  5. Each validator rule has a rule id. Each rule id has at least one file in `test/corpus/model/bad/`.
- Phase: P1.
- Test: A chain of 100,000 nested nodes (1 MB) gives one `E_LIMIT` in under 50 ms. The test runs on Node 22 and on Bun with the default stack. 10^5 bad props give at most 101 report records. A 10 MB document of each shape (deep, wide, many axes) validates in under 2 s. The fuzz run gives only `RenderError` codes, and no `E_INTERNAL`. A test fails when a rule id has no bad-corpus file.

### R1-04 Definition and use: no expansion budget and no use semantics

- Status: mitigated in the design (round 1).
- Round 2: partly closed (security, coverage-future). R2-16 refines rules 3 to 6: the instance count, the repeat range, the `byUse` value and the `path` through specialization.
- Members: H-01 (critical), V-01 (critical), V-12 (medium).
- Reviewers: 2 (hacker, coverage). Evidence: proven for the semantic gap. The sketch `s1-dxf-blocks.core.json` validates only because the grid and the inheritance go into unchecked `dxf:*` data. The expansion bomb is argued from the design text.
- Failure: A 3 KB document with 40 levels of doubled uses expands to 2^40 copies. `A uses A` never ends. The real `blocks.dxf` needs a grid of copies (MINSERT), layer `0` inheritance and colour BYBLOCK, which "a use with a transform" cannot say. SysML connects name inherited usages through paths of three levels.
- Decision: mitigate.
- Mitigation rules:
  1. The use graph is acyclic. The validator checks the graph with an iterative depth-first search with three colours. A cycle gives `E_INPUT` that names the cycle.
  2. Use depth at most 16 (the DXF limit `MAX_DXF_DEPTH`).
  3. The validator computes the expansion count before any expansion, with saturating products. The count must stay under `maxExpansion`, default 500,000 (the DXF limit). The count includes each copy, element and vertex. An expander checks the same budget while it runs.
  4. A use has an optional core `repeat`: counts and steps for each dimension. The expansion count includes the repeat.
  5. A definition can mark a prop as "from the use" (`byUse`). The core resolves the value from the use at expansion.
  6. An end can have a `path`: a list of ids through `use` relations. The validator resolves the path through the definitions.
  7. Readers that flatten instancing today (glTF, 3MF) keep their limits until they write `use`.
- Phase: P1 (rules 1 to 6), P6 (the DXF and SysML mappings).
- Test: 20 nested uses with fan-out 10 give `E_LIMIT` in under 50 ms with no copy allocated. A self-use and `A uses B uses A` give `E_INPUT`. `blocks.dxf` to the model to a generic expander gives the same shapes as `expandDrawing`, with colours and layers. `ibd-inherited.sysml` with typed usages validates.

### R1-05 The model as an input skips the stage limits of the readers

- Status: mitigated in the design (round 1).
- Round 2: partly closed (security). R2-10, R2-19 and R2-29 move the parity gate before the slice and define parity on the registry `LIMITS`.
- Members: H-04 (critical), H-09 (high).
- Reviewers: 1 (hacker). Evidence: proven. `geom:sphere` with `segments: 1e300` and with `-5` is accepted. `shape [0, 1e308]` and `[2^60, 0, 2^60]` are accepted, because the product is 0. An axis length of 1e300 is accepted.
- Failure: Today the readers check the stage limits, for example `maxCadNodes` in `parseCadDocument`. P5 builds the internal model from the universal model, so those checks never run. A dimension that a later stage loops over can be 2^60.
- Decision: mitigate.
- Mitigation rules:
  1. Each number that drives an allocation, a loop count or an output size has a range in its vocabulary definition. The range is mandatory for such numbers.
  2. Each stage exposes one limit function. The native reader and the model entry both call that function.
  3. Each array dimension and each axis length is at most `maxArrayDim`, default 2^31 − 1. The rank is at most 32.
  4. The element-count check (chunk check 3) also applies to arrays with no values.
  5. A stage that needs values and gets an array with no values gives `E_INPUT`.
- Phase: P1 (rules 1, 3, 4, 5), P5 (rule 2 and the parity test).
- Test: A parity test covers each `E_LIMIT` row of the engine design. For each row, a native source and a model document go over the limit. Both give the same code and the same limit name. Shape `[0, 2^60]`, rank 33 and axis length 1e300 give `E_LIMIT`. An array with no values sent to the `plot` stage gives `E_INPUT`.

### R1-06 Content with effects: script and URLs in opaque or model content

- Status: mitigated in the design (round 1).
- Round 2: partly closed (security); closed (coverage-future). The allowlist of R2-08 and the output rules of R2-09 replace rules 2 and 4.
- Members: H-05 (critical), V-17 (medium), H-22 (medium).
- Reviewers: 2 (hacker, coverage). Evidence: argued. The prototype has no opaque element and no URL slot.
- Failure: An opaque `text/html` element, an ipynb `application/javascript` output or an embedded `html` source holds `<script>`. A user page of `render_html` has no CSP (engine design line 531), so the script runs. Content URLs (an image source, a link, an `href`, a CSS `url()`) reach the writers without the reader rules for markdown and SVG.
- Decision: mitigate.
- Mitigation rules:
  1. Opaque content is inert. No stage executes opaque content. A writer writes opaque content only as escaped text or as a download.
  2. Content of an active media type (`text/html`, `application/javascript`, `image/svg+xml`, widget JSON) is never written raw. A writer can show it only through the sanitiser of its media type.
  3. An embedded source renders only through the full pipeline of its input type. The pipeline has the reader, the limits, the sanitiser and the engine-page CSP. An embedded source never renders as a user page.
  4. The core has a value type `url` with a closed list of schemes. Each writer passes each `url` value through the existing rules: the sanitiser, the CSP and `allowNetwork`. The engine fetches no `url` value unless the caller's options and `allowNetwork` permit it.
- Phase: P1 (rules), P4 (ipynb outputs), P5 (tests).
- Test: A model with an opaque `text/html` `<script>` and an embedded `html` document renders to `html`, `svg`, `pdf` and `png`. The output holds no executable script, and the browser-stage test records no script run. A model with `http://127.0.0.1:9/x` in each URL slot renders to each format with `allowNetwork: none`. The network test (engine design line 4295) records no request.

### R1-07 Embedded documents: scope, header and dispatch

- Status: mitigated in the design (round 1).
- Round 2: partly closed (consistency, coverage-future). R2-02, R2-06, R2-07 and R2-24 refine rules 1, 2, 5, 7 and 8.
- Members: C-17 (medium), F-19 (low), V-07 (high), V-08 (high).
- Reviewers: 3 (challenger, futurist, coverage). The hacker also asks for an embed budget in H-05 (theme R1-06). Evidence: proven. The sketch `s3-markdown-embed` fails with `id pump is not unique`.
- Failure: Two `dot` fences in one Markdown file each have a node `pump`, and global ids refuse the document. A position of a fence cannot name its source. One unknown required vocabulary in one fence refuses the whole document, but Markdown today keeps the other blocks. Many types (Mermaid browser types, MathJax, `html:png`, `plot:html`, `tikz`, SMILES) render from the opaque source, not from the model. So a model input must dispatch to the stage of each embedded source.
- Decision: mitigate.
- Conflict: C-17 makes an embedded document a subtree with its vocabularies hoisted into the outer header. V-07 and F-19 make it a nested scope. The lead picks the nested scope. Reason: the real case of two fences with the node `pump` needs separate id scopes, and per-block error handling needs a separate header.
- Mitigation rules:
  1. An embed element is a nested scope. The scope has its own ids and its own `source` text. The scope can have its own header, losses and request.
  2. A reference goes from an inner scope to an outer scope only through the form `scope/id`. A reference never goes into an inner scope.
  3. A position names its source with `position.source`.
  4. An embed with an unknown required vocabulary becomes one core error element with the code. The other blocks stay.
  5. One budget covers all embedded documents. The total source bytes are at most `maxSourceBytes`. The embed depth is at most 4. The embed depth also counts toward the model depth of R1-03.
  6. For each vocabulary, P5 states which levels render without the source. The capability answer of the model input lists one route for each embedded type, with its stage.
  7. An embedded source runs under the same network and time policy as a direct request of its type (see R1-06).
  8. The no-cheat walk permits the `source` text of an embed.
- Phase: P1 (rules 1 to 5), P4 (Markdown and ipynb), P5 (rules 6 and 7).
- Test: `report.md` with a second `dot` fence that has a node `pump` validates and returns with no loss. A fence with an unknown required vocabulary gives one error element, and the other blocks stay. A model that embeds opaque `tikz` with `allowNetwork` off gives the same error as a direct `tikz` render. Ten nested embeds give `E_LIMIT`. The `capabilities()` entry of the model input lists a stage for each route.

### R1-08 The request part: direction and completeness

- Status: mitigated in the design (round 1); current code open (N3).
- Round 2: partly closed (consistency); closed (security, coverage-future). R2-18 defines the input of a view. Issue #282 adds the option flag (R2-33).
- Members: H-06 (high), C-05 (high), V-16 (medium).
- Reviewers: 3 (hacker, challenger, coverage). Evidence: argued (code-cited: `src/options.ts`, `src/plot/touchstone.ts`, `src/html/md.ts`).
- Failure: The design does not say whether the engine applies the `request` part of an input document. If it does, the document chooses its own options, for example `html:downloadImages: true` or a tiny `wave:step`. Change 10 lists 3 options, but the `json` pairs accept many more options that change the content. The `title` option becomes the source prop `title`. Configuration values such as `allowNetwork` and the TeX bundle also change the content.
- Decision: mitigate.
- Mitigation rules:
  1. On input, the `request` part is a record of the earlier render only. The engine never applies it. The caller's options and the configuration always win.
  2. A caller can replay a document's request only with an explicit option. The normal option checks then apply.
  3. The vocabulary loader refuses a request word that names a configuration key, a limit, a timeout or a network setting.
  4. The request part holds each option that the option table of the pair accepts and that the reader uses. A test derives the list from `src/options.ts`.
  5. A content value that comes from an option is in `request` only. Content does not copy the value.
  6. The request part also records each configuration value that changed the content: the network policy and the TeX bundle version.
  7. The `lenient` skips give loss records.
- Phase: P1 (rules 1 to 3, 5, 6), P2 to P4 (rule 4 for each pair), now (see section 3, item N3).
- Test: A model with `request` `{ "html:downloadImages": true, "wave:step": 1e-300 }` renders with `allowNetwork: none`. No request leaves the process, and the sample count comes from the caller. A vocabulary with a request word `maxMemoryMb` fails to load. For each `*:json` pair with options, a render with each option puts the option into `request`.

### R1-09 Duplicate JSON keys and two places for one fact

- Status: mitigated in the design (round 1).
- Round 2: partly closed (security); closed (consistency). R2-14 makes the scanner compare decoded keys. R2-07 and R2-13 remove two new places for one fact.
- Members: C-04 (high), H-07 (high).
- Reviewers: 2 (challenger, hacker). Evidence: proven (`poc2.ts` and probe P2: a duplicate `label` key is accepted).
- Failure: `JSON.parse` keeps the last of two equal keys. A person or a model host that reads the text sees the first one. An array can hold both inline `values` and `chunks`. A request window can disagree with the derived axis. Two levels can disagree (see R1-15).
- Decision: mitigate.
- Mitigation rules:
  1. A duplicate name in any object gives `E_INPUT` at the line of the second key (I-JSON, RFC 7493).
  2. The engine gets a small scanner that finds duplicate keys before `JSON.parse`. The scanner has no dependency, is iterative, and gets a mutant list.
  3. An array has exactly one of `values`, `chunks` or no values.
  4. One fact has one place. The axis takes its values from the content. The request window stays a record only (see R1-08).
  5. The level conflict goes to R1-15.
- Phase: P1.
- Test: Four fixtures, one for each case: duplicate key, `values` with `chunks`, a window against an axis, and a level conflict. Each gives `E_INPUT` or a fixed warning code that names both paths.

### R1-10 Writer-supplied engine data is trusted on input

- Status: mitigated in the design (round 1).
- Round 2: partly closed (security, consistency). R2-07 and R2-19 refine rule 1: each derived value has an engine function, and no header field chooses a budget.
- Members: H-08 (high), C-11 (high), H-19 (medium), H-25 (low).
- Reviewers: 2 (hacker, challenger). Evidence: proven. `derived: true` crashes the prototype. A derived `atomCount: 2000000000` with one atom is accepted. A loss detail with injected instructions is accepted.
- Failure: A hostile writer forges derived `bounds` of 1e308 or a derived count, and a renderer sizes buffers from the value. A writer marks a value as derived to skip a check. An input carries losses with text for a model host, or a forged report that says "valid". Forged positions point the diagnostics at a wrong line.
- Decision: mitigate (G4).
- Conflict: H-08 gives a warning on a mismatch. C-11 refuses a mismatch with `E_INPUT`. The lead picks a warning, and the engine value wins. Reason: a model host that edits content and forgets a derived value should get a render, not a refusal.
- Mitigation rules:
  1. On input, the engine drops each derived value and computes it again. When the engine cannot compute the value, the engine checks the value against its type and range. No check is skipped because of `derived`.
  2. A derived value never sizes an allocation, a viewport or a raster.
  3. `derived` is `true` or a list of names. A name is a prop, a data key or the reserved word `ends`. A vocabulary declares which props can be derived.
  4. A mismatch gives one warning. The engine value wins.
  5. Losses and reports in an input document are content. The engine never copies them into its `warnings` or diagnostics.
  6. Engine warnings use a closed list of codes with text that the engine writes. Fields quoted from the document are length-limited to 256 characters and marked as quoted.
  7. On input, a position is provenance only. A diagnostic uses a position from the document only when the source bytes are present and the offsets fall inside them. A lowered element keeps at most 16 positions.
- Phase: P1 (rules), P5 (tests).
- Test: A fixture has forged derived `bounds` of 1e308 and a forged `atomCount`. The fixture renders the same SVG as the fixture without derived values, with one warning. `derived: true` validates. A render of the injection fixture gives `warnings` with no text from the input's losses. A forged report does not change the result of `check`. A forged position gives a diagnostic at the model path.

### R1-11 Number texts, canonical form and equality are undefined

- Status: mitigated in the design (round 1).
- Round 2: partly closed (security, consistency); closed (coverage-future, plan-gates). R2-14 refines rules 1, 2, 3 and 9.
- Members: H-10 (high), C-09 (high), C-10 (high), F-18 (medium), P-19 (low).
- Reviewers: 4 (hacker, challenger, futurist, plan). Evidence: proven. An int64 text of 10^6 digits, a uint64 above 2^64, `"007"` and `"-0"` are accepted. `1e400` parses to Infinity and writes as `null`. `-0.0` fails the round trip. A quantity `{value: "NaN"}` is refused. A lone surrogate is accepted.
- Failure: One value has many texts, so R3 ("the same JSON") and checksums fail. A value is lost silently. The model contradicts the engine design on non-finite numbers and on forbidden characters. A union type such as `text|number|bool` cannot tell the text `"NaN"` from a float NaN.
- Decision: mitigate.
- Conflict: C-09 writes an int64 as a number up to 2^53 − 1 and as a text above. F-18 tags values (`{"$i64": "..."}`). The lead picks one form for each dtype: an int64 and a uint64 are always canonical decimal texts. Reason: one form for each dtype makes equality simple, and no tagged second encoding is needed. Against F-18, the lead removes unions of number and text from vocabularies instead of tags.
- Mitigation rules:
  1. int64: always a text that matches `^(0|-?[1-9][0-9]{0,18})$`, plus a `BigInt` range check. uint64: the same with no sign, in the range 0 to 2^64 − 1.
  2. A float is a finite JSON number, or one of the exact texts `"NaN"`, `"Infinity"`, `"-Infinity"` and `"-0"`. A parsed number that is not finite (`1e400`) gives `E_INPUT`.
  3. A float32 is written as the shortest text that gives the same float32 value. The validator checks the float32 range.
  4. The non-finite texts apply to each numeric place: prop, quantity and array. The P1 design commit amends the engine design (lines 361, 418, 420) for the model.
  5. A vocabulary prop has one type. A union of number and text is not permitted. A value with a varying type (a FITS card) holds an explicit dtype field.
  6. `fill` has the type of its `dtype`.
  7. A lone surrogate gives `E_INPUT`. A character that XML forbids stays in the model. An XML writer replaces it and writes a loss record.
  8. Writers omit empty maps and empty lists. Ids and keys are NFC and compare by code point (see R1-12).
  9. The design defines `equal(a, b)` and a canonical text. The canonical text for hashes is RFC 8785 (JCS). R3 is restated with `equal`.
  10. The lossless-return gate compares the bytes of the written text with the expected files.
- Phase: P1.
- Test: A table test of edge values: 2^63 − 1, 2^63, −2^63, −2^63 − 1, 2^64, `"007"`, `"-0"`, 1e400, −1e400, 20-digit and 10^6-digit texts. Each value is accepted in canonical form or refused, and a round trip gives byte-equal JSON. A quantity NaN returns. A float64 `-0` returns. The FITS card text `"NaN"` and a float NaN return as two different values. `\ud800` gives `E_INPUT`.

### R1-12 Names have no grammar: Unicode tricks and unescaped keys

- Status: mitigated in the design (round 1); writer tests open (N6).
- Round 2: partly closed (security). R2-02 replaces rule 2 with ASCII ids and exact keys.
- Members: H-18 (medium), H-20 (medium), H-24 (low).
- Reviewers: 1 (hacker). Evidence: proven. The ids `a` and `a\u200b` are both accepted. A data key `dot:"><script>...\u0000\u202e` is accepted. `graph@01` is accepted as `graph@1`.
- Failure: A person sees one node, and the edges target its invisible twin. An open-slot key becomes an attribute name in DOT or GraphML with no escaping. One version has two texts.
- Decision: mitigate.
- Mitigation rules:
  1. Namespace: `^[a-z][a-z0-9]{0,31}$`, ASCII only. Version: `MAJOR.MINOR`, each part `0|[1-9][0-9]{0,5}`.
  2. Ids, keys, dimension names and level names are NFC, with at most 256 code points. They hold no character of the Unicode categories Cc, Cf or Cs.
  3. Open-slot local names: printable, no C0, C1 or bidi control, at most 256 code points.
  4. Each writer quotes and escapes keys with its own rule, with a test for each writer.
  5. The XML writers refuse or escape C0 controls.
- Phase: P1.
- Test: A fixture with ZWSP, RLO, NUL and a lone surrogate in names gives `E_INPUT`. A fixture with the hostile open-slot key renders to `graphml`, `gexf`, `dot` and `html`. Each output is well formed, holds no `<script`, and keeps the exact key text. `graph@01` and a Cyrillic `grаph@1` give `E_INPUT`.

### R1-13 Identity: key uniqueness, stable ids

- Status: mitigated in the design (round 1).
- Round 2: partly closed (consistency, coverage-future); closed (security). R2-03 replaces rule 4 and the O(1) test.
- Members: H-17 (medium), C-16 (medium), F-09 (medium).
- Reviewers: 3 (hacker, challenger, futurist). Evidence: proven (two nodes with `key: "a"` are accepted). The unstable ids are code-cited (`mappings.ts` lines 69, 411, 467).
- Failure: A writer that emits the source identifier merges two nodes with one key, or writes GraphML with a duplicate `id`. Ids come from global counters, so one new atom at the start of a file changes each id. Diffs, caches and outside references break.
- Decision: mitigate.
- Mitigation rules:
  1. `key` is a core field.
  2. A vocabulary declares whether `key` is unique and in which scope. The validator checks the rule.
  3. When keys collide, writers make names from `id` and write a loss record.
  4. A generated id is a pure function of three inputs. The inputs are the kind, the source key and the position among siblings of the same kind. No global counter makes ids.
  5. Merging two documents is a rename with a loss record.
  6. The pretty form puts one element on each line.
- Phase: P1 (rules), P2 (readers).
- Test: A graph with two equal keys renders to `json`, `dot` and `graphml` with the same node count, and the GraphML passes its schema. Two renders of the same source with two engine builds give byte-equal ids. One new atom at the start of a 100-atom XYZ file changes O(1) elements in the diff.

### R1-14 References: target kinds, cardinality, order

- Status: mitigated in the design (round 1).
- Round 2: partly closed (security, consistency); closed (coverage-future). R2-02 and R2-17 refine rule 3. R2-21 removes the unit from the reference targets.
- Members: H-16 (medium), C-12 (high), V-15 (medium).
- Reviewers: 3 (hacker, challenger, coverage). Evidence: proven. A `chem:bond` with 3 ends is accepted. An edge to a level-only id is accepted. A trace that names a node as its x axis passes.
- Failure: One concept has two encodings: the example puts `ends` in `props`, and change 1 makes `ends` a field. Nothing checks the target kind or the end count, so a renderer reads axis props from a node. SMILES stereo depends on the order of neighbours, and separate bond relations lose that order.
- Decision: mitigate.
- Mitigation rules:
  1. An association with meaning of its own is a relation. A reference prop is only for a use: an axis, a unit or a definition. The P1 design fixes the example in the body.
  2. The definition language gives each role a `min` and a `max` count and a set of allowed target kinds. Each reference prop declares its target kinds.
  3. A reference resolves only in the same level and the same embed scope. A link between levels uses the lowering link of R1-15.
  4. The order of `ends` is meaningful when the vocabulary says so. The `chem` vocabulary gives an atom with stereo an explicit neighbour order, or keeps only the derived CIP labels.
- Phase: P1.
- Test: A bond with 3 ends and an end to a non-atom give `E_INPUT`. A trace that names a node gives `E_INPUT`. Only one encoding of a trace passes. L-alanine to the model to SMILES to the toolkit gives the same CIP label.

### R1-15 Levels contradict themselves

- Status: mitigated in the design (round 1).
- Round 2: partly closed (consistency, coverage-future). R2-11 replaces rules 4, 6 and 7.
- Members: C-07 (high), V-02 (high), V-03 (high), V-04 (high), V-13 (medium), V-14 (medium).
- Reviewers: 2 (challenger, coverage). Evidence: proven (sketches `s2b`, `s2c`; probes P8, probe4, probe5).
- Failure: "Each level is valid alone" conflicts with partial lowering and with links to the source element. The lowering link has no field. A drawing level on each element loses the global paint order of SVG. Two levels can disagree, and no rule picks the winner. `levels` is an object, so two BPMN diagrams lose their order. The TikZ drawing level is SVG under another name and loses the glyph text.
- Decision: mitigate.
- Conflict: C-07 sends an element with no conversion to a loss record. V-02 keeps a placeholder. The lead picks the placeholder plus a loss record. Reason: the placeholder keeps the paint position, and the loss record keeps R2.
- Mitigation rules:
  1. `levels` is an ordered list of `{name, node}`. The names come from a closed ordered list: meaning, layout, drawing. A name can repeat (two BPMN diagrams).
  2. A level cannot hold levels.
  3. The drawing level is one tree on the root, in paint order. Layout levels can sit on each element.
  4. A lowered element has a core field `from`: an id and an optional position. "Valid alone" means a check of the level with its own vocabularies only, and `from` is exempt from resolution.
  5. Ids are global over all levels. Lowered elements get new ids.
  6. A partial lowering puts a `core:unlowered` placeholder with a reference where an element has no conversion. A writer skips the placeholder and writes a loss record.
  7. Each lowered level stores the digest of the level that it came from. A writer that finds a mismatch lowers again from the higher level, or gives the warning `W_STALE_LEVEL`. A writer uses the highest level that it can lower.
  8. The scope of `draw`: a small `draw` vocabulary plus an `svg` vocabulary (lead default of Q8).
  9. The lost glyph text of TikZ is a loss record.
- Phase: P1 (rules 1 to 8), P6 (TikZ, DXF).
- Test: Each level validates alone with only its own vocabulary. A drawing level with a `graph:` element gives `E_INPUT`. A level inside a level gives `E_INPUT`. A partly lowered DOT document validates, and its SVG writer gives one loss record that names the skipped id. `dot/basic.dot` to the model to SVG from the drawing level alone gives the element order of `basic.expected.svg`. A changed meaning label gives the new label in the SVG or `W_STALE_LEVEL`. A two-diagram BPMN round trip keeps both layouts in order.

### R1-16 The loss record form does not fit real warnings

- Status: mitigated in the design (round 1).
- Round 2: closed (consistency, coverage-future, plan-gates). R2-02 makes the path a typed object.
- Members: V-06 (high), C-18 (medium), P-13 (medium).
- Reviewers: 3 (coverage, challenger, plan). Evidence: proven (`warns.ts`; probe P16 accepts an empty `code`, a `count` of −5 and a path to no element).
- Failure: The record has no source position, but warnings carry lines. One path cannot go with a count above 1. Many warnings are approximations, refusals or writer losses, not read losses. The path has no syntax. 174 warning sites in 67 files and 717 test assertions on exact warning text need migration, and no phase plans the work.
- Decision: mitigate.
- Mitigation rules:
  1. Record: `{code, kind, stage, detail, count, path?, position?}`. `kind` is one of `loss`, `approximation` and `refusal`. `stage` is one of `read`, `lower` and `write`.
  2. `code` comes from a closed list in each vocabulary. Each code has one text template. `count` is at least 1.
  3. `path` is an id or an RFC 6901 JSON Pointer to the nearest element that remains. The validator resolves the path.
  4. The model stores only records of the stages `read` and `lower`. A writer makes its `write` records at render time.
  5. Each phase moves the warnings of the readers that it touches to loss codes. The `warnings` text is built from the records and stays byte-equal.
- Phase: P1 (rules 1 to 4), P2 to P6 (rule 5).
- Test: The P16 record gives `E_INPUT`. For each corpus `expected.json` of a migrated type, the `warnings` list rebuilt from the records is byte-equal. A test fails when a reader of a migrated type gives a warning with no record.

### R1-17 Readers drop content silently today

- Status: mitigated in the design (round 1); current code open (N2).
- Round 2: partly closed (coverage-future). The byte-range walk of R2-31 replaces rule 1.
- Members: V-05 (high), V-20 (low).
- Reviewers: 1 (coverage). Evidence: proven (`warns.ts`). `mixed.gpx`, `ignore-and-escape.html` and binary STL give `warnings: []` and drop content.
- Failure: The design assumes that each reader knows what it drops. The fit check saw `losses: []` in 177 samples only because the schemas hide the drops. Comments in Touchstone, DOT, BPMN and SysML have no place.
- Decision: mitigate. The current-code part is item N2 of section 3.
- Mitigation rules:
  1. A source-coverage walk runs on each corpus source. Each element, attribute and text of the source maps to a model place or to a loss record.
  2. Each reader gets an explicit drop list.
  3. Comments are a core `comment` node (lead default of Q10).
  4. The source-coverage walk is a gate of P2 to P6.
- Phase: now (N2), P2 to P6 (gate).
- Test: The source-coverage walk fails on `mixed.gpx` today. The walk passes after the reader records each drop. The walk counts comments.

### R1-18 Vocabulary identity and the definition language

- Status: mitigated in the design (round 1); embedded definitions deferred.
- Round 2: partly closed (consistency); closed (security, coverage-future). R2-22 reserves the core and base prefixes. R2-04 removes the compact profile.
- Members: F-01 (high), F-16 (medium), C-20 (medium), F-15 (medium), H-23 (low).
- Reviewers: 3 (futurist, challenger, hacker). Evidence: argued (code-cited: the prototype regex and lookup, `core.ts` hand-written checks).
- Failure: A vocabulary name is a bare global prefix. A third-party `chem` collides with the project's `chem`. A document cannot carry the meaning of a vocabulary that the engine no longer ships. Declarative checks cannot hold cross-field rules (xor, together, reference kind), so each such rule needs an engine release. The definitions do not compile to JSON Schema, so model hosts cannot use constrained decoding. A later `pattern` check opens ReDoS.
- Decision: mitigate the identity and the language. Defer embedded definitions to a later decision, but reserve the field now.
- Mitigation rules:
  1. The header maps a local prefix to `{id, version, minVersion, required}`. Type strings keep the short prefix.
  2. The project reserves the short ids that it owns. Other ids are a URI or a reverse-DNS name. The engine never fetches an id.
  3. The definition language is a closed set of named combinators. The set is `xor`, `together`, `implies`, `refKind`, `count` and `sameLength`. Types, closed lists and ranges stay. The language holds no procedure and no regular expression. A text check comes from a closed list of named checks that run in linear time.
  4. Each definition file compiles to JSON Schema 2020-12. The project ships the generated schemas. A check that needs code is listed as an engine check.
  5. R4 states that extension is for shipped vocabularies until a later decision. The header reserves a field for embedded definitions. The URI and reverse-DNS ids are permitted now (lead default of Q4).
- Phase: P1.
- Test: Two documents bind the prefix `chem` to two different ids, and each validates against its own definition. A definition file with a `pattern` key fails to load. The rules of `data:axis` and `data:table` are definition data, and the hand-written checks are gone, with the same mutant score. The generated schemas accept the 177 core documents and refuse the sanity mutations, except the listed engine checks. `test/support/json-schema.ts` runs the check, so no new dependency is needed, if its keyword subset suffices.

### R1-19 Units and time scales

- Status: mitigated in the design (round 1).
- Round 2: partly closed (consistency, coverage-future); closed (plan-gates). R2-12 and R2-21 refine rules 6, 7 and 8.
- Members: C-06 (high), F-11 (medium), P-14 (medium), V-11 (medium), C-15 (medium), F-12 (medium).
- Reviewers: 4 (challenger, futurist, plan, coverage). Evidence: proven. A cube of size `{10, cm}` is refused, and an atom position in `furlong` or `degC` is accepted. The Touchstone sketch validates only because the unit is free text `"dB|deg"`.
- Failure: A unit with a factor only cannot hold °C (an offset) or dB (a log reference). FITS and CDF units are free text and need a grammar. No rule says whether a frame or an explicit unit wins. `"Angstrom"`, `"angstrom"` and `"Å"` cannot be compared. A calendar is not a time scale, so TT, TAI and GPS cannot be told apart. The VCD timescale has a factor (10 ps) with two readings.
- Decision: mitigate.
- Conflict: F-11 asks for UCUM codes. C-06 and P-14 ask for a project list. The lead picks UCUM case-sensitive codes as the code system, in a closed table that the project ships. Reason: UCUM is a published code system, so a later alignment rewrites nothing, and a closed table needs no units library. The choice is the lead default of Q5.
- Mitigation rules:
  1. A unit is a code from the closed table. Each table row gives the code, the dimension vector, the factor, an optional offset and an optional log reference. The kind is one of linear, affine and log.
  2. A vocabulary declares the dimension of a property, never one fixed unit. A reader converts.
  3. Precedence: an explicit unit on the value wins over the nearest frame, and the frame wins over the vocabulary default. A nested frame replaces the outer frame. A frame applies only to props with a dimension.
  4. A source unit text that the table does not hold stays as `unitText`, with a loss record.
  5. No units library. The decision records the choice (R12).
  6. A part dimension can give a unit to each coordinate (a dB and degree pair).
  7. A time axis has `timescale` from the closed list `utc`, `tai`, `tt`, `gps`, `none`. The epoch is ISO 8601 extended text with an explicit offset, in that scale. Time coordinates are int64 counts of the unit.
  8. A unit with a factor normalises to the base unit with an integer step. VCD 10 ps gives unit `ps` and step 10.
- Phase: P1 (rules 1 to 8 in the design), P3 (the table and the readers).
- Test: A cube in cm lowers to the same mesh as the mm cube times 10. An atom position in degC gives `E_INPUT`. A dB trace converts to linear magnitude by 10^(x/20). The corpus FITS and CDF units each map or give a loss record, with no throw. `filter-db.snp`, `filter-ma.snp` and `filter-ri.snp` return with the same numbers, format and order. A TT2000 value at 2016-12-31T23:59:60 and an EPOCH16 sample return exactly.

### R1-20 Array value order, fill and mask

- Status: mitigated in the design (round 1).
- Round 2: partly closed for the bytes (consistency). R2-23 replaces rule 3: both readers reverse the dimensions. R2-13 corrects the claim on big-endian chunks.
- Members: C-02 (critical), C-23 (low).
- Reviewers: 1 (challenger). Evidence: argued for the order (the fit check held no FITS or CDF value). Proven for fill and mask (probe P7 is accepted with two readings).
- Failure: The design gives no flattening order. FITS lists NAXIS1 first, and NAXIS1 varies fastest. Two honest readers write `dims` in two orders, both pass, and the image comes out transposed. With `fill: 0` and a mask, item 0 has two readings.
- Decision: mitigate. The severity stays critical: silent data corruption is in the critical class of the brief.
- Mitigation rules:
  1. Values are in C order. `dims` go from the slowest to the fastest dimension.
  2. Chunk bytes are little-endian unless the chunk reference states `endian` (see R1-23).
  3. The FITS reader reverses the NAXIS order. The CDF column-major reader transposes. `majority` is a storage word of the `cdf` vocabulary only.
  4. The mask wins. `fill` is only the value written at a masked place.
  5. The run-end form has the fields `runEnds` and `values`, as a second array layout (see R1-22).
- Phase: P1 (rules), P3 (readers).
- Test: A 3 × 2 FITS image with distinct pixel values goes to the model and to PNG. The model value at (x = 2, y = 0) equals the PNG pixel at (2, 0). The same test runs for a column-major CDF variable. P7 reads item 0 as present. When the run-end layout comes, a VCD signal in run-end form returns.

### R1-21 Axis scope accepts typos and shadowing

- Status: mitigated in the design (round 1).
- Round 2: closed (consistency).
- Members: C-14 (medium), C-24 (low).
- Reviewers: 1 (challenger). Evidence: proven (probes P4, P5, P6 are accepted).
- Failure: A misspelled axis name `tmie` becomes a local dimension. An inner `NAXIS1` shadows an outer one with no message. Two columns of one table on a symbol axis have lengths 2 and 3. A FITS binary-table NAXIS1 is a byte count, but the prototype makes it an axis.
- Decision: mitigate.
- Mitigation rules:
  1. A local dimension name comes from a closed reserved list, for example `xyz`, `rgb` and `corner`. Another local name has the marked form `_name`.
  2. Shadowing gives `E_INPUT`.
  3. All arrays on one symbol axis have the same length.
  4. The scope of an axis includes its declaring parent.
  5. A shared axis is declared at the nearest common ancestor. A repeated declaration gives `E_INPUT`.
  6. The NAXIS1 of a FITS table HDU is a storage word `fits:rowBytes`, not an axis.
- Phase: P1 (rules 1 to 5), P3 (rule 6).
- Test: P4, P5 and P6 each give `E_INPUT`. A CDF file maps to one `record` axis. A binary table with 3 columns has a row axis and no NAXIS1 axis.

### R1-22 The array type system is closed: dtypes and layouts

- Status: mitigated in the design (round 1) by reservation.
- Round 2: closed (coverage-future). R2-12 gives EPOCH16 a two-part form, so the EPOCH16 test can pass.
- Members: F-04 (high), F-03 (high).
- Reviewers: 1 (futurist). Evidence: argued (code-cited: `core.ts` DTYPES and the shape-product check; the CDF core document holds `cdf:type` and `cdf:sparse`).
- Failure: The dtype list has no float16, no complex type, no time type and no raw bytes. Touchstone S-parameters are complex. Each format will invent its own type names. Arrays must be dense and rectangular, but OBJ n-gons, PLY lists, USD meshes, CF ragged arrays and CDF sparse records need other layouts.
- Decision: mitigate by reservation. v1 implements only what P3 needs. The owner accepted the reservation (Q11).
- Mitigation rules:
  1. The dtype names follow Zarr v3, plus `string`. The list is `bool`, `int8` to `int64`, `uint8` to `uint64` and `float16` to `float64`. The list also has `complex64`, `complex128` and `r<bits>` (raw).
  2. A complex value in the text form is a pair `[re, im]`, and its shape gets no extra dimension.
  3. Time is a numeric dtype with time data on the axis (R1-19). No dtype name for each format.
  4. An array has `layout` from the closed list `dense` (the default), `ragged`, `sparse` and `runEnd`. P1 implements `dense`. `ragged` comes in P6 as a minor version. A v1 reader refuses the reserved layouts, and a writer lists them in `mustUnderstand` (R1-01, Q11).
  5. `ragged`: a values array and an offsets array. The offsets increase monotonically, start at 0 and end at the value count.
- Phase: P1 (reservation), P3 (complex64 and complex128), P6 (ragged).
- Test: A Touchstone file with real and imaginary data goes into complex64 and back exactly. A CDF EPOCH16 variable maps to a core dtype with no `cdf:type` word. An OBJ with triangles and quads returns through the ragged form. Offsets that decrease, or a last offset that is not the value count, give `E_INPUT`. An unknown dtype gives an error that names it.

### R1-23 The container byte format is not specified

- Status: mitigated in the design (round 1).
- Round 2: partly closed (security, coverage-future). R2-13 refines rules 3, 4, 5, 9 and 10 and the test.
- Members: H-11 (high), F-05 (high), H-12 (medium), H-13 (medium), H-14 (medium), F-13 (medium), F-14 (medium), V-19 (low).
- Reviewers: 3 (hacker, futurist, coverage). Evidence: proven. `poly.scng` passes the chunk checks and is also a valid ZIP archive. `new Float64Array(buf, 4)` throws. A pairwise overlap check of 20,000 chunks takes 457 ms and grows quadratically.
- Failure: No check forbids bytes that no chunk names, so the file can hide a ZIP or HTML. Alignment is relative, but typed-array views are absolute. "As GLB is" implies 32-bit lengths, against check 5 and against 10 GB datasets. A `string` chunk has no item size, so check 4 does not apply. The layout of `bool` and of a mask is not defined. The chunk reference has no codec, no byte order and no checksum tag, and the strict core makes each later addition a break. A column cannot point into an interleaved record chunk.
- Decision: mitigate. Write one byte specification of the container in the P1 design.
- Mitigation rules:
  1. All lengths and offsets are u64. The maximum file size is 2^53 − 1 bytes, the same as check 5.
  2. The binary section starts at a file offset that is a multiple of 64. Alignment is absolute.
  3. The chunks plus padding tile the binary section exactly. Padding is at most 63 zero bytes after each chunk. A byte that no chunk names gives `E_INPUT` with its offset.
  4. The JSON chunk starts with `{"scieng"` and pads with spaces only. No byte follows the last section.
  5. `maxChunks`, default 65,536. The overlap check sorts by offset, O(n log n). Zero-length chunks are forbidden (use `fill`). Each chunk is named exactly once.
  6. Chunk reference: `{offset, length, codecs, endian, checksum}`. `codecs` is a closed list and can be empty. v1 permits `deflate` through `node:zlib` with `maxOutputLength` equal to `decodedLength`. `endian` is `little` or `big`. `checksum` is `<algorithm>:<hex>`, and v1 permits `sha256` through `node:crypto`.
  7. `string` chunk: an offsets buffer (uint32 or uint64) plus a UTF-8 bytes buffer. Each buffer has its own `decodedLength`. The offsets increase. The total string bytes count against a limit. Each string must be valid UTF-8.
  8. `bool` is one byte for each value, 0 or 1. A mask is bit-packed with a length of exactly ceil(n / 8) bytes and zero tail bits.
  9. A column can name a chunk with `byteOffset` and `byteStride`, as a glTF accessor does. The checks cover each stride and offset.
  10. Reserved now, implemented later: a footer index at the end of the file, a chunk grid for each array, and reads through `read(offset, length)`. A v1 reader refuses each reserved field (owner decision Q11).
- Phase: P1 (design), with the first real producer (see R1-24).
- Test: `poly.scng` gives `E_INPUT` with the offset of the first unnamed byte. A fuzz test that inserts one byte anywhere in the binary section always gives an error. A container whose JSON length is 4 modulo 8 still gives zero-copy `Float64Array` views. 10^6 chunk entries give `E_LIMIT` before any hash. 10^5 legal chunks validate in under 200 ms. An aliased chunk gives `E_INPUT`. A string chunk with a 2^31 offset, with offsets that decrease, or with bad UTF-8 gives an error. A mask with a nonzero tail bit gives `E_INPUT`. A big-endian FITS chunk is read with no copy. An unknown codec or checksum tag gives an error that names it. A stride smaller than the element gives `E_INPUT`.

### R1-24 API delivery of the model and the container

- Status: mitigated in the design (round 1).
- Round 2: partly closed (coverage-future, plan-gates). R2-19 replaces rule 4. R2-18 and R2-35 replace the rule for new `json` pairs.
- Members: P-07 (high), P-08 (high), V-09 (high).
- Reviewers: 2 (plan, coverage). Evidence: argued (code-cited: `src/types.ts`, `src/config.ts`, `src/pairs.ts`).
- Failure: `json` must stay the old schemas until P6, but P2 to P4 already write the model, so a caller cannot ask for the model. The container is binary, and no output format or input type exists for it. The P3 types carry no bulk array, so the P3 gate "a large array stays out of the JSON text" cannot pass. A STEP at `maxCadFacets` gives a 24 MB index array. The array is over `maxSourceBytes` (10 MiB), so the model of an accepted source fails as an input.
- Decision: mitigate.
- Mitigation rules:
  1. A caller asks for the model with one new output format for the text form and one for the container. Each format has its own MIME. The lead defaults of Q6 are `model` and `scng`.
  2. The container is a binary input type.
  3. `json` never switches to the model. `json` stays the 13 schemas, and the schemas become views of the model (owner decision Q2).
  4. Model input has its own limit `maxModelBytes`. The budget of each array comes from the limits of the type that made it.
  5. The text form holds arrays inline only under an inline limit. Over the limit, the text form refuses with a pointer to the container format.
  6. The container comes in the phase of its first real producer. The producer is meshes, or FITS image values with a memory estimate.
  7. The word "lazy" leaves the design until the source limit permits a source larger than memory.
- Phase: P1.
- Test: A pair test: the container format gives the declared MIME, and the container returns through the input type. A typed-options test: the request for the model compiles and gives the core header, and plain `json` still gives the schema. A STEP at `maxCadFacets` goes to the container and back with the default configuration, or gives a documented `E_LIMIT` that names `maxModelBytes`.

### R1-25 Text size and scale for model hosts

- Status: mitigated in the design (round 1).
- Round 2: partly closed (coverage-future, plan-gates). R2-04 (no compact profile) and R2-05 (measured ratios) replace rules 1 and 2.
- Members: F-06 (high), F-07 (high), P-17 (medium).
- Reviewers: 2 (futurist, plan). Evidence: proven. The measure script gives 63 to 401 bytes for each element and 1.7 to 4.5 times the schema size. `MAX_STRING_LENGTH` is 536,870,888, so a graph of 1M nodes and 3M edges (about 560 MB) cannot reach `JSON.parse`.
- Failure: The main users are model hosts that read structure. After P6 they pay 2 to 4.5 times more tokens, and strict rules refuse whole documents. Large graphs and documents cannot be parsed. Forward references stop a stream read.
- Decision: mitigate. The owner keeps the 13 schemas as views (Q2), so a model host can still ask for the smaller schema of a type.
- Mitigation rules:
  1. Define a compact profile. The profile leaves out defaults and finds the header from the types. Sets of one kind (atoms, nodes, edges) use a columnar `data:table`.
  2. P1 sets two budgets. For each of the 177 samples, the compact profile has at most 2 times the tokens of the old schema. A 10 MiB document validates in under 2 s. The token count uses a fixed estimate from the bytes, so the gate needs no tokenizer.
  3. Rules that do not protect a reader become warnings. Example: "a used vocabulary with no use".
  4. The design reserves a stream form (RFC 7464 JSON text sequence). Each line holds one element with `parent` and an order key. Each definition comes before its use. The stream form is reserved only (owner decision Q11, lead default of Q9).
  5. A document over the text limit gives `E_LIMIT` with a clear message, not a crash.
- Phase: P1 (budgets, compact profile rules), P2 (measured on the slice).
- Test: A benchmark test asserts the size ratio on the corpus and the validation time on a generated 10 MiB document. A graph of 1M nodes in the nested form gives `E_LIMIT`, not a crash. The pilot of R1-31 records the first-try validity rate.

### R1-26 Positions have no unit and no binary form

- Status: mitigated in the design (round 1).
- Round 2: closed (consistency, coverage-future). R2-23 adds the rule that a column comes only with a line.
- Members: C-22 (low), F-10 (medium), V-18 (medium).
- Reviewers: 3 (challenger, futurist, coverage). Evidence: argued (engine design lines 189 and 290; `src/markdown/reader.ts`).
- Failure: The unit of `offset` and of a column is not named. The engine counts UTF-16 units, and other tools count bytes or code points. Change 8 makes `start.line` mandatory, but FITS, CDF, binary STL and GLB have no lines. The Markdown reader keeps a line only for code blocks.
- Decision: mitigate.
- Conflict: C-22 fixes the units (UTF-8 bytes and code points). F-10 adds a header field `positionEncoding`. The lead picks `positionEncoding` with the default `utf16`. Reason: the engine diagnostics already count UTF-16 units, and the header field lets other tools declare their unit, as LSP 3.17 does.
- Mitigation rules:
  1. The header has `positionEncoding` from `utf16` (the default), `utf8` and `bytes`.
  2. `offset` counts from 0, after the BOM. Lines and columns count from 1.
  3. A position has at least one of `line` and `offset`. A binary source uses `offset` only.
  4. P4 scope: the Markdown reader keeps the start line of each block.
- Phase: P1 (rules 1 to 3), P4 (rule 4).
- Test: A FITS position `{start: {offset: 2880}}` validates. A UTF-8 tool and the engine agree on the column of a character outside the BMP. Each block element of `report.md` has `position.start.line`.

### R1-27 No concepts for variants and sampled values

- Status: accepted risk; names reserved in the design (round 1).
- Round 2: partly closed (coverage-future). R2-12 and R2-16 refine rule 3 and the instance count.
- Members: F-08 (high).
- Reviewers: 1 (futurist). Evidence: argued (code-cited: `src/mesh/usda-parse.ts` refuses arcs, time samples and variant sets).
- Downgrade: high to medium. Reason: the usda reader refuses these features today, so no current input loses data. Once R1-01 lands, a new concept can come as a minor version.
- Failure: OpenUSD Core Specification 1.0 makes composition normative. Real USD assets need instancing, variants and time samples. Without core concepts, `levels` gets misused for variants (ipynb mime bundles, Modelica `replaceable`, CAD configurations).
- Decision: accept the risk now, and reserve the names in P1. The owner accepted the reservation (Q11).
- Mitigation rules:
  1. Instancing is `use` with no copy (R1-04).
  2. The design reserves an `alternatives` element: a set of forms with an optional selection.
  3. The design reserves a sampled property value: a time-axis reference, the values and an interpolation word.
  4. Strength-ordered composition stays rejected.
- Phase: P1 (reservation), P4 (ipynb mime bundles), P6 (USD).
- Test: A usda file with a variant set of 3 and 10,000 instances goes to the model and back. The size grows with the definition and the instance transforms, not with 10,000 meshes. The variants that are not selected stay.

### R1-28 The plan order does not match the accepted changes

- Status: mitigated in the plan (round 1).
- Round 2: partly closed (consistency, plan-gates). R2-33, R2-34 and R2-35 place the plan tests and fix the roadmap. R2-18 replaces rule 4.
- Members: C-08 (high), P-04 (high), P-12 (medium), P-20 (low), P-21 (low).
- Reviewers: 2 (challenger, plan). Evidence: argued (code-cited: plan lines 16 to 18, the fit-check re-run log).
- Failure: P2 (`solid`, `map`, `molecule`) needs arrays with units, but arrays and units are P3. The `drawing` schema is in no phase. Loss records and the container are in no phase, though decision.md line 197 puts them in P1. Changes 10, 12 and 13 have no phase. Roadmap ranks 34 to 38 can add a 14th schema. The roadmap copies the plan gates and drifts. The serial chain delays P4, which does not depend on P3.
- Decision: mitigate. The owner accepted the new order (Q12). Section 4 gives the order.
- Mitigation rules:
  1. Move inline arrays, `unit`, `mask`, axes, tables and the unit table into P1.
  2. Put `drawing` in P2. Rename P2 "structure schemas".
  3. Each of the 13 changes maps to a phase in the plan.
  4. After P1, no new schema. A new `json` pair writes the model only.
  5. The P6 gate counts `INPUT_TYPES` from `src/types.ts`, not the constant 46.
  6. The roadmap links the plan gates and does not copy them.
  7. P3 and P4 can run in parallel after the slice and the freeze.
- Phase: plan.
- Test: A docs test: each file in `src/structure/schemas/` appears in exactly one phase gate, and each change 1 to 13 maps to a phase. A test fails when `src/structure/schemas/` holds more than 13 files. A docs test fails when a roadmap gate cell is not a link to the plan.

### R1-29 The core freezes before the untested areas

- Status: mitigated in the plan (round 1).
- Round 2: partly closed (plan-gates). R2-26 and R2-27 replace rules 1 and 4.
- Members: P-02 (high), P-16 (medium).
- Owner decision: Q12 accepts the slice, the pilot and the freeze before P2.
- Reviewers: 1 (plan). Evidence: argued (decision.md lines 191 to 197; fit-check "Honest limits").
- Failure: P1 freezes a strict core. Levels, the lowering link, the container, loss records, definition and use, and embedded sources are first used in P4 to P6. The fit check of 13 summaries alone forced 13 core changes. The varied set has no definition and use, no binary output, no array with values and no math.
- Decision: mitigate.
- Mitigation rules:
  1. Before the freeze, a second fit check maps the internal model of all 46 types into the prototype. Examples are the Markdown AST, ipynb cells, the MathML tree and `CadMesh`. Other examples are the SVG of the TeX stage and a DXF block with INSERT.
  2. The core stays `0.x` and unstable until a "core freeze" milestone after the slice and the pilot.
  3. The varied set adds `dxf` (block and INSERT), `ipynb` (outputs with images), `fits` (image values) and `math`.
  4. After the freeze, a CI test compares the core fields with a frozen list.
- Phase: plan.
- Test: The prototype maps each of the `INPUT_TYPES` with no special case. The P1 gate lists each extra concept of the matrix with at least one type of the varied set. After the freeze, a change of a core field fails CI.

### R1-30 The gates measure the wrong thing, and the fit check drifts

- Status: mitigated in the plan (round 1); trial fixed by PR #279.
- Round 2: partly closed (consistency, plan-gates). R2-10, R2-24 and R2-31 start the budgets and the coverage walk at the slice.
- Members: P-05 (high), P-06 (high), C-21 (medium).
- Reviewers: 2 (plan, challenger). Evidence: proven. A re-run of the fit check gave a lossless return for 172 of 177 samples, not 177. Commit f0fb33a added three schema fields. No CI job runs the trial. PR #279 mapped the three fields, and the trial is back at 177 of 177.
- Failure: A schema-to-model round trip proves only that the model holds a summary. The P6 gate passes with one opaque element for each type. The P5 gate accepts any picture. 19 types have no fidelity criterion.
- Decision: mitigate.
- Mitigation rules:
  1. Add a no-cheat walk against the internal model of the reader. Each type gets a budget for its share of opaque content.
  2. From P5: for each type with an `svg` pair, `render(T to svg)` equals `render(T to model to svg)` after the corpus SVG normaliser.
  3. R2 gate: each warning of a reader has a loss record (R1-16).
  4. The fit check moves into `test/` as a CI test in P1. A change to a schema or to a `json` backend updates the model mapping in the same PR.
  5. The plan rule "unchanged until P6" changes: an additive optional field is permitted when the model round trip stays green.
- Phase: plan; now for rule 4 (see N1).
- Test: A CI test for each type: the opaque share stays under the budget, and the normalised SVGs are equal on the whole corpus. A CI test runs the 177-sample round trip and fails on any loss. A deliberately added schema field makes the test fail. Dropping one paragraph from the Markdown model fails the gate.

### R1-31 No pilot with model hosts and no kill criterion

- Status: mitigated in the plan (round 1).
- Round 2: partly closed (plan-gates). R2-25 and R2-28 replace rules 2 and 5. R2-33 places rule 4.
- Members: P-10 (high), P-11 (high).
- Reviewers: 1 (plan). Evidence: argued.
- Failure: Neither primary user takes part before the core freezes. "A model host can write the form with no tool" is not tested. No writer guide, no conformance corpus and no JSON Schema of the model exist. If the work stops after P2 or P3, the engine is worse than now: two output families and a writer with no reader. P2 adds no new capability. Retirement is decided in advance.
- Decision: mitigate.
- Mitigation rules:
  1. Add a vertical slice after P1. The slice takes the graph vocabulary in and out, and renders model input to SVG. The gate is the SVG equivalence of R1-30.
  2. A pilot after the slice: model hosts write 20 documents over 5 vocabularies from plain prompts. The pilot measures the first-try validity and the repair rate from the validator messages. The lead default of Q7 is two model hosts and one review of the tool contract of `scieng-mcp`.
  3. The model-host messages stay generic and live in the engine. No MCP code goes into the engine.
  4. A conformance corpus `test/corpus/model/{good,bad}` and a writer guide with examples.
  5. Add a kill criterion. The owner signs it in its own commit. Stop and keep the schemas in each of these cases:
     - The slice needs more than 3 core changes.
     - The pilot first-try validity is under 70 %.
     - The compact profile is over 3 times the schema size.

     The numbers are the lead defaults of Q3.
- Phase: plan.
- Test: The slice issue records the three numbers. The owner signs go or no-go. A test validates each good corpus file with the generated JSON Schema and with the engine validator, and the two agree on each bad file.

### R1-32 Migration: semver, release and dual upkeep

- Status: mitigated in the plan (round 1); release label decided (Q1).
- Round 2: partly closed (coverage-future, plan-gates). R2-35 replaces rule 3 (Q19). R2-32 and R2-33 add the projection test and the import-graph test.
- Members: P-03 (high), P-09 (high), F-17 (medium).
- Reviewers: 2 (plan, futurist). Evidence: proven. `git show v1.2.2:src/types.ts` has no `json` format, and `git show v1.2.2:package.json` has no `schemas/` export. 140 commits wait for the next release. 34 files of `src/` import the structure types, and 332 mutants in 11 lists match their source text.
- Failure: If the next release ships the 13 schemas as stable, retiring them needs 2.0.0. After P6, each vocabulary change changes the bytes of the `json` output, so the semver of the engine depends on vocabulary versions. Through P2 to P6, each reader change touches the reader, the schema, the type, the vocabulary, the mappings, the mutants and the expected files.
- Decision: mitigate. The owner decided the release label (Q1) and kept the schemas as views (Q2).
- Mitigation rules:
  1. The next release ships `json` and `./schemas/*` as experimental, with a README and change-log note (owner decision Q1).
  2. The plan has a release and semver section. `json` never switches to the model, so no deprecation period and no selector are necessary.
  3. After the core freeze, a change of a view schema follows semver. The model formats stay experimental until the freeze.
  4. The change log names the core version and the vocabulary versions of each release.
  5. In P2, the model is the single output of each reader. One projection module for each schema makes the schema as a view. The projections stay (owner decision Q2).
  6. Each phase issue gives a file count and an estimate of the mutant rebase.
- Phase: now (rule 1), plan (rules 2 to 6).
- Test: The release guard fails when `package.json` exports `./schemas/*` and the README has no experimental note. After P2, an import-graph test shows that no reader imports `structure/types`. Only the 13 projection modules import it. A `json` request gives the same schema before and after P2.

## 3. Items about the current code (follow-up issues)

These items exist today, with or without the model. PR #279 already fixed two of them.

| Item | Source | Problem | Action | Status |
|---|---|---|---|---|
| N1 | P-06 | The fit check lives in `trials/` and no CI job runs it. After commit f0fb33a added the `decision`, `selection` and `root` fields, a re-run gave 172 of 177 lossless. | Map the three fields in the trial. Move the 177-sample round trip into `test/` as a CI test in P1. | The regression is fixed by PR #279: the trial is back at 177 of 177. The CI test comes in P1, issue #280. |
| N2 | V-05 | Silent drops with `warnings: []`. `gpx`: the metadata name, link, time and bounds, waypoint names and `<extensions>`. `html`: `<title>`, `<style>` and `<script>`. Binary STL: the 80-byte header, normals and attribute words. Quiet drop lists: BPMN `documentation` and `extensionElements`; SCXML `onentry`, `script` and `datamodel`; DMN `description`; GraphML `desc`, `data` and `default`. | One issue for each reader: give a warning, and later a loss record, for each dropped construct. | Open, issue #281. |
| N3 | C-05 | `json` outputs whose content-changing options are not recorded: `csv` and `tsv` (`x`, `y`, `type`, `header`, `title`), `touchstone` (`ports`, `view`, `params`, `title`), `graphml` and `gexf` (`label`), `mermaid` and `plot` (`lenient`). | Record each content-changing option in the `json` output. Give a warning for each `lenient` skip. | Open, issue #282. |
| N4 | V-05 | decision.md "Findings for the engine now" said that `gpx` gives no warning. | Correct the line. | Fixed by PR #279: `gpx` warns for the elevation and the time of a point. The rewritten record states the current fact. |
| N5 | P-03 | 140 commits and 60 change fragments wait for the next release. The 13 schemas and the `json` format were never released. | Ship `json` and `./schemas/*` as experimental (Q1). | Decided. Issue #283 marks the README and the design file. |
| N6 | H-18, H-20, C-10 | The XML, HTML and DOT writers may not escape every key, C0 control and lone surrogate (unverified against each writer). | Add an escaping test for each writer with hostile keys and text. | Open, issue #284. |
| N7 | P-20 | The roadmap gates differ from the plan gates. Roadmap P3 has no array gate, and roadmap P5 has no render gate. | Replace the roadmap gate cells with links to the plan. | Done in the R1 documents PR. |
| N8 | H-02, H-03, C-07 | The prototype validator in `trials/t7-universal-fit/` crashes on prototype names and deep nesting. | No fix in the trial. P1 writes a new validator under R1-02 and R1-03. Mark the trial "not for reuse" in its README. | The note is in `core.ts` of the trial. The new validator comes in P1. |

## 4. Changes to the plan

The owner accepted the new order on 2026-12-17 (Q12). The plan holds each change below. Round 2 changed the order and the gates again (R2-10 and R2-24 to R2-36). The plan holds the current text.

1. The new order:

| Step | Scope | Gate |
|---|---|---|
| P1 Core | The core with inline arrays, units, axes, tables, loss records, level rules, use rules, the limits table, the threat model, the container byte specification and the API decision (R1-24). The design file gets the core in its own commit. | Unit tests, mutant list, a bad-corpus file for each rule, fuzz harness, fit check in CI. |
| P1b Second fit check | The internal model of each type of `INPUT_TYPES` goes into the prototype (R1-29). | Each type maps with no special case. |
| Slice | The graph vocabulary in and out. Model input to SVG. | SVG equivalence on the graph corpus. Core changes counted. |
| Pilot | Model hosts write 20 documents over 5 vocabularies. | First-try validity and repair rate recorded. |
| Go or no-go | The owner signs the kill criterion in its own commit. | The numbers of Q3. |
| Core freeze | The core leaves `0.x`. | A frozen core-field list in CI. |
| P2 | Structure schemas, `drawing` included. Projection modules make the schemas as views. | Lossless return with byte equality, source coverage, loss records. |
| P3 and P4 in parallel | Arrays, time and the container; documents and math. | As P2, plus the array tests and the embed tests. |
| P5 | The model as an input. | Limit parity (R1-05), SVG equivalence, no-network test, no-script test. |
| P6 | Geometry, the drawing level, definition and use, `tikz`. The schemas stay as views (Q2). | Each `INPUT_TYPES` entry has a model output. The opaque share stays under its budget. |

2. New gates (R1-03, R1-11, R1-17, R1-30):
   - SVG equivalence and the opaque-share budget.
   - The source-coverage walk, loss records and byte equality.
   - Fuzz and mutation for the model reader, and the fit check as a CI test.
3. The kill criterion of R1-31. The lead defaults of Q3 are 3 core changes, 70 % validity and 3 times the size.
4. The pilot comes after the slice and before the freeze (R1-31).
5. A release and semver section. The next release ships `json` and `./schemas/*` as experimental (R1-32, Q1).
6. The plan rules of R1-28 and R1-30:
   - After P1, add no new schema.
   - Each gate counts `INPUT_TYPES`.
   - The roadmap links the gates.
   - An additive optional schema field is permitted when the model round trip stays green.
7. Each phase issue gives a file count, a mutant-rebase estimate and an R2 audit task (R1-32, R1-16).
8. Each phase moves the warnings of the readers that it touches to loss codes (R1-16).
9. P6 no longer retires the 13 schemas. The schemas stay as views of the model (Q2).

## 5. Owner decisions and open questions

### Owner decisions of 2026-12-17

These decisions bind the design record and the plan. Section 12 gives the new questions of round 2.

| Q | Question | Decision of the owner | Themes |
|---|---|---|---|
| Q1 | The next release: how to ship `json` and `./schemas/*`? | Ship both as experimental, with a note in the README and the documents. | R1-32 |
| Q2 | Retire the 13 schemas in P6, or keep them? | Keep them as views. The readers write the model, and a projection makes each schema from the model. The schemas do not retire. | R1-25, R1-32 |
| Q11 | Reserve the forward fields now? | Reserve now: the array layouts `ragged` and `sparse`, codecs, the chunk grid, the footer index, alternatives, sampled values and the stream form. A v1 reader refuses each one with a clear error, so each one can come later as a minor version. | R1-22, R1-23, R1-25, R1-27 |
| Q12 | The phase order? | P1 core, then a second fit check over all 46 types, a graph slice with an SVG equivalence gate, a model-host pilot, a go or no-go signed by the owner, and a core freeze. Then P2, then P3 and P4 in parallel, then P5 and P6. | R1-28, R1-29, R1-31 |
| Q13 | When does the adversarial review R1 stop? | Only after a round with zero critical and zero high findings. No fixed number of rounds applies. The owner decided on 2026-12-17, during round 2. | All rounds |

### Open questions with lead defaults

The design record and the plan use each lead default now. The owner can change each default at the review.

| Q | Question | Themes | Lead default |
|---|---|---|---|
| Q3 | The numbers of the kill criterion: core changes in the slice, first-try validity, size ratio. | R1-31 | 3 changes, 70 %, 3 times. Round 2 replaces this default with Q15. |
| Q4 | Third-party vocabularies: permit URI or reverse-DNS ids now? Permit embedded definitions later? | R1-18 | Permit the ids now. Reserve the embedded-definition field and decide later. |
| Q5 | The unit code system: UCUM case-sensitive codes, or a project list? | R1-19 | UCUM codes in a closed table that the project ships. No library. |
| Q6 | The names and MIME types of the model text output and of the container format. | R1-24 | `model` with `application/vnd.scieng.model+json` for the text form. `scng` with `application/vnd.scieng.model` for the container. |
| Q7 | The pilot: which model hosts, and a contract review with the maintainer of `scieng-mcp`? | R1-31 | Two model hosts; one review of the tool contract. |
| Q8 | The scope of `draw`: the full sanitiser set of SVG as data, or a small `draw` plus an `svg` vocabulary? | R1-15 | A small `draw` plus an `svg` vocabulary. |
| Q9 | Build the stream form now, or reserve it only? | R1-25 | Reserve only (see Q11). Build when a large source passes `maxSourceBytes`. |
| Q10 | Comments: a core `comment` node, or a loss code for each vocabulary? | R1-17 | A core `comment` node, because SysML v2 treats comments as model elements. |

## 6. Completeness check: ID to theme

109 IDs, each in exactly one theme.

| ID | Theme | ID | Theme | ID | Theme |
|---|---|---|---|---|---|
| H-01 | R1-04 | C-01 | R1-01 | F-01 | R1-18 |
| H-02 | R1-02 | C-02 | R1-20 | F-02 | R1-01 |
| H-03 | R1-03 | C-03 | R1-02 | F-03 | R1-22 |
| H-04 | R1-05 | C-04 | R1-09 | F-04 | R1-22 |
| H-05 | R1-06 | C-05 | R1-08 | F-05 | R1-23 |
| H-06 | R1-08 | C-06 | R1-19 | F-06 | R1-25 |
| H-07 | R1-09 | C-07 | R1-15 | F-07 | R1-25 |
| H-08 | R1-10 | C-08 | R1-28 | F-08 | R1-27 |
| H-09 | R1-05 | C-09 | R1-11 | F-09 | R1-13 |
| H-10 | R1-11 | C-10 | R1-11 | F-10 | R1-26 |
| H-11 | R1-23 | C-11 | R1-10 | F-11 | R1-19 |
| H-12 | R1-23 | C-12 | R1-14 | F-12 | R1-19 |
| H-13 | R1-23 | C-13 | R1-01 | F-13 | R1-23 |
| H-14 | R1-23 | C-14 | R1-21 | F-14 | R1-23 |
| H-15 | R1-03 | C-15 | R1-19 | F-15 | R1-18 |
| H-16 | R1-14 | C-16 | R1-13 | F-16 | R1-18 |
| H-17 | R1-13 | C-17 | R1-07 | F-17 | R1-32 |
| H-18 | R1-12 | C-18 | R1-16 | F-18 | R1-11 |
| H-19 | R1-10 | C-19 | R1-03 | F-19 | R1-07 |
| H-20 | R1-12 | C-20 | R1-18 | | |
| H-21 | R1-01 | C-21 | R1-30 | | |
| H-22 | R1-06 | C-22 | R1-26 | | |
| H-23 | R1-18 | C-23 | R1-20 | | |
| H-24 | R1-12 | C-24 | R1-21 | | |
| H-25 | R1-10 | | | | |

| ID | Theme | ID | Theme |
|---|---|---|---|
| V-01 | R1-04 | P-01 | R1-03 |
| V-02 | R1-15 | P-02 | R1-29 |
| V-03 | R1-15 | P-03 | R1-32 |
| V-04 | R1-15 | P-04 | R1-28 |
| V-05 | R1-17 | P-05 | R1-30 |
| V-06 | R1-16 | P-06 | R1-30 |
| V-07 | R1-07 | P-07 | R1-24 |
| V-08 | R1-07 | P-08 | R1-24 |
| V-09 | R1-24 | P-09 | R1-32 |
| V-10 | R1-02 | P-10 | R1-31 |
| V-11 | R1-19 | P-11 | R1-31 |
| V-12 | R1-04 | P-12 | R1-28 |
| V-13 | R1-15 | P-13 | R1-16 |
| V-14 | R1-15 | P-14 | R1-19 |
| V-15 | R1-14 | P-15 | R1-03 |
| V-16 | R1-08 | P-16 | R1-29 |
| V-17 | R1-06 | P-17 | R1-25 |
| V-18 | R1-26 | P-18 | R1-01 |
| V-19 | R1-23 | P-19 | R1-11 |
| V-20 | R1-17 | P-20 | R1-28 |
| | | P-21 | R1-28 |

Counts by reviewer: H 25, C 24, F 19, V 20, P 21. Total 109.

## Part 2: round 2

## 7. Method of round 2

Four adversaries attacked the rewritten design record and the plan in parallel. Each adversary had the same brief with two tasks. The first task was a check of each round-1 theme of its area: closed, partly closed or open. The second task was a search for new problems, above all problems that the rewrite made. Each adversary could not edit the repository. Some adversaries ran proof scripts against Node 22, Bun and the engine.

| Adversary | Prefix | Role | Findings | Critical | High | Medium | Low |
|---|---|---|---|---|---|---|---|
| Security | S2 | Attacks the rewritten design as a hostile input, with proof scripts. | 15 | 0 | 5 | 10 | 0 |
| Consistency | K2 | Reads the rewritten design line by line for contradictions and two readings. | 15 | 0 | 6 | 8 | 1 |
| Coverage and future | V2 | Writes the round-1 sketches again in the new form and tests later formats. | 15 | 0 | 5 | 8 | 2 |
| Plan and gates | P2 | Challenges the new phase order, the gates, the kill criterion and the pilot. | 15 | 0 | 8 | 6 | 1 |
| **Total** | | | **60** | **0** | **24** | **32** | **4** |

The lead merged the 60 findings into 36 themes, R2-01 to R2-36. The rules of section 0 apply. Round 2 had high findings, so the review continues with round 3 (owner decision Q13).

## 8. Round-1 themes after round 2

Each round-1 theme gets the most pessimistic verdict of the round-2 reviewers that checked it. The column "Reviewers" names the verdict of each reviewer. The column "Closed by" names the round-2 themes that close the rest.

| Theme | Verdict after round 2 | Reviewers | Closed by |
|---|---|---|---|
| R1-01 | open | consistency open; security, coverage-future partly; plan-gates closed | R2-01 |
| R1-02 | closed | security, consistency, coverage-future closed | none needed |
| R1-03 | partly closed | security, consistency, plan-gates partly | R2-05, R2-30 |
| R1-04 | partly closed | security, coverage-future partly | R2-16 |
| R1-05 | partly closed | security partly | R2-10, R2-19, R2-29 |
| R1-06 | partly closed | security partly; coverage-future closed | R2-08, R2-09 |
| R1-07 | partly closed | consistency, coverage-future partly | R2-02, R2-06, R2-07, R2-24 |
| R1-08 | partly closed | consistency partly; security, coverage-future closed | R2-18, R2-33 |
| R1-09 | partly closed | security partly; consistency closed | R2-07, R2-13, R2-14 |
| R1-10 | partly closed | security, consistency partly | R2-07, R2-19 |
| R1-11 | partly closed | security, consistency partly; coverage-future, plan-gates closed | R2-14 |
| R1-12 | partly closed | security partly | R2-02 |
| R1-13 | partly closed | consistency, coverage-future partly; security closed | R2-02, R2-03 |
| R1-14 | partly closed | security, consistency partly; coverage-future closed | R2-02, R2-11, R2-17, R2-21 |
| R1-15 | partly closed | consistency, coverage-future partly | R2-11 |
| R1-16 | closed | consistency, coverage-future, plan-gates closed | none needed |
| R1-17 | partly closed | coverage-future partly | R2-31 |
| R1-18 | partly closed | consistency partly; security, coverage-future closed | R2-04, R2-22 |
| R1-19 | partly closed | consistency, coverage-future partly; plan-gates closed | R2-12, R2-21 |
| R1-20 | partly closed | consistency: closed for the order, partly for the bytes | R2-13, R2-23 |
| R1-21 | closed | consistency closed | none needed |
| R1-22 | closed | coverage-future closed | R2-12 removes a test conflict |
| R1-23 | partly closed | security, coverage-future partly | R2-13 |
| R1-24 | partly closed | coverage-future, plan-gates partly | R2-18, R2-19, R2-35 |
| R1-25 | partly closed | coverage-future, plan-gates partly | R2-04, R2-05 |
| R1-26 | closed | consistency (one nit), coverage-future closed | R2-23 fixes the nit |
| R1-27 | partly closed | coverage-future partly | R2-12, R2-16 |
| R1-28 | partly closed | consistency, plan-gates partly | R2-18, R2-33, R2-34, R2-35 |
| R1-29 | partly closed | plan-gates partly | R2-26, R2-27 |
| R1-30 | partly closed | consistency, plan-gates partly | R2-10, R2-24, R2-31 |
| R1-31 | partly closed | plan-gates partly | R2-25, R2-28, R2-33 |
| R1-32 | partly closed | coverage-future, plan-gates partly | R2-18, R2-32, R2-33, R2-35 |

Totals: 1 open, 26 partly closed and 5 closed. Each open or partly closed theme has a round-2 theme that closes the rest in the design record or the plan.

## 9. Round-2 theme index

| Theme | Title | Severity | Reviewers | Evidence | Decision | Phase | Members | Status |
|---|---|---|---|---|---|---|---|---|
| R2-01 | The version rules: dead forward path, the document picks strictness, `0.x` | high | 3 | argued | mitigate | P1 | K2-01, S2-13, V2-06, K2-13 | Mitigated in the design (round 2) |
| R2-02 | The name grammar refuses source names, and `/` is ambiguous | high | 3 | proven | mitigate | P1 | K2-02, S2-11, V2-10, K2-11 | Mitigated in the design (round 2) |
| R2-03 | Generated ids collide and have no text form | high | 1 | argued | mitigate; accept risk (positional ids) | P1 | K2-05 | Mitigated in the design (round 2) |
| R2-04 | The compact profile is a second encoding | high | 2 | proven | mitigate (remove) | P1 | K2-03, V2-03 | Mitigated in the design (round 2) |
| R2-05 | The limits do not fit the engine or the sources | high | 2 | proven | mitigate | P1, P1b | S2-04, K2-04 | Mitigated in the design (round 2) |
| R2-06 | Embed fan-out and the scope of budgets | high | 1 | argued (code-cited) | mitigate | P1, P4 | S2-01 | Mitigated in the design (round 2) |
| R2-07 | Two places for one fact: embed text and tree, level digest, kept derived values | high | 2 | argued | mitigate | P1 | V2-02, S2-10 | Mitigated in the design (round 2) |
| R2-08 | Active content: a denylist on a declared type | high | 1 | argued (code-cited) | mitigate | P1, P4 | S2-02 | Mitigated in the design (round 2) |
| R2-09 | URLs: an input rule on one value type | high | 1 | argued (code-cited) | mitigate | P1 | S2-03 | Mitigated in the design (round 2) |
| R2-10 | The security gates come after the hostile input | high | 2 | argued (code-cited) | mitigate | plan | S2-05, P2-07 | Mitigated in the plan (round 2) |
| R2-11 | The writer level rule drops source layouts; the level form has gaps | high | 2 | argued (code-cited) | mitigate | P1, P6 | V2-01, K2-10, V2-14, V2-15 | Mitigated in the design (round 2) |
| R2-12 | Time as int64 counts only | high | 1 | argued (arithmetic, code-cited) | mitigate | P1, P3 | V2-04 | Mitigated in the design (round 2) |
| R2-13 | The container header is not forward-compatible; byte rules are wrong | high | 2 | proven | mitigate | P1 | V2-05, S2-06, S2-07 | Mitigated in the design (round 2) |
| R2-14 | The scanner, number lexemes and canonical texts | medium | 2 | proven | mitigate | P1 | S2-08, S2-09, K2-08 | Mitigated in the design (round 2) |
| R2-15 | Document text for a model host, in volume | medium | 1 | argued | mitigate | P1 | S2-12 | Mitigated in the design (round 2) |
| R2-16 | The expansion count, repeats, instancing and DXF semantics | medium | 2 | proven | mitigate | P1, P6 | S2-14, V2-09, V2-08 | Mitigated in the design (round 2) |
| R2-17 | References into opaque subtrees | medium | 1 | argued | mitigate | P1 | S2-15 | Mitigated in the design (round 2) |
| R2-18 | The views are not functions of the model alone; `json` differs by type | high | 2 | proven | mitigate | P1, P2 | K2-06, V2-11, V2-12 | Mitigated in the design (round 2) |
| R2-19 | Document data chooses an engine budget | medium | 2 | argued | mitigate | P1 | K2-14, V2-13 | Mitigated in the design (round 2) |
| R2-20 | Omitted empty lists change the meaning of arrays | medium | 1 | argued | mitigate | P1 | K2-07 | Mitigated in the design (round 2) |
| R2-21 | Unit arithmetic, `dB` and units for each coordinate | medium | 2 | argued (code-cited) | mitigate | P1, P3 | K2-09, V2-07 | Mitigated in the design (round 2) |
| R2-22 | Core forms and base vocabularies overlap; prefixes can be rebound | medium | 1 | argued | mitigate | P1 | K2-12 | Mitigated in the design (round 2) |
| R2-23 | Smaller contradictions | low | 1 | argued | mitigate | P1 | K2-15 | Mitigated in the design (round 2) |
| R2-24 | A model of opaque content or of its own embed passes the gates | high | 1 | argued (code-cited) | mitigate | plan, P1 | P2-01 | Mitigated in the design and the plan (round 2) |
| R2-25 | The kill criterion fires late, on the easy path, after the data | high | 1 | proven | mitigate | plan | P2-02 | Mitigated in the plan (round 2) |
| R2-26 | P1b checks the prototype core outside CI | high | 1 | argued (code-cited) | mitigate | plan | P2-03 | Mitigated in the plan (round 2) |
| R2-27 | The slice is thin, the freeze precedes the producers, and the freeze test is wrong | high | 1 | argued | mitigate | plan, P1 | P2-04, P2-05 | Mitigated in the design and the plan (round 2) |
| R2-28 | The pilot cannot be measured | high | 1 | argued | mitigate | plan | P2-06 | Mitigated in the plan (round 2) |
| R2-29 | Limit parity cannot be measured | high | 1 | proven | mitigate | P1, plan | P2-08 | Mitigated in the design and the plan (round 2) |
| R2-30 | The crash gates can pass while the crashes stay | medium | 1 | proven | mitigate | P1 | P2-09 | Mitigated in the design and the plan (round 2) |
| R2-31 | Source coverage has no meaning for line and binary formats | medium | 2 | argued (code-cited) | mitigate | P1, P2 to P6 | P2-10 | Mitigated in the design and the plan (round 2) |
| R2-32 | The upkeep of the views is permanent and can drift | medium | 1 | proven | mitigate | plan | P2-11 | Mitigated in the plan (round 2) |
| R2-33 | Current-code items and plan tests have no place in the order | medium | 1 | proven | mitigate | plan | P2-12 | Mitigated in the plan (round 2) |
| R2-34 | The roadmap scope cells drift | low | 1 | argued (code-cited) | mitigate | plan | P2-13 | Mitigated in the plan (round 2) |
| R2-35 | The release and no-go paths | medium | 1 | argued | mitigate | plan | P2-14 | Mitigated in the design and the plan (round 2) |
| R2-36 | P3 and P4 in parallel can both claim one core version | medium | 1 | argued | mitigate | plan | P2-15 | Mitigated in the plan (round 2) |

Severity summary of round 2: 20 high, 14 medium and 2 low themes. No theme is critical. R2-31 has two reviewers, because the coverage-future reviewer also found the gap in its R1-17 verdict.

## 10. Round-2 themes in detail

Each theme gives its members, its evidence, the failure, the decision with its reason, the mitigation, the phase, the test and the status. A section number names a section of the design record.

### R2-01 The version rules: dead forward path, the document picks strictness, `0.x`

- Members: K2-01 (high), S2-13 (medium), V2-06 (medium), K2-13 (medium).
- Evidence: argued. The counter-example `cx01-version.json` follows the round-1 rule and an old reader refuses it.
- Failure: `minVersion` was the lowest version that holds each word, so each new optional word refused each old reader. The forward path of round 1 thus worked only for documents that broke the rule. A document that claims version 0.99 turns the strict check into warnings. A field that changes the meaning depends on the writer to list it. In `0.x`, "same major" covers each version. A reserved footer index refused old readers with no need.
- Decision: mitigate. The version rule is the most expensive rule to change later.
- Conflict: S2-13 proposes a critical mark in the name of each later field, as the PNG chunk bit. K2-01 proposes a reader table. The lead picks the reader table. Reason: a minor version adds only fields that a reader can ignore, or new values of closed lists. An old reader refuses an unknown value of a closed list, so no mark is needed.
- Mitigation (section 9): two periods. Before the freeze, each `0.y` is a breaking version, and a reader reads only its own version. From 1.0, a reader table with six rows. A document can raise strictness only. `minVersion` covers kinds, closed-list values and reserved features, never optional fields. Section 18 gives the action of a v1 reader for each reserved name.
- Phase: P1.
- Test: A 0.1 reader refuses a 0.2 document. A 1.0 reader reads a 1.1 document with one new optional field, with one warning. A 1.1 reader gives `E_INPUT` for a 1.0 document with an unknown field. A 1.0 reader refuses a 1.1 document with an unknown closed-list value, and the message names the value. A 1.0 reader reads a container with the footer flag, with one warning.
- Status: mitigated in the design (round 2).

### R2-02 The name grammar refuses source names, and `/` is ambiguous

- Members: K2-02 (high), S2-11 (medium), V2-10 (medium), K2-11 (medium).
- Evidence: proven. The DOT source with `می‌خواهم`, `👩‍💻` and the two forms of `café` renders to `json` today with 4 nodes and no warning. The round-1 grammar refuses U+200C and U+200D and merges the two `café` nodes. NBSP, U+3164, U+2800 and Cyrillic look-alikes pass the round-1 grammar.
- Failure: the views cannot stay as now. Invisible twins and look-alike ids remain. Unassigned code points make Node and Bun disagree. `a/b` is a local id or a scope reference. A loss path can be an id or a pointer.
- Decision: mitigate.
- Conflict: S2-11 proposes more refused categories and a confusable warning. K2-02 proposes separate grammars for ids and keys. The lead picks ASCII ids and exact keys. Reason: one rule removes the invisible twins, the look-alikes and the dependence on the Unicode version. Keys stay exact for the views.
- Mitigation (sections 3, 4, 11 and 14): an id is ASCII, at most 1,024 characters. A key is any text of the source, compared by code point. A scope reference is the object `{up, id}`. A loss path is `{id}` or `{pointer}`. Each version refusal inside an embed gives a local `core:error`.
- Phase: P1.
- Test: The DOT probe returns to the same `json` bytes through the model. A 300-character DOT name returns. The 11 hostile ids of the security probe each give `E_INPUT`. A fence with a node `a/b` and a sibling embed `a` with a node `b` has one reading.
- Status: mitigated in the design (round 2).

### R2-03 Generated ids collide and have no text form

- Members: K2-05 (high).
- Evidence: argued (`cx05-genid.txt`).
- Failure: the id function had no parent input, so two SysML usages `engine` in two definitions got one id. The text form was not defined, so two implementations gave different ids. One new XYZ atom moved each later id, against the claim of round 1.
- Decision: mitigate the collision and the text form. Accept the risk of positional ids for elements with no key. Reason: for XYZ the index is the identity in the source. A content hash changes on each edit and costs tokens.
- Mitigation (section 3): five rules. A key that is unique in the scope is the id. Otherwise the id is a path form with the parent id and an escape. An element with no key has an index. A path form over 1,024 characters becomes a hash form.
- Phase: P1.
- Test: The SysML pair validates with two ids. Two implementations of the written function give byte-equal ids on the corpus. A new node in a DOT file changes no id of another node.
- Status: mitigated in the design (round 2), with one accepted risk.

### R2-04 The compact profile is a second encoding

- Members: K2-03 (high), V2-03 (high).
- Evidence: proven. A 10 MiB DOT source with 300,000 nodes and 607,543 edges gave 70.4 MiB of element-form model with no positions and 164 MiB with positions.
- Failure: the compact profile had no rules for `equal`, references into table rows, `refKind`, loss paths or the header. Round 1 itself rejected a second encoding. Yet large graphs fit the limits only through the profile.
- Decision: mitigate through removal (Q14). Reason: the 13 views already give the small form to a model host (Q2). Large models go through the limits of R2-05 and the container.
- Mitigation (sections 15 and 17, and the rejected options): one encoding. The size problem goes to R2-05.
- Phase: P1.
- Test: The manifest has no compact profile. The kill criterion measures the model text against the view text (R2-25).
- Status: mitigated in the design (round 2).

### R2-05 The limits do not fit the engine or the sources

- Members: S2-04 (high), K2-04 (high).
- Evidence: proven. 64 MiB of empty objects took 1,429 MiB of heap and 24.5 s of `JSON.parse` on Node 22, and 1,090 MiB and 1.4 s on Bun. A worker with a 64 MiB heap limit kept 1,536 MiB of `Uint8Array`. An XYZ source gave a schema 15.9 times its size. `dot` to `json` accepted 1,000 nested subgraphs.
- Failure: `maxSourceBytes` runs before the worker, so 64 MiB could not be reached. The element count saw 22 million objects as one element. Typed arrays are outside the heap limit, so a batch could hold four times its budget. The engine could write a model that it refuses to read.
- Decision: mitigate.
- Conflict: S2-04 keeps `maxSourceBytes` for the model unless a benchmark proves more. K2-04 asks for write and read limits that agree. The lead takes both: an own key, a benchmark on both runtimes, and the same check on write.
- Mitigation (section 17): `maxModelBytes` in the check before the worker. The scanner counts `maxJsonValues` and the JSON depth before `JSON.parse`. `maxArrayBytes` is an explicit counter, and the worker heap gets `maxMemoryMb` minus that value (Q18). The writer checks the reader limits. `maxModelDepth` counts in each scope. P1b measures the ratio of model to source for each type.
- Phase: P1 (rules), P1b (ratios).
- Test: 64 MiB of empty objects gives `E_LIMIT` from the scanner in under 1 s, with no `JSON.parse`. A container with 1 GiB of declared `decodedLength` stays under the peak memory that the test measures. For each corpus type at `maxSourceBytes`, the model write and the model read give the same result.
- Status: mitigated in the design (round 2).

### R2-06 Embed fan-out and the scope of budgets

- Members: S2-01 (high).
- Evidence: argued (code-cited: engine design lines 3966, 4100 and 4267; `src/markdown/document.ts:12`).
- Failure: no limit counted embeds, and each embed had its own time limit of 60 s. 10 MiB of small embeds thus gave about 100,000 renders. The budgets did not say whether they apply to each scope or to the document.
- Decision: mitigate.
- Mitigation (sections 11 and 17): `maxEmbeds` 64, counted before the first render. One worker, one `timeoutMs` and one `maxMemoryMb` for the document. Each budget applies to the whole document. Only the model depth counts in each scope. Each byte of embedded text counts once.
- Phase: P1 (rules), P4 (Markdown and ipynb).
- Test: 65 embeds give `E_LIMIT` before any stage starts. 64 looping `tikz` embeds stop at one `timeoutMs` in total. Two embed scopes with 300,000 instances each give `E_LIMIT`.
- Status: mitigated in the design (round 2).

### R2-07 Two places for one fact: embed text and tree, level digest, kept derived values

- Members: V2-02 (high), S2-10 (medium).
- Evidence: argued (sketch `s3-markdown-embed.v2.json`).
- Failure: an embed held its text and its parsed tree. The SVG used the text, and the `json` view used the tree. A digest let a document attach a drawing. A derived value that the engine cannot compute went out as engine data. The scope fields were not in the element table.
- Decision: mitigate.
- Conflict: S2-10 proposes to lower again always, with no reuse of a stored level. V2-01 proposes to use the lowest current level. The lead picks V2-01 in R2-11. Reason: a level is content, as an SVG file is, and passes each check and sanitiser. The digest only finds a stale level.
- Mitigation (sections 2, 10, 11 and 12): the text of an embed is the one source of truth, and its tree is derived. The `core:embed` form is in the element table. Each derivable prop names its engine function, so the engine computes each derived value.
- Phase: P1.
- Test: An embed whose text says `a->b` and whose tree says `x->y` gives the same graph in `svg` and in `json`, with one warning. An embed with no text renders from its tree. A document that marks a prop with no engine function as derived gives `E_INPUT`.
- Status: mitigated in the design (round 2).

### R2-08 Active content: a denylist on a declared type

- Members: S2-02 (high).
- Evidence: argued (code-cited: `src/svg/safe.ts:269` is the only content sanitiser; `src/ipynb/reader.ts:21` uses an allowlist).
- Failure: the list left out `text/javascript`, `application/xhtml+xml` and XML with a style sheet. The list had no rule for case or parameters. The engine has no HTML sanitiser. An embedded `html` source conflicted with the user page of the `html` pipeline.
- Decision: mitigate.
- Mitigation (section 11): an allowlist. Four raster types as `data:` images with a signature check, and `image/svg+xml` through `sanitizeSvg`. Each other type is escaped text. The type is matched in lower case with no parameters. An embedded `html` source becomes the outline of `doc` or escaped text.
- Phase: P1 (rules), P4 (ipynb outputs).
- Test: For each of `text/javascript`, `TEXT/HTML;x=1`, `application/xhtml+xml`, `text/xml` with `xml-stylesheet` and `text/plain`, content `<script>` renders to `html`, `svg`, `pdf` and `png`. No output holds an unescaped `<script`, and the browser test records no script run.
- Status: mitigated in the design (round 2).

### R2-09 URLs: an input rule on one value type

- Members: S2-03 (high).
- Evidence: argued (code-cited: decision record lines 214 and 284; engine design Security table).
- Failure: only values of type `url` passed the rules. A URL in a string, a style text or an open slot passed. The model SVG writer was not in the list of `sanitizeSvg` users. The scheme list was not given.
- Decision: mitigate. The control becomes an output rule.
- Mitigation (section 11): each model SVG goes through `sanitizeSvg`, which checks CSS loads. Each model HTML page carries the engine-page CSP. The scheme list is closed.
- Phase: P1 (rules), security gates (tests).
- Test: A model with a URL to `127.0.0.1:9` in each string prop, open slot, `style` text and `svg:style` text renders to each format with `allowNetwork: none`. No request is recorded, and the SVG holds no `url(` other than a fragment.
- Status: mitigated in the design (round 2).

### R2-10 The security gates come after the hostile input

- Members: S2-05 (high), P2-07 (high).
- Evidence: argued (code-cited: plan lines 23, 30, 35 and 40; `src/fits/image.ts:5`).
- Failure: the slice opened a model input to SVG, and the container input came in P3. Limit parity and the tests of no network and no script came only in P5. The escaping issue #284 had no place before the slice.
- Decision: mitigate.
- Mitigation (plan; design section 16): a step "Security gates" before the slice runs each security test on the model test route. #284 and #285 come before it. The model input stays a test route, out of `INPUT_TYPES` and `capabilities()`, until P5 (Q17).
- Phase: plan.
- Test: The release guard fails when `INPUT_TYPES` holds a model type before the P5 issue closes. A slice test renders a model with a hostile key and gets escaped SVG.
- Status: mitigated in the plan (round 2).

### R2-11 The writer level rule drops source layouts; the level form has gaps

- Members: V2-01 (high), K2-10 (medium), V2-14 (low), V2-15 (low).
- Evidence: argued (code-cited: `src/bpmn/di.ts:251`; sketches s2, s2c and s5).
- Failure: "the highest level that it can lower" made the BPMN writer drop the DI layout for a Graphviz layout. Hand edits of a drawing never rendered. The digest had no field and no input. The rule gave two winners. The placeholder held a reference into another level. `from` was one id in one place and 16 positions in another. Two BPMN diagrams paired by list position. `W_STALE_LEVEL` was no code of the engine.
- Decision: mitigate.
- Mitigation (sections 2, 8 and 10): a level entry has `origin`, `digest` and `view`. The digest input is the JCS text of the meaning tree, with the provenance fields left out. A writer takes the lowest current level. A level from the source is always current. The placeholder uses `from`, and `from` is a list of up to 16 links. Each vocabulary declares its level names. A stale level gives the loss record `core:staleLevel`. Layout is never `data`.
- Phase: P1 (rules), P6 (TikZ, DXF).
- Test: `positions.bpmn` to the model to SVG equals the DI render. A drawing level edited by hand renders as edited. An edited meaning label gives a new lowering and the loss record. A two-diagram BPMN file with a task in diagram 2 only returns with each box in its diagram.
- Status: mitigated in the design (round 2).

### R2-12 Time as int64 counts only

- Members: V2-04 (high).
- Evidence: argued (arithmetic: 6.4 × 10^22 ps since year 0 is more than 2^63; code-cited: `src/cdf/records.ts:37`).
- Failure: CDF EPOCH16 does not fit int64 counts. CDF_EPOCH, FITS MJD and USD time codes have fractions. The reserved sampled value needed one time axis for each attribute.
- Decision: mitigate before the names freeze.
- Mitigation (sections 6 and 18): a `tick` with a ratio. Three forms of coordinates: int64 counts, float64 values, and a pair of seconds and picoseconds. The sampled value permits inline times or an axis reference.
- Phase: P1 (rules), P3 (readers).
- Test: The EPOCH16 values of the CDF corpus return exactly. A float64 MJD time axis validates. A USD-like attribute with the times 0, 1.5 and 3 fits with no axis name collision.
- Status: mitigated in the design (round 2).

### R2-13 The container header is not forward-compatible; byte rules are wrong

- Members: V2-05 (high), S2-06 (medium), S2-07 (medium).
- Evidence: proven. `poly.py` gives a container that obeys each byte rule and that `zipfile` opens. `codec.mjs` gives a 686:1 middle buffer from two `deflate` steps. `align.mjs` shows a `RangeError` for a view of `subarray(3)`.
- Failure: the header had no version and no flags, so a footer could not come as a minor version. The polyglot claim was false. A codec chain was bounded only at its last step. "Named exactly once" conflicted with interleaved columns. The alignment and big-endian claims were false for typed arrays.
- Decision: mitigate.
- Mitigation (sections 15 and 18): a 64-byte header with a version, critical and ignorable flags and three regions. The polyglot claim goes, and hosts use `nosniff`. At most one codec in v1. Disjoint byte ranges replace "named once". Each chunk starts at a multiple of 64. A misaligned or big-endian chunk is read through a `DataView` or one counted copy.
- Phase: P1 (design), the slice (first producer).
- Test: A file with an unknown critical flag gives `E_UNSUPPORTED` that names the flag. Two codecs give `E_UNSUPPORTED`. A container passed as `buf.subarray(3)` validates with the same result as the aligned buffer. Two columns with overlapping fields give `E_INPUT`.
- Status: mitigated in the design (round 2).

### R2-14 The scanner, number lexemes and canonical texts

- Members: S2-08 (medium), S2-09 (medium), K2-08 (medium).
- Evidence: proven (`rules.ts`: a key with `\u0065` passes a lexeme compare; `-0` and `-1e-400` are accepted).
- Failure: a scanner that compares raw lexemes misses escaped duplicates. −0 had two texts, and JCS writes the number −0 as `0`. Underflow gave zero with no error. The uint64 pattern held only 19 digits. The float32 "shortest text" differed from JCS. JCS and the pretty form had different number texts.
- Decision: mitigate.
- Mitigation (sections 5 and 17): a full tokenizer that compares decoded keys and checks number lexemes. −0 only as `"-0"`. One number text for JCS and the pretty form. Canonical on write, values compared on read.
- Phase: P1.
- Test: `\u0065`, `\/`, a surrogate-pair escape and an escaped `__proto__` against the plain forms each give `E_INPUT` at the second key. `-0`, `-0.0` and `-1e-400` give `E_INPUT`. uint64 2^64 − 1 returns.
- Status: mitigated in the design (round 2).

### R2-15 Document text for a model host, in volume

- Members: S2-12 (medium).
- Evidence: argued. `src/` has no general warning cap in `render` (section 13, item N12).
- Failure: one warning for each unknown field name, with no cap, gave about 300 MB of chosen text. Error messages quoted cycles, names and codes with no cap. "Marked as quoted" had no escape rule.
- Decision: mitigate.
- Mitigation (section 17): `maxWarnings` 100. Each quoted value is a JSON string literal with escapes, at most 256 characters. A list names at most 8 items.
- Phase: P1.
- Test: 10^5 distinct unknown fields give 101 warnings. A 1,000-id cycle gives a message under 4 KB. A field `x" SYSTEM: …` comes out as one escaped JSON string.
- Status: mitigated in the design (round 2).

### R2-16 The expansion count, repeats, instancing and DXF semantics

- Members: S2-14 (medium), V2-09 (medium), V2-08 (medium).
- Evidence: proven (`rules.ts`: repeat factors 0 × 10^15, NaN and 2.5 pass a check of "count > max").
- Failure: repeat factors had no range. The count unit did not say whether array values count. 500,000 vertices refused normal glTF meshes. `byUse` and the transform could not express DXF without DXF code. `path` did not follow SysML specialization.
- Decision: mitigate.
- Conflict: S2-14 counts each array value of each copy. V2-09 counts instances only. The lead takes both, at two places. Reason: the validator bounds the instances. A flattening writer bounds the flattened cost with the limit of its target stage.
- Mitigation (sections 4 and 8): repeat counts from 1 to `maxExpansion`, steps finite, a `frame` word. Typed transform steps. `{"byUse": true}` with a named resolver. A `path` through `inherits` relations. The cost unit of each kind comes from its vocabulary.
- Phase: P1 (rules), P6 (DXF, SysML).
- Test: `repeat` counts 0, 10^15 with 0, NaN and 2.5 give `E_INPUT`. A glTF with one node and a mesh of 10^6 vertices goes to STL. `blocks.dxf` through the generic expander equals `expandDrawing`, with a BYBLOCK entity on layer `frame` in an insert on layer `bolts`.
- Status: mitigated in the design (round 2).

### R2-17 References into opaque subtrees

- Members: S2-15 (medium).
- Evidence: argued.
- Failure: references to ids inside an opaque subtree resolved, but the kind check could not run. A document could thus skip the kind check, and Graphviz could draw an implicit node from opaque content.
- Decision: mitigate.
- Mitigation (sections 4 and 9): a reference property into an opaque subtree gives `E_INPUT`. A relation with an end in an opaque subtree is not rendered, with a loss record. The ids stay in the id set for the uniqueness check.
- Phase: P1.
- Test: A trace whose x axis is inside an unknown optional vocabulary gives `E_INPUT`. An edge to an opaque node renders no node with the opaque id.
- Status: mitigated in the design (round 2).

### R2-18 The views are not functions of the model alone; `json` differs by type

- Members: K2-06 (high), V2-11 (medium), V2-12 (medium).
- Evidence: proven (the `waveform` and `plot` schemas require `line`; `map` requires `projection`).
- Failure: the views need options that a model input never applies, and positions that a model can lack. "A new `json` pair writes the model only" gave `json` two meanings by input type.
- Decision: mitigate.
- Mitigation (sections 13 and 16): `view(model, request)` with the caller options or the recorded request as defaults only. A view needs a model of its source type with the required positions, else `E_UNSUPPORTED`. A new type gets a `model` pair and a `json` pair only when a view fits (Q20).
- Phase: P1 (rule), P2 (projections).
- Test: For each `*:json` pair with options, `json(source, opts)` equals the view of `model(source, opts)` with no caller options. `stl` to `json` gives the `solid` view or `E_UNSUPPORTED`.
- Status: mitigated in the design (round 2).

### R2-19 Document data chooses an engine budget

- Members: K2-14 (medium), V2-13 (medium).
- Evidence: argued.
- Failure: "the budget of each array comes from the type that made it" let `source.type`, a header field, choose the budget.
- Decision: mitigate.
- Mitigation (sections 8 and 17): the budget is the model limits and the limits of each stage that renders. Mandatory ranges belong to the vocabulary and the kind.
- Phase: P1.
- Test: A model with `source.type` `step` and an array of 10^7 values on a `graph:` kind gives `E_LIMIT`.
- Status: mitigated in the design (round 2).

### R2-20 Omitted empty lists change the meaning of arrays

- Members: K2-07 (medium).
- Evidence: argued (`cx07-empty.json`).
- Failure: a CSV with no rows lost `values: []` and became an array with no values. A scalar and a missing shape had one text.
- Decision: mitigate.
- Mitigation (sections 2 and 7): `values`, `shape`, `dims` and `ends` keep an empty list.
- Phase: P1.
- Test: A CSV with no rows returns and renders. A rank-0 array returns.
- Status: mitigated in the design (round 2).

### R2-21 Unit arithmetic, `dB` and units for each coordinate

- Members: K2-09 (medium), V2-07 (medium).
- Evidence: argued (code-cited: `src/plot/touchstone.ts:76` uses `10^(a / 20)`).
- Failure: a unit row could not tell 10·lg from 20·lg. The order of the affine operations was open. A closed table and the UCUM grammar gave two readings. "step" had three meanings. A unit was a reference target in one place and a code in another. A `_part` axis had no field for two units.
- Decision: mitigate.
- Mitigation (sections 4 and 6): `k` comes from the quantity, `power` or `field`. Fixed formulas in float64. A code is one row, with no grammar. `tick` replaces the unit step. `units` on a part axis. Frames apply to arrays too. The UCUM fact on `B` and `B[V]` is marked unverified.
- Phase: P1 (rules), P3 (table and readers).
- Test: `filter-db.snp` to the model, then a conversion through the table to MA, equals `filter-ma.snp`. A VCD dump of 10 ps returns to the same `waveform` view bytes.
- Status: mitigated in the design (round 2).

### R2-22 Core forms and base vocabularies overlap; prefixes can be rebound

- Members: K2-12 (medium).
- Evidence: argued.
- Failure: axes and tables were core forms and also `data:` kinds. `use` and `comment` had no prefix. A document could bind `core` or `data` to another id.
- Decision: mitigate.
- Mitigation (sections 2, 3, 7 and 8): each core kind has the prefix `core`. Axes and tables are core forms and version with the core. The core and base prefixes bind only to the ids of the project.
- Phase: P1.
- Test: A document that binds `core` or `graph` to another id gives `E_INPUT`.
- Status: mitigated in the design (round 2).

### R2-23 Smaller contradictions

- Members: K2-15 (low).
- Evidence: argued.
- Failure: FITS and CDF used two conventions for one Fortran order. Only the section start was aligned. G5 asked for a key for each limit. The reserved table left out complex types. A column could come with no line. The "product of 0 and 2^60" claim depended on another row. The compact budgets differed.
- Decision: mitigate.
- Mitigation (sections 7, 14, 15, 17 and 18): both readers reverse the dimensions. Each chunk is aligned. G5 keys only the limits that a caller can change. Complex types are in section 18. A column comes only with a line. The shape `[0, 2^60]` fails the dimension row. The compact profile is gone (R2-04).
- Phase: P1.
- Test: Docs check, and the array-order test of R1-20 for CDF.
- Status: mitigated in the design (round 2).

### R2-24 A model of opaque content or of its own embed passes the gates

- Members: P2-01 (high).
- Evidence: argued (code-cited: decision record line 275, plan lines 23, 27 to 31 and 36).
- Failure: a slice writer could embed the whole DOT source. The SVG equivalence, the coverage walk and the lossless return then pass. The opaque budget applied only in P6.
- Decision: mitigate.
- Mitigation (design sections 11 and 14; plan gates): the root is never an embed. A writer embeds only a source that the input holds. The opaque budget and a loss budget apply from the slice. Embed text counts as opaque. A model place is typed. No projection module imports a reader.
- Phase: plan, P1.
- Test: Three cheat documents (a root self-embed, one opaque element, all loss records) fail the slice gate. The import-graph test fails when a projection module imports a reader.
- Status: mitigated in the design and the plan (round 2).

### R2-25 The kill criterion fires late, on the easy path, after the data

- Members: P2-02 (high).
- Evidence: proven (`trials/t7-universal-fit/results.json`: graph 1.48 to 2.93 times, molecule 3.11 to 5.01 times, drawing 2.39 to 3.78 times).
- Failure: the owner signed the criterion after the numbers. The size stop of 3 times could not fire on graph. P1b had no stop. "Core change" had no definition and no baseline.
- Decision: mitigate.
- Mitigation (plan): the owner signs before P1. Four rows: P1b changes over 5, slice changes over 3, the pilot bound under 60 %, and the size over 6 times on all 177 samples. A core change is a manifest diff against the P1 snapshot (Q15).
- Phase: plan.
- Test: A test prints the four numbers from committed data. A docs test fails when the kill commit is later than the first commit of P1.
- Status: mitigated in the plan (round 2).

### R2-26 P1b checks the prototype core outside CI

- Members: P2-03 (high).
- Evidence: argued (code-cited: `trials/t7-universal-fit/core.ts:4,34,40`; `tsconfig.json` covers only `src` and `test`).
- Failure: P1b mapped the types into the prototype of round 0. The prototype has the old levels and loss records, and no CI job runs it.
- Decision: mitigate.
- Mitigation (plan): P1b maps into the P1 core of `src/` as a CI test in `test/model/fit2/`, with zero `BEND:` notes. The prototype takes no part.
- Phase: plan.
- Test: `test/model/fit2` runs one case for each entry of `INPUT_TYPES`. A test fails when an entry has no case or a mapping holds `BEND`.
- Status: mitigated in the plan (round 2).

### R2-27 The slice is thin, the freeze precedes the producers, and the freeze test is wrong

- Members: P2-04 (high), P2-05 (high).
- Evidence: argued.
- Failure: the graph slice used no container, embed, level or loss record, but the freeze fixed them. The freeze test compared only field names. The test also forbade the planned minor additions, such as `ragged`.
- Decision: mitigate.
- Conflict: P2-04 offers a risky slice or a freeze for each area. The lead picks the risky slice, and each core entry with no use before the freeze becomes a reserved name (Q16). Reason: a freeze for each area leaves core fields open after 1.0. A reserved name comes later as a clean minor version.
- Mitigation (plan; design sections 9 and 18): a slice of five parts covers embeds, the container, loss records and levels. `core:use` is expected to stay reserved until P6. A manifest from `src/` holds rule ids, codes, grammars, constants, MIME types and limit keys. An add passes with a raised minor version.
- Phase: plan, P1.
- Test: A test pull request that changes the alignment constant fails. A test pull request that adds `ragged` with core 1.1 passes.
- Status: mitigated in the design and the plan (round 2).

### R2-28 The pilot cannot be measured

- Members: P2-06 (high).
- Evidence: argued (Wilson interval at 14 of 20: about 48 % to 85 %).
- Failure: the vocabularies were not named and did not exist at pilot time. An invented vocabulary passed with warnings. Nobody ran the pilot. Constrained decoding made validity close to 100 %, and no arm was chosen.
- Decision: mitigate.
- Mitigation (plan): the lead runs the pilot with committed prompts and scoring. Five vocabularies that P1 defines. Two arms of 50 documents. Warnings of an unknown vocabulary or field count as invalid. The kill uses the lower bound of the first arm.
- Phase: plan.
- Test: A CI test scores the committed outputs again, offline. A document with an invented vocabulary counts as invalid.
- Status: mitigated in the plan (round 2).

### R2-29 Limit parity cannot be measured

- Members: P2-08 (high).
- Evidence: proven. The engine design has one table row with `E_LIMIT`. `src/` has 180 distinct `MAX_*` constants and 292 `E_LIMIT` lines in 92 files. `RenderError` has no limit field (`src/errors.ts:29-43`).
- Failure: the gate had no list to iterate and no field to compare. The refactor to one limit function had no phase.
- Decision: mitigate.
- Mitigation (design section 17; plan): a registry `LIMITS` and a field `limit` on `RenderError`. Each phase moves the stages that it touches. The parity test iterates the registry.
- Phase: P1 (registry), security gates and each later phase (moves).
- Test: A source scan fails when an `E_LIMIT` site passes no registered id. The parity test iterates `LIMITS`.
- Status: mitigated in the design and the plan (round 2).

### R2-30 The crash gates can pass while the crashes stay

- Members: P2-09 (medium).
- Evidence: proven (`bis.mjs`: `JSON.stringify` of a parsed nested document throws at depth 4,167 on Node 22 and at 40,000 on Bun).
- Failure: a test at depth 256 and 257 passes with a recursive walk. A writer that calls `JSON.stringify` crashes deeper. One bad file for each rule id left 9 of 10 name slots untested.
- Decision: mitigate.
- Mitigation (design section 17; plan gates): `maxModelDepth` has the range 1 to 1,024. No writer stringifies a whole document. A test at depth 10^5 in a worker. One bad file for each rule and slot. A fuzz dictionary with prototype names, and amplifiers.
- Phase: P1.
- Test: `test/model/deep.test.ts` gets `E_LIMIT` at depth 10^5 with the maximum setting. A test maps each rule and slot to a bad file.
- Status: mitigated in the design and the plan (round 2).

### R2-31 Source coverage has no meaning for line and binary formats

- Members: P2-10 (medium). The coverage-future reviewer found the same gap in its verdict on R1-17.
- Evidence: argued (code-cited: `BINARY_INPUT_TYPES` of `src/types.ts:65`).
- Failure: "each element, attribute and text" has no meaning for FITS, CDF or binary STL. For line formats, the reader's own parser is the oracle, so a hidden drop passes.
- Decision: mitigate.
- Mitigation (design section 14; plan gates): coverage by byte ranges, with gaps as the default. A comment inside an array is a `core:comment` with `at`.
- Phase: P1 (rule), P2 to P6 (gate).
- Test: The coverage test of the FITS and CDF corpus fails when one header card is dropped from the model. The walk fails on `mixed.gpx` today.
- Status: mitigated in the design and the plan (round 2).

### R2-32 The upkeep of the views is permanent and can drift

- Members: P2-11 (medium).
- Evidence: proven. 18 files of `src/` build the 13 schemas. 34 files import the structure types. The trial mappings have 559 lines.
- Failure: each additive change touches about 7 artifacts. The byte-equality gate covers only the corpus, so option values can drift.
- Decision: mitigate.
- Mitigation (plan): the projection test covers each content-changing option value. The TypeScript view types and the schema files agree. Each phase issue counts the artifacts of one additive change. The trial mappings retire after P2.
- Phase: P2.
- Test: The projection test takes its option values from `src/options.ts`. A test fails when a view type and its schema file differ.
- Status: mitigated in the plan (round 2).

### R2-33 Current-code items and plan tests have no place in the order

- Members: P2-12 (medium).
- Evidence: proven (a search of the plan for #280 to #284, "conformance" and "JSON Schema" found nothing).
- Failure: #280 to #285 had no order. The docs tests, the release guard, the import-graph test, the conformance corpus, the writer guide, the schema agreement and the contract review had no phase.
- Decision: mitigate.
- Mitigation (plan): a step N0 and two tables give each item and each test its place.
- Phase: plan.
- Test: A docs test fails when an open issue that the register names is in no row of the plan.
- Status: mitigated in the plan (round 2).

### R2-34 The roadmap scope cells drift

- Members: P2-13 (low).
- Evidence: argued (code-cited: `docs/ROADMAP.md` rows 43 to 48).
- Failure: row 44 said "eight current schemas" and row 45 kept units, which moved to P1. Rows 43, 46 and 48 left out steps.
- Decision: mitigate.
- Mitigation (roadmap): the scope cells of rows 42 to 48 match the plan.
- Phase: plan.
- Test: A docs test compares the schema names of each roadmap row with the plan row.
- Status: mitigated in the plan (round 2).

### R2-35 The release and no-go paths

- Members: P2-14 (medium).
- Evidence: argued (code-cited: `src/types.ts:59`, the exported `OUTPUT_FORMATS`).
- Failure: on a no-go, `json` stayed experimental with no end. The rule "no new schema" still blocked new types. A release with `model` in `OUTPUT_FORMATS` made a no-go a type break. `json` carried two families by input type.
- Decision: mitigate.
- Mitigation (design section 16; plan): `model` and `scng` join `OUTPUT_FORMATS` only after the go (Q17). The views leave experimental at a release that the owner names (Q19). The no-go path removes the model code, and the rule "no new schema" lapses.
- Phase: plan.
- Test: The release guard fails when `OUTPUT_FORMATS` holds `model` or `scng` and the go commit is absent.
- Status: mitigated in the design and the plan (round 2).

### R2-36 P3 and P4 in parallel can both claim one core version

- Members: P2-15 (medium).
- Evidence: argued.
- Failure: two parallel branches can each add a core field as core 1.1. They also share hot files.
- Decision: mitigate.
- Mitigation (plan, section "Parallel phases"): a core addition lands first on `main`, with the manifest and the core minor version raised. The other branch rebases.
- Phase: plan.
- Test: The manifest test fails when two commits on `main` carry the same core version with different manifests.
- Status: mitigated in the plan (round 2).

## 11. Items about the current code after round 2

These items exist today, with or without the model. They continue the table of section 3.

| Item | Source | Problem | Action | Status |
|---|---|---|---|---|
| N9 | consistency report (side fact) | `dot` to `json` with 3,000 nested subgraphs gives `E_INTERNAL` from the Graphviz WASM. 1,000 nested subgraphs work. The DOT reader has no nesting limit below that depth. | Add a nesting limit for DOT subgraphs, such as `MAX_NESTING`. A deeper source gives `E_LIMIT`. | Open, issue #285. Before the security gates. |
| N10 | S2-04 | The engine design states that the heap limit of a worker does not count WebAssembly memory. The design does not state the same fact for an `ArrayBuffer`. The current readers bound typed arrays through count limits, such as `maxCadFacets`. | State the fact in the engine design, and check that each reader bounds its typed arrays. | Open, issue to come. Before the P1 design commit. |
| N11 | K2-06, R1-08 | `OptionSpec` of `src/options.ts` has no flag that marks an option that changes the content. | Add the flag as a part of item N3. | Open, in issue #282. |
| N12 | S2-12 | `render` has no general cap on its `warnings` list. The Markdown document, the notebook and the blocked browser requests have caps. Another stage with an unbounded list is not verified. | Check each stage, and add a general cap of 100 warnings with a last "and K more" warning. | Open, issue to come. |

## 12. Owner questions of round 2

The design record and the plan use each lead default now. The owner can change each default at the review. Q13 is an owner decision of round 2 (section 5).

| Q | Question | Themes | Lead default |
|---|---|---|---|
| Q14 | Drop the compact profile of the text form, or define it as a second encoding? | R2-04 | Drop it. The 13 views give the small form, and the limits and the container handle large models. |
| Q15 | The numbers of the kill criterion, signed before P1. | R2-25, R2-28 | P1b core changes over 5, slice core changes over 3, the lower bound of the first pilot arm under 60 % with 50 documents in each arm, and the size ratio over 6 times. |
| Q16 | A risky slice with five parts, and reserved names for core entries that no step before the freeze uses? | R2-27 | Yes. `core:use` stays reserved until P6. |
| Q17 | Keep the model input a test route until P5, and add `model` and `scng` to `OUTPUT_FORMATS` only after the go? | R2-10, R2-35 | Yes to both. |
| Q18 | The memory of a model render: `maxArrayBytes` inside `maxMemoryMb`, and the size and value limits. | R2-05 | `maxArrayBytes` 512 MiB, and the worker heap gets `maxMemoryMb` minus that value. `maxModelBytes` 64 MiB with the same check on write. `maxJsonValues` 8,000,000. P1 confirms each number with a benchmark. |
| Q19 | When do the views leave experimental? | R2-35 | At the first release after the P2 gate passes. The owner names the release. |
| Q20 | Does a new input type get a `json` pair? | R2-18, R2-35 | Only when one of the 13 views fits, for example `solid` for a mesh type. Otherwise the type gets a `model` pair only. |

## 13. Completeness check of round 2: ID to theme

60 IDs, each in exactly one theme.

| ID | Theme | ID | Theme | ID | Theme | ID | Theme |
|---|---|---|---|---|---|---|---|
| S2-01 | R2-06 | K2-01 | R2-01 | V2-01 | R2-11 | P2-01 | R2-24 |
| S2-02 | R2-08 | K2-02 | R2-02 | V2-02 | R2-07 | P2-02 | R2-25 |
| S2-03 | R2-09 | K2-03 | R2-04 | V2-03 | R2-04 | P2-03 | R2-26 |
| S2-04 | R2-05 | K2-04 | R2-05 | V2-04 | R2-12 | P2-04 | R2-27 |
| S2-05 | R2-10 | K2-05 | R2-03 | V2-05 | R2-13 | P2-05 | R2-27 |
| S2-06 | R2-13 | K2-06 | R2-18 | V2-06 | R2-01 | P2-06 | R2-28 |
| S2-07 | R2-13 | K2-07 | R2-20 | V2-07 | R2-21 | P2-07 | R2-10 |
| S2-08 | R2-14 | K2-08 | R2-14 | V2-08 | R2-16 | P2-08 | R2-29 |
| S2-09 | R2-14 | K2-09 | R2-21 | V2-09 | R2-16 | P2-09 | R2-30 |
| S2-10 | R2-07 | K2-10 | R2-11 | V2-10 | R2-02 | P2-10 | R2-31 |
| S2-11 | R2-02 | K2-11 | R2-02 | V2-11 | R2-18 | P2-11 | R2-32 |
| S2-12 | R2-15 | K2-12 | R2-22 | V2-12 | R2-18 | P2-12 | R2-33 |
| S2-13 | R2-01 | K2-13 | R2-01 | V2-13 | R2-19 | P2-13 | R2-34 |
| S2-14 | R2-16 | K2-14 | R2-19 | V2-14 | R2-11 | P2-14 | R2-35 |
| S2-15 | R2-17 | K2-15 | R2-23 | V2-15 | R2-11 | P2-15 | R2-36 |

Counts by reviewer: S2 15, K2 15, V2 15, P2 15. Total 60. Counts by severity: high 24, medium 32, low 4.

# Challenge register: phase R1, rounds 1 to 10

**Status:** Issues [#278](https://github.com/danielsimonjr/sciengjs/issues/278) and [#296](https://github.com/danielsimonjr/sciengjs/issues/296) cover the ten rounds. Round 10 of [#296](https://github.com/danielsimonjr/sciengjs/issues/296) meets the stop rule of Q13. The five reviews found 0 critical, 0 high, 9 medium and 7 low findings. Each review confirmed the change for I9-01. The owner accepted the defaults of Q15, Q16 and Q22. P1 waits for the owner controls of Q23 and the signature of the kill criterion.

**Targets:** the design record [`decision.md`](decision.md), the plan [`../../superpowers/plans/2026-12-17-universal-model-plan.md`](../../superpowers/plans/2026-12-17-universal-model-plan.md) and the project rules in `AGENTS.md`.

**Result:** the design record and the plan now hold each mitigation of this register. The record is one text again. The 13 changes of the fit check and the mitigations of rounds 1 to 10 are in its normal sections. Part 1 (sections 0 to 6) is round 1. Part 2 (sections 7 to 13) is round 2. Part 3 (sections 14 to 20) is round 3. Part 4 (sections 21 to 27) is round 4. Part 5 (sections 28 to 34) is round 5. Part 6 (sections 35 to 41) is round 6. Part 7 (sections 42 to 48) is round 7. Part 8 (sections 49 to 55) is round 8. Part 9 (sections 56 to 62) is round 9. Part 10 starts at section 63.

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
- The decision is one of mitigate, accept the risk, or reject. No theme is rejected. R1-27 is an accepted risk with reserved names. R2-03, R3-04, R3-11, R3-27, R7-03 and R7-04 each hold one accepted risk too, and R8-01 holds two. R9-01, R9-06, R9-08, R9-10 and R9-11 each hold one, and R9-07 holds two.
- The phase is P1 to P6, "plan" (a change to the plan only) or "now" (work on the current code, before P1). P1b, the slice, the pilot and the freeze are the new steps of the plan.
- A round-2 theme can replace a rule of a round-1 theme. The line "Round 2" of the round-1 theme then names the rule and the round-2 theme. The design record holds the current text.
- A round-3 theme can replace a rule or a test of an earlier theme. The line "Round 3" of the earlier theme then names the rule and the round-3 theme. Section 15 gives the verdict of round 3 for each earlier theme.
- A round-4 theme can replace a rule or a test of an earlier theme. The line "Round 4" of the earlier theme then names the rule and the round-4 theme. Section 22 gives the verdict of round 4.
- A round-5 theme can replace a rule or a test of an earlier theme. The line "Round 5" of the earlier theme then names the rule and the round-5 theme. Section 29 gives the verdict of round 5.
- A round-6 theme can replace a rule or a test of an earlier theme. The line "Round 6" of the earlier theme then names the rule and the round-6 theme. Section 36 gives the verdict of round 6.
- A round-7 theme can replace a rule or a test of an earlier theme. The line "Round 7" of the earlier theme then names the rule and the round-7 theme. Section 43 gives the verdict of round 7.
- A round-8 theme can replace a rule or a test of an earlier theme. The line "Round 8" of the earlier theme then names the rule and the round-8 theme. Section 50 gives the verdict of round 8.
- A round-9 theme can replace a rule or a test of an earlier theme. The line "Round 9" of the earlier theme then names the rule and the round-9 theme. Section 57 gives the verdict of round 9.
- The status tells where the mitigation is now. "Mitigated in the design (round 1)" means that `decision.md` holds the rules. "Mitigated in the plan (round 1)" means that the plan holds the step or the gate. The build phase writes the code and the test.
- Each mitigation obeys the project rules. The rules are: no new runtime dependency, no network request without `allowNetwork`, no MCP code in the engine, erasable TypeScript only, no `Bun.*` in `src/`. A design change goes into the design file in its own commit.

### Common rules for all mitigations

The register uses these rules in many themes. The design record states them once, in its section on validation and limits. The P1 design commit copies them into the design file.

- G1. The model reader is a reader of hostile input. The rules of the engine design for other readers apply to the model reader too.
- G2. Every walk over a model document is iterative. No walk uses the call stack in proportion to the depth (engine design, the section "CAD" of "Backends").
- G3. The validator is a total function. A hostile document gives `E_INPUT`, `E_LIMIT` or `E_UNSUPPORTED`. The tests require zero `E_INTERNAL` results on the fuzz and the bad corpus.
- G4. A field that an input document carries, but that the engine normally makes, is untrusted. The engine computes the field again, or checks it, or ignores it.
- G5. Each limit has a default and a test at the limit and at the limit plus one. From the go, each limit that a caller can need to change has a configuration key with a range. A core rule has no key (round 3).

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
  8. The P1 design commit amends the ignore rule of the engine design for the model: "The version rule" in the section "Structure output".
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
- Failure: An opaque `text/html` element, an ipynb `application/javascript` output or an embedded `html` source holds `<script>`. A user page of `render_html` has no CSP (engine design, the item "Content-Security-Policy" of "browser"), so the script runs. Content URLs (an image source, a link, an `href`, a CSS `url()`) reach the writers without the reader rules for markdown and SVG.
- Decision: mitigate.
- Mitigation rules:
  1. Opaque content is inert. No stage executes opaque content. A writer writes opaque content only as escaped text or as a download.
  2. Content of an active media type (`text/html`, `application/javascript`, `image/svg+xml`, widget JSON) is never written raw. A writer can show it only through the sanitiser of its media type.
  3. An embedded source renders only through the full pipeline of its input type. The pipeline has the reader, the limits, the sanitiser and the engine-page CSP. An embedded source never renders as a user page.
  4. The core has a value type `url` with a closed list of schemes. Each writer passes each `url` value through the existing rules: the sanitiser, the CSP and `allowNetwork`. The engine fetches no `url` value unless the caller's options and `allowNetwork` permit it.
- Phase: P1 (rules), P4 (ipynb outputs), P5 (tests).
- Test: A model with an opaque `text/html` `<script>` and an embedded `html` document renders to `html`, `svg`, `pdf` and `png`. The output holds no executable script, and the browser-stage test records no script run. A model with `http://127.0.0.1:9/x` in each URL slot renders to each format with `allowNetwork: none`. The network test (engine design, section "Testing") records no request.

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
- Round 3: R3-21 replaces rule 3: the canonical text of a float32 is the shortest text that `Math.fround` returns to the value. R2-02 replaced rule 8 for ids and keys, and R2-20 replaced it for empty lists.
- Round 4: R4-25 replaces "the shortest text" with "the canonical text". The `toPrecision` rule defines the text, and six vectors test it.
- Members: H-10 (high), C-09 (high), C-10 (high), F-18 (medium), P-19 (low).
- Reviewers: 4 (hacker, challenger, futurist, plan). Evidence: proven. An int64 text of 10^6 digits, a uint64 above 2^64, `"007"` and `"-0"` are accepted. `1e400` parses to Infinity and writes as `null`. `-0.0` fails the round trip. A quantity `{value: "NaN"}` is refused. A lone surrogate is accepted.
- Failure: One value has many texts, so R3 ("the same JSON") and checksums fail. A value is lost silently. The model contradicts the engine design on non-finite numbers and on forbidden characters. A union type such as `text|number|bool` cannot tell the text `"NaN"` from a float NaN.
- Decision: mitigate.
- Conflict: C-09 writes an int64 as a number up to 2^53 − 1 and as a text above. F-18 tags values (`{"$i64": "..."}`). The lead picks one form for each dtype: an int64 and a uint64 are always canonical decimal texts. Reason: one form for each dtype makes equality simple, and no tagged second encoding is needed. Against F-18, the lead removes unions of number and text from vocabularies instead of tags.
- Mitigation rules:
  1. int64: always a text that matches `^(0|-?[1-9][0-9]{0,18})$`, plus a `BigInt` range check. uint64: the same with no sign, in the range 0 to 2^64 − 1.
  2. A float is a finite JSON number, or one of the exact texts `"NaN"`, `"Infinity"`, `"-Infinity"` and `"-0"`. A parsed number that is not finite (`1e400`) gives `E_INPUT`.
  3. A float32 is written as the shortest text that gives the same float32 value. The validator checks the float32 range.
  4. The non-finite texts apply to each numeric place: prop, quantity and array. The P1 design commit amends the non-finite rules of the section "Structure output" of the engine design for the model.
  5. A vocabulary prop has one type. A union of number and text is not permitted. A value with a varying type (a FITS card) holds an explicit dtype field.
  6. `fill` has the type of its `dtype`.
  7. A lone surrogate gives `E_INPUT`. A character that XML forbids stays in the model. An XML writer replaces it and writes a loss record.
  8. Writers omit empty maps and empty lists. Ids and keys are NFC and compare by code point (see R1-12).
  9. The design defines `equal(a, b)` and a canonical text. The canonical text for hashes is RFC 8785 (JCS). R3 is restated with `equal`.
  10. The lossless-return gate compares the bytes of the written text with the expected files.
- Phase: P1.
- Test: A table test of edge values: 2^63 − 1, 2^63, −2^63, −2^63 − 1, 2^64, `"007"`, `"-0"`, 1e400, −1e400, 20-digit and 10^6-digit texts. Each value is accepted in canonical form or refused, and a round trip gives byte-equal JSON. A quantity NaN returns. A float64 `-0` returns. The FITS card text `"NaN"` and a float NaN return as two different values. `\ud800` gives `E_INPUT`.

### R1-12 Names have no grammar: Unicode tricks and unescaped keys

- Status: mitigated in the design (round 1); the writers have tests (N6).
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
- Round 3: R3-11 replaces rule 7: the digest input holds the source levels, and the writer rule gives one choice for each view. In the test, the record `core:staleLevel` replaces `W_STALE_LEVEL` (R2-11).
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
- Round 5: R5-15 replaces "stays byte-equal". The `warnings` text stays byte-equal, except each value from the document, which gets the quote of section 17.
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
- Round 3: the test names `core:axis` and `core:table` in place of `data:axis` and `data:table` (R2-22). R3-35 replaces the last test sentence: P1 adds the keywords of section 8 of the design record to `test/support/json-schema.ts`.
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
- Round 3: R3-09 replaces rule 4: a reserved layout is a reserved name of the third sort, and a writer raises `minVersion`. A v1 reader still refuses it.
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
- Round 3: R3-02 replaces rule 1: the largest file is `maxArrayBytes`. R3-05 replaces rule 4: the JSON region starts at offset 64 with no fixed first key. R3-05 refines rules 5 to 8. An empty array holds `values: []`, and the checksum covers the decoded bytes. String offsets are `uint32` only, and the mask has its least significant bit first. R3-06 replaced rule 10 for the footer index: a v1 reader accepted the trailer with one warning.
- Round 4: R4-22 puts rule 10 back for the footer index. The index comes only with a critical flag, so a v1 reader refuses it, as owner decision Q11 states. R4-08 replaces "The offsets increase" of rule 7 with "The offsets never decrease".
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
- Reviewers: 3 (challenger, futurist, coverage). Evidence: argued (engine design, "Error positions" and "SARIF output"; `src/markdown/reader.ts`).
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
| N6 | H-18, H-20, C-10 | The XML, HTML and DOT writers may not escape every key, C0 control and lone surrogate (unverified against each writer). | Add an escaping test for each writer with hostile keys and text. | Done: the payload matrices of `test/unit/svg-output-safety.test.ts` and `test/unit/html-output-safety.test.ts`. |
| N7 | P-20 | The roadmap gates differ from the plan gates. Roadmap P3 has no array gate, and roadmap P5 has no render gate. | Replace the roadmap gate cells with links to the plan. | Done in the R1 documents PR. |
| N8 | H-02, H-03, C-07 | The prototype validator in `trials/t7-universal-fit/` crashes on prototype names and deep nesting. | No fix in the trial. P1 writes a new validator under R1-02 and R1-03. Mark the trial "not for reuse" in its README. | The note is in `core.ts` of the trial. The new validator comes in P1. |

## 4. Changes to the plan

The owner accepted the new order on 2026-12-17 (Q12). The plan holds each change below. Round 2 changed the order and the gates again (R2-10 and R2-24 to R2-36). Round 3 changed the gates, the kill criterion and the pilot again (R3-13, R3-14 and R3-28 to R3-34). The plan holds the current text.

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

These decisions bind the design record and the plan. Sections 12, 19, 26 and 33 give the new questions of rounds 2 to 5.

| Q | Question | Decision of the owner | Themes |
|---|---|---|---|
| Q1 | The next release: how to ship `json` and `./schemas/*`? | Ship both as experimental, with a note in the README and the documents. | R1-32 |
| Q2 | Retire the 13 schemas in P6, or keep them? | Keep them as views. The readers write the model, and a projection makes each schema from the model. The schemas do not retire. | R1-25, R1-32 |
| Q11 | Reserve the forward fields now? | Reserve now: the array layouts `ragged` and `sparse`, codecs, the chunk grid, the footer index, alternatives, sampled values and the stream form. A v1 reader refuses each one with a clear error, so each one can come later as a minor version. | R1-22, R1-23, R1-25, R1-27 |
| Q12 | The phase order? | P1 core, then a second fit check over all 46 types, a graph slice with an SVG equivalence gate, a model-host pilot, a go or no-go signed by the owner, and a core freeze. Then P2, then P3 and P4 in parallel, then P5 and P6. | R1-28, R1-29, R1-31 |
| Q13 | When does the adversarial review R1 stop? | Only after a round with zero critical and zero high findings. No fixed number of rounds applies. The owner decided on 2026-12-17, during round 2. | All rounds |
| Q13, pause | Does the review continue at once after round 9? | On 2026-12-18 the owner paused the review after round 9. The documents are a draft. The stop rule of Q13 is not met: round 9 found one high finding (I9-01). The text mitigates it, but no later round checked the mitigation. The review resumes with round 10 before phase P1 starts. | All rounds |

### Open questions with lead defaults

The design record and the plan use each lead default now. The owner can change each default at the review.

| Q | Question | Themes | Lead default |
|---|---|---|---|
| Q3 | The numbers of the kill criterion: core changes in the slice, first-try validity, size ratio. | R1-31 | 3 changes, 70 %, 3 times. Round 2 replaces this default with Q15. |
| Q4 | Third-party vocabularies: permit URI or reverse-DNS ids now? Permit embedded definitions later? | R1-18 | Permit the ids now. Reserve the embedded-definition field and decide later. |
| Q5 | The unit code system: UCUM case-sensitive codes, or a project list? | R1-19 | UCUM codes in a closed table that the project ships. No library. |
| Q6 | The names and MIME types of the model text output and of the container format. | R1-24 | `model` with `application/vnd.scieng.model+json` for the text form. `scng` with `application/vnd.scieng.model` for the container. |
| Q7 | The pilot: which model hosts, and a contract review with the maintainer of `scieng-mcp`? | R1-31 | Two model hosts; one review of the tool contract. Round 3 refines this default (section 19). |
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
- Round 3: R3-07, R3-08 and R3-09 replace parts of the mitigation. The period applies to each versioned item, and the reader table has eight rows. A minor version can add a reserved name. The footer test reads a container of a higher minor version (R3-06).
- Round 7: R7-15 replaces the fixed version 1.1 of the tests. A test writes the version of the reader with the minor version plus one, and computes `minVersion` for rows 2 and 3.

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
- Round 3: R3-04 replaces the five rules with seven rules and a table of test vectors. The function binds readers only.

### R2-04 The compact profile is a second encoding

- Members: K2-03 (high), V2-03 (high).
- Evidence: proven. A 10 MiB DOT source with 300,000 nodes and 607,543 edges gave 70.4 MiB of element-form model with no positions and 164 MiB with positions.
- Failure: the compact profile had no rules for `equal`, references into table rows, `refKind`, loss paths or the header. Round 1 itself rejected a second encoding. Yet large graphs fit the limits only through the profile.
- Decision: mitigate through removal (Q14). Reason: the 13 views already give the small form to a model host (Q2). Large models go through the limits of R2-05 and the container.
- Mitigation (sections 15 and 17, and the rejected options): one encoding. The size problem goes to R2-05.
- Phase: P1.
- Test: The manifest has no compact profile. The kill criterion measures the model text against the view text (R2-25).
- Status: mitigated in the design (round 2).
- Round 3: R3-13 replaces the second test. The kill measures the growth of the model against the growth of the source.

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
- Round 3: R3-01 replaces the heap rule: the default of `maxArrayBytes` is a quarter of `maxMemoryMb`. R3-02 counts each byte once, and R3-19 adds the content budget of `maxSourceBytes`.

### R2-06 Embed fan-out and the scope of budgets

- Members: S2-01 (high).
- Evidence: argued (code-cited: engine design, "Limits" of "Markdown documents", "Configuration" and "Security"; `src/markdown/document.ts:12`).
- Failure: no limit counted embeds, and each embed had its own time limit of 60 s. 10 MiB of small embeds thus gave about 100,000 renders. The budgets did not say whether they apply to each scope or to the document.
- Decision: mitigate.
- Mitigation (sections 11 and 17): `maxEmbeds` 64, counted before the first render. One worker, one `timeoutMs` and one `maxMemoryMb` for the document. Each budget applies to the whole document. Only the model depth counts in each scope. Each byte of embedded text counts once.
- Phase: P1 (rules), P4 (Markdown and ipynb).
- Test: 65 embeds give `E_LIMIT` before any stage starts. 64 looping `tikz` embeds stop at one `timeoutMs` in total. Two embed scopes with 300,000 instances each give `E_LIMIT`.
- Status: mitigated in the design (round 2).
- Round 3: R3-17 limits the embed routes to the 6 Markdown languages. The test thus uses 64 slow `dot` embeds in place of 64 `tikz` embeds.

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
- Round 3: R3-16 replaces "Four raster types": a raster image is `png` or `jpeg` only, and `gif` and `webp` are reserved.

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
- Round 3: R3-11 replaces the digest input and the origin rule. A level from an engine stage has the origin `lowering`.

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
- Round 3: R3-05 and R3-06 replace the byte rules of the chunk reference and the rules of the flags. The test of the view at `subarray(3)` stays.

### R2-14 The scanner, number lexemes and canonical texts

- Members: S2-08 (medium), S2-09 (medium), K2-08 (medium).
- Evidence: proven (`rules.ts`: a key with `\u0065` passes a lexeme compare; `-0` and `-1e-400` are accepted).
- Failure: a scanner that compares raw lexemes misses escaped duplicates. −0 had two texts, and JCS writes the number −0 as `0`. Underflow gave zero with no error. The uint64 pattern held only 19 digits. The float32 "shortest text" differed from JCS. JCS and the pretty form had different number texts.
- Decision: mitigate.
- Mitigation (sections 5 and 17): a full tokenizer that compares decoded keys and checks number lexemes. −0 only as `"-0"`. One number text for JCS and the pretty form. Canonical on write, values compared on read.
- Phase: P1.
- Test: `\u0065`, `\/`, a surrogate-pair escape and an escaped `__proto__` against the plain forms each give `E_INPUT` at the second key. `-0`, `-0.0` and `-1e-400` give `E_INPUT`. uint64 2^64 − 1 returns.
- Status: mitigated in the design (round 2).
- Round 3: R3-21 replaces the float32 text: a float32 has the shortest text, and JCS runs on the canonical texts.
- Round 4: R4-25 replaces "the shortest text" with the canonical text of the `toPrecision` rule.

### R2-15 Document text for a model host, in volume

- Members: S2-12 (medium).
- Evidence: argued. `src/` has no general warning cap in `render` (section 13, item N12).
- Failure: one warning for each unknown field name, with no cap, gave about 300 MB of chosen text. Error messages quoted cycles, names and codes with no cap. "Marked as quoted" had no escape rule.
- Decision: mitigate.
- Mitigation (section 17): `maxWarnings` 100. Each quoted value is a JSON string literal with escapes, at most 256 characters. A list names at most 8 items.
- Phase: P1.
- Test: 10^5 distinct unknown fields give 101 warnings. A 1,000-id cycle gives a message under 4 KB. A field `x" SYSTEM: …` comes out as one escaped JSON string.
- Status: mitigated in the design (round 2).
- Round 3: R3-20 replaces "at most 256 characters": the cut is at 256 code points. Each code point outside U+0020 to U+007E is a `\u` escape.
- Round 4: R4-24 adds lower-case hexadecimal digits in each `\u` escape and the cut mark `[N more]`.
- Round 6: R6-07 replaces the escapes and the cut. They follow the section "The text of a warning" of the engine design, and the record copies none of its numbers. The value keeps its double quotes, with a `\` before each `"` and each `\`.
- Round 7: R7-06 makes `returnedWarning` run once on each text. For a warning, the model applies only the quote, and the API boundary applies the function.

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
- Round 3: R3-10 replaces the count: each placed copy at each level counts 1, and DXF keeps its own flattened cost. R3-18 defines the use graph.
- Round 5: R5-09 adds a budget for each flattening writer: the stage limit, or `maxModelElements` when the stage has no count limit. Level nodes count as children.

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
- Round 3: R3-25 replaces "as defaults only": the options of the caller replace the recorded request part as a whole. R3-27 replaces the last test sentence: `stl` to `json` gives `E_UNSUPPORTED`.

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
- Round 3: R3-13 replaces the four rows and the date test. The owner signs `signatures/kill.md` (R3-32).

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
- Round 3: R3-10 replaces "`core:use` is expected to stay reserved until P6": a sixth slice part tries `core:use`. In the test, `ragged` comes with `offsets` (R3-09).

### R2-28 The pilot cannot be measured

- Members: P2-06 (high).
- Evidence: argued (Wilson interval at 14 of 20: about 48 % to 85 %).
- Failure: the vocabularies were not named and did not exist at pilot time. An invented vocabulary passed with warnings. Nobody ran the pilot. Constrained decoding made validity close to 100 %, and no arm was chosen.
- Decision: mitigate.
- Mitigation (plan): the lead runs the pilot with committed prompts and scoring. Five vocabularies that P1 defines. Two arms of 50 documents. Warnings of an unknown vocabulary or field count as invalid. The kill uses the lower bound of the first arm.
- Phase: plan.
- Test: A CI test scores the committed outputs again, offline. A document with an invented vocabulary counts as invalid.
- Status: mitigated in the plan (round 2).
- Round 3: R3-31 replaces the arms and the run. The kill uses the arm of the tool contract (Q7).

### R2-29 Limit parity cannot be measured

- Members: P2-08 (high).
- Evidence: proven. The engine design has one table row with `E_LIMIT`. `src/` has 180 distinct `MAX_*` constants and 292 `E_LIMIT` lines in 92 files. `RenderError` has no limit field (`src/errors.ts:29-43`).
- Failure: the gate had no list to iterate and no field to compare. The refactor to one limit function had no phase.
- Decision: mitigate.
- Mitigation (design section 17; plan): a registry `LIMITS` and a field `limit` on `RenderError`. Each phase moves the stages that it touches. The parity test iterates the registry.
- Phase: P1 (registry), security gates and each later phase (moves).
- Test: A source scan fails when an `E_LIMIT` site passes no registered id. The parity test iterates `LIMITS`.
- Status: mitigated in the design and the plan (round 2).
- Round 3: R3-19 replaces the source scan with a check of the type and a baseline list.

### R2-30 The crash gates can pass while the crashes stay

- Members: P2-09 (medium).
- Evidence: proven (`bis.mjs`: `JSON.stringify` of a parsed nested document throws at depth 4,167 on Node 22 and at 40,000 on Bun).
- Failure: a test at depth 256 and 257 passes with a recursive walk. A writer that calls `JSON.stringify` crashes deeper. One bad file for each rule id left 9 of 10 name slots untested.
- Decision: mitigate.
- Mitigation (design section 17; plan gates): `maxModelDepth` has the range 1 to 1,024. No writer stringifies a whole document. A test at depth 10^5 in a worker. One bad file for each rule and slot. A fuzz dictionary with prototype names, and amplifiers.
- Phase: P1.
- Test: `test/model/deep.test.ts` gets `E_LIMIT` at depth 10^5 with the maximum setting. A test maps each rule and slot to a bad file.
- Status: mitigated in the design and the plan (round 2).
- Round 3: R3-19 replaces the test at depth 10^5. The test runs at the JSON depth bound of 32,768, in a worker and on the main thread.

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
- Round 3: R3-32 replaces "the go commit" in the test with the file `signatures/go.md`.

### R2-36 P3 and P4 in parallel can both claim one core version

- Members: P2-15 (medium).
- Evidence: argued.
- Failure: two parallel branches can each add a core field as core 1.1. They also share hot files.
- Decision: mitigate.
- Mitigation (plan, section "Parallel phases"): a core addition lands first on `main`, with the manifest and the core minor version raised. The other branch rebases.
- Phase: plan.
- Test: The manifest test fails when two commits on `main` carry the same core version with different manifests.
- Status: mitigated in the plan (round 2).
- Round 3: R3-32 replaces the test. Each core version has one manifest file, so two claims of one version give a git conflict.

## 11. Items about the current code after round 2

These items exist today, with or without the model. They continue the table of section 3.

| Item | Source | Problem | Action | Status |
|---|---|---|---|---|
| N9 | consistency report (side fact) | `dot` to `json` with 3,000 nested subgraphs gives `E_INTERNAL` from the Graphviz WASM. 1,000 nested subgraphs work. The DOT reader has no nesting limit below that depth. | Add a nesting limit for DOT subgraphs, such as `MAX_NESTING`. A deeper source gives `E_LIMIT`. | Open, issue #285. Before the security gates. |
| N10 | S2-04 | The engine design states that the heap limit of a worker does not count WebAssembly memory. The design does not state the same fact for an `ArrayBuffer`. The current readers bound typed arrays through count limits, such as `maxCadFacets`. | State the fact in the engine design, and check that each reader bounds its typed arrays. | Open, issue #287. Before the P1 design commit. |
| N11 | K2-06, R1-08 | `OptionSpec` of `src/options.ts` has no flag that marks an option that changes the content. | Add the flag as a part of item N3. | Open, in issue #282. |
| N12 | S2-12 | `render` has no general cap on its `warnings` list. The Markdown document, the notebook and the blocked browser requests have caps. Another stage with an unbounded list is not verified. | Check each stage, and add a general cap of 100 warnings with a last "and K more" warning. | Open, issue #288. |

## 12. Owner questions of round 2

The design record and the plan use each lead default now. The owner can change each default at the review. Q13 is an owner decision of round 2 (section 5).

| Q | Question | Themes | Lead default |
|---|---|---|---|
| Q14 | Drop the compact profile of the text form, or define it as a second encoding? | R2-04 | Drop it. The 13 views give the small form, and the limits and the container handle large models. |
| Q15 | The numbers of the kill criterion, signed before P1. | R2-25, R2-28 | P1b core changes over 5, slice core changes over 3, the lower bound of the first pilot arm under 60 % with 50 documents in each arm, and the size ratio over 6 times. Round 3 replaces this default (section 19). |
| Q16 | A risky slice with five parts, and reserved names for core entries that no step before the freeze uses? | R2-27 | Yes. `core:use` stays reserved until P6. Round 3 replaces this default (section 19). |
| Q17 | Keep the model input a test route until P5, and add `model` and `scng` to `OUTPUT_FORMATS` only after the go? | R2-10, R2-35 | Yes to both. |
| Q18 | The memory of a model render: `maxArrayBytes` inside `maxMemoryMb`, and the size and value limits. | R2-05 | `maxArrayBytes` 512 MiB, and the worker heap gets `maxMemoryMb` minus that value. `maxModelBytes` 64 MiB with the same check on write. `maxJsonValues` 8,000,000. P1 confirms each number with a benchmark. Round 3 replaces this default (section 19). |
| Q19 | When do the views leave experimental? | R2-35 | At the first release after the P2 gate passes. The owner names the release. Round 3 replaces this default (section 19). |
| Q20 | Does a new input type get a `json` pair? | R2-18, R2-35 | Only when one of the 13 views fits, for example `solid` for a mesh type. Otherwise the type gets a `model` pair only. Round 3 replaces this default (section 19). |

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

## Part 3: round 3

## 14. Method of round 3

Five adversaries attacked the design record and the plan of round 2 in parallel. Each adversary had the same brief with two tasks. The first task was a check of each earlier theme of its area: closed, partly closed or open. The second task was a search for new problems. Each adversary could not edit the repository. Some adversaries ran proof scripts against Node 22, Bun and the engine. The implementer built the core algorithms from the text of the design alone.

| Adversary | Prefix | Role | Findings | Critical | High | Medium | Low |
|---|---|---|---|---|---|---|---|
| Implementer | I3 | Builds the core algorithms from the design text alone, on Node and on Bun. | 14 | 0 | 4 | 6 | 4 |
| Consistency | K3 | Reads the design line by line for contradictions and two readings. | 15 | 0 | 2 | 10 | 3 |
| Security | S3 | Attacks the design as a hostile input, with proof scripts. | 15 | 0 | 2 | 11 | 2 |
| Plan and gates | P3 | Checks that each gate and each number of the plan can be measured. | 15 | 0 | 2 | 11 | 2 |
| Coverage and future | V3 | Writes seven real documents in the new form and tests later formats. | 15 | 0 | 3 | 9 | 3 |
| **Total** | | | **74** | **0** | **13** | **47** | **14** |

The lead merged the 74 findings into 35 themes, R3-01 to R3-35. The rules of section 0 apply. Round 3 had high findings, so the review continues with round 4 (owner decision Q13). Round 4 attacks the text of round 3.

The lead checked three facts on the current engine:

- With `maxMemoryMb` 16, 24 and 32 and a source of 10 MiB, the engine gives a clean `E_LIMIT`, and the host process stays alive. I3-01 and S3-01 are thus about the design formula only.
- `dot` to `json` with 3,000 nested subgraphs gives `E_INTERNAL`, and 1,000 nested subgraphs work (issue #285).
- A structured clone of a `Uint8Array` view copies the whole buffer, on Node and on Bun (issue #289).

## 15. Earlier themes after round 3

Each earlier theme gets the most pessimistic verdict of the round-3 reviewers that checked it. Each earlier theme had at least one such reviewer. The column "Reviewers" names the verdict of each reviewer. The column "Closed by" names the round-3 themes that close the rest.

### Round-1 themes

| Theme | Verdict after round 3 | Reviewers | Closed by |
|---|---|---|---|
| R1-01 | partly closed | consistency, plan-gates partly closed; security, coverage-future closed | R3-07, R3-08, R3-09 |
| R1-02 | partly closed | implementer partly closed; consistency, security, coverage-future closed | R3-03 |
| R1-03 | partly closed | implementer, consistency, security partly closed; plan-gates closed for the plan | R3-01, R3-02, R3-16, R3-19 |
| R1-04 | partly closed | implementer, security, coverage-future partly closed | R3-10, R3-18 |
| R1-05 | partly closed | security partly closed | R3-19 |
| R1-06 | partly closed | security partly closed; coverage-future closed | R3-15, R3-16 |
| R1-07 | partly closed | consistency, coverage-future partly closed | R3-04, R3-17 |
| R1-08 | partly closed | consistency partly closed; security, coverage-future closed | R3-25 |
| R1-09 | closed | implementer, consistency, security closed | none needed |
| R1-10 | partly closed | consistency, security partly closed | R3-04, R3-11 |
| R1-11 | partly closed | implementer, consistency partly closed; security, plan-gates, coverage-future closed | R3-11, R3-21 |
| R1-12 | closed | security closed | none needed |
| R1-13 | partly closed | implementer, consistency, security partly closed; coverage-future closed as an accepted risk | R3-04 |
| R1-14 | partly closed | consistency, security partly closed; coverage-future closed | R3-11, R3-18 |
| R1-15 | partly closed | consistency, coverage-future partly closed | R3-11 |
| R1-16 | closed | consistency, plan-gates, coverage-future closed | none needed |
| R1-17 | closed | coverage-future closed in the design | none needed; issue #281 stays open |
| R1-18 | closed | consistency, security closed; coverage-future closed, with embedded definitions deferred | none needed; embedded definitions stay deferred |
| R1-19 | partly closed | consistency, coverage-future partly closed; plan-gates closed | R3-22, R3-23 |
| R1-20 | partly closed | implementer partly closed; consistency closed | R3-05, R3-12 |
| R1-21 | closed | consistency closed | none needed |
| R1-22 | closed | coverage-future closed | none needed |
| R1-23 | partly closed | implementer, security, coverage-future partly closed | R3-02, R3-05, R3-06 |
| R1-24 | closed | plan-gates, coverage-future closed | none needed |
| R1-25 | partly closed | plan-gates, coverage-future partly closed | R3-13, R3-27 |
| R1-26 | closed | consistency, coverage-future closed | none needed |
| R1-27 | closed | coverage-future closed as an accepted risk | none needed; R3-09 reserves the array steps of instances (accepted risk) |
| R1-28 | partly closed | consistency partly closed; plan-gates closed for the text | R3-29, R3-35 |
| R1-29 | partly closed | plan-gates partly closed | R3-10, R3-14 |
| R1-30 | partly closed | consistency, plan-gates partly closed | R3-13, R3-26 |
| R1-31 | partly closed | plan-gates partly closed | R3-13, R3-31 |
| R1-32 | partly closed | plan-gates partly closed; coverage-future closed | R3-07, R3-30 |

Totals: 0 open, 22 partly closed and 10 closed.

### Round-2 themes

| Theme | Verdict after round 3 | Reviewers | Closed by |
|---|---|---|---|
| R2-01 | partly closed | implementer, consistency, coverage-future partly closed; security closed | R3-07, R3-08, R3-09 |
| R2-02 | partly closed | implementer, consistency partly closed; security, coverage-future closed | R3-03, R3-04 |
| R2-03 | open | implementer open; consistency partly closed | R3-04 |
| R2-04 | partly closed | consistency closed; coverage-future partly closed | R3-27 |
| R2-05 | partly closed | implementer, consistency, security partly closed | R3-01, R3-02, R3-19 |
| R2-06 | partly closed | security partly closed | R3-17 |
| R2-07 | partly closed | security partly closed; coverage-future closed for the two places, open for edits | R3-11, R3-17 |
| R2-08 | partly closed | security partly closed | R3-15, R3-16 |
| R2-09 | partly closed | security partly closed | R3-15, R3-16 |
| R2-10 | partly closed | security closed; plan-gates partly closed | R3-28 |
| R2-11 | partly closed | implementer, consistency, coverage-future partly closed | R3-11 |
| R2-12 | partly closed | consistency, coverage-future partly closed | R3-21, R3-22 |
| R2-13 | partly closed | implementer, security, coverage-future partly closed | R3-02, R3-05, R3-06 |
| R2-14 | closed | implementer, consistency, security closed | none needed |
| R2-15 | partly closed | implementer, security partly closed | R3-20 |
| R2-16 | partly closed | implementer, security, coverage-future partly closed | R3-10, R3-18 |
| R2-17 | closed | security closed | none needed |
| R2-18 | partly closed | consistency, coverage-future partly closed | R3-25, R3-27 |
| R2-19 | closed | consistency, coverage-future closed | none needed |
| R2-20 | closed | implementer, consistency closed | none needed |
| R2-21 | partly closed | consistency partly closed; coverage-future closed | R3-23 |
| R2-22 | closed | consistency closed | none needed |
| R2-23 | partly closed | consistency partly closed | R3-35 |
| R2-24 | closed | plan-gates closed | none needed |
| R2-25 | partly closed | plan-gates partly closed | R3-13 |
| R2-26 | closed | plan-gates closed for P1b | none needed |
| R2-27 | partly closed | plan-gates partly closed | R3-10, R3-14, R3-33 |
| R2-28 | partly closed | plan-gates partly closed | R3-13, R3-31 |
| R2-29 | partly closed | plan-gates partly closed | R3-19 |
| R2-30 | partly closed | implementer, plan-gates partly closed | R3-19 |
| R2-31 | partly closed | plan-gates partly closed | R3-26 |
| R2-32 | closed | plan-gates closed | none needed |
| R2-33 | partly closed | plan-gates partly closed | R3-34 |
| R2-34 | closed | plan-gates closed | none needed |
| R2-35 | partly closed | plan-gates partly closed | R3-30 |
| R2-36 | partly closed | plan-gates partly closed | R3-32, R3-35 |

Totals: 1 open, 26 partly closed and 9 closed. Each open or partly closed theme has a round-3 theme that closes the rest in the design record or the plan.

## 16. Round-3 theme index

| Theme | Title | Severity | Reviewers | Evidence | Decision | Phase | Members | Status |
|---|---|---|---|---|---|---|---|---|
| R3-01 | The heap formula can end the host process | high | 2 | proven | mitigate | P1 | I3-01, S3-01 | Mitigated in the design and the plan (round 3) |
| R3-02 | Array memory counting and the container file limit | medium | 3 | proven | mitigate | P1, now | I3-05, S3-05, K3-10 | Mitigated in the design (round 3); issue #289 open |
| R3-03 | The refused names and id rule 1 refuse source names | high | 1 | proven | mitigate | P1 | I3-02 | Mitigated in the design (round 3) |
| R3-04 | The id function collides, and its choices are open | high | 3 | proven | mitigate; accept risk (positional ids) | P1 | I3-03, K3-05, S3-07 | Mitigated in the design (round 3) |
| R3-05 | The chunk reference and the mask have open byte choices | high | 3 | proven | mitigate | P1 | I3-04, V3-11, S3-15 | Mitigated in the design and the plan (round 3) |
| R3-06 | The container version, flags, trailer and check order | medium | 2 | argued | mitigate | P1 | S3-10, V3-09 | Mitigated in the design (round 3) |
| R3-07 | The version period of vocabularies and the container after the freeze | high | 2 | argued | mitigate | P1, freeze | K3-02, P3-11, K3-15 | Mitigated in the design and the plan (round 3) |
| R3-08 | The reader table and `minVersion` on write | medium | 2 | proven | mitigate | P1 | K3-03, I3-08 | Mitigated in the design (round 3) |
| R3-09 | The minor-version rule and the reserved names | medium | 2 | argued | mitigate | P1 | K3-04, V3-08, V3-15 | Mitigated in the design (round 3) |
| R3-10 | "Used" at the freeze, and a producer for `core:use` | high | 3 | argued (code-cited) | mitigate | P1, slice | K3-01, V3-03, I3-10 | Mitigated in the design and the plan (round 3) |
| R3-11 | The level rule: digest input, origin and partial layouts | high | 4 | proven | mitigate; accept risk (hand-edited drawing) | P1, P6 | V3-01, K3-06, K3-07, I3-07, S3-08 | Mitigated in the design (round 3) |
| R3-12 | Stored values have no scale and no offset | high | 1 | proven | mitigate | P1, slice, P3 | V3-02 | Mitigated in the design and the plan (round 3) |
| R3-13 | The kill criterion measures artefacts | high | 2 | proven | mitigate | plan | P3-01, K3-12 | Mitigated in the plan (round 3) |
| R3-14 | The risky slice does not try the accept path | high | 1 | argued (code-cited) | mitigate | plan | P3-02 | Mitigated in the plan (round 3) |
| R3-15 | An SVG sanitiser gap in the current engine | high | 1 | proven | mitigate | now, security gates | S3-02, S3-13 | Closed in the current engine (PR #290 merged); gate in the plan (round 3) |
| R3-16 | The cost and bounds of the sanitiser, and raster images | medium | 1 | proven | mitigate | now, P1 | S3-12, S3-04 | Mitigated in the design (round 3); item N15 open |
| R3-17 | Embed routes, notebook cells and the edit contract | medium | 2 | argued (code-cited) | mitigate | P1, P4 | S3-06, V3-07, V3-06 | Mitigated in the design (round 3) |
| R3-18 | Use cycles through scopes, and `up` past the root | medium | 1 | argued | mitigate | P1 | S3-09 | Mitigated in the design (round 3) |
| R3-19 | Limit parity, the work bound of a model and the JSON depth | medium | 3 | proven | mitigate | P1, security gates | S3-03, P3-04, S3-14, I3-12, P3-14 | Mitigated in the design and the plan (round 3) |
| R3-20 | Quoted engine text and counting units | medium | 2 | proven | mitigate | P1 | S3-11, I3-11, I3-13 | Mitigated in the design (round 3) |
| R3-21 | Numbers: float32 text, range, underflow, NaN and core fields | medium | 3 | proven | mitigate | P1 | V3-12, I3-09, K3-13 | Mitigated in the design and the plan (round 3) |
| R3-22 | The meaning of a `utc` count, and the pair form | medium | 1 | argued (code-cited) | mitigate | P1, P3 | V3-10 | Mitigated in the design (round 3) |
| R3-23 | Units: `dB` against UCUM, part units and undeclared log units | medium | 2 | argued | mitigate | P1, P3 | K3-11, V3-13 | Mitigated in the design (round 3) |
| R3-24 | Values that differ between runtimes | medium | 1 | proven | mitigate | P1, now | I3-06 | Mitigated in the design (round 3); item N16 open |
| R3-25 | The view request: replace or merge | medium | 1 | proven | mitigate | P1 | K3-08 | Mitigated in the design (round 3) |
| R3-26 | Source coverage for parsers of a third party and opaque bytes | medium | 2 | proven | mitigate | P1, slice | K3-09, P3-03 | Mitigated in the design and the plan (round 3) |
| R3-27 | A small form for a model host: views and parts of a model | medium | 1 | proven | mitigate; accept risk (size) | P1, P2 | V3-04, V3-05 | Mitigated in the design (round 3) |
| R3-28 | The security gates have no cases | medium | 1 | argued (code-cited) | mitigate | plan | P3-05 | Mitigated in the plan (round 3) |
| R3-29 | Phase scopes: P5 needs P6, and four types have no phase | medium | 1 | proven | mitigate | plan | P3-06 | Mitigated in the plan (round 3) |
| R3-30 | The scope before the go, and the no-go path | medium | 1 | argued (code-cited) | mitigate | plan | P3-07, P3-10 | Mitigated in the design and the plan (round 3) |
| R3-31 | The pilot protocol | medium | 1 | argued (code-cited) | mitigate | plan | P3-08 | Mitigated in the plan (round 3) |
| R3-32 | Signatures and checks that need the git history | medium | 1 | proven | mitigate | plan | P3-09 | Mitigated in the plan (round 3) |
| R3-33 | The definition of a core change | medium | 1 | argued | mitigate | plan | P3-12 | Mitigated in the plan (round 3) |
| R3-34 | The rows of the current code in the plan | medium | 1 | proven | mitigate | plan | P3-13 | Mitigated in the plan (round 3) |
| R3-35 | Smaller gaps and text drift | low | 4 | argued (code-cited) | mitigate | P1, plan | K3-14, P3-15, V3-14, I3-14 | Mitigated in the design and the plan (round 3); items N17 and N18 done (round 4) |

Severity summary of round 3: 11 high, 23 medium and 1 low themes. No theme is critical. Each high finding is in a high theme.

## 17. Round-3 themes in detail

Each theme gives its members, its evidence, the failure, the decision with its reason, the mitigation, the phase, the test and the status. A section number names a section of the design record. A line "Conflict" names a choice of the lead that differs from the proposal of a reviewer.

### R3-01 The heap formula can end the host process

- Members: I3-01 (high), S3-01 (high).
- Evidence: proven. On Node, a worker heap limit of 2 MiB or less ends the whole process with exit code 133. A limit of 3 MiB gives `ERR_WORKER_OUT_OF_MEMORY`, and the process stays alive. With the fixed default of 512 MiB, each `maxMemoryMb` from 16 to 514 gave such a small limit. Bun accepts `resourceLimits` but does not apply them.
- Lead check: with `maxMemoryMb` 16, 24 and 32 and a source of 10 MiB, the current engine gives a clean `E_LIMIT`. The host stays alive. The finding is about the design formula of round 2 only.
- Failure: the formula gave the worker heap `maxMemoryMb` minus a fixed `maxArrayBytes`. The configuration accepts each `maxMemoryMb` from 16. A small value thus ends the host process, not only the render.
- Decision: mitigate.
- Conflict: both reviewers propose `E_CONFIG` at load for a small heap. The lead gives `E_LIMIT` before the worker starts, for a model render only. Reason: a configuration that works today for each other input type must not fail at load.
- Mitigation (section 17): the default of `maxArrayBytes` is a quarter of `maxMemoryMb`, rounded down to a whole MiB. A value that a caller sets must be from 1 MiB to `maxMemoryMb` minus 16 MiB, or the configuration gives `E_CONFIG`. The model heap is `maxMemoryMb` minus `maxArrayBytes`, rounded up to a whole MiB. A model heap under 16 MiB (`MIN_MAX_MEMORY_MB`) gives `E_LIMIT` that names `maxMemoryMb`, before the worker starts. The record states the bound on each runtime.
- Phase: P1.
- Test: the plan gate "Memory of a model render". A child process with `maxMemoryMb` 16, 20, 24, 512, 514 and 2048 exits with 0 each time, with a render or `E_LIMIT`. A table test checks the derived heap for each `maxMemoryMb` from 16 to 2048. A configuration test checks the range of `maxArrayBytes`.
- Status: mitigated in the design and the plan (round 3).

### R3-02 Array memory counting and the container file limit

- Members: I3-05 (medium), S3-05 (medium), K3-10 (medium).
- Evidence: proven. A 10-byte view of a 256 MiB buffer reached the worker with the whole buffer, on Node and on Bun. The lead confirmed the copy (issue #289).
- Failure: the design did not say whether a view of a chunk counts again. A 300 MiB FITS cube thus passed under one reading and failed under the other. The largest file was `maxModelBytes` plus `maxArrayBytes`, but the counter also counted the input buffer. The engine could thus write a container that it refuses to read. A small view of a large buffer passed each size check.
- Decision: mitigate.
- Mitigation (sections 15 and 17): `maxArrayBytes` counts each byte once. The count covers the input buffer and each copy that the engine makes. Such copies are the decode, the byte swap, the alignment copy, a stage copy and the container output. A view adds nothing. The largest file is `maxArrayBytes`, and the JSON region is also at most `maxModelBytes`. The parent copies a view into a buffer of its own length before the worker starts (issue #289). The writer runs the file check of the reader on its output.
- Phase: P1; now for issue #289.
- Test: a little-endian 300 MiB cube with no codec validates at the defaults. A 1 MiB view of a 256 MiB buffer reaches the worker as 1 MiB. For each limit setting, a container at the limit reads back, and one byte more gives `E_LIMIT` on write.
- Status: mitigated in the design (round 3). Issue #289 is open.

### R3-03 The refused names and id rule 1 refuse source names

- Members: I3-02 (high).
- Evidence: proven. A DOT source with the nodes `constructor`, `prototype` and `__proto__` renders to `json` today with no warning. GraphML keys with these names render too. Under the text of round 2, each gave `E_INPUT`.
- Failure: the `graph` vocabulary declares node keys unique, so rule 1 made each key the id. The id slot refused the three names. The design promised never to refuse a name that the engine accepts today.
- Decision: mitigate.
- Conflict: I3-02 proposes to remove the open-slot key from the refused slots, or to store open slots as pairs. The lead takes the first choice for keys and open-slot keys. Reason: the `Map` and `Object.hasOwn` rules already protect, and pairs give a second form for one map.
- Mitigation (section 3): the three names give `E_INPUT` only in a slot that a definition or the core fixes. Such slots are a prefix, a kind, a prop, a data key, a request key, a role and a level name. A written id and a written axis name are such slots too. A key and an open-slot key can hold them. Rule 1 makes a key the id only under three conditions. The key obeys the id grammar, holds none of `/`, `:`, `#` and `%`, and is not a refused name. Otherwise rule 2 gives a path form.
- Phase: P1.
- Test: the plan gate "Id vectors". DOT and GraphML sources with `constructor`, `prototype`, `__proto__`, `New York` and the empty name return to byte-equal `json`. A bad-corpus file with the written id `__proto__` gives `E_INPUT`.
- Status: mitigated in the design (round 3).

### R3-04 The id function collides, and its choices are open

- Members: I3-03 (high), K3-05 (medium), S3-07 (medium).
- Evidence: proven. Three probes gave duplicate ids from the rules of round 2: `chart:axis` and `core:axis` siblings, `doc:table` and `core:table` siblings, and the CSV `x,x,y`. The engine accepts `x,x,y` today and gives two traces `x`.
- Failure: the segment used the local name of the kind, and the index counted one kind. The reader thus made duplicate ids that its own validator refuses. Four more choices had two readings. The choices were the text and the scope of the index, the case of the hexadecimal digits and the id of a level node.
- Decision: mitigate. The risk of positional ids of R2-03 stays accepted.
- Conflict: K3-05 proposes `~1` for equal segments. The lead uses `#1`. Reason: the escape keeps `~`, so a key `x~1` gives the same text. The escape always changes `#`.
- Mitigation (section 3): the function binds readers only. On input, each unique id of the grammar is valid, and the engine never computes the id again (G4). The segment holds the full kind, with `.` in place of `:`. The root vocabulary declares one key space for rule 1. A later sibling with the same key gets `#1`, then `#2`. The hash form is `h:` and 32 lower-case hexadecimal digits. A level node has the segment `core.level#` and its index. The section states why the three forms never collide, with a table of test vectors.
- Phase: P1.
- Test: the vectors of section 3 are a test. `x,x,y` returns through the model to byte-equal `plot` bytes. A tree with `chart:axis` and `core:axis` siblings validates. A DOT file with the node `a` and the subgraph `a` returns.
- Status: mitigated in the design (round 3), with the accepted risk of R2-03.
- Round 4: R4-06 adds two rules. On a model input, the engine makes an id only for an element that it adds, and adds `~1` on a collision. The root of each scope has the fixed id `#root`.

### R3-05 The chunk reference and the mask have open byte choices

- Members: I3-04 (high), V3-11 (medium), S3-15 (low).
- Evidence: proven. Two container readers that one reviewer built from the text of round 2 refused the files of each other. One open choice alone was enough. A FITS mask gave the bytes 254, 15 under one bit order and 127, 240 under the other.
- Failure: the text left open the base of `offset`, the number form of the core fields and the deflate framing. The form of `codecs` and the input of the checksum were open too. The text also left open the end of the stream, the bit order of the mask and the decoder of the JSON region. Each choice alone breaks the interchange.
- Decision: mitigate. The P1 design commit holds a byte table with one answer for each choice.
- Conflict: V3-14 proposes a checksum over the stored bytes. The lead picks the decoded bytes. Reason: two writers or two runtimes give other stored bytes for one array. A checksum of the stored bytes thus changes with no change of the values.
- Mitigation (sections 5, 7 and 15): `offset` counts from the start of the file. The core count, length and offset fields are JSON numbers from 0 to 2^53 − 1. `codecs` is a list of objects, empty or `{"name": "deflate"}`. deflate is RFC 1950 through `inflateSync`, with `maxOutputLength` equal to `decodedLength`. The stream ends at the last byte of the chunk. The checksum is `sha256:` and 64 lower-case hexadecimal digits of the decoded bytes. Bit i of a mask is bit (i mod 8) of byte floor(i / 8), least significant bit first, and 1 marks a valid place. The JSON region is strict UTF-8 with no BOM. Hex test vectors go into `test/corpus/model/container/`. S3-15 also gets a duplicate check that sorts (section 17) and one digest for each scope (section 10).
- Phase: P1.
- Test: the plan gate "Container vectors". Each good vector reads, and each bad vector gives its named error, one for each choice. A mask with only pixel 0 invalid has the bytes 254, 15. Bad UTF-8 in the JSON region gives `E_INPUT` with its offset.
- Status: mitigated in the design and the plan (round 3).
- Round 4: R4-08 replaces "The offsets increase" with "The offsets never decrease", and decodes each string with the fatal decoder. The other open byte choices go to the P1 design commit.

### R3-06 The container version, flags, trailer and check order

- Members: S3-10 (medium), V3-09 (medium).
- Evidence: argued.
- Failure: an unknown ignorable bit gave a warning at each version, against the strict rule when the document version equals the reader version. The trailer was 0 in v1, so a v1 reader refused the reserved footer, and the minor path was closed. The text gave no check order. A v1 reader thus gave `E_INPUT` for a file with the JSON region after the binary region, not the refusal that names the critical flag.
- Decision: mitigate.
- Mitigation (sections 15 and 18): the checks run in a fixed order. The order is the signature, the version, the flags, the regions, the scanner, the chunk references and the decode. v1 defines no flag. A set bit in a file of the version of the reader or lower gives `E_INPUT`. In a file of a higher minor version, an unknown critical bit gives `E_UNSUPPORTED`, and an unknown ignorable bit gives one warning. An ignorable flag never changes the rendered bytes. A v1 writer writes a trailer of 0 and 0. A v1 reader accepts a trailer only in a higher minor version with an ignorable flag. The reader checks the bounds and never reads the bytes. The trailer never holds chunk data, and the footer index names only the JSON region.
- Phase: P1.
- Test: a 1.0 file with bit 16 set gives `E_INPUT`. A 1.0 reader of a 1.1 file with the JSON region after the binary region gives `E_UNSUPPORTED` that names its critical bit. A 1.1 file with the footer flag and a trailer reads with one warning.
- Status: mitigated in the design (round 3).
- Round 4: R4-22 replaces the last test. The footer index comes only with a critical flag (R5-17). A 1.0 reader of a 1.1 file with the footer index thus gives `E_UNSUPPORTED` that names the flag.
- Round 7: R7-15 replaces the fixed container version 1.1 of the tests. A test writes the version of the reader with the minor version plus one into bytes 8 to 11.

### R3-07 The version period of vocabularies and the container after the freeze

- Members: K3-02 (high), P3-11 (medium), K3-15 (low).
- Evidence: argued.
- Failure: the two periods had a definition for the core only. A vocabulary or a container at 0.y after the core freeze thus had two rules. The model formats became stable over vocabularies at 0.y. After the freeze, the pilot outputs, the fit2 fixtures and the conformance corpus were 0.y documents that a 1.0 reader refuses. The reproducible tests thus failed on the freeze commit.
- Decision: mitigate.
- Mitigation (sections 9 and 16; plan): the period is a property of each versioned item: the core, each vocabulary and the container. An item at major version 0 follows the exact-version rule, also after the core freeze. The reader table applies to items at 1.0 or higher. At the freeze, the core, the container and each base vocabulary that the slice used go to 1.0. Each other vocabulary goes to 1.0 at a release that the owner names, and stays experimental until then. The conformance corpus and the fit2 fixtures move to 1.0 in the freeze commit. The re-score test of the pilot pins its versions and retires at a version change, with its last result committed.
- Phase: P1 (rule), core freeze.
- Test: a reader with core 1.0 and `chem` 0.2 refuses a document with `chem` 0.1, and the error names `chem`. A container 0.2 read by a 0.1 reader gives `E_UNSUPPORTED`. CI on the freeze commit passes the conformance test and the fit2 test.
- Status: mitigated in the design and the plan (round 3).
- Round 4: R4-02 replaces "each base vocabulary that the slice used": at the freeze, only the core and the container go to 1.0. Each base vocabulary goes to 1.0 at the gate of its phase. R4-03 replaces the test: good files with reserved entries become bad files.

### R3-08 The reader table and `minVersion` on write

- Members: K3-03 (medium), I3-08 (medium).
- Evidence: proven (the version probe of the implementer) and argued (the version grid of the consistency reviewer).
- Failure: some cells of the reader table had two rules or the wrong class. An unknown optional vocabulary gave `E_UNSUPPORTED` in one row and opaque content in another. A typo of a kind in a document of an older or equal version gave `E_UNSUPPORTED`, not `E_INPUT`. A writer could not compute `minVersion`, because no data held the version that added each entry. A 1.0 engine could not write back a 1.1 document that it had read.
- Decision: mitigate.
- Mitigation (sections 8 and 9): the reader table has eight rows, and the first row that applies wins. A `minVersion` over the version of the document gives `E_INPUT`. For a document of an older or equal version, an unknown field, kind or closed value gives `E_INPUT`. For a newer document, an unknown kind or closed value gives `E_UNSUPPORTED`, and an unknown field stays as opaque data with a warning. An unknown optional vocabulary is not a case of the table, and its content is opaque. Each kind, prop and closed value has a `since` version in its definition file and in the manifest. A writer computes `minVersion` from the `since` data. A writer drops kept unknown fields with the loss record `core:unknownField` and writes its own version. Each name of `mustUnderstand` comes from a feature list, for example `core:tick.unit`.
- Phase: P1.
- Test: one bad-corpus file for each cell, each with one expected code. A 1.3 writer of a document with only 1.0 entries writes `minVersion` 1.0. A 1.0 engine reads, writes and reads again a 1.1 document with no error.
- Status: mitigated in the design (round 3).
- Round 4: R4-15 adds the unit codes to the reader table. A document with a unit code has a header entry for `unit`. R4-24 settles an optional vocabulary and `minVersion` in the first period.
- Round 7: R7-15 replaces the fixed version 1.1 of the test. The test computes `version` and `minVersion` from the version of the reader.

### R3-09 The minor-version rule and the reserved names

- Members: K3-04 (medium), V3-08 (medium), V3-15 (low).
- Evidence: argued. V3-15 measured the text of 330,000 instances.
- Failure: a minor version added only ignorable fields or new values of closed lists. Each reserved feature of section 18 needs a field that an old reader must not ignore. No reserved feature could thus come as a minor version. Some reserved items had no concrete name, so the manifest could not hold them. 330,000 instances as elements need about 51.65 MiB of text, close to `maxModelBytes`.
- Decision: mitigate.
- Mitigation (sections 9 and 18): a minor version can add a third sort: a reserved name of section 18 with the fields that it needs. A writer that uses such a name raises `minVersion`. Each item of section 18 has a concrete name now, for example `ragged` with `offsets`, `grid`, `samples` and `definitions`. A codec entry is an object `{name}`. A `sampleable` prop has two value forms. The array steps of `core:use` on an `_instance` dimension are a reserved name.
- Phase: P1 (names), the phase of each feature.
- Test: the manifest test passes `ragged` with `offsets` as 1.1. A 1.0 reader refuses such a document by `minVersion` and names `ragged`.
- Status: mitigated in the design (round 3). The array form of instances is reserved, not built.
- Round 7: R7-15 replaces the fixed version 1.1 of the test, as for R3-08. R7-08 gives a chunk form with a key of a reserved name the result `E_UNSUPPORTED`.

### R3-10 "Used" at the freeze, and a producer for `core:use`

- Members: K3-01 (high), V3-03 (high), I3-10 (medium).
- Evidence: argued (code-cited: `src/dxf/expand.ts`, `src/dxf/geometry.ts` and `src/sysml/structure.ts`). A probe of the two counts proves I3-10.
- Failure: the freeze rule had no definition of "used", so the frozen 1.0 core had three possible contents. DXF and SysML hold definition and use today. P1b must map them with manifest fields and no `BEND:` note, so `core:use` could not stay reserved. Each way out locked a break into the freeze. `maxExpansion` claimed the number of `MAX_DXF_EXPANSION`, but the units and the boundary differ.
- Decision: mitigate.
- Conflict: P3-07 proposes that P1 implements only the refusal of `core:use`, and P6 the rest. V3-03 offers a slice part, or vocabulary kinds in place of `core:use`. The lead adds a sixth slice part: `blocks.dxf` with `core:use`, through the generic expander. Reason: P1b and P2 need `core:use` before P6, and a vocabulary kind hides a core concept from the kill count (R3-13).
- Mitigation (sections 4, 9 and 17; plan): a slice producer writes a used entry from a corpus source, and a slice render reads it. A use in P1b or in the conformance corpus does not count. The design names the entries that stay with no use. P1 builds `core:use` with its validator and its expander. Section 4 fixes one placement for each use, the step order, the origin of a definition, the repeat frame and the use graph. Each placed copy at each level counts 1, and the count is at most `maxExpansion`. The DXF stage keeps its own flattened cost.
- Phase: P1, risky slice.
- Test: `blocks.dxf` through the generic expander gives the SVG of `expandDrawing`. The DXF verdict at a work of 500,000 and of 500,001 stays as today. The fit2 report lists each core entry that P1b uses. A docs test compares the reserved list of the freeze issue with the manifest.
- Status: mitigated in the design and the plan (round 3).
- Round 4: R4-03 replaces "The design names the entries": a recorder writes `test/model/slice-used.json`, and an entry is a core kind or field. R4-07 starts the count and the expansion at the drawn tree.

### R3-11 The level rule: digest input, origin and partial layouts

- Members: V3-01 (high), K3-06 (medium), K3-07 (medium), I3-07 (medium), S3-08 (medium).
- Evidence: proven. A float32 prop written as `0.1` and as its float64 text gave two digests. A legal rename of a prefix changed the digest. A nested embed scope in or out gave two digests.
- Failure: the digest left out the levels, so an edit of a source layout never made a lowered drawing stale. The TikZ drawing came from an engine stage but had the origin `source`, so an edit of the TeX text gave the old picture. A document could mark a forged drawing `origin: source` and skip the digest. The digest input had more than one byte form. The writer rule did not say how a partial BPMN layout renders.
- Decision: mitigate. Accept one risk: a drawing with a valid digest can differ from the meaning after a hand edit.
- Conflict: S3-08 proposes a loss record when a supplied drawing differs from a fresh lowering. The lead treats a level with an origin that the vocabulary does not declare as stale, so the engine lowers again. Reason: a compare needs a second lowering on each render.
- Mitigation (sections 2, 10 and 17): the origin `source` applies only when the source file holds the level, such as BPMN DI. A level from an engine stage, such as the TikZ SVG, has the origin `lowering` and a digest. On a model input, `origin` is engine data (G4), and the engine accepts `source` only for a source level that the vocabulary declares. The digest input is the meaning tree plus each source level of the scope, in a canonical form. The canonical form puts the vocabulary id in place of the local prefix and each array inline. Ids stay in the input, and a lowering writes each id that a `from` link names before the digest. The writer rule gives one choice for each view, with the records `core:staleLevel` and `core:partialLayout`. The threat model lists the accepted risk.
- Phase: P1, P6 (TikZ).
- Test: `positions.bpmn` to the model with an edited DI x gives the new x in SVG, or `core:staleLevel`. `collaboration.bpmn` through the model gives the SVG and the warning of today. A model with edited TikZ text renders the new text. A prefix rename keeps the level current. A `graph` document with a forged `origin: source` drawing gives a fresh lowering.
- Status: mitigated in the design (round 3), with one accepted risk.
- Round 4: R4-04 replaces "each array inline": the values enter as the SHA-256 of their canonical bytes. R4-05 adds the lowering options to the digest input.

### R3-12 Stored values have no scale and no offset

- Members: V3-02 (high).
- Evidence: proven. A generic read of `bitpix16.fits` in the container gave the stored values −32768, −30768 and so on, not the physical values.
- Failure: FITS stores integer data as (physical − BZERO) / BSCALE, and each unsigned 16-bit FITS image uses BZERO 32768. The record said that the FITS reader copies no value, and the array had no scale and no offset. A generic reader of the container thus showed wrong values with no warning.
- Decision: mitigate.
- Conflict: V3-02 offers two choices: store the physical values, or add core fields. The lead adds the core fields `scale` and `offset`. Reason: physical values need a copy of each value, and a BSCALE that is not a whole number gives back other stored integers.
- Mitigation (section 7): an array has the optional fields `scale` and `offset`. The physical value is `offset + scale × stored`. The stored form stays, and the FITS reader copies no value. BSCALE and BZERO, TSCALn and TZEROn, and the CF attributes `scale_factor` and `add_offset` go into these fields. BLANK goes to the mask. The fill and the mask apply to the stored form. A stage computes in float64, or with `BigInt` for `int64` and `uint64` with `scale` 1 and a whole `offset`. `equal` compares the stored values and the fields.
- Phase: P1 (fields), risky slice (the FITS part), P3.
- Test: `bitpix16.fits` through the container gives a blank, then 2000 to 22000, through a generic read. A file with BSCALE 0.5 gives the physical values. In the slice, the model value at (2, 0) equals the PNG pixel.
- Status: mitigated in the design and the plan (round 3).
- Round 4: R4-09 adds the range of `scale` and `offset`, the JSON string for a 64-bit `offset`, and physical values on demand. R4-10 adds a render with a fixed `min` and `max` to the slice test, because a percentile range hides a dropped `scale`.

### R3-13 The kill criterion measures artefacts

- Members: P3-01 (high), K3-12 (medium).
- Evidence: proven (the Wilson and operating-curve scripts of the plan reviewer, the size probe at scale and the results of the trial).
- Failure: the pilot row stopped the work with a probability of 0.67 at a true validity of 70 %, 10 points over its bar. The arm pooled two hosts, so 25 of 25 plus 12 of 25 gave a go. The slice row counted the P1b changes too, so the row could fire before the slice started. The size row read the trial core on samples of 19 bytes to about 3 KB, in a form with no positions. An add weighed as much as a break.
- Decision: mitigate.
- Conflict: P3-01 measures the size with no positions. K3-12 measures the model as the engine writes it. The lead takes K3-12 for the form, and P3-01 for the generated sources and the tolerance of 3 types. The go probabilities of P3-01 leave out the floor for each host. The lead computed them again with the floor.
- Mitigation (plan, section "The kill criterion"): the rows count breaking changes only and report adds. A new vocabulary kind that holds a relation, an embed, an array, an axis, a level, a use or a loss counts as one break. P1b counts against the P1 snapshot, and the slice against the P1b snapshot. The pilot stops at 23 or fewer of 50, or at one host under 15 of 25. The pilot goes at 37 or more of 50 with each host at 15 or more. Between the two, a second stage of 25 more prompts to both hosts goes at 70 or more of 100. The size row stops when more than 3 types have a marginal ratio over 16.
- Lead computation: the rule has a floor for each host. The go probability is 0.041, 0.202, 0.556, 0.878 and 0.985 at a true rate of 60, 65, 70, 75 and 80 %. The stop probability at 70 % falls from 0.67 to 0.44.
- Phase: plan.
- Test: the kill test prints each number from committed data. A fixture with 4 P1b changes and 0 slice changes gives a slice count of 0. A fixture with 25 of 25 and 12 of 25 gives "stop".
- Status: mitigated in the plan (round 3). The owner signs the numbers (Q15).
- Round 4: R4-01 replaces "A new vocabulary kind that holds a relation …" with the mechanical break count of the core manifest. R4-01 also adds a row for the base vocabularies. R4-18 replaces the two-stage pilot with one stage of 50 prompts. R4-17 names the generator of the size row.

### R3-14 The risky slice does not try the accept path

- Members: P3-02 (high).
- Evidence: argued (code-cited: `src/pairs.ts`, `src/fits/image.ts:130`).
- Failure: slice part 3 had only a rejection corpus, so the engine never read and rendered its own container. FITS pixels are big-endian, and no test read them back. Part 2 had an SVG compare for `markdown`, which has no `svg` pair. The freeze could thus fix the container and embed entries with no render on the accept path.
- Decision: mitigate.
- Mitigation (plan, gate "Slice equivalence"): part 3 needs equal PNG bytes from `fits` to `png` and from `fits` to `scng` to `png`. Part 3 uses BITPIX 16 with BZERO, BITPIX −32 and a container at an odd `byteOffset`, plus the bad corpus. Part 2 compares the HTML of `markdown` to `html` with the HTML through the model. A model with the fence text removed renders the fence from its subtree, equal to the native fence SVG. Each part runs the security tests of its route.
- Phase: plan.
- Test: a mutant that ignores `endian` fails the PNG compare. A mutant that skips the subtree route fails part 2.
- Status: mitigated in the plan (round 3).
- Round 4: R4-10 adds forcing cases to parts 3, 5 and 6.

### R3-15 An SVG sanitiser gap in the current engine

- Members: S3-02 (high), S3-13 (medium).
- Evidence: proven. The lead holds the evidence. This public register gives no detail of the gap.
- Failure: an SVG sanitiser gap in the current engine, fixed by PR #290. The model shows opaque SVG through the same sanitiser.
- Decision: mitigate in the current engine first.
- Mitigation (section 11; plan): PR #290. The output of `sanitizeSvg` reads the same under an XML parser and under an HTML parser. The sanitiser gate of the plan checks the property on the hostile corpus. PR #290 is done before the security gates.
- Phase: now (PR #290), security gates.
- Test: the plan gate "Sanitiser and escaping".
- Status: open in the current engine (PR #290). The gate is in the plan (round 3).
- Round 4: closed in the current engine. PR #290 is merged (commits 58b8d59 and 7151d42). The gate stays in the plan (R4-27).

### R3-16 The cost and bounds of the sanitiser, and raster images

- Members: S3-12 (medium), S3-04 (medium).
- Evidence: proven. 273 KiB of nested `<g>` took 1.4 s in `sanitizeSvg`, and the time rose fourfold for each doubling. A document type declaration stayed with no warning. On Node, the base64 text of 400 MiB throws `ERR_STRING_TOO_LONG`.
- Failure: the run time of the sanitiser grows with the element count times the depth. The sanitiser had no element limit and no bound on the fan-out of SVG `use`. The image rule checked only the signature, and added `gif` and `webp` with no header parser. No byte, side, pixel or count limit applied, so the notebook route was stricter than the model.
- Decision: mitigate.
- Mitigation (sections 11, 17 and 18): the run time of `sanitizeSvg` is linear, with a nesting limit and an element limit. The sanitiser drops each document type declaration and refuses an SVG `use` that names an element that holds a `use`. A refused opaque SVG gives a loss record. A raster image is `png` or `jpeg` only, after the limits of `checkImage`: 4 MiB, a side of 8,192 and 16,777,216 pixels. A document holds at most 256 images and 16 MiB of images. The same check applies inside SVG content and to a `data:` URL. An image over a limit gives a loss record. `gif` and `webp` are reserved.
- Phase: now (item N15), P1.
- Test: 10 MiB of nested `<g>` gives `E_LIMIT` in under 1 s. An SVG with 10 levels of 10-way `use` gives a loss record. A 512 MiB PNG chunk gives a loss record, not `E_INTERNAL`. A 30,000 × 30,000 PNG of 1 MiB gives a loss record in `png` and `pdf`.
- Status: mitigated in the design (round 3). The change of the current sanitiser is item N15.

### R3-17 Embed routes, notebook cells and the edit contract

- Members: S3-06 (medium), V3-07 (medium), V3-06 (medium).
- Evidence: argued (code-cited: `src/markdown/blocks.ts`, `src/ipynb/document.ts:96-101`).
- Failure: the model permitted each input type as an embed, through the browser and TeX stages. The native Markdown stage permits only 6 languages that need no browser. Each notebook cell was an embed, so `maxEmbeds` 64 refused ordinary notebooks. A model host could edit an embedded diagram only as text. A tree edit was dropped, and a text edit gave a false warning.
- Decision: mitigate.
- Conflict: V3-06 offers a writer from a tree to source text for each fence language in P5, or text-less embeds for a few languages. The lead permits a text-less embed only for a language whose subtree the engine can render and write back: `dot`, from the slice. Reason: a writer for each fence language is P5 work with no measured need.
- Mitigation (section 11): the text is the source of truth, and a host edits the text. A subtree that differs from the text gives one warning that says the engine used the text. The embed routes are the 6 languages of `DIAGRAM_LANGUAGES`: `dot`, `mermaid`, `math`, `sysml`, `plot` and `wavedrom`. Another type gives `E_UNSUPPORTED`. A notebook cell is a `doc` element, not an embed. `position.source` uses `{up, id}`. The embedded text counts against the content budget.
- Phase: P1, P4.
- Test: a notebook with 200 Markdown cells and 3 fences passes. A notebook with 65 fences gives `E_LIMIT` before the first render. A text-less Mermaid embed gives `E_UNSUPPORTED` that names the language.
- Status: mitigated in the design (round 3).
- Round 4: R4-14 adds a rule. An embed with source text gets no check of its nested header, so only an embed with no source text can become `core:error`.

### R3-18 Use cycles through scopes, and `up` past the root

- Members: S3-09 (medium).
- Evidence: argued.
- Failure: the use graph had no nodes and no edges. A `core:use` inside its own definition, or inside an embed that names its holder, was no cycle under the old rule. Each copy then held a new use, and the count before the expansion saw one instance. An `up` greater than the depth of the scope had no rule.
- Decision: mitigate.
- Mitigation (section 4): the nodes of the use graph are the elements of all scopes. An edge goes from an element to each child and to each nested root, and from a use to its definition. The graph must have no cycle. A use inside its own definition is thus a cycle and gives `E_INPUT`. `up` goes from 1 to the depth of the scope, and a larger `up` gives `E_INPUT`.
- Phase: P1.
- Test: a use inside its definition, and an embedded use with `{up: 1}` to its holder, give `E_INPUT` before the expansion. An `up` equal to the depth plus 1 gives `E_INPUT`, not `E_INTERNAL`.
- Status: mitigated in the design (round 3).

### R3-19 Limit parity, the work bound of a model and the JSON depth

- Members: S3-03 (medium), P3-04 (medium), S3-14 (low), I3-12 (low), P3-14 (low).
- Evidence: proven. The scan pattern of round 2 found 107 of about 170 throw sites of `E_LIMIT`. At a JSON depth of 8,192, a recursive JCS, a recursive walk and `structuredClone` passed in a worker. All of them threw on the Node main thread.
- Failure: `maxModelBytes` removed the work bound of `maxSourceBytes`, so a model could hold more content than any accepted DOT source. The limit scan saw about 63 % of the sites, and the P1 gate contradicted the rule that each phase moves its stages. The field `limit` was lost at the worker boundary. The JSON depth of 8,192 refused documents inside each configured limit. The depth test reached only the scanner.
- Decision: mitigate.
- Conflict: S3-14 proposes a JSON depth that the limits give, or a key. The lead raises the fixed bound to 32,768, over each document inside the other limits. Reason: one constant keeps the scanner simple, and no caller needs the key.
- Mitigation (section 17; plan gates): for a model input, `maxSourceBytes` bounds the content. The content is the UTF-8 bytes of each key, free text value and embedded source text. The type of `RenderError` requires a limit id with `E_LIMIT`, and a committed baseline list of old sites only shrinks. The worker protocol carries `limit` to the parent, and `check` puts it into the `Diagnostic`. The JSON depth bound is 32,768. Parity lists each pair with two ids and leaves out the heap.
- Phase: P1, security gates.
- Test: a model with the content of an 11 MiB DOT source gives `E_LIMIT` with the limit `maxSourceBytes`, as the native source does. The typecheck fails on `E_LIMIT` with no id. The gate "Deep documents" runs at the JSON depth bound, in a worker and on the main thread.
- Status: mitigated in the design and the plan (round 3).
- Round 4: R4-23 replaces the type rule: a site not moved yet passes the limit id `unregistered`. R4-11 replaces the deep test: an unknown field nests to the JSON depth bound, under `bun test` and `test:node`.

### R3-20 Quoted engine text and counting units

- Members: S3-11 (medium), I3-11 (low), I3-13 (low).
- Evidence: proven. `JSON.stringify` kept 6 Unicode tag characters raw, and the visible text was `"ok"`. One reading of the depth base refused 8,193 nested arrays, and the other reading accepted them. One object with 5,167,031 keys took 13.4 s on Node, over the target of 10 s.
- Failure: the quoting rule escaped only control, bidi and line-separator characters. Tag characters thus put hidden text for a model host into warnings and errors. The bases and units of the counts had two readings. No shape of the benchmark had many keys in one object.
- Decision: mitigate.
- Mitigation (section 17): a quoted value escapes each code point outside U+0020 to U+007E as `\u` escapes, with surrogate pairs. The cut at 256 code points comes before the escape. The scanner counts objects, arrays, strings, numbers and literals as values. A key is not a value, and the top value has depth 1. The duplicate-key check sorts the keys of each object, in O(k log k). The time benchmark adds the shape of many keys in one object.
- Phase: P1.
- Test: a key with U+E0041 to U+E005A comes out as `\udb40\udc41` and so on. A cut never splits an escape. Each limit has a test at the limit and at the limit plus one (G5).
- Status: mitigated in the design (round 3).
- Round 4: R4-24 adds lower-case hexadecimal digits, the cut mark `[N more]` and a model depth with the root at 1.
- Round 6: R6-07 replaces the escapes, the cut at 256 code points and the test of the tag characters. They follow the section "The text of a warning" of the engine design, with the function `returnedWarning`.
- Round 7: R7-06 makes `returnedWarning` run once on each text. For a warning, the model applies only the quote, and the API boundary applies the function.

### R3-21 Numbers: float32 text, range, underflow, NaN and core fields

- Members: V3-12 (medium), I3-09 (medium), K3-13 (low).
- Evidence: proven. The float64 text of a float32 took 17.6 characters on average, against 9.0 for the shortest text. `3.4028235e38` was valid under one reading and `E_INPUT` under the other. `1e-46` became 0 with no rule.
- Failure: the rule of round 2 wrote each float32 as its float64 text, so float32 data was about twice as long. The freeze would lock the rule. The range, the underflow and NaN in `equal` had two readings. Core numeric fields had no data type, so `"4096"` and `4096` each passed under one rule only.
- Decision: mitigate.
- Conflict: R2-14 chose the float64 text, to get one text for JCS. The lead goes back to the shortest text and runs JCS on the canonical texts. Reason: the shortest text that `Math.fround` returns to the value is also one text, and the float64 text costs a factor of 2.
- Mitigation (section 5): the canonical text of a float32 v is `String(Number(v.toPrecision(p)))`, with the smallest p from 1 to 9 whose `Math.fround` is v. `0.1` thus stays `0.1`. A float32 is in range when `Math.fround` is finite, so `3.4028235e38` is valid. A non-zero float32 lexeme that becomes zero gives `E_INPUT`. `equal` uses `Object.is`. The core count, length and offset fields are JSON numbers from 0 to 2^53 − 1. The tick ratio holds two whole numbers from 1 to 2^32 − 1 with no common factor.
- Phase: P1.
- Test: the plan gate "Float32 texts" compares 10^6 random values on Node and on Bun. A table test covers the four float32 edge texts and NaN in `equal`. `0.1` in a float32 array returns as `0.1`.
- Status: mitigated in the design and the plan (round 3).
- Round 4: R4-25 replaces "the smallest p" as a claim of the shortest text. The rule defines the canonical text, and six vectors test it.

### R3-22 The meaning of a `utc` count, and the pair form

- Members: V3-10 (medium).
- Evidence: argued (code-cited: `src/cdf/time.ts:60-80`).
- Failure: the record said that a `utc` count holds a leap second exactly. CDF_EPOCH, FITS MJD, Unix time, GPX and USD count days of 86,400 s, and no closed value named that scale. The pair form had no tick rule, and the fill of EPOCH16 had no place.
- Decision: mitigate.
- Conflict: V3-10 offers a new closed value as a second choice. The lead defines `utc` as days of 86,400 s. Reason: each current reader counts so, and a new value adds a choice that no reader needs.
- Mitigation (section 6): a `utc` count counts days of 86,400 s, and a leap second has no count. TT2000 uses `tt` or `tai`, where a leap second is exact. The pair form has the `units` `s` and `ps` and no tick. A source fill that the form cannot hold, such as the EPOCH16 value −1.0E31, goes to the mask. The source value stays as a vocabulary word.
- Phase: P1, P3.
- Test: a CDF_EPOCH value of 2019 to the model and to TT2000 gives the result of `src/cdf/time.ts`. A fill record of EPOCH16 is masked.
- Status: mitigated in the design (round 3).

### R3-23 Units: `dB` against UCUM, part units and undeclared log units

- Members: K3-11 (medium), V3-13 (low).
- Evidence: argued. The UCUM definitions of `B` and `B[V]` are not verified.
- Failure: the codes were UCUM codes, but `dB` took its `k` from the property. A UCUM tool reads −60 `dB` as a power level and gets 10^−6. Part units had no declared place. A `dB` column with no declaration, such as a CSV header, had no rule.
- Decision: mitigate.
- Mitigation (sections 6 and 7): the rows `B` and `dB` are rows of the project, with `k` from the property. The record documents the difference from UCUM. "Log property" replaces "level property". A log unit on a value with no declaration keeps its code, and a conversion gives a loss record and no result. A part axis with `units` has a `core:axis` declaration with the local name `_part`. A code in `units` wins over the `unit` of the array.
- Phase: P1, P3.
- Test: a CDF variable with the `UNITS` "dB" keeps the code and refuses a conversion with a named reason. `filter-db.snp` gives the same linear values in the engine and through the model.
- Status: mitigated in the design (round 3).

### R3-24 Values that differ between runtimes

- Members: I3-06 (medium).
- Evidence: proven. Over 20,000 inputs, Node and Bun differed in the last digit for 3 % to 38 % of the inputs. The functions were `sin`, `cos`, `exp`, `pow`, `hypot` and `atan2`. `cellVectors` gave other cell vectors for 9 of 244 triclinic cells.
- Failure: derived values and unit conversions differ between runtimes in the last digit. `equal` and the warning for a changed derived value thus differ between Node and Bun. The deflate output differs too.
- Decision: mitigate.
- Mitigation (sections 5, 12 and 15): `equal` compares a derived number within a relative 2^−40. A kept derived value in that bound gives no warning. The expected files come from Bun, and the Node test compares through `equal`. The checksum covers the decoded bytes, and the engine writer writes no codec by default.
- Phase: P1; now for item N16.
- Test: the model gates run on Node and on Bun in CI with one set of expected files. A triclinic CIF written on Node and read on Bun gives no warning.
- Status: mitigated in the design (round 3). Item N16 is open.
- Round 4: R4-16 replaces "a relative 2^−40" with `|a − b| ≤ 2^−40 × max(|a|, |b|, s)`, where the engine function declares s.

### R3-25 The view request: replace or merge

- Members: K3-08 (medium).
- Evidence: proven (a probe with a VCD model).
- Failure: one section said that the options of the caller replace the recorded part. Another section said that the recorded part gives the defaults, key by key. A VCD model with `from` and `to` thus gave two outputs or an error.
- Decision: mitigate.
- Mitigation (sections 13 and 16): a view uses the recorded request part only when the caller gives no options. The options of the caller replace the recorded part as a whole.
- Phase: P1.
- Test: the probe case gives the output of the replace rule through the model.
- Status: mitigated in the design (round 3).
- Round 7: R7-14 applies the replace rule to each option set apart. An option of the caller in one set never replaces the record of another set.

### R3-26 Source coverage for parsers of a third party and opaque bytes

- Members: K3-09 (medium), P3-03 (medium).
- Evidence: proven (two DOT probes) and argued (code-cited: the imports of `@viz-js/viz`, `occt-import-js` and `@mathjax/src`).
- Failure: the engine has no DOT parser. `dot` to `json` uses `dot_json` of Graphviz, which holds no source position. Slice part 1 could thus not report byte ranges. The coverage gate permitted no opaque byte, against the opaque budget. Seven types use a parser of a third party.
- Decision: mitigate.
- Conflict: K3-09 offers a DOT tokenizer, or an exemption with a budget. The lead adds the DOT tokenizer to the slice. Reason: `dot` is the first slice part, and its coverage is the model for the other types.
- Mitigation (section 14; plan): a range can map to opaque content, and the opaque budget bounds those bytes. A type with a parser of a third party needs a tokenizer of its own with a mutant list, or a stated opaque budget. The DOT model holds the attributes that Graphviz resolves, and a default statement maps to props. The P1 design commit defines the no-cheat walk: a bag of leaves and a closed reviewed list.
- Phase: P1, risky slice.
- Test: slice part 1 runs the coverage walk on `test/corpus/dot` with no gap. A `tikz` source passes at 100 % opaque under its stated budget. A DOT source with a comment fails when the tokenizer drops the comment.
- Status: mitigated in the design and the plan (round 3).

### R3-27 A small form for a model host: views and parts of a model

- Members: V3-04 (medium), V3-05 (medium).
- Evidence: proven. The schemas `solid`, `molecule`, `waveform` and `graph` refuse the 19 types with no `json` pair. The graph view was only 1.19 times smaller than the model, and the molecule view 1.25 to 1.37 times.
- Failure: the example "`solid` for a mesh type" was false, so no view fit any of the 19 types without a change of its schema. Only the plot family had a small view. Nothing gave a model host a part of a large model.
- The 19 types: ten types are documents, formulas, molecules, diagrams and waveforms: `math`, `mathml`, `tikz`, `html`, `markdown`, `ipynb`, `smiles`, `mol`, `bpmn` and `wavedrom`. Nine types are solids, meshes and scenes: `step`, `iges`, `brep`, `stl`, `glb`, `obj`, `3mf`, `usda` and `usdz`.
- Decision: mitigate. Accept the size of the graph and molecule forms as a risk.
- Mitigation (sections 16, 18 and the open risks): while the views are experimental, the owner can widen a view for a new type. The owner can widen the `source` list or add optional fields (Q21). `molecule` for `mol` and `graph` for `bpmn` are candidates. The other types get a `model` pair only. The `model` output reserves the options `pointer`, `depth` and `maxElements` for a part, with a loss record for each cut. The stream form is reserved as a framing of one tree.
- Phase: P1 (reservation), P2 (views).
- Test: a docs test lists each entry of `INPUT_TYPES` with a view or "model only". `stl` to `json` gives `E_UNSUPPORTED`.
- Status: mitigated in the design (round 3), with one accepted risk.

### R3-28 The security gates have no cases

- Members: P3-05 (medium).
- Evidence: argued (code-cited: the plan rows of the security gates and the slice).
- Failure: the security step came before the slice, when no model route rendered. Parity, no network and no script thus iterated an empty set and passed.
- Decision: mitigate.
- Mitigation (plan, the step "Security gates"): the step builds the route table `test/model/routes.ts`, and each security test reads it. At the step, the table holds the validator route. Each slice part adds its route and its hostile cases. A test fails when a route has no hostile case for one of its formats. A source scan fails when `src/` has a model entry that is not in the table.
- Phase: plan.
- Test: a test pull request that adds a route in `src/` with no row in the table fails. Each security test checks that its case count is at least the count of the routes times their formats.
- Status: mitigated in the plan (round 3).

### R3-29 Phase scopes: P5 needs P6, and four types have no phase

- Members: P3-06 (medium).
- Evidence: proven. 40 types have an `svg` pair, and 12 of them get their model only in P6. `smiles`, `mol`, `wavedrom` and `bpmn` were in no phase scope.
- Failure: the P5 gate needed SVG equivalence for each type with an `svg` pair, which needs the work of P6. Four types had no phase.
- Decision: mitigate.
- Mitigation (plan): the P5 gate covers each type with a model output at P5. The P6 gate adds the four tests for each type of P6. `smiles`, `mol` and `bpmn` go to P2, and `wavedrom` goes to P3. A docs test checks that each entry of `INPUT_TYPES` is in exactly one phase scope.
- Phase: plan.
- Test: the docs test fails when an entry of `INPUT_TYPES` is in no scope cell.
- Status: mitigated in the plan (round 3).

### R3-30 The scope before the go, and the no-go path

- Members: P3-07 (medium), P3-10 (medium).
- Evidence: argued (code-cited: `src/index.ts:6`, `src/index.ts:69` and `src/config.ts:300`).
- Failure: before the go, the plan built most domain vocabularies and the expander, so a no-go saved little. A no-go after a release removed exported configuration keys and the field `limit`, which is a break.
- Decision: mitigate.
- Conflict: P3-07 proposes that P1 implements only the refusal of `core:use`. The lead keeps the expander in P1 (R3-10).
- Mitigation (sections 16 and 17; plan): before the go, the model limits have no configuration key. The keys join `SciengConfig` and the environment names only after the go. P1b defines its domain vocabularies only in `test/model/fit2/`. On a no-go, `RenderError.limit`, `LIMITS`, the limit functions, and the byte ranges and loss records of the readers stay. The validator, the scanner, the container, the vocabularies and the model routes leave. `json` leaves experimental at the next release. Each step before the go gives an estimate of its lines.
- Phase: plan.
- Test: the release guard fails when `SciengConfig` has a model key and `signatures/go.md` does not say "go".
- Status: mitigated in the design and the plan (round 3).

### R3-31 The pilot protocol

- Members: P3-08 (medium).
- Evidence: argued (code-cited: the pilot section of the plan).
- Failure: hosted models are not deterministic, and the plan fixed no temperature and no run count. Nothing made the lead commit each attempt. The arms had gaps, and the contract review came after the pilot.
- Decision: mitigate.
- Conflict: P3-08 proposes 50 distinct prompts in each arm, each to both hosts. The lead uses 25 prompts, each to both hosts. Reason: an arm then has 50 documents, as the kill rows assume, and the second stage adds 25 prompts.
- Mitigation (plan, section "The pilot"): the run uses a raw API with no tools and no repository, and a fixed temperature in the commit. The lead runs one time and commits each attempt with its request id and time. The first arm gives the writer guide and no schema, and the second arm gives the schema too. Constrained decoding is a third arm. The contract review (Q7) comes before the pilot commit, and the kill uses the arm of the contract. The re-score test pins its versions.
- Phase: plan.
- Test: the re-score test checks that the count of attempts equals hosts times arms times prompts times the planned tries.
- Status: mitigated in the plan (round 3).
- Round 4: R4-18 replaces the two stages with one stage of 50 prompts to both hosts. The pre-run commit names the kill arm, and the count test counts first tries and repairs.

### R3-32 Signatures and checks that need the git history

- Members: P3-09 (medium).
- Evidence: proven. The test job of CI checks out at depth 1, and only two jobs fetch the full history. The repository has no CODEOWNERS file.
- Failure: the docs test that compares two dates, and the check of two commits with one core version, need the git history. "The owner signs in its own commit" had no form that a test can check.
- Decision: mitigate.
- Mitigation (plan, section "Signatures"): each act of the owner is a file in `docs/analysis/universal-model/signatures/`: `kill.md`, `go.md` and `freeze.md`, with a fixed form. A CODEOWNERS rule makes the review of the owner necessary on that path, and the lead does not merge such a pull request (Q22). The tests read files, not the history. Each core version has one manifest file, so two claims of one version give a git conflict.
- Phase: plan.
- Test: `go.md` with a fired stop row fails the kill test. The kill test fails when the design file holds the core section and `kill.md` is absent.
- Status: mitigated in the plan (round 3). The CODEOWNERS file is a task of the lead before the kill step.
- Round 4: R4-19 replaces the CODEOWNERS control with owner question Q23. R4-19 also adds `test/model/manifests/SHA256SUMS`.

### R3-33 The definition of a core change

- Members: P3-12 (medium).
- Evidence: argued.
- Failure: "an add, a remove, a rename or a type change" missed a changed value, such as the alignment, `maxChunks` or a limit default. After the freeze, CI let such a change pass, against the plan test of the alignment constant.
- Decision: mitigate.
- Mitigation (plan, section "The core manifest"): a core change is an add or a remove of an entry. A change of the name, the type or the value of an entry is a core change too. A changed code of a rule id is a core change too. A rename counts once when the entry carries `renamedFrom`. After the freeze, CI fails on each core change other than an add.
- Phase: plan.
- Test: a fixture that changes the alignment from 64 to 8 fails. A fixture that renames an entry with `renamedFrom` counts 1.
- Status: mitigated in the plan (round 3).
- Round 4: R4-01 replaces the definition. A break is a change of an entry of the core manifest, of a named core rule or of an expected output. Each named core rule has test vectors.

### R3-34 The rows of the current code in the plan

- Members: P3-13 (medium).
- Evidence: proven (issues #287 and #288 exist).
- Failure: #288 was in no row, and the row of N10 said "issue to come" when #287 existed. #287 has four steps with two different deadlines. The `gpx` part of #281 must come before the slice.
- Decision: mitigate.
- Mitigation (plan, section "Current code and plan tests"): step 1 of #287 comes before the P1 design commit. Steps 2 to 4 of #287 come before the slice. #288 and PR #290 come before the security gates. #289 and the `gpx` part of #281 come before the slice. The other readers of #281 come before P2.
- Phase: plan.
- Test: the docs test of N0 passes with the rows.
- Status: mitigated in the plan (round 3).

### R3-35 Smaller gaps and text drift

- Members: K3-14 (low), P3-15 (low), V3-14 (low), I3-14 (low).
- Evidence: argued (code-cited).
- Failure: some text of earlier rounds stayed, with small gaps. The research specification said that the 13 schemas retire. Some replaced rules of the register had no line that marks them. The roadmap and the plan disagreed on counts. The value types had no closed list, and `core:view` had no fields. The JSON Schema validator of the tests knows 17 keywords only. The omit rule did not cover the list values of vocabulary props.
- Decision: mitigate.
- Mitigation (sections 2, 5 and 8; plan; register): the design record lists the value types and gives `core:view` the fields `name` and `target`. Section 8 names the keyword set of the generated schemas, and P1 adds the keywords to `test/support/json-schema.ts`. Each vocabulary declares for each list prop whether an empty list has a meaning. The register gets a line "Round 3" for each replaced rule. The plan fixes its text on the proof steps, the P1 vocabularies and the hot files. The plan also fixes the option values of the projection test, the fit2 rule and the contract review. The checksum covers the decoded bytes (R3-05), and `position.source` uses `{up, id}` (R3-17). The research specification and the roadmap need edits by the lead (items N17 and N18).
- Phase: P1, plan.
- Test: the docs tests of N0. The conformance test runs over the whole corpus with the extended validator.
- Status: mitigated in the design and the plan (round 3). Items N17 and N18 are open.
- Round 4: items N17 and N18 are done. Commit d064003 edits the research specification and two parts of the roadmap, and round 4 edits the phase count of the roadmap (R4-27).
- Round 6: R6-17 corrects the release fact. Release 1.3.0 is never published, and release 1.3.1 ships in its place.

## 18. Items about the current code after round 3

These items exist today, with or without the model. They continue the tables of sections 3 and 11. Items N17 and N18 are documents outside the design record and the plan.

| Item | Source | Problem | Action | Status |
|---|---|---|---|---|
| N13 | S3-05, I3-05 | A `Uint8Array` source that is a view of a larger buffer reaches the worker by structured clone. The clone copies the whole buffer on Node and on Bun, past the check of `maxSourceBytes`. | Copy the view into a buffer of its own length before the worker starts. | Open, issue #289. Before the risky slice. |
| N14 | S3-02, S3-13 | An SVG sanitiser gap in the current engine, fixed by PR #290. | Merge PR #290. | Done in round 4: PR #290 is merged. |
| N15 | S3-12, S3-04 | The run time of `sanitizeSvg` grows with the element count times the depth. The sanitiser has no element limit and no bound on the fan-out of SVG `use`, and keeps a document type declaration. The image check of the notebook stage does not apply to a raster image inside SVG content. | Make the run time linear. Add nesting and element limits, drop the declaration and bound `use`. Apply `checkImage` inside SVG content. | Open, issue to come. Before the security gates. |
| N16 | I3-06 | The `Math` functions give another last digit on Node and on Bun for some inputs. `cellVectors` of `src/molecule/cell.ts` gave other cell vectors for 9 of 244 triclinic cells. | Find each stage whose output uses these functions. Compare such numbers within a tolerance in the tests, or compute them with one method on both runtimes. | Open, issue to come. Before P2. |
| N17 | K3-14 | The research specification says, under "Decisions of the owner", that the 13 current schemas retire. Owner decision Q2 keeps them as views. | The lead edits the specification. | Done in round 4 (commit d064003). |
| N18 | K3-14, P3-15 | The roadmap says "a new input type" for P5, where the plan adds two. Its P6 row leaves out `ragged`. The roadmap says "six build phases", where the plan has one core phase and five build phases. | The lead edits the roadmap. | Done in round 4 (commit d064003 and the round-4 commit). |

## 19. Owner questions of round 3

The design record and the plan use each lead default now. The owner can change each default at the review. Round 3 changes six defaults of earlier rounds and adds two questions. Q15, Q16 and Q22 block P1.

| Q | Question | Themes | Lead default |
|---|---|---|---|
| Q7 | The pilot: which model hosts, and a contract review with the maintainer of `scieng-mcp`? | R1-31, R3-31 | Two model hosts. The contract review comes before the pilot commit. The kill uses the arm that the tool contract gives, and with no such decision the first arm. |
| Q15 | The numbers of the kill criterion, signed before P1 in `signatures/kill.md`. | R2-25, R3-13 | Breaking core changes of P1b: over 5, against the P1 snapshot. Breaking core changes of the slice: over 3, against the P1b snapshot. The pilot stops at 23 or fewer of 50, or at one host under 15 of 25. The pilot goes at 37 or more of 50 with each host at 15 or more. Between the two, a second stage goes at 70 or more of 100. The size: more than 3 types with a marginal ratio over 16. Round 4 replaces this default (section 26). |
| Q16 | The risky slice, and the reserved names of the freeze. | R2-27, R3-10, R3-14 | Six parts, with `blocks.dxf` and `core:use` as part 6. `core:use` is in core 1.0. An entry is used when a slice producer writes it from a corpus source and a slice render reads it. The design names the entries that stay with no use. Round 4 replaces this default (section 26). |
| Q18 | The memory of a model render. | R2-05, R3-01, R3-02 | The default of `maxArrayBytes` is a quarter of `maxMemoryMb`, with a range from 1 MiB to `maxMemoryMb` minus 16 MiB. A model heap under 16 MiB gives `E_LIMIT`. `maxModelBytes` 64 MiB with the same check on write. `maxJsonValues` 8,000,000. P1 confirms each number with a benchmark. |
| Q19 | When do the views leave experimental? | R2-35, R3-30 | At the first release after the P2 gate passes. The owner names the release. On a no-go, at the next release. |
| Q20 | Does a new input type get a `json` pair? | R2-18, R3-27 | Only when one of the 13 views fits, with Q21. No view fits a mesh type. Otherwise the type gets a `model` pair only. |
| Q21 | While the views are experimental, can a view widen its `source` list or add optional fields for a new type? | R3-27 | Yes. The owner decides each case. `molecule` for `mol` and `graph` for `bpmn` are candidates. |
| Q22 | Is each act of the owner a signature file with a required review of the owner? | R3-32 | Yes. The files are `kill.md`, `go.md` and `freeze.md` in `docs/analysis/universal-model/signatures/`. A CODEOWNERS rule requires the review of the owner, and the lead never merges such a pull request. Round 4 replaces this default (section 26). |

## 20. Completeness check of round 3: ID to theme

74 IDs, each in exactly one theme.

| ID | Theme | ID | Theme | ID | Theme | ID | Theme | ID | Theme |
|---|---|---|---|---|---|---|---|---|---|
| I3-01 | R3-01 | K3-01 | R3-10 | S3-01 | R3-01 | P3-01 | R3-13 | V3-01 | R3-11 |
| I3-02 | R3-03 | K3-02 | R3-07 | S3-02 | R3-15 | P3-02 | R3-14 | V3-02 | R3-12 |
| I3-03 | R3-04 | K3-03 | R3-08 | S3-03 | R3-19 | P3-03 | R3-26 | V3-03 | R3-10 |
| I3-04 | R3-05 | K3-04 | R3-09 | S3-04 | R3-16 | P3-04 | R3-19 | V3-04 | R3-27 |
| I3-05 | R3-02 | K3-05 | R3-04 | S3-05 | R3-02 | P3-05 | R3-28 | V3-05 | R3-27 |
| I3-06 | R3-24 | K3-06 | R3-11 | S3-06 | R3-17 | P3-06 | R3-29 | V3-06 | R3-17 |
| I3-07 | R3-11 | K3-07 | R3-11 | S3-07 | R3-04 | P3-07 | R3-30 | V3-07 | R3-17 |
| I3-08 | R3-08 | K3-08 | R3-25 | S3-08 | R3-11 | P3-08 | R3-31 | V3-08 | R3-09 |
| I3-09 | R3-21 | K3-09 | R3-26 | S3-09 | R3-18 | P3-09 | R3-32 | V3-09 | R3-06 |
| I3-10 | R3-10 | K3-10 | R3-02 | S3-10 | R3-06 | P3-10 | R3-30 | V3-10 | R3-22 |
| I3-11 | R3-20 | K3-11 | R3-23 | S3-11 | R3-20 | P3-11 | R3-07 | V3-11 | R3-05 |
| I3-12 | R3-19 | K3-12 | R3-13 | S3-12 | R3-16 | P3-12 | R3-33 | V3-12 | R3-21 |
| I3-13 | R3-20 | K3-13 | R3-21 | S3-13 | R3-15 | P3-13 | R3-34 | V3-13 | R3-23 |
| I3-14 | R3-35 | K3-14 | R3-35 | S3-14 | R3-19 | P3-14 | R3-19 | V3-14 | R3-35 |
|  |  | K3-15 | R3-07 | S3-15 | R3-05 | P3-15 | R3-35 | V3-15 | R3-09 |

Counts by reviewer: I3 14, K3 15, S3 15, P3 15, V3 15. Total 74. Counts by severity: high 13, medium 47, low 14.

## Part 4: round 4

## 21. Method of round 4

Five adversaries attacked the design record and the plan of round 3 in parallel. Each adversary had the brief of round 3, with the text of round 3 as its target. Each adversary could not edit the repository. Some adversaries ran proof scripts against Node 22, Bun and the engine.

| Adversary | Prefix | Role | Findings | Critical | High | Medium | Low |
|---|---|---|---|---|---|---|---|
| Implementer | I4 | Builds the core algorithms from the design text alone, on Node and on Bun. | 14 | 0 | 0 | 9 | 5 |
| Consistency | K4 | Reads the design line by line for contradictions and two readings. | 15 | 0 | 1 | 3 | 11 |
| Security | S4 | Attacks the design as a hostile input, with proof scripts. | 13 | 0 | 1 | 5 | 7 |
| Plan and gates | P4 | Checks that each gate and each number of the plan can be measured. | 12 | 0 | 1 | 9 | 2 |
| Coverage and future | V4 | Writes eight real documents in the new form and tests later formats. | 11 | 0 | 0 | 7 | 4 |
| **Total** | | | **65** | **0** | **3** | **33** | **29** |

The lead merged the 65 findings into 27 themes, R4-01 to R4-27. The rules of section 0 apply. Round 4 had 3 high findings, so the review continues with round 5 (owner decision Q13). Round 5 attacks the text of round 4.

The lead checked these facts:

- PR #290 and PR #291 are merged on `main`, and issue #283 is closed. The latest published release is 1.2.2. The release commit of 1.3.0 is not on `main` yet.
- The hash vector of I4-11 gives `h:664bfc22d975bcabe2a11ca06171b1ec` on Node 22 and on Bun 1.4.4.
- For each of the six float32 values of I4-12 and V4-08, the rule of section 5 gives a text of 9 digits. A text of 8 digits also gives the value.
- One SHA-256 pass over 256 MiB takes about 220 ms on Node 22 and on Bun.
- An exact computation of the one-stage pilot rule of P4-07 gives the go probabilities of the plan again.

## 22. Earlier themes after round 4

Each earlier theme gets the most pessimistic verdict of the round-4 reviewers that checked it. The column "Reviewers" names the verdict of each reviewer. The column "Closed by" names the round-4 themes that close the rest. Some earlier themes had no round-4 reviewer. Such a theme keeps its verdict of round 3, or becomes closed when each round-3 theme that closed its rest is closed now.

### Round-1 themes

| Theme | Verdict after round 4 | Reviewers | Closed by |
|---|---|---|---|
| R1-01 | partly closed | consistency partly closed; implementer closed apart from units | R4-01, R4-02, R4-03 |
| R1-02 | closed | implementer, security closed | none needed |
| R1-03 | partly closed | implementer, security partly closed | R4-04, R4-09, R4-11 |
| R1-04 | partly closed | implementer, coverage-future partly closed; security closed | R4-07 |
| R1-05 | closed | security closed | none needed |
| R1-06 | partly closed | security partly closed | R4-12, R4-13, R4-21 |
| R1-07 | partly closed | coverage-future partly closed | R4-14 |
| R1-08 | closed | no round-4 reviewer; R3-25 is closed | none needed |
| R1-09 | closed | security closed | none needed |
| R1-10 | closed | security closed | none needed |
| R1-11 | closed | implementer closed | none needed |
| R1-12 | closed | security closed | none needed |
| R1-13 | partly closed | implementer, security partly closed | R4-06 |
| R1-14 | closed | security closed | none needed |
| R1-15 | partly closed | coverage-future partly closed | R4-05 |
| R1-16 | closed | no round-4 reviewer; closed after round 3 | none needed |
| R1-17 | closed | no round-4 reviewer; closed after round 3 | none needed; issue #281 stays open (item N19) |
| R1-18 | closed | no round-4 reviewer; closed after round 3 | none needed; embedded definitions stay deferred |
| R1-19 | closed | coverage-future closed, with low residues | none needed; R4-26 covers the residues |
| R1-20 | closed | implementer closed | none needed |
| R1-21 | closed | no round-4 reviewer; closed after round 3 | none needed |
| R1-22 | closed | no round-4 reviewer; closed after round 3 | none needed |
| R1-23 | partly closed | implementer partly closed; security closed; coverage-future closed, with a low residue | R4-08, R4-22 |
| R1-24 | closed | no round-4 reviewer; closed after round 3 | none needed |
| R1-25 | partly closed | plan-gates partly closed; coverage-future closed as an accepted risk | R4-17 |
| R1-26 | closed | no round-4 reviewer; closed after round 3 | none needed |
| R1-27 | closed | coverage-future closed | none needed; the accepted risk stays |
| R1-28 | partly closed | consistency, plan-gates partly closed | R4-21, R4-27 |
| R1-29 | partly closed | consistency, plan-gates partly closed | R4-02, R4-03, R4-10 |
| R1-30 | partly closed | plan-gates partly closed | R4-01, R4-20 |
| R1-31 | partly closed | plan-gates partly closed | R4-01, R4-18 |
| R1-32 | closed | plan-gates closed | none needed |

Totals: 0 open, 13 partly closed and 19 closed.

### Round-2 themes

| Theme | Verdict after round 4 | Reviewers | Closed by |
|---|---|---|---|
| R2-01 | partly closed | consistency partly closed; implementer closed apart from units | R4-02, R4-03, R4-15 |
| R2-02 | closed | implementer, security closed | none needed |
| R2-03 | partly closed | implementer partly closed; consistency closed | R4-06 |
| R2-04 | closed | coverage-future closed as an accepted risk | none needed; R3-27 holds the accepted risk |
| R2-05 | partly closed | security partly closed; implementer closed apart from renders to `scng` | R4-04, R4-23 |
| R2-06 | closed | security closed | none needed |
| R2-07 | partly closed | coverage-future partly closed; security closed as an accepted risk | R4-14 |
| R2-08 | partly closed | security partly closed | R4-12, R4-13, R4-21 |
| R2-09 | partly closed | security partly closed | R4-12 |
| R2-10 | closed | security, plan-gates closed | none needed |
| R2-11 | partly closed | implementer, coverage-future partly closed | R4-04, R4-05 |
| R2-12 | closed | coverage-future closed, with low residues | none needed; R4-26 covers the residues |
| R2-13 | closed | security closed; implementer closed for the header; coverage-future closed, with a low residue | none needed; R4-08 and R4-22 cover the residues |
| R2-14 | closed | no round-4 reviewer; closed after round 3 | none needed |
| R2-15 | closed | security closed; implementer closed, with a low residue | none needed; R4-24 covers the residue |
| R2-16 | partly closed | implementer, coverage-future partly closed; security closed | R4-07 |
| R2-17 | closed | security closed | none needed |
| R2-18 | closed | coverage-future closed as an accepted risk | none needed |
| R2-19 | closed | no round-4 reviewer; closed after round 3 | none needed |
| R2-20 | closed | no round-4 reviewer; closed after round 3 | none needed |
| R2-21 | closed | coverage-future closed, with low residues | none needed; R4-26 covers the residues |
| R2-22 | closed | no round-4 reviewer; closed after round 3 | none needed |
| R2-23 | partly closed | no round-4 reviewer; R3-35 is partly closed | R4-27 |
| R2-24 | closed | no round-4 reviewer; closed after round 3 | none needed |
| R2-25 | partly closed | plan-gates partly closed | R4-01, R4-19 |
| R2-26 | closed | no round-4 reviewer; closed after round 3 | none needed |
| R2-27 | partly closed | consistency, plan-gates partly closed | R4-02, R4-03, R4-10, R4-19 |
| R2-28 | partly closed | plan-gates partly closed | R4-18 |
| R2-29 | partly closed | plan-gates partly closed | R4-23 |
| R2-30 | partly closed | plan-gates partly closed; implementer closed for the engine | R4-11 |
| R2-31 | closed | plan-gates closed | none needed |
| R2-32 | closed | no round-4 reviewer; closed after round 3 | none needed |
| R2-33 | partly closed | plan-gates partly closed | R4-21 |
| R2-34 | partly closed | consistency partly closed | R4-21, R4-27 |
| R2-35 | closed | plan-gates closed | none needed |
| R2-36 | partly closed | plan-gates closed in the text, with no enforcement | R4-19 |

Totals: 0 open, 17 partly closed and 19 closed.

### Round-3 themes

| Theme | Verdict after round 4 | Reviewers | Closed by |
|---|---|---|---|
| R3-01 | closed | implementer, security closed | none needed |
| R3-02 | closed | implementer, security closed in the design; consistency closed | none needed; issue #289 stays open |
| R3-03 | closed | implementer, security closed | none needed |
| R3-04 | partly closed | implementer, security partly closed; consistency closed | R4-06 |
| R3-05 | partly closed | implementer partly closed; security, coverage-future closed | R4-08 |
| R3-06 | closed | security closed; coverage-future closed, with a low residue | none needed; R4-22 covers the residue |
| R3-07 | partly closed | consistency, coverage-future partly closed; implementer closed | R4-02, R4-03 |
| R3-08 | partly closed | consistency closed; implementer closed apart from units | R4-15 |
| R3-09 | partly closed | consistency partly closed; coverage-future closed, with a low residue | R4-01, R4-22 |
| R3-10 | partly closed | consistency, implementer, coverage-future, plan-gates partly closed; security closed for its area | R4-03, R4-07 |
| R3-11 | partly closed | implementer, security partly closed; consistency closed; coverage-future closed for V3-01 | R4-04, R4-05 |
| R3-12 | partly closed | implementer, security, coverage-future partly closed | R4-09, R4-10 |
| R3-13 | partly closed | consistency, coverage-future, plan-gates partly closed | R4-01, R4-17, R4-18 |
| R3-14 | closed | plan-gates closed for its members | none needed; R4-10 adds forcing cases |
| R3-15 | closed | security closed in the current engine | none needed; R4-27 fixes the status |
| R3-16 | partly closed | security partly closed | R4-21 |
| R3-17 | closed | security, coverage-future closed | none needed |
| R3-18 | closed | security closed | none needed |
| R3-19 | partly closed | plan-gates partly closed; security closed, with one false reason | R4-11, R4-23 |
| R3-20 | partly closed | implementer partly closed; security closed | R4-24 |
| R3-21 | closed | implementer, consistency, coverage-future closed | none needed; R4-25 corrects one word |
| R3-22 | closed | coverage-future closed, with a low residue | none needed; R4-26 covers the residue |
| R3-23 | partly closed | coverage-future partly closed (low); consistency closed | R4-15, R4-26 |
| R3-24 | partly closed | implementer partly closed | R4-16 |
| R3-25 | closed | consistency closed | none needed |
| R3-26 | closed | consistency, plan-gates closed | none needed |
| R3-27 | closed | coverage-future closed as an accepted risk | none needed |
| R3-28 | closed | plan-gates closed | none needed; R4-26 defines "a model entry" |
| R3-29 | partly closed | plan-gates partly closed | R4-21 |
| R3-30 | closed | plan-gates closed | none needed |
| R3-31 | partly closed | plan-gates partly closed | R4-18 |
| R3-32 | partly closed | plan-gates partly closed | R4-19 |
| R3-33 | closed | plan-gates closed for its member | none needed; R4-01 replaces the definition |
| R3-34 | partly closed | plan-gates partly closed | R4-21 |
| R3-35 | partly closed | consistency, implementer partly closed; coverage-future closed; plan-gates closed for its members | R4-26, R4-27 |

Totals: 0 open, 19 partly closed and 16 closed. Each open or partly closed theme has a round-4 theme that closes the rest in the design record or the plan.

## 23. Round-4 theme index

| Theme | Title | Severity | Reviewers | Evidence | Decision | Phase | Members | Status |
|---|---|---|---|---|---|---|---|---|
| R4-01 | The break count is not mechanical | high | 1 | argued (code-cited) | mitigate | plan, P1b, slice | P4-01 | Mitigated in the design and the plan (round 4) |
| R4-02 | The base vocabularies freeze whole with the core | high | 1 | argued (code-cited) | mitigate | P1, slice, freeze | K4-01, K4-04 | Mitigated in the design and the plan (round 4) |
| R4-03 | The freeze reserves entries of v1, and the freeze commit fails its own CI | medium | 4 | argued | mitigate | slice, freeze | K4-02, I4-02, V4-06, P4-02 | Mitigated in the design and the plan (round 4) |
| R4-04 | The digest makes a decimal text of each array value | high | 3 | proven | mitigate | P1 | S4-01, I4-09, S4-11, K4-09 | Mitigated in the design and the plan (round 4) |
| R4-05 | The level currency ignores the options of a lowering | medium | 2 | proven | mitigate | P1, P2 | I4-04, V4-02 | Mitigated in the design (round 4) |
| R4-06 | Ids that the engine makes on a model input, and the root id | medium | 3 | proven | mitigate | P1 | S4-03, I4-03, K4-10, I4-11 | Mitigated in the design (round 4) |
| R4-07 | The start of the use count, SysML typing and `core:use` in SVG | medium | 3 | proven | mitigate | P1, P2 | I4-01, V4-03, S4-08 | Mitigated in the design and the plan (round 4) |
| R4-08 | Open byte choices of the container | medium | 2 | argued | mitigate | P1 | I4-05, S4-09, S4-10 | Partly mitigated in the design (round 4); the other choices are open for the P1 design commit |
| R4-09 | `scale` and `offset` have no range, and `offset` clashes with the count rule | medium | 3 | proven | mitigate | P1, P3 | S4-04, I4-08, V4-05 | Mitigated in the design (round 4); part (c) of I4-08 is open for P3 |
| R4-10 | Slice gates pass while the route skips the construct | medium | 2 | proven | mitigate | slice | P4-03, V4-04 | Mitigated in the plan (round 4) |
| R4-11 | Free JSON at the depth bound, and gates that name no runtime | medium | 2 | proven | mitigate | P1 | S4-02, P4-09 | Mitigated in the design and the plan (round 4) |
| R4-12 | The `md` output has no rule, and `url` has no relative form | medium | 1 | argued (code-cited) | mitigate | P1, P4, security gates | S4-05 | Mitigated in the design and the plan (round 4) |
| R4-13 | A current-code item in a private note | medium | 1 | private note | mitigate | now | S4-06, S4-12 | Open in the current engine |
| R4-14 | An embed with source text fails on its nested version | medium | 1 | argued | mitigate | P1 | V4-07 | Mitigated in the design (round 4) |
| R4-15 | Unit codes have no version | medium | 1 | argued | mitigate | P1, P3 | I4-06 | Mitigated in the design (round 4) |
| R4-16 | The tolerance of a derived value near zero | medium | 1 | proven | mitigate | P1 | I4-07 | Mitigated in the design (round 4) |
| R4-17 | The size row has no defined measure | medium | 2 | proven | mitigate | plan, P1b | P4-06, V4-01 | Mitigated in the design and the plan (round 4) |
| R4-18 | Gaps of the pilot rule | medium | 2 | proven | mitigate | plan | P4-07, K4-12 | Mitigated in the plan (round 4) |
| R4-19 | The signature control and mutable snapshots | medium | 1 | proven | mitigate; owner question Q23 | plan | P4-04, P4-05 | Mitigated in the plan (round 4); the control waits for Q23 |
| R4-20 | P1b can drop content at a count of 0 | medium | 1 | argued (code-cited) | mitigate | P1b | P4-08 | Mitigated in the plan (round 4) |
| R4-21 | The plan tables miss items and types | medium | 3 | proven | mitigate | plan | P4-10, K4-06, S4-07 | Mitigated in the plan and the roadmap (round 4) |
| R4-22 | Lead rows under an owner label, the footer index and future forms | medium | 2 | argued | mitigate | P1 | K4-03, K4-14, V4-09 | Mitigated in the design (round 4) |
| R4-23 | The limit registry and the residue of the limits | low | 3 | proven | mitigate | P1 | P4-11, K4-05, K4-11, I4-10 | Mitigated in the design and the plan (round 4); the key ranges are open for the P1 design commit |
| R4-24 | Version text residue and counting bases | low | 2 | argued | mitigate | P1 | K4-13, I4-13 | Mitigated in the design and the research specification (round 4) |
| R4-25 | The float32 text is not always the shortest | low | 2 | proven | mitigate | P1 | I4-12, V4-08 | Mitigated in the design and the plan (round 4) |
| R4-26 | Smaller gaps | low | 4 | proven | mitigate | P1, P4, plan | K4-15, V4-10, V4-11, I4-14, P4-12 | Mitigated in the design and the plan (round 4); part (d) of V4-11 is open for P4 |
| R4-27 | Text drift against `main` | low | 2 | proven | mitigate | register, roadmap | K4-07, K4-08, S4-13 | Mitigated in the register, the design record and the roadmap (round 4) |

Severity summary of round 4: 3 high, 19 medium and 5 low themes. No theme is critical. Each high finding is in a high theme.

## 24. Round-4 themes in detail

Each theme gives its members, its evidence, the failure, the decision with its reason, the mitigation, the phase, the test and the status. A section number names a section of the design record. A line "Conflict" names a choice of the lead that differs from the proposal of a reviewer.

### R4-01 The break count is not mechanical

- Members: P4-01 (high).
- Evidence: argued (code-cited). The vocabularies of the trial `trials/t7-universal-fit/vocab.ts` hold at least 9 domain kinds with a relation, an array or an axis.
- Failure: the kill rows counted some new kinds as one break each. Such a kind "holds a relation, an embed, an array, an axis, a level, a use or a loss". Read as written, the clause counted each domain kind of P1b, so row 1 stopped the work for each core. Read narrowly, the clause needed a judgment that no tool computes. Neither row counted a break of a base vocabulary. A change of the id function, the expansion order or the digest input counted 0, but slice parts 1, 5 and 6 test these rules. A new value of a closed list was a break in the plan and an add in section 9.
- Decision: mitigate. The owner signs the rows before P1, so the count must be mechanical before the signature.
- Conflict: P4-01 counts a lowered default of a limit as a break. The lead counts each changed default of a limit with a key as an add. Reason: a caller can set the old value with the key, so no stored document breaks.
- Mitigation (section 9; plan, sections "The core manifest" and "The kill criterion"): the manifest holds each value of a closed list as its own entry. The id function, the expansion order of `core:use` and the digest input are named core rules, each with a committed vector file. A break is a changed or removed entry, a changed or removed vector, or a changed expected output of a conformance file. An add is a new entry, vector or conformance file. A new value of a closed list and a changed default of a limit with a key are adds. A changed value of a core rule with no key is a break. A second part of the manifest holds the entries of the base vocabularies, and a third kill row counts their breaks. A domain kind of P1b that uses a core form counts 0. The fit2 test fails on a domain prop whose values are ids of the document. After the freeze, CI fails on each break of the first part, and on each break of a base vocabulary from its 1.0 gate.
- Phase: plan, P1b, slice.
- Test: fixtures of the kill test. A `chem:bond` of P1b with core `ends` counts 0. A domain prop with a list of ids fails the fit2 scan. A removed prop of `graph:edge` counts 1 in the base vocabulary row. A changed id vector counts 1. A new value of `dtype` counts 0, before and after the freeze.
- Status: mitigated in the design and the plan (round 4).
- Round 5: R5-01 replaces the count. A break counts one entry or one named core rule, never each changed vector or conformance output. A change of a base vocabulary counts only in the base row.
- Round 6: R6-01 replaces the count again. The count reads the manifest diff and the changed vector files. A coverage check links each changed result to a unit or to a planned event.
- Round 7: R7-01 makes the count of a row the union of the units of the change records that its range adds. R7-02 puts each check and each rule with no key into the manifest.
- Round 8: R8-01 takes the text of the design file out of the count. R8-02 makes each snapshot at its tag, and R8-03 makes a unit the stable key of an entry.
- Round 9: R9-04 reads each entry against the start tree of its row. R9-01 checks each link to a fix alone, at the start tag of each row.

### R4-02 The base vocabularies freeze whole with the core

- Members: K4-01 (high), K4-04 (medium).
- Evidence: argued (code-cited). `test/corpus/dxf/blocks.dxf` holds a layer table, the colour BYBLOCK and MINSERT counts, and no P1 vocabulary has words for them.
- Failure: at the freeze, each base vocabulary that the slice used went to 1.0. Each word that P1 defined went with it, also the words that no part tried. P2 and P4 design `graph`, `draw` and `doc` after the freeze. A fault in a word of P1 thus needed a new major version, and row 1 of the reader table refused each stored document. Slice part 6 also needs DXF words, and no step defined a place or a version period for them.
- Decision: mitigate.
- Mitigation (sections 8 and 9; plan, section "Phases"): at the core freeze, only the core and the container go to 1.0. Each base vocabulary stays at 0.y until the gate of the phase that owns it. `graph`, `draw` and `geom` go to 1.0 at the P2 gate, `chart` and `unit` at the P3 gate, and `doc` at the P4 gate. The domain words of each slice producer, such as the DXF words, go into a domain vocabulary of `src/` at 0.y. Such a vocabulary stays at 0.y at the freeze.
- Phase: P1, slice, freeze, and the gates of P2, P3 and P4.
- Test: the freeze test reads the second part of the manifest. A fixture that changes a word of `graph` after the freeze and before the P2 gate passes CI. The same fixture after the P2 gate fails.
- Status: mitigated in the design and the plan (round 4).
- Round 5: R5-11 replaces the gates. `draw` and `geom` go to 1.0 at the P6 gate, and `data` goes to 1.0 at the P2 gate. R5-01 replaces the test: CI compares with the committed file of `graph` 1.0.
- Round 6: R6-03 moves `data` to the P3 gate. R6-02 takes the words of the base vocabularies at 0.y out of the core corpus.

### R4-03 The freeze reserves entries of v1, and the freeze commit fails its own CI

- Members: K4-02 (medium), I4-02 (medium), V4-06 (medium), P4-02 (medium).
- Evidence: argued. No slice producer writes `deflate`, because the engine writer writes no codec by default. No slice part holds a 64-bit integer array, a `core:view` or an end `path`.
- Failure: the freeze rule reserved each core entry that the slice did not use. The text also gave each value of a closed list the status of an entry. The rule thus reserved `deflate`, `int64` and `uint64`, against sections 7, 15 and 18. The conformance corpus and the fit2 fixtures moved to 1.0 in the freeze commit, so a 1.0 reader refused their reserved entries. CI on the freeze commit thus failed. "Used" had two readings and no recorder, and the reserved list came from a GitHub issue that an offline test cannot read.
- Decision: mitigate.
- Conflict: P4-02 records each value of a closed list as an entry of the freeze rule. The lead keeps the values out of the rule. Reason: the slice writes few values, so the rule would reserve values that v1 holds.
- Mitigation (section 9; plan, sections "Phases" and "Gates"): an entry of the freeze rule is a core kind or a core field. Each value of a closed list that P1 implements stays in 1.0. "Used" means that a slice producer writes the entry and a stage after the validator reads it. A recorder in the slice suite writes `test/model/slice-used.json`, and a docs test compares the file with the manifest. The freeze commit marks each reserved entry and turns off its code path. Each good conformance file with a reserved entry becomes a bad file that expects `E_UNSUPPORTED`. The fit2 test retires at the freeze with its last result committed. Section 18 names the source of the reserved row as a lead default.
- Phase: slice, freeze.
- Test: the slice suite without part 6 gives a `slice-used.json` with no `core:use`. The docs test then fails while the manifest keeps `core:use` in 1.0. CI passes on a fixture of the freeze commit.
- Status: mitigated in the design and the plan (round 4).
- Round 5: R5-03 adds the container fields to the keep-list and defines a read. The freeze test reads the reserved marks of the manifest, not the issue. R5-01 moves the bad files of a returning entry to the good set.
- Round 6: R6-06 names each field of the keep-list and removes `byteOffset` and `byteStride`. R6-02 keeps the versions of the bad files of a version rule in the freeze commit.

### R4-04 The digest makes a decimal text of each array value

- Members: S4-01 (high), I4-09 (medium), S4-11 (low), K4-09 (low).
- Evidence: proven. The canonical text of one float32 value took about 1 µs on Node and on Bun. An array of 512 MiB thus took about 140 s, over the `timeoutMs` default of 60 s. One JCS string of 512 MiB of float64 values is over the string limit of Node.
- Failure: the digest input held each array with its values inline as canonical text. The engine computes the digest on each render of a scope with a lowered level. A small deflate chunk of repeated values thus held each render until the timeout. One string of the digest input gave `RangeError` and `E_INTERNAL`. An absent `scale` could enter as absent or as its default, and `layout` was not in the input. A source level that the vocabulary does not declare had two readings. The local prefix stayed in `data` keys.
- Decision: mitigate. Slice part 5 puts a digest into core 1.0, so the digest input must be right before the freeze.
- Mitigation (sections 10 and 17; plan, section "Gates"): the values of an array enter as `sha256:` and the SHA-256 of their canonical bytes. The canonical bytes are the decoded values in C order, little-endian, at the width of `dtype`, with one quiet NaN. The engine feeds the bytes and the JCS text to the hash as a stream, and never makes a text of the values. The fields of the array enter with their defaults. Only a declared source level enters the input. Each namespaced name, `data` keys included, has the vocabulary id in place of its prefix. A new limit row "Digest time" bounds the cost.
- Phase: P1.
- Test: the plan gate "Digest cost". A scope has one `float32` array of 512 MiB and one lowered level. Its digest ends in under 5 s on Node 22 and on Bun. An inline array, a chunked array and a repacked container give one digest. A `graph` document with an `svg:style` key keeps its digest after a rename of the prefix.
- Status: mitigated in the design and the plan (round 4).
- Round 5: R5-05 fixes the JSON form of the digest input. An absent field with no default enters as `null`, and the canonical NaN has the sign bit 0.

### R4-05 The level currency ignores the options of a lowering

- Members: I4-04 (medium), V4-02 (medium).
- Evidence: proven. The digest was equal for the GraphML options `layout: dot` and `layout: neato`.
- Failure: the digest input held the meaning tree and the source levels, but no option. A stored drawing that one Graphviz layout or map projection made was thus current for a render with another option. Section 13 says that the options of the caller always win. Two builds then gave two outputs.
- Decision: mitigate.
- Conflict: I4-04 also proposes to record the options in the level entry. The lead puts them into the digest input. Reason: one comparison then decides the currency.
- Mitigation (section 10): the digest input holds the name and the value of each option that changes a lowering, defaults included. A flag of `OptionSpec` marks each such option (issue #282). Examples are a Graphviz `layout`, a map `projection` and a SysML `view`.
- Phase: P1 (rule), P2 (the flags of the pairs).
- Test: a GraphML model lowered with `layout: neato` and rendered with `layout: dot` gives a new lowering and `core:staleLevel`.
- Status: mitigated in the design (round 4).
- Round 5: R5-05 replaces "the digest input holds the options". Each lowering declares a fixed set of options. The level entry records their values in `options`, and the currency compares the digest and `options`.
- Round 6: R6-10 gives the options of a lowering one record. The record applies to a view and to a new lowering when the caller gives no option of the set.
- Round 7: R7-14 applies the record to each option set apart. Two level entries of one lowering with different `options` make each level of that lowering stale.

### R4-06 Ids that the engine makes on a model input, and the root id

- Members: S4-03 (medium), I4-03 (medium), K4-10 (low), I4-11 (low).
- Evidence: proven. A root and its first child with no key got the same id. A host id `graph.edge#1` and a new edge with no key got the same id from the reader function.
- Failure: on a model input, the engine adds lowered elements, placeholders and copies of an expansion, but no rule gave their ids. The reader function collides with the free ids of a host, so the engine output failed its own check. The root had no id, so a `from` link or a `core:view` target could not name it. The empty key had two readings, and the hash row of the vectors had no digits.
- Decision: mitigate.
- Conflict: K4-10 proposes the root id `root`, and S4-03 proposes the segment of the root kind. The lead uses `#root`. Reason: no other id form starts with `#`, so the root id never collides.
- Mitigation (section 3; section 10, writer rule 3): on a model input, the engine makes an id only for an element that it adds. The reader function gives the id, in document order. On a collision, the engine adds `~1`, then `~2`, and checks each id against the id set. The root of each scope has the id `#root`. A present key is a key, the empty key too. The vector table holds the empty key, the root and a concrete hash vector. A new lowering replaces the stale level entry at the same index.
- Phase: P1.
- Test: the vectors of section 3. A model with the host id `graph.edge#1` and a new edge with no key lowers with unique ids. The path form `graph.subgraph:` and 1,090 times `s` gives `h:664bfc22d975bcabe2a11ca06171b1ec`.
- Status: mitigated in the design (round 4).
- Round 5: R5-06 replaces "add `~1`". The engine first removes the ids of a replaced level, then adds `~` and a counter for each path form. A copy gets a path form under its use.
- Round 6: R6-11 compares the final candidate, after rule 6, with each id of the scope, written ids with `~` or `h:` included.

### R4-07 The start of the use count, SysML typing and `core:use` in SVG

- Members: I4-01 (medium), V4-03 (medium), S4-08 (low).
- Evidence: proven. A DXF block library with a MINSERT of 1,000 × 1,000 that no insert places counted 1,000,021 under one reading and 11 under the other. A SysML file of 987 bytes gave an instance count of 1,111,111.
- Failure: the count ran "over the use graph" and did not say where a definition sits. A use inside an unplaced block thus counted under one reading. The design mapped SysML typing to `core:use`, but typing places no copy. SysML files that render today then gave `E_LIMIT`, and a recursive part definition gave a cycle. An SVG writer that keeps nested `core:use` as SVG `use` lost each nested instance to the sanitiser.
- Decision: mitigate.
- Mitigation (section 4; plan, section "Phases"): a `core:use` is only a placement that a writer can expand. Examples are a DXF insert and a glTF instance. A SysML usage names its definition with a reference prop of the `sysml` vocabulary. The count and the expansion start at the drawn tree. A vocabulary marks each definition container, such as `dxf:block`, and a writer never draws such a container in place. An SVG writer flattens each `core:use`. A `path` resolves through `core:use` and through props that the vocabulary marks as `typing` or `inherits`.
- Phase: P1 (rules), P2 (SysML with typing references).
- Test: the unplaced block library counts 11 and renders as today. The SysML file of 987 bytes renders as today. A nested `blocks.dxf` through the model gives each instance in `svg`.
- Status: mitigated in the design and the plan (round 4).
- Round 5: R5-07 replaces the search through `typing` and `inherits`. A `path` lists each hop, and the `inherits` edges are acyclic. R5-09 counts level nodes as children and adds a budget for the flattened cost.

### R4-08 Open byte choices of the container

- Members: I4-05 (medium), S4-09 (low), S4-10 (low).
- Evidence: argued. A decompression bomb of 1 GiB stayed inside its bound, so the claimed `decodedLength` was the only bound.
- Failure: some byte choices still had two readings, and a file of one reading fails under the other. The choices are the empty binary region and the padding after the JSON text. The JSON forms of `chunks`, of a chunked mask and of a string array are choices too. A record chunk that two columns share is a choice too. The check order did not count the claimed lengths before the first decode. "The offsets increase" forbade an empty string, and a decode of the whole `bytes` accepted a split UTF-8 sequence.
- Decision: mitigate. The design fixes the two rules of S4-09 and S4-10 now. The other choices need the byte table of the P1 design commit.
- Mitigation (section 15; plan gate "Container vectors"): before the first decode, the reader adds the `decodedLength` of each chunk and each counted copy. The reader checks the sum against `maxArrayBytes`. String offsets never decrease, and the reader decodes each string with a fatal decoder. Section 15 lists the open choices, and the P1 design commit gives each one answer and one bad vector.
- Phase: P1 (the P1 design commit closes I4-05).
- Test: a file of 1 MiB whose chunks claim 600 MiB gives `E_LIMIT` before any decode. `["", "a"]` reads. Offsets inside the two bytes of one UTF-8 character give `E_INPUT`.
- Status: partly mitigated in the design (round 4). I4-05 is open for the P1 design commit.
- Round 5: R5-09 replaces the pre-count. The sum is the file length and the `decodedLength` of each chunk with a codec. The sum also adds 32 bytes for each value of a chunked `string` array, and each counted copy.
- Round 6: R6-09 replaces 32 bytes with 96 bytes for each value of a chunked `string` array. A chunk makes at most one counted copy.

### R4-09 `scale` and `offset` have no range, and `offset` clashes with the count rule

- Members: S4-04 (medium), I4-08 (medium), V4-05 (medium).
- Evidence: proven. An `offset` of 1e300 on 10^6 int64 values used about 121 bytes of heap for each value on Node. The BZERO 2^63 as a JSON number becomes 2^63 + 192 in an exact integer parser.
- Failure: `scale` and `offset` had no range, and `scale` 0 was valid, but the FITS reader refuses BSCALE 0. The `BigInt` path had no bound on the size of `offset`, and a kept list of physical values cost gigabytes. A JSON number lost digits of 2^63. The count rule of section 5 covered "a core field that holds an offset". A check by name thus refused the BZERO −128 of a signed-byte FITS image. The FITS view also needs BZERO and BSCALE, so one fact has two places.
- Decision: mitigate.
- Conflict: V4-05 proposes to rename the array field `offset`. The lead scopes the count rule instead. Reason: the names follow the CF attributes `scale_factor` and `add_offset`, and the scope removes the clash.
- Mitigation (sections 5 and 7): `scale` and `offset` are finite, and `scale` is not 0. On an `int64` or `uint64` array, `offset` is a JSON string, and a whole value is from −2^64 to 2^64. A stage computes each physical value when it needs it. The count rule covers only the fields of a chunk reference, a column, a position and a loss record.
- Phase: P1; P3 for the FITS cards.
- Test: `scale: 0` gives `E_INPUT`. A uint64 FITS image with BZERO 2^63 returns exactly. `float64.fits` with BZERO −1E-7 validates.
- Status: mitigated in the design (round 4). Part (c) of I4-08 is open: P3 puts the FITS cards and the array fields into one place.
- Round 5: R5-05 limits `scale` and `offset` to numeric arrays. R5-16 refuses an `offset` text with an exponent on a 64-bit integer array.

### R4-10 Slice gates pass while the route skips the construct

- Members: P4-03 (medium), V4-04 (medium).
- Evidence: proven. With a percentile stretch, a FITS image with no BSCALE and no BZERO gave the same PNG. 16 of 16 renders were equal.
- Failure: parts 3, 5 and 6 compared only the output. A model route that lowers again passes part 5, and a producer that flattens the blocks passes part 6. A reader that drops `scale` passes part 3, because the stretch limits move with the values.
- Decision: mitigate.
- Mitigation (plan gate "Slice equivalence"): each part has a forcing case that the native route cannot pass. Part 3 renders with a fixed `min` and `max` in physical units, and a generic read gives the physical values. Part 5 renders a model with one hand-edited coordinate in its drawing level and checks each `from` link. Part 6 needs at least one `core:use`, and the counts of the generic expander and the DXF stage are equal.
- Phase: slice.
- Test: the mutant "always lower again" fails part 5. The mutant "flatten on write" fails part 6. A reader with no `scale` fails part 3.
- Status: mitigated in the plan (round 4).
- Round 5: R5-14 adds `float64.fits` with BSCALE 2 to part 3. Part 6 compares the generic count with the INSERT copies of the DXF stage, 26 for `blocks.dxf`.

### R4-11 Free JSON at the depth bound, and gates that name no runtime

- Members: S4-02 (medium), P4-09 (medium).
- Evidence: proven. A recursive JCS over a document of an unknown vocabulary failed at a free depth of 12,000 in a worker on both runtimes. On Bun, a recursive walk passed at depth 32,768 on the main thread, and on Node it gave `RangeError`.
- Failure: the JSON depth row said that a document inside the other limits never meets the bound, but an unknown field nests freely. The deep gate built its depth from elements and embeds, so it never tested depths from 16,000 to 32,768. The test job of CI runs Bun only, so the gate passed with the recursion that G2 forbids. Node also gives `messageerror` for a deep message from a worker.
- Decision: mitigate.
- Mitigation (section 17; plan, section "Gates"): the JSON depth row names unknown fields and opaque values. The worker protocol posts bytes, never a deep object. The deep gate nests an unknown field to exactly 32,768. The gate runs the validator, the digest, `equal`, the writers and each view, and a full `render` through the worker. The new gate "Runtimes" runs the deep, float32, digest and memory tests under `bun test` and `test:node`.
- Phase: P1.
- Test: a mutant with a recursive walk fails the deep test on Bun, Node 22 and Node 24.
- Status: mitigated in the design and the plan (round 4).
- Round 5: R5-14 replaces the second document of the deep gate. The document nests a prop of an element of an unknown optional vocabulary, which is valid at P1.

### R4-12 The `md` output has no rule, and `url` has no relative form

- Members: S4-05 (medium).
- Evidence: argued (code-cited). `test/corpus/html/links-images.html` holds the relative link `chart.png`.
- Failure: the rules for URLs and active content covered SVG, engine pages and values of the type `url`. A model writer of `md` writes links, images and raw HTML for a renderer with no CSP, and no rule covered them. The `url` list refused a relative reference, so a `doc` vocabulary had to type links as text. The no-script gate saw only engine pages.
- Decision: mitigate.
- Mitigation (section 11; plan gate "No network and no script"): the `url` list holds a relative reference. Such a reference has no scheme and no `//` or `\` start. An `md` writer takes the target of a link or an image only from a `url` value. Otherwise it writes the text with a loss record. The writer escapes raw HTML. The gate renders the `md` output of a hostile `doc` model with a Markdown renderer that has no URL filter.
- Phase: P1 (rules), security gates (gate), P4 and P5 (`doc` to `md`).
- Test: the output holds no link outside the `url` list and no raw HTML. `links-images.html` returns through the model with `chart.png` as a `url`.
- Status: mitigated in the design and the plan (round 4).
- Round 5: R5-12 adds four rules to the `md` writer and a check of the `url` text. Each other output format writes a URL only from a `url` value.
- Round 6: R6-07 replaces the rules of the `md` writer. The writer follows the list "HTML to Markdown" of the engine design, with the function `linkUrlAllowed`.
- Round 7: R7-06 names `imageUrlAllowed` for an image and takes the URL forms of a named engine release. The place list adds fenced blocks, table cells, titles and plain text.

### R4-13 A current-code item in a private note

- Members: S4-06 (medium), S4-12 (low).
- Evidence: private note.
- Failure: A current-code item went to a private note for the maintainer.
- Decision: mitigate.
- Phase: now.
- Status: open in the current engine.

### R4-14 An embed with source text fails on its nested version

- Members: V4-07 (medium).
- Evidence: argued.
- Failure: the engine drops the subtree of an embed with source text and reads the text again. An embed with a version that section 9 refuses became `core:error` all the same. The fence languages other than `dot` are 0.y vocabularies with the exact-version rule. After each release that changed one of them, each stored Markdown model thus showed an error box for a fence that renders.
- Decision: mitigate.
- Mitigation (section 11): an embed with source text gets no check of its nested header and tree. The reader checks only its `source` field. Only an embed with no source text checks its versions and can become `core:error`.
- Phase: P1.
- Test: a Markdown model with a `mermaid` embed of another 0.y version and its source text renders the fence.
- Status: mitigated in the design (round 4).
- Round 5: R5-16 adds rules for the unchecked subtree. A compare is a byte compare of two JCS texts, and the subtree is outside the use graph and the id set.

### R4-15 Unit codes have no version

- Members: I4-06 (medium).
- Evidence: argued.
- Failure: the core fields `unit` and `units` and the tick unit hold codes of the closed table of the `unit` vocabulary. A document named `unit` only when a `unit:` type appeared, so most documents with units carried no version of the table. A code that P3 adds was then `E_INPUT`, `E_UNSUPPORTED` or accepted, by build.
- Decision: mitigate.
- Mitigation (section 6): a document that holds a unit code names `unit` in its header, and each code counts as a use of `unit`. The reader table checks each code against the version of `unit`. In a document of a higher minor version of `unit` 1.x, an unknown code stays as `unitText` with a loss record.
- Phase: P1 (rule), P3 (new codes).
- Test: one bad-corpus file for each case. The cases are a code with no header entry, a code of a newer 0.y table and a code of a higher 1.x minor version.
- Status: mitigated in the design (round 4).
- Round 5: R5-04 replaces "the reader table checks each code". A unit code never raises `minVersion`. A reader row gives `unitText` for an unknown code of a higher minor version.

### R4-16 The tolerance of a derived value near zero

- Members: I4-07 (medium).
- Evidence: proven. For triclinic cells near the cancellation of `cellVectors`, Node and Bun differed by up to 1.76e-6 relative, with an absolute difference under 1.4e-16 Å.
- Failure: a relative difference of 2^−40 has no floor. A value that cancels to near zero thus gave a warning on one runtime and not on the other. The text also did not name the value that divides.
- Decision: mitigate.
- Mitigation (sections 5 and 12): two derived numbers a and b are equal when |a − b| ≤ 2^−40 × max(|a|, |b|, s). The engine function of the value declares s, the largest absolute value of its inputs.
- Phase: P1.
- Test: the 20,005 cancelled cells of the probe give no warning on Node or on Bun.
- Status: mitigated in the design (round 4).

### R4-17 The size row has no defined measure

- Members: P4-06 (medium), V4-01 (medium).
- Evidence: proven. One DOT type gave a marginal ratio of 8.70 with compact edges and 2.05 with labelled nodes and edges. With positions, DOT generators gave 20.7 to 48.2.
- Failure: the generator of the size row was not named before the signature, and it moved the result by a factor of 4.2 or more. The stage limits refuse a source of 100 KiB for several types, such as `smiles`, `math` and `newick`. Section 17 measured an average ratio, and the plan measured a marginal ratio.
- Decision: mitigate. The numbers stay lead defaults until the owner signs them (Q15).
- Mitigation (section 17; plan, section "The kill criterion"): `kill.md` names a committed generator for each type before P1. The generator repeats the content of the largest corpus file of the type, with new names. A type whose stage limit refuses the size prints "capped" with its ratio at the largest accepted source. P1b and section 17 use the marginal ratio. Section 17 states the DOT bound of 1.3 to 3.1 MiB for short names with positions.
- Phase: plan, P1b.
- Test: the kill test prints a ratio or "capped" for each entry of `INPUT_TYPES`, and fails on a row with neither.
- Status: mitigated in the design and the plan (round 4).
- Round 5: R5-13 replaces "capped" with three states. A capped type does not count, and `kill.md` names a source file by path and SHA-256 for each type.
- Round 6: R6-16 measures a type with a cap of a keyed limit at the value that `kill.md` states. `kill.md` states the least count of measured types.

### R4-18 Gaps of the pilot rule

- Members: P4-07 (medium), K4-12 (low).
- Evidence: proven. With one host at 50 % and the other at 95 %, the two-stage rule gave a go with a probability of 0.21. Stage 2 had no floor for each host.
- Failure: a weak host could reach a go. The clause "23 or fewer of 50" never decided. The pre-run commit did not hold the kill arm or the prompts of stage 2, so both could come after stage 1. The count test failed on each valid first try. The text "a ratio of 16 keeps a 4 MiB source under 64 MiB" left no room for the header.
- Decision: mitigate.
- Mitigation (plan, sections "The pilot" and "The kill criterion"): one stage of 50 prompts goes to both hosts. The pilot goes at 70 or more of 100, with each host at 32 or more of its 50. The pre-run commit names the kill arm and holds each prompt of each arm, and the kill arm exists on both hosts. The count test counts first tries, plus at most two repairs after a failed first try. The plan states the go probabilities and the ratio example of 3.9 MiB.
- Phase: plan.
- Test: the pilot test with fixtures. A host at 31 of 50 gives "stop". A run with a missing prompt fails. A valid first try with no repair passes the count.
- Status: mitigated in the plan (round 4).
- Round 5: R5-14 adds a re-send rule for a transport failure, and the effect of the pairing of the hosts.

### R4-19 The signature control and mutable snapshots

- Members: P4-04 (medium), P4-05 (medium).
- Evidence: proven. `main` has no branch protection, no ruleset and no required check. No CODEOWNERS file exists. The lead acts on GitHub with the account of the owner.
- Failure: GitHub does not count an approval from the author of a pull request. A CODEOWNERS review of the owner thus cannot prove a signature that the lead opens with the same account. With no required checks, a red freeze test or kill test blocks no merge. The tests read files, so a pull request that rewrites the P1 snapshot sets the count to 0. A stop row that fired at P1b stopped only the go.
- Decision: mitigate. The control needs an act of the owner on GitHub, so the control becomes owner question Q23.
- Mitigation (plan, sections "Signatures" and "The core manifest"): the lead default of Q23 is a ruleset on `main`. The ruleset requires a pull request and the checks of `ci.yml`. Before P1, the owner chooses a required review from a second account or a tag that the owner signs. `go.md` names the SHA-256 of each snapshot. `test/model/manifests/SHA256SUMS` holds one line for each snapshot and manifest file, and a CI job with the full history checks it. The kill test runs from P1b and fails when a stop row fired.
- Phase: plan, before P1.
- Test: a fixture pull request that edits the P1 snapshot fails the manifest test. A P1b fixture with 6 breaks fails the gate of the slice.
- Status: mitigated in the plan (round 4). The control waits for the answer of the owner to Q23.
- Round 5: R5-10 replaces the default of Q23. R5-02 adds a results file of the kill test and an end snapshot for each kill row.
- Round 6: R6-04 numbers the end snapshots of the slice. R6-05 adds the requirements of the answer to Q23: each path that CI runs, the release tags and the publish credential.

### R4-20 P1b can drop content at a count of 0

- Members: P4-08 (medium).
- Evidence: argued (code-cited). The trial walk counts unaccounted leaves (`trials/t7-universal-fit/check.ts`), but no gate failed on them.
- Failure: the P1b gate needed no round trip, no loss budget and no coverage. 19 types have no `json` pair. A concept that the P1 core lacks thus showed as a silent drop, not as a break.
- Decision: mitigate.
- Mitigation (plan, section "Phases"): the P1b gate runs the no-cheat walk of the P1 design commit on the internal model of each type. The gate fails on each leaf with no place and no loss record. The loss budget applies from P1b.
- Phase: P1b.
- Test: a fit2 fixture that drops `chem:bond` from a molecule fails P1b.
- Status: mitigated in the plan (round 4).
- Round 5: R5-14 replaces the byte budget at P1b with a budget in leaves of the no-cheat walk.

### R4-21 The plan tables miss items and types

- Members: P4-10 (medium), K4-06 (low), S4-07 (low).
- Evidence: proven. A search of the scope cells found no `mathml`, and the nine CAD and mesh types appeared only behind "meshes".
- Failure: N15 and N16 had no row in the order of the plan, but the security gates need N15. The docs test checked only issue numbers, and its word "open" needed the GitHub API. `mathml` had no phase scope. The roadmap rows left out `bpmn`, `wavedrom` and `mathml`.
- Decision: mitigate.
- Mitigation (plan, sections "Phases" and "Current code and plan tests"; roadmap): the plan has rows for N15, N16 and N19. N15 comes before the security gates, N16 before P2 and N19 before the slice. P4 holds "`math` and `mathml` as a formula tree", and P6 names its nine types. The docs test checks that each open item N of the register has a row. The type test matches whole type names. The roadmap rows name the moved types.
- Phase: plan.
- Test: the N0 docs test parses the scope cells against `INPUT_TYPES` and passes.
- Status: mitigated in the plan and the roadmap (round 4).
- Round 5: R5-14 replaces the type test. The test reads names in backticks in the scope cells of P2 to P6, and maps each schema to its source types.

### R4-22 Lead rows under an owner label, the footer index and future forms

- Members: K4-03 (medium), K4-14 (low), V4-09 (low).
- Evidence: argued.
- Failure: section 18 put rows of the lead under the label of owner decision Q11. Round 3 also changed the footer row to "accepts with one warning", against Q11, with no owner question. An ignorable footer has no use, because a writer that fills the header needs no footer. A codec parameter as a plain field gave `E_INPUT` in place of `E_UNSUPPORTED`. `sampleable` had no `since`, and `samples` did not cover the steps of a `core:use`.
- Decision: mitigate. The footer row goes back to the rule of Q11.
- Mitigation (section 18): a column "Decided by" names Q11 or a lead default for each row. The footer index comes only with the critical flag of the row "JSON region after the binary region", so a v1 reader refuses it. A codec parameter goes only into the reserved field `params`. `sampleable` has a `since` version, and `samples` covers a prop and the steps of a `core:use`.
- Phase: P1.
- Test: a 1.0 reader of a 1.1 file with the footer index gives `E_UNSUPPORTED` that names its critical flag.
- Status: mitigated in the design (round 4).
- Round 5: R5-17 changes the v1 cell of the stream form row to a refusal.

### R4-23 The limit registry and the residue of the limits

- Members: P4-11 (low), K4-05 (low), K4-11 (low), I4-10 (low).
- Evidence: proven. `src/` has 107 sites of the form `new RenderError("E_LIMIT"`.
- Failure: a constructor type that requires a limit id fails the typecheck at each old site at P1. A baseline list cannot exempt a site from `tsc`. `maxChunks` was a caller key and a container constant. A raised value thus wrote files that a reader with the defaults refuses. 2 of the 19 keys had a range. A render to `scng` kept the full heap. The deep gate nested elements only to 15,360 levels.
- Decision: mitigate.
- Mitigation (section 17; plan, section "Gates"): a site that no phase has moved passes the id `unregistered`, which is not in `LIMITS`. A committed list holds those sites and only shrinks. `maxChunks` is a core rule with no key. The heap reduction applies to a model input and to a render to `scng`. The deep gate nests an unknown field (R4-11).
- Phase: P1. The P1 design commit gives each key of the limits table a range.
- Test: the typecheck passes at P1, and a scan fails on a new site with `unregistered`. A `fits` to `scng` render at the limits stays inside `maxMemoryMb`.
- Status: mitigated in the design and the plan (round 4). The key ranges of K4-11 are open for the P1 design commit.
- Round 5: R5-16 versions `maxChunks` with the core. R5-17 moves the tag of the memory run of `fits` to `scng` to R4-23.
- Round 9: R9-12 gives `maxChunks` a key with a range, as `maxArrayElements` has. The reason of R4-23 for no key no longer holds.

### R4-24 Version text residue and counting bases

- Members: K4-13 (low), I4-13 (low).
- Evidence: argued.
- Failure: the refusal of the first period had no error code. The text did not say what an optional vocabulary at another 0.y version gives. "v1" had no definition. The research specification still said that a reader refuses a version that it does not know. The base of `maxModelDepth`, the case of the `\u` digits and the cut mark were open. A `minVersion` that differs from `version` in the first period had two readings.
- Decision: mitigate.
- Mitigation (sections 9 and 17; research specification, R11): in the first period, another version of a known item gives `E_UNSUPPORTED`. The error names the item and both versions, also for an optional vocabulary. A `minVersion` that differs from `version` gives `E_INPUT`. "v1" means the core and the container of P1. The root has depth 1. The `\u` digits are lower case, and the cut mark is `[N more]`. R11 points to section 9 of the record.
- Phase: P1.
- Test: one bad-corpus file for each case. The limit tests run at the limit and at the limit plus one (G5).
- Status: mitigated in the design and the research specification (round 4).
- Round 5: R5-16 adds a changed default of a limit with a key as a fourth sort of a minor version.
- Round 6: R6-07 replaces the hexadecimal digits and the cut mark of the quoting rule with the rule of the engine design.

### R4-25 The float32 text is not always the shortest

- Members: I4-12 (low), V4-08 (low).
- Evidence: proven. For 2^−96, 2^87, 2^90 and their negatives, the rule gives 9 digits, and a text of 8 digits also gives the value. The rule gave the same texts on Node and on Bun.
- Failure: the text called the rule "the shortest text". A writer with a true shortest algorithm, such as Ryu, thus wrote other texts and other digests for six values.
- Decision: mitigate.
- Mitigation (section 5; plan gate "Float32 texts"): the rule defines "the canonical text". The word "shortest" goes. The six values are test vectors.
- Phase: P1.
- Test: the six vectors give the texts of the rule on Node and on Bun.
- Status: mitigated in the design and the plan (round 4).

### R4-26 Smaller gaps

- Members: K4-15 (low), V4-10 (low), V4-11 (low), I4-14 (low), P4-12 (low).
- Evidence: proven. The recursive test validator threw `RangeError` at JSON depth 2,001 on Node and at 12,001 on Bun.
- Failure: a list prop was not a value type. `origin` named the point of a definition and the source of a level. The element table of section 2 left out `transform`, `repeat` and `at`. Summary H3 gave each time axis a tick. The notebook stage gives `E_LIMIT` for an image under `strict`, so limit parity differed. The time rules left open the fill of CDF_EPOCH, the order of `scale` against the tick and a FITS NaN. The schema keyword set had no place for a list of engine checks. The plan used four terms with no definition.
- Decision: mitigate.
- Mitigation (sections 2, 4, 5, 6, 7, 8, 11 and 14; plan): the value types hold a list of scalars of one type. The definition field is `basePoint`. Section 2 lists the extra core fields. H3 names the pair form. Under `strict`, a notebook image over a limit gives `E_LIMIT`. A reader masks each time value that the source marks as fill. Time is epoch + (offset + scale × stored) × tick. A FITS float NaN is a value. The keyword set holds `description` and `$comment`, and the test validator walks iteratively. `at` holds the element id, the prop name and the index. The plan defines "the design file", "the core section", "a model entry" and "the render hash". The digest cost of V4-11 is in R4-04.
- Phase: P1, plan; P4 for part (d) of V4-11.
- Test: the conformance test runs over the whole bad corpus on both runtimes. A docs test checks that each field of the manifest is in the table of section 2 or in a named sub-table.
- Status: mitigated in the design and the plan (round 4). Part (d) of V4-11, the form of a PNG output in a notebook model, is open for P4.
- Round 5: R5-01 replaces the render hash, which now leaves out the version fields. R5-17 gives the core section the fixed heading "The model core".

### R4-27 Text drift against `main`

- Members: K4-07 (low), K4-08 (low), S4-13 (low).
- Evidence: proven. On `main`, PR #290 is merged (commits 58b8d59 and 7151d42), and PR #291 is merged too (commit e340c16). Two design commits on `main` moved the cited lines of the engine design.
- Failure: the register still called R3-15 and N14 open. The plan still put #283 before the next release. Eleven citations of the engine design named lines that now hold other text. N17 and most of N18 were done but open in the register, and the roadmap still said "six build phases". Some rules that round 3 replaced had no line "Round 3", and the History table left out some sections.
- Decision: mitigate.
- Mitigation (register, design record, plan and roadmap): the branch is rebased on `main`. R3-15 and N14 are closed. PR #291 marks `json` and `./schemas/*` as experimental, and the plan is that release 1.3.0 ships them so. Each citation of the engine design names a section heading, not a line. N17 and N18 are done, and the roadmap gives one research item, one core phase and five build phases. The register has the missing lines "Round 3", and the History table names each section.
- Phase: register, roadmap.
- Test: the docs tests of N0.
- Status: mitigated in the register, the design record and the roadmap (round 4).
- Round 6: R6-17 corrects the release fact. Release 1.3.0 is never published, and release 1.3.1 ships the experimental label in its place.

## 25. Items about the current code after round 4

These items exist today, with or without the model. They continue the tables of sections 3, 11 and 18. The plan gives each open item a row in its order (R4-21).

| Item | Source | Problem | Action | Status |
|---|---|---|---|---|
| N14 | S3-02, S3-13, S4-13 | An SVG sanitiser gap in the current engine, fixed by PR #290. | Merge PR #290. | Done: PR #290 is merged (commits 58b8d59 and 7151d42). |
| N15 | S3-12, S3-04, S4-07 | The sanitiser has no linear run time, no element limit and no bound on SVG `use`. The image check does not apply inside SVG content. | As in section 18. | Open, issue to come. Before the security gates. The plan has a row. |
| N16 | I3-06 | The `Math` functions give another last digit on Node and on Bun for some inputs. | As in section 18. | Open, issue to come. Before P2. The plan has a row. |
| N17 | K3-14 | The research specification said that the 13 current schemas retire. | The lead edits the specification. | Done (commit d064003). |
| N18 | K3-14, P3-15, K4-07 | The roadmap disagreed with the plan on counts and on `ragged`. | The lead edits the roadmap. | Done (commit d064003 and the round-4 commit). |
| N19 | Implementer, no finding ID | `dot` to `json` drops each attribute whose name starts with `_`, with no warning. | Give a warning or a loss record for each such attribute. | Open, issue #281. Before the risky slice. |

A current-code item went to a private note for the maintainer.

## 26. Owner questions of round 4

The design record and the plan use each lead default now. The owner can change each default at the review. Round 4 changes three defaults of earlier rounds and adds one question. Q15, Q16, Q22 and Q23 block P1.

| Q | Question | Themes | Lead default |
|---|---|---|---|
| Q15 | The numbers of the kill criterion, signed before P1 in `signatures/kill.md`. | R2-25, R3-13, R4-01, R4-17, R4-18 | Breaks of the core for P1b: over 5, against the P1 snapshot. Breaks of the core for the slice: over 3, against the P1b snapshot, up to the end snapshot. Breaks of the base vocabularies: over 10, against the P1 snapshot. The plan section "The core manifest" defines a break. The pilot: one stage of 50 prompts to both hosts, with a stop under 70 of 100 or at one host under 32 of 50. The size: more than 3 types with a marginal ratio over 16, from the generators that `kill.md` names. Round 5 replaces this default (section 33). |
| Q16 | The risky slice, and the reserved names of the freeze. | R2-27, R3-10, R3-14, R4-02, R4-03 | Six parts, with `blocks.dxf` and `core:use` as part 6. An entry of the freeze rule is a core kind or a core field. `core:use` is in core 1.0 only when `test/model/slice-used.json` lists it. The base vocabularies stay at 0.y until the gate of their phase. Round 5 replaces this default (section 33). |
| Q22 | Is each act of the owner a signature file with a control of the owner? | R3-32, R4-19 | Yes. The files are `kill.md`, `go.md` and `freeze.md` in `docs/analysis/universal-model/signatures/`. The control of Q23 proves each file, and the lead never merges such a pull request. Round 7 replaces this default (section 47). |
| Q23 | Which control proves a signature, while the lead acts on GitHub with the account of the owner? | R4-19 | A ruleset on `main` requires a pull request and the checks of `ci.yml`. Before P1, the owner chooses one of two controls: a required review from a second account, or a tag that the owner signs with a key that only the owner holds. Round 5 replaces this default (section 33). |

## 27. Completeness check of round 4: ID to theme

65 IDs, each in exactly one theme.

| ID | Theme | ID | Theme | ID | Theme | ID | Theme | ID | Theme |
|---|---|---|---|---|---|---|---|---|---|
| I4-01 | R4-07 | K4-01 | R4-02 | S4-01 | R4-04 | P4-01 | R4-01 | V4-01 | R4-17 |
| I4-02 | R4-03 | K4-02 | R4-03 | S4-02 | R4-11 | P4-02 | R4-03 | V4-02 | R4-05 |
| I4-03 | R4-06 | K4-03 | R4-22 | S4-03 | R4-06 | P4-03 | R4-10 | V4-03 | R4-07 |
| I4-04 | R4-05 | K4-04 | R4-02 | S4-04 | R4-09 | P4-04 | R4-19 | V4-04 | R4-10 |
| I4-05 | R4-08 | K4-05 | R4-23 | S4-05 | R4-12 | P4-05 | R4-19 | V4-05 | R4-09 |
| I4-06 | R4-15 | K4-06 | R4-21 | S4-06 | R4-13 | P4-06 | R4-17 | V4-06 | R4-03 |
| I4-07 | R4-16 | K4-07 | R4-27 | S4-07 | R4-21 | P4-07 | R4-18 | V4-07 | R4-14 |
| I4-08 | R4-09 | K4-08 | R4-27 | S4-08 | R4-07 | P4-08 | R4-20 | V4-08 | R4-25 |
| I4-09 | R4-04 | K4-09 | R4-04 | S4-09 | R4-08 | P4-09 | R4-11 | V4-09 | R4-22 |
| I4-10 | R4-23 | K4-10 | R4-06 | S4-10 | R4-08 | P4-10 | R4-21 | V4-10 | R4-26 |
| I4-11 | R4-06 | K4-11 | R4-23 | S4-11 | R4-04 | P4-11 | R4-23 | V4-11 | R4-26 |
| I4-12 | R4-25 | K4-12 | R4-18 | S4-12 | R4-13 | P4-12 | R4-26 |  |  |
| I4-13 | R4-24 | K4-13 | R4-24 | S4-13 | R4-27 |  |  |  |  |
| I4-14 | R4-26 | K4-14 | R4-22 |  |  |  |  |  |  |
|  |  | K4-15 | R4-26 |  |  |  |  |  |  |

Counts by reviewer: I4 14, K4 15, S4 13, P4 12, V4 11. Total 65. Counts by severity: critical 0, high 3, medium 33, low 29.

Each finding has one of two dispositions. "Mitigated" names the section of the design record or the plan with the rule. "Open" names the phase or the owner question that must close the finding.

| ID | Severity | Theme | Disposition |
|---|---|---|---|
| P4-01 | high | R4-01 | Mitigated: section 9; plan, "The core manifest" and "The kill criterion" |
| P4-02 | medium | R4-03 | Mitigated: section 9; plan, "Phases" |
| P4-03 | medium | R4-10 | Mitigated: plan gate "Slice equivalence" |
| P4-04 | medium | R4-19 | Open: owner question Q23, before P1 |
| P4-05 | medium | R4-19 | Mitigated: plan, "Signatures" and "The core manifest" |
| P4-06 | medium | R4-17 | Mitigated: section 17; plan, "The kill criterion" |
| P4-07 | medium | R4-18 | Mitigated: plan, "The pilot" and "The kill criterion" |
| P4-08 | medium | R4-20 | Mitigated: plan, P1b gate |
| P4-09 | medium | R4-11 | Mitigated: plan gates "Deep documents" and "Runtimes" |
| P4-10 | medium | R4-21 | Mitigated: plan, "Phases" and "Current code and plan tests" |
| P4-11 | low | R4-23 | Mitigated: section 17; plan gate "Limit registry" |
| P4-12 | low | R4-26 | Mitigated: plan, "How to read this plan", "Gates" and "The core manifest" |
| K4-01 | high | R4-02 | Mitigated: section 9; plan, "Phases" |
| K4-02 | medium | R4-03 | Mitigated: section 9 |
| K4-03 | medium | R4-22 | Mitigated: section 18 |
| K4-04 | medium | R4-02 | Mitigated: section 8; plan, "Phases" |
| K4-05 | low | R4-23 | Mitigated: section 17 |
| K4-06 | low | R4-21 | Mitigated: plan, "Phases" and "Current code and plan tests"; roadmap |
| K4-07 | low | R4-27 | Mitigated: register, design record, plan and roadmap |
| K4-08 | low | R4-27 | Mitigated: register; History of the design record |
| K4-09 | low | R4-04 | Mitigated: section 10 |
| K4-10 | low | R4-06 | Mitigated: section 3 |
| K4-11 | low | R4-23 | Mitigated: sections 15 and 17; part (b), the key ranges, open for the P1 design commit |
| K4-12 | low | R4-18 | Mitigated: plan, "The kill criterion" |
| K4-13 | low | R4-24 | Mitigated: section 9; research specification, R11 |
| K4-14 | low | R4-22 | Mitigated: section 18 |
| K4-15 | low | R4-26 | Mitigated: sections 2, 4, 5 and 11; Summary |
| S4-01 | high | R4-04 | Mitigated: sections 10 and 17; plan gate "Digest cost" |
| S4-02 | medium | R4-11 | Mitigated: section 17; plan gate "Deep documents" |
| S4-03 | medium | R4-06 | Mitigated: section 3 |
| S4-04 | medium | R4-09 | Mitigated: section 7 |
| S4-05 | medium | R4-12 | Mitigated: section 11; plan gate "No network and no script" |
| S4-06 | medium | R4-13 | Open: private note for the maintainer, now |
| S4-07 | low | R4-21 | Mitigated: plan, "Current code and plan tests" |
| S4-08 | low | R4-07 | Mitigated: section 4 |
| S4-09 | low | R4-08 | Mitigated: section 15 |
| S4-10 | low | R4-08 | Mitigated: section 15 |
| S4-11 | low | R4-04 | Mitigated: section 10 |
| S4-12 | low | R4-13 | Open: private note for the maintainer, now |
| S4-13 | low | R4-27 | Mitigated: register |
| I4-01 | medium | R4-07 | Mitigated: section 4 |
| I4-02 | medium | R4-03 | Mitigated: section 9 |
| I4-03 | medium | R4-06 | Mitigated: sections 3 and 10 |
| I4-04 | medium | R4-05 | Mitigated: section 10 |
| I4-05 | medium | R4-08 | Open: the P1 design commit; section 15 lists the choices |
| I4-06 | medium | R4-15 | Mitigated: section 6 |
| I4-07 | medium | R4-16 | Mitigated: sections 5 and 12 |
| I4-08 | medium | R4-09 | Mitigated: sections 5 and 7; part (c) open for P3 |
| I4-09 | medium | R4-04 | Mitigated: sections 10 and 17 |
| I4-10 | low | R4-23 | Mitigated: section 17 |
| I4-11 | low | R4-06 | Mitigated: section 3 |
| I4-12 | low | R4-25 | Mitigated: section 5; plan gate "Float32 texts" |
| I4-13 | low | R4-24 | Mitigated: sections 9 and 17 |
| I4-14 | low | R4-26 | Mitigated: section 8 |
| V4-01 | medium | R4-17 | Mitigated: section 17; plan, "The kill criterion"; the owner signs the numbers (Q15) |
| V4-02 | medium | R4-05 | Mitigated: section 10 |
| V4-03 | medium | R4-07 | Mitigated: section 4; plan, "Phases" |
| V4-04 | medium | R4-10 | Mitigated: plan gate "Slice equivalence" |
| V4-05 | medium | R4-09 | Mitigated: section 5 |
| V4-06 | medium | R4-03 | Mitigated: section 9; plan, "Phases" |
| V4-07 | medium | R4-14 | Mitigated: section 11 |
| V4-08 | low | R4-25 | Mitigated: section 5; plan gate "Float32 texts" |
| V4-09 | low | R4-22 | Mitigated: section 18 |
| V4-10 | low | R4-26 | Mitigated: sections 6 and 7 |
| V4-11 | low | R4-26 | Mitigated: sections 2, 3 and 14, and R4-04; part (d) open for P4 |

## Part 5: round 5

## 28. Method of round 5

Five adversaries attacked the design record and the plan of round 4 in parallel. Each adversary had the brief of round 4, with the text of round 4 as its target. Each adversary could not edit the repository. Some adversaries ran proof scripts against Node 22, Bun and the engine.

| Adversary | Prefix | Role | Findings | Critical | High | Medium | Low |
|---|---|---|---|---|---|---|---|
| Implementer | I5 | Builds the core algorithms from the design text alone, on Node and on Bun. | 13 | 0 | 1 | 9 | 3 |
| Consistency | K5 | Reads the design line by line for contradictions and two readings. | 13 | 0 | 0 | 8 | 5 |
| Security | S5 | Attacks the design as a hostile input, with proof scripts. | 9 | 0 | 0 | 5 | 4 |
| Plan and gates | P5 | Checks that each gate and each number of the plan can be measured. | 11 | 0 | 1 | 7 | 3 |
| Coverage and future | V5 | Writes real documents in the new form and tests later formats. | 9 | 0 | 1 | 3 | 5 |
| **Total** | | | **55** | **0** | **3** | **32** | **20** |

The lead merged the 55 findings into 17 themes, R5-01 to R5-17. The rules of section 0 apply. Round 5 had 3 high findings, so the review continues with round 6 (owner decision Q13). Round 6 attacks the text of round 5.

The three high findings have one root problem: the break count counted test files, not decisions. Theme R5-01 holds the three findings, and section 31 gives its mechanical rule and its worked examples.

The lead checked these facts:

- The branch is rebased on `main` at commit b617b07. Release 1.3.0 is merged on `main` with the label of the release. Its publish waits for the tag of the owner. The remote has no tag `v1.3.0`, and its latest release tag is `v1.2.2`. Round 6 corrects the fact: release 1.3.0 is never published (section 35).
- A script applied the type test rule of the plan to the scope cells. Each of the 46 entries of `INPUT_TYPES` and each of the 13 schema files is in exactly one build phase scope.
- A walk of `test/corpus/dxf/blocks.dxf` gives 26 placed copies: 2 flanges with 4 bolts each, 12 bolts of one MINSERT and 4 corners.
- The FITS file `test/corpus/fits/float64.fits` has BSCALE 2 and BZERO −1E-7.

## 29. Earlier themes after round 5

Each earlier theme gets the most pessimistic verdict of the round-5 reviewers that checked it. The column "Reviewers" names the verdict of each reviewer. The column "Closed by" names the round-5 themes that close the rest. Some earlier themes had no round-5 reviewer. Such a theme keeps its verdict of round 4, or becomes closed when each round-4 theme that closed its rest is closed now.

### Round-1 themes after round 5

| Theme | Verdict after round 5 | Reviewers | Closed by |
|---|---|---|---|
| R1-01 | partly closed | consistency partly closed | R5-01, R5-04, R5-11 |
| R1-02 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R1-03 | partly closed | security partly closed; implementer closed for its area | R5-09, R5-14 |
| R1-04 | partly closed | implementer partly closed; coverage-future closed | R5-07, R5-09 |
| R1-05 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R1-06 | partly closed | security partly closed | R5-12, R5-15 |
| R1-07 | closed | coverage-future closed | none needed |
| R1-08 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R1-09 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R1-10 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R1-11 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R1-12 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R1-13 | partly closed | implementer, security partly closed | R5-06 |
| R1-14 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R1-15 | partly closed | coverage-future partly closed | R5-05, R5-11 |
| R1-16 | closed | no round-5 reviewer; closed after round 4 | none needed; R5-15 changes rule 5 |
| R1-17 | closed | no round-5 reviewer; closed after round 4 | none needed; issue #281 stays open (item N19) |
| R1-18 | closed | no round-5 reviewer; closed after round 4 | none needed; embedded definitions stay deferred |
| R1-19 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R1-20 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R1-21 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R1-22 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R1-23 | partly closed | implementer partly closed | R5-03, R5-09 |
| R1-24 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R1-25 | partly closed | plan-gates, coverage-future partly closed | R5-13 |
| R1-26 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R1-27 | closed | coverage-future closed | none needed; the accepted risk stays |
| R1-28 | partly closed | plan-gates, consistency partly closed | R5-11, R5-14 |
| R1-29 | partly closed | plan-gates, consistency partly closed | R5-03, R5-11 |
| R1-30 | partly closed | plan-gates partly closed | R5-01, R5-14 |
| R1-31 | partly closed | plan-gates partly closed | R5-01, R5-14 |
| R1-32 | closed | no round-5 reviewer; closed after round 4 | none needed |

Totals: 0 open, 12 partly closed and 20 closed.

### Round-2 themes after round 5

| Theme | Verdict after round 5 | Reviewers | Closed by |
|---|---|---|---|
| R2-01 | partly closed | consistency, implementer partly closed | R5-01, R5-04 |
| R2-02 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R2-03 | partly closed | implementer partly closed | R5-06 |
| R2-04 | partly closed | coverage-future partly closed, with the size themes | R5-13 |
| R2-05 | partly closed | security partly closed | R5-09 |
| R2-06 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R2-07 | closed | coverage-future closed | none needed |
| R2-08 | partly closed | security partly closed | R5-12 |
| R2-09 | partly closed | security partly closed | R5-12 |
| R2-10 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R2-11 | partly closed | implementer, coverage-future partly closed | R5-05, R5-11 |
| R2-12 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R2-13 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R2-14 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R2-15 | partly closed | security partly closed | R5-15 |
| R2-16 | partly closed | implementer partly closed; coverage-future closed | R5-09 |
| R2-17 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R2-18 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R2-19 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R2-20 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R2-21 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R2-22 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R2-23 | closed | no round-5 reviewer; R4-27 is closed | none needed |
| R2-24 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R2-25 | partly closed | plan-gates partly closed | R5-01, R5-02 |
| R2-26 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R2-27 | partly closed | plan-gates, consistency partly closed | R5-03, R5-11 |
| R2-28 | closed | plan-gates closed | none needed |
| R2-29 | closed | plan-gates closed | none needed |
| R2-30 | partly closed | plan-gates partly closed | R5-14 |
| R2-31 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R2-32 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R2-33 | closed | plan-gates closed | none needed |
| R2-34 | partly closed | consistency partly closed | R5-14 |
| R2-35 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R2-36 | partly closed | plan-gates partly closed | R5-10 |

Totals: 0 open, 14 partly closed and 22 closed.

### Round-3 themes after round 5

| Theme | Verdict after round 5 | Reviewers | Closed by |
|---|---|---|---|
| R3-01 | closed | security closed | none needed |
| R3-02 | partly closed | security partly closed | R5-09 |
| R3-03 | closed | security closed | none needed |
| R3-04 | partly closed | implementer partly closed | R5-06 |
| R3-05 | partly closed | implementer partly closed | R5-09; I4-05 stays open for the P1 design commit |
| R3-06 | closed | no round-5 reviewer; closed after round 4 | none needed; R5-17 adds the missing line "Round 4" |
| R3-07 | partly closed | consistency, coverage-future partly closed | R5-01, R5-03 |
| R3-08 | partly closed | implementer partly closed | R5-04, R5-11 |
| R3-09 | closed | consistency, coverage-future closed | none needed |
| R3-10 | partly closed | consistency, implementer partly closed; plan-gates closed for the plan | R5-03, R5-09 |
| R3-11 | partly closed | implementer, coverage-future partly closed; security closed | R5-05, R5-11 |
| R3-12 | closed | implementer closed; coverage-future closed, with a low residue | none needed; R5-05 and R5-16 cover the residue |
| R3-13 | partly closed | plan-gates, consistency partly closed | R5-01, R5-13 |
| R3-14 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R3-15 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R3-16 | partly closed | security partly closed | R5-09; item N15 |
| R3-17 | closed | security closed | none needed |
| R3-18 | closed | security closed for its scope | none needed |
| R3-19 | partly closed | plan-gates, security partly closed | R5-09, R5-14 |
| R3-20 | partly closed | security partly closed; implementer closed | R5-15 |
| R3-21 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R3-22 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R3-23 | partly closed | no round-5 reviewer; R4-15 is partly closed | R5-04 |
| R3-24 | closed | implementer closed for derived values | none needed; R5-05 fixes the NaN bytes of a computed value |
| R3-25 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R3-26 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R3-27 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R3-28 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R3-29 | partly closed | plan-gates partly closed | R5-14 |
| R3-30 | closed | no round-5 reviewer; closed after round 4 | none needed |
| R3-31 | closed | plan-gates closed, with low residues | none needed; R5-14 covers the residues |
| R3-32 | partly closed | plan-gates partly closed | R5-10 |
| R3-33 | closed | no round-5 reviewer; closed after round 4 | none needed; R5-01 replaces the count |
| R3-34 | closed | plan-gates closed | none needed |
| R3-35 | partly closed | plan-gates partly closed; consistency closed; implementer closed for its area | R5-17 |

Totals: 0 open, 15 partly closed and 20 closed.

### Round-4 themes after round 5

| Theme | Verdict after round 5 | Reviewers | Closed by |
|---|---|---|---|
| R4-01 | partly closed | plan-gates, implementer partly closed | R5-01 |
| R4-02 | partly closed | plan-gates, consistency, implementer, coverage-future partly closed | R5-01, R5-04, R5-11 |
| R4-03 | partly closed | plan-gates, consistency, implementer, coverage-future partly closed | R5-01, R5-03 |
| R4-04 | partly closed | security, consistency closed; implementer closed for the cost and partly closed for the input | R5-05 |
| R4-05 | partly closed | implementer, coverage-future partly closed | R5-05 |
| R4-06 | partly closed | implementer, security partly closed; consistency closed, with a low residue | R5-06 |
| R4-07 | partly closed | implementer partly closed; security closed for S4-08; coverage-future closed | R5-07, R5-09 |
| R4-08 | partly closed | security, implementer partly closed | R5-09; I4-05 stays open for the P1 design commit |
| R4-09 | closed | security, coverage-future closed; implementer closed, with a low residue | none needed; R5-16 covers the residue |
| R4-10 | partly closed | coverage-future partly closed (low); plan-gates closed | R5-14 |
| R4-11 | partly closed | plan-gates partly closed; security closed | R5-14 |
| R4-12 | partly closed | security partly closed | R5-12 |
| R4-13 | open | security open | the private note; a patch is in progress |
| R4-14 | partly closed | security partly closed; coverage-future closed | R5-16 |
| R4-15 | partly closed | implementer partly closed; coverage-future partly closed (low) | R5-04 |
| R4-16 | closed | implementer closed | none needed |
| R4-17 | partly closed | plan-gates, coverage-future partly closed | R5-13 |
| R4-18 | closed | plan-gates closed, with low residues; consistency closed | none needed; R5-14 covers the residues |
| R4-19 | partly closed | plan-gates partly closed | R5-02, R5-10 |
| R4-20 | partly closed | plan-gates partly closed | R5-14 |
| R4-21 | partly closed | plan-gates, consistency partly closed; security closed in the plan | R5-14 |
| R4-22 | partly closed | consistency partly closed (low); coverage-future closed | R5-17 |
| R4-23 | closed | plan-gates, implementer closed; consistency closed, with part (b) open as recorded | none needed |
| R4-24 | closed | implementer closed; consistency closed, with a low residue | none needed; R5-16 covers the residue |
| R4-25 | closed | implementer, coverage-future closed | none needed |
| R4-26 | partly closed | plan-gates partly closed; consistency, implementer closed; coverage-future closed, with low residues | R5-01, R5-17; two time residues of coverage-future are open for P3 |
| R4-27 | closed | consistency, security closed | none needed |

Totals: 1 open, 19 partly closed and 7 closed. Each partly closed theme has a round-5 theme that closes the rest in the design record or the plan. The open theme R4-13 waits for the patch of the current code.

The two time residues of R4-26 are not findings of round 5. A tick of `[10, 1]` ms and a `scale` of 10 are two encodings of one axis, and `equal` keeps them apart. `scale` and `offset` on a time axis of the pair form have no stated meaning. P3 designs the time axes, so the residues are open for P3.

## 30. Round-5 theme index

| Theme | Title | Severity | Reviewers | Evidence | Decision | Phase | Members | Status |
|---|---|---|---|---|---|---|---|---|
| R5-01 | The break count counts test files, and the 1.0 corpus cannot stay green | high | 4 | proven | mitigate | plan, P1b, slice, freeze, P2 to P6 gates | P5-01, I5-01, V5-01, I5-02, K5-01 | Mitigated in the design and the plan (round 5) |
| R5-02 | The kill test has no fixed ends and no end | medium | 2 | argued | mitigate | plan, P1b, slice | P5-06, K5-04, P5-11 | Mitigated in the plan (round 5) |
| R5-03 | The freeze reserves container fields, and the recorder keys fields by bare name | medium | 4 | proven | mitigate | slice, freeze | K5-02, P5-03, I5-03, K5-05, V5-06 | Mitigated in the design and the plan (round 5) |
| R5-04 | Unit codes against the reader table and the exact-version rule | medium | 3 | proven | mitigate | P1, P3 | K5-03, I5-09, K5-07, V5-05 | Mitigated in the design and the plan (round 5) |
| R5-05 | The option set of the digest, the field defaults and the NaN bytes | medium | 4 | proven | mitigate | P1, P2 | I5-05, V5-02, I5-04, K5-11, S5-09, V5-08, I5-11 | Mitigated in the design and the plan (round 5) |
| R5-06 | The `~` suffix of engine ids | medium | 3 | proven | mitigate | P1 | I5-06, S5-03, K5-10 | Mitigated in the design (round 5) |
| R5-07 | The path through `typing` and `inherits` | medium | 1 | proven | mitigate | P1, P2 | S5-04 | Mitigated in the design (round 5) |
| R5-08 | The fit2 scan of props that hold ids | medium | 3 | argued (code-cited) | mitigate | P1b, slice | I5-10, V5-07, P5-09 | Mitigated in the plan (round 5) |
| R5-09 | The counters before the expansion and the decode | medium | 2 | proven | mitigate | P1, P5 | S5-02, I5-07, I5-08, S5-07 | Mitigated in the design and the plan (round 5) |
| R5-10 | The control of Q23 does not protect the kill | medium | 2 | proven | mitigate; owner question Q23 | plan, before P1 | P5-02, K5-08 | Mitigated in the plan (round 5); the control waits for Q23 |
| R5-11 | Base vocabularies at the wrong 1.0 gate, and a lowered level that refuses its document | medium | 3 | argued | mitigate | P1, gates of P2 to P6 | P5-07, V5-04, K5-06 | Mitigated in the design and the plan (round 5) |
| R5-12 | The `md` writer and the URLs of other output formats | medium | 1 | proven | mitigate | P1, security gates, P4 to P6 | S5-01, S5-06 | Mitigated in the design and the plan (round 5) |
| R5-13 | The size row: capped types, sources and the measured form | medium | 2 | proven | mitigate | plan, P1b | P5-04, V5-03 | Mitigated in the plan (round 5) |
| R5-14 | Gates that cannot pass or measure | medium | 3 | proven | mitigate | plan, P1, P1b, slice | P5-05, P5-08, K5-09, I5-12, P5-10 | Mitigated in the plan (round 5) |
| R5-15 | Byte-equal warnings against the quoting rule | medium | 1 | argued | mitigate | P1, P2 to P6 | S5-05 | Mitigated in the design and the plan (round 5) |
| R5-16 | Smaller gaps | low | 4 | proven | mitigate | P1, P4 | K5-12, I5-13, V5-09, S5-08 | Mitigated in the design and the plan (round 5); V5-09 is open for P4 |
| R5-17 | Text drift of round 4 | low | 1 | proven | mitigate | register, plan | K5-13 | Mitigated in the register, the design record and the plan (round 5) |

Severity summary of round 5: 1 high, 14 medium and 2 low themes. No theme is critical. Each high finding is in a high theme.

## 31. Round-5 themes in detail

Each theme gives its members, its evidence, the failure, the decision with its reason, the mitigation, the phase, the test and the status. A section number names a section of the design record. A line "Conflict" names a choice of the lead that differs from the proposal of a reviewer.

### R5-01 The break count counts test files, and the 1.0 corpus cannot stay green

- Members: P5-01 (high), I5-01 (high), V5-01 (high), I5-02 (medium), K5-01 (medium).
- Evidence: proven. A probe raised the core from 0.1 to 0.2, and each of 40 good files changed its render hash. One edit of id rule 3 changed 8 of 10 id vectors. A rename of `basePoint` that 5 good files hold counted 1 under one reading and 6 under the other. At the P2 and P3 gates, a simulation of the corpus refused each good file with `graph` or `unit`, or changed its hash.
- Failure: round 4 counted each changed vector and each changed expected output as one break. Each core change needed a new 0.y version, and a 0.y reader reads only its own version. Each good file thus needed a new header version, and its render hash changed. One add then counted one break for each good file, so the P1b row fired at the first change. One fix of a named rule counted once for each changed vector. A change of a base vocabulary also counted in the core row, through the outputs. The rule "the 1.0 corpus stays green" failed at the planned P2 and P3 gates. The rule also failed at the planned return of `end.path` in core 1.1.
- Decision: mitigate. The owner signs the rows before P1, so the count must measure decisions before the signature.
- Conflict: V5-01 proposes one render hash for each set of versions of the vocabularies of a file. The lead leaves the version fields out of the hash. Reason: a version bump that changes nothing else then changes no file and no output.
- Mitigation (section 9; plan, sections "The core manifest" and "The kill criterion"):
  1. A unit of the core row is one entry of the first part or one named core rule. A unit of the base row is one entry of the second part. Each unit counts at most once in one count.
  2. An entry counts when its name, type, value or rule-id code changes, or when the entry goes away. A rename with `renamedFrom` counts one unit.
  3. A named core rule counts one unit when its vector file changes, however many vectors change.
  4. A change of a base vocabulary counts only in the base row, never in the core row.
  5. A changed expected output is evidence, never a unit. The corpus index `test/corpus/model/index.json` names the entry or the rule that each file tests. An output adds nothing when its file holds a counted unit. Otherwise the output counts the unit that the index names.
  6. The sets of conformance files and vectors only grow. A file or a vector that goes away counts as a change of its unit. A test compares the names with the last snapshot.
  7. The render hash leaves out `version` and `minVersion` of `scieng` and of each entry of `vocabularies`, in the document header and in each embed header. For each item at 0.y, the conformance test reads each file at the version of the file.
  8. Two planned events change an expected result and count no break. The first event is the 1.0 gate of an item. The second event is the return of a reserved name in a minor core version. That event moves the bad files of the name to the good set.
  9. Each kill row names its start and end snapshots, and the thresholds count units.
- Worked examples (plan, section "The core manifest"):

| Case | Core row | Base row | Adds |
|---|---|---|---|
| A new core entry with a raised 0.y core version; the corpus holds 40 good files | 0 | 0 | 1 |
| One fix of id rule 3 that changes 8 of the 10 id vectors | 1 | 0 | 0 |
| A rename of the core field `basePoint` with `renamedFrom`; 5 good files hold the field | 1 | 0 | 0 |
| A removed prop of `graph:edge`; 6 good files of the core corpus hold the prop | 0 | 1 | 0 |
| A deleted good file that tests `core:axis`, then a copy of it under a new name | 1 | 0 | 1 |
| The P2 gate: `graph` and `data` go to 1.0, and the end field `path` comes back in core 1.1 | 0 | 0 | 1 |
| The P3 gate: `unit` goes to 1.0 | 0 | 0 | 0 |

- Phase: plan, P1b, slice, freeze, and the gates of P2 to P6.
- Test: the kill test holds each worked example as a fixture and gives the counts of the table. CI on the commit of the P2 gate passes with the bad files of `end.path` in the good set.
- Status: mitigated in the design and the plan (round 5).
- Round 6: R6-01 replaces items 5 and 8. A changed expected output never counts, and no script gives it to a unit. The count reads the manifest diff and the changed vector files. A coverage check links each changed result to a unit or to one of three planned events. R6-02 takes the words of the base vocabularies at 0.y out of the core corpus.
- Round 7: R7-01 replaces the count with the union of the units of the records of a row. R7-03 adds the correction as a fourth planned event, and a guard on the fix event.
- Round 8: R8-05 adds a fifth planned event, `view`, and a failing test for each fix. R8-01 takes the text of the design file out of the count.
- Round 9: R9-05 narrows `view` to the view paths. R9-01 checks the section of a fix at the start tag of each row, never at an end tag.

### R5-02 The kill test has no fixed ends and no end

- Members: P5-06 (medium), K5-04 (medium), P5-11 (low).
- Evidence: argued. `ci.yml` runs all tests in one `bun test` step. The committed manifest was one file for each core version, and the core version does not change at the P2 gate.
- Failure: rows 1 and 3 had no end snapshot. Read against the live manifest, the reservations of the freeze counted in row 1, and the planned P2 work on `graph` counted in row 3. Part 2 of the manifest had no committed baseline after a base vocabulary reached 1.0. The data of the pilot row and the size row retire before the go, so the test had no fixed inputs after the go. A fired row turned CI red for each pull request, fixes of the current code included. A core change after the end snapshot of the slice counted in no row, and the freeze then reserved its new entry.
- Decision: mitigate.
- Mitigation (plan, sections "Phases", "The core manifest", "Signatures" and "The kill criterion"): each kill row names its ends. Row 1 counts from the P1 snapshot to the P1b snapshot. Row 2 counts from the P1b snapshot to the end snapshot of the slice. Row 3 counts from the P1 snapshot to the end snapshot. Each version of a base vocabulary has a committed file `test/model/manifests/vocab/<id>-<version>.json`. After the end snapshot, the core changes only by the reservations of the freeze. A change that the pilot needs goes back to the slice with a new end snapshot. The kill test runs in a CI job of its own. The model gates require the job, and the ruleset does not. At the go, the test writes `signatures/kill-results.json`, and `go.md` names its SHA-256. The no-go pull request removes the kill test.
- Phase: plan, P1b, slice.
- Test: a fixture that changes a word of `graph` passes before the P2 gate. After the gate, the fixture fails against the committed file of `graph` 1.0. A fixture that adds a core field after the end snapshot fails the gate of the pilot step. A fired row fails the kill job and no other job.
- Status: mitigated in the plan (round 5).
- Round 6: R6-04 numbers the end snapshots, `slice-end-1` and so on. A change that the pilot needs adds an end snapshot. Each container version has a committed file of its constants.
- Round 8: R8-02 makes each snapshot at its tag, so the ends of the kill test are two tagged trees. No file holds a snapshot.
- Round 9: R9-09 makes `kill.md` fix the list and the order of the tags, and the tag workflow refuses a name out of order.

### R5-03 The freeze reserves container fields, and the recorder keys fields by bare name

- Members: K5-02 (medium), P5-03 (medium), I5-03 (medium), K5-05 (medium), V5-06 (low).
- Evidence: proven. A script of the freeze rule reserved `codecs`, `byteOffset` and `byteStride` under one reading of "read". Under the other reading, the script also reserved `offset`, `length`, `decodedLength` and `checksum`.
- Failure: no slice producer writes `codecs`, because the engine writer writes no codec by default. The freeze rule thus reserved the field, and a 1.0 reader refused each `deflate` chunk, against "`deflate` stays in 1.0". The fields of a string array and of a record chunk had the same problem. The plan stated the rule without the keep-list of the record, so a slice with no refused embed turned off `core:error`. The docs test still read a GitHub issue. "Read" had two readings. Some core fields share one name, such as `path` of an end and of a loss record. A loss `path` thus kept the end `path` in 1.0.
- Decision: mitigate.
- Conflict: P5-03 proposes that a field is used when the conformance corpus tests it. The lead keeps the slice as the source of a use and adds a keep-list of container fields. Reason: the freeze must measure what a producer of the slice needs.
- Mitigation (sections 6 and 9; plan, sections "Phases", "Gates" and "The core manifest"): the manifest keys each field by its owner. Examples are `end.path`, `loss.path`, `chunk.offset` and `array.offset`. `step` has the keys `axis.step` and `repeat.step`. The keep-list holds the header fields with their sub-fields, `mustUnderstand`, `position`, `derived`, `core:error` and `core:comment`. The keep-list also holds each field of a chunk reference, the two references of a string array, and the column fields `byteOffset` and `byteStride`. A read is a field access after the parse by a lowering, a writer or a view. The validator, the container decode and the digest do not read. The slice suite fails when a producer writes an entry that no stage reads and the keep-list does not name. The freeze test compares the reserved marks of the manifest with the list, with no network. The freeze commit moves each conformance file and each fit-check map to core 1.0 and container 1.0.
- Phase: slice, freeze.
- Test: a fixture of the freeze commit with no codec and no refused embed in the slice keeps `codecs` and `core:error`, and its CI passes. A slice where only the `gpx` part writes a loss `path` reserves `end.path` and keeps `loss.path`.
- Status: mitigated in the design and the plan (round 5).
- Round 6: R6-06 replaces the keep-list with a list by name and removes `byteOffset` and `byteStride`. A writer of `model` or `scng` is not a read.

### R5-04 Unit codes against the reader table and the exact-version rule

- Members: K5-03 (medium), I5-09 (medium), K5-07 (medium), V5-05 (low).
- Evidence: proven. A probe wrote a document with a new unit code and a raised `minVersion`. The reader table refused the document with `E_UNSUPPORTED` from row 3, but section 6 gave `unitText` and a loss record.
- Failure: section 6 kept an unknown code of a higher minor version of `unit` 1.x as `unitText`. A unit code is a value of a closed list, so a writer raised `minVersion`, and row 3 or row 7 refused the document first. The register test of R4-15 put the case in the bad corpus. Each unit code was also a use of `unit` at 0.y. A document of the stable core 1.0 thus broke at each release that added a unit before P3.
- Decision: mitigate.
- Mitigation (sections 6, 9 and 16; plan, section "Release and semver"): a unit code never raises `minVersion`. In a document of the version of the reader or lower, an unknown code gives `E_INPUT`. A new row of the reader table, before the row of unknown values, applies when the document has a higher version of `unit`. That row keeps an unknown code as `unitText`, with one loss record. In the first period, the exact-version rule stays. A document with a unit code is experimental until the P3 gate. A document is stable only when each item that it names is at 1.0 or higher.
- Phase: P1 (rule), P3 (the gate of `unit`).
- Test: a good file with a code of a higher minor version of `unit` 1.x renders with `unitText` and one loss record. A bad file with an unknown code at the version of the reader gives `E_INPUT`.
- Status: mitigated in the design and the plan (round 5).
- Round 6: R6-14 limits `unitText` to the unit of a value or of an array. An unknown code in a `tick` or in `units` gives `E_UNSUPPORTED`.

### R5-05 The option set of the digest, the field defaults and the NaN bytes

- Members: I5-05 (medium), V5-02 (medium), I5-04 (medium), K5-11 (low), S5-09 (low), V5-08 (low), I5-11 (low).
- Evidence: proven. One scope gave six digests under six readings of the input. A level that `geojson:json` lowered was stale in each render of `geojson:svg`, because the two pairs have other option tables. A computed NaN gave other chunk bytes on Node and on Bun.
- Failure: the digest input held each option of the render that changes a lowering. The option tables differ between the pairs of one type, so each stored level was stale in a render of another pair. A default that depends on the content had no value. The JSON form of an array had open choices. The choices were the key of the values, the absent form of `unit`, `fill` and `mask`, and the sign of the NaN. Another choice was the fields that do not apply. An array with no values, a `core:opaque` chunk and the 64-bit `offset` default had no form. A computed NaN gave other bytes on each runtime.
- Decision: mitigate. The digest input is a named core rule, so its form must be fixed before the freeze.
- Conflict: V5-02 proposes to keep the resolved options in the digest input. The lead takes the options out of the digest and records them in the level entry. Reason: one field holds the options in clear, and a reader compares them with no second digest.
- Mitigation (sections 7, 8, 10, 15 and 17; plan gate "Digest cost"): each lowering declares a fixed set of options in the definition file. The level entry records their resolved values in the field `options`. A level is current when its digest is equal and its `options` are equal to the options of the render. The options do not enter the digest. An absent field with no default enters as `null`. The 64-bit `offset` default enters as `"0"`. `scale` and `offset` apply only to a numeric `dtype`. The key `values` holds the SHA-256 of the values, for an inline and for a chunked array. A NaN enters as `0x7FC00000` or `0x7FF8000000000000`, with the sign bit 0. A writer stores each computed NaN in that form, and a byte swap uses integer operations. A `core:opaque` binary chunk enters as the SHA-256 of its decoded bytes. The digest gate also runs at each shape of the "Validation time" row.
- Phase: P1 (rules), P2 (the option sets of the lowerings).
- Test: the vector file of the digest holds each case. The cases are an absent `fill`, a `bool` array, a NaN with the sign bit 1, an array with no values and a `core:opaque` chunk. A map that a lowering made stays current in a render to `svg` with equal `options`.
- Status: mitigated in the design and the plan (round 5).
- Round 6: R6-10 gives the options of a lowering one record, and a level lowered from a level takes that level as its digest input. R6-15 fixes the form of each hash key and the masked place of a `string` array.
- Round 7: R7-07 takes the ids of the digest input only from the references of the meaning tree and of the source levels. An unknown field enters as stored.

### R5-06 The `~` suffix of engine ids

- Members: I5-06 (medium), S5-03 (medium), K5-10 (low).
- Evidence: proven. A path form of 1,024 characters gave an engine id of 1,026 characters, outside the grammar. 16,000 copies of one keyed element took 4.8 s on Node and 34.6 s on Bun. Three builds gave three id sets for one render again.
- Failure: the suffix came after the hash of rule 6, so an engine id could break the grammar. The ids of a stale level stayed in the id set, so the ids changed on each render. A child path used the suffixed id of its parent in one build and the plain path in another. Each copy of a keyed element took its key as its id, and the search for a free suffix took quadratic time. An input element with no id that a new `from` link names had no id rule.
- Decision: mitigate.
- Mitigation (section 3): the engine also makes an id for an input element with no id that a new `from` link names. The ids of a replaced level entry leave the id set first. The engine gives ids in document order, the parent before its children, and a child path uses the final id of its parent. A copy of an expansion gets a path form of rule 2 under its use, never an id of rule 1. The suffix is `~` and a counter for each path form, so the cost is linear. Rule 6 applies to a suffixed result over 1,024 characters.
- Phase: P1.
- Test: the vector file of the id rule holds each case. The cases are the collision at 1,024 characters, 1,000 copies of a keyed element and two renders of one stale level. An element with no id that a `from` link names is a case too.
- Status: mitigated in the design (round 5).
- Round 6: R6-11 replaces the order of the checks. The engine compares the final candidate, after rule 6, with each id of the scope, written ids with `~` or `h:` included.

### R5-07 The path through `typing` and `inherits`

- Members: S5-04 (medium).
- Evidence: proven. A chain of 20,000 elements with 20,000 ends took 4 × 10^8 steps and 21.6 s on Node. A cycle of two elements ran to the guard of 10^7 steps.
- Failure: a `path` resolved through props that a vocabulary marks as `typing` or `inherits`, but these edges were not in the use graph. An `inherits` cycle thus passed the acyclic check, and a chain had no depth limit. A search that follows the chain took the length of the chain times the count of ends.
- Decision: mitigate.
- Mitigation (section 4): a `path` is a list of hops. A hop goes from a `core:use` to its definition, or from an element to a definition through a `typing` or `inherits` prop. The validator follows only the listed hops and never searches a chain. The `inherits` edges alone are acyclic, and a cycle gives `E_INPUT`. A `typing` edge can close a cycle. Neither edge places a copy.
- Phase: P1 (rule), P2 (SysML).
- Test: the cycle of two `inherits` edges gives `E_INPUT`. The chain of 20,000 elements with 20,000 ends validates in under 1 s on Node and on Bun.
- Status: mitigated in the design (round 5).
- Round 6: R6-13 replaces "the search of the use graph" with a separate iterative search over the `inherits` edges alone.

### R5-08 The fit2 scan of props that hold ids

- Members: I5-10 (medium), V5-07 (low), P5-09 (low).
- Evidence: argued (code-cited). `src/sysml/parse.ts` holds the typing of part and port usages. `test/corpus/dot/html-table.dot` holds a label that equals its node name.
- Failure: the fit2 scan failed on each domain prop whose values are ids of the document. The SysML typing prop of R4-07 is such a prop, so P1b failed for `sysml` under the mapping of section 4. A label that equals its node name also failed. A hidden relation in a text prop that holds names passed and counted 0.
- Decision: mitigate.
- Mitigation (plan, sections "Phases" and "The core manifest"): the scan reads each domain prop that its definition does not type as a reference. The scan fails when a value of such a prop equals an id of the same document. A reviewed allow list in `test/model/fit2/` can name such a prop with a reason. A declared reference prop is the core form of a reference, so a SysML typing prop passes. The scan also runs on the domain vocabularies of the slice.
- Phase: P1b, slice.
- Test: a SysML model with typed reference props passes. A text prop that holds node names fails. The DOT label that equals its node name passes with an entry of the allow list.
- Status: mitigated in the plan (round 5).

### R5-09 The counters before the expansion and the decode

- Members: S5-02 (medium), I5-07 (medium), I5-08 (medium), S5-07 (low).
- Evidence: proven. A model of 44,518 bytes had an instance count of 127,550 and a flattened form of 1.25 × 10^8 nodes. A flattened node took 141 bytes on Node and 218 bytes on Bun. 20 M empty strings from one small chunk took 160 MiB on Node and 543 MiB on Bun. A count with level nodes gave `E_LIMIT` at 600,000, and a count without them accepted the same document.
- Failure: the flattened cost had the budget of the stage, but the graph stage has no count limit. An embed in a placed copy rendered once for each copy, but its content counted once. A chunked string array decoded to one string for each value, outside `maxArrayBytes`. The text did not say whether level nodes are in the drawn tree. The pre-count added the decoded length of a chunk with no codec, which is a view. A valid file of 300 MiB thus counted 600 MiB. Each build could choose a view or a swapped copy for a big-endian chunk.
- Decision: mitigate.
- Mitigation (sections 4, 11, 15 and 17; plan gate "Digest cost"): a vocabulary declares the kinds that can be a definition. Another kind gives `E_INPUT`. Level nodes count as children in the use graph, the acyclic check and the count. The flattened cost counts each element of each placed copy. The budget is the limit of the stage, or `maxModelElements` when the stage has no count limit. A writer gives `E_LIMIT` that names the budget before it expands. The content of a placed copy counts again against `maxSourceBytes`. An embed in a placed copy counts against `maxEmbeds` once for each copy. The pre-count is the file length and the `decodedLength` of each chunk with a codec. The pre-count also adds 32 bytes for each value of a chunked `string` array, and each counted copy. A big-endian chunk with values wider than one byte has one swapped copy that counts. The digest swaps in blocks of at most 1 MiB. When `sanitizeSvg` refuses the SVG of a model writer at a limit, the render gives `E_LIMIT`.
- Phase: P1 (rules), P5 (the model input).
- Test: the model of 44,518 bytes gives `E_LIMIT` that names the budget, before any expansion, in under 1 s on Node and on Bun. A valid container of 300 MiB with no codec reads at the defaults. A chunk of 20 M empty strings gives `E_LIMIT` at the defaults.
- Status: mitigated in the design and the plan (round 5).
- Round 6: R6-09 replaces 32 bytes with 96 bytes for each value of a chunked `string` array. A chunk makes at most one counted copy. R6-08 adds the resolved values and the ids made to the content of a copy.
- Round 7: R7-10 counts the content of each copy for each writer that flattens the uses, the SVG writer of a drawing level included. A stage limit replaces the count only when it counts text bytes.

### R5-10 The control of Q23 does not protect the kill

- Members: P5-02 (medium), K5-08 (medium).
- Evidence: proven. REST reads of 2026-12-17 found no branch protection, no ruleset and no required check on `main`. The owner account is the admin of the repository.
- Failure: Q23 asks for a control while the lead acts with the account of the owner. An admin can change or turn off a ruleset, so option 1 protected nothing. No test checked a signed tag, because the test job checks out at depth 1. Neither option protected the kill test or `ci.yml`, and these files decide the kill.
- Decision: mitigate in the text. The control needs acts of the owner on GitHub, so Q23 stays open and blocks P1.
- Conflict: K5-08 proposes the signed tag as the default, with a fingerprint outside the reach of the lead. The lead drops the tag. Reason: no test can check the tag at depth 1, and a check in CI runs under the control of the same account.
- Mitigation (plan, section "Signatures"): the plan states that no control protects a signature, the kill test or `ci.yml` while one account acts for both roles. In the new lead default of Q23, the lead acts through an account of its own, with write access and no admin role. Before `kill.md` merges, the owner creates a ruleset on `main` with no bypass actor. The ruleset requires a pull request and the review of a code owner. The ruleset also requires the checks of `ci.yml` other than the kill job, on a branch that is up to date. The ruleset dismisses an approval after a new push and forbids a force push and a delete. `CODEOWNERS` names the owner for the signatures, the pilot, `test/model/`, `.github/workflows/` and `CODEOWNERS`. A CI job with the full history checks that the commit of the plan in each signature file is on `main`.
- Phase: plan, before P1.
- Test: a pull request of the lead account that edits `test/model/` cannot merge with no review of the owner. A signature file that names a commit outside `main` fails the history job.
- Status: mitigated in the plan (round 5). The control waits for the answer of the owner to Q23.
- Round 6: R6-05 adds requirements to the default of Q23: `CODEOWNERS` for the whole repository, a tag ruleset and a protected publish credential.
- Round 7: R6-05 and R7-11 replace "with no bypass actor". The owner account is the one bypass actor, in the mode "for pull requests only". R7-11 adds the releases, the integrations and the apps to the answer of Q23.
- Round 8: R8-11 adds the limits of write access to the answer of Q23, with the fork model as an option.
- Round 9: R9-09 and R9-03 add two requirements to the answer of Q23. The first is the mechanism of the tag workflow. The second is that no text of a commit message skips a required check.

### R5-11 Base vocabularies at the wrong 1.0 gate, and a lowered level that refuses its document

- Members: P5-07 (medium), V5-04 (medium), K5-06 (medium).
- Evidence: argued. P6 designs the drawing level of each type, `tikz` at the drawing level and the meshes, after the P2 gate.
- Failure: `draw` and `geom` went to 1.0 at the P2 gate, before P5 and P6 design with them. A fault in a word then needed a new major version, and each reader refused each stored model with a drawing level. No gate moved `data` to 1.0, and part 2 of the manifest left it out. `minVersion` counted each entry, lowered levels included. A level in a newer minor version of `draw` thus refused the whole document. The reader could render the meaning and lower again.
- Decision: mitigate.
- Mitigation (sections 9 and 10; plan, sections "Phases" and "Current code and plan tests"): `graph` and `data` go to 1.0 at the P2 gate. `chart` and `unit` go to 1.0 at the P3 gate, and `doc` at the P4 gate. `draw` and `geom` go to 1.0 at the P6 gate. Part 2 of the manifest holds `data`. A lowered level is a cache of a lowering. Its entries never raise `minVersion`, and a lowered level is never required and never `mustUnderstand`. A reader can give `E_UNSUPPORTED` for a vocabulary, a kind or a value that only lowered levels use. That reader drops those levels with `core:staleLevel`, and the writer lowers again. `E_INPUT` stays an error. A plan test checks that each base vocabulary goes to 1.0 in exactly one gate.
- Phase: P1 (rules), the gates of P2, P3, P4 and P6.
- Test: a document with a drawing level of a newer minor version of `draw` renders on an older reader, with `core:staleLevel` and a new lowering. The plan test finds each of the seven base vocabularies in exactly one gate.
- Status: mitigated in the design and the plan (round 5).
- Round 6: R6-03 moves `data` to the P3 gate. R6-10 drops a lowered level with an unknown vocabulary, also an optional one.
- Round 7: R7-05 keeps the words of a later gate out of each base corpus. R7-16 puts the spatial part of a frame into `geom`, and P4 only adds `data` words after the P3 gate.

### R5-12 The `md` writer and the URLs of other output formats

- Members: S5-01 (medium), S5-06 (low).
- Evidence: proven. A probe rendered the `md` output of a hostile model with a Markdown renderer that has no URL filter. Some forms of a link destination and of an escape gave a link outside the `url` list. This register gives no attack text.
- Failure: the `md` writer took a link target only from a `url` value. But a Markdown renderer parses a destination, an escape and a character reference again. The `url` check accepted some texts that a renderer reads in another way. The rule for URLs in an output named only SVG, engine pages and `md`. Other formats of P4 and P6 write links and asset paths that a consumer resolves.
- Decision: mitigate.
- Mitigation (section 11; plan gate "No network and no script"): the `url` check refuses more texts. The check refuses a control character or a space at either end, and a tab or a line break anywhere. The `md` writer writes each destination in angle brackets, with percent-encoding outside a fixed safe set of RFC 3986. The writer escapes each Markdown syntax character and the start of each character reference in text and labels. The writer escapes raw HTML text. A code fence is longer than the longest run of its fence character, and an inline formula with its delimiter becomes a fence. Each other output format writes a URL only from a `url` value, with the escape of its format. A writer of a 3D format writes no external reference. The hostile model holds one case for each rule of the `md` writer and for each output format that writes a URL.
- Phase: P1 (rules), the security gates (gate), P4 to P6 (writers).
- Test: for each case of the hostile model, the gate output holds no link outside the `url` list and no raw HTML.
- Status: mitigated in the design and the plan (round 5).
- Round 6: R6-07 replaces the four rules of the `md` writer. The writer follows the list "HTML to Markdown" of the engine design, and the record copies no list.
- Round 7: R7-06 names `imageUrlAllowed` for an image and takes the URL forms of a named engine release. The place list adds fenced blocks, table cells, titles and plain text.

### R5-13 The size row: capped types, sources and the measured form

- Members: P5-04 (medium), V5-03 (medium).
- Evidence: proven. `graphml` accepted 112 KiB and refused 213 KiB, so its row had neither a ratio nor "capped". At their stage caps, `smiles` gave a ratio of 151, `newick` 22.7 and `math` at least 51.
- Failure: "capped" covered only a stage that refuses 100 KiB. The plan did not say whether a capped type counts toward "more than 3". Three capped types, whose source can never be large, could fill the whole tolerance. The source of each generator, the configuration and the measured form were open.
- Decision: mitigate. The numbers stay lead defaults until the owner signs them (Q15).
- Mitigation (plan, section "The kill criterion"): for each entry of `INPUT_TYPES`, `kill.md` names a source file by path and SHA-256. The file is never an expected output or a script. `kill.md` also names the generator, the two sizes, the configuration and a state. The state is "measured", "capped at N bytes" or "not measured", with a reason. A type is capped when its stage refuses a generated source under 1 MiB, by any limit. The ratio of a capped type goes from N/10 to N. A capped type prints its ratio but does not count. A limit with a key measures at its default. The ratio measures the JCS text, and a type with arrays measures the container.
- Phase: plan, P1b.
- Test: the size test fails on a row with no state, or with a SHA-256 that differs from its source file.
- Status: mitigated in the plan (round 5).
- Round 6: R6-16 measures a type with a cap of a keyed limit at the value that `kill.md` states, and counts the type.

### R5-14 Gates that cannot pass or measure

- Members: P5-05 (medium), P5-08 (medium), K5-09 (low), I5-12 (low), P5-10 (low).
- Evidence: proven. The type test found 21 of 46 types in no scope cell, and the word "step" matched a type. For `blocks.dxf`, the generic count is 26 and the count of the DXF stage is 104. A pairing correlation of 0.3 gave a go probability of 0.041 at a true rate of 60 %.
- Failure: the loss budget of P1b needed byte ranges that P1b does not have. The second document of the deep gate was invalid at P1, so only the validator met the deep part. The type test of R4-21 could not pass. Part 6 compared the generic count with a DXF count of another unit. The count test of the pilot failed when a host had no third arm. A transport failure had no rule, and the go probability assumed independent documents. Part 3 had no FITS file with a `scale` other than 1, so a reader that drops `scale` passed.
- Decision: mitigate.
- Mitigation (plan, sections "Phases", "Gates", "The pilot", "The kill criterion" and "Current code and plan tests"):
  1. At P1b, at most 5 % of the leaves of the no-cheat walk of each type are under loss records. Bytes apply from the slice.
  2. The second document of the deep gate nests a prop of an element of an unknown optional vocabulary to 32,768. A third document, after the freeze, is a core 1.1 file with an unknown field. Each run gives a result, `E_INPUT` for an invalid variant, or `E_LIMIT`.
  3. The type test reads names in backticks and maps each schema to the types of its `source` list.
  4. Part 6 compares the count with the INSERT copies that the DXF stage places. Part 3 adds `float64.fits` with BSCALE 2.
  5. The count of first tries is 50 times the count of the pairs of host and arm. One re-send follows a transport failure, and `kill.md` states the effect of the pairing.
- Phase: plan, P1, P1b, slice.
- Test: the type test passes with each of the 46 types and each of the 13 schemas in exactly one build phase. A reader with no `scale` fails part 3. A mutant with a recursive digest fails the deep gate through `render`.
- Status: mitigated in the plan (round 5).
- Round 6: R6-01 replaces "a core 1.1 file" of item 2. The test writes the version of the reader with the minor version plus one.
- Round 8: R8-05 adds the event `view` for the paths of a base corpus after its gate. R8-01 takes the design text out of the first part, so an edit of the text never fails a gate test.
- Round 9: R9-06 runs the gate test in the kill job, with one generator on both trees.

### R5-15 Byte-equal warnings against the quoting rule

- Members: S5-05 (medium).
- Evidence: argued.
- Failure: the migration rule kept each warning text byte-equal, and section 17 quotes each document text in a warning. A warning text with a document value and no quote cannot meet both rules.
- Decision: mitigate.
- Mitigation (section 14; plan, section "The rules of each phase"): the quoting rule wins. The `warnings` text stays byte-equal, except each value from the document, which gets the quote of section 17. A loss template holds document text only through the quote helper. The migration test compares the texts after the quote.
- Phase: P1 (rule), P2 to P6 (migration).
- Test: a scan of the loss templates fails on document text that does not go through the quote helper.
- Status: mitigated in the design and the plan (round 5).
- Round 6: R6-07 takes the escapes and the cut of each quoted value from the section "The text of a warning" of the engine design.
- Round 7: R7-06 makes `returnedWarning` run once on each text. The migration test compares a model route and the native route for one hostile value.

### R5-16 Smaller gaps

- Members: K5-12 (low), I5-13 (low), V5-09 (low), S5-08 (low).
- Evidence: proven. A probe read the `offset` text `1e+21` on an `int64` array in two ways: as `E_INPUT` and as a float.
- Failure: section 9 named three sorts of a minor version, and the next rule made a changed limit default a fourth. The reserved row of section 18 said "Refuses" for each v1 reader, also for a 0.y reader that implements the entry. `maxChunks` had no version to raise. An `offset` text with an exponent had two readings. The unchecked subtree of an embed with source text still went into a compare, the use graph and the id set. A notebook formula shows its plain text when the formula fails, but a failed embed becomes `core:error`.
- Decision: mitigate. V5-09 needs the design of `core:alternatives`, so V5-09 stays open for P4.
- Mitigation (sections 7, 9, 11, 15 and 18; plan, "The core manifest"): a minor version can change the default of a limit with a key. The reserved row says that a 1.0 reader refuses each reserved name. `maxChunks` versions with the core. A whole `offset` text must match the whole grammar, and a text with an exponent gives `E_INPUT`. The compare of the subtree of an embed with source text compares two JCS texts byte by byte, with an iterative walk. The subtree is outside the use graph and the id set, and a chunk reference inside the subtree gives `E_INPUT`.
- Phase: P1; P4 for V5-09.
- Test: a bad-corpus file with the `offset` text `1e+21` on an `int64` array gives `E_INPUT`. A `plot` embed with source text and a subtree that holds a chunk reference gives `E_INPUT` on two implementations.
- Status: mitigated in the design and the plan (round 5). V5-09, the choice of `core:alternatives` over a failed embed form, is open for P4.
- Round 6: R6-02 makes each conformance file of a limit with a key set its limit in the configuration. A changed default thus changes no expected result.

### R5-17 Text drift of round 4

- Members: K5-13 (low).
- Evidence: proven. A script compared the themes of round 4 with the History table of the design record.
- Failure: R3-06 kept the footer test of round 3 with no line "Round 4". The rows of section 19 for Q15, Q16 and Q22 had no mark of round 4. Section 5 named only sections 12 and 19. The History table left out R4-26 for section 4. The plan gave the memory run of `fits` to `scng` the tag R4-11. The disposition of P4-12 named only "Gates". "The kill test" named three tests. Section 18 gave the stream form a v1 cell that was not a refusal.
- Decision: mitigate.
- Mitigation (register, design record and plan): R3-06 has a line "Round 4". The rows of section 19 have the mark "Round 4 replaces this default (section 26)". Section 5 names sections 12, 19, 26 and 33. The History table names R4-26 for section 4. The memory run has the tag R4-23. The disposition of P4-12 names "The core manifest". The plan names the kill test, the size test and the kill-file test apart. The stream form row refuses in a v1 reader. The core section has the fixed heading "The model core".
- Phase: register, plan.
- Test: the docs tests of N0.
- Status: mitigated in the register, the design record and the plan (round 5).

## 32. Items about the current code after round 5

These items exist today, with or without the model. They continue the tables of sections 3, 11, 18 and 25. Round 5 changes no status.

| Item | Source | Problem | Action | Status |
|---|---|---|---|---|
| N15 | S3-12, S3-04, S4-07 | The sanitiser has no linear run time, no element limit and no bound on SVG `use`. The image check does not apply inside SVG content. | As in section 18. | Open, issue to come. Before the security gates. The plan has a row. |
| N16 | I3-06 | The `Math` functions give another last digit on Node and on Bun for some inputs. | As in section 18. | Open, issue to come. Before P2. The plan has a row. |
| N19 | Implementer, no finding ID | `dot` to `json` drops each attribute whose name starts with `_`, with no warning. | Give a warning or a loss record for each such attribute. | Open, issue #281. Before the risky slice. |

Issue #283 is closed. Release 1.3.0 is merged on `main` (commit b617b07), and its change log marks `json` and `./schemas/*` as experimental. The publish of release 1.3.0 waits for the tag of the owner. Round 6 corrects the fact: release 1.3.0 is never published, and release 1.3.1 ships in its place (section 39).

A current-code item went to a private note for the maintainer. A patch is in progress.

## 33. Owner questions of round 5

The design record and the plan use each lead default now. The owner can change each default at the review. Round 5 changes three defaults of round 4 and adds no question. Q15, Q16, Q22 and Q23 block P1.

| Q | Question | Themes | Lead default |
|---|---|---|---|
| Q15 | The numbers of the kill criterion, signed before P1 in `signatures/kill.md`. | R2-25, R3-13, R4-01, R4-17, R4-18, R5-01, R5-02, R5-13, R5-14 | Breaks of the core for P1b: over 5 units, from the P1 snapshot to the P1b snapshot. Breaks of the core for the slice: over 3 units, from the P1b snapshot to the end snapshot of the slice. Breaks of the base vocabularies: over 10 units, from the P1 snapshot to the end snapshot. The plan section "The core manifest" defines a unit and gives worked examples. The pilot: one stage of 50 prompts to both hosts, with a stop under 70 of 100 or at one host under 32 of 50. One re-send follows a transport failure. The size: more than 3 measured types with a ratio over 16. A capped type does not count, and `kill.md` names a source file for each type. Round 6 replaces this default (section 40). |
| Q16 | The risky slice, and the reserved names of the freeze. | R2-27, R3-10, R3-14, R4-02, R4-03, R5-03, R5-11 | Six parts, with `blocks.dxf` and `core:use` as part 6. An entry of the freeze rule is a core kind or a core field, keyed by its owner. An entry is used when a slice producer writes it and a lowering, a writer or a view reads it. The keep-list of section 9 names the entries that stay with no use, the fields of the container included. `graph` and `data` go to 1.0 at the P2 gate, `chart` and `unit` at P3, `doc` at P4, and `draw` and `geom` at P6. Round 6 replaces this default (section 40). |
| Q23 | Which control proves a signature, while the lead acts on GitHub with the account of the owner? | R4-19, R5-10 | No control protects a signature, the kill test or `ci.yml` while one account acts for both roles. The lead acts through an account of its own, with write access and no admin role. Before `kill.md` merges, the owner creates a ruleset on `main` with no bypass actor. The ruleset requires a pull request, the review of a code owner and the checks of `ci.yml` other than the kill job, on an up-to-date branch. `CODEOWNERS` names the owner for the protected paths. The signed tag of round 4 goes. Round 6 replaces this default (section 40). |

Q22 keeps its default of round 4. Each act of the owner is a signature file, and the control of Q23 proves each file. The lead never merges such a pull request.

## 34. Completeness check of round 5: ID to theme

55 IDs, each in exactly one theme.

| ID | Theme | ID | Theme | ID | Theme | ID | Theme | ID | Theme |
|---|---|---|---|---|---|---|---|---|---|
| I5-01 | R5-01 | K5-01 | R5-01 | S5-01 | R5-12 | P5-01 | R5-01 | V5-01 | R5-01 |
| I5-02 | R5-01 | K5-02 | R5-03 | S5-02 | R5-09 | P5-02 | R5-10 | V5-02 | R5-05 |
| I5-03 | R5-03 | K5-03 | R5-04 | S5-03 | R5-06 | P5-03 | R5-03 | V5-03 | R5-13 |
| I5-04 | R5-05 | K5-04 | R5-02 | S5-04 | R5-07 | P5-04 | R5-13 | V5-04 | R5-11 |
| I5-05 | R5-05 | K5-05 | R5-03 | S5-05 | R5-15 | P5-05 | R5-14 | V5-05 | R5-04 |
| I5-06 | R5-06 | K5-06 | R5-11 | S5-06 | R5-12 | P5-06 | R5-02 | V5-06 | R5-03 |
| I5-07 | R5-09 | K5-07 | R5-04 | S5-07 | R5-09 | P5-07 | R5-11 | V5-07 | R5-08 |
| I5-08 | R5-09 | K5-08 | R5-10 | S5-08 | R5-16 | P5-08 | R5-14 | V5-08 | R5-05 |
| I5-09 | R5-04 | K5-09 | R5-14 | S5-09 | R5-05 | P5-09 | R5-08 | V5-09 | R5-16 |
| I5-10 | R5-08 | K5-10 | R5-06 |  |  | P5-10 | R5-14 |  |  |
| I5-11 | R5-05 | K5-11 | R5-05 |  |  | P5-11 | R5-02 |  |  |
| I5-12 | R5-14 | K5-12 | R5-16 |  |  |  |  |  |  |
| I5-13 | R5-16 | K5-13 | R5-17 |  |  |  |  |  |  |

Counts by reviewer: I5 13, K5 13, S5 9, P5 11, V5 9. Total 55. Counts by severity: critical 0, high 3, medium 32, low 20.

Each finding has one of two dispositions. "Mitigated" names the section of the design record or the plan with the rule. "Open" names the phase or the owner question that must close the finding.

| ID | Severity | Theme | Disposition |
|---|---|---|---|
| P5-01 | high | R5-01 | Mitigated: section 9; plan, "The core manifest" and "The kill criterion" |
| P5-02 | medium | R5-10 | Open: owner question Q23, before P1. The plan, "Signatures", states the gap and the new lead default |
| P5-03 | medium | R5-03 | Mitigated: section 9; plan, "Phases" and "The core manifest" |
| P5-04 | medium | R5-13 | Mitigated: plan, "The kill criterion"; the owner signs the numbers (Q15) |
| P5-05 | medium | R5-14 | Mitigated: plan, P1b gate |
| P5-06 | medium | R5-02 | Mitigated: plan, "Signatures" and "The kill criterion" |
| P5-07 | medium | R5-11 | Mitigated: section 9; plan, "Phases" |
| P5-08 | medium | R5-14 | Mitigated: plan gate "Deep documents" |
| P5-09 | low | R5-08 | Mitigated: plan, "The core manifest" |
| P5-10 | low | R5-14 | Mitigated: plan, "The pilot" and "The kill criterion" |
| P5-11 | low | R5-02 | Mitigated: plan, "Phases" |
| K5-01 | medium | R5-01 | Mitigated: section 9; plan, "The core manifest" |
| K5-02 | medium | R5-03 | Mitigated: section 9 |
| K5-03 | medium | R5-04 | Mitigated: sections 6 and 9 |
| K5-04 | medium | R5-02 | Mitigated: plan, "The core manifest" and "The kill criterion" |
| K5-05 | medium | R5-03 | Mitigated: plan, "Phases" and gate "Freeze test" |
| K5-06 | medium | R5-11 | Mitigated: section 9; plan, "Phases" and "The core manifest" |
| K5-07 | medium | R5-04 | Mitigated: sections 6 and 16; plan, "Release and semver" |
| K5-08 | medium | R5-10 | Open: owner question Q23, before P1. The plan, "Signatures", states the gap and the new lead default |
| K5-09 | low | R5-14 | Mitigated: plan, "Current code and plan tests" |
| K5-10 | low | R5-06 | Mitigated: section 3 |
| K5-11 | low | R5-05 | Mitigated: section 10; plan gate "Digest cost" |
| K5-12 | low | R5-16 | Mitigated: sections 9 and 18; plan, "The core manifest" |
| K5-13 | low | R5-17 | Mitigated: register; History of the design record; plan |
| S5-01 | medium | R5-12 | Mitigated: section 11; plan gate "No network and no script" |
| S5-02 | medium | R5-09 | Mitigated: sections 4, 15 and 17 |
| S5-03 | medium | R5-06 | Mitigated: section 3 |
| S5-04 | medium | R5-07 | Mitigated: section 4 |
| S5-05 | medium | R5-15 | Mitigated: section 14; plan, "The rules of each phase" |
| S5-06 | low | R5-12 | Mitigated: section 11 |
| S5-07 | low | R5-09 | Mitigated: section 15 |
| S5-08 | low | R5-16 | Mitigated: section 11 |
| S5-09 | low | R5-05 | Mitigated: section 10; plan gate "Digest cost" |
| I5-01 | high | R5-01 | Mitigated: section 9; plan, "The core manifest" and "The kill criterion" |
| I5-02 | medium | R5-01 | Mitigated: section 9; plan, "The core manifest" |
| I5-03 | medium | R5-03 | Mitigated: section 9 |
| I5-04 | medium | R5-05 | Mitigated: sections 7 and 10 |
| I5-05 | medium | R5-05 | Mitigated: sections 8 and 10 |
| I5-06 | medium | R5-06 | Mitigated: section 3 |
| I5-07 | medium | R5-09 | Mitigated: section 4 |
| I5-08 | medium | R5-09 | Mitigated: section 15; plan gate "Digest cost" |
| I5-09 | medium | R5-04 | Mitigated: sections 6 and 9 |
| I5-10 | medium | R5-08 | Mitigated: plan, "Phases" and "The core manifest" |
| I5-11 | low | R5-05 | Mitigated: section 15 |
| I5-12 | low | R5-14 | Mitigated: plan gate "Slice equivalence" |
| I5-13 | low | R5-16 | Mitigated: section 7 |
| V5-01 | high | R5-01 | Mitigated: section 9; plan, "The core manifest" and "The kill criterion" |
| V5-02 | medium | R5-05 | Mitigated: sections 8 and 10 |
| V5-03 | medium | R5-13 | Mitigated: plan, "The kill criterion"; the owner signs the numbers (Q15) |
| V5-04 | medium | R5-11 | Mitigated: sections 9 and 10 |
| V5-05 | low | R5-04 | Mitigated: section 6 |
| V5-06 | low | R5-03 | Mitigated: sections 6 and 9; plan, "The core manifest" |
| V5-07 | low | R5-08 | Mitigated: plan, "The core manifest" |
| V5-08 | low | R5-05 | Mitigated: sections 7 and 10 |
| V5-09 | low | R5-16 | Open: P4 states that `core:alternatives` tries the next form when an embed form fails |

## Part 6: round 6

## 35. Method of round 6

Five adversaries attacked the design record and the plan of round 5 in parallel. Each adversary had the brief of round 5, with the text of round 5 as its target. Each adversary could not edit the repository. Some adversaries ran proof scripts against Node 22, Bun and the engine.

| Adversary | Prefix | Role | Findings | Critical | High | Medium | Low |
|---|---|---|---|---|---|---|---|
| Plan and gates | P6 | Checks that each gate and each number of the plan can be measured. | 13 | 0 | 1 | 7 | 5 |
| Consistency | K6 | Reads the design line by line for contradictions and two readings. | 12 | 0 | 0 | 6 | 6 |
| Security | S6 | Attacks the design as a hostile input, with proof scripts. | 8 | 0 | 0 | 5 | 3 |
| Implementer | I6 | Builds the core algorithms from the design text alone, on Node and on Bun. | 15 | 0 | 1 | 7 | 7 |
| Coverage and future | V6 | Writes real documents in the new form and tests later formats. | 10 | 0 | 0 | 5 | 5 |
| **Total** | | | **58** | **0** | **2** | **30** | **26** |

The lead merged the 58 findings into 17 themes, R6-01 to R6-17. The rules of section 0 apply. Round 6 had 2 high findings, so the review continues with round 7 (owner decision Q13). Round 7 attacks the text of round 6.

The two high findings have one root problem: the count gave a changed output to its file, not to the decision that changed the output. Rounds 4, 5 and 6 each found a high problem in the break count. The lead thus replaced the rule and did not patch it again. Theme R6-01 holds the two findings, and section 38 gives the new rule and its worked examples.

The lead checked these facts:

- The branch is rebased on `main` at commit b617b07. `main` did not move during round 6.
- Release 1.3.0 is never published. The owner chose to publish release 1.3.1 in its place. The pull request of release 1.3.1, PR #293, is open, and the latest release on GitHub is `v1.2.2`.
- The engine design of release 1.3.1 has the section "The text of a warning" and the list "HTML to Markdown". The design record now names them as the one source of their rules (R6-07).

## 36. Earlier themes after round 6

Each earlier theme gets the most pessimistic verdict of the round-6 reviewers that checked it. The column "Reviewers" names the verdict of each reviewer. The column "Closed by" names the round-6 themes that close the rest. Some earlier themes had no round-6 reviewer. Such a theme keeps its verdict of round 5, or becomes closed when each round-5 theme that closed its rest is closed now.

A reviewer can give the verdict "open, as recorded" to a part that the register already gives to a later phase. The theme then stays partly closed, and the column "Closed by" names the phase. Finding K6-02 shows a conflict in the quoting rule of R2-15 and R3-20, so these two themes stay partly closed with no round-6 reviewer.

### Round-1 themes after round 6

| Theme | Verdict after round 6 | Reviewers | Closed by |
|---|---|---|---|
| R1-01 | partly closed | consistency partly closed | R6-01, R6-04 |
| R1-02 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R1-03 | partly closed | security partly closed | R6-08 |
| R1-04 | closed | implementer closed for its area, with low residues; coverage-future closed for its area | none needed; R6-08 and R6-13 cover the residues |
| R1-05 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R1-06 | partly closed | security partly closed | R6-07 |
| R1-07 | closed | coverage-future closed | none needed |
| R1-08 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R1-09 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R1-10 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R1-11 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R1-12 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R1-13 | partly closed | implementer, security partly closed | R6-11 |
| R1-14 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R1-15 | partly closed | coverage-future partly closed | R6-10 |
| R1-16 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R1-17 | closed | no round-6 reviewer; closed after round 5 | none needed; issue #281 stays open (item N19) |
| R1-18 | closed | no round-6 reviewer; closed after round 5 | none needed; embedded definitions stay deferred |
| R1-19 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R1-20 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R1-21 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R1-22 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R1-23 | partly closed | implementer partly closed | R6-09; I4-05 stays open for the P1 design commit |
| R1-24 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R1-25 | partly closed | plan-gates partly closed; coverage-future closed | R6-16 |
| R1-26 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R1-27 | closed | coverage-future closed | none needed; the accepted risk stays |
| R1-28 | partly closed | plan-gates partly closed; consistency closed | R6-03 |
| R1-29 | partly closed | plan-gates, consistency partly closed | R6-03, R6-06 |
| R1-30 | partly closed | plan-gates partly closed | R6-01 |
| R1-31 | partly closed | plan-gates partly closed | R6-01, R6-04 |
| R1-32 | closed | no round-6 reviewer; closed after round 5 | none needed |

Totals: 0 open, 11 partly closed and 21 closed.

### Round-2 themes after round 6

| Theme | Verdict after round 6 | Reviewers | Closed by |
|---|---|---|---|
| R2-01 | partly closed | consistency partly closed; implementer closed for the reader table | R6-01, R6-04 |
| R2-02 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-03 | partly closed | implementer partly closed | R6-11 |
| R2-04 | closed | coverage-future closed | none needed |
| R2-05 | partly closed | security partly closed | R6-08 |
| R2-06 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-07 | closed | coverage-future closed | none needed |
| R2-08 | partly closed | security partly closed | R6-07 |
| R2-09 | partly closed | security partly closed | R6-07 |
| R2-10 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-11 | partly closed | implementer closed for the cost and partly closed for the input; coverage-future partly closed | R6-10 |
| R2-12 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-13 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-14 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-15 | partly closed | no round-6 reviewer; K6-02 shows a conflict in its quoting rule | R6-07 |
| R2-16 | closed | implementer closed for its area, with low residues; coverage-future closed for its area | none needed; R6-08 and R6-13 cover the residues |
| R2-17 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-18 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-19 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-20 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-21 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-22 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-23 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-24 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-25 | partly closed | plan-gates, implementer partly closed | R6-01, R6-04 |
| R2-26 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-27 | partly closed | plan-gates, consistency partly closed | R6-03, R6-06 |
| R2-28 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-29 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-30 | closed | plan-gates closed | none needed |
| R2-31 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-32 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-33 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-34 | closed | consistency closed | none needed |
| R2-35 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R2-36 | closed | plan-gates closed in the text | none needed; the control waits for Q23 (R6-05) |

Totals: 0 open, 9 partly closed and 27 closed.

### Round-3 themes after round 6

| Theme | Verdict after round 6 | Reviewers | Closed by |
|---|---|---|---|
| R3-01 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R3-02 | partly closed | no round-6 reviewer; R5-09 is partly closed | R6-08, R6-09 |
| R3-03 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R3-04 | partly closed | implementer partly closed | R6-11 |
| R3-05 | partly closed | implementer partly closed | R6-09; I4-05 stays open for the P1 design commit |
| R3-06 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R3-07 | partly closed | coverage-future partly closed; consistency closed | R6-02 |
| R3-08 | closed | implementer closed for the reader table | none needed |
| R3-09 | closed | coverage-future closed | none needed |
| R3-10 | closed | consistency closed, with a low residue; implementer, coverage-future closed for their areas | none needed; R6-06, R6-08 and R6-13 cover the residues |
| R3-11 | partly closed | implementer closed for the cost and partly closed for the input; coverage-future partly closed | R6-10 |
| R3-12 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R3-13 | partly closed | plan-gates, consistency partly closed; coverage-future closed | R6-01, R6-16 |
| R3-14 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R3-15 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R3-16 | partly closed | security: open in the code, as recorded | item N15 |
| R3-17 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R3-18 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R3-19 | partly closed | security partly closed; plan-gates closed | R6-08 |
| R3-20 | partly closed | no round-6 reviewer; K6-02 shows a conflict in its quoting rule | R6-07 |
| R3-21 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R3-22 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R3-23 | closed | implementer closed for the reader table | none needed |
| R3-24 | closed | no round-6 reviewer; closed after round 5 | none needed; R6-01 takes the derived values out of the render hash |
| R3-25 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R3-26 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R3-27 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R3-28 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R3-29 | closed | plan-gates closed | none needed |
| R3-30 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R3-31 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R3-32 | partly closed | plan-gates partly closed | R6-04, R6-05 |
| R3-33 | closed | no round-6 reviewer; closed after round 5 | none needed; R6-01 replaces the count |
| R3-34 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R3-35 | partly closed | plan-gates partly closed | R6-17 |

Totals: 0 open, 11 partly closed and 24 closed.

### Round-4 themes after round 6

| Theme | Verdict after round 6 | Reviewers | Closed by |
|---|---|---|---|
| R4-01 | partly closed | plan-gates, implementer partly closed | R6-01 |
| R4-02 | partly closed | plan-gates, consistency, coverage-future partly closed | R6-02, R6-03 |
| R4-03 | partly closed | plan-gates, coverage-future partly closed; consistency closed | R6-02, R6-06 |
| R4-04 | partly closed | consistency closed; implementer closed for the cost and partly closed for the input | R6-10, R6-15 |
| R4-05 | partly closed | implementer, coverage-future partly closed | R6-10 |
| R4-06 | partly closed | implementer partly closed; consistency closed | R6-11 |
| R4-07 | closed | implementer closed for its area, with low residues | none needed; R6-08 and R6-13 cover the residues |
| R4-08 | partly closed | implementer partly closed | R6-09; I4-05 stays open for the P1 design commit |
| R4-09 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R4-10 | closed | coverage-future closed | none needed |
| R4-11 | closed | plan-gates closed | none needed |
| R4-12 | partly closed | no round-6 reviewer; R5-12 is partly closed | R6-07 |
| R4-13 | open | security did not check it again | the private note; a patch is in progress |
| R4-14 | closed | no round-6 reviewer; R5-16 is closed for its part | none needed |
| R4-15 | closed | implementer closed for the reader table; coverage-future closed | none needed |
| R4-16 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R4-17 | partly closed | plan-gates partly closed; coverage-future closed | R6-16 |
| R4-18 | closed | consistency closed | none needed |
| R4-19 | partly closed | plan-gates partly closed | R6-04, R6-05 |
| R4-20 | closed | plan-gates closed | none needed |
| R4-21 | closed | plan-gates, consistency closed | none needed |
| R4-22 | closed | consistency closed | none needed |
| R4-23 | closed | consistency closed | none needed |
| R4-24 | closed | consistency closed | none needed; R6-07 replaces the escape rule |
| R4-25 | closed | no round-6 reviewer; closed after round 5 | none needed |
| R4-26 | partly closed | plan-gates partly closed; consistency closed; coverage-future open for P3, as recorded | R6-01; two time residues stay open for P3 |
| R4-27 | partly closed | consistency partly closed (low) | R6-17 |

Totals: 1 open, 12 partly closed and 14 closed. Each partly closed theme has a round-6 theme that closes the rest in the design record or the plan. A few themes name a later phase instead. The open theme R4-13 waits for the patch of the current code.

### Round-5 themes after round 6

| Theme | Verdict after round 6 | Reviewers | Closed by |
|---|---|---|---|
| R5-01 | partly closed | plan-gates, consistency, implementer, coverage-future partly closed | R6-01, R6-02, R6-04 |
| R5-02 | partly closed | plan-gates, consistency partly closed | R6-04 |
| R5-03 | partly closed | plan-gates partly closed; consistency closed, with a low residue; implementer closed for its area; coverage-future closed | R6-06 |
| R5-04 | closed | consistency, coverage-future closed; implementer closed, with a low residue; security closed, with no security effect | none needed; R6-14 covers the residue |
| R5-05 | partly closed | implementer, coverage-future partly closed; consistency closed; security closed, with low residues | R6-10, R6-15 |
| R5-06 | partly closed | security, implementer partly closed; consistency closed | R6-11 |
| R5-07 | partly closed | implementer partly closed (low); security closed for the cost, with a low residue | R6-13 |
| R5-08 | closed | plan-gates, implementer, coverage-future closed | none needed |
| R5-09 | partly closed | security partly closed; implementer partly closed, with low residues | R6-08, R6-09 |
| R5-10 | partly closed | plan-gates, security partly closed; consistency closed in the text, and open for the owner | R6-05; the control waits for Q23 |
| R5-11 | partly closed | plan-gates, consistency, implementer, coverage-future partly closed; security closed for the versions, with one gap | R6-03, R6-09, R6-10 |
| R5-12 | partly closed | security partly closed | R6-07 |
| R5-13 | partly closed | plan-gates partly closed; coverage-future closed | R6-16 |
| R5-14 | closed | plan-gates, consistency, implementer closed | none needed |
| R5-15 | closed | security closed | none needed |
| R5-16 | partly closed | consistency, security, implementer closed; coverage-future open for P4, as recorded | V5-09 stays open for P4 |
| R5-17 | closed | plan-gates closed for its items; consistency closed | none needed; R6-17 corrects the release facts |

Totals: 0 open, 12 partly closed and 5 closed.

The two time residues of R4-26 stay open for P3, as section 29 records. R5-16 stays partly closed only for V5-09, which is open for P4.

## 37. Round-6 theme index

| Theme | Title | Severity | Reviewers | Evidence | Decision | Phase | Members | Status |
|---|---|---|---|---|---|---|---|---|
| R6-01 | The break count gives a changed output to its file, not to its decision | high | 3 | proven | mitigate | plan, P1, P1b, slice, freeze, P2 to P6 gates | P6-01, I6-01, K6-04, P6-02, K6-01, I6-05, K6-08, P6-10 | Mitigated in the design and the plan (round 6) |
| R6-02 | The 1.0 corpus after the freeze: base words, limit defaults and planned events | medium | 3 | proven | mitigate | P1, freeze, P2 to P6 gates | P6-03, V6-03, I6-02, P6-04, I6-15, P6-11 | Mitigated in the design and the plan (round 6) |
| R6-03 | `data` goes to 1.0 before P3 designs its words | medium | 3 | argued | mitigate | P1, P1b, P3 | P6-05, K6-03, V6-09 | Mitigated in the design and the plan (round 6) |
| R6-04 | The end snapshots, the manifest files and the container vectors | medium | 2 | argued | mitigate | plan, P1, P1b, slice, pilot | P6-06, K6-05, K6-06, P6-09, K6-10 | Mitigated in the plan (round 6) |
| R6-05 | The control of Q23 does not protect what CI runs, the release tags and the publish credential | medium | 3 | proven | mitigate; owner question Q23 | plan, before P1 | S6-04, S6-05, P6-07, K6-07 | Mitigated in the plan (round 6); the control waits for Q23 |
| R6-06 | The freeze rule: "read" and the keep-list | medium | 3 | argued | mitigate | slice, freeze | P6-08, K6-09, V6-07 | Mitigated in the design and the plan (round 6) |
| R6-07 | The `md` writer, the URLs and the warning text against the engine rules of release 1.3.1 | medium | 3 | proven | mitigate | P1, security gates, P4, P5 | K6-02, S6-01, V6-05, V6-10 | Mitigated in the design and the plan (round 6); V6-10 is open for P5 |
| R6-08 | The content of placed copies | medium | 3 | proven | mitigate | P1, P5 | S6-02, I6-12, V6-06 | Mitigated in the design (round 6) |
| R6-09 | Chunk references in content that the reader does not interpret, and the counted copies | medium | 2 | proven | mitigate | P1 | S6-03, I6-10, I6-11 | Mitigated in the design (round 6) |
| R6-10 | Lowered levels: unknown vocabularies, options, chains, the stamped digest and loss records | medium | 2 | proven | mitigate | P1, P2, P6 | V6-02, I6-04, V6-04, I6-03, I6-06, I6-08 | Mitigated in the design and the plan (round 6) |
| R6-11 | Ids that the engine makes on a model input | medium | 2 | proven | mitigate | P1 | I6-07, S6-06 | Mitigated in the design (round 6) |
| R6-12 | The rank and the element count against FITS and CDF | medium | 1 | proven | mitigate | P3 | V6-01 | Mitigated in the design and the plan (round 6); P3 states the form of the axes |
| R6-13 | The cycle check of `inherits` | low | 2 | proven | mitigate | P1, P2 | S6-07, I6-09 | Mitigated in the design (round 6) |
| R6-14 | Unit codes in a tick and in `units` | low | 2 | argued | mitigate | P1, P3 | I6-13, V6-08 | Mitigated in the design (round 6) |
| R6-15 | Digest residues | low | 2 | proven | mitigate | P1 | S6-08, I6-14 | Mitigated in the design (round 6) |
| R6-16 | Plan residues: the size row and smaller texts | low | 2 | argued (code-cited) | mitigate | plan, P1b | P6-12, K6-12 | Mitigated in the plan (round 6) |
| R6-17 | Text drift: release 1.3.0 is never published | low | 2 | proven | mitigate | register, design record, plan | P6-13, K6-11 | Mitigated in the register, the design record and the plan (round 6) |

Severity summary of round 6: 1 high, 11 medium and 5 low themes. No theme is critical. Each high finding is in a high theme.

## 38. Round-6 themes in detail

Each theme gives its members, its evidence, the failure, the decision with its reason, the mitigation, the phase, the test and the status. A section number names a section of the design record. A line "Conflict" names a choice of the lead that differs from the proposal of a reviewer.

### R6-01 The break count gives a changed output to its file, not to its decision

- Members: P6-01 (high), I6-01 (high), K6-04 (medium), P6-02 (medium), K6-01 (medium), I6-05 (medium), K6-08 (low), P6-10 (low).
- Evidence: proven. A script counted one new required header field over 40 good files as 30 units. The same field with one more rename counted 1 unit. One change of the float32 text rule counted 7 units, and a new DOT reader of the slice counted 4 core units. Two orders of one set of files gave two counts. A move of the good files into a subfolder counted 30 units.
- Failure: rule 5 of round 5 gave each changed output the entry that the index names for its file. A file that held a counted unit was the exception. The count thus depended on the reading of "holds" and on the order of the files. A decision that touched many files counted once for each file, and a second change could lower the count. A change of a default, a formula or a check counted 0. The render hash covered the output of the readers of embeds, so a change of the DOT reader counted in the core row. A forward test named core 1.1, which P2 brings.
- Decision: mitigate. Rounds 4, 5 and 6 each found a high problem in the count, so the lead replaced the rule of attribution. The count now reads declared and diffed decisions, and a check in CI covers each changed result.
- Conflict: I6-05 proposes the fixed version 1.999999 for each forward file. The lead computes the version at test time, as the minor version of the reader plus one. Reason: no file then names a version, so no file breaks when a real version comes.
- Mitigation (section 9; plan, sections "The core manifest" and "Current code and plan tests"):
  1. The count reads only two sources between the start and the end snapshot. The first source is the diff of the manifest, parts 1 and 2. The second source is the set of named core rules whose vector file changed.
  2. In the diff, each entry that changes or goes away counts one unit. An entry holds its required mark, its default, its formula and each check that applies to it. A change of one of them is a change of the entry.
  3. A rename with `renamedFrom` counts one unit. An add counts 0 only when each document that was valid stays valid with the same meaning. A new required entry of a kind or a header of the start snapshot counts one unit.
  4. A new rule id whose check applies to entries of the start snapshot counts one unit. An add that replaces an entry marks the old entry with `replacedBy`, so the old entry counts one unit.
  5. A named core rule counts one unit when a vector of its file changes or goes away. The count of changed vectors does not matter. A vector is its input and its expected value. A move or a new format of the file thus changes nothing.
  6. The count is the sum of the units of the two sources. A further change never lowers the count, and the order of the files does not change it.
  7. A changed expected result never counts, and no script gives it to a unit. Each pull request that changes the manifest, a vector file or a result adds a change record `test/model/changes/<name>.json`. A record has the fields `units`, `results` and `note`.
  8. The coverage check fails on a changed result with no link to a unit or to a planned event. The check also fails on a link to a unit outside the manifest diff and the changed vector files. A link thus cannot lower the count, and many changed files cannot raise it.
  9. Three planned events exist. They are the 1.0 gate of an item, the return of a reserved name and a fix of the code to the design file. The kill test prints each link to a fix for the owner.
  10. The render hash is the SHA-256 of the JCS text of the canonical model document as stored. An embed with source text enters as its source, and the hash holds no derived value. A reader change of an embedded type thus changes no core hash.
  11. A forward file gets the version of the reader with the minor version plus one, which the test writes before the read. In the first period, the reader checks `minVersion` against `version` before it compares the version with its own.
- Worked examples (plan, section "The core manifest"):

| Case | Core row | Base row | Adds |
|---|---|---|---|
| A new optional core entry with a raised 0.y core version; the corpus holds 40 good files | 0 | 0 | 1 |
| A new required header field; each of the 40 good files gets the field (I6-01) | 1 | 0 | 0 |
| The case above, and a rename of the core field `element.type` with `renamedFrom` in the same range | 2 | 0 | 0 |
| A changed default value, such as the default `utf16` of `positionEncoding` | 1 | 0 | 0 |
| One fix of id rule 3 that changes 8 vectors of the id vector file | 1 | 0 | 0 |
| A new format of the id vector file, or a move of the good files into a subfolder | 0 | 0 | 0 |
| A rename of the core field `basePoint` with `renamedFrom`; 5 good files hold the field | 1 | 0 | 0 |
| A new field `origin` that replaces `basePoint` | 1 | 0 | 1 |
| The DOT model reader of slice part 1; core files hold `dot` embeds with source text | 0 | 0 | 0 |
| A removed prop of `graph:edge`; 6 files of the `graph` corpus hold the prop | 0 | 1 | 0 |
| A deleted good file that tests `core:axis`, with no unit and no event in the range | 0 | 0 | 0 |
| A fix of the JCS code to the text of the design file; 6 good files get a new hash | 0 | 0 | 0 |
| A raised default of `maxEmbeds` | 0 | 0 | 1 |
| The P2 gate: `graph` goes to 1.0, and the end field `path` comes back in the next minor core version | 0 | 0 | 1 |
| The P3 gate: `chart`, `data` and `unit` go to 1.0 | 0 | 0 | 0 |

- The deleted good file counts 0, but the coverage check fails, because the result of its file id goes away with no link.
- Phase: plan, P1 (the coverage check, the hash and the corpus), P1b, slice, freeze, and the gates of P2 to P6.
- Test: the kill test holds each worked example as a fixture and gives the counts of the table. The coverage check fails on the deleted file and on a link to a unit outside the diff. A forward file reads on a reader of each minor version.
- Status: mitigated in the design and the plan (round 6).
- Round 7: R7-01 replaces items 6 to 8. The count of a row is the union of the units of the records that its range adds. Only the check of a pull request compares a record with a diff. R7-03 replaces item 9 with four planned events and a guard on the fix event. R7-02 puts each check and each rule with no key into the manifest. R7-04 renames the hash of item 10 to the stored hash and adds the render paths. R7-15 limits the forward files of item 11 to items at 1.0.
- Round 8: R7-01 replaced item 1 too, and R8-02 now reads the two ends of a row as the trees at its two tags. R8-01 replaces the section entries and the guard of the fix event. R8-03 makes a unit a stable key, and R8-04 adds the check after each push and the erratum record.
- Round 9: R9-04 replaces the old state of each pull request with the start tree of the row. R9-03 checks each commit of a range again before a tag. R9-01 replaces the guard of the fix event over a row.

### R6-02 The 1.0 corpus after the freeze: base words, limit defaults and planned events

- Members: P6-03 (medium), V6-03 (medium), I6-02 (medium), P6-04 (medium), I6-15 (low), P6-11 (low).
- Evidence: proven. A probe renamed a role of `graph` at 0.y after the freeze. The result of each core file with an edge changed, and CI failed. A raised default of `maxEmbeds` changed the result of the bad file at the old limit.
- Failure: the core corpus held words of the base vocabularies, which stay at 0.y after the freeze. A planned 0.y change of such a word thus changed a result of the 1.0 corpus, and no event allowed the change. The tests of a limit at its default changed their results when the default changed. The gate commit wrote 1.0 into the bad files of a version rule, and these files then became valid. A bad file of a returning name could not hold the fields of the new design.
- Decision: mitigate.
- Mitigation (section 9; plan, sections "The core manifest" and "Phases"): the core corpus holds only core kinds, core fields and test words. The words come from the test vocabulary `test` 1.0, whose file never changes after P1. Each base vocabulary has a corpus of its own, `test/corpus/model/base/<id>/`, under its own 0.y rules until the gate of its phase. A conformance file of a limit with a key names its limit value, and the test sets that value in the configuration. The bad files of a version rule keep their versions at a gate and at the freeze. The index names each reserved entry of a bad file. When the last reserved entry of a bad file comes back, the file moves to the good set. The moved file gets the fields of the new design. The hash of a container vector leaves out each chunk `offset` and covers the decoded bytes.
- Phase: P1 (the corpora), freeze, and the gates of P2 to P6.
- Test: a fixture renames a role of `graph` at 0.y after the freeze, and the core corpus stays green. A fixture raises the default of `maxEmbeds`, and no result changes. The fixture that adds `ragged` with `offsets` passes.
- Status: mitigated in the design and the plan (round 6).
- Round 7: R7-05 extends the rule of the core corpus to the vector files of the named core rules and to the base corpora. R7-15 replaces "never changes after P1": the test vocabulary grows by adds only, in minor versions.

### R6-03 `data` goes to 1.0 before P3 designs its words

- Members: P6-05 (medium), K6-03 (medium), V6-09 (low).
- Evidence: argued. The fit check maps FITS cards, CDF attributes and plot records to `data` words, and 109 of 177 samples used `data` words.
- Failure: `data` went to 1.0 at the P2 gate, but P3 designs the named values of FITS and CDF with `data` words. A fault in a word would then need a major version. P1 shipped no `data` definition, so P1b had to invent the record words, and the base row never counted them.
- Decision: mitigate.
- Mitigation (sections 8 and 9; plan, sections "Phases" and "The core manifest"): P1 ships the seven base vocabularies, with `data` 0.1. `data` 0.1 holds the words for records and named values that the fit check uses. `data` goes to 1.0 at the P3 gate, with `chart` and `unit`. The P3 scope adds the `data` words of FITS cards and CDF attributes.
- Phase: P1, P1b, P3.
- Test: the plan test finds each of the seven base vocabularies in exactly one gate, and `data` in the gate of P3.
- Status: mitigated in the design and the plan (round 6).

### R6-04 The end snapshots, the manifest files and the container vectors

- Members: P6-06 (medium), K6-05 (medium), K6-06 (medium), P6-09 (low), K6-10 (low).
- Evidence: argued. The plan named three snapshots, one line of `SHA256SUMS` for each, and a history job that fails when a line changes.
- Failure: a core change that the pilot needs gave a new end snapshot, but the history job failed on a changed line. A fourth snapshot gave "the end snapshot" two readings. The pilot had one run, with no rule after a core change. The container vectors had two places in the count and no snapshot. The container constants were in a file of the core version only, so a new flag needed a new core version.
- Decision: mitigate.
- Mitigation (plan, sections "Phases", "The core manifest", "Signatures" and "The pilot"): the end snapshots have the names `slice-end-1`, `slice-end-2` and so on. "The end snapshot" is the end snapshot with the highest number, and a new end snapshot adds a line and changes no line. `go.md` names P1, P1b and each end snapshot. After a core change, the lead runs the pilot a second time from a new pre-run commit that the owner signs. Row 4 fires when either run meets a stop condition, and no third run comes. Each container vector is a conformance file of the corpus index. Each container version has a committed file `test/model/manifests/container/<version>.json`. The check order, the padding rule and the pre-count are entries of the manifest. The kill job prints the live count against the last snapshot.
- Phase: plan, P1, P1b, slice, pilot.
- Test: a fixture adds `slice-end-2`, and the history job passes. A fixture changes a committed line, and the job fails. A changed result of a container vector with no link fails the coverage check.
- Status: mitigated in the plan (round 6).
- Round 7: R7-09 adds the file `signatures/pilot-<n>.md` and a test of the second run in the kill job. R7-02 takes the container constants out of the first part. R7-01 gives each snapshot a git tag.
- Round 8: R8-02 takes out the snapshot files and their lines in `SHA256SUMS`. The kill job makes each snapshot at its tag, and only the tag workflow of `main` makes a snapshot tag.
- Round 9: R9-06 defines the bytes of a snapshot as JCS, and R9-09 fixes the order of the tags in `kill.md`.

### R6-05 The control of Q23 does not protect what CI runs, the release tags and the publish credential

- Members: S6-04 (medium), S6-05 (medium), P6-07 (medium), K6-07 (low).
- Evidence: proven. A probe changed a test result of `test/model/` with a change outside the protected paths. No file under `test/model/` changed.
- Failure: `CODEOWNERS` named only some paths, but the checks of CI and the kill job also run other files of the repository. The default of Q23 did not protect the release tags and the publish credential, so write access reached the release. The row of Q23 in section 33 left out two settings of the ruleset that the plan has.
- Decision: mitigate in the text. The control needs acts of the owner on GitHub, so Q23 stays open and blocks P1.
- Conflict: S6-04 proposes a list of protected paths. The lead takes `CODEOWNERS` for the whole repository. Reason: one rule covers each path that CI and the kill job run, also a path that a later change adds.
- Mitigation (plan, section "Signatures"): the answer of Q23 must protect three things. They are each path that CI and the kill job run, the release tags and the publish credential. The new lead default of Q23 has these requirements:
  1. The lead acts through an account of its own, with write access and no admin role.
  2. A ruleset on `main` requires a pull request and the review of a code owner. The ruleset dismisses an approval after a new push.
  3. The ruleset requires the checks of `ci.yml` other than the kill job, on a branch that is up to date. Each required check must come from the GitHub Actions app. The ruleset forbids a force push and a delete.
  4. The owner account is the one bypass actor, so the owner can merge a pull request of its own.
  5. `CODEOWNERS` names the owner account for each path of the repository.
  6. A tag ruleset lets only the owner account create, move or delete a release tag `v*`.
  7. The publish credential lives in a protected environment with the owner as the required reviewer, for `v*` tags only. Trusted publishing with no stored token meets the requirement too.
- Phase: plan, before P1.
- Test: a pull request of the lead account that changes any file cannot merge with no review of the owner. A tag `v*` from the lead account fails.
- Status: mitigated in the plan (round 6). The control waits for the answer of the owner to Q23.
- Round 7: R7-11 replaces items 4 and 7. The bypass mode is "for pull requests only", and trusted publishing needs the protected environment. The answer also protects the releases, the integrations and the snapshot tags.
- Round 8: R8-04 and R8-02 add squash merges and the tag workflow of the snapshots to the answer of Q23. R8-11 adds the limits of write access, with the fork model as an option.
- Round 9: R9-09 runs the tag workflow in a protected environment with the owner as the required reviewer. R9-03 adds the rule on `[skip ci]` to the answer of Q23.

### R6-06 The freeze rule: "read" and the keep-list

- Members: P6-08 (medium), K6-09 (low), V6-07 (low).
- Evidence: argued. Each slice part that writes a model runs the model writer, which accesses each field to write it.
- Failure: "a writer" in the definition of a read included the model writer. Under that reading, each entry that a producer writes is read, and the freeze reserves nothing. The keep-list held "the header fields with each of their fields", which had three readings, because the header holds `root`. The keep-list kept the record column fields `byteOffset` and `byteStride`, which no producer writes before P6.
- Decision: mitigate.
- Conflict: V6-07 proposes to reserve the record column fields and the references of a `string` array. The lead reserves `byteOffset` and `byteStride`, and keeps `offsets` and `bytes`. Reason: the data type `string` stays in 1.0, so its chunk form stays too.
- Mitigation (section 9; plan gate "Freeze test"): a read is an access to a field after the parse. A lowering, a view or a writer makes the access. A writer of `model` or `scng` is not a read. The keep-list names each kept field by name, in four groups, and never expands `root`. `byteOffset` and `byteStride` leave the keep-list, and P6 designs them with glTF.
- Phase: slice, freeze.
- Test: a fixture of the freeze commit with no producer of `byteOffset` reserves the field. A slice with a model writer and no other read of `end.path` reserves `end.path`.
- Status: mitigated in the design and the plan (round 6).
- Round 7: R7-16 names each field of group 2 of the keep-list.

### R6-07 The `md` writer, the URLs and the warning text against the engine rules of release 1.3.1

- Members: K6-02 (medium), S6-01 (medium), V6-05 (medium), V6-10 (low).
- Evidence: proven. A probe rendered the `md` output of the rules of round 5 with a CommonMark reader and a GFM reader. Some text forms made an element or a link. This register gives no attack text. The engine design of release 1.3.1 gives other rules for the text of a warning and for Markdown output.
- Failure: release 1.3.1 put a rule for the text of a warning and a list for Markdown output into the engine design. The record gave other numbers and other lists, against its own rule of one source. The `md` rules left open some places where a reader makes a link or an element. The pages of `html` had no model route, and the `md` writer had no asset form. An engine page loads pinned files, against "a URL only from a `url` value".
- Decision: mitigate. V6-10 needs the design of the engine pages of the model, so V6-10 is open for P5.
- Mitigation (sections 11, 16 and 17; plan gate "No network and no script"): the engine design is the one source. Its function `linkUrlAllowed` and its list "HTML to Markdown" decide the URL forms and the escapes of the `md` writer. The record copies no list. The rules cover each place where a CommonMark or GFM reader can make a link or an element. When the list has no safe rule for a place, the P4 design commit changes the list first. The escapes and the cut of an engine text follow the section "The text of a warning" of the engine design. The record keeps only the double quotes and the `\` before `"` and `\`. The `md` writer writes an opaque SVG image through `sanitizeSvg`, and a checked raster image, as an asset file. The pairs of `html` to `png`, `webp`, `jpeg` and `pdf` stay native routes. The pinned files of an engine page are resources of the engine, not URLs of a document.
- Phase: P1 (rules), security gates (gate), P4 (the list), P5 (V6-10).
- Test: the hostile model holds one case for each place of the list, and the gate renders the `md` output with GFM on. The output holds no link outside the `url` list and no raw HTML. A warning text of the model equals the text of `returnedWarning` for the same value.
- Status: mitigated in the design and the plan (round 6). V6-10, the rule for the text that an engine page gives to a library that reads markup, is open for P5.
- Round 7: R7-06 replaces "the model applies the function to each text" and the test of the warning text. `returnedWarning` runs once, `imageUrlAllowed` decides an image, and the place list holds more places.

### R6-08 The content of placed copies

- Members: S6-02 (medium), I6-12 (low), V6-06 (low).
- Evidence: proven. A model with one `byUse` label of 2,048 characters and 500,000 placed copies passed each counter, and a direct DOT writer then failed on Node. A DXF file of 409 bytes renders natively, but the model counted 12,000,000 content bytes.
- Failure: the content of a placed copy left out the resolved `byUse` values, the `url` and `unitText` values and the ids that the expansion makes. A long text thus reached the stage once for each copy, with no count. The DXF stage counts its copies with its own limit, but the model counted the content of each copy against `maxSourceBytes`. A small DXF file that renders natively thus failed on the model route.
- Decision: mitigate.
- Mitigation (section 17): a writer that flattens the uses can target a stage with no expansion limit. The writer then counts the content of each placed copy again before it expands. The content of a copy is each text that the copy holds after the expansion. The texts are each key, free text value, resolved `byUse` value, `url` and `unitText` value, and each id made. A target stage with an expansion limit of its own, such as the DXF stage, uses that limit for its copies.
- Phase: P1 (rules), P5 (the model input).
- Test: the model with 500,000 copies of a long `byUse` label gives `E_LIMIT` before the expansion. The DXF file of 409 bytes renders on the model route.
- Status: mitigated in the design (round 6).
- Round 7: R7-10 replaces the exemption of a stage with an expansion limit. The stage limit replaces the count only when it counts the bytes of the copied text.
- Round 8: R8-07 counts each JSON string of a copy, with the `data` values and the open slots.
- Round 9: R9-08 replaces the count of each JSON string with the JCS bytes of a copy, numbers included. The decoded bytes of its chunks count too.

### R6-09 Chunk references in content that the reader does not interpret, and the counted copies

- Members: S6-03 (medium), I6-10 (low), I6-11 (low).
- Evidence: proven. A big-endian chunk with a codec summed 302 MiB under one reading and 602 MiB under the other. On Bun, a decoded string of 12 characters took 94 bytes, against the charge of 32 bytes.
- Failure: the design did not say how a reader finds a chunk reference in opaque data, in an unknown field or in a dropped level. Under one reading, a container whose only array sits in such a place gave `E_INPUT`, because some bytes were in no chunk. "Each counted copy" had two readings for a chunk that needs an inflate and a swap, or an alignment copy and a swap. The charge for each string came from the empty string, the cheapest case.
- Decision: mitigate.
- Mitigation (section 15): a reader finds each chunk reference by its JSON form alone, in each place of the text. The reader checks and counts each such chunk. Each vocabulary reserves the keys of the form. Only a chunk that the dropped subtree of an embed with source text names gives `E_INPUT`. A chunk makes at most one counted copy: the reader swaps the inflate output in place, and an alignment copy is the swapped copy. A chunked `string` array counts 96 bytes for each value, and the P1 benchmark confirms the charge.
- Phase: P1.
- Test: a container whose only chunk is in an unknown optional element reads. The deflate chunk of 300 MiB gives one result on each build. The P1 benchmark measures the strings on Node and on Bun.
- Status: mitigated in the design (round 6).
- Round 7: R7-08 replaces "checks and counts each such chunk" for a place that the reader does not interpret. The reader skips the decode and the checksum there.
- Round 8: R8-15 replaces the count of `decodedLength` in a place that the reader does not interpret. R8-06 gives such a chunk its digest input, and R8-08 never draws an element inside an opaque subtree.

### R6-10 Lowered levels: unknown vocabularies, options, chains, the stamped digest and loss records

- Members: V6-02 (medium), I6-04 (medium), V6-04 (medium), I6-03 (medium), I6-06 (medium), I6-08 (medium).
- Evidence: proven. A script stamped a digest after a lowering, and the read-back of the written model gave another digest, so the level was stale. A drawing lowered from a stored layout stayed current after a change of the layout option. A sketch of a map with one edited property drew another projection than its record.
- Failure: an optional vocabulary that only a lowered level uses became opaque data. The cache rule thus did not fire, and the writer drew the level with parts left out. The options of a lowering had two records, and a new lowering after an edit went back to the defaults. A level lowered from a lowered level ignored the options of that level. The digest input held ids and empty maps that the writer leaves out. No rule said what happens to the loss records of a replaced level.
- Decision: mitigate.
- Conflict: V6-04 proposes a marker with the version of its rule for a default that depends on the content. The lead writes the marker `{"default": true}` with no version. Reason: with an equal digest, the content is the same, so the default resolves to the same value.
- Mitigation (sections 9, 10, 13, 14 and 16; plan, "Release and semver"): the cache rule drops a lowered level with an unknown vocabulary. An optional vocabulary is no exception. An option of a lowering has one record: the field `options` of its level entry, else the request part. The record applies to a view and to a new lowering when the caller gives no option of the set. A recorded value passes the option check first. A level lowered from a lowered level L has L as its digest input. The digest input has the form that the model writer writes, and the engine makes each id before the digest. A loss record of the stage `lower` names its level, and the writer drops the records of a replaced level. A vocabulary that only lowered levels name does not make a document experimental.
- Phase: P1 (rules), P2 (the option sets), P6 (the drawing levels).
- Test: the round-trip vector gives an equal digest after a native read, a lowering, a write and a read. A drawing of a stored layout is stale after a change of the layout option. A level with an unknown optional vocabulary drops with `core:staleLevel`.
- Status: mitigated in the design and the plan (round 6).
- Round 7: R7-07 replaces the writer form for unknown fields, and a `from` link no longer decides the ids of the digest input. A level entry names its input level. R7-14 applies the record to each option set apart.
- Round 8: R8-06 replaces the id rule of the digest input with a closed list of fields. R8-09 limits `input` to an entry with a lower index.
- Round 9: R9-07 takes out the `since` clause, and each array form enters by the array rule. R9-13 places the levels of a chain and fills the defaults of an option comparison.

### R6-11 Ids that the engine makes on a model input

- Members: I6-07 (medium), S6-06 (low).
- Evidence: proven. A script with the written ids `a` and `a~1` gave a new element the id `a~1`, a duplicate. A written id of the form `h:` equaled the hash of a path form that the engine made.
- Failure: the engine did not compare a suffixed id again, and it compared the path form before rule 6. A written id with `~` or `h:` thus could equal an id that the engine made. The text had no rule for a parent with no id and for a copy in a level. The place of a new level after a drop had no rule either.
- Decision: mitigate.
- Mitigation (sections 3 and 10): the candidate is the path form. Over 1,024 characters, the candidate is the form of rule 6. The engine compares the candidate with each id of the scope, written ids with `~` or `h:` included. On a match, the engine adds `~` and a number and compares the result again, until the id is free. A parent with no id gives its function id to the path of its child and gets no written id. A copy in a level gets the path form under the final id of its use. A new level goes to the index of the stale or dropped entry.
- Phase: P1.
- Test: the vector file of the id function holds the five new cases of section 3.
- Status: mitigated in the design (round 6).
- Round 7: R7-16 gives the suffix rule to the function id of a parent with no id. A copy of an expansion in a level is the exception of rule 5.

### R6-12 The rank and the element count against FITS and CDF

- Members: V6-01 (medium).
- Evidence: proven. The `fits` reader accepted 33, 40 and 999 axes. A CDF variable with 2^31 − 2 virtual records read as 12,884,901,882 elements with no warning.
- Failure: the core rules limit the rank to 32 and the element count to 2^31 − 1, also with no values. The `json` pairs of `fits` and `cdf` accept such data today, so the views of P3 could not hold it.
- Decision: mitigate.
- Conflict: V6-01 proposes to apply the two rules only to an array with values. The lead keeps the two rules for each array. Reason: the rules bound the work of each stage that reads a shape, also with no values (R1-05).
- Mitigation (sections 7 and 17; plan, P3 scope): a FITS or CDF array can break the rank rule or the element rule. The reader then writes its axes only, with a loss record. P3 states the form of the axes, and the `fits` and `cdf` views read it.
- Phase: P3.
- Test: a FITS file with 40 axes gives a model with the axes and one loss record. The CDF file with 2^31 − 2 virtual records does the same.
- Status: mitigated in the design and the plan (round 6). P3 states the form of the axes.
- Round 7: R7-16 gives the axes-only form to an axis over `maxArrayDim` too. The values of FITS binary tables come in P3.
- Round 8: R8-10 gives the element bound the key `maxArrayElements`, with a range up to 2^53 − 1.
- Round 9: R9-12 computes the product of a shape with `BigInt` and corrects the reason text of the bound on Bun.

### R6-13 The cycle check of `inherits`

- Members: S6-07 (low), I6-09 (low).
- Evidence: proven. A nested definition that specializes its owner gave `E_INPUT` on one build and was valid on the other.
- Failure: "the validator checks them with the search of the use graph" had two readings. In one reading, the `inherits` edges join the use graph. In the other, a separate search runs over the `inherits` edges alone.
- Decision: mitigate.
- Mitigation (sections 4 and 8): a separate iterative search over the `inherits` edges alone checks the cycles. The instance count follows only the use edges. The definition of an `inherits` relation names the role of its specific end.
- Phase: P1 (rule), P2 (SysML).
- Test: the nested definition that specializes its owner is valid on two builds. A cycle of two `inherits` edges gives `E_INPUT`.
- Status: mitigated in the design (round 6).

### R6-14 Unit codes in a tick and in `units`

- Members: I6-13 (low), V6-08 (low).
- Evidence: argued.
- Failure: row 7 kept an unknown unit code as `unitText`, but a `tick` and the `units` of a part axis have no `unitText` form. An older engine also wrote back a newer code as `unitText`, and the code never came back.
- Decision: mitigate.
- Mitigation (sections 6 and 9): `unitText` applies only to the unit of a value or of an array. An unknown code in a `tick` or in `units` gives `E_UNSUPPORTED`, as row 8 does. A reader turns a `unitText` that equals a code of its table back into that code, with no loss record.
- Phase: P1 (rule), P3 (the time axes).
- Test: a document with a higher minor version of `unit` and an unknown tick unit gives `E_UNSUPPORTED`. A `unitText` equal to a known code reads as the code.
- Status: mitigated in the design (round 6).

### R6-15 Digest residues

- Members: S6-08 (low), I6-14 (low).
- Evidence: proven. A float copy of a NaN with a payload gave other bytes on Node and on Bun.
- Failure: the canonical name joined the vocabulary id and the local name with `:`, and both can hold `:`. The form of the `mask` key and of the key of a `string` array was open. A masked place of a `string` array had no rule. A `bool` byte other than 0 or 1 and a tail bit of 1 in a mask had no rule. A writer could copy values through a float element.
- Decision: mitigate.
- Mitigation (sections 10 and 15): each namespaced name enters the digest as the pair of the vocabulary id and the local name. Each hash key holds `sha256:` and 64 lower-case hexadecimal digits. A masked place of a `string` array is the empty string. Another `bool` byte and a mask tail bit of 1 give `E_INPUT`. A writer copies stored values as bytes.
- Phase: P1.
- Test: the vector file of the digest holds a case for each rule. Two bad container vectors hold a `bool` byte of 2 and a mask tail bit of 1.
- Status: mitigated in the design (round 6).

### R6-16 Plan residues: the size row and smaller texts

- Members: P6-12 (low), K6-12 (low).
- Evidence: argued (code-cited). `src/config.ts` gives `maxChemChars` and `maxMathChars` a range up to `Number.MAX_SAFE_INTEGER`.
- Failure: a type with a cap of a keyed limit did not count, but a caller can raise the cap. The three types that round 5 measured over 16 were all capped, so the row could not see a known case. The size row had no least count of measured types, and `dot` measured with no positions. The reason for the removal of the signed tag was wrong, and the text of the arms counted documents in two ways.
- Decision: mitigate. The numbers stay lead defaults until the owner signs them (Q15).
- Mitigation (plan, sections "Signatures", "The pilot" and "The kill criterion"): a type can have a cap from a limit with a key. Such a type measures at the value of the key that `kill.md` states, and counts. `kill.md` states the least count of measured types, and the size test fails under it. `dot` measures again at the end snapshot with positions. The size test computes each state again. The signed tag goes because a check in CI runs under the control of the same account. `kill.md` also states the units that the lead expects from each part of the slice.
- Phase: plan, P1b.
- Test: the size test fails on a state that differs from `kill.md`, and under the least count.
- Status: mitigated in the plan (round 6).
- Round 8: R8-14 states the numbers of two runs with the same prompts. R8-15 makes `kill.md` state the units that the lead expects from the security gates.

### R6-17 Text drift: release 1.3.0 is never published

- Members: P6-13 (low), K6-11 (low).
- Evidence: proven. The release branch holds the commit of release 1.3.1. Its change log says that the npm registry and the GitHub releases have no version 1.3.0.
- Failure: the plan, the design record and the register said that the publish of release 1.3.0 waits for the tag of the owner. Release 1.3.0 is never published, and release 1.3.1 ships in its place.
- Decision: mitigate.
- Mitigation (register, design record and plan): the current-state places say that release 1.3.0 is never published. Release 1.3.1 (PR #293) ships the experimental label in its place. Sections 28 and 32 keep the old fact as history, with a note. Item N15 measures the cost of the sanitiser again after release 1.3.1.
- Phase: register, design record, plan.
- Test: the docs tests of N0.
- Status: mitigated in the register, the design record and the plan (round 6).

## 39. Items about the current code after round 6

These items exist today, with or without the model. They continue the tables of sections 3, 11, 18, 25 and 32. Round 6 changes no status.

| Item | Source | Problem | Action | Status |
|---|---|---|---|---|
| N15 | S3-12, S3-04, S4-07 | The sanitiser has no linear run time, no element limit and no bound on SVG `use`. The image check does not apply inside SVG content. | As in section 18. Release 1.3.1 changes the sanitiser, so the item measures the cost again after that release. | Open, issue to come. Before the security gates. The plan has a row. |
| N16 | I3-06 | The `Math` functions give another last digit on Node and on Bun for some inputs. | As in section 18. | Open, issue to come. Before P2. The plan has a row. |
| N19 | Implementer, no finding ID | `dot` to `json` drops each attribute whose name starts with `_`, with no warning. | Give a warning or a loss record for each such attribute. | Open, issue #281. Before the risky slice. |

Issue #283 is closed, and PR #291 marks `json` and `./schemas/*` as experimental. Release 1.3.0 is never published. The owner chose to publish release 1.3.1 in its place, with the same label in its change log. PR #293 of release 1.3.1 was open during round 6. Sections 28 and 32 keep the old fact as history.

A current-code item went to a private note for the maintainer.

## 40. Owner questions of round 6

The design record and the plan use each lead default now. The owner can change each default at the review. Round 6 changes three defaults of round 5 and adds no question. Q15, Q16, Q22 and Q23 block P1.

| Q | Question | Themes | Lead default |
|---|---|---|---|
| Q15 | The numbers of the kill criterion, signed before P1 in `signatures/kill.md`. | R2-25, R3-13, R4-01, R4-17, R4-18, R5-01, R5-02, R5-13, R5-14, R6-01, R6-04, R6-16 | Breaks of the core for P1b: over 5 units, from the P1 snapshot to the P1b snapshot. Breaks of the core for the slice: over 3 units, from the P1b snapshot to the end snapshot of the slice. Breaks of the base vocabularies: over 10 units, from the P1 snapshot to the end snapshot. The count reads the manifest diff and the changed vector files. The coverage check links each changed result to a unit or to a planned event. The end snapshot is the end snapshot of the slice with the highest number. The pilot: one stage of 50 prompts to both hosts, with a stop under 70 of 100 or at one host under 32 of 50. After a core change, a second run comes, and row 4 fires when either run meets a stop. The size: more than 3 measured types with a ratio over 16. A type with a cap of a keyed limit measures at the value that `kill.md` states. `kill.md` also states the least count of measured types. Round 7 replaces this default (section 47). |
| Q16 | The risky slice, and the reserved names of the freeze. | R2-27, R3-10, R3-14, R4-02, R4-03, R5-03, R5-11, R6-03, R6-06 | Six parts, with `blocks.dxf` and `core:use` as part 6. An entry of the freeze rule is a core kind or a core field, keyed by its owner. An entry is used when a slice producer writes it and a lowering, a view or a writer reads it. A writer of `model` or `scng` is not a read. The keep-list of section 9 names each kept field, and `byteOffset` and `byteStride` are not in it. P1 ships `data` 0.1. `graph` goes to 1.0 at the P2 gate, `chart`, `data` and `unit` at P3, `doc` at P4, and `draw` and `geom` at P6. |
| Q23 | Which control proves a signature, while the lead acts on GitHub with the account of the owner? | R4-19, R5-10, R6-05 | No control protects a signature, the kill test or `ci.yml` while one account acts for both roles. The answer must protect each path that CI and the kill job run, the release tags and the publish credential. The lead acts through an account of its own, with write access and no admin role. Before `kill.md` merges, the owner creates a ruleset on `main`. The ruleset requires a pull request and the review of a code owner, and dismisses an approval after a new push. The ruleset requires the checks of `ci.yml` other than the kill job, from the GitHub Actions app, on an up-to-date branch. The ruleset forbids a force push and a delete, and the owner account is the one bypass actor. `CODEOWNERS` names the owner for each path of the repository. A tag ruleset lets only the owner create, move or delete a tag `v*`. The publish credential lives in a protected environment with the owner as the required reviewer, or trusted publishing with no stored token replaces it. Round 7 replaces this default (section 47). |

Q22 keeps its default of round 4. Each act of the owner is a signature file, and the control of Q23 proves each file. The lead never merges such a pull request.

## 41. Completeness check of round 6: ID to theme

58 IDs, each in exactly one theme.

| ID | Theme | ID | Theme | ID | Theme | ID | Theme | ID | Theme |
|---|---|---|---|---|---|---|---|---|---|
| I6-01 | R6-01 | K6-01 | R6-01 | S6-01 | R6-07 | P6-01 | R6-01 | V6-01 | R6-12 |
| I6-02 | R6-02 | K6-02 | R6-07 | S6-02 | R6-08 | P6-02 | R6-01 | V6-02 | R6-10 |
| I6-03 | R6-10 | K6-03 | R6-03 | S6-03 | R6-09 | P6-03 | R6-02 | V6-03 | R6-02 |
| I6-04 | R6-10 | K6-04 | R6-01 | S6-04 | R6-05 | P6-04 | R6-02 | V6-04 | R6-10 |
| I6-05 | R6-01 | K6-05 | R6-04 | S6-05 | R6-05 | P6-05 | R6-03 | V6-05 | R6-07 |
| I6-06 | R6-10 | K6-06 | R6-04 | S6-06 | R6-11 | P6-06 | R6-04 | V6-06 | R6-08 |
| I6-07 | R6-11 | K6-07 | R6-05 | S6-07 | R6-13 | P6-07 | R6-05 | V6-07 | R6-06 |
| I6-08 | R6-10 | K6-08 | R6-01 | S6-08 | R6-15 | P6-08 | R6-06 | V6-08 | R6-14 |
| I6-09 | R6-13 | K6-09 | R6-06 |  |  | P6-09 | R6-04 | V6-09 | R6-03 |
| I6-10 | R6-09 | K6-10 | R6-04 |  |  | P6-10 | R6-01 | V6-10 | R6-07 |
| I6-11 | R6-09 | K6-11 | R6-17 |  |  | P6-11 | R6-02 |  |  |
| I6-12 | R6-08 | K6-12 | R6-16 |  |  | P6-12 | R6-16 |  |  |
| I6-13 | R6-14 |  |  |  |  | P6-13 | R6-17 |  |  |
| I6-14 | R6-15 |  |  |  |  |  |  |  |  |
| I6-15 | R6-02 |  |  |  |  |  |  |  |  |

Counts by reviewer: I6 15, K6 12, S6 8, P6 13, V6 10. Total 58. Counts by severity: critical 0, high 2, medium 30, low 26.

Each finding has one of two dispositions. "Mitigated" names the section of the design record or the plan with the rule. "Open" names the phase or the owner question that must close the finding.

| ID | Severity | Theme | Disposition |
|---|---|---|---|
| P6-01 | high | R6-01 | Mitigated: section 9; plan, "The core manifest" |
| P6-02 | medium | R6-01 | Mitigated: section 9; plan, "The core manifest" |
| P6-03 | medium | R6-02 | Mitigated: section 9; plan, "The core manifest" |
| P6-04 | medium | R6-02 | Mitigated: plan, "The core manifest" |
| P6-05 | medium | R6-03 | Mitigated: sections 8 and 9; plan, "Phases" |
| P6-06 | medium | R6-04 | Mitigated: plan, "Phases", "The core manifest" and "The pilot" |
| P6-07 | medium | R6-05 | Open: owner question Q23, before P1. The plan, "Signatures", states the requirements of the answer |
| P6-08 | medium | R6-06 | Mitigated: section 9 |
| P6-09 | low | R6-04 | Mitigated: plan gate "Container vectors"; plan, "The core manifest" |
| P6-10 | low | R6-01 | Mitigated: plan, "The core manifest" |
| P6-11 | low | R6-02 | Mitigated: section 9; plan, "The core manifest" |
| P6-12 | low | R6-16 | Mitigated: plan, "The kill criterion"; the owner signs the numbers (Q15) |
| P6-13 | low | R6-17 | Mitigated: section 16; plan, "Current code and plan tests" and "Release and semver"; register, sections 35 and 39 |
| K6-01 | medium | R6-01 | Mitigated: section 9; plan, "The core manifest" and gate "Deep documents" |
| K6-02 | medium | R6-07 | Mitigated: sections 11 and 17 |
| K6-03 | medium | R6-03 | Mitigated: sections 8 and 9; plan, "Phases" |
| K6-04 | medium | R6-01 | Mitigated: section 9; plan, "The core manifest" |
| K6-05 | medium | R6-04 | Mitigated: plan, "Phases", "The core manifest" and "Signatures" |
| K6-06 | medium | R6-04 | Mitigated: plan gate "Container vectors"; plan, "The core manifest" |
| K6-07 | low | R6-05 | Mitigated: register, section 40; plan, "Signatures". The control waits for Q23 |
| K6-08 | low | R6-01 | Mitigated: plan, "The core manifest" |
| K6-09 | low | R6-06 | Mitigated: section 9 |
| K6-10 | low | R6-04 | Mitigated: plan, "The core manifest" |
| K6-11 | low | R6-17 | Mitigated: section 16; plan, "Current code and plan tests" and "Release and semver"; register, sections 35 and 39 |
| K6-12 | low | R6-16 | Mitigated: plan, "Signatures" and "The pilot" |
| S6-01 | medium | R6-07 | Mitigated: section 11; plan gate "No network and no script" |
| S6-02 | medium | R6-08 | Mitigated: section 17 |
| S6-03 | medium | R6-09 | Mitigated: section 15 |
| S6-04 | medium | R6-05 | Open: owner question Q23, before P1. The plan, "Signatures", states the requirements of the answer |
| S6-05 | medium | R6-05 | Open: owner question Q23, before P1. The plan, "Signatures", states the requirements of the answer |
| S6-06 | low | R6-11 | Mitigated: section 3 |
| S6-07 | low | R6-13 | Mitigated: section 4 |
| S6-08 | low | R6-15 | Mitigated: section 10 |
| I6-01 | high | R6-01 | Mitigated: section 9; plan, "The core manifest" |
| I6-02 | medium | R6-02 | Mitigated: section 9; plan, "The core manifest" |
| I6-03 | medium | R6-10 | Mitigated: section 10 |
| I6-04 | medium | R6-10 | Mitigated: sections 9 and 10 |
| I6-05 | medium | R6-01 | Mitigated: section 9; plan, "The core manifest" |
| I6-06 | medium | R6-10 | Mitigated: section 10 |
| I6-07 | medium | R6-11 | Mitigated: sections 3 and 10 |
| I6-08 | medium | R6-10 | Mitigated: sections 10 and 14 |
| I6-09 | low | R6-13 | Mitigated: sections 4 and 8 |
| I6-10 | low | R6-09 | Mitigated: section 15 |
| I6-11 | low | R6-09 | Mitigated: sections 15 and 17; the P1 benchmark confirms the charge |
| I6-12 | low | R6-08 | Mitigated: section 17 |
| I6-13 | low | R6-14 | Mitigated: sections 6 and 9 |
| I6-14 | low | R6-15 | Mitigated: sections 10 and 15 |
| I6-15 | low | R6-02 | Mitigated: section 9; plan, "The core manifest" |
| V6-01 | medium | R6-12 | Mitigated: sections 7 and 17; plan, "Phases" (P3 scope). P3 states the form of the axes |
| V6-02 | medium | R6-10 | Mitigated: section 9 |
| V6-03 | medium | R6-02 | Mitigated: section 9; plan, "The core manifest" |
| V6-04 | medium | R6-10 | Mitigated: sections 10, 13 and 16 |
| V6-05 | medium | R6-07 | Mitigated: sections 11 and 16 |
| V6-06 | low | R6-08 | Mitigated: section 17 |
| V6-07 | low | R6-06 | Mitigated: section 9; plan gate "Freeze test" |
| V6-08 | low | R6-14 | Mitigated: section 6 |
| V6-09 | low | R6-03 | Mitigated: section 8; plan, "Phases" |
| V6-10 | low | R6-07 | Open: P5 states the rule for the text that an engine page gives to a library that reads markup. Section 11 records the pinned files of the engine |

## Part 7: round 7

## 42. Method of round 7

Five adversaries attacked the design record and the plan of round 6 in parallel. Each adversary had the brief of round 6, with the text of round 6 as its target. Each adversary could not edit the repository. Some adversaries ran proof scripts against Node 22, Bun and the engine.

| Adversary | Prefix | Role | Findings | Critical | High | Medium | Low |
|---|---|---|---|---|---|---|---|
| Plan and gates | P7 | Checks that each gate and each number of the plan can be measured. | 6 | 0 | 1 | 3 | 2 |
| Consistency | K7 | Reads the design line by line for contradictions and two readings. | 14 | 0 | 0 | 8 | 6 |
| Security | S7 | Attacks the design as a hostile input, with proof scripts. | 10 | 0 | 0 | 5 | 5 |
| Implementer | I7 | Builds the core algorithms from the design text alone, on Node and on Bun. | 13 | 0 | 0 | 7 | 6 |
| Coverage and future | V7 | Writes real documents in the new form and tests later formats. | 9 | 0 | 0 | 5 | 4 |
| **Total** | | | **52** | **0** | **1** | **28** | **23** |

The lead merged the 52 findings into 16 themes, R7-01 to R7-16. The rules of section 0 apply. Round 7 had 1 high finding, so the review continues with round 8 (owner decision Q13). Round 8 attacks the text of round 7.

The high finding P7-01 and three other findings have one root problem. The change records exist for each pull request, but the check of a kill row compared them with the diff of two snapshots. A revert inside a row thus failed that check for good, or lowered the count. Rounds 4 to 7 each found a high problem in the break count, so the lead changed the mechanism of a row, not one case. Theme R7-01 gives the new rule and its worked examples. Themes R7-02, R7-03 and R7-04 close the residues of the count.

The lead checked these facts:

- The branch is rebased on `main` at commit b617b07. `main` did not move during round 7.
- Release 1.3.0 is never published. Release 1.3.1 replaces it. The pull request of release 1.3.1, PR #293, is still open, and its scope grew during round 7. The latest release on GitHub is `v1.2.2`.
- The engine design of release 1.3.1 has the section "The text of a warning" and the list "HTML to Markdown". The code of the release has the functions `returnedWarning`, `linkUrlAllowed` and `imageUrlAllowed`. The engine design does not name `imageUrlAllowed`. `main` holds these sections and functions only after PR #293 merges (R7-06).

## 43. Earlier themes after round 7

Each earlier theme gets the most pessimistic verdict of the round-7 reviewers that checked it. The column "Reviewers" names the verdict of each reviewer. The column "Closed by" names the round-7 themes that close the rest. Some earlier themes had no round-7 reviewer. Such a theme keeps its verdict of round 6, or becomes closed when each round-6 theme that closed its rest is closed now.

A reviewer can give the verdict "open, as recorded" to a part that the register already gives to a later phase. The theme then stays partly closed, and the column "Closed by" names the phase. Finding K7-09 shows a gap in the migration test of R5-15, and finding K7-07 shows a conflict with the rejected merge of R3-25. These two themes thus become partly closed with no round-7 reviewer.

Round 7 also fixes residues of round-6 themes that no new finding holds. The register tests of R2-01, R3-06, R3-08 and R3-09 named a fixed version 1.1 (K6-01). Group 2 of the keep-list named some fields with no list (K6-09). The first part of the manifest held the container constants (K6-10). The mitigation of R5-10 still said "no bypass actor". Each such theme now has a line "Round 7".

### Round-1 themes after round 7

| Theme | Verdict after round 7 | Reviewers | Closed by |
|---|---|---|---|
| R1-01 | partly closed | consistency partly closed (low): the tests of R2-01 name a fixed version | R7-15 |
| R1-02 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R1-03 | partly closed | security partly closed | R7-10 |
| R1-04 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R1-05 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R1-06 | partly closed | security partly closed | R7-06 |
| R1-07 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R1-08 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R1-09 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R1-10 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R1-11 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R1-12 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R1-13 | closed | security closed for the ids; implementer closed, with a low residue | none needed; R7-16 covers the residue |
| R1-14 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R1-15 | partly closed | no round-7 reviewer; R6-10 is partly closed | R7-07, R7-14, R7-16 |
| R1-16 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R1-17 | closed | no round-7 reviewer; closed after round 6 | none needed; issue #281 stays open (item N19) |
| R1-18 | closed | no round-7 reviewer; closed after round 6 | none needed; embedded definitions stay deferred |
| R1-19 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R1-20 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R1-21 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R1-22 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R1-23 | partly closed | implementer partly closed, as recorded | R7-08; I4-05 stays open for the P1 design commit |
| R1-24 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R1-25 | partly closed | no round-7 reviewer; R6-16 is partly closed | Q15; R7-15 completes the default |
| R1-26 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R1-27 | closed | coverage-future closed, with a residue | none needed; the accepted risk stays; R7-08 covers the residue |
| R1-28 | closed | consistency closed | none needed |
| R1-29 | closed | consistency closed for its area | none needed; R7-16 covers the residues of the gates |
| R1-30 | partly closed | plan-gates partly closed | R7-01, R7-02, R7-03, R7-04 |
| R1-31 | partly closed | no round-7 reviewer; R6-01 and R6-04 are partly closed | R7-01, R7-09 |
| R1-32 | closed | no round-7 reviewer; closed after round 6 | none needed |

Totals: 0 open, 8 partly closed and 24 closed.

### Round-2 themes after round 7

| Theme | Verdict after round 7 | Reviewers | Closed by |
|---|---|---|---|
| R2-01 | partly closed | consistency partly closed (low): its test names a fixed version; implementer closed for the reader table | R7-15 |
| R2-02 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-03 | closed | implementer closed, with a low residue | none needed; R7-16 covers the residue |
| R2-04 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-05 | partly closed | security partly closed | R7-10 |
| R2-06 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-07 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-08 | partly closed | security partly closed | R7-06 |
| R2-09 | partly closed | security partly closed | R7-06 |
| R2-10 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-11 | partly closed | implementer partly closed | R7-07 |
| R2-12 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-13 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-14 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-15 | partly closed | consistency partly closed | R7-06 |
| R2-16 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-17 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-18 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-19 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-20 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-21 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-22 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-23 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-24 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-25 | partly closed | implementer partly closed | R7-01, R7-02, R7-03, R7-04 |
| R2-26 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-27 | closed | consistency closed for its area | none needed; R7-16 covers the keep-list residue of R6-06 |
| R2-28 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-29 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-30 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-31 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-32 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-33 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-34 | closed | consistency closed | none needed |
| R2-35 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R2-36 | closed | no round-7 reviewer; closed after round 6 | none needed; R7-16 adds a rule for `data` to the parallel phases |

Totals: 0 open, 7 partly closed and 29 closed.

### Round-3 themes after round 7

| Theme | Verdict after round 7 | Reviewers | Closed by |
|---|---|---|---|
| R3-01 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-02 | partly closed | no round-7 reviewer; R6-08 is partly closed | R7-10 |
| R3-03 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-04 | closed | implementer closed, with a low residue | none needed; R7-16 covers the residue |
| R3-05 | partly closed | implementer partly closed, as recorded | R7-08; I4-05 stays open for the P1 design commit |
| R3-06 | partly closed | consistency: its tests name a fixed version | R7-15 |
| R3-07 | partly closed | no round-7 reviewer; R6-02 is partly closed | R7-05, R7-15 |
| R3-08 | partly closed | consistency: its test names a fixed version | R7-15 |
| R3-09 | partly closed | coverage-future closed, with a residue; consistency: its test names a fixed version | R7-08, R7-15 |
| R3-10 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-11 | partly closed | implementer partly closed | R7-07 |
| R3-12 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-13 | partly closed | plan-gates partly closed; consistency closed | R7-01, R7-02, R7-03, R7-04 |
| R3-14 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-15 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-16 | partly closed | security: open in the code, as recorded | item N15 |
| R3-17 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-18 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-19 | partly closed | security partly closed | R7-10 |
| R3-20 | partly closed | consistency partly closed | R7-06 |
| R3-21 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-22 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-23 | closed | implementer closed | none needed |
| R3-24 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-25 | partly closed | no round-7 reviewer; K7-07 shows a conflict with its rejected merge | R7-14 |
| R3-26 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-27 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-28 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-29 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-30 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-31 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-32 | partly closed | no round-7 reviewer; R6-04 and R6-05 are partly closed | R7-01, R7-09, R7-11 |
| R3-33 | closed | no round-7 reviewer; closed after round 6 | none needed; R7-01 replaces the count of a row |
| R3-34 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R3-35 | closed | no round-7 reviewer; R6-17 is closed | none needed |

Totals: 0 open, 13 partly closed and 22 closed.

### Round-4 themes after round 7

| Theme | Verdict after round 7 | Reviewers | Closed by |
|---|---|---|---|
| R4-01 | partly closed | plan-gates, implementer partly closed | R7-01, R7-02, R7-03, R7-04 |
| R4-02 | partly closed | plan-gates, consistency partly closed | R7-05, R7-16 |
| R4-03 | partly closed | no round-7 reviewer; R6-02 and R6-06 are partly closed | R7-05, R7-16 |
| R4-04 | partly closed | implementer partly closed | R7-07 |
| R4-05 | closed | implementer closed, with a low residue | none needed; R7-14 covers the residue |
| R4-06 | closed | implementer closed, with a low residue | none needed; R7-16 covers the residue |
| R4-07 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R4-08 | partly closed | implementer partly closed, as recorded | R7-08; I4-05 stays open for the P1 design commit |
| R4-09 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R4-10 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R4-11 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R4-12 | partly closed | no round-7 reviewer; R6-07 is partly closed | R7-06 |
| R4-13 | open | security: open in the code | the private note; a patch is in progress |
| R4-14 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R4-15 | closed | implementer closed | none needed |
| R4-16 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R4-17 | partly closed | no round-7 reviewer; R6-16 is partly closed | Q15; R7-15 completes the default |
| R4-18 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R4-19 | partly closed | no round-7 reviewer; R6-04 and R6-05 are partly closed | R7-01, R7-09, R7-11 |
| R4-20 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R4-21 | closed | consistency closed | none needed |
| R4-22 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R4-23 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R4-24 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R4-25 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R4-26 | partly closed | coverage-future open for P3, as recorded | R7-01; two time residues stay open for P3 |
| R4-27 | partly closed | consistency partly closed (low) | R7-06 |

Totals: 1 open, 10 partly closed and 16 closed. Each partly closed theme has a round-7 theme that closes the rest in the design record or the plan. A few themes name a later phase instead. The open theme R4-13 waits for the patch of the current code.

### Round-5 themes after round 7

| Theme | Verdict after round 7 | Reviewers | Closed by |
|---|---|---|---|
| R5-01 | partly closed | plan-gates, consistency, implementer partly closed | R7-01, R7-02, R7-03, R7-04 |
| R5-02 | partly closed | plan-gates partly closed; consistency closed for the core | R7-01, R7-09 |
| R5-03 | partly closed | no round-7 reviewer; R6-06 is partly closed | R7-16 |
| R5-04 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R5-05 | partly closed | implementer partly closed | R7-07 |
| R5-06 | closed | implementer closed, with a low residue | none needed; R7-16 covers the residue |
| R5-07 | closed | no round-7 reviewer; R6-13 is closed | none needed |
| R5-08 | closed | no round-7 reviewer; closed after round 6 | none needed |
| R5-09 | partly closed | security partly closed | R7-10 |
| R5-10 | partly closed | plan-gates open for the owner, as recorded; consistency: the text of its mitigation is old | R7-11; the control waits for Q23 |
| R5-11 | partly closed | plan-gates, consistency, implementer partly closed | R7-05, R7-16 |
| R5-12 | partly closed | no round-7 reviewer; R6-07 is partly closed | R7-06 |
| R5-13 | partly closed | no round-7 reviewer; R6-16 is partly closed | Q15; R7-15 completes the default |
| R5-14 | partly closed | plan-gates partly closed | R7-01 |
| R5-15 | partly closed | no round-7 reviewer; K7-09 shows a gap in its migration test | R7-06 |
| R5-16 | partly closed | coverage-future open for P4, as recorded | V5-09 stays open for P4 |
| R5-17 | closed | no round-7 reviewer; closed after round 6 | none needed |

Totals: 0 open, 12 partly closed and 5 closed.

### Round-6 themes after round 7

| Theme | Verdict after round 7 | Reviewers | Closed by |
|---|---|---|---|
| R6-01 | partly closed | plan-gates, consistency, security, implementer, coverage-future partly closed | R7-01, R7-02, R7-03, R7-04, R7-15 |
| R6-02 | partly closed | plan-gates closed, with low residues; implementer, coverage-future partly closed | R7-05, R7-15 |
| R6-03 | closed | plan-gates, consistency, coverage-future closed | none needed; R7-16 covers the residues of the gates |
| R6-04 | partly closed | plan-gates partly closed; consistency partly closed (low) | R7-01, R7-02, R7-09 |
| R6-05 | partly closed | plan-gates closed in the text; consistency, security partly closed | R7-11; the control waits for Q23 |
| R6-06 | partly closed | consistency partly closed (low); plan-gates, coverage-future closed | R7-16 |
| R6-07 | partly closed | consistency, security, coverage-future partly closed; coverage-future open for P5, as recorded | R7-06, R7-13; V6-10 stays open for P5 |
| R6-08 | partly closed | security partly closed; implementer, coverage-future closed | R7-10 |
| R6-09 | closed | security closed, with a low residue; implementer closed | none needed; R7-08 covers the residue |
| R6-10 | partly closed | implementer partly closed; security closed for its area; coverage-future closed, with a residue | R7-07, R7-14, R7-16 |
| R6-11 | closed | security closed; implementer closed, with a low residue | none needed; R7-16 covers the residue |
| R6-12 | partly closed | coverage-future partly closed | R7-16 |
| R6-13 | closed | security, implementer closed | none needed |
| R6-14 | closed | implementer, coverage-future closed | none needed |
| R6-15 | closed | security, implementer closed | none needed |
| R6-16 | partly closed | plan-gates partly closed (low); consistency closed | Q15; R7-15 completes the default |
| R6-17 | closed | plan-gates, consistency closed | none needed |

Totals: 0 open, 10 partly closed and 7 closed.

The two time residues of R4-26 stay open for P3, as section 29 records. R5-16 stays partly closed only for V5-09, which is open for P4. V6-10 of R6-07 stays open for P5.

## 44. Round-7 theme index

| Theme | Title | Severity | Reviewers | Evidence | Decision | Phase | Members | Status |
|---|---|---|---|---|---|---|---|---|
| R7-01 | The change records and the diff of two snapshots do not fit over a kill row | high | 4 | proven | mitigate | plan, P1, P1b, slice, pilot | P7-01, I7-02, K7-03, S7-06 | Mitigated in the design and the plan (round 7) |
| R7-02 | The form of the manifest decides the count of one decision | medium | 3 | proven | mitigate | plan, P1 | P7-03, I7-01, K7-01 | Mitigated in the design and the plan (round 7) |
| R7-03 | A link to a planned event checks its form, not its cause | medium | 4 | proven | mitigate | plan, P1, freeze | P7-02, I7-03, K7-02, S7-01 | Mitigated in the design and the plan (round 7); one accepted risk after the freeze |
| R7-04 | The 1.0 corpus tests validity, not meaning | medium | 1 | proven | mitigate | P1, freeze | I7-04 | Mitigated in the design and the plan (round 7); one accepted risk |
| R7-05 | Base words in the vectors of the named core rules and in the base corpora | medium | 3 | proven | mitigate | P1, P2 to P6 gates | K7-04, V7-04, I7-07, K7-05 | Mitigated in the design and the plan (round 7) |
| R7-06 | The model rules that follow engine functions, and the places of the `md` writer | medium | 2 | proven | mitigate | P1, P4, security gates | K7-06, S7-02, K7-09, K7-10, S7-07 | Mitigated in the design and the plan (round 7) |
| R7-07 | The digest input and the ids that the writer keeps | medium | 2 | proven | mitigate | P1, P2, P5, P6 | V7-01, I7-05, I7-06, I7-13 | Mitigated in the design (round 7) |
| R7-08 | Chunks in places that the reader does not interpret | medium | 2 | argued | mitigate | P1, P3, P6 | V7-03, S7-09 | Mitigated in the design (round 7) |
| R7-09 | The second pilot run has no file and no test | medium | 2 | proven | mitigate | plan, pilot | P7-04, K7-12 | Mitigated in the plan (round 7) |
| R7-10 | The content of placed copies: stage limits, the drawing writer and embedded source text | medium | 1 | argued | mitigate | P1, P5, P6 | S7-03 | Mitigated in the design (round 7) |
| R7-11 | The Q23 default: trusted publishing, integrations, the bypass mode and the releases | medium | 2 | argued | mitigate; owner question Q23 | plan, before P1 | S7-04, S7-05, K7-08, S7-08 | Mitigated in the plan (round 7); the control waits for Q23 |
| R7-12 | The value domain of `source.type` | medium | 1 | argued (code-cited) | mitigate | P1 | V7-02 | Mitigated in the design (round 7) |
| R7-13 | Pairs with no parity gate on the model route | medium | 1 | proven | mitigate | P2, P4, P5, P6 | V7-05 | Mitigated in the design and the plan (round 7); each group is open for its phase |
| R7-14 | The option record of a view: one set or each set | medium | 2 | argued (code-cited) | mitigate | P1, P2 | K7-07, I7-10 | Mitigated in the design (round 7) |
| R7-15 | Test rules of the corpus: the test vocabulary, forward files, limit files and the Q15 default | low | 4 | argued | mitigate | P1, plan, register | P7-06, K7-11, K7-13, I7-08, I7-09, V7-07, K7-14 | Mitigated in the design, the plan and the register (round 7) |
| R7-16 | Smaller gaps: the gates of `unit` and `data`, references in copies, ids, levels and FITS | low | 4 | argued | mitigate | P1, P3, P4, P6 | P7-05, S7-10, I7-11, I7-12, V7-06, V7-08, V7-09 | Mitigated in the design and the plan (round 7) |

Severity summary of round 7: 1 high, 13 medium and 2 low themes. No theme is critical. Each high finding is in a high theme.

## 45. Round-7 themes in detail

Each theme gives its members, its evidence, the failure, the decision with its reason, the mitigation, the phase, the test and the status. A section number names a section of the design record. A line "Conflict" names a choice of the lead that differs from the proposal of a reviewer.

### R7-01 The change records and the diff of two snapshots do not fit over a kill row

- Members: P7-01 (high), I7-02 (medium), K7-03 (medium), S7-06 (low).
- Evidence: proven. A literal model of the round-6 rules ran a change and its revert inside P1b. The check of each pull request passed. The check of the row failed, because the records named the entry and the diff of the row was empty. Under the other reading, the revert lowered the count from 1 to 0. At `slice-end-1`, 4 core units fired row 2. A revert and an add with no `replacedBy` then gave 3 units at `slice-end-2`, and row 2 no longer fired.
- Failure: the count of a row was the diff of two snapshots, but the change records exist for each pull request. A record never changes, and the coverage check ran on each row with the conditions of a pull request. Under one reading, a revert failed the check of the row for good, and the kill job blocked each later gate. Under the other reading, a revert lowered the count, and a later end snapshot could undo a fired row. A record had no field for its range, and the test job checks out at depth 1. No test could thus find the records of a row.
- Decision: mitigate. Rounds 4 to 7 each found a high problem in the count. The lead thus changed the mechanism of a row, not one case.
- Conflict: K7-03 and S7-06 propose to net the records, so that a change and its revert cancel. The lead takes the union of the records. Reason: the union is monotone and needs no order of the records. A revert is a decision that the work tried, so the count keeps it.
- Conflict: P7-01 also proposes a committed file of the fired rows. The lead needs no such file. Reason: the union never falls, so a fired row stays fired at each later end snapshot.
- Conflict: I7-02 proposes a field in each record that names its snapshot. The lead takes the git tags of the snapshots and the records that the range adds. Reason: git gives the range, so no record holds a field that a pull request can set wrong.
- Mitigation (section 9; plan, sections "The core manifest" and "Signatures"):
  1. Each snapshot has a git tag `model-snapshot-<name>` on `main`. The tag names the commit that adds the line of the snapshot to `SHA256SUMS`. The history job fails when a tag names another commit.
  2. The range of a row is the commit range between the tags of its start snapshot and its end snapshot. The records of a row are the files of `test/model/changes/` that the range adds.
  3. The kill job lists the records of a row with `git diff --name-only --diff-filter=A model-snapshot-<start> model-snapshot-<end> -- test/model/changes/`.
  4. The core count of a row is the number of distinct core units in the `units` of its records. The base count is the number of distinct base units. The adds of a row are the union of the `adds` of its records.
  5. The kill job and the history job run in CI with the full history. The test job keeps its checkout at depth 1.
  6. Only the coverage check of a pull request compares a record with a diff. The diff goes from the base of the pull request to its head. The `units` and the `adds` of the record must equal those of that diff.
  7. The kill job never compares the records of a row with the diff of its two snapshots. The job only checks that each result that differs between the two ends of the row has a link in a record of the row.
  8. Records only grow. A revert is a new pull request with a new record that names the units of the revert. A `git revert` of a merged pull request deletes its record file. The revert pull request thus restores that file, or the history job fails.
  9. The union makes the count monotone. A revert names a unit that the union already holds, so the count stays the same. A later end snapshot only adds records to the range of a row, so a fired row stays fired.
  10. An entry that goes away counts one unit, also when an earlier record of the same range added the entry. The rule is conservative: an add and its removal inside one range count 1.
- Worked examples (plan, section "The core manifest"). The 15 cases of R6-01 keep their counts under the union. The kill test holds each case as a fixture, and a range can hold one pull request or many.

| Case | Core row | Base row | Adds |
|---|---|---|---|
| A new optional core entry with a raised 0.y core version; the corpus holds 40 good files | 0 | 0 | 1 |
| A new required header field; each of the 40 good files gets the field | 1 | 0 | 0 |
| The case above, and a rename of the core field `element.type` with `renamedFrom` in the same range | 2 | 0 | 0 |
| A changed default value, such as the default `utf16` of `positionEncoding` | 1 | 0 | 0 |
| One fix of id rule 3 that changes 8 vectors of the id vector file | 1 | 0 | 0 |
| A new format of the id vector file, or a move of the good files into a subfolder | 0 | 0 | 0 |
| A rename of the core field `basePoint` with `renamedFrom`; 5 good files hold the field | 1 | 0 | 0 |
| A new field `origin` that replaces `basePoint` | 1 | 0 | 1 |
| The DOT model reader of slice part 1; core files hold `dot` embeds with source text | 0 | 0 | 0 |
| A removed prop of `graph:edge`; 6 files of the `graph` corpus hold the prop | 0 | 1 | 0 |
| A deleted good file that tests `core:axis`, with no unit and no event in the range | 0 | 0 | 0 |
| A fix of the JCS code to the text of its section; the section does not change; 6 good files get a new hash | 0 | 0 | 0 |
| A raised default of `maxEmbeds` | 0 | 0 | 1 |
| The P2 gate: `graph` goes to 1.0, and the end field `path` comes back in the next minor core version | 0 | 0 | 1 |
| The P3 gate: `chart`, `data` and `unit` go to 1.0 | 0 | 0 | 0 |
| A change of the default of `positionEncoding` in one pull request, and its revert in a later pull request of the same range | 1 | 0 | 0 |
| A new optional entry `array.order` in one pull request, and its removal in a later pull request of the same range | 1 | 0 | 1 |
| A new optional entry in one pull request, and a change of its default in a later pull request of the same range | 1 | 0 | 1 |
| `slice-end-1` holds 4 core units, so row 2 fires; before `slice-end-2`, one pull request reverts `end.ref`, and another adds `end.target` with no `replacedBy` | 4 | 0 | 1 |
| One change of the range check that 8 count fields share, with the text of its section | 1 | 0 | 0 |
| The same new check on 7 entries of the old state, under a new rule id or under an existing rule id | 1 | 0 | 0 |
| A lower JSON depth bound | 1 | 0 | 0 |
| A new text of the section of the duplicate-key rule, and the code that follows the text, in one pull request or in two | 1 | 0 | 0 |
| A corrected typo in a good file, with no change of `src/` | 0 | 0 | 0 |
| A rename of `chart:trace` at 0.y | 0 | 1 | 0 |
| A changed result of a file that holds no entry of the diff, with a link to an entry of the diff | 0 | 0 | 0 |

- The deleted good file counts 0, but the coverage check fails, because the result of its file id goes away with no link. The last case counts 0, and the coverage check fails, because the link breaks the rules of links (R7-03).
- Phase: plan, P1 (the records, the coverage check, the tags and the kill job), P1b, slice, pilot.
- Test: the kill test holds each worked example as a fixture and gives the counts of the table. A change and its revert in one range pass each check, and the row counts 1. Row 2 stays fired at `slice-end-2` after a fired `slice-end-1`. The kill job finds the records of each row from git and files alone.
- Status: mitigated in the design and the plan (round 7).
- Round 8: R8-02 replaces items 1 and 3: no file holds a snapshot, a workflow of `main` makes each tag, and the command uses `--no-renames`. R8-03 replaces items 6 and 9: a unit is a stable key, and the revert of an add counts one unit. R8-04 adds the check after each push and the erratum record.
- Round 9: R9-03 replaces the check of a push, and the tag workflow checks its range again. R9-04 replaces the claim of a split, and R9-09 fixes the order of the tags.

### R7-02 The form of the manifest decides the count of one decision

- Members: P7-03 (medium), I7-01 (medium), K7-01 (medium).
- Evidence: proven. One change of the range check that 8 count fields share counted 1, 8 or 9 units, by the form of the manifest. One new check on 7 entries counted 1 under a new rule id and 7 under an existing rule id. A changed JSON depth bound counted 0.
- Failure: an entry held "each check that applies to it", but the text did not say how the manifest writes a shared check. The P1 generator comes after the signature of `kill.md`, so the generator fixed the count of a decision. A core rule with no key had no entry. A change of the JSON depth bound thus counted 0, although section 9 calls it a break. A changed reader or lowering could change the round-trip vector of the digest and count a core unit.
- Decision: mitigate with one canonical form of the manifest.
- Mitigation (sections 9 and 10; plan, section "The core manifest"):
  - Each check exists once, as a check entry. The entry holds its rule id, its error code, its kind, its parameters and the list of the entries that it applies to. An entry names its checks by rule id. A change of the check counts one unit at the check entry, and the entries of its list add no unit.
  - A new check on entries of the old state counts one unit, under a new rule id or under an existing one.
  - Each core rule with no key of the limits table is an entry with its value. Examples are the JSON depth bound, the rank and the element count of one array. The rows of the reader table are one entry, in their order. The check kinds and the combinators of the definition language are entries too.
  - Each rule entry holds the section of the core section that states the rule, with the SHA-256 of its text. A rule entry is a check entry, a core rule with no key or a named core rule. The P1 design commit gives each rule a section of its own. A new text of the section is a change of the rule, and the rule and its text count one unit together.
  - Each other section of the core section is an entry of its own, with the SHA-256 of its text. Reason: each change of the core section then counts, and one section never counts for two rules.
  - The canonical number texts are a named core rule, with the six float32 vectors of section 5. The container constants are only in the container part, so a new container flag raises only the container version (K6-10).
  - The round-trip test of the digest is a test of the slice, not a vector of a named core rule. A change of a reader or of a lowering thus changes no core vector.
  - A lint test fails on a check that two entries hold apart, and on a core rule with no key that is not an entry. The test also fails on a rule entry with no section, and on two rule entries that name one section.
- Phase: plan, P1 (the generator and the lint test).
- Test: the worked examples of R7-01 for the shared check, the new check and the depth bound. The lint test fails on a fixture with one check inside two entries.
- Status: mitigated in the design and the plan (round 7).
- Round 8: R8-01 takes out the section entries and the section of each rule entry. A named core rule is a unit through its parameters, its checks and its vectors only. R8-03 adds the stable key and the count of a split of a check. R8-10 gives the element bound a key.
- Round 9: R9-02 defines the hash rule `section-sha256-1`. R9-05 puts each declared fact of a base entry into the manifest. R9-06 fixes the generator of each comparison, and R9-11 checks the keys that went away.

### R7-03 A link to a planned event checks its form, not its cause

- Members: P7-02 (medium), I7-03 (medium), K7-02 (medium), S7-01 (medium).
- Evidence: proven. A model of the coverage check passed an edit of the design text and a later code fix, with a count of 0. The fix turned 3 good files bad. A changed result with a link to an unrelated add passed. A corrected typo in a good file had no legal link.
- Failure: the check tested a link to a unit, but never a link to an event. The event "a fix of the code to the text of the design file" had no guard. A pull request could thus change the text of a core rule and the code, and each changed result linked to the fix. A link could name any add. A corrected conformance file had no legal link, so the fix event became the routine link of each test correction. After the go, the kill test printed no link.
- Decision: mitigate.
- Conflict: S7-01 proposes meaning vectors for each core entry. The lead takes the render paths of the corpus (R7-04). Reason: the paths test each good file, so a new entry needs no vector of its own.
- Conflict: P7-02 proposes a signature file of the owner for each link to a fix after the freeze. The lead prints each such link, and the owner reviews each pull request as a code owner (Q23). Reason: a signature file for each pull request repeats that review.
- Mitigation (section 9 and the open risks; plan, sections "The core manifest" and "Signatures"):
  - The rule entry of a section holds the SHA-256 of its text (R7-02). A new text counts one unit. A text change and the code that follows it thus count 1, in one pull request or in two.
  - A link to a fix names a section of the core section. The link passes only when its pull request changes neither that section, nor the manifest, nor a vector file. Over each row, the kill job checks each such link again. When the section of the link changed in the range, the link counts the unit of that section, which the union already holds.
  - A link to an entry passes only when the file holds that entry or its owner at one end of the pull request. A link to a check entry passes when the file holds an entry of its list. A changed result of a file of the old state never links to an add. Its link to a new entry makes that entry a unit.
  - A fourth planned event is a correction of a conformance file. The link names the file and the reason. The pull request changes that file and no file of `src/`, and the file keeps its id.
  - The kill job prints each add, each link to a fix and each correction of each row. The owner reads the list at the go, and the job prints each new such link after the go too.
  - After the freeze, a changed section is not a break by itself, because each add and each return of a reserved name writes its text. The pull request raises the minor core version and adds a record that names the section. The open risks of the record name the residue, and the lead accepts it.
- Phase: plan, P1 (the coverage check), freeze.
- Test: a fixture changes the text of the duplicate-key rule and the code in one range, and the row counts 1. A link to a fix in a pull request that changes the manifest fails. A corrected typo with the correction event passes and prints. A link of a changed result to an entry that the file does not hold fails.
- Status: mitigated in the design and the plan (round 7). The residue after the freeze is an accepted risk.
- Round 8: R8-01 replaces the guard of the fix event. The link names an anchor. The hash of its section must be the same at the base, at the head and at the two tags of each row. R8-05 adds a failing fix test, the limits of a correction and a fifth event, `view`.
- Round 9: R9-01 checks each link to a fix alone, at the start tag of each row, and prints its fix test. R9-05 narrows `view`, and R9-10 prints each record with its units.

### R7-04 The 1.0 corpus tests validity, not meaning

- Members: I7-04 (medium).
- Evidence: proven. A good file that relies on the default of `positionEncoding` kept one hash under each engine default.
- Failure: the render hash of round 6 was a hash of the stored document. A good result thus changed only when the file or the code of the canonical texts changed. A changed formula or a changed expansion in the code changed no result, so "the same meaning" of the 1.0 promise had no test.
- Decision: mitigate. The results of the render paths are evidence and never count.
- Conflict: I7-04 proposes a second hash of the document after the core read, with each default written in. The lead takes four render paths. Reason: the paths also show a changed formula, a changed expansion and a changed digest. The manifest holds each default, so a changed default counts there.
- Mitigation (sections 5 and 9; plan, section "The core manifest"):
  - The render hash becomes the stored hash. The stored hash covers the stored document, as before.
  - A good file of the core corpus also has the results of four render paths, each a SHA-256. `values` gives the physical value of each array place, after `scale`, `offset`, `endian` and the mask. `expand` gives the tree after the generic expander places each copy, with each transform kept as its list of steps. `digest` gives the digest of each scope. `model` gives the text that the model writer writes after a read.
  - In each path, an embed with source text enters as its source. A reader change of an embedded type thus changes no result of a core file.
  - A file of a base corpus adds the `json` view of each schema that reads its vocabulary, from its gate. A file of the `draw` corpus adds the `svg` writer of its drawing level. Other SVG routes are not paths, because a layout engine and the fonts decide them.
  - No path calls a `Math` function, so Node and Bun give one result. A changed path result needs a link, as each other changed result does.
  - A meaning that no path computes stays a risk. The open risks of the record name it, and the owner reviews each change record.
- Phase: P1 (the paths), freeze.
- Test: a fixture changes the expansion order of `core:use` in the code with no change of a vector. The `expand` result of each file with a `core:use` changes, and the coverage check needs a link.
- Status: mitigated in the design and the plan (round 7). A meaning that no path computes is an accepted risk.
- Round 8: R8-12 defines the input of each path and replaces the sentence "No path calls a Math function". R8-05 adds the event `view` for the paths of a base corpus.
- Round 9: R9-05 keeps the four core paths out of `view`. R9-13 gives the `values` form of each data type.

### R7-05 Base words in the vectors of the named core rules and in the base corpora

- Members: K7-04 (medium), V7-04 (medium), I7-07 (medium), K7-05 (medium).
- Evidence: proven. 8 of the 10 id vectors named a word of `graph` or `chart`, and rule 1 read the key space of `graph`.
- Failure: the split of R6-02 covered only the core corpus. The vector files of the named core rules held base words. A 0.y rename of `chart:trace` thus changed a core vector and counted a core unit. A base corpus at 1.0 could hold the words of a vocabulary with a later gate. A planned 0.y change of `draw` thus broke the 1.0 corpus of `graph`. A unit code is a word of `unit` 0.y, so the core corpus could hold no tick, no array unit and no quantity.
- Decision: mitigate.
- Mitigation (sections 3 and 9; plan, section "The core manifest"):
  - The vector files of the named core rules hold only core words and `test` words. The id vectors use the key space `test:node` and the kinds of `test`, such as `test.node:New%20York` and `test.edge#0`.
  - The test vocabulary declares each fact that a core rule needs. The facts are a key space, a definition container, a `byUse` resolver, a `frame` word and a cost unit. The vocabulary also declares a source level and a lowering with one option.
  - The core corpus uses a frozen unit table, `test/corpus/model/test-units.json`, in place of `unit` at 0.y. A core file can thus test a tick, a time axis, a part axis with `units` and a unit precedence.
  - The core corpus holds no word of a base vocabulary, also after the gate of that vocabulary.
  - A file of the corpus of a vocabulary V holds only core words, `test` words and words of V. The file can also hold the words of a vocabulary whose gate is not later. A `graph` file with a lowered `draw` level thus goes into the corpus of `draw`.
  - The gate commit of an item writes 1.0 into each file of each corpus that names the item.
- Phase: P1 (the vectors, the test vocabulary and the unit table), and the gates of P2 to P6.
- Test: a fixture renames `chart:trace` at 0.y, and the core row counts 0. A docs test finds no base prefix in a vector file. A fixture renames a `draw` kind after the P2 gate, and the `graph` corpus stays green. The P1 gate finds a core bad file for the tick ratio rule.
- Status: mitigated in the design and the plan (round 7).
- Round 8: R8-01 takes the text of the design file out of the count, so a base word in a core section counts nothing. R8-15 lets `test` declare the frozen unit table, so a core file never names `unit`.

### R7-06 The model rules that follow engine functions, and the places of the `md` writer

- Members: K7-06 (medium), S7-02 (medium), K7-09 (low), K7-10 (low), S7-07 (low).
- Evidence: proven. `returnedWarning` is not idempotent. A text over its limit got one count in its cut mark after the first pass, and another count after the second pass. A Markdown probe with GFM on found five places with no rule. Neither the list "HTML to Markdown" nor the place list of section 11 names them. The current converter handles each of them in its code. This register gives no attack text.
- Failure: model validity followed `linkUrlAllowed` and the cut length of `returnedWarning`, and the manifest did not version them. An engine release could thus make a valid 1.0 document invalid. The model applied `returnedWarning` to each warning, and the API boundary applied it again. The record named `linkUrlAllowed` for an image, but the engine checks an image with `imageUrlAllowed`. The place list left out the body of a fenced block, a table cell and the title of a link or an image. The list also left out plain text in general and a destination with angle brackets. `main` holds the engine sections only after PR #293 merges, and the plan had no row for it.
- Decision: mitigate.
- Mitigation (sections 11 and 17; plan, section "Current code and plan tests"):
  - The model takes the URL forms of the engine release that the P1 design commit names, release 1.3.1 or a later one. The core manifest holds them as a closed list, so the core freeze fixes them. A writer of a later release applies its own functions as an output filter. A target that they refuse becomes text with a loss record, never `E_INPUT`.
  - `linkUrlAllowed` decides a link, and `imageUrlAllowed` decides an image. The engine design of release 1.3.1 does not name `imageUrlAllowed`, so the P1 design commit adds the image rule to the list "HTML to Markdown".
  - The escapes and the cut of an engine text are rules of the output text, not of validity. `returnedWarning` runs once on each text. For a warning and a warning diagnostic of `check`, the model applies only the quote, and the API boundary applies the function. For each other text, the model applies the quote and then the function.
  - The place list of section 11 now names these places in general terms. They are the body of a fenced block or of another block with raw content, and a table cell. The list also adds the title of a link or an image, plain text in general and a destination with angle brackets. When the list has no safe rule for a place, the P4 design commit changes the list first.
  - The plan has a row for PR #293: the record names sections and functions that `main` holds only after PR #293 merges. A docs test resolves each section of the engine design and each function of `src/` that the record names.
- Phase: N0 (the docs test), P1 (the closed list), P4 (the list), security gates.
- Test: the hostile model of the gate "No network and no script" holds one case for each place. The gate renders the `md` output with GFM on. A model route and the native route give the same warning text for one long hostile value. A fixture removes a scheme from the engine function, and the 1.0 corpus stays green.
- Status: mitigated in the design and the plan (round 7).
- Round 8: R8-13 makes the closed list of URL forms a frozen copy in `src/`, apart from the two functions. The P1 design commit adds the name `imageUrlAllowed` only when the list of the named release does not name it. R8-15 puts the docs test in N0.

### R7-07 The digest input and the ids that the writer keeps

- Members: V7-01 (medium), I7-05 (medium), I7-06 (medium), I7-13 (low).
- Evidence: proven. A model with a newer optional prop gave two digests on an older reader, so its hand-edited drawing became stale. A hand edit that deleted a drawn edge made its level stale, and the edge came back. After one write, the ids that `level.view`, `core:comment.at` and the loss fields named were gone.
- Failure: the digest input had the form that the model writer writes, and an older writer drops each unknown field. Each cached drawing of a newer minor document was thus stale on each older reader. The `from` links of the lowered levels decided which ids entered the digest, so a hand edit or a second view changed the digest. The writer kept an id only for a reference or a `from` link, so other fields that name an element dangled. A chained level hashed the stored text of its input level, and a level entry did not name its input.
- Decision: mitigate.
- Mitigation (sections 2 and 10):
  - An id enters the digest input only when a reference of the meaning tree or of a source level names it. A `from` link never decides.
  - A known field has the form that the model writer writes. An unknown field and the opaque data of row 9 enter as stored, in JCS. An unknown unit code enters as its code.
  - The model writer keeps the id of each element that a field names. The fields are each reference and each end, `from`, `view` and `input` of a level entry, `target` of a `core:view`, and `at` of a `core:comment`. They are also `position.source`, and `path` and `level` of a loss record. The writer keeps the elements of an unknown optional vocabulary. The field `id` is optional only when no field names the element.
  - A level entry has an optional field `input` with the id of the node of its input level. A chained level hashes its input level in the canonical form of the digest.
- Phase: P1 (rules), P2 (the two diagrams of BPMN), P5 (hand edits), P6 (chained levels).
- Test: a model with a newer optional prop keeps its drawing current on an older reader. A hand edit that deletes a drawn edge keeps the level current. A BPMN file with two diagrams goes from `bpmn` to `model` to `model` to `svg`, and draws the layout of the first view. A container repack keeps a chained level current.
- Status: mitigated in the design (round 7).
- Round 8: R8-06 replaces the id rule with a closed list of fields. A later field and each element of an optional vocabulary enter as stored. R8-09 limits `input` to an entry with a lower index.
- Round 9: R9-07 replaces the as-stored rule for known fields. Each array form enters by the array rule.

### R7-08 Chunks in places that the reader does not interpret

- Members: V7-03 (medium), S7-09 (low).
- Evidence: argued. The check order put the chunk references before the version rows of the reader table, and R6-09 checked each chunk in each place.
- Failure: a 1.0 reader ran the frozen chunk rules on each chunk before the reader table. A later codec in an unknown optional field thus refused the whole document, although row 9 calls such a field ignorable. A chunk form with a key that the 1.0 form does not have was not found as a chunk. The tiling rule thus gave `E_INPUT`, not `E_UNSUPPORTED`. A record chunk that two columns share could give an overlap.
- Decision: mitigate.
- Mitigation (section 15):
  - The check order puts rows 1 to 5 of the reader table before the chunk references.
  - The reader finds each chunk by its form, also in a place that the reader does not interpret. In such a place, the reader checks the bounds, the tiling and the overlap of the chunk. The reader counts its `decodedLength` and skips the decode and the checksum. The places are opaque data, an unknown field, a dropped level and the dropped subtree of an embed.
  - A match of the form allows extra keys. A chunk form with a key of a reserved name, such as the chunk grid, gives `E_UNSUPPORTED` that names it.
  - A shared record chunk gets one reference that its columns name, so a 1.0 reader sees no overlap.
- Phase: P1 (rules), P3 and P6 (record chunks).
- Test: a container vector of a newer writer with an unknown codec in an unknown optional field reads with a loss record. A reserved chunk form gives `E_UNSUPPORTED`. Two columns on one record chunk in a lowered level read with `core:staleLevel`.
- Status: mitigated in the design (round 7).
- Round 8: R8-06 gives an undecoded chunk its digest input, and R8-08 never draws an element inside an opaque subtree. R8-15 replaces the count of `decodedLength` in such a place.

### R7-09 The second pilot run has no file and no test

- Members: P7-04 (medium), K7-12 (low).
- Evidence: proven for the numbers. With two independent runs, the go probability at a true rate of 70 % falls from 0.525 to 0.276. At 75 %, it falls from 0.879 to 0.773.
- Failure: the owner signed the pre-run commit of a second run, but Q22 named no file for that act. No test failed when the core changed after the end snapshot and no second run came. A change of a pilot vocabulary caused no second run, and the gate test compared only the first part. The results file held one number for row 4, and two runs changed the operating curve that the owner signs.
- Decision: mitigate.
- Mitigation (plan, sections "Phases", "Signatures", "The pilot" and "The kill criterion"):
  - Before run n, the owner signs `signatures/pilot-<n>.md`. The file names the pre-run commit, the core version and the version of each pilot vocabulary. The pilot vocabularies are `graph`, `chart`, `draw` and `doc`.
  - After a change of the core or of a pilot vocabulary, a second run comes. After the second run, a further such change before the go fires row 4.
  - From the first pilot signature on, the kill job compares the end snapshot with the last pilot signature file. The job fails when the core version or the version of a pilot vocabulary differs.
  - A change of the core or of a pilot vocabulary after the end snapshot goes back to the slice. The gate test at the pilot, the go and the freeze checks the first part, the container part and the entries of the pilot vocabularies.
  - The results file holds row 4 for each run. `kill.md` states the go probabilities of one run and of two runs. For two runs, they are 0.001, 0.026, 0.276, 0.773 and 0.982 at a true rate of 60, 65, 70, 75 and 80 %.
- Phase: plan, pilot.
- Test: a fixture with `slice-end-2` after the pre-run commit and no second run fails the kill job. A change of a `graph` word after the pre-run commit fails the gate test of the go.
- Status: mitigated in the plan (round 7).
- Round 8: R8-14 makes the kill job fail on a third pilot file. `kill.md` states the numbers of two runs with the same prompts, and `unit` is a pilot vocabulary when a prompt holds a unit code.
- Round 9: R9-13 states the numbers of two runs over a run-to-run correlation from 0.3 to 0.86.

### R7-10 The content of placed copies: stage limits, the drawing writer and embedded source text

- Members: S7-03 (medium).
- Evidence: argued. The record names a stage limit that counts entities, vertices and text lines, not text bytes.
- Failure: a target stage with an expansion limit of its own used that limit in place of the count. Such a limit need not count the bytes of copied text. The SVG writer of a drawing level targets no stage, so its count had two readings. The texts of a copy left out embedded source text.
- Decision: mitigate.
- Mitigation (section 17): each writer that flattens the uses counts the content of each placed copy again before it expands, whatever stage it targets. The SVG writer of a drawing level is such a writer. The content of a copy includes embedded source text. A stage limit replaces the count only when the limit also counts the bytes of the copied text. Each embed in a placed copy counts against `maxEmbeds` once for each copy.
- Phase: P1 (rules), P5 (the model input), P6 (the drawing levels).
- Test: a drawing model with one long `draw` text in a definition and 500,000 copies gives `E_LIMIT` that names `maxSourceBytes` before the SVG writer runs. A model with DXF words on the DXF route gives the same result.
- Status: mitigated in the design (round 7).
- Round 8: R8-07 replaces the list of the texts of a copy with each JSON string of the copy.
- Round 9: R9-08 counts the JCS bytes of each copy, numbers included.

### R7-11 The Q23 default: trusted publishing, integrations, the bypass mode and the releases

- Members: S7-04 (medium), S7-05 (medium), K7-08 (medium), S7-08 (low).
- Evidence: argued. The documentation of the package registry gives the environment of a trusted publisher as optional. A bypass actor of a ruleset has two modes.
- Failure: the default let trusted publishing replace the protected environment with no binding to it. The default controlled the accounts, but not the integrations through which the lead acts, and the bypass of the owner had no mode. The tag ruleset protected the tags, not the releases and their assets. Section 40 left out the `v*` limit of the environment.
- Decision: mitigate in the text. The control needs acts of the owner on GitHub, so Q23 stays open and blocks P1.
- Mitigation (plan, section "Signatures"; section 47 of this register): the answer of Q23 must meet these requirements, together with those of R6-05:
  1. The owner account is the one bypass actor, in the mode "for pull requests only". No push to `main` skips a pull request.
  2. The publish credential lives in a protected environment. The owner is its required reviewer, and the environment accepts only a `v*` tag. Trusted publishing meets the requirement only under two conditions. The configuration of the registry names that environment, and the publish job runs in it.
  3. Immutable releases are on, or the release workflow is the one writer of a release and its assets.
  4. The sessions of the lead reach GitHub only through the lead account. The owner removes each connection of the owner account from them.
  5. The answer lists each app of the repository with its permissions. No app can write the administration, the environments, the secrets or the workflows, and no app is a bypass actor. No deploy key has write access.
  6. A tag ruleset lets no other account move or delete a tag `model-snapshot-*` (R7-01).
- Phase: plan, before P1.
- Test: a push to `main` from a session of the lead fails. A run of the publish workflow outside the protected environment cannot publish. A delete of a release asset by the lead account fails. The answer of Q23 lists the apps and the bypass mode.
- Status: mitigated in the plan (round 7). The control waits for the answer of the owner to Q23.
- Round 8: R8-04 and R8-02 add squash merges and the tag workflow of the snapshots to the answer of Q23. R8-11 adds the limits of write access, with the fork model as an option.
- Round 9: R9-09 and R9-03 add the mechanism of the tag workflow and the rule on `[skip ci]` to the answer of Q23.

### R7-12 The value domain of `source.type`

- Members: V7-02 (medium).
- Evidence: argued (code-cited). The engine type of an input type is a closed union, and CI generates the manifest from the exports of `src/`.
- Failure: the text did not say whether `source.type` is a closed list. Under the natural reading of P1, each new input type needed a core minor version, against requirement R4. An older reader also refused a model of a new type.
- Decision: mitigate.
- Mitigation (sections 1 and 16): `source.type` and the type in the `source` of an embed are open text. The text has 1 to 32 characters: ASCII lower-case letters, digits, `-` and `_`. The core manifest holds no list of input types. A reader never refuses a document for an unknown type. A view of an unknown type gives `E_UNSUPPORTED` that names the type, and an embed of an unknown type gives one `core:error` element.
- Phase: P1.
- Test: a model of a new input type with known vocabularies renders to `svg` on an older reader. The `json` output gives `E_UNSUPPORTED` that names the type. The manifest diff of a new input type is empty.
- Status: mitigated in the design (round 7).
- Round 8: R8-13 keeps the stage limits and the other output formats out of the manifest.

### R7-13 Pairs with no parity gate on the model route

- Members: V7-05 (medium).
- Evidence: proven. A script over the pair table found 316 pairs, and 128 of them had no parity gate. 124 remain after the 4 pairs of `html` pages that section 16 records.
- Failure: the gates of the model route left 124 pairs with no parity test. The 24 Mermaid diagram types that need a browser had no model, and the corpus held no file of such a type. The options `browser` and `downloadImages` of `html` to `md` had no model rule.
- Decision: mitigate in the text. Each group of pairs gets its phase.
- Mitigation (section 16; plan, gate "Parity (from P5)" and the scope of P2):
  - From P5, each pair with a model output gets a parity gate. The native render equals the render through the model, after a normaliser of the output format. Otherwise the capability answer lists the pair as native only, with the reason.
  - P4 decides the `md` pairs of `dmn`, `cad`, `html` and `ipynb`, the `pdf` of documents, `mathml` and the two options of `html` to `md`.
  - P5 decides the pages of `html`, with item V6-10. P6 decides the pairs to the 3D formats and to `dxf`, and the page rasters of the mesh and molecule types.
  - P2 states the model of the Mermaid types that need a browser, and adds one corpus file of such a type.
- Phase: P2, P4, P5, P6.
- Test: the parity test iterates the pair table. The test fails on a pair with a model output that has neither a parity test nor a native-only entry. A `flowchart` source gives a defined model route.
- Status: mitigated in the design and the plan (round 7). Each group is open for the phase that section 16 names.
- Round 8: R8-15 names the PDF normaliser. A format with no named normaliser stays native only until a phase names one.
- Round 9: R9-13 gives P2 the corpus files of `test/corpus/mermaid-browser/`.

### R7-14 The option record of a view: one set or each set

- Members: K7-07 (medium), I7-10 (low).
- Evidence: argued (code-cited). The SysML structure stage writes its diagram from the option `view`.
- Failure: section 10 applied the record of a lowering when the caller gives no option of its set. Sections 13 and 16 applied the recorded request only when the caller gives no options at all. A render with one unrelated option thus had two results. Two level entries of one lowering could hold different `options`, with no rule.
- Decision: mitigate.
- Conflict: K7-07 offers two rules. The lead takes the rule of each set. Reason: an option of the caller in one set never replaces the record of another set. A stored drawing thus stays current after an unrelated option.
- Mitigation (sections 10, 13 and 16; rejected options): the rule applies to each option set apart. The sets are the set of each lowering and the set of the other content options of the pair. For each set, the options of the caller replace the recorded set as a whole, never key by key. When the caller gives no option of a set, the record of that set applies. The level entries of one lowering in one scope carry one `options` value. When two such entries differ, each level of that lowering is stale. The rejected merge of R3-25 now gives this reason.
- Phase: P1 (rules), P2 (the option sets).
- Test: a `map` model with a recorded projection, rendered with only `title`, keeps the projection in `json` and in `svg`. The `sysml` to `json` fixture with only `lenient` gives one `diagram`. A model whose layout entries hold two values of `layout` is stale.
- Status: mitigated in the design (round 7).

### R7-15 Test rules of the corpus: the test vocabulary, forward files, limit files and the Q15 default

- Members: P7-06 (low), K7-11 (low), K7-13 (low), I7-08 (low), I7-09 (low), V7-07 (low), K7-14 (low).
- Evidence: argued, with one script of the reader table.
- Failure: the test vocabulary "never changes after P1", but the return of `samples` and a change of the definition language need new declarations. A forward file wrote only `version`. Rows 2 and 3 of the reader table thus had no bad file, and a container vector had no `version` field. A forward file of an item at 0.y met the test parameter and gave `E_INPUT`. Four register tests still named a fixed version 1.1. After a changed default of a keyed limit, no file tested the new default. The Q15 default of section 40 left out four items of the plan.
- Decision: mitigate.
- Mitigation (sections 8 and 9; plan, section "The core manifest"; section 47 of this register):
  - The test vocabulary changes only by adds. Each add is a new minor version of `test`, with a committed file under `SHA256SUMS`. A core file keeps the version of `test` that it names.
  - The check kinds and the combinators of the definition language are entries of the core manifest. A change of the language is thus a change of the core.
  - Forward files exist only for items at 1.0 or higher, and they read with no test parameter. The test writes the version of the reader with the minor version plus one into `version`.
  - For row 3, the test writes the same version into `minVersion`. For row 2, the test writes that version with the minor version plus one into `minVersion`. For a container vector, the test writes the version into bytes 8 to 11.
  - The commit of a changed default of a keyed limit adds two files of the new default. The files test the limit and the limit plus one.
  - The tests of R2-01, R3-06, R3-08 and R3-09 follow the forward rule. Each of these themes has a line "Round 7".
  - Section 47 gives the full Q15 default. The default adds the re-send after a transport failure and a source file for each type. The default also adds the units that the lead expects from each part of the slice, and the second measure of `dot`.
- Phase: P1, plan, register.
- Test: a fixture adds `sampleable` in `test` 1.1, and each 1.0 file keeps its result. A forward file of row 3 gives `E_UNSUPPORTED` on readers of two minor versions. The docs tests of N0 compare the Q15 default with the plan.
- Status: mitigated in the design, the plan and the register (round 7).
- Round 8: R8-14 replaces "Section 47 gives the full Q15 default" and the N0 docs test. Section 54 points to the sections of the plan. R8-15 applies the test parameter to each 0.y item of a forward file.
- Round 9: R9-13 adds the marks of round 8 to Q15 and Q23 of section 47.

### R7-16 Smaller gaps: the gates of `unit` and `data`, references in copies, ids, levels and FITS

- Members: P7-05 (low), S7-10 (low), I7-11 (low), I7-12 (low), V7-06 (low), V7-08 (low), V7-09 (low).
- Evidence: argued, with one probe of a FITS header.
- Decision: mitigate.
- Failure and mitigation of each member:
  - P7-05: `unit` goes to 1.0 at the P3 gate, but P6 designs the types with the most frame content. Section 6 now gives the frame of `unit` only the unit of a subtree. The spatial part of a frame, such as an up axis, is a word of `geom`, which goes to 1.0 at the P6 gate.
  - S7-10: no rule said how a reference inside a copy resolves. Section 4 now resolves a reference to an element of the same definition to the element of the same copy. A reference outside the definition keeps its target, and the expander adds to `up` the number of scopes between the definition and the use.
  - I7-11: the function id of a parent with no id had no suffix rule. Rule 5 had no exception for a copy in a level. Section 3 now makes that id with each step of the function, the suffix included. A copy of an expansion in a level is the exception of rule 5.
  - I7-12: sections 9 and 10 said "the level" and "each lowered level of the scope". A source level of an unknown vocabulary was replaced, and an unknown `data` key had no rule. The reader now drops each lowered level of the scope. A source level of an unknown vocabulary stays as opaque data and is written back. An unknown `data` key in a lowered level follows the cache rule.
  - V7-06: an axis over `maxArrayDim` had no fallback, the values of FITS tables had no phase, and the reason of the rank rule was wrong. Section 7 and the P3 scope now give the axes-only form to an axis over `maxArrayDim`. The values of FITS binary tables come in P3. The reason of the rank rule names NumPy 1.
  - V7-08: `data` goes to 1.0 at the P3 gate while P4 runs in parallel. After the P3 gate, rule 5 of the parallel phases lets P4 only add `data` words.
  - V7-09: the drop rule gave an empty drawing when the reader cannot lower the meaning. Section 10 now drops the levels only when the reader has a lowering for the meaning of the scope. Otherwise the writer draws the known elements, with one loss record for each unknown vocabulary.
- Phase: P1, P3, P4, P6.
- Test: a definition with an edge between two of its nodes, placed twice, gives two edges between the nodes of each copy. A FITS header with an axis over `maxArrayDim` gives a model with its axes and one loss record. A 1.0 reader writes a model with a source level of an unknown vocabulary, and the level comes back unchanged.
- Status: mitigated in the design and the plan (round 7).
- Round 8: R8-15 gives the record columns one rule: P3 or P6 brings them back as a reserved name, with its design commit.

## 46. Items about the current code after round 7

These items exist today, with or without the model. They continue the tables of sections 3, 11, 18, 25, 32 and 39. Round 7 changes no status.

| Item | Source | Problem | Action | Status |
|---|---|---|---|---|
| N15 | S3-12, S3-04, S4-07 | The sanitiser has no linear run time, no element limit and no bound on SVG `use`. The image check does not apply inside SVG content. | As in section 18. Release 1.3.1 changes the sanitiser, so the item measures the cost again after that release. | Open, issue to come. Before the security gates. The plan has a row. |
| N16 | I3-06 | The `Math` functions give another last digit on Node and on Bun for some inputs. | As in section 18. | Open, issue to come. Before P2. The plan has a row. |
| N19 | Implementer, no finding ID | `dot` to `json` drops each attribute whose name starts with `_`, with no warning. | Give a warning or a loss record for each such attribute. | Open, issue #281. Before the risky slice. |

Release 1.3.0 is never published, and release 1.3.1 replaces it. PR #293 of release 1.3.1 is still open, and its scope grew during round 7. The decision record names sections and functions of that release. The plan now has a row for them: `main` holds them only after PR #293 merges (R7-06).

A current-code item went to a private note for the maintainer.

## 47. Owner questions of round 7

The design record and the plan use each lead default now. The owner can change each default at the review. Round 7 changes three defaults of earlier rounds and adds no question. Q15, Q16, Q22 and Q23 block P1.

| Q | Question | Themes | Lead default |
|---|---|---|---|
| Q15 | The numbers of the kill criterion, signed before P1 in `signatures/kill.md`. | R2-25, R3-13, R4-01, R4-17, R4-18, R5-01, R5-02, R5-13, R5-14, R6-01, R6-04, R6-16, R7-01, R7-09, R7-15 | Breaks of the core for P1b: over 5 units, from the P1 snapshot to the P1b snapshot. Breaks of the core for the slice: over 3 units, from the P1b snapshot to the end snapshot of the slice. Breaks of the base vocabularies: over 10 units, from the P1 snapshot to the end snapshot. The count of a row is the union of the units of the change records that the range between its two snapshot tags adds. A revert never lowers the count, and a fired row stays fired. The plan section "The core manifest" defines a unit, the four planned events and the worked examples. The end snapshot is the end snapshot of the slice with the highest number. `kill.md` states the units that the lead expects from each part of the slice. The pilot: one stage of 50 prompts to both hosts, with a stop under 70 of 100 or at one host under 32 of 50. One re-send follows a transport failure. After a change of the core or of a pilot vocabulary, a second run comes, and row 4 fires when either run meets a stop. `kill.md` states the go probabilities of one run and of two runs. The size: more than 3 measured types with a ratio over 16. `kill.md` names a source file for each type. A type with a cap of a keyed limit measures at the value that `kill.md` states. `kill.md` also states the least count of measured types. `dot` measures again at the end snapshot with positions. Round 8 replaces this default (section 54). |
| Q22 | Is each act of the owner a signature file with a control of the owner? | R3-32, R4-19, R7-09 | Yes. The files are `kill.md`, `go.md`, `freeze.md` and `pilot-<n>.md` in `docs/analysis/universal-model/signatures/`. A pilot file names the pre-run commit, the core version and the version of each pilot vocabulary. The control of Q23 proves each file, and the lead never merges such a pull request. |
| Q23 | Which control proves a signature, while the lead acts on GitHub with the account of the owner? | R4-19, R5-10, R6-05, R7-11 | No control protects a signature, the kill test or `ci.yml` while one account acts for both roles. The answer must protect each path that CI and the kill job run, the release tags, the releases and the publish credential. The lead acts through an account of its own, with write access and no admin role. The sessions of the lead reach GitHub only through that account, and the owner removes each connection of the owner account from them. Before `kill.md` merges, the owner creates a ruleset on `main`. The ruleset requires a pull request and the review of a code owner, and dismisses an approval after a new push. The ruleset requires the checks of `ci.yml` other than the kill job, from the GitHub Actions app, on an up-to-date branch. The ruleset forbids a force push and a delete. The owner account is the one bypass actor, in the mode "for pull requests only". `CODEOWNERS` names the owner for each path of the repository. A tag ruleset lets only the owner create, move or delete a tag `v*`, and lets no other account move or delete a tag `model-snapshot-*`. The publish credential lives in a protected environment with the owner as the required reviewer, and the environment accepts only a `v*` tag. Trusted publishing meets the requirement only when the configuration of the registry names that environment and the publish job runs in it. Immutable releases are on, or the release workflow is the one writer of a release and its assets. The answer lists each app with its permissions. No app can write the administration, the environments, the secrets or the workflows, and no app is a bypass actor. No deploy key has write access. Round 8 replaces this default (section 54). |

Q16 keeps its default of round 6.

## 48. Completeness check of round 7: ID to theme

52 IDs, each in exactly one theme.

| ID | Theme | ID | Theme | ID | Theme | ID | Theme | ID | Theme |
|---|---|---|---|---|---|---|---|---|---|
| I7-01 | R7-02 | K7-01 | R7-02 | S7-01 | R7-03 | P7-01 | R7-01 | V7-01 | R7-07 |
| I7-02 | R7-01 | K7-02 | R7-03 | S7-02 | R7-06 | P7-02 | R7-03 | V7-02 | R7-12 |
| I7-03 | R7-03 | K7-03 | R7-01 | S7-03 | R7-10 | P7-03 | R7-02 | V7-03 | R7-08 |
| I7-04 | R7-04 | K7-04 | R7-05 | S7-04 | R7-11 | P7-04 | R7-09 | V7-04 | R7-05 |
| I7-05 | R7-07 | K7-05 | R7-05 | S7-05 | R7-11 | P7-05 | R7-16 | V7-05 | R7-13 |
| I7-06 | R7-07 | K7-06 | R7-06 | S7-06 | R7-01 | P7-06 | R7-15 | V7-06 | R7-16 |
| I7-07 | R7-05 | K7-07 | R7-14 | S7-07 | R7-06 |  |  | V7-07 | R7-15 |
| I7-08 | R7-15 | K7-08 | R7-11 | S7-08 | R7-11 |  |  | V7-08 | R7-16 |
| I7-09 | R7-15 | K7-09 | R7-06 | S7-09 | R7-08 |  |  | V7-09 | R7-16 |
| I7-10 | R7-14 | K7-10 | R7-06 | S7-10 | R7-16 |  |  |  |  |
| I7-11 | R7-16 | K7-11 | R7-15 |  |  |  |  |  |  |
| I7-12 | R7-16 | K7-12 | R7-09 |  |  |  |  |  |  |
| I7-13 | R7-07 | K7-13 | R7-15 |  |  |  |  |  |  |
|  |  | K7-14 | R7-15 |  |  |  |  |  |  |

Counts by reviewer: I7 13, K7 14, S7 10, P7 6, V7 9. Total 52. Counts by severity: critical 0, high 1, medium 28, low 23.

Each finding has one of two dispositions. "Mitigated" names the section of the design record or the plan with the rule. "Open" names the phase or the owner question that must close the finding.

| ID | Severity | Theme | Disposition |
|---|---|---|---|
| P7-01 | high | R7-01 | Mitigated: section 9; plan, "The core manifest" and "Signatures" |
| P7-02 | medium | R7-03 | Mitigated: section 9 and the open risks; plan, "The core manifest" and "Signatures" |
| P7-03 | medium | R7-02 | Mitigated: section 9; plan, "The core manifest" |
| P7-04 | medium | R7-09 | Mitigated: plan, "Signatures", "The pilot" and "The kill criterion" |
| P7-05 | low | R7-16 | Mitigated: section 6 |
| P7-06 | low | R7-15 | Mitigated: section 9; plan, "The core manifest"; register, section 47 |
| K7-01 | medium | R7-02 | Mitigated: section 9; plan, "The core manifest" |
| K7-02 | medium | R7-03 | Mitigated: section 9; plan, "The core manifest" |
| K7-03 | medium | R7-01 | Mitigated: section 9; plan, "The core manifest" |
| K7-04 | medium | R7-05 | Mitigated: sections 3 and 9; plan, "The core manifest" |
| K7-05 | medium | R7-05 | Mitigated: section 9; plan, "The core manifest" |
| K7-06 | medium | R7-06 | Mitigated: sections 11 and 17 |
| K7-07 | medium | R7-14 | Mitigated: sections 10, 13 and 16; rejected options |
| K7-08 | medium | R7-11 | Open: owner question Q23, before P1. The plan, "Signatures", states the requirements of the answer, and section 47 copies them |
| K7-09 | low | R7-06 | Mitigated: section 17 |
| K7-10 | low | R7-06 | Mitigated: section 11; plan, "Current code and plan tests" |
| K7-11 | low | R7-15 | Mitigated: section 9; plan, "The core manifest" |
| K7-12 | low | R7-09 | Mitigated: plan, "Phases" (slice gate), "Signatures" and "The pilot" |
| K7-13 | low | R7-15 | Mitigated: plan, "The core manifest" |
| K7-14 | low | R7-15 | Mitigated: register, section 47 |
| S7-01 | medium | R7-03 | Mitigated: section 9 and the open risks; plan, "The core manifest". A meaning that no render path computes is an accepted risk |
| S7-02 | medium | R7-06 | Mitigated: section 11. The P4 design commit changes the list "HTML to Markdown" for each place with no safe rule |
| S7-03 | medium | R7-10 | Mitigated: section 17 |
| S7-04 | medium | R7-11 | Open: owner question Q23, before P1. The plan, "Signatures", states the requirements of the answer, and section 47 copies them |
| S7-05 | medium | R7-11 | Open: owner question Q23, before P1. The plan, "Signatures", states the requirements of the answer, and section 47 copies them |
| S7-06 | low | R7-01 | Mitigated: section 9; plan, "The core manifest" |
| S7-07 | low | R7-06 | Mitigated: section 17 |
| S7-08 | low | R7-11 | Open: owner question Q23, before P1. The plan, "Signatures", states the requirements of the answer, and section 47 copies them |
| S7-09 | low | R7-08 | Mitigated: section 15 |
| S7-10 | low | R7-16 | Mitigated: section 4 |
| I7-01 | medium | R7-02 | Mitigated: sections 9 and 10; plan, "The core manifest" |
| I7-02 | medium | R7-01 | Mitigated: section 9; plan, "The core manifest" and "Signatures" |
| I7-03 | medium | R7-03 | Mitigated: section 9; plan, "The core manifest" |
| I7-04 | medium | R7-04 | Mitigated: sections 5 and 9 and the open risks; plan, "The core manifest" |
| I7-05 | medium | R7-07 | Mitigated: section 10 |
| I7-06 | medium | R7-07 | Mitigated: sections 2 and 10 |
| I7-07 | medium | R7-05 | Mitigated: section 9; plan, "The core manifest" |
| I7-08 | low | R7-15 | Mitigated: plan, "The core manifest" |
| I7-09 | low | R7-15 | Mitigated: section 9; plan, "The core manifest" |
| I7-10 | low | R7-14 | Mitigated: sections 10, 13 and 16 |
| I7-11 | low | R7-16 | Mitigated: section 3 |
| I7-12 | low | R7-16 | Mitigated: sections 9 and 10 |
| I7-13 | low | R7-07 | Mitigated: section 10 |
| V7-01 | medium | R7-07 | Mitigated: section 10 |
| V7-02 | medium | R7-12 | Mitigated: sections 1 and 16 |
| V7-03 | medium | R7-08 | Mitigated: section 15 |
| V7-04 | medium | R7-05 | Mitigated: sections 3 and 9; plan, "The core manifest" |
| V7-05 | medium | R7-13 | Open: P2, P4, P5 and P6. Section 16 gives each group of pairs its phase, and the plan gate "Parity (from P5)" tests each pair |
| V7-06 | low | R7-16 | Mitigated: sections 7 and 17; plan, "Phases" (P3 scope). The P3 design commit states the form of the table values |
| V7-07 | low | R7-15 | Mitigated: section 9; plan, "The core manifest" |
| V7-08 | low | R7-16 | Mitigated: plan, "Parallel phases" |
| V7-09 | low | R7-16 | Mitigated: section 10 |

## Part 8: round 8

## 49. Method of round 8

Five adversaries attacked the design record and the plan of round 7 in parallel. Each adversary had the brief of round 7, with the text of round 7 as its target. Each adversary could not edit the repository. Some adversaries ran proof scripts against Node 22, Bun, git and the engine.

| Adversary | Prefix | Role | Findings | Critical | High | Medium | Low |
|---|---|---|---|---|---|---|---|
| Plan and gates | P8 | Checks that each gate and each number of the plan can be measured. | 7 | 0 | 1 | 3 | 3 |
| Consistency | K8 | Reads the design line by line for contradictions and two readings. | 9 | 0 | 1 | 2 | 6 |
| Security | S8 | Attacks the design as a hostile input, with proof scripts. | 9 | 0 | 0 | 7 | 2 |
| Implementer | I8 | Builds the core algorithms from the design text alone, on Node and on Bun. | 9 | 0 | 1 | 6 | 2 |
| Coverage and future | V8 | Writes real documents in the new form and tests later formats. | 7 | 0 | 0 | 4 | 3 |
| **Total** | | | **41** | **0** | **3** | **22** | **16** |

The lead merged the 41 findings into 15 themes, R8-01 to R8-15. The rules of section 0 apply. Round 8 had 3 high findings, so the review continues with round 9 (owner decision Q13). Round 9 attacks the text of round 8.

The three high findings have two root problems, and round 7 added both mechanisms. K8-01 and P8-01 show that the section hashes of R7-02 counted the text of the design file, not the decisions. I8-01 shows that a committed snapshot file was not tied to the tree of its tag. The lead thus took out or narrowed a mechanism before the lead added one:

- R8-01 takes the text of the design file out of the manifest and out of the count. The hash of a section only guards a link to a fix.
- R8-02 takes out the committed snapshot files. The kill job makes each snapshot again from the tree at its tag.
- Each other theme changes one rule, or records its finding as open with a phase.

The lead checked these facts:

- The branch is rebased on `main` at commit b617b07. `main` did not move during round 8.
- Release 1.3.0 is never published. Release 1.3.1 replaces it. The pull request of release 1.3.1, PR #293, is still open, and its scope grew during round 8. The latest release on GitHub is `v1.2.2`, and no tag `model-snapshot-*` exists.
- The STE check of the project accepts an HTML comment on the line before a heading, so the anchor form of R8-01 passes `repo-tools ste`. `repo-tools docs check` reads only the doc comments of the source files. The anchors of the design file are thus outside its scope.

## 50. Earlier themes after round 8

Each earlier theme gets the most pessimistic verdict of the round-8 reviewers that checked it. The column "Reviewers" names the verdict of each reviewer. The column "Closed by" names the round-8 themes that close the rest. Some earlier themes had no round-8 reviewer. Such a theme keeps its verdict of round 7, or becomes closed when each round-7 theme that closed its rest is closed now.

A reviewer can give the verdict "open, as recorded" to a part that the register already gives to a later phase or to the owner. The theme then stays partly closed, and the column "Closed by" names the phase or the owner question.

Round 8 also fixes residues of the bookkeeping of round 7 (K8-08). R4-01 and R5-01 had no line "Round 7", and each has one now. Each theme that round 8 changes has a line "Round 8".

### Round-1 themes after round 8

| Theme | Verdict after round 8 | Reviewers | Closed by |
|---|---|---|---|
| R1-01 | closed | consistency closed for the fixed versions | none needed; R8-15 covers the forward files |
| R1-02 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-03 | partly closed | security partly closed | R8-07 |
| R1-04 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-05 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-06 | closed | security closed in the text | none needed; R8-13 covers the residue of R7-06 |
| R1-07 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-08 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-09 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-10 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-11 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-12 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-13 | closed | implementer closed | none needed |
| R1-14 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-15 | partly closed | no round-8 reviewer; R7-07, R7-16 are partly closed | R8-06, R8-09, R8-15 |
| R1-16 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-17 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-18 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-19 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-20 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-21 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-22 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-23 | partly closed | implementer partly closed, as recorded | R8-15; I4-05 stays open for the P1 design commit |
| R1-24 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-25 | partly closed | no round-8 reviewer; R7-15 is partly closed | Q15; R8-14 gives the default by the sections of the plan |
| R1-26 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-27 | closed | coverage-future closed, with a note | none needed; R8-10 covers the note |
| R1-28 | closed | consistency closed | none needed |
| R1-29 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R1-30 | partly closed | no round-8 reviewer; R7-01, R7-02, R7-03, R7-04 are partly closed | R8-01, R8-02, R8-03, R8-04, R8-05, R8-12 |
| R1-31 | partly closed | no round-8 reviewer; R7-01, R7-09 are partly closed | R8-02, R8-03, R8-04, R8-14 |
| R1-32 | closed | no round-8 reviewer; closed after round 7 | none needed |

Totals: 0 open, 6 partly closed and 26 closed.

### Round-2 themes after round 8

| Theme | Verdict after round 8 | Reviewers | Closed by |
|---|---|---|---|
| R2-01 | closed | consistency closed for the fixed versions | none needed; R8-15 covers the forward files |
| R2-02 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-03 | closed | implementer closed | none needed |
| R2-04 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-05 | partly closed | security partly closed | R8-07 |
| R2-06 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-07 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-08 | closed | security closed in the text | none needed; R8-13 covers the residue of R7-06 |
| R2-09 | closed | security closed in the text | none needed; R8-13 covers the residue of R7-06 |
| R2-10 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-11 | partly closed | implementer partly closed | R8-06, R8-09 |
| R2-12 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-13 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-14 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-15 | closed | consistency closed | none needed |
| R2-16 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-17 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-18 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-19 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-20 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-21 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-22 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-23 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-24 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-25 | partly closed | implementer partly closed | R8-01, R8-02, R8-03 |
| R2-26 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-27 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-28 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-29 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-30 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-31 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-32 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-33 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-34 | closed | consistency closed | none needed |
| R2-35 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R2-36 | closed | no round-8 reviewer; closed after round 7 | none needed |

Totals: 0 open, 3 partly closed and 33 closed.

### Round-3 themes after round 8

| Theme | Verdict after round 8 | Reviewers | Closed by |
|---|---|---|---|
| R3-01 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-02 | partly closed | no round-8 reviewer; R7-10 is partly closed | R8-07 |
| R3-03 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-04 | closed | implementer closed | none needed |
| R3-05 | partly closed | implementer partly closed, as recorded | R8-15; I4-05 stays open for the P1 design commit |
| R3-06 | closed | consistency closed for the fixed versions | none needed; R8-15 covers the forward files |
| R3-07 | partly closed | no round-8 reviewer; R7-05, R7-15 are partly closed | R8-01, R8-14, R8-15 |
| R3-08 | closed | consistency closed for the fixed versions | none needed; R8-15 covers the forward files |
| R3-09 | closed | coverage-future closed, with a note; consistency closed for the fixed versions | none needed; R8-10 and R8-15 cover the residues |
| R3-10 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-11 | partly closed | implementer partly closed | R8-06, R8-09 |
| R3-12 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-13 | partly closed | no round-8 reviewer; R7-01, R7-02, R7-03, R7-04 are partly closed | R8-01, R8-02, R8-03, R8-04, R8-05, R8-12 |
| R3-14 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-15 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-16 | partly closed | security: open in the code, as recorded | item N15 |
| R3-17 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-18 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-19 | partly closed | security partly closed | R8-07 |
| R3-20 | closed | consistency closed | none needed |
| R3-21 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-22 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-23 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-24 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-25 | closed | no round-8 reviewer; each round-7 theme that closed its rest is closed now | none needed |
| R3-26 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-27 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-28 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-29 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-30 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-31 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-32 | partly closed | security partly closed | R8-02, R8-11, R8-14; the control waits for Q23 |
| R3-33 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-34 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R3-35 | closed | no round-8 reviewer; closed after round 7 | none needed |

Totals: 0 open, 8 partly closed and 27 closed.

### Round-4 themes after round 8

| Theme | Verdict after round 8 | Reviewers | Closed by |
|---|---|---|---|
| R4-01 | partly closed | plan-gates, consistency, implementer partly closed | R8-01, R8-02, R8-03, R8-15 |
| R4-02 | closed | consistency closed | none needed |
| R4-03 | partly closed | no round-8 reviewer; R7-05, R7-16 are partly closed | R8-01, R8-15 |
| R4-04 | partly closed | implementer partly closed | R8-06, R8-09 |
| R4-05 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R4-06 | closed | implementer closed | none needed |
| R4-07 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R4-08 | partly closed | implementer partly closed, as recorded | R8-15; I4-05 stays open for the P1 design commit |
| R4-09 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R4-10 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R4-11 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R4-12 | closed | security closed in the text | none needed; R8-13 covers the residue of R7-06 |
| R4-13 | open | security: open in the code | the private note; release 1.3.1 is in progress |
| R4-14 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R4-15 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R4-16 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R4-17 | partly closed | no round-8 reviewer; R7-15 is partly closed | Q15; R8-14 gives the default by the sections of the plan |
| R4-18 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R4-19 | partly closed | security partly closed | R8-02, R8-11, R8-14; the control waits for Q23 |
| R4-20 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R4-21 | closed | consistency closed | none needed |
| R4-22 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R4-23 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R4-24 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R4-25 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R4-26 | partly closed | coverage-future open for P3, as recorded | two time residues stay open for P3 |
| R4-27 | closed | consistency closed | none needed |

Totals: 1 open, 7 partly closed and 19 closed.

### Round-5 themes after round 8

| Theme | Verdict after round 8 | Reviewers | Closed by |
|---|---|---|---|
| R5-01 | partly closed | plan-gates, consistency, implementer partly closed | R8-01, R8-02, R8-03, R8-05, R8-15 |
| R5-02 | partly closed | plan-gates closed for the ends, with a residue | R8-02, R8-04 |
| R5-03 | partly closed | no round-8 reviewer; R7-16 is partly closed | R8-15 |
| R5-04 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R5-05 | partly closed | implementer partly closed | R8-06, R8-09 |
| R5-06 | closed | implementer closed | none needed |
| R5-07 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R5-08 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R5-09 | partly closed | security partly closed | R8-07 |
| R5-10 | partly closed | plan-gates open for the owner, as recorded; consistency closed in the text | R8-11; the control waits for Q23 |
| R5-11 | closed | consistency closed | none needed |
| R5-12 | closed | security closed in the text | none needed; R8-13 covers the residue of R7-06 |
| R5-13 | partly closed | no round-8 reviewer; R7-15 is partly closed | Q15; R8-14 gives the default by the sections of the plan |
| R5-14 | partly closed | plan-gates partly closed | R8-01, R8-05 |
| R5-15 | closed | consistency closed | none needed |
| R5-16 | partly closed | coverage-future open for P4, as recorded | V5-09 stays open for P4 |
| R5-17 | closed | no round-8 reviewer; closed after round 7 | none needed |

Totals: 0 open, 9 partly closed and 8 closed.

### Round-6 themes after round 8

| Theme | Verdict after round 8 | Reviewers | Closed by |
|---|---|---|---|
| R6-01 | partly closed | plan-gates, consistency, security, implementer partly closed | R8-01, R8-02, R8-03, R8-04, R8-05, R8-15 |
| R6-02 | partly closed | no round-8 reviewer; R7-05, R7-15 are partly closed | R8-01, R8-14, R8-15 |
| R6-03 | closed | consistency closed | none needed |
| R6-04 | partly closed | plan-gates closed for the ends; consistency partly closed (low) | R8-02, R8-15 |
| R6-05 | partly closed | consistency closed in the text, open for the owner; security partly closed | R8-02, R8-04, R8-11; the control waits for Q23 |
| R6-06 | closed | consistency closed | none needed |
| R6-07 | partly closed | coverage-future open for P5, as recorded; security closed in the text | R8-13; V6-10 stays open for P5 |
| R6-08 | partly closed | security partly closed | R8-07 |
| R6-09 | partly closed | security partly closed | R8-06, R8-08, R8-15 |
| R6-10 | partly closed | implementer partly closed | R8-06, R8-09 |
| R6-11 | closed | implementer closed | none needed |
| R6-12 | partly closed | no round-8 reviewer; R7-16 is partly closed, and V8-04 shows a gap of the element bound | R8-10, R8-15 |
| R6-13 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R6-14 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R6-15 | closed | no round-8 reviewer; closed after round 7 | none needed |
| R6-16 | partly closed | plan-gates partly closed (low) | R8-01, R8-14 |
| R6-17 | closed | consistency closed | none needed |

Totals: 0 open, 10 partly closed and 7 closed.

### Round-7 themes after round 8

| Theme | Verdict after round 8 | Reviewers | Closed by |
|---|---|---|---|
| R7-01 | partly closed | plan-gates, security, implementer partly closed; consistency closed | R8-02, R8-03, R8-04 |
| R7-02 | partly closed | plan-gates, consistency, security, implementer partly closed | R8-01, R8-03 |
| R7-03 | partly closed | plan-gates, security, implementer partly closed; consistency partly closed (low) | R8-01, R8-05 |
| R7-04 | partly closed | plan-gates partly closed; security closed for its scope; implementer closed, with residues | R8-05, R8-12 |
| R7-05 | partly closed | consistency, coverage-future partly closed; implementer closed, with a low residue | R8-01, R8-15 |
| R7-06 | partly closed | consistency partly closed (low); security closed in the text | R8-13 |
| R7-07 | partly closed | implementer, coverage-future partly closed | R8-06, R8-09 |
| R7-08 | partly closed | security partly closed; coverage-future closed, with a low residue | R8-06, R8-08, R8-15 |
| R7-09 | partly closed | plan-gates partly closed; consistency closed | R8-14 |
| R7-10 | partly closed | security partly closed | R8-07 |
| R7-11 | partly closed | plan-gates open for the owner, as recorded; security partly closed; consistency closed in the text | R8-02, R8-04, R8-11; the control waits for Q23 |
| R7-12 | closed | coverage-future closed, with a residue | none needed; R8-13 covers the residue |
| R7-13 | partly closed | plan-gates partly closed (low); coverage-future open for P2, P4, P5 and P6, as recorded | R8-15; each group stays open for its phase |
| R7-14 | closed | implementer, consistency closed | none needed |
| R7-15 | partly closed | plan-gates, consistency partly closed; implementer, coverage-future closed | R8-14, R8-15 |
| R7-16 | partly closed | consistency partly closed (low); plan-gates, security, implementer, coverage-future closed | R8-15 |

Totals: 0 open, 14 partly closed and 2 closed.

The two time residues of R4-26 stay open for P3, as section 29 records. R5-16 stays partly closed only for V5-09, which is open for P4. V6-10 of R6-07 stays open for P5. R4-13 stays open in the code: the private note holds it, and release 1.3.1 is in progress.

## 51. Round-8 theme index

| Theme | Title | Severity | Reviewers | Evidence | Decision | Phase | Members | Status |
|---|---|---|---|---|---|---|---|---|
| R8-01 | The section hashes count the text of the design file, not the decisions | high | 5 | proven | mitigate by removal | plan, P1 | K8-01, P8-01, I8-02, S8-04, V8-03 | Mitigated in the design and the plan (round 8); two residues are accepted |
| R8-02 | A snapshot file is not tied to the tree of its tag | high | 3 | proven | mitigate by removal | plan, P1 | I8-01, S8-02, K8-09 | Mitigated in the plan (round 8); the tag ruleset waits for Q23 |
| R8-03 | The name of a unit, reverts and splits of a check | medium | 2 | proven | mitigate | plan, P1 | I8-03, P8-02, I8-07 | Mitigated in the design and the plan (round 8) |
| R8-04 | A wrong record after the merge, and the merge method | medium | 2 | proven | mitigate | plan, P1 | P8-03, S8-01 | Mitigated in the design and the plan (round 8); squash merges wait for Q23 |
| R8-05 | A changed view or writer, and the guards of a fix and a correction | medium | 4 | proven | mitigate | plan, P1, P2 to P6 gates | P8-04, I8-04, V8-02, S8-03 | Mitigated in the design and the plan (round 8) |
| R8-06 | The digest across versions | medium | 4 | proven | mitigate | P1, P2 to P6 | V8-01, I8-05, K8-03, S8-08 | Mitigated in the design (round 8) |
| R8-07 | The content of a copy: `data` values and open slots | medium | 1 | proven | mitigate | P1, P5, P6 | S8-05 | Mitigated in the design (round 8) |
| R8-08 | The writer draws content that the validator did not check | medium | 1 | argued | mitigate | P1, P6 | S8-06 | Mitigated in the design (round 8) |
| R8-09 | The input of a chained level | medium | 1 | proven | mitigate | P1, P6 | I8-06 | Mitigated in the design (round 8); one residue is open for P6 |
| R8-10 | The element bound of one array | medium | 1 | proven | mitigate | P1, P3 | V8-04 | Mitigated in the design (round 8) |
| R8-11 | Write access and the requirements of Q23 | medium | 1 | argued | mitigate; owner question Q23 | plan, before P1 | S8-07 | Mitigated in the plan (round 8); open for the owner (Q23) |
| R8-12 | The render paths are not defined well enough | low | 1 | argued (code-cited) | mitigate | P1 | I8-08 | Mitigated in the design and the plan (round 8) |
| R8-13 | The URL forms and the lists of the engine in the manifest | low | 3 | argued (code-cited) | mitigate | P1 | S8-09, K8-05, V8-07 | Mitigated in the design and the plan (round 8) |
| R8-14 | The Q15 default and the pilot | medium | 2 | proven | mitigate | plan, pilot | K8-02, P8-05 | Mitigated in the plan and the register (round 8) |
| R8-15 | Smaller gaps and bookkeeping | low | 4 | argued | mitigate | P1, P2, P3, P5, P6 | K8-04, I8-09, K8-06, K8-07, K8-08, P8-06, P8-07, V8-05, V8-06 | Mitigated in the design, the plan and the register (round 8); V8-06 is open for P2 |

Severity summary of round 8: 2 high, 10 medium and 3 low themes. No theme is critical. Each high finding is in a high theme. R8-14 is medium because K8-02 is medium.

## 52. Round-8 themes in detail

Each theme gives its members, its evidence, the failure, the decision with its reason, the mitigation, the phase, the test and the status. A section number names a section of the design record. A line "Conflict" names a choice of the lead that differs from the proposal of a reviewer.

### R8-01 The section hashes count the text of the design file, not the decisions

- Members: K8-01 (high), P8-01 (high), I8-02 (medium), S8-04 (medium), V8-03 (medium).
- Evidence: proven. A literal model of the rules of round 7 counted 2 units for a changed default with its text, where the plan said 1. An optional add with its text counted 1, where the plan said 0. A rewording for the STE check counted 1 and needed a raised core version. One edit counted 0, 1 or 3 units, by the reading of "a section". 7 of the 14 core sections name a word of a base vocabulary, such as `graph:node`.
- Failure: R7-02 made each section of the core section an entry of the first part, with the SHA-256 of its text. The design edit that each decision needs thus counted again. Each editorial edit counted a unit and raised the core version. After the end snapshot, such an edit forced a second pilot run, and after the second run it fired row 4. The text did not define a section or the bytes of its text. The P1 generator would thus fix the count after the signature of `kill.md`.
- Decision: mitigate by removal. A rule of round 7 made the problem, so the lead took the rule out and kept only the guard of a fix.
- Conflict: K8-01 proposes that each section names the entries that it states. P8-01 and S8-04 propose a defined section that counts. The lead takes the text out of the count. Reason: the manifest already holds each decision, and a section that counts brings back the problem of R7-02.
- Conflict: V8-03 proposes a docs test that refuses base words in the core section, and fixed STE rules. The lead needs neither. Reason: the text no longer counts, so a base word or an STE fix changes no count.
- Mitigation (section 9 and the open risks; plan, sections "The core manifest" and "Signatures"):
  - The design text is not part of the manifest. A section of the design file is never a unit, never an entry and never a part of an entry. A named core rule is a unit through its parameters, its checks and its vectors only.
  - An edit of the design text alone, such as an STE fix, a typo or a new section, changes no count and no version. After the freeze, such an edit is not a break and needs no record.
  - The hash of a section has one job: the guard of a link to a fix. An anchor `<!-- rule: <name> -->` on the line before a heading of the core section marks such a section.
  - The section of an anchor starts at the line after the anchor. The section ends before the next anchor, or before the next heading of the same or a higher level. Its subsections are thus part of it.
  - The hash is the SHA-256 of the UTF-8 text of the section. Before the hash, each CRLF becomes LF, and the spaces and tabs at the end of each line go.
  - A link to a fix names one anchor. CI computes the hash at the base and at the head of the pull request, and the two must be equal. The record holds the hash. Over a row, the hash at the start tag and at the end tag must equal it too. Otherwise an erratum record must add a unit and a link to it (R8-04).
  - A record can name a unit that its diff does not show, such as a new behaviour of a check with the same parameters. A new text and its code in one pull request thus count the unit of the changed check.
  - The kill job prints each anchored section whose hash differs between the two ends of a row, and such a section never counts. After the go, the job prints each section that differs from its text at the tag of the end snapshot.
  - A lint test fails on two anchors with one name, and on a link to a fix that names no anchor.
  - A value that two sections state, such as `maxChunks` (I8-02), is no longer a problem for the count, because no section counts.
  - CI generates the manifest from the exports of `src/` only.
- Residue: a change of the generator can change the form of its output with no decision (P8-01). The records then name the changed entries, so the count is conservative. A section that moves under another heading keeps its hash when its text stays the same (S8-04). The fix test and the printed text of the section cover that case. The lead accepts both residues.
- Worked examples (plan, section "The core manifest"). Each fixture holds the edit of the design text that its decision needs, and that edit changes no count.

| Case | Core row | Base row | Adds |
|---|---|---|---|
| An edit of the core section alone: an STE fix, a typo, a new section or a reworded rule | 0 | 0 | 0 |
| A new optional core entry, with its text in the core section | 0 | 0 | 1 |
| A changed default value, such as the default `utf16` of `positionEncoding`, with its text in two sections | 1 | 0 | 0 |
| A raised default of `maxEmbeds`, with its row of the limits table | 0 | 0 | 1 |
| One change of the range check that 8 count fields share, with the text of its section | 1 | 0 | 0 |
| A new text of the section of the duplicate-key rule, and the code that follows the text, in one pull request | 1 | 0 | 0 |
| The case above in two pull requests: the link of the second to a fix is not legal over the row, and an erratum record adds the check entry | 1 | 0 | 0 |
| A fix of the JCS code to the text of its section; the section is the same at the base, at the head and at the two tags of the row | 0 | 0 | 0 |

- Phase: plan, P1 (the anchors, the lint test, the coverage check and the kill job).
- Test: the kill test holds each worked example as a fixture. A fixture that rewords a section, and a fixture that moves a section, count 0 and raise no version. A link to a fix whose section changed between the two tags of its row fails the link check of the row. The lint test fails on two anchors with one name.
- Status: mitigated in the design and the plan (round 8). The two residues are accepted.
- Round 9: R9-01 replaces the guard over a row. The hash counts at the start tag of each row, never at the end tag, and each link is checked alone. R9-02 replaces the extent and the bytes of a section with the rule `section-sha256-1`. The example of two pull requests now counts 1 at the check of the second pull request.

### R8-02 A snapshot file is not tied to the tree of its tag

- Members: I8-01 (high), S8-02 (medium), K8-09 (low).
- Evidence: proven. A model of the rules of round 7 ran a snapshot pull request while the pull request `pr-x` waited. `pr-x` merged first, and the branch of the snapshot merged with no new generation. The tagged tree held the record of `pr-x`, but the snapshot file held the old results. The kill job of the next row then failed for good. A merge commit gave two commits for "the commit that adds the line". A text sort put `slice-end-9` after `slice-end-10`, and rename detection could hide an added record.
- Failure: the snapshot was a committed file, and its tag named the commit that added its line. No test compared the file with the tree of the tag. A merge between the snapshot pull request and its tag thus put a change in one row and its result in another. Any account with write access could create a snapshot tag, and the tag names had no fixed width. The history job had two readings over a revert.
- Decision: mitigate by removal. The lead took out the committed snapshot files.
- Conflict: I8-01 proposes a test that compares the snapshot file with the tree of its tag. The lead takes out the file. Reason: the generator can make the file again at the tag, so the file is a second truth. A test of that file is a new surface.
- Mitigation (section 9 and the rejected options; plan, sections "The core manifest" and "Signatures"):
  - A snapshot is a function of one tagged commit of `main`. The generator of that commit makes it from the tree of that commit. No file holds a snapshot, and no test reads a stored snapshot.
  - The kill job checks out each tag in a work tree of its own and runs the generator of that commit. Each rule of a row reads the two tagged trees and the records, and no other commit.
  - The kill job lists the records of a row with `git diff --no-renames --diff-filter=A --name-only <start tag> <end tag> -- test/model/changes/`. The name of a record has 1 to 64 characters of `a` to `z`, `0` to `9` and `-`.
  - One workflow of `main` makes each tag `model-snapshot-*`, at the request of the lead, on the head of `main` after CI passed. No tag moves, and no tag goes away. A tag ruleset refuses each other create, each move and each delete (Q23).
  - The tags are `model-snapshot-p1`, `model-snapshot-p1b`, `model-snapshot-slice-end-01` and so on. The number has two digits, so the text order and the number order agree.
  - Before it makes a tag, the workflow runs the link check of each row that ends at the new tag. The workflow refuses the tag when such a check fails.
  - The history job fails when a committed line changes or goes away. The job also fails when the head of `main` does not hold a record that a commit of `main` added, in its first form (K8-09).
  - `go.md` names the SHA-256 of each snapshot that the generator makes at its tag.
- Worked example: the lead asks for the P1b tag while `pr-x` waits for its review. When `pr-x` merges first, the tagged tree holds `pr-x` and its record, and both count in the P1b row. When the tag comes first, both are in the slice row. A squash merge, a rebase merge and a merge commit give the same rows, because a tag names the head of a push to `main`.
- Phase: plan, P1 (the tag workflow, the history job and the kill job).
- Test: in a fixture history, a pull request merges between the request for a tag and the tag. The change and its result fall in one row. The kill job lists `slice-end-10` after `slice-end-09`. A revert that deletes and restores its record passes the history job. A fixture with a renamed record file still finds the record.
- Status: mitigated in the plan (round 8). The tag ruleset waits for Q23.
- Round 9: R9-06 defines the bytes of a snapshot and the runtime of the kill job. R9-09 fixes the order of the tags, and the workflow tags the commit that it checked.

### R8-03 The name of a unit, reverts and splits of a check

- Members: I8-03 (medium), P8-02 (medium), I8-07 (medium).
- Evidence: proven. A rename and a later change of the renamed entry counted 1 or 2, by the name that the record used. A change and its revert counted 0 in one pull request and 1 in two. A split of one shared check counted 2, and a merge of two checks counted 2. The plan said that one pull request or many give the same count, and that the revert of an add keeps the count.
- Failure: the union needs one name for each unit across records, and the text gave none. The claim of the split was false for a key that changes in two pull requests. The rule of a link to a new entry and the rule of the coverage check disagreed. The text did not define "the same check".
- Decision: mitigate. A unit is a stable key.
- Conflict: P8-02 also proposes a rule for an entry that a record of the same row added. Each later change of it in the row then counts as an add. The lead keeps the conservative rule of R7-01: an entry that goes away counts one unit, also when the same range added it. Reason: under the proposal, an optional add that a later pull request makes required counts 0. The revert of an add thus counts 1, and the plan states it.
- Conflict: I8-07 proposes that a split counts 1 for each entry of the old state whose checks change. The lead counts a split as 2. Reason: the rule is conservative and needs no list of the entries of each part.
- Mitigation (section 9; plan, section "The core manifest"):
  - Each manifest entry has a stable key. The key never changes, and no other entry takes it, also after the entry goes away. A rename changes the name of an entry, not its key. `renamedFrom` goes.
  - A rename and a later change of the renamed entry count one unit. A rename and its revert count one unit.
  - A revert names the units and the adds of its own diff. The revert of a change or a rename names the same key in `units`. The revert of a removal names the key in `adds`. The revert of an add removes the key, and that removal counts one unit, as each entry that goes away does.
  - Take the same two tagged trees and the same changes. When no stable key changes in two pull requests, each split of the changes gives the same union. When a key changes in two pull requests, the count can be higher, never lower.
  - A split of one check entry keeps the key for one part and gives the other part a new key. Each part names entries of the old state, so the split counts 2. A merge of two check entries counts 2 in the same way.
  - A changed result of a file of the old state never links to an add. The coverage check computes such an entry as a unit, so the two rules agree (I8-03).
  - The lint test fails on two check entries with the same kind and the same parameters, and on two entries with one stable key.
- Worked examples (plan, section "The core manifest"):

| Case | Core row | Base row | Adds |
|---|---|---|---|
| A rename of `basePoint` to `anchor`, then a change of the default of `anchor` in a later pull request of the same range | 1 | 0 | 0 |
| A rename of `basePoint` to `anchor`, then its revert in a later pull request of the same range | 1 | 0 | 0 |
| A changed default of `positionEncoding`, a removed core field `basePoint` and a new optional entry `array.order`, as one pull request or as three | 2 | 0 | 1 |
| A split of the range check of the 8 count fields into a check of 5 fields and a check of 3 fields | 2 | 0 | 0 |
| A new optional entry `array.order` in one pull request, and its removal or its revert in a later pull request of the same range | 1 | 0 | 1 |

- Phase: plan, P1 (the generator, the lint test and the coverage check).
- Test: the kill test holds each worked example as a fixture, as one pull request and as several. A record that names the old name of a renamed entry fails the coverage check.
- Status: mitigated in the design and the plan (round 8).
- Round 9: R9-04 reads each entry against the start tree of its row and replaces the claim of a split. R9-11 checks the keys that went away.

### R8-04 A wrong record after the merge, and the merge method

- Members: P8-03 (medium), S8-01 (medium).
- Evidence: proven. A merge commit gave two commits for one tag, by `git log -S` or by `git log --first-parent -S`. A rebase merge put one pull request on `main` as several commits with no mark. A record that the check of its pull request did not see, such as a merge past a failed check, stayed wrong for good.
- Failure: only the check of a pull request compared a record with its diff. A record that left out a unit thus never failed again. No rule could repair it, because a record never changes.
- Decision: mitigate.
- Conflict: P8-03 proposes an erratum that replaces the units of a record, with a signature file of the owner. The lead lets an erratum only add units. Reason: a repair that can remove a unit can hide a break, and the owner reviews each pull request as a code owner.
- Mitigation (section 9; plan, sections "The core manifest" and "Signatures"):
  - After each push to `main`, the history job runs the coverage check again on the diff of the push. The job uses the check code of the commit before the push. A failure makes `main` red until an erratum record merges.
  - An erratum record has a fifth field, `repairs`, with the name of an earlier record. The erratum adds units and links to that record. Nothing removes a unit or a link from a record, and a record that names too many units stays as it is.
  - The check of an erratum reads the diff of the push that added the record that it repairs.
  - The answer of Q23 allows only squash merges on `main`. The diff of a push is then the diff of one pull request. No count depends on the merge method, because each rule of a row reads only the two tagged trees (R8-02).
- Worked example: a merged record names no unit, but its diff changes the entry `chunk.length`. The check after the push fails, and the row counts 1 after the erratum (plan, section "The core manifest").
- Phase: plan, P1 (the history job and the coverage check).
- Test: a fixture `main` with a record that leaves out a unit of its push fails the history job. An erratum that adds the unit passes, and the union holds the unit. An erratum that removes a unit fails.
- Status: mitigated in the design and the plan (round 8). Squash merges wait for Q23.
- Round 9: R9-03 replaces the check after a push. The tag workflow checks each commit of its range again, and an erratum also adds to `adds`.

### R8-05 A changed view or writer, and the guards of a fix and a correction

- Members: P8-04 (medium), I8-04 (medium), V8-02 (medium), S8-03 (medium).
- Evidence: proven. After the gate of a vocabulary, a new optional field of a `json` view changed a path result of its corpus. No planned event fitted. A change of `sanitizeSvg` or of the harness of the paths did the same. A link of a fix to an unrelated section passed. A correction could remove the only nested `repeat` of the corpus. A later code change of the repeat then needed no record.
- Failure: R7-04 gave the base corpora the paths of code outside the core, but the four planned events covered only core code. CI thus failed on each legal change of a view after its gate. The events of a fix and of a correction had no test of relevance and no limit.
- Decision: mitigate.
- Conflict: V8-02 proposes to leave the version of a view out of the hash. The lead takes the event `view`. Reason: the event covers each change of a view, and a rule for one field covers only one case.
- Conflict: S8-03 proposes that the kill job prints each entry that a correction removed. The lead forbids such a removal. Reason: a correction keeps each manifest entry of its file.
- Mitigation (section 9 and the open risks; plan, sections "The core manifest" and "Signatures"):
  - A fifth planned event is `view`. A link to `view` names the changed path and the reason. The link passes only for a path result of a file of a base corpus.
  - The pull request changes no manifest entry, no vector, no stored hash and no result of a file of the core corpus. Examples are a change of a view, of the SVG writer of `draw`, of `sanitizeSvg`, of a function of a vocabulary and of the harness.
  - The event never counts, and the kill job prints each link to `view`.
  - A link to a fix names one anchor (R8-01). The pull request changes no manifest entry and changes or removes no vector. The pull request adds a fix test: a vector of a named core rule or a conformance file that names the anchor.
  - CI runs the fix test at the base of the pull request, where it fails, and at the head, where it passes.
  - A correction keeps the id, the good or bad state, the rule id, the index entry and each manifest entry of its file. No file goes away.
  - A file of the corpus of `draw` holds a current drawing level. The `svg` path thus never runs a layout engine.
- Phase: plan, P1 (the coverage check), and the gates of P2 to P6.
- Test: a fixture adds an optional field to the `graph` view after the P2 gate, and 6 files change their `json` result. CI passes with the links to `view` and fails with no link. A link to a fix whose pull request adds no failing test fails. A correction that removes a `core:use` or deletes a file fails.
- Status: mitigated in the design and the plan (round 8).
- Round 9: R9-05 narrows `view` to the view paths, and R9-01 puts each fix test into `test/model/fixes/`.

### R8-06 The digest across versions

- Members: V8-01 (medium), I8-05 (medium), K8-03 (medium), S8-08 (low).
- Evidence: proven. A reader of `chart` 1.0 and a writer of 1.1 gave two digests for a document with a new reference prop or array prop. A hand-edited level was thus stale on the older reader. A repack changed the digest of the older reader. The readings of `at` of a `core:comment` and of `view` of a source level gave two digests for one document.
- Failure: the id rule of R7-07 depended on whether the reader knows a field as a reference. Readers of two versions thus decided two sets of ids. An unknown array entered as decimal text or with the `offset` of its chunk. A `data` key and a source level of an unknown optional vocabulary had no form.
- Decision: mitigate with one 1.0 rule that does not depend on what the reader knows.
- Conflict: I8-05 proposes that each exact id text anywhere in the tree enters the input. The lead takes a closed list of fields. Reason: a text that equals an id by chance then puts that id into the input.
- Mitigation (section 10 and the rejected options):
  - An element has an id in the digest input only when a field of a closed list names it. The core 1.0 lists the fields by path. The fields are each reference and each end with its `path`, `target` of a `core:view` and `at` of a `core:comment`.
  - The list also holds `view` of a source level entry and each reference prop of the x.0 version of a required vocabulary.
  - Some data enter as stored, in JCS with the canonical texts, and never decide an id. The data are an unknown field and a field whose `since` is above the x.0 version of its item. The opaque data of row 9 of the reader table enter so too.
  - The data also hold each element and each `data` key of a vocabulary that the header does not mark `required`. Each reader applies the rule, the newest reader too.
  - A chunk reference in such data enters with its stored fields and no `offset`, and with the SHA-256 of its stored bytes. A repack thus keeps the digest.
  - A level with the origin `source` whose vocabulary the reader does not know is a source level for the digest.
  - A writer leaves out an option that a minor version added when the option has its default value.
- Phase: P1 (the rule and its vectors), P2 to P6 (the vocabularies).
- Test: the vector file of the digest input holds a document with a reference prop and an array prop of a higher `since`. The document gives one digest under the 1.0 rule and the 1.1 rule. A repack keeps the digest. A model with a `data` key and a source level of an unknown optional vocabulary keeps its drawing current.
- Status: mitigated in the design (round 8).
- Round 9: R9-07 takes out the `since` clause and the hash of the stored bytes of a chunk. Each array form enters by the array rule.

### R8-07 The content of a copy: `data` values and open slots

- Members: S8-05 (medium).
- Evidence: proven. One `svg:style` text of 60 KiB in a definition, placed 100,000 times, passed the instance count, the flattened cost and the content count. The SVG writer then copied 5.72 GiB of text.
- Failure: the list of the texts of a copy left out `data` values, so an open slot or a style text escaped the count.
- Decision: mitigate with a rule that has no list.
- Mitigation (section 17): the content of a copy is the UTF-8 bytes of each JSON string of the copy after the expansion. Keys and values count alike. A later field thus needs no new entry of a list. The content of a document counts the text of each `data` value too.
- Phase: P1, P5, P6.
- Test: a drawing model with one `svg:style` text of 60 KiB in a definition and 100,000 copies gives `E_LIMIT` that names `maxSourceBytes`. The error comes before the SVG writer runs, on Node and on Bun.
- Status: mitigated in the design (round 8).
- Round 9: R9-08 replaces the count of each JSON string with the JCS bytes of a copy.

### R8-08 The writer draws content that the validator did not check

- Members: S8-06 (medium).
- Evidence: argued. Before round 7, the reader dropped the level, so the question did not exist.
- Failure: since R7-16, a writer draws a part of a lowered level when it has no lowering for the meaning. A writer that skips an unknown element and draws its known children draws content inside an opaque subtree. Such content had no range check, no instance count and no checksum.
- Decision: mitigate. Of the two options of the lead, an opaque box and no drawing, the lead chooses no drawing.
- Mitigation (section 10 and the rejected options): the writer draws the known elements of the level outside each opaque subtree. The writer never draws an element of an unknown vocabulary or of an unknown kind, or its descendants, not even as a box. Reason: the size and the place of a box would come from content that no check read. The validator checks each element that the writer draws, as in the meaning tree.
- Phase: P1, P6.
- Test: a drawing level holds an element of an unknown optional vocabulary, with a `draw:path` and a `core:use` inside it. With no lowering of the meaning, the writer draws neither. The writer gives one loss record.
- Status: mitigated in the design (round 8).

### R8-09 The input of a chained level

- Members: I8-06 (medium).
- Evidence: proven. A recursive check of the currency threw `RangeError` on Node for a chain of 100,000 level entries and for a cycle of two entries. On Bun, the same code did not end.
- Failure: no rule said what `input` can name, and no rule forbade a cycle.
- Decision: mitigate.
- Mitigation (section 10): `input` names a lowered level entry of the same `levels` list, with a lower index. Another value gives `E_INPUT`. The inputs thus form no cycle, and one pass in list order checks them.
- Residue: a layout lowering writes one entry on each element, but `input` names one node. A drawing made from such a layout thus cannot name its input. The residue is open for P6. The freeze reserves `input` when no slice producer writes it.
- Phase: P1, P6.
- Test: bad files with an `input` that names its own entry, an entry with a higher index or a meaning element each give `E_INPUT`. A chain of three levels reads on Node and on Bun in one pass.
- Status: mitigated in the design (round 8). The residue is open for P6.
- Round 9: R9-13 places the levels of a new chain, each input before the level that names it. A layout with many entries stays open for P6.

### R8-10 The element bound of one array

- Members: V8-04 (medium).
- Evidence: proven. `new Uint8Array(2**31 + 16)` worked on Node 22 and on Bun 1.4.4. The native route drew plane 33 of a FITS cube of 8192 × 8192 × 33 values, with raised keys.
- Failure: the element bound was a core rule with no key, and its reason said that the runtimes stop at 2^31. A model route could thus not draw a cube that the native route draws, at any configuration.
- Decision: mitigate.
- Conflict: V8-04 also proposes a key for the bound of the container file. The lead keeps that bound derived from `maxArrayBytes`, which has a key. Reason: a caller can already raise it.
- Mitigation (sections 7 and 17; plan, section "The core manifest"): the element bound is the key `maxArrayElements`. Its default is 2^31 − 1, and its range goes up to 2^53 − 1. A changed default is an add. The reason of the row and of `maxArrayDim` is a bound of work, not a limit of the runtimes.
- Phase: P1, P3.
- Test: a fixture raises the default of `maxArrayElements` in a minor version and counts 0 units. A model of the cube of the probe, with the raised keys, renders plane 33 as the native route does.
- Status: mitigated in the design (round 8).
- Round 9: R9-12 corrects the reason text on Bun and computes the product of a shape with `BigInt`.

### R8-11 Write access and the requirements of Q23

- Members: S8-07 (medium).
- Evidence: argued, from the documentation of GitHub.
- Failure: the default of Q23 gives the lead account write access. Write access alone can defeat some requirements of the answer: the required checks, the snapshot tags and the releases.
- Decision: mitigate in the requirements of the answer, and keep Q23 open for the owner.
- Mitigation (plan, section "Signatures"; section 54): the answer of Q23 states how the access of the lead cannot defeat these requirements. One option is the fork model: the lead account has the read role and works from a fork, and the owner merges each pull request. The answer also states how only the release workflow makes each release.
- Phase: plan, before P1.
- Test: before `kill.md` merges, the owner checks the answer of Q23 against each requirement of the plan.
- Status: mitigated in the plan (round 8). Open for the owner (Q23), before P1.
- Round 9: R9-09 and R9-03 add the mechanism of the tag workflow and the rule on `[skip ci]` to the answer of Q23.

### R8-12 The render paths are not defined well enough

- Members: I8-08 (low).
- Evidence: argued (code-cited). The frame function of DXF calls `Math.cos` and `Math.sin`.
- Failure: the text gave no hash input for each path, no form for a copy of a `repeat` and no order of the digests. The sentence "No path calls a Math function" was false, because the float32 texts call `Math.fround`. A written id that no field names had two readings in the writer.
- Decision: mitigate.
- Mitigation (sections 5, 9 and 10; plan, section "The core manifest"):
  - `values` is a list with one entry for each array, in document order. The entry holds the JSON Pointer of the array and its physical values in C order. A value is its canonical float64 text. An `int64` or `uint64` array with `scale` 1 and a whole `offset` gives decimal texts. A masked place is `null`.
  - `expand` records a copy of a `repeat` as its use, its index and its `frame` word, so the path runs no frame function.
  - `digest` is the list of the digests of the scopes, in the document order of their roots, the outer scope first.
  - `model` is the text form that the model writer writes after a read. For a container file, the rule of the stored hash applies.
  - No expected result depends on the output of a transcendental function. `Math.fround` is exact, so the float32 texts obey the rule. A frame function, such as the frame function of DXF, never runs in a path.
  - The model writer keeps each id that the read document holds.
- Phase: P1.
- Test: the vector file holds one vector for each path. A lint finds no call of a transcendental `Math` function in the code of the paths.
- Status: mitigated in the design and the plan (round 8).
- Round 9: R9-13 gives the `values` forms of `bool`, `string`, complex and empty arrays.

### R8-13 The URL forms and the lists of the engine in the manifest

- Members: S8-09 (low), K8-05 (low), V8-07 (low).
- Evidence: argued (code-cited). The live sets of the two functions are in `src/svg/safe.ts`.
- Failure: a generator that reads the URL forms from the live functions makes a later security fix of a function a core break. The record said that the P1 design commit adds the image rule, but the list of release 1.3.1 already states it. The text did not say which list checks a `url` prop that is neither a link nor an image. "The format names, the MIME types and the limit keys" could be read as the lists of the engine. The cut of a list at 8 items was a core rule.
- Decision: mitigate.
- Mitigation (sections 11 and 17; plan, section "The core manifest"):
  - The closed list of URL forms of the manifest is a frozen copy in `src/`, apart from `linkUrlAllowed` and `imageUrlAllowed`. A later engine release can change the two functions, and the manifest stays the same.
  - When the list "HTML to Markdown" of the release that the P1 design commit names does not name `imageUrlAllowed`, the commit adds the name.
  - The `url` check accepts a form of either list, and each writer filters a value by its use.
  - The first part holds only the keys of the limits table of section 17 and the formats `model` and `scng`. The stage limits of `LIMITS` and the other output formats are not entries.
  - The cut of a list at 8 items is an engine output rule.
- Phase: P1.
- Test: the fixture of R7-06 removes a scheme from the engine function. The 1.0 corpus stays green, and the generated manifest does not change. A fixture stage with a new key gives an empty diff of the manifest.
- Status: mitigated in the design and the plan (round 8).
- Round 9: R9-13 corrects the tag of the cut of a list in the limits table to R8-13. The engine design on `main` names `imageUrlAllowed`, so the condition of the P1 design commit goes.

### R8-14 The Q15 default and the pilot

- Members: K8-02 (medium), P8-05 (low).
- Evidence: proven for the pilot numbers. Take one difficulty for each prompt and a correlation of 0.3. The go probability of two runs at a true rate of 70 % is then 0.363, not 0.276.
- Failure: section 47 called its Q15 default full, but it left out four items of the plan. The N0 test that R7-15 named did not exist. The two runs of the pilot share their prompts. A third pilot file cleared the compare of the kill job, and `unit` was not a pilot vocabulary.
- Decision: mitigate by removal of the copy. Section 54 gives the Q15 default by the sections of the plan, so the register and the plan cannot drift.
- Conflict: K8-02 proposes a docs test that compares the defaults of the register with the plan. The lead takes out the copy. Reason: a pointer needs no test.
- Mitigation (plan, sections "Signatures", "The pilot" and "The kill criterion"; section 54):
  - Section 54 names the thresholds of the rows and points to the sections of the plan for the rest. The register no longer says that it holds the full default, and R7-15 no longer names an N0 docs test.
  - The kill job fails when a third pilot file exists.
  - `kill.md` states the go probabilities of two runs with the same prompts, at a correlation of 0.3. The values are about 0.008, 0.363 and 0.768 at true rates of 60, 70 and 75 %.
  - `unit` is a pilot vocabulary when a prompt of the pre-run commit holds a unit code.
- Phase: plan, pilot.
- Test: a fixture with `pilot-3.md` fails the kill job. The pilot test computes the numbers of two runs from the correlation that `kill.md` states.
- Status: mitigated in the plan and the register (round 8).
- Round 9: R9-13 adds the marks of round 8 to section 47 and states the pilot numbers over a range of correlations.

### R8-15 Smaller gaps and bookkeeping

- Members: K8-04 (low), I8-09 (low), K8-06 (low), K8-07 (low), K8-08 (low), P8-06 (low), P8-07 (low), V8-05 (low), V8-06 (low).
- Evidence: argued.
- Decision: mitigate each member, apart from V8-06, which is open for P2.
- Failure and mitigation of each member:
  - K8-04, I8-09: a forward file of `test` read with no test parameter, so a raise of the core 0.y version changed its result. A core file with a unit code named `unit` in its header. The test parameter now applies to each 0.y item of a forward file. `test` declares the frozen unit table as its own unit table, so a core file names `test`, never `unit`, also after the P3 gate.
  - K8-06: the container part held the core steps of the check order and the charge of 96 bytes for each `string` value. The check order of the container part now names the core checks as one step, and the charge is a core rule.
  - K8-07: two phases designed the record columns `byteOffset` and `byteStride`. Section 9 now says that P3 or P6 brings them back as a reserved name, with its design commit.
  - K8-08: residues of the bookkeeping of round 7. R4-01 and R5-01 now have a line "Round 7", and the line "Round 8" of R6-01 names item 1. The mitigation of R7-08 names section 15, and R7-02 and the disposition of I7-01 name sections 9 and 10. R7-06 puts its docs test in N0. The N0 row of the plan names PR #293, and section 9 names the `svg` path of `draw`.
  - P8-06: the parity gate named no normaliser for most formats. The plan now names the PDF normaliser of `test/support/pdf-inspect.ts`. A format with no named normaliser stays native only until a phase names one, and the molecule rasters stay native until P6. The gate cells of P5 and P6 name five tests.
  - P8-07: the security gates have no snapshot, so their changes count in the slice row. `kill.md` states the units that the lead expects from the security gates. A section with no rule needs no link of its own, because a record can name a unit that its diff does not show (R8-01). A stray snapshot tag cannot exist (R8-02).
  - V8-05: the pre-count counted the `decodedLength` of a chunk in a place that the reader does not interpret. Such a chunk now adds only its stored bytes, as a part of the file length.
  - V8-06: a wider set of target kinds of a role is none of the three sorts of a minor version. The finding is open for P2, before the gate of `graph`. A later core minor version can add a `since` for each member of such a set, with no break.
- Phase: P1, P2, P3, P5, P6.
- Test: a raise of the core 0.y version changes no result of a forward file of `test`. A fixture raises `unit` to 2.0, and the core corpus stays green. A fixture changes the charge for a `string` value, counts 1 unit and raises only the core version. A container vector at the limit, with its arrays in an unknown optional field, reads on a reader of the minor version below.
- Status: mitigated in the design, the plan and the register (round 8). V8-06 is open for P2.
- Round 9: R9-13 gives P2 the corpus files of `test/corpus/mermaid-browser/`. V8-06 stays open for P2.

## 53. Items about the current code after round 8

These items exist today, with or without the model. They continue the tables of sections 3, 11, 18, 25, 32, 39 and 46. Round 8 changes no status.

| Item | Source | Problem | Action | Status |
|---|---|---|---|---|
| N15 | S3-12, S3-04, S4-07 | The sanitiser has no linear run time, no element limit and no bound on SVG `use`. The image check does not apply inside SVG content. | As in section 18. Release 1.3.1 changes the sanitiser, so the item measures the cost again after that release. | Open, issue to come. Before the security gates. The plan has a row. |
| N16 | I3-06 | The `Math` functions give another last digit on Node and on Bun for some inputs. | As in section 18. | Open, issue to come. Before P2. The plan has a row. |
| N19 | Implementer, no finding ID | `dot` to `json` drops each attribute whose name starts with `_`, with no warning. | Give a warning or a loss record for each such attribute. | Open, issue #281. Before the risky slice. |

Release 1.3.0 is never published, and release 1.3.1 replaces it. PR #293 of release 1.3.1 is still open, and its scope grew again during round 8. The decision record names sections and functions of that release, and `main` holds them only after PR #293 merges (R7-06).

A current-code item went to a private note for the maintainer.

## 54. Owner questions of round 8

The design record and the plan use each lead default now. The owner can change each default at the review. Round 8 changes the defaults of Q15 and Q23 and adds no question. Q15, Q16, Q22 and Q23 block P1. The plan holds the full text of each default, and this section gives a summary (R8-14).

| Q | Question | Themes | Lead default |
|---|---|---|---|
| Q15 | The numbers of the kill criterion, signed before P1 in `signatures/kill.md`. | R2-25, R3-13, R4-01, R4-17, R4-18, R5-01, R5-02, R5-13, R5-14, R6-01, R6-04, R6-16, R7-01, R7-09, R7-15, R8-01, R8-02, R8-03, R8-04, R8-14 | Breaks of the core for P1b: over 5 units, from the P1 snapshot to the P1b snapshot. Breaks of the core for the slice: over 3 units, from the P1b snapshot to the end snapshot of the slice. Breaks of the base vocabularies: over 10 units, from the P1 snapshot to the end snapshot. The pilot: one stage of 50 prompts to both hosts, with a stop under 70 of 100 or at one host under 32 of 50. The size: more than 3 measured types with a ratio over 16. The plan gives the rest of the default, and this row is not the full default (R8-14). The section "The core manifest" defines a unit, the count of a row, the five planned events and the worked examples. The sections "Signatures", "The pilot" and "The kill criterion" give the snapshots, the pilot runs and the size rules. Round 9 replaces this default (section 61). |
| Q22 | Is each act of the owner a signature file with a control of the owner? | R3-32, R4-19, R7-09 | Yes, as in section 47. |
| Q23 | Which control proves a signature, while the lead acts on GitHub with the account of the owner? | R4-19, R5-10, R6-05, R7-11, R8-02, R8-04, R8-11 | The plan, section "Signatures", gives the full default. Round 8 adds three requirements of the answer. The ruleset on `main` allows only squash merges (R8-04). A tag ruleset lets only the tag workflow of `main` create a tag `model-snapshot-*`, and refuses each other create, each move and each delete of such a tag (R8-02). Write access alone can defeat some requirements: the required checks, the snapshot tags and the releases. The answer states how the access of the lead cannot do so. One option is the fork model: the lead account has the read role and works from a fork, and the owner merges each pull request. The answer also states how only the release workflow makes each release (R8-11). Round 9 replaces this default (section 61). |

Q16 keeps its default of round 6.

## 55. Completeness check of round 8: ID to theme

41 IDs, each in exactly one theme.

| ID | Theme | ID | Theme | ID | Theme | ID | Theme | ID | Theme |
|---|---|---|---|---|---|---|---|---|---|
| I8-01 | R8-02 | K8-01 | R8-01 | S8-01 | R8-04 | P8-01 | R8-01 | V8-01 | R8-06 |
| I8-02 | R8-01 | K8-02 | R8-14 | S8-02 | R8-02 | P8-02 | R8-03 | V8-02 | R8-05 |
| I8-03 | R8-03 | K8-03 | R8-06 | S8-03 | R8-05 | P8-03 | R8-04 | V8-03 | R8-01 |
| I8-04 | R8-05 | K8-04 | R8-15 | S8-04 | R8-01 | P8-04 | R8-05 | V8-04 | R8-10 |
| I8-05 | R8-06 | K8-05 | R8-13 | S8-05 | R8-07 | P8-05 | R8-14 | V8-05 | R8-15 |
| I8-06 | R8-09 | K8-06 | R8-15 | S8-06 | R8-08 | P8-06 | R8-15 | V8-06 | R8-15 |
| I8-07 | R8-03 | K8-07 | R8-15 | S8-07 | R8-11 | P8-07 | R8-15 | V8-07 | R8-13 |
| I8-08 | R8-12 | K8-08 | R8-15 | S8-08 | R8-06 |  |  |  |  |
| I8-09 | R8-15 | K8-09 | R8-02 | S8-09 | R8-13 |  |  |  |  |

Counts by reviewer: I8 9, K8 9, S8 9, P8 7, V8 7. Total 41. Counts by severity: critical 0, high 3, medium 22, low 16.

Each finding has one of two dispositions. "Mitigated" names the section of the design record or the plan with the rule. "Open" names the phase or the owner question that must close the finding.

| ID | Severity | Theme | Disposition |
|---|---|---|---|
| P8-01 | high | R8-01 | Mitigated: section 9 and the open risks; plan, "The core manifest" and "Signatures". The change of the form of the generator is an accepted residue |
| P8-02 | medium | R8-03 | Mitigated: section 9; plan, "The core manifest" |
| P8-03 | medium | R8-04 | Mitigated: section 9; plan, "The core manifest" and "Signatures". Squash merges wait for Q23 |
| P8-04 | medium | R8-05 | Mitigated: section 9 and the open risks; plan, "The core manifest" and "Signatures" |
| P8-05 | low | R8-14 | Mitigated: plan, "Signatures", "The pilot" and "The kill criterion"; register, section 54 |
| P8-06 | low | R8-15 | Mitigated: plan, "Phases" and "Gates". Each group of pairs stays open for its phase (R7-13) |
| P8-07 | low | R8-15 | Mitigated: plan, "The core manifest" and "Signatures" |
| K8-01 | high | R8-01 | Mitigated: section 9 and the open risks; plan, "The core manifest" and "Signatures" |
| K8-02 | medium | R8-14 | Mitigated: register, sections 52 and 54 |
| K8-03 | medium | R8-06 | Mitigated: section 10 |
| K8-04 | low | R8-15 | Mitigated: plan, "The core manifest" |
| K8-05 | low | R8-13 | Mitigated: sections 11 and 17; plan, "Current code and plan tests" |
| K8-06 | low | R8-15 | Mitigated: section 15; plan, "The core manifest" |
| K8-07 | low | R8-15 | Mitigated: section 9 |
| K8-08 | low | R8-15 | Mitigated: section 9; plan, "Phases"; register, sections 45 and 48 and the lines "Round 7" and "Round 8" |
| K8-09 | low | R8-02 | Mitigated: plan, "The core manifest" |
| S8-01 | medium | R8-04 | Mitigated: section 9; plan, "The core manifest" and "Signatures" |
| S8-02 | medium | R8-02 | Mitigated: plan, "The core manifest" and "Signatures". The tag ruleset waits for Q23 |
| S8-03 | medium | R8-05 | Mitigated: section 9; plan, "The core manifest" |
| S8-04 | medium | R8-01 | Mitigated: section 9; plan, "The core manifest". A moved section with the same text is an accepted residue |
| S8-05 | medium | R8-07 | Mitigated: section 17 |
| S8-06 | medium | R8-08 | Mitigated: section 10; rejected options |
| S8-07 | medium | R8-11 | Open: owner question Q23, before P1. The plan, "Signatures", states the requirement, and section 54 copies it |
| S8-08 | low | R8-06 | Mitigated: section 10 |
| S8-09 | low | R8-13 | Mitigated: section 11 |
| I8-01 | high | R8-02 | Mitigated: section 9 and the rejected options; plan, "The core manifest" and "Signatures" |
| I8-02 | medium | R8-01 | Mitigated: plan, "The core manifest" |
| I8-03 | medium | R8-03 | Mitigated: section 9; plan, "The core manifest" |
| I8-04 | medium | R8-05 | Mitigated: section 9; plan, "The core manifest" |
| I8-05 | medium | R8-06 | Mitigated: section 10; rejected options |
| I8-06 | medium | R8-09 | Mitigated: section 10. A layout with many entries is open for P6 |
| I8-07 | medium | R8-03 | Mitigated: plan, "The core manifest" |
| I8-08 | low | R8-12 | Mitigated: sections 5, 9 and 10; plan, "The core manifest" |
| I8-09 | low | R8-15 | Mitigated: plan, "The core manifest" |
| V8-01 | medium | R8-06 | Mitigated: section 10 |
| V8-02 | medium | R8-05 | Mitigated: section 9 and the open risks; plan, "The core manifest" |
| V8-03 | medium | R8-01 | Mitigated: section 9; plan, "The core manifest" |
| V8-04 | medium | R8-10 | Mitigated: sections 7 and 17; plan, "The core manifest" |
| V8-05 | low | R8-15 | Mitigated: section 15 |
| V8-06 | low | R8-15 | Open: P2, before the gate of `graph` |
| V8-07 | low | R8-13 | Mitigated: plan, "The core manifest" |

## Part 9: round 9

## 56. Method of round 9

Five adversaries attacked the design record and the plan of round 8 in parallel. Each adversary had the brief of round 8, with the text of round 8 as its target. Each adversary could not edit the repository. Some adversaries ran proof scripts against Node 22, Bun, git and the engine.

| Adversary | Prefix | Role | Findings | Critical | High | Medium | Low |
|---|---|---|---|---|---|---|---|
| Plan and gates | P9 | Checks that each gate and each number of the plan can be measured. | 12 | 0 | 0 | 6 | 6 |
| Consistency | K9 | Reads the design line by line for contradictions and two readings. | 9 | 0 | 0 | 3 | 6 |
| Security | S9 | Attacks the design as a hostile input, with proof scripts. | 8 | 0 | 0 | 6 | 2 |
| Implementer | I9 | Builds the core algorithms from the design text alone, on Node and on Bun. | 11 | 0 | 1 | 5 | 5 |
| Coverage and future | V9 | Writes real documents in the new form and tests later formats. | 9 | 0 | 0 | 4 | 5 |
| **Total** | | | **49** | **0** | **1** | **24** | **24** |

The lead merged the 49 findings into 13 themes, R9-01 to R9-13. The rules of section 0 apply. Round 9 had 1 high finding, so the stop rule of owner decision Q13 is not met.

Owner decision of round 9: On 2026-12-18 the owner paused the review after round 9. The documents are a draft. The stop rule of Q13 is not met: round 9 found one high finding (I9-01). The text mitigates it, but no later round checked the mitigation. The review resumes with round 10 before phase P1 starts.

The high finding comes from a mechanism of round 8. R8-01 made the hash of a section the guard of a link to a fix over a row. The guard compared the hash at both tags of the row. Four mediums of other reviewers attack the same guard. The lead thus took out or narrowed a mechanism before the lead added one:

- R9-01 takes out the comparison at the end tag and the clause "no other legal link". Each link to a fix is checked alone, at the start tag of each row that holds its record.
- R9-03 takes out the check code of the commit before the push and the state "red until an erratum merges". The tag workflow checks each commit of its range again.
- R9-04 takes out the old state of each pull request as the base of a unit, and the special rules of a revert. Each rule reads the start tree of the row.
- R9-05 narrows the event `view` to the view paths.
- R9-07 takes out the `since` clause of the digest input and the hash of the stored bytes of a chunk.
- Each other theme changes one rule, or records its finding as open with a phase.

The lead checked these facts:

- The branch is rebased on `main` at commit 38ad8dc. PR #293 of release 1.3.1 merged into `main` during round 9, so the sections of release 1.3.1 that the record names are on `main`. Release 1.3.1 is not published yet. The repository has no tag `v1.3.1` and no tag `model-snapshot-*`.
- The engine design on `main` names `imageUrlAllowed`. `src/dxf/expand.ts` holds `MAX_DXF_TEXT_BYTES`, and `test/corpus/mermaid-browser/` holds six corpus files.
- A model of the rule of the start tree ran 20,000 random histories on Node and on Bun. No split of the changes lowered a count. When no key changed in two pull requests, each split gave the same counts. The rule of the old state of round 8 gave another count in 509 such histories.
- A literal model of the hash rule `section-sha256-1` kept the hash of a parent section for a new nested anchor and for CRLF line ends. A `#` line in a fenced code block was not a heading. An STE edit changed only the hash of its own section.
- A second model of the pilot gave the numbers of two runs of P9-11 within 0.005.

## 57. Earlier themes after round 9

Each earlier theme gets the most pessimistic verdict of the round-9 reviewers that checked it. The column "Reviewers" names the verdict of each reviewer. The column "Closed by" names the round-9 themes that close the rest. Some earlier themes had no round-9 reviewer. Such a theme keeps its verdict of round 8, or becomes closed when each round-8 theme that closed its rest is closed now.

A reviewer can give the verdict "open, as recorded" to a part that the register already gives to a later phase or to the owner. The theme then stays partly closed, and the column "Closed by" names the phase or the owner question.

Round 9 also fixes residues of the bookkeeping of round 8 (K9-05). Q15 and Q23 of section 47 have the mark of round 8 now. Each theme that round 9 changes has a line "Round 9".

### Round-1 themes after round 9

| Theme | Verdict after round 9 | Reviewers | Closed by |
|---|---|---|---|
| R1-01 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-02 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-03 | partly closed | no round-9 reviewer; R8-07 is partly closed | R9-08 |
| R1-04 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-05 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-06 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-07 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-08 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-09 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-10 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-11 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-12 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-13 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-14 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-15 | partly closed | no round-9 reviewer; R8-06, R8-09 are partly closed | R9-07, R9-13 |
| R1-16 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-17 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-18 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-19 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-20 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-21 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-22 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-23 | partly closed | implementer partly closed, as recorded | I4-05 stays open for the P1 design commit |
| R1-24 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-25 | partly closed | no round-9 reviewer; R8-14 is partly closed | R9-13; Q15 |
| R1-26 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-27 | closed | coverage-future closed | none needed |
| R1-28 | closed | consistency closed | none needed |
| R1-29 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R1-30 | partly closed | no round-9 reviewer; R8-01, R8-02, R8-03, R8-04, R8-05, R8-12 are partly closed | R9-01, R9-02, R9-03, R9-04, R9-05, R9-06, R9-09, R9-11, R9-13 |
| R1-31 | partly closed | no round-9 reviewer; R8-02, R8-03, R8-04, R8-14 are partly closed | R9-03, R9-04, R9-06, R9-09, R9-11, R9-13 |
| R1-32 | closed | no round-9 reviewer; closed after round 8 | none needed |

Totals: 0 open, 6 partly closed and 26 closed.

### Round-2 themes after round 9

| Theme | Verdict after round 9 | Reviewers | Closed by |
|---|---|---|---|
| R2-01 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-02 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-03 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-04 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-05 | partly closed | no round-9 reviewer; R8-07 is partly closed | R9-08 |
| R2-06 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-07 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-08 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-09 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-10 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-11 | partly closed | implementer partly closed | R9-07, R9-13 |
| R2-12 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-13 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-14 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-15 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-16 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-17 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-18 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-19 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-20 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-21 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-22 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-23 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-24 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-25 | partly closed | implementer partly closed | R9-01, R9-03, R9-04 |
| R2-26 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-27 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-28 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-29 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-30 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-31 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-32 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-33 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-34 | closed | consistency closed | none needed |
| R2-35 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R2-36 | closed | no round-9 reviewer; closed after round 8 | none needed |

Totals: 0 open, 3 partly closed and 33 closed.

### Round-3 themes after round 9

| Theme | Verdict after round 9 | Reviewers | Closed by |
|---|---|---|---|
| R3-01 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-02 | partly closed | no round-9 reviewer; R8-07 is partly closed | R9-08 |
| R3-03 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-04 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-05 | partly closed | implementer partly closed, as recorded | I4-05 stays open for the P1 design commit |
| R3-06 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-07 | partly closed | no round-9 reviewer; R8-01, R8-14 are partly closed | R9-01, R9-02, R9-06, R9-13 |
| R3-08 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-09 | closed | coverage-future closed | none needed |
| R3-10 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-11 | partly closed | implementer partly closed | R9-07, R9-13 |
| R3-12 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-13 | partly closed | no round-9 reviewer; R8-01, R8-02, R8-03, R8-04, R8-05, R8-12 are partly closed | R9-01, R9-02, R9-03, R9-04, R9-05, R9-06, R9-09, R9-11, R9-13 |
| R3-14 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-15 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-16 | partly closed | security: open in the code, as recorded | item N15 |
| R3-17 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-18 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-19 | partly closed | no round-9 reviewer; R8-07 is partly closed | R9-08 |
| R3-20 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-21 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-22 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-23 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-24 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-25 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-26 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-27 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-28 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-29 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-30 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-31 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-32 | partly closed | no round-9 reviewer; R8-02, R8-11, R8-14 are partly closed | R9-06, R9-09, R9-13; the control waits for Q23 |
| R3-33 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-34 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R3-35 | closed | no round-9 reviewer; closed after round 8 | none needed |

Totals: 0 open, 8 partly closed and 27 closed.

### Round-4 themes after round 9

| Theme | Verdict after round 9 | Reviewers | Closed by |
|---|---|---|---|
| R4-01 | partly closed | plan-gates, consistency, implementer partly closed | R9-01, R9-03, R9-04 |
| R4-02 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R4-03 | partly closed | no round-9 reviewer; R8-01 is partly closed | R9-01, R9-02, R9-06 |
| R4-04 | partly closed | implementer partly closed | R9-07, R9-13 |
| R4-05 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R4-06 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R4-07 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R4-08 | partly closed | implementer partly closed, as recorded | I4-05 stays open for the P1 design commit |
| R4-09 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R4-10 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R4-11 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R4-12 | closed | security closed in the text | none needed |
| R4-13 | open | security: open in the code | the private note; PR #293 is merged, and release 1.3.1 is not published yet |
| R4-14 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R4-15 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R4-16 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R4-17 | partly closed | no round-9 reviewer; R8-14 is partly closed | R9-13; Q15 |
| R4-18 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R4-19 | partly closed | no round-9 reviewer; R8-02, R8-11, R8-14 are partly closed | R9-06, R9-09, R9-13; the control waits for Q23 |
| R4-20 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R4-21 | closed | consistency closed | none needed |
| R4-22 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R4-23 | closed | no round-9 reviewer; closed after round 8 | none needed; R9-12 gives `maxChunks` a key |
| R4-24 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R4-25 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R4-26 | partly closed | coverage-future open for P3, as recorded | two time residues stay open for P3 |
| R4-27 | closed | consistency closed | none needed |

Totals: 1 open, 7 partly closed and 19 closed.

### Round-5 themes after round 9

| Theme | Verdict after round 9 | Reviewers | Closed by |
|---|---|---|---|
| R5-01 | partly closed | plan-gates, consistency, implementer partly closed | R9-01, R9-03, R9-04, R9-05 |
| R5-02 | partly closed | plan-gates partly closed | R9-09 |
| R5-03 | closed | no round-9 reviewer; each round-8 theme that closed its rest is closed now | none needed |
| R5-04 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R5-05 | partly closed | implementer partly closed | R9-07, R9-13 |
| R5-06 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R5-07 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R5-08 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R5-09 | partly closed | no round-9 reviewer; R8-07 is partly closed | R9-08 |
| R5-10 | partly closed | plan-gates open for the owner, as recorded; consistency closed in the text, open for the owner | R9-09; the control waits for Q23 |
| R5-11 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R5-12 | closed | security closed in the text | none needed |
| R5-13 | partly closed | no round-9 reviewer; R8-14 is partly closed | R9-13; Q15 |
| R5-14 | partly closed | plan-gates partly closed | R9-06, R9-13 |
| R5-15 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R5-16 | partly closed | coverage-future open for P4, as recorded | V5-09 stays open for P4 |
| R5-17 | closed | no round-9 reviewer; closed after round 8 | none needed |

Totals: 0 open, 8 partly closed and 9 closed.

### Round-6 themes after round 9

| Theme | Verdict after round 9 | Reviewers | Closed by |
|---|---|---|---|
| R6-01 | partly closed | plan-gates, consistency, implementer partly closed | R9-01, R9-03, R9-04, R9-05 |
| R6-02 | partly closed | no round-9 reviewer; R8-01, R8-14 are partly closed | R9-01, R9-02, R9-06, R9-13 |
| R6-03 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R6-04 | partly closed | plan-gates partly closed; consistency closed | R9-09 |
| R6-05 | partly closed | consistency closed in the text, open for the owner | R9-03, R9-09; the control waits for Q23 |
| R6-06 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R6-07 | partly closed | coverage-future open for P5, as recorded; security closed in the text | V6-10 stays open for P5 |
| R6-08 | partly closed | no round-9 reviewer; R8-07 is partly closed | R9-08 |
| R6-09 | partly closed | no round-9 reviewer; R8-06 is partly closed | R9-07 |
| R6-10 | partly closed | implementer partly closed | R9-07, R9-13 |
| R6-11 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R6-12 | closed | coverage-future closed | none needed; R9-12 covers the product of a shape |
| R6-13 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R6-14 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R6-15 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R6-16 | closed | plan-gates closed | none needed; R9-01 covers the new residue P9-01 |
| R6-17 | closed | consistency closed | none needed |

Totals: 0 open, 8 partly closed and 9 closed.

### Round-7 themes after round 9

| Theme | Verdict after round 9 | Reviewers | Closed by |
|---|---|---|---|
| R7-01 | partly closed | plan-gates, implementer partly closed | R9-03, R9-04, R9-09 |
| R7-02 | partly closed | plan-gates, consistency, implementer partly closed | R9-02, R9-04, R9-06, R9-11 |
| R7-03 | partly closed | plan-gates, implementer partly closed; consistency closed | R9-01, R9-05, R9-10 |
| R7-04 | partly closed | plan-gates partly closed; implementer closed for its scope | R9-05, R9-13 |
| R7-05 | closed | consistency closed | none needed |
| R7-06 | closed | security closed in the text | none needed |
| R7-07 | partly closed | implementer partly closed | R9-07 |
| R7-08 | partly closed | no round-9 reviewer; R8-06 is partly closed | R9-07 |
| R7-09 | closed | plan-gates closed, with a low residue; consistency closed | none needed; R9-13 covers the residue P9-11 |
| R7-10 | partly closed | no round-9 reviewer; R8-07 is partly closed | R9-08 |
| R7-11 | partly closed | plan-gates open for the owner, as recorded; consistency closed in the text, open for the owner | R9-03, R9-09; the control waits for Q23 |
| R7-12 | closed | coverage-future closed | none needed |
| R7-13 | partly closed | plan-gates partly closed, as recorded; coverage-future open for P2, P4, P5 and P6, as recorded | R9-13; each group stays open for its phase |
| R7-14 | closed | no round-9 reviewer; closed after round 8 | none needed |
| R7-15 | closed | plan-gates, consistency closed | none needed; R9-13 adds the marks of section 47 |
| R7-16 | closed | consistency, coverage-future closed | none needed |

Totals: 0 open, 9 partly closed and 7 closed.

### Round-8 themes after round 9

| Theme | Verdict after round 9 | Reviewers | Closed by |
|---|---|---|---|
| R8-01 | partly closed | plan-gates, consistency, implementer partly closed; security closed for its scope; coverage-future partly closed | R9-01, R9-02, R9-06 |
| R8-02 | partly closed | plan-gates, security partly closed; consistency closed, with low residues; implementer closed for I8-01, S8-02 and K8-09 | R9-06, R9-09; the tag ruleset waits for Q23 |
| R8-03 | partly closed | plan-gates, implementer partly closed; consistency partly closed (low) | R9-04, R9-11 |
| R8-04 | partly closed | plan-gates, security, implementer partly closed; consistency partly closed (low) | R9-03 |
| R8-05 | partly closed | plan-gates, consistency, security, implementer, coverage-future partly closed | R9-01, R9-05 |
| R8-06 | partly closed | security, implementer, coverage-future partly closed; consistency closed for K8-03 | R9-07 |
| R8-07 | partly closed | security, implementer partly closed | R9-08 |
| R8-08 | closed | security closed | none needed |
| R8-09 | partly closed | implementer partly closed; security closed for cycles; coverage-future partly closed, with a residue open for P6 | R9-13; the hand edit of a layout with many entries stays open for P6 |
| R8-10 | closed | plan-gates closed for the plan; implementer closed, with a low residue; coverage-future closed, with new low items | none needed; R9-12 covers the residues |
| R8-11 | partly closed | plan-gates open for the owner, as recorded; security partly closed, open for the owner | R9-03, R9-09; the control waits for Q23 |
| R8-12 | partly closed | consistency, implementer partly closed (low) | R9-13 |
| R8-13 | closed | consistency, security, coverage-future closed | none needed; R9-13 corrects the tag of the residue |
| R8-14 | partly closed | plan-gates partly closed (low); consistency closed in section 54, with a low residue | R9-13 |
| R8-15 | partly closed | plan-gates, consistency, implementer closed; coverage-future closed for V8-05 and open for P2 for V8-06, as recorded | V8-06 stays open for P2 |

Totals: 0 open, 12 partly closed and 3 closed.

## 58. Round-9 theme index

| Theme | Title | Severity | Reviewers | Evidence | Decision | Phase | Members | Status |
|---|---|---|---|---|---|---|---|---|
| R9-01 | The guard of a link to a fix over a row | high | 4 | proven | mitigate by removal | plan, P1 | I9-01, P9-01, K9-01, S9-05, S9-03, P9-09, P9-12 | Mitigated in the design and the plan (round 9); one residue is accepted; no later round checked the mitigation |
| R9-02 | The hash rule of a section and the life of an anchor | medium | 3 | proven | mitigate | plan, P1 | I9-02, P9-08, K9-09 | Mitigated in the plan (round 9) |
| R9-03 | The record check after a push | medium | 4 | proven | mitigate by narrowing | plan, P1, before P1 | P9-03, I9-03, S9-01, K9-08 | Mitigated in the design and the plan (round 9); the control of a commit message waits for Q23 |
| R9-04 | The base of a unit and the claim of a split | medium | 3 | proven | mitigate by narrowing | plan, P1 | P9-02, K9-04, I9-07 | Mitigated in the design and the plan (round 9) |
| R9-05 | The event `view` | medium | 5 | proven | mitigate by narrowing | plan, P1, P2 to P6 gates | P9-04, I9-04, S9-04, K9-03, V9-02 | Mitigated in the design and the plan (round 9) |
| R9-06 | The generator, the runtime and the bytes of a snapshot | medium | 4 | proven | mitigate | plan, P1 | P9-05, I9-10, V9-07, K9-06 | Mitigated in the plan (round 9); one residue is accepted |
| R9-07 | The digest of known and unknown data | medium | 3 | proven | mitigate by removal | P1, P2 to P6 | K9-02, V9-01, V9-03, I9-06 | Mitigated in the design and the plan (round 9); two residues are accepted |
| R9-08 | The copy count leaves out numbers | medium | 3 | proven | mitigate | P1, P5, P6 | V9-04, I9-05, S9-06 | Mitigated in the design (round 9); one residue is accepted |
| R9-09 | The order and the origin of the snapshot tags | medium | 3 | proven | mitigate; owner question Q23 | plan, P1, before P1 | P9-06, I9-09, S9-08 | Mitigated in the plan (round 9); the protected environment and the mechanism wait for Q23 |
| R9-10 | A unit that the row already counts | medium | 1 | proven | mitigate; accept the residue | plan, P1 | S9-02 | Mitigated in the plan (round 9); one residue is accepted |
| R9-11 | Stable keys that come back | low | 2 | proven | mitigate | plan, P1 | P9-07, V9-08 | Mitigated in the plan (round 9); one residue is accepted |
| R9-12 | Limits: chunks, buffers and the product of a shape | low | 2 | proven | mitigate | P1, P6 | V9-05, V9-06, I9-11 | Mitigated in the design and the plan (round 9) |
| R9-13 | Smaller gaps and bookkeeping | low | 5 | argued; proven for P9-11, I9-08 and S9-07 | mitigate | P1, P2, P6, pilot | K9-05, K9-07, P9-10, P9-11, I9-08, S9-07, V9-09 | Mitigated in the design, the plan and the register (round 9) |

Severity summary of round 9: 1 high, 9 medium and 3 low themes. No theme is critical. The high finding is in the high theme R9-01. No severity is lowered.

## 59. Round-9 themes in detail

Each theme gives its members, its evidence, the failure, the decision with its reason, the mitigation, the phase, the test and the status. A section number names a section of the design record. A line "Conflict" names a choice of the lead that differs from the proposal of a reviewer.

### R9-01 The guard of a link to a fix over a row

- Members: I9-01 (high), P9-01 (medium), K9-01 (medium), S9-05 (medium), S9-03 (medium), P9-09 (low), P9-12 (low).
- Evidence: proven. A git model of the rules of round 8 ran a text pull request, then a code pull request with a link to a fix. A third record of the row had a legal link for the same result, so the row counted 0, where the plan said 1. The control without that record refused the tag. In other models, an STE edit of a section after a fix made the tag workflow refuse the next tag. An erratum then had to add a unit. A copy of any changed file, with a new id and the anchor, passed as a fix test.
- Failure: R8-01 made the hash of a section the guard of a link to a fix over a row. The rule compared the hash at the start tag and at the end tag. A changed result failed only when no other legal link covered it. The design-first rule of AGENTS.md and squash merges make a change of meaning two pull requests: the text, then the code. The guard thus let such a change count 0 when another record linked the same result. The same guard counted a later editorial edit of the section as a unit, against the claim of R8-01. The fix test could pass for each change of behaviour.
- Decision: mitigate by removal. The lead took out the comparison at the end tag and the clause "no other legal link". Each link to a fix is checked alone, at the start tag of each row that holds its record.
- Conflict: S9-05 proposes to compare the hash at the base of the fix and at the end tag only. The lead compares at the start tag. Reason: the guard must find a text change between the start tag and the fix. A comparison at the end tag counts a later editorial edit.
- Conflict: S9-03 proposes that the corpus index names the anchor of each file at the base. The lead does not add the rule. Reason: the index then needs a new field and its own checks. The anchor of a file still does not prove the cause of a change. The fix test stays as evidence, and the review of the owner is the control.
- Mitigation (section 9 and the open risks; plan, sections "The core manifest" and "Signatures"):
  - A link to a fix names an anchor and the hash rule `section-sha256-1`, and the record holds the hash.
  - CI computes the hash at the base and at the head of the pull request. Both must equal the stored hash.
  - The hash must also equal the hash of the section at the start tag of each row that holds the record. The anchor must exist there. After `model-snapshot-p1`, that tag is `model-snapshot-p1`. After `model-snapshot-p1b`, the tags are `model-snapshot-p1b` and `model-snapshot-p1`.
  - The check of the pull request, the check of its push, the tag workflow and the kill job apply the same rule. Nothing compares the hash at an end tag.
  - Each link to a fix is checked alone. The legal link of another record never makes it legal. A link that is not legal fails until an erratum of the same record adds a unit and a link to it.
  - For a link to a fix, the kill job reads only the record and the tree of the start tag (P9-12). The job trusts each other link to the checks of its pull request, its push and the tag workflow. The link check of a row covers a core file and a base file in each row (S9-05).
  - A fix test is a file of `test/model/fixes/` that names the anchor. A fix test is never an add, a vector of a named core rule or a conformance file (P9-09). CI runs the test with the harness of the head, against the code of `src/` at the base and at the head.
  - The kill job prints each link to a fix with its section text at the start tag, its fix test and its changed results. The job prints the diff of the core section between the two tags of a row, and the diff never counts.
- Residue: no mechanical check can prove that a fix serves the section of its anchor (S9-03). The fix test is evidence, and the owner reviews each printed link. The lead accepts the residue.
- Worked examples (plan, section "The core manifest"):

| Case | Core row | Base row | Adds |
|---|---|---|---|
| A fix of the JCS code to the text of its section. The section does not change, and 6 good files get a new hash. | 0 | 0 | 0 |
| A new text of the section of the duplicate-key rule and the code that follows it, in one pull request | 1 | 0 | 0 |
| The case above in two pull requests: the text, then the code with a link to a fix | 1 | 0 | 0 |
| The case above, and a third pull request with a legal fix of the JCS code that changes the result of the same file | 1 | 0 | 0 |
| A fix in P1b, then in the slice an STE edit, a new subsection, a new anchor or another name of the anchor of its section | 0 | 0 | 0 |
| An STE edit of a section in P1b, then a fix in the slice that names the section | 1 | 0 | 0 |
| An edit of the core section alone: an STE fix, a typo, a new section or a reworded rule | 0 | 0 | 0 |

- Phase: plan, P1 (the hash rule, the lint test, the coverage check, the tag workflow and the kill job).
- Test: the kill test holds each worked example as a fixture. The text-then-code fixture counts 1, with and without a second legal link for the same result. The fixture with a fix in P1b and a later STE edit counts 0, and the tag workflow makes the next tag.
- Status: mitigated in the design and the plan (round 9). One residue is accepted. No later round checked the mitigation, because the owner paused the review after round 9.

### R9-02 The hash rule of a section and the life of an anchor

- Members: I9-02 (medium), P9-08 (low), K9-09 (low).
- Evidence: proven. A model ran four readings of the extent of a section, and one edit changed the hash in some readings only. A `#` line in a fenced code block ended a section for a line scanner. A section with and without a final LF gave two hashes. After an anchor got a new name, the lint found the old name in an old record for good.
- Failure: the text of round 8 did not define the extent of a nested anchor or the headings in a fenced code block. The text did not define the trailing blank lines or the final LF. The kill job computes a hash years after its record, so a later fix of the hash code made each old link illegal. The lint read each record, so an anchor that a record names could never move or go.
- Decision: mitigate.
- Mitigation (plan, section "The core manifest"):
  - The hash rule has the id `section-sha256-1`, and a record names the id. A new rule gets a new id, and the kill job keeps the code of each old id.
  - An anchor is a line that is exactly `<!-- rule: <name> -->`, before an ATX heading of the core section and outside a fenced code block. A heading is an ATX heading outside a fenced code block, as CommonMark reads it.
  - A section starts at its heading line and ends before the next heading of the same or a higher level. An anchored subsection stays a part of its parent.
  - The input of the hash removes each anchor line, so a new anchor keeps each hash. Each CRLF becomes LF, and the spaces and tabs at the end of each line go. The trailing blank lines go, and the input ends with one LF.
  - The P1 design commit puts an anchor before each heading of the core section, and no such heading starts with a number. The lint fails on two anchors with one name, on a heading with no anchor and on a heading that starts with a number.
  - The test holds one vector for each clause of the rule. These vectors are files of the test tools, not vectors of a named core rule.
  - The lint of the anchor of a link reads only the records that a pull request adds (K9-09). After its row, an anchor can move, get another name or go.
- Phase: plan, P1.
- Test: the vectors of the hash rule. A fixture with a nested anchor, a `#` line in a fenced code block and CRLF line ends gives the hash of its vector. A fixture removes an anchor that an old record names, and the lint passes.
- Status: mitigated in the plan (round 9).

### R9-03 The record check after a push

- Members: P9-03 (medium), I9-03 (medium), S9-01 (medium), K9-08 (low).
- Evidence: proven. In git models, a record left out a unit, and the check of its push failed. The next push was green, the tag came, and the row counted no unit for the change. The erratum then landed in the next row. A pull request that changed the check code and the manifest together failed the check of its push for good. An erratum could not repair `adds`. A text such as `[skip ci]` in a squash message can skip the run of a push.
- Failure: the check after a push had no state. The next push turned `main` green, and the tag workflow needed only a green head. An erratum counted in the row that added its file, so a late erratum moved a unit to another row. The check code of the commit before the push could not read a new form of a record.
- Decision: mitigate by narrowing. The lead took out "the check code of the commit before the push" and the state "red until an erratum merges". The tags hold the state.
- Conflict: I9-03 proposes that the history job checks each failed push again until an erratum merges. The lead puts the check into the tag workflow. Reason: the tag workflow already reads the range of the new tag, and the tags are the only state.
- Mitigation (section 9; plan, sections "The core manifest" and "Signatures"):
  - The check of a push uses the check code and the generator of the pushed commit. A failure makes that run red.
  - Before it makes a tag, the tag workflow checks each commit of `main` after the previous tag, up to the commit that it tags. The workflow uses the code of the commit that it tags and refuses the tag on a failure. For `model-snapshot-p1`, the range is empty.
  - The record of a commit and its errata in the range must hold each unit and each add of the diff of the commit. Each changed result needs a link, and each link to a fix must be legal. A commit that changes the manifest, a vector or an expected result with no record fails.
  - A text of a commit message, such as `[skip ci]`, can skip the run of a push, but not the tag workflow. The answer of Q23 states how no such text skips a required check (section 61).
  - An erratum adds units, adds and links (K9-08). For a commit with no record, `repairs` holds the id of the commit. The check of `adds` fails only when `adds` leaves out an add.
  - An erratum counts in the row whose range adds its file. The tag workflow refuses a tag while a commit of its range fails, so the erratum lands in the range of its record. The kill job prints each erratum with the row of its record.
- Worked example: a merged record leaves out `chunk.length`, and a later push is clean. The check of the push fails, and the next green run does not hide it. The tag workflow refuses the next tag. The erratum adds the unit in the same range, so the core row counts 1.
- Phase: plan, P1 (the history job and the tag workflow); before P1 (Q23).
- Test: a fixture history has a record that leaves out a unit, then a clean push. The tag workflow refuses the tag. After the erratum, the unit counts in the same row. A fixture with `[skip ci]` in the message of the bad merge gives the same result. A pull request that changes the check code and the manifest passes the check of its push.
- Status: mitigated in the design and the plan (round 9). The control of a commit message waits for Q23.

### R9-04 The base of a unit and the claim of a split

- Members: P9-02 (medium), K9-04 (low), I9-07 (low).
- Evidence: proven. A model of the rules of round 8 counted 0 units for a new kind with a required field in one pull request. Two pull requests counted 1. Three new kinds with two required fields each, in later pull requests, counted 6 and fired row 1. The same two trees gave 0 as one pull request. Two lines of the plan gave two counts for a check that gains a new field. Two other lines gave two dispositions for the revert of a removal.
- Failure: the rules of a unit read "the old state" of each pull request, so the split of the changes decided the count. The claim "each split gives the same union" was false, and two pairs of rules disagreed.
- Decision: mitigate by narrowing. Each rule reads the start tree of the row of the record, not the base of each pull request. The special rules of a revert go.
- Conflict: P9-02 proposes that the kill job drops a unit whose owner is not in the start tree. The lead classifies against the start tree in each check. Reason: one rule in each check needs no second pass in the kill job.
- Mitigation (section 9; plan, section "The core manifest"):
  - The start tree of a core entry of the P1b range is the tree of `model-snapshot-p1`. For the slice range, the start tree is the tree of `model-snapshot-p1b`. For a base entry, the start tree is the tree of `model-snapshot-p1`. Before `model-snapshot-p1`, the start tree is the base of the pull request. After the go, the start tree is the tree of the end snapshot.
  - An entry of the start tree that a diff changes, removes or brings back counts one unit. A change is a change of a fact that the manifest holds for the entry, not of the derived list of its checks.
  - An entry that the start tree does not hold is a part of an add, also after a later change in the row. Three exceptions count one unit. The first is a new required entry of a kind or a header of the start tree. The second is a check entry whose list names an entry of the start tree. The third is a link of a changed result of a file of the start tree. The exceptions stay, so a split never hides a new required field of a kind of the start tree.
  - Sometimes the only change of a check entry of the start tree is new entries in its list. When the start tree holds none of them, the change is a part of their add. This rule wins over the rule of a changed entry (I9-07).
  - A revert names the units and the adds that the coverage check computes.
  - The claim of a split is now: a split never lowers the core count or the base count. When no stable key changes in two pull requests, each split gives the same counts. The adds of a split can be more.
- Worked examples (plan, section "The core manifest"):

| Case | Core row | Base row | Adds |
|---|---|---|---|
| A new optional entry `array.order` in one pull request, and its removal in a later pull request of the same range | 0 | 0 | 1 |
| A new optional entry in one pull request, and a change of its default in a later pull request of the same range | 0 | 0 | 1 |
| A new optional field of a kind of the start tree, and a later pull request that makes it required | 1 | 0 | 1 |
| A new kind in one pull request, and a required field of it in a later pull request | 0 | 0 | 2 |

- Phase: plan, P1 (the coverage check and the kill job).
- Test: the kill test holds each worked example as one pull request and as several. The core count and the base count are the same, and only the adds can differ. A fixture of the revert of a removal passes the coverage check.
- Status: mitigated in the design and the plan (round 9).

### R9-05 The event `view`

- Members: P9-04 (medium), I9-04 (medium), S9-04 (medium), K9-03 (medium), V9-02 (medium).
- Evidence: proven. In three models, a change of core code that only a file of a base corpus showed linked to `view` and counted 0. A change of the expander changed only the `expand` result of a `draw` file and counted 0 in each row. After the 1.0 gate, a new `byUse` resolver and another empty-list flag counted 0 and raised no version.
- Failure: `view` passed for each path result of a file of a base corpus, the four core paths included. A change of an entry was only a new name, type, required mark, default or formula. Most facts of a definition and the functions of a vocabulary were thus outside the manifest.
- Decision: mitigate by narrowing.
- Conflict: P9-04 and S9-04 propose a list of core modules. The lead uses the manifest in JCS and the folder of each vocabulary. Reason: the generator already computes the manifest, and a list of modules can go stale.
- Mitigation (sections 9 and 16 and the open risks; plan, section "The core manifest"):
  - `view` passes only for a result of a view path. A view path is the `json` path of a file of a base corpus, or the `svg` path of a `draw` file. The four core paths never take `view`.
  - The pull request changes no stored hash, no vector and no result of a core path. The generator of the head makes the same manifest in JCS at the base and at the head.
  - Each vocabulary keeps its definition file and its engine functions in one folder of `src/`, which the P1 design commit names. From the 1.0 gate of a vocabulary, `view` fails when the pull request changes a file of that folder. A changed function counts one base unit at the entry that names it.
  - A base entry holds each fact that its definition declares (section 8), so a change of such a fact is a unit.
  - A change of the harness of a path is a correction, with no change of `src/`. A change of the expander that shows only in the `expand` result of a `draw` file counts 1. The record names the rule of the expansion order.
  - The reason of the event: the views and the SVG writer are outputs of the model, not rules of it. After the views leave experimental, the semver rules of the engine decide each change of a view (Q19).
- Phase: plan, P1; the gates of P2 to P6.
- Test: a fixture changes the digest code, and only the `digest` result of a `graph` file changes. The link to `view` fails. After the 1.0 gate of `draw`, a fixture changes a resolver, and the link to `view` fails.
- Status: mitigated in the design and the plan (round 9).

### R9-06 The generator, the runtime and the bytes of a snapshot

- Members: P9-05 (medium), I9-10 (low), V9-07 (low), K9-06 (low).
- Evidence: proven. In a model, a fix of the type printer alone gave no unit or two units. The result depended on the generator that ran on each tree. The gate test compared the generator of the head with the generator of the end tag, and 2 of 2 entries differed with no decision.
- Failure: no rule said which generator makes each tree of a comparison, or the bytes of a snapshot. The kill job ran old generators with the runtime of the current CI. The gate test needed a stored snapshot and the full history in a job that checks out at depth 1. The tag workflow could tag a later head than the commit that it checked.
- Decision: mitigate.
- Mitigation (plan, sections "Phases", "The core manifest" and "Signatures"):
  - Each comparison runs one generator on both trees. The check of a pull request runs the generator of its head on the base, the head and the start tree. The kill job runs the generator of the end tag on both tags. When that generator cannot read the start tree, the job fails and prints why, and the owner decides.
  - A comparison reads the entries by stable key and by value in JCS, never the bytes of a file.
  - The bytes of a snapshot are the JCS text of one object with its parts. The SHA-256 of `go.md` covers these bytes, from the generator of the tag under the runtime of that tag.
  - The kill job installs the runtime that the CI files of the end tag name, with the packages of its lockfile. The gate test of the pilot, the go and the freeze runs in the kill job.
  - The kill job makes snapshots again until the core freeze, or until a later phase that `kill.md` names (V9-07). After that, the job only checks `kill-results.json` against `go.md`.
  - The tag workflow reads the commit id of the head once, checks that commit and tags it (K9-06).
- Residue: a new form of a value in the output of the generator is a change of the entry, and the records name it. An example is a new text of a number. The lead accepts the residue.
- Phase: plan, P1 (the generator, the kill job and the tag workflow).
- Test: two runs of the kill job at one tag give one SHA-256. A fixture changes only the printer of the generator, and the count stays the same. A merge during the tag workflow leaves the tag on the checked commit.
- Status: mitigated in the plan (round 9). One residue is accepted.

### R9-07 The digest of known and unknown data

- Members: K9-02 (medium), V9-01 (medium), V9-03 (medium), I9-06 (medium).
- Evidence: proven. Probes gave 3 digests for 4 storage forms of one array of a later field. A ragged face list gave 3 digests for 3 forms. A BPMN model gave two digests, by the reading of the closed list or of the `since` rule. A swap of two ids behind a later reference kept the digest. A number of a later field in a form that is not canonical gave two digests on a 1.0 reader and a 1.1 reader.
- Failure: R8-06 put each field whose `since` is above the x.0 version into the data that enter as stored. At version 0.y, x.0 is 0.0, so each field entered as stored. A chunk in such data entered with the hash of its stored bytes, so a codec or an inline write changed the digest. The closed list and the `since` rule disagreed for a field that the freeze reserves and a later version brings back.
- Decision: mitigate by removal. The lead took out the `since` clause and the hash of the stored bytes of a chunk.
- Conflict: V9-03 proposes that each id that the document writes enters the input. The lead keeps the closed list. Reason: R8-06 made the closed list so that each reader computes one digest.
- Mitigation (sections 10 and 15, the rejected options and the open risks; plan, sections "Gates" and "The core manifest"):
  - Each known field has the form of the model writer. Three sorts of data enter as stored. The first is an unknown field, and the second is the opaque data of the last row of the reader table. The third is the data of a vocabulary that the header does not mark `required`.
  - Each array form enters by the array rule, also in data that enter as stored. The array enters with its fields and the SHA-256 of its canonical decoded bytes. An inline, a chunked, a coded and a repacked array thus give one digest.
  - The digest decodes such a chunk in blocks and counts the decoded bytes against `maxArrayBytes`. An unknown codec, `dtype` or layout, or a chunk over that bound, makes each lowered level of the scope "not checked": neither current nor stale. A writer keeps such a level with its stored digest and draws it, with one warning.
  - The closed list names `ref` and `path` of each end, `target` of a `core:view`, `at` of a `core:comment` and `view` of a source level entry. The list also names each reference prop of version M.0 of a required vocabulary at major version M. At major version 0, each reference prop of its version is in the list.
  - A field of the list decides at each version, also after the freeze reserves it and a later version brings it back. A reference `{up, id}` decides the id of its target in the input of the target scope, when that input holds the reference.
  - The stored hash of a container vector covers a chunk that no reader decodes with its stored fields and the SHA-256 of its stored bytes.
- Residue: a host can write a later field in another form than the model writer. An older reader then gets another digest and lowers again, with a loss record. A swap of the ids of two elements behind a reference prop of a later minor version keeps the digest. The lead accepts both residues.
- Phase: P1 (the digest and its vectors); P2 to P6.
- Test: the vector file of the digest input holds one array of a later field in four storage forms, with one digest. A BPMN vector with `core:view` and `level.view` in core 1.1 gives one digest. An unknown codec gives "not checked" and one warning.
- Status: mitigated in the design and the plan (round 9). Two residues are accepted.

### R9-08 The copy count leaves out numbers

- Members: V9-04 (medium), I9-05 (medium), S9-06 (medium).
- Evidence: proven. A `data` list of 100,000 numbers in a definition, placed 249,660 times, counted 42 bytes for each copy. The SVG writer then wrote 46.5 GiB of text. One inline array of 1 MiB, placed 1,000 times, passed each count and gave about 1 GiB of SVG text. Two builds of the count disagreed at the limit on the reading of "keys and values alike".
- Failure: R8-07 counted each JSON string of a copy, so a number, an inline array and a chunked array were not content. The ids of the copies differ in length, so the count before the expansion had no exact value. The content of a document left out `url` values and `unitText`.
- Decision: mitigate.
- Mitigation (section 17):
  - The content of a copy is the JCS bytes of the subtree of its definition, with each number and literal. The content also holds the decoded bytes of each chunk that the subtree names. A resolved `byUse` value counts with the JCS bytes of its value.
  - The writer sums the content with saturating products over the use graph, against `maxSourceBytes`, before it expands.
  - The content of a document adds `url` values and `unitText`. Ids and type strings do not count there, and `maxModelBytes` bounds them.
- Residue: the ids of the copies are longer than the ids of the definition. The flattened cost and the id grammar of 1,024 characters bound them. The lead accepts the residue.
- Phase: P1, P5, P6.
- Test: a drawing model has one numeric `data` list of 1 MiB in a definition and 10,000 copies. The model gives `E_LIMIT` that names `maxSourceBytes` before the writer runs, on Node and on Bun.
- Status: mitigated in the design (round 9). One residue is accepted.

### R9-09 The order and the origin of the snapshot tags

- Members: P9-06 (medium), I9-09 (low), S9-08 (low).
- Evidence: proven. In two models, `slice-end-01` came before `p1b`. The command of the plan then listed no record for row 2, and row 1 held each unit of the slice. A tag cannot move or go, so the wrong order stays.
- Failure: the lead alone chose the time and the order of the tags, and no rule checked the name or the ancestry. The bypass list of a ruleset names roles, teams and apps, not a workflow file. "Only the tag workflow" was thus not a setting.
- Decision: mitigate; owner question Q23.
- Mitigation (plan, sections "The core manifest" and "Signatures"):
  - `kill.md` fixes the list of the tag names and its order.
  - The tag workflow refuses a name that is not the next name of the list. The workflow also refuses a commit that does not descend from the previous tag.
  - The workflow runs in a protected environment with the owner as the required reviewer, so the owner approves the time of each tag.
  - The kill job fails on a tag that is not in the list or is out of its order. The job also fails on a tag that does not descend from the previous tag.
  - The answer of Q23 names the mechanism that lets only the tag workflow make such a tag (section 61).
- Phase: plan, P1; before P1 (Q23).
- Test: a fixture asks for `slice-end-01` before `p1b`, and the workflow refuses it. A tag out of the order of `kill.md` fails the kill job.
- Status: mitigated in the plan (round 9). The protected environment and the mechanism wait for Q23.

### R9-10 A unit that the row already counts

- Members: S9-02 (medium).
- Evidence: proven. A row counted the id function once. A later record named that unit for a new behaviour of the duplicate-key check with the same parameters, and linked each changed result to it. The row stayed at 1, where an honest record gave 2.
- Failure: the text said that an extra unit only raises the count. A unit that the union already holds adds nothing, so a second decision can hide behind it. The kill job did not print the links to a unit.
- Decision: mitigate; accept the residue.
- Conflict: S9-02 proposes a rule for a link to a unit that the diff does not show. The link then needs a failing test and an entry in the corpus index. The lead does not add the rule. Reason: the index then needs a new field for each unit, and this round removes mechanisms first. The print shows the case to the owner.
- Mitigation (plan, section "The core manifest"): the text now says "an extra unit never lowers the count". The kill job prints each record with its units and the files that link to each unit.
- Residue: a record can name a unit that the row already counts, for a second decision. The owner reviews the print. The lead accepts the residue.
- Phase: plan, P1 (the kill job).
- Test: the fixture of S9-02 prints the second record with its unit and the files that link to the unit.
- Status: mitigated in the plan (round 9). One residue is accepted.

### R9-11 Stable keys that come back

- Members: P9-07 (low), V9-08 (low).
- Evidence: proven. A pull request removed `k4`, a later one gave `k4` to a new entry, and a third changed its default. Each check passed, and row 1 counted 1 unit for two decisions.
- Failure: the lint read one manifest, so the lint could not find a key that came back on another entry.
- Decision: mitigate.
- Conflict: V9-08 proposes a committed list of retired keys. The lead computes the keys from the committed manifest files, as P9-07 proposes. Reason: a list is a stored state that each pull request must keep, and the committed files already hold each key of each version.
- Mitigation (plan, section "The core manifest"):
  - A key is a literal of `src/`, never a value that the generator makes from a name.
  - The lint reads the committed files of `test/model/manifests/` in the order of their versions. A key that one file holds and a later file of its part does not hold went away. The lint fails when a later file or the live manifest holds such a key again.
  - A reserved entry keeps its key in the manifest, so its return is not such a case.
- Residue: a key that goes away and comes back between two committed files is not found. The key is a literal of `src/`, so the review of the pull request sees the reuse. The lead accepts the residue.
- Phase: plan, P1.
- Test: the fixture of P9-07, with a committed file between the removal and the reuse, fails the lint.
- Status: mitigated in the plan (round 9). One residue is accepted.

### R9-12 Limits: chunks, buffers and the product of a shape

- Members: V9-05 (low), V9-06 (low), I9-11 (low).
- Evidence: proven. A glb with 33,000 meshes renders natively, and its model needs 66,000 chunks, over 65,536. Bun 1.4.4 refused one `ArrayBuffer` of 2^32 + 1 bytes, and Node made it. A product that saturates at 2^53 − 1 let the shape `[2^31 − 1, 2^31 − 1, 2^31 − 1]` pass at the top of the range of `maxArrayElements`.
- Failure: `maxChunks` had no key, for the reason that R8-10 dropped for elements. The reason text of R8-10 was false on Bun, and no rule mapped the refusal of the runtime to `E_LIMIT`. "Saturating products" did not say where a product saturates.
- Decision: mitigate.
- Mitigation (sections 15 and 17; plan, section "The core manifest"):
  - `maxChunks` is a key of the limits table, with the default 65,536 and a range up to 2^24. P1 confirms the range. A changed default is an add.
  - A `RangeError` of the runtime for an allocation gives `E_LIMIT` that names `maxArrayBytes`. The reason text names the bound of Bun 1.4.4.
  - The check of `maxArrayElements` computes the exact product of the shape with `BigInt`.
- Phase: P1, P6.
- Test: a model with 66,000 chunks passes with a raised `maxChunks`. A deflate chunk with a `decodedLength` over 2^32 gives `E_LIMIT` on Bun and a stated result on Node, never `E_INTERNAL`. The shape above gives `E_LIMIT` at the top of the range.
- Status: mitigated in the design and the plan (round 9).

### R9-13 Smaller gaps and bookkeeping

- Members: K9-05 (low), K9-07 (low), P9-10 (low), P9-11 (low), I9-08 (low), S9-07 (low), V9-09 (low).
- Evidence: argued, and proven for P9-11, I9-08 and S9-07.
- Decision: mitigate.
- Failure and mitigation of each member:
  - K9-05: section 47 had no mark "Round 8 replaces this default" for Q15 and Q23. The limits table gave the cut of a list in a message the tag R8-15, but R8-13 holds that change. Section 47 now has the marks, and the tag is R8-13. Section 47 keeps "the four planned events" as the text of round 7.
  - K9-07: the `values` path had no form for `bool`, `string`, complex and empty arrays. The plan now gives each form. A number is its canonical float64 text as a JSON string, and a complex value is a list of two texts. An array with no values gives an entry with no key `values`. The entries follow the order of the arrays in the JCS text, and each entry holds the `dtype`.
  - P9-10: the `json` paths that a 1.0 gate adds are new results, not changed results, so they need no link. The example of the P2 gate passes as one commit.
  - P9-11: the pilot numbers of two runs assumed a run-to-run correlation of 0.3. At 0.65, the go probability of two runs is 0.016 at 60 %, 0.417 at 70 % and 0.797 at 75 %. At 0.86, the numbers are 0.025, 0.462 and 0.820. `kill.md` states this range.
  - I9-08: a new lowering of a chain writes its levels from the index of the first replaced entry. Each input comes before the level that names it. The digest input of a chained level is the whole level entry of L. The comparison of the options fills each absent option with its default.
  - S9-07: the engine computes the digest input of each input level once for each render, and each level that names it reuses the result. The row "Digest time" holds the shape of many level entries that name one input.
  - V9-09: a domain vocabulary at its 1.0 release joins the second part of the manifest. The vocabulary gets a committed entry file and the break check of CI.
- The lead also gives P2 the corpus files of `test/corpus/mermaid-browser/` for the Mermaid types that need a browser (R7-13).
- Phase: P1, P2, P6, pilot.
- Test: the vector file of the paths holds one vector for each data-type group and for an array with no values. A two-step lowering again over a stale one-step drawing reads back valid. The benchmark shape of many levels on one input finishes under its bound on Node and on Bun. A fixture domain vocabulary at 1.0 removes a prop, and CI fails.
- Status: mitigated in the design, the plan and the register (round 9).

## 60. Items about the current code after round 9

These items exist today, with or without the model. They continue the tables of sections 3, 11, 18, 25, 32, 39, 46 and 53. Round 9 changes no status.

| Item | Source | Problem | Action | Status |
|---|---|---|---|---|
| N15 | S3-12, S3-04, S4-07 | The sanitiser has no linear run time, no element limit and no bound on SVG `use`. The image check does not apply inside SVG content. | As in section 18. Release 1.3.1 changes the sanitiser, and its PR #293 is merged. The item thus measures the cost again on `main`. | Open, issue to come. Before the security gates. The plan has a row. |
| N16 | I3-06 | The `Math` functions give another last digit on Node and on Bun for some inputs. | As in section 18. | Open, issue to come. Before P2. The plan has a row. |
| N19 | Implementer, no finding ID | `dot` to `json` drops each attribute whose name starts with `_`, with no warning. | Give a warning or a loss record for each such attribute. | Open, issue #281. Before the risky slice. |

Release 1.3.0 is never published, and release 1.3.1 replaces it. PR #293 of release 1.3.1 merged into `main` during round 9 (R7-06). `main` thus holds the sections and functions of that release that the decision record names. Release 1.3.1 is not published yet.

A current-code item went to a private note for the maintainer. A fix is in PR #293.

## 61. Owner questions of round 9

Owner decision of round 9: On 2026-12-18 the owner paused the review after round 9. The documents are a draft. The stop rule of Q13 is not met: round 9 found one high finding (I9-01). The text mitigates it, but no later round checked the mitigation. The review resumes with round 10 before phase P1 starts.

The design record and the plan use each lead default now. The owner can change each default at the review. Round 9 changes the defaults of Q15 and Q23 and adds no question. Q15, Q16, Q22 and Q23 block P1. The plan holds the full text of each default, and this section gives a summary (R8-14).

| Q | Question | Themes | Lead default |
|---|---|---|---|
| Q15 | The numbers of the kill criterion, signed before P1 in `signatures/kill.md`. | R2-25, R3-13, R4-01, R4-17, R4-18, R5-01, R5-02, R5-13, R5-14, R6-01, R6-04, R6-16, R7-01, R7-09, R7-15, R8-01, R8-02, R8-03, R8-04, R8-14, R9-01, R9-03, R9-04, R9-06, R9-09, R9-13 | Breaks of the core for P1b: over 5 units, from the P1 snapshot to the P1b snapshot. Breaks of the core for the slice: over 3 units, from the P1b snapshot to the end snapshot of the slice. Breaks of the base vocabularies: over 10 units, from the P1 snapshot to the end snapshot. The pilot: one stage of 50 prompts to both hosts, with a stop under 70 of 100 or at one host under 32 of 50. The size: more than 3 measured types with a ratio over 16. The plan gives the rest of the default, and this row is not the full default (R8-14). Round 9 keeps the numbers. Each rule reads an entry against the start tree of its row (R9-04). A link to a fix is legal only when its section at the start tag of each row has the stored hash (R9-01). `kill.md` fixes the list and the order of the snapshot tags, and the phase after which the kill job stops making snapshots (R9-06, R9-09). `kill.md` states the pilot numbers of two runs over a run-to-run correlation from 0.3 to 0.86 (R9-13). The section "The core manifest" defines a unit, the count of a row, the five planned events and the worked examples. The sections "Signatures", "The pilot" and "The kill criterion" give the snapshots, the pilot runs and the size rules. |
| Q23 | Which control proves a signature, while the lead acts on GitHub with the account of the owner? | R4-19, R5-10, R6-05, R7-11, R8-02, R8-04, R8-11, R9-03, R9-09 | The plan, section "Signatures", gives the full default. The requirements of round 8 stay (section 54). Round 9 adds three requirements of the answer. The bypass list of a ruleset names roles, teams and apps, not a workflow file. The answer thus names the mechanism that lets only the tag workflow of `main` make a tag `model-snapshot-*` (R9-09). The tag workflow runs in a protected environment with the owner as the required reviewer (R9-09). No text of a commit message, such as `[skip ci]`, skips a required check of a pull request or the tag workflow, and the answer states how (R9-03). |

Q16 keeps its default of round 6, and Q22 keeps its default of round 7.

## 62. Completeness check of round 9: ID to theme

49 IDs, each in exactly one theme.

| ID | Theme | ID | Theme | ID | Theme | ID | Theme | ID | Theme |
|---|---|---|---|---|---|---|---|---|---|
| I9-01 | R9-01 | K9-01 | R9-01 | S9-01 | R9-03 | P9-01 | R9-01 | V9-01 | R9-07 |
| I9-02 | R9-02 | K9-02 | R9-07 | S9-02 | R9-10 | P9-02 | R9-04 | V9-02 | R9-05 |
| I9-03 | R9-03 | K9-03 | R9-05 | S9-03 | R9-01 | P9-03 | R9-03 | V9-03 | R9-07 |
| I9-04 | R9-05 | K9-04 | R9-04 | S9-04 | R9-05 | P9-04 | R9-05 | V9-04 | R9-08 |
| I9-05 | R9-08 | K9-05 | R9-13 | S9-05 | R9-01 | P9-05 | R9-06 | V9-05 | R9-12 |
| I9-06 | R9-07 | K9-06 | R9-06 | S9-06 | R9-08 | P9-06 | R9-09 | V9-06 | R9-12 |
| I9-07 | R9-04 | K9-07 | R9-13 | S9-07 | R9-13 | P9-07 | R9-11 | V9-07 | R9-06 |
| I9-08 | R9-13 | K9-08 | R9-03 | S9-08 | R9-09 | P9-08 | R9-02 | V9-08 | R9-11 |
| I9-09 | R9-09 | K9-09 | R9-02 |  |  | P9-09 | R9-01 | V9-09 | R9-13 |
| I9-10 | R9-06 |  |  |  |  | P9-10 | R9-13 |  |  |
| I9-11 | R9-12 |  |  |  |  | P9-11 | R9-13 |  |  |
|  |  |  |  |  |  | P9-12 | R9-01 |  |  |

Counts by reviewer: I9 11, K9 9, S9 8, P9 12, V9 9. Total 49. Counts by severity: critical 0, high 1, medium 24, low 24.

Each finding has one of two dispositions. "Mitigated" names the section of the design record or the plan with the rule. "Open" names the phase or the owner question that must close the finding. No round-9 finding is open apart from the parts that wait for Q23. The mitigation of the high finding I9-01 has no check of a later round yet, because the owner paused the review after round 9.

| ID | Severity | Theme | Disposition |
|---|---|---|---|
| P9-01 | medium | R9-01 | Mitigated: section 9 and the open risks; plan, "The core manifest" |
| P9-02 | medium | R9-04 | Mitigated: section 9; plan, "The core manifest" |
| P9-03 | medium | R9-03 | Mitigated: section 9; plan, "The core manifest" and "Signatures". The control of a commit message waits for Q23 |
| P9-04 | medium | R9-05 | Mitigated: sections 9 and 16 and the open risks; plan, "The core manifest" |
| P9-05 | medium | R9-06 | Mitigated: plan, "Phases", "The core manifest" and "Signatures". A new form of a value of the generator is an accepted residue |
| P9-06 | medium | R9-09 | Mitigated: plan, "The core manifest" and "Signatures". The protected environment waits for Q23 |
| P9-07 | low | R9-11 | Mitigated: plan, "The core manifest" |
| P9-08 | low | R9-02 | Mitigated: plan, "The core manifest" |
| P9-09 | low | R9-01 | Mitigated: plan, "The core manifest" |
| P9-10 | low | R9-13 | Mitigated: plan, "The core manifest" |
| P9-11 | low | R9-13 | Mitigated: plan, "The pilot"; register, section 61 |
| P9-12 | low | R9-01 | Mitigated: plan, "The core manifest" and "Signatures" |
| K9-01 | medium | R9-01 | Mitigated: section 9 and the open risks; plan, "The core manifest" |
| K9-02 | medium | R9-07 | Mitigated: section 10; rejected options |
| K9-03 | medium | R9-05 | Mitigated: section 9; plan, "The core manifest" |
| K9-04 | low | R9-04 | Mitigated: section 9; plan, "The core manifest" |
| K9-05 | low | R9-13 | Mitigated: section 17; register, section 47 |
| K9-06 | low | R9-06 | Mitigated: plan, "Phases", "The core manifest" and "Signatures" |
| K9-07 | low | R9-13 | Mitigated: plan, "The core manifest" |
| K9-08 | low | R9-03 | Mitigated: plan, "The core manifest" |
| K9-09 | low | R9-02 | Mitigated: plan, "The core manifest" |
| S9-01 | medium | R9-03 | Mitigated: section 9; plan, "The core manifest" and "Signatures". The control of a commit message waits for Q23 |
| S9-02 | medium | R9-10 | Mitigated: plan, "The core manifest"; open risks. A unit that the row already counts is an accepted residue |
| S9-03 | medium | R9-01 | Mitigated in part: section 9 and the open risks; plan, "The core manifest". No check proves that a fix serves its section, an accepted residue |
| S9-04 | medium | R9-05 | Mitigated: section 9; plan, "The core manifest" |
| S9-05 | medium | R9-01 | Mitigated: section 9; plan, "The core manifest" |
| S9-06 | medium | R9-08 | Mitigated: section 17 |
| S9-07 | low | R9-13 | Mitigated: sections 10 and 17 |
| S9-08 | low | R9-09 | Mitigated: plan, "The core manifest" and "Signatures". The mechanism waits for Q23 |
| I9-01 | high | R9-01 | Mitigated: section 9 and the open risks; plan, "The core manifest" and "Signatures". No later round checked the mitigation |
| I9-02 | medium | R9-02 | Mitigated: plan, "The core manifest" |
| I9-03 | medium | R9-03 | Mitigated: section 9; plan, "The core manifest" and "Signatures" |
| I9-04 | medium | R9-05 | Mitigated: section 9; plan, "The core manifest" |
| I9-05 | medium | R9-08 | Mitigated: section 17. The id bytes of a copy are an accepted residue |
| I9-06 | medium | R9-07 | Mitigated: section 10 and the open risks. A later field in another form than the model writer is an accepted residue |
| I9-07 | low | R9-04 | Mitigated: plan, "The core manifest" |
| I9-08 | low | R9-13 | Mitigated: section 10 |
| I9-09 | low | R9-09 | Mitigated: plan, "The core manifest" and "Signatures" |
| I9-10 | low | R9-06 | Mitigated: plan, "Phases", "The core manifest" and "Signatures" |
| I9-11 | low | R9-12 | Mitigated: section 17 |
| V9-01 | medium | R9-07 | Mitigated: section 10; plan, "Gates" and "The core manifest" |
| V9-02 | medium | R9-05 | Mitigated: sections 9 and 16; plan, "The core manifest" |
| V9-03 | medium | R9-07 | Mitigated: section 10 and the open risks. A swap of ids behind a later reference prop is an accepted residue |
| V9-04 | medium | R9-08 | Mitigated: section 17 |
| V9-05 | low | R9-12 | Mitigated: sections 15 and 17; plan, "The core manifest" |
| V9-06 | low | R9-12 | Mitigated: sections 15 and 17 |
| V9-07 | low | R9-06 | Mitigated: plan, "Signatures" |
| V9-08 | low | R9-11 | Mitigated: plan, "The core manifest". A key that comes back between two committed files is an accepted residue |
| V9-09 | low | R9-13 | Mitigated: sections 9 and 16; plan, "The core manifest" |

## Part 10: round 10

## 63. Checks of the rules of round 9

Issue [#296](https://github.com/danielsimonjr/sciengjs/issues/296) continues the review of issue #278. All five reports confirm the change of R9-01. The round meets the stop rule of Q13.

| Review | Prefix | Critical | High | Medium | Low |
|---|---|---|---|---|---|
| Plan and gates | P10 | 0 | 0 | 3 | 1 |
| Consistency | K10 | 0 | 0 | 2 | 1 |
| Security | S10 | 0 | 0 | 1 | 2 |
| Implementation | I10 | 0 | 0 | 1 | 1 |
| Coverage and future | V10 | 0 | 0 | 2 | 2 |
| **Total** | | **0** | **0** | **9** | **7** |

Each review first checked the rules that round 9 took out or narrowed (sections 56 and 59).

- R9-01 passes. Each link to a fix needs the same section hash at the base, the head and each start tag of its rows. In the slice, the two starts are P1 and P1b. A text change before a fix can fail the check even when the base and the head agree. A later edit or a new name of the anchor cannot change the result. No check uses the end hash. No second link can excuse the first link. The check of a repair is separate.
- R9-03 and R9-04 need no earlier checker, no stored red state and no special rule for a revert. Each row uses its start tree for each unit. The tag workflow checks the full range.
- R9-05 restricts the event `view` to view paths. R9-07 uses the decoded bytes of an array in the digest. The hash of a stored vector is a separate rule. The version check of a known entry still uses `since`. The digest of a later field has no such check.
- The accepted risks of P9-05, I9-05, I9-06 and V9-03 stay. R8-09 keeps the hand edit of a large layout in P6. V8-06 stays in P2.

## 64. Findings and decisions of round 10

The checks of R10-03 and R10-10 ran on the source and the plan. The other findings come from a comparison of the rules. The tests in the table are for the phase that implements the rule.

| ID | Severity | Theme | Evidence and disposition |
|---|---|---|---|
| P10-01 | medium | R10-01 Generator | The plan gave two generators for the range of a tag. Mitigated in "The core manifest". P1 checks a range of two different generators with the generator of the tag candidate alone. |
| P10-02 | medium | R10-02 Repairs | A commit with no record had no push that added its record. Mitigated in "The core manifest". The repair names the commit. P1 checks its diff against the first parent after a clean push and a repair in the same range. |
| K10-01 | medium | R10-02 Repairs | A repair kept an illegal link that the check still refused. Mitigated in "The core manifest". The original link stays illegal. P1 checks a repair of one of two results, then a repair of both. Only the second passes. |
| P10-03 | medium | R10-03 Phase scope | The N0 check covered 46 types and 13 schemas at `06a764e`. The new readers added types and schemas outside the scopes. Mitigated in "Phases" and section 16. P3 takes the three new schemas. P6 takes PLY and binary USD. The check now covers 53 types and 16 schemas once each. |
| P10-04 | low | R10-04 Review status | The plan named only issue #278. Mitigated in "Phases" and the status of each document. Round 10 meets the gate of Q13. |
| K10-02 | medium | R10-05 Level options | A level with an unknown digest could ignore the options of a render. Mitigated in section 10. Only the digest check passes by default. P1 tests a changed option and an omitted default. |
| K10-03 | low | R10-06 Test routes | A new pair after P1 could appear public before the go. Mitigated in section 16 and "The rules of each phase". The release guard still checks the public formats. |
| S10-01 | medium | R10-07 Owner controls | Open under Q23. The owner must test the required jobs and the right to create a snapshot tag before P1. See "Signatures". |
| S10-02 | low | R10-08 Evidence | Accepted as in S9-03. A hash cannot prove that a fix serves its section. The owner compares the test, the results and the section at the go. |
| S10-03 | low | R10-08 Evidence | Accepted as in S9-02. A repeated unit adds nothing to the union. The kill job lists the results of each unit in each record. |
| I10-01 | medium | R10-09 Section hash | A new child changed the text of its parent despite a general claim about new sections. Mitigated in "The core manifest". P1 tests a new sibling and a new child. Only the child changes the original hash. |
| I10-02 | low | R10-06 Test routes | Two events could cover one change of a view harness. Mitigated in "The core manifest". Either legal link suffices. P1 tests a harness edit with a permitted view writer edit. Only the view event applies to that change. |
| V10-01 | medium | R10-10 Pair coverage | The 177 cases cover 27 inputs and 13 views. At `b32a5f6`, 53 inputs have 33 JSON pairs and 16 schemas. Mitigated in section 16, "The fit check" and the plan. N0 checks all current pairs. |
| V10-02 | medium | R10-10 Pair coverage | At `b32a5f6`, the PLY summary has no schema. Mitigated in section 16 and the N0 test. Each summary needs a route before the freeze. Keep a point cloud and a face that splits into triangles. |
| V10-03 | low | R10-11 Input kinds | The original trial reads only FITS and CDF as bytes. Mitigated in "The fit check" and the P1 gate. New cases use the kind of each input and include both forms of DXF. |
| V10-04 | low | R10-12 Mesh parity | STL needs faces. Mitigated in section 16 and the parity gate of P5 and P6. Test the rejection of points and the output of triangles. |

Each of the 16 findings has one theme. The 12 themes cover 4 findings of P10, 3 of K10, 3 of S10, 2 of I10 and 4 of V10.

## 65. Owner decisions of round 10

The owner accepted the defaults of Q15, Q16 and Q22. The numbers of the kill criterion, the six parts of the slice and the signature files stay as in section 61. Acceptance of the defaults does not sign a file.

Q23 stays open for the owner. The owner must set up the separate access and the protected environment of "Signatures". The controls of P9-03, S9-01, P9-06 and S9-08 still need a check. Before P1, the owner checks each required job and the rights of the tag workflow. Round 10 meets Q13. The owner must still sign the kill criterion before P1.

## 66. Owner decision after round 10

On 2026-12-26 the owner accepted chat approval and waived separate account enforcement for P1 only.
The [record](signatures/kill.md) gives the scope and thresholds.
The controls of Q23 stay open for the work after P1. Each pilot run, the go or no-go and the freeze need separate owner decisions.

# Owner review of the universal model

This worksheet supports [issue 270](https://github.com/danielsimonjr/SciengJS/issues/270).
It records no signature. The [plan](../../superpowers/plans/2026-12-17-universal-model-plan.md#signatures)
gives the rules for each act of the owner.

The [P1 decision](signatures/kill.md) accepts chat approval for the core phase only.
The later [interim decision](signatures/interim-p1.md) replaces the P1 tag with a verified commit and contract digest.
The current account can merge work before the pilot. Keep all technical gates.
Verify the independent controls before the first pilot decision and the tag controls before any publication.

## Independent review (Q23)

Keep the evidence of access in the repository settings. Keep credentials and private keys out of the review.

1. Use a separate account for the lead. With the fork option, give that account read access to the source repository. Give it write access to its fork only. Remove the connections of the owner from each session of the lead. Check the account of each session.
2. Check that `.github/CODEOWNERS` assigns all paths to the owner. Include the workflows, the tests, the package files, the signature files and the ownership file itself.
3. Protect `main` with a ruleset. Require a pull request, a code owner review and a new approval after each push. Require the branch to be up to date. Permit only a squash merge. Block deletion and a force push. Limit the exception to the owner on a pull request. Check that no other account or app has the exception.
4. Require each check in the table below from the GitHub Actions app. Compare the names with the current jobs before each change of the rules. Keep the kill job out of this list. Check a candidate with a skip directive in its commit message. A missing check must prevent the merge. Remove the directive and run each required job on the final candidate.
5. Restrict changes of `v*` tags to the owner. Block changes and deletion of `model-snapshot-*` tags. For creation, check the identity of the approved workflow on `main` and require an owner review of its environment. A general exception for an app cannot identify one workflow. Test that a job in another workflow cannot create a tag. Check that a skipped run cannot leave a gap in the history.
6. Check the `npm` environment of `release.yml`. Require the owner as reviewer. Permit only tags that match `v*`. For trusted publishing, verify the same environment and workflow at the registry. Check that releases are immutable or that only the release workflow can write the release and its assets.
7. List the installed apps and their permissions for the owner. Check that no app can write settings, environments, secrets or workflows. Check that no deploy key has write access. Verify the checks, the tags and the releases with the access of the lead.
8. Record the results and any missing controls. After P1 the owner verifies the controls and merges each separate signature pull request. The lead cannot merge that request.

### Proposed exception for the P1 snapshot

The owner chose the [design for a dedicated GitHub App](snapshot-app.md). No access has changed.
Keep the ban on an App bypass until the owner approves the exception to Q23.

1. Check that only `.github/workflows/model-snapshot.yml` on `refs/heads/main` can use the App.
2. Limit the exception to this App and the creation rule in a separate ruleset for `refs/tags/model-snapshot-p1` only. Keep the ban on an App bypass for updates, deletion and all other tags.
3. Require a separate review by the owner in the protected environment before the workflow creates the tag.
4. Remove the exception after creation. Require a new decision for each later snapshot.

### Required pull request checks

These 17 names come from [CI on the P1 change](https://github.com/danielsimonjr/SciengJS/actions/runs/52029108872)
and [ci.yml](../../../.github/workflows/ci.yml). The last two checks run only on pull requests.

| Group | Check names |
|---|---|
| Tests | `bun test (ubuntu-latest)`, `bun test (macos-latest)`, `bun test (windows-latest)` |
| Package | `built package smoke test (ubuntu-latest)`, `built package smoke test (macos-latest)`, `built package smoke test (windows-latest)`, `built package under Node 24` |
| Browser on Bun | `browser gates (ubuntu-latest, bun)`, `browser gates (macos-latest, bun)`, `browser gates (windows-latest, bun)` |
| Browser on Node | `browser gates (ubuntu-latest, node)`, `browser gates (macos-latest, node)`, `browser gates (windows-latest, node)` |
| Documents | `Architecture docs` |
| Model | `Model history` |
| Pull request | `change fragment`, `prose of todo.md` |

## Stop criteria for the owner to review

Use the actual date of the act. Record the act, the numbers and the full commit of the plan in
`signatures/kill.md`. The plan at the time of this worksheet is
[`b9a89ea2bbf18172f1e2827fce62b42d25bb63b6`](https://github.com/danielsimonjr/SciengJS/blob/b9a89ea2bbf18172f1e2827fce62b42d25bb63b6/docs/superpowers/plans/2026-12-17-universal-model-plan.md#the-kill-criterion).
Check that the signed revision is on `main`.

| Measure | Stop condition |
|---|---|
| Core from P1 to P1b | More than 5 units break. |
| Core from P1b to the end of the slice | More than 3 units break. Include the security tests. |
| Base vocabularies from P1 to the end of the slice | More than 10 units break. |
| Pilot on the first try | Fewer than 70 of 100 documents pass, or either host gives fewer than 32 valid documents out of 50. |
| Size | More than 3 counted input types have a growth ratio above 16. |

Count distinct keys against the start tree of each row. Include container entries and named rules in the core.
Count base entries only in the base row. Report additions separately. A later change cannot clear a stop.

The proposed estimate is zero core breaks and zero base breaks for each of the following parts.
P1 defines the contracts before these tests. A new domain word can be an addition.
Review each estimate before the act.

| Part | Contract to check |
|---|---|
| Security | Limits, validation and routes |
| DOT | Return and token coverage |
| Markdown with DOT | Scope of the embedded source |
| FITS | Array chunks in the container |
| GPX | Loss records |
| Graph to drawing to SVG | Lowering and the source of each item |
| DXF | Definition, use and expansion |

Fix the ordered list of tags before the first snapshot. Start with `model-snapshot-p1` and
`model-snapshot-p1b`. Follow with `model-snapshot-slice-end-01` and each permitted later number
in order. State the last permitted number. Use the last end snapshot for the counts.
Make the snapshots again through the freeze unless the owner specifies a later phase.

### Size and coverage

Use the [source inventory](size-inventory.md) to verify each path and SHA-256.
For each type, record the generator, configuration, positions and two sizes.
Aim for 100 KiB and 1 MiB. Measure the change in JCS bytes plus array bytes divided by the change in source bytes.
For a cap of N bytes, use N/10 and N. Count a limit with a key at its recorded setting.
Print a ratio for a cap with no key but omit it from the count.
Record each measured type, each cap and each reason for no measurement.
Fix a minimum count of measured types after the probes. Record the types without positions at P1b.
Measure again when the slice adds positions, including DOT.

### Pilot

Use the arm of the Q7 review or the guide alone by default. Each host gets the same 50 prompts.
The owner signs each run separately. Run again only after a change of the core or a pilot vocabulary.
A stop on either run stands. A further change after the second run stops the work.

| True rate | One run | Two independent runs |
|---|---|---|
| 60 % | 0.023 | 0.001 |
| 65 % | 0.162 | 0.026 |
| 70 % | 0.525 | 0.276 |
| 75 % | 0.879 | 0.773 |
| 80 % | 0.991 | 0.982 |

The table gives the probability of a go. At host rates of 50 % and 95 % the probability for one run is 0.03.
At a prompt correlation of 0.3 and a true rate of 60 % it is 0.041.
The next table keeps the prompt correlation at 0.3 and varies the correlation between runs.

| Correlation between runs | 60 % | 70 % | 75 % |
|---|---|---|---|
| 0.30 | 0.008 | 0.363 | 0.768 |
| 0.65 | 0.016 | 0.417 | 0.797 |
| 0.86 | 0.025 | 0.462 | 0.820 |

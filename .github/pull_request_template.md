## Description

<!-- What does this change do, and which increment of the build plan does it belong to? -->

## How was it tested?

<!-- The tests that you added, and the gate output. -->

## Checklist

- [ ] The failing test came first, and I saw it fail.
- [ ] The typecheck and the full test suite pass.
- [ ] `bun run docs:check` and `repo-tools ste` pass on the changed documents.
- [ ] The change adds a fragment in `changes/` and does not edit `CHANGELOG.md`. A change that users do not see has the kind `None` and a reason.
- [ ] `todo.md` has the five-axis line for this change.
- [ ] No `Bun.` call exists in `src/`.
- [ ] No new runtime dependency, or the dependency is approved.
- [ ] junior chain run: <!-- yes, N of M accepted (model), or no and the reason -->

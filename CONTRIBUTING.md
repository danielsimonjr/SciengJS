# Contributing to sciengjs

## Before you start

- Read the [design](docs/superpowers/specs/2026-11-01-scieng-engine-design.md) and the [build plan](docs/superpowers/plans/2026-11-01-scieng-engine-build.md).
- Find the increment that your change belongs to. A change outside the plan needs an issue first.

## Development

Install Bun 1.4.4 and Node 22 or later. Run `bun install --frozen-lockfile` in the repository root.

The page checker tests need a Chrome or Chromium executable. Set `SCIENG_BROWSER` to its absolute path. Without it, those tests skip with a printed reason. In CI they never skip.

| Command | Purpose |
|---|---|
| `bun test` | Run the full suite. |
| `bun run typecheck` | Typecheck `src/` and `test/`, then `src/` again with the build project. |
| `bun run build` | Emit the ESM package into `dist/`. |
| `bun run smoke` | Pack the build, install the tarball in a fresh folder and run the Node smoke test. |
| `bun run docs:map` | Write the architecture reports again, with the repo-tools of the lockfile. Run it after a change of `src/`. |
| `bun run check:audit` | Fail on a dependency advisory that `test/support/audit-accepted.json` does not name. |
| `repo-tools check . --docs=docs/architecture` | Check the drift gate of the architecture documents. |
| `repo-tools docs check src` | Check the doc comments of `src/`. |
| `repo-tools ste <file>` | Check one document in Simplified Technical English. |

## The rules of a change

1. Write the failing test first. See it fail. Then write the code.
2. Keep one change in one commit.
3. Add a fragment in `changes/`, in the same commit. Do not edit `CHANGELOG.md`: the release builds it from the fragments. See `changes/README.md`.
4. Write each document in ASD-STE100 Simplified Technical English. Run `repo-tools ste` on each changed document.
5. Run the gates of the build plan (section "Gates common to every increment") before you open a pull request.
6. Add no runtime dependency without approval in the issue or the pull request.
7. Use the pull request template. Fill in each item.

## Dependabot

Dependabot opens one pull request each week for each group of minor and patch updates. A major version gets its own pull request. Dependabot changes `package.json` and `bun.lock` only. The notices, the hashes of the pinned builds and the version texts name the same versions, so a bump fails the tests until they match.

To fix a Dependabot pull request, do these steps on its branch:

1. Run `bun install --frozen-lockfile`.
2. Run `bun run pins:sync`. The command reads the lockfile and the installed files. It writes the version lines of `THIRD_PARTY_NOTICES.md`, the pins of `src/browser/pinned.ts` and the version text of `README.md`.
3. Read the diff. Each changed pin must follow from the changed package.
4. Run the gates, commit the result and push it.

The command `bun run pins:sync --check` writes nothing and exits 1 when a place is out of date. A test runs it.

A bump that changes an approved output fails the corpus gates, and a reviewer decides on that change. A rule in `.github/dependabot.yml` blocks a package or a version that a person must review first.

## Security problems

Do not open a public issue. See [`SECURITY.md`](SECURITY.md).

## Licence

You agree that your contribution uses the MIT licence of this repository.

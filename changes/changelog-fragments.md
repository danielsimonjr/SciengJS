kind: Added

Change fragments. Each change adds one small file in `changes/` instead of a line in `CHANGELOG.md`. The command `bun run changelog:build` moves the fragments into the Unreleased section at release time and removes them. A CI check fails a pull request that adds no fragment or that edits `CHANGELOG.md` by hand. A pull request that moves the version is a release and is exempt. A pull request that Dependabot opens is exempt too: the CI job gives the login of the author to the check.

# Change fragments

Each change adds one file in this folder. The file holds one entry of the changelog.
The release builds the Unreleased section of `CHANGELOG.md` from the files and removes them.
Two pull requests then never edit the same line of `CHANGELOG.md`.

## The file

The name has lower case letters, digits and hyphens, and ends with `.md`. Example: `fix-profile-removal.md`.

```
kind: Fixed

The text of the entry, as one paragraph. The command writes the bullet.
```

- The first line is `kind: ` and one kind: `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed` or `Security`.
- The second line is blank.
- The text follows. The lines of the text join into one entry. The text starts with no bullet and holds no heading.

A change that users do not see has the kind `None`. The text then gives the reason, for example `A change of the CI only.`
The command writes no entry for the kind `None`.

## The rules

- Each pull request adds at least one new fragment. A CI check fails a pull request that adds none.
- A pull request does not edit `CHANGELOG.md`. A CI check fails a pull request that does.
- A release pull request moves `version` in `package.json`. It runs `bun run changelog:build` and may edit `CHANGELOG.md`.
- A pull request that `dependabot[bot]` opens needs no fragment, because a dependency bump writes no changelog text.
  The CI job gives the login that opened the pull request to the check. The option `--exempt-authors=<a,b>` or the
  variable `CHANGE_EXEMPT_AUTHORS` replaces the list of exempt logins.

## The commands

- `bun run changelog:build` moves the fragments into `## [Unreleased]` and removes them.
- `node scripts/build-changelog.mjs --check` checks that each fragment is valid.
- `node scripts/build-changelog.mjs --check-change --base=<ref> [--author=<login>]` is the check of a pull request.

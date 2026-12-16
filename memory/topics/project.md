# Project Memory
> Last updated: 2026-12-04 | Session: roadmap

## Profile
- Type: library (npm `@danielsimonjr/sciengjs`).
- Language: TypeScript, ESM. Development uses Bun. The package runs on Node 22 LTS or later.
- UI: none. The engine writes files. The adapter `scieng-mcp` gives the engine to an agent harness.
- Licence: MIT.

## Key decisions
- The design (`docs/superpowers/specs/2026-11-01-scieng-engine-design.md`) holds each decision. This file does not copy the decisions.
- See `src/pairs.ts` for the declared conversions and `src/registry.ts` for the available backends. The architecture overview has release status from an earlier increment.

## Active work
- The build plan (`docs/superpowers/plans/2026-11-01-scieng-engine-build.md`) and `todo.md` hold the work.

## Test runs on a machine that runs as root (2026-12-16)

- Chrome and Chromium refuse to start as root with the sandbox on. The engine never passes `--no-sandbox`. As root, each browser test fails with "the browser exited with 1 before it published its DevTools port". Run the suite as a user that is not root.
- A host that sets `--max-old-space-size` in `NODE_OPTIONS` cancelled the heap limit of a render worker before the fix of issue 190 (item D2). To see the old result, run `bun run test:node` on a commit before the fix.
- `bun run docs:map` writes nothing while a new file is not in the git index. Run `git add` for each new file first.

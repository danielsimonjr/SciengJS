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

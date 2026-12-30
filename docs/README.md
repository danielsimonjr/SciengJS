# SciengJS documentation

Start with the [engine overview](architecture/OVERVIEW.md).
The [architecture folder](architecture/) holds the guides and reports.

| Guide | Question |
|---|---|
| [Architecture](architecture/ARCHITECTURE.md) | How does the engine choose a backend and isolate a render? |
| [Components](architecture/COMPONENTS.md) | Which module owns each operation? |
| [Data flow](architecture/DATAFLOW.md) | How does a request become output or a diagnostic? |
| [Public API](architecture/API.md) | Which entry point takes each request? |
| [Roadmap](ROADMAP.md) | Which formats and projects does the roadmap cover? |

## Generate and check the reports

Run these commands from the repository root.

1. Install the dependencies with `bun install --frozen-lockfile`.
2. Run `bun run tools:deps` to refresh the reports and the measured claims.
3. Run `bun run docs:check` to compare the claims with a fresh graph.
4. Run `bun run docs:comments` to check the exported declarations in `src/`.

Both `tools:deps` and `tools:deps:full` call [`docs:map`](../package.json).
The map includes tracked tests.
The [test report](architecture/TEST_COVERAGE.md) lists direct imports.
Run `bun test` to exercise the code.

Use the [dependency graph](architecture/DEPENDENCY_GRAPH.md) to trace imports.
The [inventory](architecture/FILE_INVENTORY.md) gives the role of each file.
Compare the [export report](architecture/package-export-surfaces.json) with the package manifest before you import a subpath.
See the [duplicates](architecture/duplicate-symbols.md) and [unused names](architecture/unused-analysis.md) for review candidates.

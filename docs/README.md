# SciengJS documentation

- [Install the engine and render a diagram](../README.md#install)
- [Supported inputs and outputs](../README.md#supported-pairs)
- [Design](superpowers/specs/2026-11-01-scieng-engine-design.md)
- [Build plan](superpowers/plans/2026-11-01-scieng-engine-build.md)

## Architecture and roadmap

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

Git stores the written guides in `docs/architecture/`. Git ignores the generated reports in that folder.
The [CI workflow](../.github/workflows/ci.yml) generates the reports and saves them as the artifact `architecture-reports` for seven days.

Run these commands from the repository root.

1. Install the dependencies with `bun install --frozen-lockfile`.
2. Run `bun run tools:deps` to write the local reports. Open the files in `docs/architecture/`.
3. Run `bun run docs:check` to write the reports and check the written guides against a fresh graph.
4. Run `bun run docs:comments` to check the exported declarations in `src/`.

Both `tools:deps` and `tools:deps:full` call [`docs:map`](../package.json).
The map includes tracked tests.
`TEST_COVERAGE.md` lists direct imports.
Run `bun test` to exercise the code.

Use `DEPENDENCY_GRAPH.md` to trace imports.
`FILE_INVENTORY.md` gives the role of each file.
Compare `package-export-surfaces.json` with the package manifest before you import a subpath.
See `duplicate-symbols.md` and `unused-analysis.md` for review candidates.

## Website

The [website](https://danielsimonjr.com/SciengJS/) includes a searchable [API reference](https://danielsimonjr.com/SciengJS/api/).
The generator reads the install command and the example from the README.
It runs `repo-tools map` on the TypeScript source.
The reference shows the root exports with function signatures and links to declarations.
Each typed package subpath lists its exports and links to its entry file.

Use Bun 1.4.4 and Node 22 or later.
Run the commands from the root of the repository.
Add new source files to Git before you build the site.

```sh
bun install --frozen-lockfile
bun run docs:site
bun test test/scripts/site.test.mjs
```

Serve `site/` with a static HTTP server.
Open the root page and follow the link to `api/`.
The test builds both pages twice and compares the results.

The [Site workflow](../.github/workflows/site.yml) runs on pushes to `main` and manual runs from `main`.
The build job has read access.
A separate job accepts only `index.html` and `api/index.html`.
The deploy job sends the artifact to GitHub Pages.
The last job checks the contents of both live pages.
Select GitHub Actions as the Pages source after the merge.

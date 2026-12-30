# SciengJS documentation

- [Install the engine and render a diagram](../README.md#install)
- [Supported inputs and outputs](../README.md#supported-pairs)
- [API guide](architecture/API.md)
- [Architecture](architecture/OVERVIEW.md)
- [Roadmap](ROADMAP.md)
- [Design](superpowers/specs/2026-11-01-scieng-engine-design.md)
- [Build plan](superpowers/plans/2026-11-01-scieng-engine-build.md)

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

# sciengjs architecture

## System context

A host imports the [library](../../src/index.ts). The `scieng-mcp` adapter lives in a separate repository.
The host selects a request through the [public API](API.md).

The engine reads three external inputs:

- the configuration file, at the platform config folder or at the path that `SCIENG_CONFIG` names;
- the environment variables with the `SCIENG_` prefix;
- the call options of each request.

The render returns bytes to the caller. The TeX stage can cache bundles in `cacheDir`.

The [project website](../README.md#website) consists of two static pages.
The [site generator](COMPONENTS.md#website) reads the source at build time.
The renderer can run without access to the website.

## Architecture principles

1. **Local.** No render sends a source to a web service. The renderer needs `allowNetwork` for network requests. When you open saved HTML, the browser can request Plotly Basic or fourJS Math from jsDelivr.
2. **Few dependencies.** The engine writes its own parsers, layouts and clients. It borrows an engine only when that engine is a large body of work.
3. **One input, one output.** A backend is a pure function of its source and options.
4. **Configurable.** A path, a URL, a limit and a timeout come from the configuration. Each default is set in one place: `src/config.ts`.
5. **Untrusted input.** A backend treats every source as written by an unknown author. No backend runs code from a source.
6. **Node is the release runtime. Bun is the development runtime.** The source uses only APIs that Node and Bun provide. A test rejects the `Bun` global in `src/`.

## Key decisions

### Worker isolation and reuse

The [dispatcher](../../src/core.ts) subtracts the time spent on preparation from the request timeout.
A backend with a preload or bundle service uses a separate worker.
Model inputs and the `scng` and `model` output formats also bypass the pool.
The [pool](../../src/worker/pool.ts) accepts only listed backends with module URLs under the package root.
The option `browser: true` prevents reuse.
It matches idle workers by group, heap limit and asset URL.
A timeout or backend error discards the worker.

The [worker runner](../../src/worker/run.ts) handles individual jobs outside the pool.
The [Node tests](../../test/node/worker.node.mjs) exercise runtime limits.

### The registry is data

The registry maps `type:format` to a backend module URL. The worker imports that module. The public `render` uses the built-in registry. The tests pass their own registry through `renderWithRegistry`. The public surface does not change.

The built-in registry names the backend of each pair that this release draws. A pair that is in the table but has no backend rejects with `E_UNSUPPORTED`.

### Configuration failures stop the render

An unreadable file, an invalid file, an unknown key and an invalid value reject with `E_CONFIG`. The loader does not fall back to the defaults for a source that the loader could not read. A missing file is an error only when `SCIENG_CONFIG` names it. At the default path, a missing file is not an error.

### Mermaid routing

The [diagram tables](../../src/mermaid/diagrams.ts) separate native and browser headers.
For example, `stateDiagram-v2` uses the native layout, while `stateDiagram` uses the browser.
The capability response reports readiness by route.

### Browser cleanup

The [renderer](../../src/browser/render.ts) closes the DevTools connection and stops the browser process tree.
On Windows, the tree operation needs the parent process ID before the browser exits.
A failed launch without a process ID needs no process sweep.
The renderer still closes the proxy and removes the profile.

The [test page checker](../../test/support/page-checker.ts) uses the DevTools `Browser.close` command.
The command reaches the browser even when Chrome starts a second process.

## Quality attributes

| Attribute | Measure |
|---|---|
| Speed | Eligible backends can reuse idle workers. |
| Stability | The unit tests read no configuration file of the host. The page checker tests skip only when no browser is named. CI never skips them. |
| Reliability | The CI smoke test packs the package. The CI smoke test installs the tarball in a fresh folder. The CI smoke test imports the tarball under Node 22. |
| Security | The [browser stage](DATAFLOW.md#the-browser-stage) limits access to resources. |
| Maintainability | One default per configuration key. One table of supported pairs. |

## Implementation references

See the [component guide](COMPONENTS.md), [request flows](DATAFLOW.md) and [source inventory](FILE_INVENTORY.md).

## Verification

Run `bun run docs:map` to generate the dependency graph in `docs/architecture/dependency-graph.json`. Run `bun run docs:check` to verify the claims.

| Claim | Value | Source |
|---|---|---|
| entryRoots | generated | dependency-graph.json |
| runtimeCircularDeps | 0 | dependency-graph.json |
| typeOnlyCircularDeps | generated | dependency-graph.json |

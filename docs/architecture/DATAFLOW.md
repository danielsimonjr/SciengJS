# sciengjs data flow

## A render

1. The [public entry](../../src/index.ts) loads the core and registry for `render`.
2. [The core](../../src/core.ts) reads the request and resolves the configuration.
3. `renderCheckedWithConfig` checks the output format. For model input, `openModel` runs before native pair selection.
4. For a native source, the core checks the input type, pair and options.
5. The core checks the source size against `maxSourceBytes`. It obtains the backend from the [registry](../../src/registry.ts).
6. The dispatcher accounts for preload time. The remaining time and heap limit apply to the worker job.
7. The [pool](../../src/worker/pool.ts) can reuse a worker for an eligible backend. Other jobs use [the individual runner](../../src/worker/run.ts).
8. The dispatcher closes the optional bundle service in a `finally` block.
9. `renderResult` prepares the bytes, MIME type, backend name and warnings for the caller.

## Batch rendering and source checks

`renderAllWithRegistry` validates the request list and checks `maxBatchRequests`.
`runBounded` limits the number of active renders to `batchConcurrency`.
The result array preserves request order and stores failures beside successful results.

`checkWithDeps` reads a check request, runs the reader and returns diagnostics.
The caller receives no rendered bytes. See [the public operations](API.md).

## A DOT render to PNG

1. The registry names the backend `graph/viz+raster/resvg` for `dot` to `png`. The module is `src/graph/backend-png.ts`.
2. The backend checks the options. Only `scale` is allowed. The scale is a finite number above zero.
3. The backend reads the raster font. It reads the file named by `rasterFont`, or the bundled font. A file that cannot be read rejects the render. A file with no font signature also rejects the render.
4. `dotToSvg` in `src/graph/dot.ts` removes each `image` attribute and reports one warning for each. The nesting scan of `src/graph/dot-nesting.ts` rejects a deep source with `E_LIMIT`. It renders the source with the viz library. It then removes each SVG image element of the output.
5. `svgToPng` in `src/raster/index.ts` loads resvg once for the process. It checks the pixel buffer against `maxMemoryMb` before it renders. It renders the SVG at the scale and returns the PNG bytes.

## A Mermaid render

1. The registry names the backend `mermaid/native` for `mermaid` to `svg`. The module is `src/mermaid/backend-svg.ts`. For `mermaid` to `png`, the registry names `mermaid/native+raster/resvg`. The module is `src/mermaid/backend-png.ts`.
2. The [header tables](../../src/mermaid/diagrams.ts) distinguish native layouts from browser routes. For example, `flowchart` needs the browser.
3. A class diagram goes to `parseClassDiagram` and `classToDot`. A state diagram goes to `parseStateDiagram` and `stateToDot`. Each DOT source goes to `modelDotToSvg` in `src/graph/dot.ts`.
4. A sequence diagram goes to `parseSequenceDiagram`. `layoutSequence` in `src/mermaid/sequence-layout.ts` writes the SVG. The viz library does not run for a sequence diagram.
5. A native parser rejects an unsupported line with `E_INPUT` in strict mode. In lenient mode, the parser skips the line and adds a warning.
6. The [PNG backend](../../src/mermaid/backend-png.ts) rasterises the native SVG or takes a browser screenshot.
7. The result holds the output bytes and the warnings for the selected route.

## The SVG sanitiser

1. A stage builds SVG text. It escapes each text that comes from the source with `escapeXml` or `xmlSafe` of `src/svg/safe.ts`. A character that XML 1.0 forbids becomes U+FFFD.
2. Several stages use `sanitizeSvg`. For example, the graph stage checks the SVG that the DOT renderer returns.
3. `sanitizeSvg` reads the text as strict XML 1.0. A text that is not well-formed rejects with `E_INPUT`. A root other than `svg` and a DOCTYPE with an internal subset also reject.
4. It keeps the elements, attributes, links, resource references and CSS of its allow-lists. A link is http, https, mailto, a fragment or a relative path. A resource reference is a fragment, or a png, jpeg, gif or webp data URL on an `image` element. A CSS `url()` names a fragment.
5. `sanitizeSvg` removes anything else and adds one warning for each removal. The removed parts include an element outside the list, with its content, and an `on*` attribute. The sanitiser also removes an unsafe `style` and a processing instruction other than the XML declaration.
6. The root gets the SVG namespace when it has no `xmlns` attribute. The root also gets the `xlink` declaration when an `xlink:` attribute has none in scope. An encoding label of the XML declaration other than UTF-8 changes to `UTF-8`, with a warning. Each other clean SVG comes out with the same bytes.

The math stage and the mesh drawing do not call `sanitizeSvg`.

## A TikZ render

1. The registry names the backend `tex/etex` for `tikz` to `svg`. For `png` it names `tex/etex+raster/resvg`. For `pdf` it names `tex/etex+browser/chromium`. The three entries have the preload `texPreload`.
2. The preload loads the core bundle once for the process. `loadBundleBytes` in `src/tex/bundles.ts` reads the bundle from `<cacheDir>/tex-bundles/` and checks its sha256 on every load. A file with a wrong hash is deleted, and the load goes on to the download.
3. A download needs `allowNetwork` to be other than `none`. Otherwise the render rejects with `E_STAGE_MISSING`. The URL is `texBundleUrl` and the file name. It uses `https:`, `http:` or `file:`.
4. The download stops past the size that `src/tex/bundles.json` pins for the bundle. A size or sha256 that differs from the pin rejects with `E_INTEGRITY`, and nothing is stored. The file is written to a temporary name and then renamed.
5. `renderTikzSvg` in `src/tex/stage.ts` calls `detectBundles` of `src/tex/detect.ts`. The function scans the source for packages and libraries and gives the extra bundles. A package in no bundle gives `E_UNSUPPORTED` with the source line. A rejected library and a GPL-only package give the same error.
6. The stage loads the extra bundles. The stage then wraps a bare source. The wrapper has the document class `standalone` with the option `dvisvgm`. The wrapper also adds the packages that the format does not hold. The document body follows the preamble lines.
7. `renderTex` in `src/tex/render.ts` runs the WASM engine on the format `scieng.fmt` in a copy of the file tree. The host checks the clock every 256 file calls and caps the output at 64 MiB. A file name that leaves the tree fails to open and is recorded.
8. A run with no DVI file rejects with `E_INPUT` and the first error line of the log. Otherwise `dviToSvg` of `src/tex/dvi.ts` draws each glyph as a path and each rule as a rectangle. It reads the `dvisvgm` specials of `src/tex/specials.ts`.
9. The SVG goes through `sanitizeSvg`. The png backend renders it through resvg. The pdf backend prints it through the browser stage.

## The browser stage

1. A pair whose stage is `browser` needs `browser` in the configuration. Otherwise the render rejects with `E_STAGE_MISSING`. The Mermaid types other than class, state and sequence reach the same stage at run time. The option `browser` of html to md reaches the same stage too.
2. `renderHtmlPage` in `src/browser/render.ts` starts a refusing proxy on a loopback port. The proxy answers 403 to each request and records the host.
3. `renderHtmlPage` makes a new profile folder with the prefix `sciengjs-browser-` and starts the browser with the flags of `src/browser/flags.ts`. The flags send all traffic to the proxy and turn off sync, updates and pings. The flags never include `--no-sandbox`.
4. It waits for the `DevToolsActivePort` file, then connects the client of `src/browser/cdp.ts`. The page work gets 0.8 of the time limit. The cleanup gets the rest.
5. The interceptor answers the request for the page itself and the requests for the pinned assets. The page is `http://sciengjs-page.invalid/`. A pinned asset is the Mermaid build or a fourJS Math module. The engine reads each pinned asset from the assets folder and checks its sha256 before the interceptor serves it. The interceptor fails every other request and records its URL as a warning.
6. The capture depends on the format. A png is a screenshot of the page, or of the first element that matches the option `selector`. A pdf is the printed page. The page size is fitted to the drawing.
7. After success or failure, the renderer closes the DevTools connection and stops the browser process tree if the browser started. The renderer then closes the proxy and removes the profile. A launch error without a process ID needs no process sweep.

## A mesh render

1. A `step`, `iges` or `brep` source is bytes. `src/mesh/read.ts` reads it through occt-import-js into triangles. A reader failure or a file with no triangles rejects with `E_INPUT`.
2. A `cad` source is a JSON document. `parseCadDocument` checks it. A document over `maxCadNodes` nodes or over `maxCadFacets` estimated facets rejects with `E_LIMIT`. `src/mesh/cad-build.ts` builds the solid through manifold-3d.
3. The backend checks that the size of the output stays within `maxMemoryMb` before the writer starts.
4. The writers produce formats such as GLB, STL, 3MF and DXF. The HTML backend embeds the GLB in a WebGL 2 viewer. The viewer uses fourJS Math for the camera and model transforms.
5. The browser captures the viewer without controls for PNG, WebP and JPEG output. The 3D PDF backend embeds a poster from the same viewer and a U3D or PRC model.

## Errors

A backend throws a `RenderError` to report a code. Any other error becomes `E_INTERNAL` with its message.

## Capabilities

`capabilities(config?)` loads the configuration. It lists each pair of the table. A pair is ready when the registry has its backend. A browser pair is also ready only when `browser` is set. A pair whose inputs need different stages also lists its routes, each with its own stage and readiness. The Mermaid router and the answer read one table of header words (`src/mermaid/diagrams.ts`).

## Website build

1. The [generator](../../scripts/generate-site.mjs) reads the install command and quick start example from the README.
2. It runs `repo-tools map` in the repository and writes the graph and API data to a temporary folder.
3. It reads root signatures from the API data for `src/index.ts`.
4. For each typed subpath in `package.json`, it finds the exports of the source entry in the graph.
5. [`writeSite`](../../scripts/site.mjs) writes `site/index.html` and `site/api/index.html`.

The site build leaves the [architecture reports](../README.md#generate-and-check-the-reports) unchanged.

## Verification

Run `bun run docs:map` to generate the dependency graph in `docs/architecture/dependency-graph.json`. Run `bun run docs:check` to verify the claims.

| Claim | Value | Source |
|---|---|---|
| runtimeCircularDeps | 0 | dependency-graph.json |
| entryRoots | generated | dependency-graph.json |

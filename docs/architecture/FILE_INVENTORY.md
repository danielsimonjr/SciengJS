<!-- repo-map:no-verification -->
<!-- GENERATED FILE -- do not edit by hand.
     Regenerate with `repo-tools map`. -->

# Complete File Inventory

This report lists each source file that the map census finds, with a disposition. The census reads the files that git tracks. Outside a git work tree, it walks the folder. The census skips tool state, dependency folders and build output (for example `.git/`, `node_modules/`, `dist/` and `target/`), and `obj/` and `bin/` for C#.

**Language**: typescript

**Total files**: 491

## Disposition counts

| Disposition | Count | Meaning |
| --- | --: | --- |
| `reachable` | 0 | A `src`-area file that an entry root reaches. |
| `build-entry` | 136 | A `src`-area file that is an entry root, or an ambient `.d.ts` file that the compiler reads. |
| `test-only` | 0 | A `src`-area file that only a test reaches. |
| `orphan` | 7 | A `src`-area file that nothing reaches. Delete it, or wire it to a root. |
| `test` | 300 | A file in a `test/` or `tests/` folder, or a `*.test.ts` or `*.spec.ts` file. |
| `tool` | 48 | A file in a `tools/` or `scripts/` folder outside `src/`. |
| `config` | 0 | A `*.config.*` file of TypeScript or JavaScript. |
| `example` | 0 | A file in `examples/` or `docs/`. |
| `bench` | 0 | A file in `bench/` or `benchmarks/`, or a `*.bench.*` file. |
| **Total** | **491** | |

## Per-area counts

| Area | Files |
| --- | --: |
| `src` | 143 |
| `tests` | 300 |
| `tools` | 48 |

## Per-package counts

| Package | Files |
| --- | --: |
| `(root)` | 355 |
| `@danielsimonjr/sciengjs` | 136 |

## All files

| File | Package | Area | Disposition | Lines |
| --- | --- | --- | --- | --: |
| `scripts/browser-soak.mjs` | (root) | tools | tool | 250 |
| `scripts/build-changelog.mjs` | (root) | tools | tool | 220 |
| `scripts/check-audit.mjs` | (root) | tools | tool | 150 |
| `scripts/check-temp-leaks.mjs` | (root) | tools | tool | 117 |
| `scripts/embedded-versions.mjs` | (root) | tools | tool | 24 |
| `scripts/mermaid-licenses.mjs` | (root) | tools | tool | 73 |
| `scripts/mutation-plan.mjs` | (root) | tools | tool | 81 |
| `scripts/prepare-build.mjs` | (root) | tools | tool | 110 |
| `scripts/release-guard.mjs` | (root) | tools | tool | 760 |
| `scripts/sync-pins.mjs` | (root) | tools | tool | 248 |
| `src/assets.ts` | @danielsimonjr/sciengjs | src | build-entry | 88 |
| `src/browser/backend-pdf.ts` | @danielsimonjr/sciengjs | src | build-entry | 17 |
| `src/browser/backend-png.ts` | @danielsimonjr/sciengjs | src | build-entry | 24 |
| `src/browser/cdp.ts` | @danielsimonjr/sciengjs | src | build-entry | 221 |
| `src/browser/element.ts` | @danielsimonjr/sciengjs | src | build-entry | 93 |
| `src/browser/flags.ts` | @danielsimonjr/sciengjs | src | build-entry | 42 |
| `src/browser/index.ts` | @danielsimonjr/sciengjs | src | build-entry | 5 |
| `src/browser/input.ts` | @danielsimonjr/sciengjs | src | build-entry | 127 |
| `src/browser/launcher.ts` | @danielsimonjr/sciengjs | src | build-entry | 170 |
| `src/browser/page.ts` | @danielsimonjr/sciengjs | src | build-entry | 83 |
| `src/browser/pinned.ts` | @danielsimonjr/sciengjs | src | build-entry | 63 |
| `src/browser/processes.ts` | @danielsimonjr/sciengjs | src | build-entry | 250 |
| `src/browser/profile.ts` | @danielsimonjr/sciengjs | src | build-entry | 148 |
| `src/browser/proxy.ts` | @danielsimonjr/sciengjs | src | build-entry | 77 |
| `src/browser/reap.ts` | @danielsimonjr/sciengjs | src | build-entry | 138 |
| `src/browser/render.ts` | @danielsimonjr/sciengjs | src | build-entry | 959 |
| `src/config.ts` | @danielsimonjr/sciengjs | src | build-entry | 332 |
| `src/core.ts` | @danielsimonjr/sciengjs | src | build-entry | 229 |
| `src/errors.ts` | @danielsimonjr/sciengjs | src | build-entry | 80 |
| `src/graph/backend-pdf.ts` | @danielsimonjr/sciengjs | src | build-entry | 16 |
| `src/graph/backend-png.ts` | @danielsimonjr/sciengjs | src | build-entry | 105 |
| `src/graph/backend-svg.ts` | @danielsimonjr/sciengjs | src | build-entry | 14 |
| `src/graph/dot.ts` | @danielsimonjr/sciengjs | src | build-entry | 66 |
| `src/graph/image.ts` | @danielsimonjr/sciengjs | src | build-entry | 290 |
| `src/graph/index.ts` | @danielsimonjr/sciengjs | src | build-entry | 3 |
| `src/graph/text.ts` | @danielsimonjr/sciengjs | src | build-entry | 17 |
| `src/html/address.ts` | @danielsimonjr/sciengjs | src | build-entry | 107 |
| `src/html/backend-md.ts` | @danielsimonjr/sciengjs | src | build-entry | 61 |
| `src/html/convert.ts` | @danielsimonjr/sciengjs | src | build-entry | 615 |
| `src/html/fetch-image.ts` | @danielsimonjr/sciengjs | src | build-entry | 165 |
| `src/html/images.ts` | @danielsimonjr/sciengjs | src | build-entry | 62 |
| `src/html/index.ts` | @danielsimonjr/sciengjs | src | build-entry | 2 |
| `src/html/md.ts` | @danielsimonjr/sciengjs | src | build-entry | 124 |
| `src/index.ts` | @danielsimonjr/sciengjs | src | build-entry | 42 |
| `src/math/backend-pdf.ts` | @danielsimonjr/sciengjs | src | build-entry | 15 |
| `src/math/backend-png.ts` | @danielsimonjr/sciengjs | src | build-entry | 16 |
| `src/math/backend-svg.ts` | @danielsimonjr/sciengjs | src | build-entry | 13 |
| `src/math/font-ranges.ts` | @danielsimonjr/sciengjs | src | build-entry | 108 |
| `src/math/index.ts` | @danielsimonjr/sciengjs | src | build-entry | 3 |
| `src/math/source.ts` | @danielsimonjr/sciengjs | src | build-entry | 24 |
| `src/math/tex.ts` | @danielsimonjr/sciengjs | src | build-entry | 224 |
| `src/mermaid/backend-pdf.ts` | @danielsimonjr/sciengjs | src | build-entry | 21 |
| `src/mermaid/backend-png.ts` | @danielsimonjr/sciengjs | src | build-entry | 23 |
| `src/mermaid/backend-svg.ts` | @danielsimonjr/sciengjs | src | build-entry | 22 |
| `src/mermaid/browser.ts` | @danielsimonjr/sciengjs | src | build-entry | 85 |
| `src/mermaid/class.ts` | @danielsimonjr/sciengjs | src | build-entry | 282 |
| `src/mermaid/common.ts` | @danielsimonjr/sciengjs | src | build-entry | 155 |
| `src/mermaid/diagrams.ts` | @danielsimonjr/sciengjs | src | build-entry | 21 |
| `src/mermaid/index.ts` | @danielsimonjr/sciengjs | src | build-entry | 29 |
| `src/mermaid/line-reader.ts` | @danielsimonjr/sciengjs | src | build-entry | 118 |
| `src/mermaid/render.ts` | @danielsimonjr/sciengjs | src | build-entry | 31 |
| `src/mermaid/sequence-layout.ts` | @danielsimonjr/sciengjs | src | build-entry | 314 |
| `src/mermaid/sequence.ts` | @danielsimonjr/sciengjs | src | build-entry | 331 |
| `src/mermaid/state.ts` | @danielsimonjr/sciengjs | src | build-entry | 179 |
| `src/mesh/backend-3mf.ts` | @danielsimonjr/sciengjs | src | build-entry | 18 |
| `src/mesh/backend-dfm.ts` | @danielsimonjr/sciengjs | src | build-entry | 50 |
| `src/mesh/backend-dxf.ts` | @danielsimonjr/sciengjs | src | build-entry | 44 |
| `src/mesh/backend-glb.ts` | @danielsimonjr/sciengjs | src | build-entry | 119 |
| `src/mesh/backend-html.ts` | @danielsimonjr/sciengjs | src | build-entry | 13 |
| `src/mesh/backend-pdf.ts` | @danielsimonjr/sciengjs | src | build-entry | 51 |
| `src/mesh/backend-png.ts` | @danielsimonjr/sciengjs | src | build-entry | 40 |
| `src/mesh/backend-stl.ts` | @danielsimonjr/sciengjs | src | build-entry | 20 |
| `src/mesh/cad-build.ts` | @danielsimonjr/sciengjs | src | build-entry | 990 |
| `src/mesh/cad-builder.ts` | @danielsimonjr/sciengjs | src | build-entry | 126 |
| `src/mesh/cad-document.ts` | @danielsimonjr/sciengjs | src | build-entry | 647 |
| `src/mesh/dfm.ts` | @danielsimonjr/sciengjs | src | build-entry | 109 |
| `src/mesh/drawing.ts` | @danielsimonjr/sciengjs | src | build-entry | 340 |
| `src/mesh/dxf.ts` | @danielsimonjr/sciengjs | src | build-entry | 39 |
| `src/mesh/edges.ts` | @danielsimonjr/sciengjs | src | build-entry | 310 |
| `src/mesh/file-unit.ts` | @danielsimonjr/sciengjs | src | build-entry | 338 |
| `src/mesh/finite.ts` | @danielsimonjr/sciengjs | src | build-entry | 19 |
| `src/mesh/glb.ts` | @danielsimonjr/sciengjs | src | build-entry | 207 |
| `src/mesh/holes.ts` | @danielsimonjr/sciengjs | src | build-entry | 172 |
| `src/mesh/index.ts` | @danielsimonjr/sciengjs | src | build-entry | 17 |
| `src/mesh/occt-import-js.d.ts` | @danielsimonjr/sciengjs | src | build-entry | 9 |
| `src/mesh/part-frame.ts` | @danielsimonjr/sciengjs | src | build-entry | 144 |
| `src/mesh/pinned-three.ts` | @danielsimonjr/sciengjs | src | build-entry | 22 |
| `src/mesh/read.ts` | @danielsimonjr/sciengjs | src | build-entry | 116 |
| `src/mesh/section-index.ts` | @danielsimonjr/sciengjs | src | build-entry | 226 |
| `src/mesh/stl.ts` | @danielsimonjr/sciengjs | src | build-entry | 66 |
| `src/mesh/threemf.ts` | @danielsimonjr/sciengjs | src | build-entry | 224 |
| `src/mesh/viewer-script.ts` | @danielsimonjr/sciengjs | src | build-entry | 206 |
| `src/mesh/viewer.ts` | @danielsimonjr/sciengjs | src | build-entry | 60 |
| `src/mesh/wall-clearance.ts` | @danielsimonjr/sciengjs | src | build-entry | 184 |
| `src/nesting.ts` | @danielsimonjr/sciengjs | src | build-entry | 28 |
| `src/options.ts` | @danielsimonjr/sciengjs | src | build-entry | 217 |
| `src/pairs.ts` | @danielsimonjr/sciengjs | src | build-entry | 104 |
| `src/plot/backend-html.ts` | @danielsimonjr/sciengjs | src | build-entry | 14 |
| `src/plot/backend-pdf.ts` | @danielsimonjr/sciengjs | src | build-entry | 24 |
| `src/plot/backend-png.ts` | @danielsimonjr/sciengjs | src | build-entry | 13 |
| `src/plot/backend-svg.ts` | @danielsimonjr/sciengjs | src | build-entry | 22 |
| `src/plot/control.ts` | @danielsimonjr/sciengjs | src | build-entry | 920 |
| `src/plot/index.ts` | @danielsimonjr/sciengjs | src | build-entry | 7 |
| `src/plot/plotter.ts` | @danielsimonjr/sciengjs | src | build-entry | 568 |
| `src/plot/reader.ts` | @danielsimonjr/sciengjs | src | build-entry | 282 |
| `src/plot/ticks.ts` | @danielsimonjr/sciengjs | src | build-entry | 76 |
| `src/range.ts` | @danielsimonjr/sciengjs | src | build-entry | 36 |
| `src/raster/index.ts` | @danielsimonjr/sciengjs | src | build-entry | 107 |
| `src/raster/warnings.ts` | @danielsimonjr/sciengjs | src | build-entry | 181 |
| `src/registry.ts` | @danielsimonjr/sciengjs | src | build-entry | 94 |
| `src/scan-work.ts` | @danielsimonjr/sciengjs | src | build-entry | 51 |
| `src/svg/safe.ts` | @danielsimonjr/sciengjs | src | build-entry | 416 |
| `src/sysml/backend-pdf.ts` | @danielsimonjr/sciengjs | src | build-entry | 12 |
| `src/sysml/backend-png.ts` | @danielsimonjr/sciengjs | src | build-entry | 12 |
| `src/sysml/backend-svg.ts` | @danielsimonjr/sciengjs | src | build-entry | 9 |
| `src/sysml/index.ts` | @danielsimonjr/sciengjs | src | build-entry | 22 |
| `src/sysml/parse.ts` | @danielsimonjr/sciengjs | src | build-entry | 658 |
| `src/sysml/render.ts` | @danielsimonjr/sciengjs | src | build-entry | 19 |
| `src/sysml/tokens.ts` | @danielsimonjr/sciengjs | src | build-entry | 105 |
| `src/sysml/views.ts` | @danielsimonjr/sciengjs | src | build-entry | 197 |
| `src/tex/backend-pdf.ts` | @danielsimonjr/sciengjs | src | build-entry | 11 |
| `src/tex/backend-png.ts` | @danielsimonjr/sciengjs | src | build-entry | 12 |
| `src/tex/backend-svg.ts` | @danielsimonjr/sciengjs | src | build-entry | 9 |
| `src/tex/bundles.ts` | @danielsimonjr/sciengjs | src | build-entry | 378 |
| `src/tex/detect.ts` | @danielsimonjr/sciengjs | src | build-entry | 528 |
| `src/tex/dvi.ts` | @danielsimonjr/sciengjs | src | build-entry | 321 |
| `src/tex/fontmap.ts` | @danielsimonjr/sciengjs | src | build-entry | 97 |
| `src/tex/host.ts` | @danielsimonjr/sciengjs | src | build-entry | 338 |
| `src/tex/index.ts` | @danielsimonjr/sciengjs | src | build-entry | 17 |
| `src/tex/preamble.ts` | @danielsimonjr/sciengjs | src | build-entry | 227 |
| `src/tex/render.ts` | @danielsimonjr/sciengjs | src | build-entry | 162 |
| `src/tex/run.ts` | @danielsimonjr/sciengjs | src | build-entry | 93 |
| `src/tex/specials.ts` | @danielsimonjr/sciengjs | src | build-entry | 166 |
| `src/tex/stage.ts` | @danielsimonjr/sciengjs | src | build-entry | 163 |
| `src/tex/tfm.ts` | @danielsimonjr/sciengjs | src | build-entry | 38 |
| `src/tex/type1.ts` | @danielsimonjr/sciengjs | src | build-entry | 404 |
| `src/tex/vfs.ts` | @danielsimonjr/sciengjs | src | build-entry | 88 |
| `src/tex/wasm.ts` | @danielsimonjr/sciengjs | src | build-entry | 26 |
| `src/timer.ts` | @danielsimonjr/sciengjs | src | build-entry | 34 |
| `src/types.ts` | @danielsimonjr/sciengjs | src | build-entry | 107 |
| `src/version.ts` | @danielsimonjr/sciengjs | src | build-entry | 3 |
| `src/worker/entry.ts` | @danielsimonjr/sciengjs | src | build-entry | 45 |
| `src/worker/protocol.ts` | @danielsimonjr/sciengjs | src | build-entry | 86 |
| `src/worker/run.ts` | @danielsimonjr/sciengjs | src | build-entry | 275 |
| `src/worker/thrown.ts` | @danielsimonjr/sciengjs | src | build-entry | 47 |
| `src/worker/wasm-limit.ts` | @danielsimonjr/sciengjs | src | build-entry | 43 |
| `test/corpus/gallery.ts` | (root) | tests | test | 91 |
| `test/corpus/regenerate-dot.ts` | (root) | tests | test | 24 |
| `test/corpus/regenerate-math.ts` | (root) | tests | test | 19 |
| `test/corpus/regenerate-mermaid-browser.ts` | (root) | tests | test | 30 |
| `test/corpus/regenerate-mermaid.ts` | (root) | tests | test | 45 |
| `test/corpus/regenerate-mesh.ts` | (root) | tests | test | 23 |
| `test/corpus/regenerate-sysml.ts` | (root) | tests | test | 46 |
| `test/corpus/regenerate-tikz.ts` | (root) | tests | test | 49 |
| `test/integration/browser-egress.test.ts` | (root) | tests | test | 165 |
| `test/integration/browser-element.test.ts` | (root) | tests | test | 154 |
| `test/integration/browser-lifetime.test.ts` | (root) | tests | test | 162 |
| `test/integration/browser-navigation.test.ts` | (root) | tests | test | 55 |
| `test/integration/browser-render.test.ts` | (root) | tests | test | 196 |
| `test/integration/browser-svg-page-policy.test.ts` | (root) | tests | test | 39 |
| `test/integration/gallery.test.ts` | (root) | tests | test | 93 |
| `test/integration/mermaid-browser-capture.test.ts` | (root) | tests | test | 108 |
| `test/integration/mermaid-browser-corpus.test.ts` | (root) | tests | test | 67 |
| `test/integration/mermaid-browser.test.ts` | (root) | tests | test | 74 |
| `test/integration/mermaid-embedded-reach.test.ts` | (root) | tests | test | 178 |
| `test/integration/mesh-viewer.test.ts` | (root) | tests | test | 165 |
| `test/integration/page-checker.test.ts` | (root) | tests | test | 125 |
| `test/integration/pdf-pages.test.ts` | (root) | tests | test | 61 |
| `test/integration/plot-pdf.test.ts` | (root) | tests | test | 139 |
| `test/integration/svg-output-safety-browser.test.ts` | (root) | tests | test | 106 |
| `test/integration/tex-font-rdf.test.ts` | (root) | tests | test | 82 |
| `test/integration/tex-fontenc.test.ts` | (root) | tests | test | 69 |
| `test/integration/tex-latin-modern.test.ts` | (root) | tests | test | 85 |
| `test/integration/tex-libraries.test.ts` | (root) | tests | test | 174 |
| `test/integration/tex-render.test.ts` | (root) | tests | test | 61 |
| `test/integration/tex-special-markup.test.ts` | (root) | tests | test | 93 |
| `test/integration/tikz-corpus.test.ts` | (root) | tests | test | 80 |
| `test/integration/tikz-render.test.ts` | (root) | tests | test | 75 |
| `test/integration/viewer-watch.test.ts` | (root) | tests | test | 196 |
| `test/mutation/run-mutants-policy.test.ts` | (root) | tests | test | 210 |
| `test/mutation/run-mutants.mjs` | (root) | tests | test | 409 |
| `test/mutation/run-mutants.test.ts` | (root) | tests | test | 310 |
| `test/node/backends/browser-hang.mjs` | (root) | tests | test | 20 |
| `test/node/backends/browser-oom.mjs` | (root) | tests | test | 18 |
| `test/node/backends/heap.mjs` | (root) | tests | test | 5 |
| `test/node/backends/loop.mjs` | (root) | tests | test | 6 |
| `test/node/backends/ok.mjs` | (root) | tests | test | 4 |
| `test/node/backends/overflow.mjs` | (root) | tests | test | 7 |
| `test/node/backends/tex-source.mjs` | (root) | tests | test | 28 |
| `test/node/backends/throws.mjs` | (root) | tests | test | 27 |
| `test/node/backends/wasm-grow.mjs` | (root) | tests | test | 15 |
| `test/node/browser-gates.mjs` | (root) | tests | test | 292 |
| `test/node/browser-lifetime.node.mjs` | (root) | tests | test | 34 |
| `test/node/browser-probe.mjs` | (root) | tests | test | 207 |
| `test/node/browser-probe.node.mjs` | (root) | tests | test | 82 |
| `test/node/eval-render.node.mjs` | (root) | tests | test | 17 |
| `test/node/fixtures/render-under-node-test.fixture.mjs` | (root) | tests | test | 10 |
| `test/node/heap-floor.node.mjs` | (root) | tests | test | 32 |
| `test/node/math.node.mjs` | (root) | tests | test | 32 |
| `test/node/mesh.node.mjs` | (root) | tests | test | 36 |
| `test/node/tex-render-time.mjs` | (root) | tests | test | 126 |
| `test/node/tex-timeout.node.mjs` | (root) | tests | test | 48 |
| `test/node/wasm-limit.node.mjs` | (root) | tests | test | 29 |
| `test/node/worker-execargv.node.mjs` | (root) | tests | test | 33 |
| `test/node/worker.node.mjs` | (root) | tests | test | 45 |
| `test/scripts/audit-gate.test.mjs` | (root) | tests | test | 157 |
| `test/scripts/browser-soak.test.mjs` | (root) | tests | test | 204 |
| `test/scripts/build-changelog.test.mjs` | (root) | tests | test | 423 |
| `test/scripts/ci-coverage.test.mjs` | (root) | tests | test | 107 |
| `test/scripts/docs-truth.test.mjs` | (root) | tests | test | 251 |
| `test/scripts/embedded-version-lib.test.mjs` | (root) | tests | test | 41 |
| `test/scripts/embedded-versions.test.mjs` | (root) | tests | test | 69 |
| `test/scripts/mermaid-licenses.test.mjs` | (root) | tests | test | 79 |
| `test/scripts/mutation-ci.test.mjs` | (root) | tests | test | 94 |
| `test/scripts/mutation-plan.test.mjs` | (root) | tests | test | 93 |
| `test/scripts/own-temp-child.test.mjs` | (root) | tests | test | 82 |
| `test/scripts/package-scripts.test.mjs` | (root) | tests | test | 65 |
| `test/scripts/pin-literals.test.mjs` | (root) | tests | test | 108 |
| `test/scripts/release-guard.test.mjs` | (root) | tests | test | 848 |
| `test/scripts/release-procedure.test.mjs` | (root) | tests | test | 120 |
| `test/scripts/release-requirements.test.mjs` | (root) | tests | test | 125 |
| `test/scripts/repo-tools-pin.test.mjs` | (root) | tests | test | 53 |
| `test/scripts/runtime-closure.test.mjs` | (root) | tests | test | 81 |
| `test/scripts/sync-pins.test.mjs` | (root) | tests | test | 263 |
| `test/scripts/temp-leaks.test.mjs` | (root) | tests | test | 131 |
| `test/scripts/tex-gate-bundle-url.test.mjs` | (root) | tests | test | 39 |
| `test/scripts/workflow-policy.test.mjs` | (root) | tests | test | 241 |
| `test/smoke/smoke.mjs` | (root) | tests | test | 244 |
| `test/support/assets-fixture.ts` | (root) | tests | test | 131 |
| `test/support/bun-scan.ts` | (root) | tests | test | 62 |
| `test/support/cad-deep.ts` | (root) | tests | test | 84 |
| `test/support/cad-small-stack.mjs` | (root) | tests | test | 36 |
| `test/support/cad-units.ts` | (root) | tests | test | 156 |
| `test/support/ci-coverage.mjs` | (root) | tests | test | 75 |
| `test/support/edge-parts.ts` | (root) | tests | test | 62 |
| `test/support/entry-points.mjs` | (root) | tests | test | 63 |
| `test/support/gallery.ts` | (root) | tests | test | 198 |
| `test/support/glb-reader.ts` | (root) | tests | test | 172 |
| `test/support/heap-floor-child.mjs` | (root) | tests | test | 19 |
| `test/support/limits.ts` | (root) | tests | test | 31 |
| `test/support/mermaid-page-probe.ts` | (root) | tests | test | 90 |
| `test/support/mesh-summary.ts` | (root) | tests | test | 57 |
| `test/support/network-guard.ts` | (root) | tests | test | 44 |
| `test/support/network-spy.mjs` | (root) | tests | test | 37 |
| `test/support/own-temp-child.mjs` | (root) | tests | test | 23 |
| `test/support/page-checker.ts` | (root) | tests | test | 414 |
| `test/support/pdf-inspect.ts` | (root) | tests | test | 100 |
| `test/support/png-decode.ts` | (root) | tests | test | 114 |
| `test/support/private-tmp.ts` | (root) | tests | test | 73 |
| `test/support/process-list.ts` | (root) | tests | test | 2 |
| `test/support/reap.ts` | (root) | tests | test | 101 |
| `test/support/rejections.ts` | (root) | tests | test | 51 |
| `test/support/review-page.ts` | (root) | tests | test | 48 |
| `test/support/runtime-closure.mjs` | (root) | tests | test | 34 |
| `test/support/settings.ts` | (root) | tests | test | 31 |
| `test/support/stubs/stub-browser-crash.ts` | (root) | tests | test | 20 |
| `test/support/stubs/stub-bundles.ts` | (root) | tests | test | 22 |
| `test/support/stubs/stub-dot.ts` | (root) | tests | test | 26 |
| `test/support/stubs/stub-echo.ts` | (root) | tests | test | 5 |
| `test/support/stubs/stub-foreign-error.ts` | (root) | tests | test | 14 |
| `test/support/stubs/stub-prototype-probe.ts` | (root) | tests | test | 21 |
| `test/support/svg-compare.ts` | (root) | tests | test | 74 |
| `test/support/svg-invariant.ts` | (root) | tests | test | 141 |
| `test/support/svg-labels.ts` | (root) | tests | test | 26 |
| `test/support/sysml-corpus.ts` | (root) | tests | test | 11 |
| `test/support/test-registry.ts` | (root) | tests | test | 33 |
| `test/support/tex-engine.ts` | (root) | tests | test | 49 |
| `test/support/tex-fixtures.ts` | (root) | tests | test | 216 |
| `test/support/tex-folder.ts` | (root) | tests | test | 20 |
| `test/support/tex-render-gate.mjs` | (root) | tests | test | 67 |
| `test/support/tikz-corpus.ts` | (root) | tests | test | 51 |
| `test/support/wasm-growth-child.mjs` | (root) | tests | test | 40 |
| `test/support/workflow-policy.mjs` | (root) | tests | test | 171 |
| `test/support/xml-wellformed.ts` | (root) | tests | test | 45 |
| `test/tex-tools/etrip-gate.test.mjs` | (root) | tests | test | 149 |
| `test/tex-tools/library-table.test.mjs` | (root) | tests | test | 97 |
| `test/tex-tools/primitives.test.mjs` | (root) | tests | test | 22 |
| `test/tex-tools/release-sources.test.mjs` | (root) | tests | test | 157 |
| `test/tex-tools/tangle.test.mjs` | (root) | tests | test | 21 |
| `test/tex-tools/trip-gate.test.mjs` | (root) | tests | test | 80 |
| `test/types/options-types.check.ts` | (root) | tests | test | 96 |
| `test/unit/assets.test.ts` | (root) | tests | test | 131 |
| `test/unit/browser-capture.test.ts` | (root) | tests | test | 181 |
| `test/unit/browser-cdp.test.ts` | (root) | tests | test | 157 |
| `test/unit/browser-element.test.ts` | (root) | tests | test | 144 |
| `test/unit/browser-env.test.ts` | (root) | tests | test | 13 |
| `test/unit/browser-flags.test.ts` | (root) | tests | test | 34 |
| `test/unit/browser-input.test.ts` | (root) | tests | test | 124 |
| `test/unit/browser-kill-tree.test.ts` | (root) | tests | test | 28 |
| `test/unit/browser-launcher.test.ts` | (root) | tests | test | 97 |
| `test/unit/browser-page.test.ts` | (root) | tests | test | 47 |
| `test/unit/browser-pdf-pairs.test.ts` | (root) | tests | test | 33 |
| `test/unit/browser-pinned.test.ts` | (root) | tests | test | 99 |
| `test/unit/browser-profile.test.ts` | (root) | tests | test | 125 |
| `test/unit/browser-proxy.test.ts` | (root) | tests | test | 51 |
| `test/unit/browser-stage.test.ts` | (root) | tests | test | 64 |
| `test/unit/browser-wait-exit.test.ts` | (root) | tests | test | 45 |
| `test/unit/cad-build.test.ts` | (root) | tests | test | 252 |
| `test/unit/cad-deep-nesting.test.ts` | (root) | tests | test | 182 |
| `test/unit/cad-document.test.ts` | (root) | tests | test | 163 |
| `test/unit/cad-names.test.ts` | (root) | tests | test | 250 |
| `test/unit/cad-numeric-contract.test.ts` | (root) | tests | test | 484 |
| `test/unit/cad-walk-order.test.ts` | (root) | tests | test | 79 |
| `test/unit/capability-routes.test.ts` | (root) | tests | test | 179 |
| `test/unit/cleanup-failure.test.ts` | (root) | tests | test | 30 |
| `test/unit/config-assets.test.ts` | (root) | tests | test | 111 |
| `test/unit/config.test.ts` | (root) | tests | test | 368 |
| `test/unit/corpus-coverage.test.ts` | (root) | tests | test | 89 |
| `test/unit/error-column.test.ts` | (root) | tests | test | 219 |
| `test/unit/errors.test.ts` | (root) | tests | test | 69 |
| `test/unit/gallery-page.test.ts` | (root) | tests | test | 347 |
| `test/unit/glb-writer.test.ts` | (root) | tests | test | 252 |
| `test/unit/graph-corpus.test.ts` | (root) | tests | test | 47 |
| `test/unit/graph-dot.test.ts` | (root) | tests | test | 79 |
| `test/unit/graph-image.test.ts` | (root) | tests | test | 163 |
| `test/unit/graph-large.test.ts` | (root) | tests | test | 27 |
| `test/unit/graph-network.test.ts` | (root) | tests | test | 100 |
| `test/unit/graph-png.test.ts` | (root) | tests | test | 224 |
| `test/unit/graph-registry.test.ts` | (root) | tests | test | 34 |
| `test/unit/graph-svg-backend.test.ts` | (root) | tests | test | 55 |
| `test/unit/heap-floor-bun.test.ts` | (root) | tests | test | 23 |
| `test/unit/html-address.test.ts` | (root) | tests | test | 164 |
| `test/unit/html-convert-escape.test.ts` | (root) | tests | test | 189 |
| `test/unit/html-convert.test.ts` | (root) | tests | test | 231 |
| `test/unit/html-fetch-image.test.ts` | (root) | tests | test | 166 |
| `test/unit/html-md-render.test.ts` | (root) | tests | test | 124 |
| `test/unit/index-exports.test.ts` | (root) | tests | test | 9 |
| `test/unit/math-backends.test.ts` | (root) | tests | test | 131 |
| `test/unit/math-char-limit.test.ts` | (root) | tests | test | 72 |
| `test/unit/math-chem-limit.test.ts` | (root) | tests | test | 85 |
| `test/unit/math-corpus.test.ts` | (root) | tests | test | 48 |
| `test/unit/math-registry.test.ts` | (root) | tests | test | 34 |
| `test/unit/math-svg.test.ts` | (root) | tests | test | 134 |
| `test/unit/mermaid-browser-route.test.ts` | (root) | tests | test | 22 |
| `test/unit/mermaid-class.test.ts` | (root) | tests | test | 283 |
| `test/unit/mermaid-common.test.ts` | (root) | tests | test | 120 |
| `test/unit/mermaid-corpus.test.ts` | (root) | tests | test | 48 |
| `test/unit/mermaid-linear-scan.test.ts` | (root) | tests | test | 138 |
| `test/unit/mermaid-network.test.ts` | (root) | tests | test | 33 |
| `test/unit/mermaid-registry.test.ts` | (root) | tests | test | 34 |
| `test/unit/mermaid-render.test.ts` | (root) | tests | test | 134 |
| `test/unit/mermaid-route-lenient.test.ts` | (root) | tests | test | 56 |
| `test/unit/mermaid-routing-scan.test.ts` | (root) | tests | test | 49 |
| `test/unit/mermaid-routing.test.ts` | (root) | tests | test | 44 |
| `test/unit/mermaid-sequence.test.ts` | (root) | tests | test | 467 |
| `test/unit/mermaid-state.test.ts` | (root) | tests | test | 220 |
| `test/unit/mermaid-xml.test.ts` | (root) | tests | test | 191 |
| `test/unit/mesh-3mf.test.ts` | (root) | tests | test | 200 |
| `test/unit/mesh-corpus.test.ts` | (root) | tests | test | 34 |
| `test/unit/mesh-dfm-cost.test.ts` | (root) | tests | test | 93 |
| `test/unit/mesh-dfm-curved.test.ts` | (root) | tests | test | 89 |
| `test/unit/mesh-dfm-orientation.test.ts` | (root) | tests | test | 235 |
| `test/unit/mesh-dfm-reach.test.ts` | (root) | tests | test | 57 |
| `test/unit/mesh-dfm.test.ts` | (root) | tests | test | 681 |
| `test/unit/mesh-drawing-limit.test.ts` | (root) | tests | test | 114 |
| `test/unit/mesh-drawing.test.ts` | (root) | tests | test | 391 |
| `test/unit/mesh-dxf.test.ts` | (root) | tests | test | 371 |
| `test/unit/mesh-edges-linear.test.ts` | (root) | tests | test | 199 |
| `test/unit/mesh-edges.test.ts` | (root) | tests | test | 122 |
| `test/unit/mesh-finite.test.ts` | (root) | tests | test | 277 |
| `test/unit/mesh-glb.test.ts` | (root) | tests | test | 114 |
| `test/unit/mesh-holes.test.ts` | (root) | tests | test | 107 |
| `test/unit/mesh-large.test.ts` | (root) | tests | test | 53 |
| `test/unit/mesh-limit.test.ts` | (root) | tests | test | 50 |
| `test/unit/mesh-png-order.test.ts` | (root) | tests | test | 87 |
| `test/unit/mesh-section-index.test.ts` | (root) | tests | test | 174 |
| `test/unit/mesh-unit-scan.test.ts` | (root) | tests | test | 211 |
| `test/unit/mesh-units.test.ts` | (root) | tests | test | 217 |
| `test/unit/mesh-viewer.test.ts` | (root) | tests | test | 153 |
| `test/unit/nesting-scan.test.ts` | (root) | tests | test | 17 |
| `test/unit/nesting.test.ts` | (root) | tests | test | 158 |
| `test/unit/no-bun-api.test.ts` | (root) | tests | test | 39 |
| `test/unit/no-sandbox-flag.test.ts` | (root) | tests | test | 44 |
| `test/unit/options-contract.test.ts` | (root) | tests | test | 190 |
| `test/unit/options-export.test.ts` | (root) | tests | test | 48 |
| `test/unit/options-render.test.ts` | (root) | tests | test | 197 |
| `test/unit/options-table.test.ts` | (root) | tests | test | 214 |
| `test/unit/options-types-gate.test.ts` | (root) | tests | test | 20 |
| `test/unit/page-checker-io.test.ts` | (root) | tests | test | 148 |
| `test/unit/plot-control.test.ts` | (root) | tests | test | 428 |
| `test/unit/plot-corpus.test.ts` | (root) | tests | test | 32 |
| `test/unit/plot-html.test.ts` | (root) | tests | test | 91 |
| `test/unit/plot-pdf.test.ts` | (root) | tests | test | 117 |
| `test/unit/plot-reader.test.ts` | (root) | tests | test | 208 |
| `test/unit/plot-registry.test.ts` | (root) | tests | test | 63 |
| `test/unit/plot-svg.test.ts` | (root) | tests | test | 553 |
| `test/unit/plot-ticks.test.ts` | (root) | tests | test | 93 |
| `test/unit/process-group.test.ts` | (root) | tests | test | 96 |
| `test/unit/process-guard.test.ts` | (root) | tests | test | 59 |
| `test/unit/process-list.test.ts` | (root) | tests | test | 51 |
| `test/unit/profile-singleton.test.ts` | (root) | tests | test | 45 |
| `test/unit/raster-init.test.ts` | (root) | tests | test | 41 |
| `test/unit/raster-warnings.test.ts` | (root) | tests | test | 153 |
| `test/unit/raster.test.ts` | (root) | tests | test | 118 |
| `test/unit/readme-config.test.ts` | (root) | tests | test | 88 |
| `test/unit/readme-mermaid.test.ts` | (root) | tests | test | 21 |
| `test/unit/reap-job.test.ts` | (root) | tests | test | 325 |
| `test/unit/remove-temp-folder.test.ts` | (root) | tests | test | 83 |
| `test/unit/render-bom.test.ts` | (root) | tests | test | 98 |
| `test/unit/render-cleanup.test.ts` | (root) | tests | test | 119 |
| `test/unit/render-page-config.test.ts` | (root) | tests | test | 29 |
| `test/unit/render.test.ts` | (root) | tests | test | 174 |
| `test/unit/review-page.test.ts` | (root) | tests | test | 61 |
| `test/unit/stage-network.test.ts` | (root) | tests | test | 137 |
| `test/unit/svg-animation.test.ts` | (root) | tests | test | 256 |
| `test/unit/svg-compare.test.ts` | (root) | tests | test | 74 |
| `test/unit/svg-labels.test.ts` | (root) | tests | test | 38 |
| `test/unit/svg-output-safety.test.ts` | (root) | tests | test | 202 |
| `test/unit/svg-sanitize.test.ts` | (root) | tests | test | 203 |
| `test/unit/svg-stage-png.test.ts` | (root) | tests | test | 163 |
| `test/unit/sysml-backends.test.ts` | (root) | tests | test | 51 |
| `test/unit/sysml-bdd-inherited.test.ts` | (root) | tests | test | 157 |
| `test/unit/sysml-corpus.test.ts` | (root) | tests | test | 69 |
| `test/unit/sysml-parse.test.ts` | (root) | tests | test | 307 |
| `test/unit/sysml-views.test.ts` | (root) | tests | test | 183 |
| `test/unit/teardown.test.ts` | (root) | tests | test | 33 |
| `test/unit/tex-bundle-download.test.ts` | (root) | tests | test | 273 |
| `test/unit/tex-bundle-service.test.ts` | (root) | tests | test | 274 |
| `test/unit/tex-bundle-wiring.test.ts` | (root) | tests | test | 152 |
| `test/unit/tex-bundles.test.ts` | (root) | tests | test | 179 |
| `test/unit/tex-core-preload.test.ts` | (root) | tests | test | 129 |
| `test/unit/tex-detect-scale.test.ts` | (root) | tests | test | 204 |
| `test/unit/tex-detect.test.ts` | (root) | tests | test | 334 |
| `test/unit/tex-dvi.test.ts` | (root) | tests | test | 229 |
| `test/unit/tex-folder.test.ts` | (root) | tests | test | 81 |
| `test/unit/tex-font-missing.test.ts` | (root) | tests | test | 81 |
| `test/unit/tex-fontmap.test.ts` | (root) | tests | test | 116 |
| `test/unit/tex-host-names.test.ts` | (root) | tests | test | 28 |
| `test/unit/tex-libraries.test.ts` | (root) | tests | test | 253 |
| `test/unit/tex-limits.test.ts` | (root) | tests | test | 100 |
| `test/unit/tex-preamble.test.ts` | (root) | tests | test | 315 |
| `test/unit/tex-render-budget.test.ts` | (root) | tests | test | 84 |
| `test/unit/tex-render-gate.test.ts` | (root) | tests | test | 115 |
| `test/unit/tex-specials.test.ts` | (root) | tests | test | 128 |
| `test/unit/tex-svg-sanitize.test.ts` | (root) | tests | test | 105 |
| `test/unit/tex-tfm.test.ts` | (root) | tests | test | 55 |
| `test/unit/tex-type1.test.ts` | (root) | tests | test | 290 |
| `test/unit/tex-vfs.test.ts` | (root) | tests | test | 127 |
| `test/unit/tex-wiring.test.ts` | (root) | tests | test | 62 |
| `test/unit/third-party-notices.test.ts` | (root) | tests | test | 21 |
| `test/unit/three-pinned.test.ts` | (root) | tests | test | 64 |
| `test/unit/version.test.ts` | (root) | tests | test | 23 |
| `test/unit/worker-exec-argv.test.ts` | (root) | tests | test | 115 |
| `test/unit/worker-reap.test.ts` | (root) | tests | test | 227 |
| `test/unit/worker-run.test.ts` | (root) | tests | test | 106 |
| `test/unit/worker-wasm-limit.test.ts` | (root) | tests | test | 153 |
| `tools/options-readme.ts` | (root) | tools | tool | 67 |
| `tools/tex/add-bundle-package.mjs` | (root) | tools | tool | 39 |
| `tools/tex/build-lib.mjs` | (root) | tools | tool | 71 |
| `tools/tex/build.mjs` | (root) | tools | tool | 88 |
| `tools/tex/bundle-tree.mjs` | (root) | tools | tool | 27 |
| `tools/tex/bundles.mjs` | (root) | tools | tool | 155 |
| `tools/tex/check-bundles.mjs` | (root) | tools | tool | 45 |
| `tools/tex/check-format.mjs` | (root) | tools | tool | 19 |
| `tools/tex/compare-builds.mjs` | (root) | tools | tool | 13 |
| `tools/tex/compile-cli.mjs` | (root) | tools | tool | 18 |
| `tools/tex/etrip-gate.mjs` | (root) | tools | tool | 409 |
| `tools/tex/etrip.mjs` | (root) | tools | tool | 86 |
| `tools/tex/library-table.mjs` | (root) | tools | tool | 122 |
| `tools/tex/linediff.mjs` | (root) | tools | tool | 53 |
| `tools/tex/pascal.mjs` | (root) | tools | tool | 1402 |
| `tools/tex/primitives.mjs` | (root) | tools | tool | 33 |
| `tools/tex/readme-libraries.ts` | (root) | tools | tool | 97 |
| `tools/tex/record-bundle-files.ts` | (root) | tools | tool | 41 |
| `tools/tex/record-library-files.ts` | (root) | tools | tool | 44 |
| `tools/tex/render.mjs` | (root) | tools | tool | 84 |
| `tools/tex/run-texware.mjs` | (root) | tools | tool | 29 |
| `tools/tex/set-bundle-includes.mjs` | (root) | tools | tool | 78 |
| `tools/tex/sizes.mjs` | (root) | tools | tool | 12 |
| `tools/tex/tangle-cli.mjs` | (root) | tools | tool | 18 |
| `tools/tex/tangle.mjs` | (root) | tools | tool | 531 |
| `tools/tex/tex-run.mjs` | (root) | tools | tool | 36 |
| `tools/tex/tree.mjs` | (root) | tools | tool | 46 |
| `tools/tex/trip-gate.mjs` | (root) | tools | tool | 65 |
| `tools/tex/trip-steps.mjs` | (root) | tools | tool | 49 |
| `tools/tex/trip.mjs` | (root) | tools | tool | 93 |
| `tools/tex/wasm.mjs` | (root) | tools | tool | 177 |
| `tools/viewer/watch.ts` | (root) | tools | tool | 143 |
| `trials/t1-graph/compare-layout.mjs` | (root) | src | orphan | 74 |
| `trials/t1-graph/make-sources.mjs` | (root) | src | orphan | 19 |
| `trials/t1-graph/measure.mjs` | (root) | src | orphan | 129 |
| `trials/t2-mesh/measure.mjs` | (root) | src | orphan | 178 |
| `trials/t3-tex/shim/index.cjs` | (root) | src | orphan | 87 |
| `trials/t3-tex/tools/build-format.cjs` | (root) | tools | tool | 53 |
| `trials/t3-tex/tools/collect.mjs` | (root) | tools | tool | 22 |
| `trials/t3-tex/tools/make-bundle.mjs` | (root) | tools | tool | 31 |
| `trials/t3-tex/tools/measure.mjs` | (root) | tools | tool | 154 |
| `trials/t3-tex/tools/sizes.mjs` | (root) | tools | tool | 17 |
| `trials/t3-tex/tools/tex-engine.mjs` | (root) | tools | tool | 62 |
| `trials/t4-browser/assets/pinned.js` | (root) | src | orphan | 8 |
| `trials/t4-browser/measure.mjs` | (root) | src | orphan | 912 |

## Skipped links

Links (symbolic links and junctions) that the census did not follow. A link can point to another repository, so no file behind a link is in this inventory or in the graph.

_None._

## Warnings

_None._

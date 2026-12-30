<!-- repo-map:no-verification -->
<!-- GENERATED FILE -- do not edit by hand.
     Regenerate with `repo-tools map`. -->

# Test Coverage Analysis

## Summary

| Metric | Count |
|--------|-------|
| Total Source Files | 472 |
| Total Test Files | 503 |
| Source Files with Tests | 352 |
| Source Files without Tests | 120 |
| Coverage (raw, direct-import) | **74.6%** |
---

## Source Files Not Imported By A Test

The following 120 source files are not directly imported by any test file:

### root/

- `assembly/index.ts`

### bpmn/

- `src/bpmn/backend-pdf.ts`
- `src/bpmn/backend-png.ts`
- `src/bpmn/backend-svg.ts`
- `src/bpmn/index.ts`

### browser/

- `src/browser/index.ts`

### check/

- `src/check/backend.ts`

### cmmn/

- `src/cmmn/backend-pdf.ts`
- `src/cmmn/backend-png.ts`
- `src/cmmn/backend-svg.ts`
- `src/cmmn/di.ts`
- `src/cmmn/index.ts`

### dicom/

- `src/dicom/backend.ts`

### dmn/

- `src/dmn/backend-pdf.ts`
- `src/dmn/backend-png.ts`
- `src/dmn/backend-svg.ts`
- `src/dmn/index.ts`

### dxf/

- `src/dxf/backend-png.ts`
- `src/dxf/index.ts`

### fits/

- `src/fits/index.ts`
- `src/fits/structure.ts`
- `src/fits/tiles.ts`

### geojson/

- `src/geojson/backend-png.ts`
- `src/geojson/collect.ts`
- `src/geojson/index.ts`

### graph/

- `src/graph/index.ts`

### hdf5/

- `src/hdf5/objects.ts`
- `src/hdf5/storage.ts`

### html/

- `src/html/backend-md.ts`
- `src/html/index.ts`

### interchange/

- `src/interchange/backend.ts`
- `src/interchange/basic.ts`
- `src/interchange/binary-check.ts`
- `src/interchange/binary-mesh.ts`
- `src/interchange/binary-page.ts`
- `src/interchange/binary-pdf.ts`
- `src/interchange/pairs.ts`

### ipynb/

- `src/ipynb/backend-html.ts`

### lean/

- `src/lean/headers.ts`

### markdown/

- `src/markdown/backend-html.ts`
- `src/markdown/inline.ts`

### math/

- `src/math/adaptor.ts`
- `src/math/runtime.ts`
- `src/math/source.ts`

### mdz/

- `src/mdz/backend-write.ts`
- `src/mdz/backend.ts`
- `src/mdz/manifest.ts`
- `src/mdz/page-images.ts`

### mermaid/

- `src/mermaid/backend-pdf.ts`
- `src/mermaid/backend-png.ts`
- `src/mermaid/backend-svg.ts`
- `src/mermaid/index.ts`
- `src/mermaid/line-reader.ts`

### mesh/

- `src/mesh/ascii-number.ts`
- `src/mesh/backend-las.ts`
- `src/mesh/backend-pdf3d.ts`
- `src/mesh/backend-ply.ts`
- `src/mesh/backend-prc.ts`
- `src/mesh/backend-u3d.ts`
- `src/mesh/grow.ts`
- `src/mesh/holes.ts`
- `src/mesh/triangle-view.ts`

### model/

- `src/model/arrays.ts`
- `src/model/fields.ts`
- `src/model/keys.ts`

### modelica/

- `src/modelica/backend-json.ts`
- `src/modelica/backend-pdf.ts`
- `src/modelica/backend-png.ts`
- `src/modelica/backend-svg.ts`

### network/

- `src/network/backend-pdf.ts`
- `src/network/backend-png.ts`
- `src/network/backend-svg.ts`
- `src/network/index.ts`

### newick/

- `src/newick/backend-png.ts`
- `src/newick/index.ts`

### outline/

- `src/outline/backend.ts`
- `src/outline/views.ts`

### plot/

- `src/plot/backend-html.ts`
- `src/plot/backend-png.ts`
- `src/plot/index.ts`

### scxml/

- `src/scxml/backend-pdf.ts`
- `src/scxml/backend-png.ts`
- `src/scxml/backend-svg.ts`
- `src/scxml/index.ts`

### sysml/

- `src/sysml/backend-pdf.ts`
- `src/sysml/backend-svg.ts`
- `src/sysml/index.ts`

### tex/

- `src/tex/backend-pdf.ts`
- `src/tex/index.ts`

### vcd/

- `src/vcd/backend-png.ts`
- `src/vcd/index.ts`
- `src/vcd/structure.ts`

### wavedrom/

- `src/wavedrom/backend-png.ts`
- `src/wavedrom/backend-svg.ts`
- `src/wavedrom/index.ts`
- `src/wavedrom/overlay.ts`

### worker/

- `src/worker/entry.ts`
- `src/worker/spawn.ts`
- `src/worker/wasm-limit.ts`

### xml/

- `src/xml/omissions.ts`

### yaml/

- `src/yaml/scalar.ts`

### t1-graph/

- `trials/t1-graph/compare-layout.mjs`
- `trials/t1-graph/make-sources.mjs`
- `trials/t1-graph/measure.mjs`

### t2-mesh/

- `trials/t2-mesh/measure.mjs`

### t3-tex/

- `trials/t3-tex/shim/index.cjs`

### t4-browser/

- `trials/t4-browser/assets/pinned.js`
- `trials/t4-browser/measure.mjs`

### t7-universal-fit/

- `trials/t7-universal-fit/check.ts`
- `trials/t7-universal-fit/controls.ts`
- `trials/t7-universal-fit/core.ts`
- `trials/t7-universal-fit/gen-cad.ts`
- `trials/t7-universal-fit/gen-opts.ts`
- `trials/t7-universal-fit/gen.ts`
- `trials/t7-universal-fit/keys.ts`
- `trials/t7-universal-fit/mappings.ts`
- `trials/t7-universal-fit/sanity.ts`
- `trials/t7-universal-fit/stats.ts`
- `trials/t7-universal-fit/v.ts`
- `trials/t7-universal-fit/vocab.ts`

---

## Source Files Imported By A Test

| Source File | Test Files |
|-------------|------------|
| `src/assets.ts` | `assets.test.ts` |
| `src/batch.ts` | `render-all.test.ts` |
| `bpmn/di.ts` | `bpmn-di.test.ts` |
| `bpmn/dot.ts` | `bpmn-dot.test.ts`, `bpmn-pools.test.ts` |
| `bpmn/model.ts` | `bpmn-corpus.test.ts`, `bpmn-di.test.ts`, `bpmn-dot.test.ts`, `bpmn-linear-scan.test.ts`, `bpmn-model.test.ts`, `bpmn-pools.test.ts`, `bpmn-svg.test.ts`, `reader-losses.test.ts` |
| `bpmn/render.ts` | `bpmn-corpus.test.ts`, `bpmn-dot.test.ts`, `bpmn-pools.test.ts`, `bpmn-svg.test.ts` |
| `bpmn/svg.ts` | `bpmn-svg.test.ts` |
| `browser/backend-pdf.ts` | `browser-element.test.ts`, `browser-stage.test.ts` |
| `browser/backend-png.ts` | `browser-element.test.ts`, `browser-stage.test.ts` |
| `browser/backend-svg-image.ts` | `chem-sdf-render.test.ts` |
| `browser/cdp.ts` | `browser-capture.test.ts`, `browser-cdp.test.ts` |
| `browser/element.ts` | `browser-element.test.ts` |
| `browser/flags.ts` | `browser-flags.test.ts` |
| `browser/input.ts` | `plot-pdf.test.ts`, `browser-element.test.ts`, `browser-input.test.ts`, `image-formats.test.ts`, `newick-backends.test.ts`, `plot-pdf.test.ts`, `vcd-backends.test.ts`, `wavedrom-backends.test.ts` |
| `browser/launcher.ts` | `browser-launcher.test.ts` |
| `browser/page.ts` | `browser-svg-page-policy.test.ts`, `ipynb-pdf.test.ts`, `markdown-pdf.test.ts`, `mermaid-browser-capture.test.ts`, `browser-page.test.ts`, `ipynb-document.test.ts`, `markdown-document.test.ts` |
| `browser/pinned.ts` | `mermaid-browser-capture.test.ts`, `mesh-viewer.test.ts`, `plot-html.test.ts`, `browser-page.test.ts`, `browser-pinned.test.ts`, `fourjs-pinned.test.ts`, `mesh-png-order.test.ts`, `mesh-viewer.test.ts`, `plot-html.test.ts` |
| `browser/processes.ts` | `browser-lifetime.test.ts`, `browser-render.test.ts`, `process-group.test.ts`, `process-guard.test.ts` |
| `browser/profile.ts` | `browser-lifetime.test.ts`, `browser-render.test.ts`, `mermaid-embedded-reach.test.ts`, `writers.test.ts`, `browser-profile.test.ts`, `model-limits.test.ts`, `nesting.test.ts`, `options-contract.test.ts`, `profile-singleton.test.ts`, `reap-job.test.ts`, `render-cleanup.test.ts`, `render-page-config.test.ts`, `warning-cap.test.ts`, `worker-exec-argv.test.ts`, `worker-reap.test.ts`, `worker-run.test.ts`, `worker-wasm-limit.test.ts` |
| `browser/proxy.ts` | `browser-proxy.test.ts` |
| `browser/reap.ts` | `browser-lifetime.test.ts`, `mermaid-embedded-reach.test.ts`, `writers.test.ts`, `model-limits.test.ts`, `nesting.test.ts`, `options-contract.test.ts`, `reap-job.test.ts`, `warning-cap.test.ts`, `worker-exec-argv.test.ts`, `worker-reap.test.ts`, `worker-run.test.ts`, `worker-wasm-limit.test.ts` |
| `browser/render.ts` | `browser-render.test.ts`, `ipynb-pdf.test.ts`, `markdown-pdf.test.ts`, `mermaid-browser-capture.test.ts`, `mesh-viewer.test.ts`, `plot-html.test.ts`, `browser-soak.test.mjs`, `browser-capture.test.ts`, `browser-env.test.ts`, `browser-kill-tree.test.ts`, `browser-launcher.test.ts`, `browser-wait-exit.test.ts`, `image-formats.test.ts`, `render-cleanup.test.ts`, `render-page-config.test.ts` |
| `cdf/backend-json.ts` | `cdf-backends.test.ts` |
| `cdf/compression.ts` | `cdf-nasa.test.ts` |
| `cdf/figure.ts` | `cdf-figure.test.ts`, `cdf-nasa.test.ts` |
| `cdf/index.ts` | `cdf-nasa.test.ts` |
| `cdf/legacy.ts` | `cdf-nasa.test.ts` |
| `cdf/plot-input.ts` | `interchange-cdf.test.ts` |
| `cdf/records.ts` | `cdf-nasa.test.ts`, `cdf-records.test.ts`, `cdf-values.test.ts` |
| `cdf/source.ts` | `cdf-backends.test.ts` |
| `cdf/structure.ts` | `cdf-nasa.test.ts` |
| `cdf/time.ts` | `cdf-nasa.test.ts`, `cdf-time.test.ts` |
| `cdf/values.ts` | `cdf-nasa.test.ts`, `cdf-values.test.ts` |
| `check/stages.ts` | `cdf-backends.test.ts`, `check-stages.test.ts`, `check.test.ts`, `chem-sdf-render.test.ts`, `dicom.test.ts`, `dxf-backends.test.ts`, `fits-backends.test.ts`, `fits-tiles.test.ts`, `geojson-backends.test.ts`, `geojson-map-types.test.ts`, `las.test.ts`, `mathml-input.test.ts`, `molecule-json.test.ts`, `netcdf.test.ts`, `newick-backends.test.ts`, `plot-jcamp-render.test.ts`, `plot-touchstone-render.test.ts`, `stage-bounds.test.ts` |
| `chem/backend-json.ts` | `chem-sdf-render.test.ts` |
| `chem/backend-pdf.ts` | `chem-render.test.ts`, `chem-sdf-render.test.ts` |
| `chem/backend-png.ts` | `chem-render.test.ts`, `chem-sdf-render.test.ts` |
| `chem/backend-svg.ts` | `chem-render.test.ts`, `chem-sdf-render.test.ts` |
| `chem/draw.ts` | `chem-corpus.test.ts`, `chem-draw.test.ts`, `chem-render.test.ts`, `chem-sdf-draw.test.ts`, `chem-sdf-render.test.ts` |
| `chem/index.ts` | `chem-render.test.ts`, `chem-sdf-render.test.ts` |
| `chem/sdf-draw.ts` | `chem-render.test.ts`, `chem-sdf-draw.test.ts`, `chem-sdf-render.test.ts` |
| `chem/sdf.ts` | `chem-render.test.ts`, `chem-sdf-draw.test.ts`, `chem-sdf-render.test.ts`, `chem-sdf.test.ts` |
| `chem/source.ts` | `chem-render.test.ts`, `chem-sdf-render.test.ts`, `chem-sdf.test.ts`, `chem-source.test.ts` |
| `cmmn/backend-json.ts` | `cmmn-structure.test.ts` |
| `cmmn/dot.ts` | `cmmn-dot.test.ts` |
| `cmmn/model.ts` | `cmmn-backends.test.ts`, `cmmn-corpus.test.ts`, `cmmn-dot.test.ts`, `cmmn-model.test.ts`, `cmmn-structure.test.ts`, `cmmndi.test.ts` |
| `cmmn/render.ts` | `cmmn-corpus.test.ts`, `cmmn-dot.test.ts`, `cmmndi.test.ts` |
| `cmmn/structure.ts` | `cmmn-corpus.test.ts`, `cmmn-structure.test.ts` |
| `src/config.ts` | `additional.test.ts`, `model.test.ts`, `browser-egress.test.ts`, `browser-element.test.ts`, `browser-lifetime.test.ts`, `browser-navigation.test.ts`, `browser-render.test.ts`, `cdf-image-formats.test.ts`, `chem-pdf.test.ts`, `dicom-images.test.ts`, `fits-image-formats.test.ts`, `fits-table-formats.test.ts`, `format-pairs.test.ts`, `image-formats.test.ts`, `interchange-cdf.test.ts`, `interchange-ply.test.ts`, `ipynb-pdf.test.ts`, `las-images.test.ts`, `markdown-pdf.test.ts`, `mermaid-browser-capture.test.ts`, `mermaid-browser-corpus.test.ts`, `mermaid-browser.test.ts`, `mermaid-embedded-reach.test.ts`, `mesh-viewer.test.ts`, `molecule-viewer.test.ts`, `obj-3mf-browser.test.ts`, `pdf-pages.test.ts`, `plot-html.test.ts`, `plot-pdf.test.ts`, `svg-output-safety-browser.test.ts`, `tex-font-rdf.test.ts`, `tex-special-markup.test.ts`, `tikz-render.test.ts`, `usd-browser.test.ts`, `release-requirements.test.mjs`, `assets.test.ts`, `cad-deep-nesting.test.ts`, `cad-numeric-contract.test.ts`, `check.test.ts`, `cmmn-backends.test.ts`, `config-assets.test.ts`, `config.test.ts`, `dxf-binary-render.test.ts`, `format-pairs.test.ts`, `gallery-page.test.ts`, `graph-dot-nesting.test.ts`, `hdf5-render.test.ts`, `heap-floor-bun.test.ts`, `html-md-render.test.ts`, `html-output-safety.test.ts`, `index-exports.test.ts`, `interchange-pairs.test.ts`, `interchange-render.test.ts`, `ipynb-document.test.ts`, `markdown-document.test.ts`, `math-char-limit.test.ts`, `math-chem-limit.test.ts`, `mdz.test.ts`, `mermaid-linear-scan.test.ts`, `mermaid-route-lenient.test.ts`, `mesh-drawing-limit.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-large.test.ts`, `mesh-ply-render.test.ts`, `mesh-prc-render.test.ts`, `model-basic.test.ts`, `model-release.test.ts`, `modelica-backends.test.ts`, `molecule-json.test.ts`, `nesting.test.ts`, `network-backends.test.ts`, `obj-3mf-render.test.ts`, `options-contract.test.ts`, `options-export.test.ts`, `outline.test.ts`, `ply-schema.test.ts`, `readme-config.test.ts`, `render-all.test.ts`, `render.test.ts`, `returned-error.test.ts`, `sarif.test.ts`, `scxml-backends.test.ts`, `svg-output-safety.test.ts`, `tex-detect-scale.test.ts`, `usd-source-render.test.ts`, `usdc-render.test.ts`, `vcd-backends.test.ts`, `wavedrom-backends.test.ts`, `worker-pool.test.ts` |
| `src/core.ts` | `browser-pdf-pairs.test.ts`, `browser-stage.test.ts`, `capability-routes.test.ts`, `cdf-backends.test.ts`, `cdf-corpus.test.ts`, `check.test.ts`, `chem-render.test.ts`, `chem-sdf-render.test.ts`, `dxf-backends.test.ts`, `fits-backends.test.ts`, `fits-corpus.test.ts`, `fits-table-backends.test.ts`, `fits-table-corpus.test.ts`, `format-pairs.test.ts`, `geojson-backends.test.ts`, `geojson-map-types.test.ts`, `graph-png.test.ts`, `graph-registry.test.ts`, `image-formats.test.ts`, `interchange-render.test.ts`, `las.test.ts`, `math-registry.test.ts`, `mermaid-registry.test.ts`, `mesh-corpus.test.ts`, `mesh-file-corpus.test.ts`, `mesh-file-render.test.ts`, `mesh-glb.test.ts`, `mesh-large.test.ts`, `mesh-units.test.ts`, `mesh-usd.test.ts`, `mesh-viewer.test.ts`, `model-inventory.test.ts`, `model-limits.test.ts`, `molecule-backends.test.ts`, `molecule-json.test.ts`, `newick-backends.test.ts`, `obj-3mf-render.test.ts`, `options-contract.test.ts`, `pdf3d-render.test.ts`, `plot-html.test.ts`, `plot-jcamp-render.test.ts`, `plot-pdf.test.ts`, `plot-registry.test.ts`, `plot-table-render.test.ts`, `plot-touchstone-render.test.ts`, `ply-schema.test.ts`, `render-all.test.ts`, `render-bom.test.ts`, `render.test.ts`, `returned-error.test.ts`, `source-bytes.test.ts`, `tex-bundle-download.test.ts`, `tex-bundle-wiring.test.ts`, `tex-core-preload.test.ts`, `u3d-render.test.ts`, `usd-source-render.test.ts`, `vcd-backends.test.ts`, `warning-cap.test.ts`, `warning-text.test.ts`, `wavedrom-backends.test.ts` |
| `dataset/render.ts` | `dataset-render.test.ts` |
| `src/diagnostics.ts` | `additional.test.ts`, `model.test.ts`, `browser-egress.test.ts`, `browser-element.test.ts`, `browser-lifetime.test.ts`, `browser-navigation.test.ts`, `browser-render.test.ts`, `cdf-image-formats.test.ts`, `chem-pdf.test.ts`, `dicom-images.test.ts`, `fits-image-formats.test.ts`, `fits-table-formats.test.ts`, `format-pairs.test.ts`, `image-formats.test.ts`, `interchange-cdf.test.ts`, `interchange-ply.test.ts`, `ipynb-pdf.test.ts`, `las-images.test.ts`, `markdown-pdf.test.ts`, `mermaid-browser-capture.test.ts`, `mermaid-browser-corpus.test.ts`, `mermaid-browser.test.ts`, `mermaid-embedded-reach.test.ts`, `mesh-viewer.test.ts`, `molecule-viewer.test.ts`, `obj-3mf-browser.test.ts`, `pdf-pages.test.ts`, `plot-html.test.ts`, `plot-pdf.test.ts`, `svg-output-safety-browser.test.ts`, `tex-font-rdf.test.ts`, `tex-special-markup.test.ts`, `tikz-render.test.ts`, `usd-browser.test.ts`, `cad-deep-nesting.test.ts`, `cad-numeric-contract.test.ts`, `check-stages.test.ts`, `check.test.ts`, `cmmn-backends.test.ts`, `dxf-binary-render.test.ts`, `format-pairs.test.ts`, `gallery-page.test.ts`, `graph-dot-nesting.test.ts`, `hdf5-render.test.ts`, `html-md-render.test.ts`, `html-output-safety.test.ts`, `index-exports.test.ts`, `interchange-pairs.test.ts`, `interchange-render.test.ts`, `ipynb-document.test.ts`, `markdown-document.test.ts`, `math-char-limit.test.ts`, `math-chem-limit.test.ts`, `mdz.test.ts`, `mermaid-linear-scan.test.ts`, `mermaid-route-lenient.test.ts`, `mesh-drawing-limit.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-ply-render.test.ts`, `mesh-prc-render.test.ts`, `model-basic.test.ts`, `model-limits.test.ts`, `modelica-backends.test.ts`, `molecule-json.test.ts`, `nesting.test.ts`, `network-backends.test.ts`, `obj-3mf-render.test.ts`, `options-contract.test.ts`, `options-export.test.ts`, `outline.test.ts`, `ply-schema.test.ts`, `render-all.test.ts`, `returned-error.test.ts`, `sarif.test.ts`, `scxml-backends.test.ts`, `svg-output-safety.test.ts`, `tex-detect-scale.test.ts`, `usd-source-render.test.ts`, `usdc-render.test.ts`, `vcd-backends.test.ts`, `warning-cap.test.ts`, `warning-text.test.ts`, `wavedrom-backends.test.ts`, `worker-pool.test.ts` |
| `dicom/reader.ts` | `array-budgets.test.ts`, `dicom.test.ts` |
| `dmn/backend-json.ts` | `dmn-corpus.test.ts`, `dmn-structure.test.ts` |
| `dmn/backend-md.ts` | `dmn-corpus.test.ts`, `dmn-md.test.ts` |
| `dmn/dot.ts` | `dmn-dot.test.ts` |
| `dmn/md.ts` | `dmn-md.test.ts` |
| `dmn/model.ts` | `dmn-backends.test.ts`, `dmn-corpus.test.ts`, `dmn-dot.test.ts`, `dmn-md.test.ts`, `dmn-model.test.ts`, `dmn-render.test.ts`, `dmn-structure.test.ts`, `dmn-table.test.ts`, `reader-losses.test.ts` |
| `dmn/render.ts` | `dmn-corpus.test.ts`, `dmn-render.test.ts` |
| `dmn/structure.ts` | `dmn-structure.test.ts` |
| `dmn/table.ts` | `dmn-table.test.ts` |
| `dxf/backend-json.ts` | `dxf-backends.test.ts`, `dxf-corpus.test.ts` |
| `dxf/backend-pdf.ts` | `dxf-backends.test.ts` |
| `dxf/backend-svg.ts` | `dxf-backends.test.ts` |
| `dxf/binary.ts` | `dxf-binary.test.ts` |
| `dxf/draw.ts` | `dxf-draw.test.ts` |
| `dxf/expand.ts` | `blocks.test.ts`, `dxf-draw.test.ts`, `dxf-expand.test.ts` |
| `dxf/geometry.ts` | `dxf-geometry.test.ts` |
| `dxf/reader.ts` | `blocks.test.ts`, `dxf-backends.test.ts`, `dxf-binary.test.ts`, `dxf-corpus.test.ts`, `dxf-expand.test.ts`, `dxf-reader.test.ts` |
| `dxf/render.ts` | `blocks.test.ts`, `dxf-backends.test.ts`, `dxf-corpus.test.ts`, `dxf-draw.test.ts` |
| `dxf/text.ts` | `dxf-text.test.ts` |
| `src/errors.ts` | `additional.test.ts`, `model.test.ts`, `browser-egress.test.ts`, `browser-element.test.ts`, `browser-lifetime.test.ts`, `browser-navigation.test.ts`, `browser-render.test.ts`, `cdf-image-formats.test.ts`, `chem-pdf.test.ts`, `dicom-images.test.ts`, `fits-image-formats.test.ts`, `fits-table-formats.test.ts`, `format-pairs.test.ts`, `image-formats.test.ts`, `interchange-cdf.test.ts`, `interchange-ply.test.ts`, `ipynb-pdf.test.ts`, `las-images.test.ts`, `markdown-pdf.test.ts`, `mermaid-browser-capture.test.ts`, `mermaid-browser-corpus.test.ts`, `mermaid-browser.test.ts`, `mermaid-embedded-reach.test.ts`, `mesh-viewer.test.ts`, `molecule-viewer.test.ts`, `obj-3mf-browser.test.ts`, `pdf-pages.test.ts`, `plot-html.test.ts`, `plot-pdf.test.ts`, `svg-output-safety-browser.test.ts`, `tex-font-rdf.test.ts`, `tex-special-markup.test.ts`, `tikz-render.test.ts`, `usd-browser.test.ts`, `browser-capture.test.ts`, `cad-deep-nesting.test.ts`, `cad-document.test.ts`, `cad-numeric-contract.test.ts`, `check.test.ts`, `cleanup-failure.test.ts`, `cmmn-backends.test.ts`, `config-assets.test.ts`, `dxf-binary-render.test.ts`, `error-column.test.ts`, `errors.test.ts`, `format-pairs.test.ts`, `gallery-page.test.ts`, `graph-dot-nesting.test.ts`, `graph-dot.test.ts`, `graph-png.test.ts`, `hdf5-render.test.ts`, `html-md-render.test.ts`, `html-output-safety.test.ts`, `index-exports.test.ts`, `interchange-pairs.test.ts`, `interchange-render.test.ts`, `ipynb-document.test.ts`, `ipynb-reader.test.ts`, `markdown-document.test.ts`, `math-char-limit.test.ts`, `math-chem-limit.test.ts`, `mathml-check.test.ts`, `mdz.test.ts`, `mermaid-linear-scan.test.ts`, `mermaid-route-lenient.test.ts`, `mesh-drawing-limit.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-finite.test.ts`, `mesh-ply-render.test.ts`, `mesh-png-order.test.ts`, `mesh-prc-render.test.ts`, `mesh-unit-scan.test.ts`, `model-basic.test.ts`, `model-json-fuzz.test.ts`, `model-limits.test.ts`, `modelica-backends.test.ts`, `molecule-json.test.ts`, `nesting.test.ts`, `network-backends.test.ts`, `obj-3mf-render.test.ts`, `options-contract.test.ts`, `options-export.test.ts`, `outline.test.ts`, `plot-control.test.ts`, `plot-reader.test.ts`, `plot-svg.test.ts`, `plot-ticks.test.ts`, `ply-schema.test.ts`, `reap-job.test.ts`, `render-all.test.ts`, `render-cleanup.test.ts`, `render.test.ts`, `returned-error.test.ts`, `sarif.test.ts`, `scxml-backends.test.ts`, `svg-output-safety.test.ts`, `svg-sanitize-html.test.ts`, `svg-sanitize.test.ts`, `svg-stage-png.test.ts`, `tex-bundle-service.test.ts`, `tex-core-preload.test.ts`, `tex-detect-scale.test.ts`, `usd-source-render.test.ts`, `usda-tokens.test.ts`, `usdc-render.test.ts`, `vcd-backends.test.ts`, `wavedrom-backends.test.ts`, `worker-pool.test.ts`, `worker-reap.test.ts`, `worker-run.test.ts` |
| `fits/backend-image.ts` | `fits-backends.test.ts` |
| `fits/backend-json.ts` | `fits-backends.test.ts` |
| `fits/backend-plot.ts` | `fits-table-backends.test.ts` |
| `fits/backend-png.ts` | `fits-table-backends.test.ts` |
| `fits/cards.ts` | `fits-cards.test.ts` |
| `fits/content.ts` | `fits-table-backends.test.ts`, `fits-table-corpus.test.ts` |
| `fits/image.ts` | `array-budgets.test.ts`, `fits-image.test.ts`, `fits-tiles.test.ts` |
| `fits/png.ts` | `fits-png.test.ts`, `interchange-binary.test.ts`, `pdf3d.test.ts` |
| `fits/reader.ts` | `fits.test.ts`, `fits-image.test.ts`, `fits-reader.test.ts`, `fits-table-backends.test.ts`, `fits-table-corpus.test.ts`, `fits-table-figure.test.ts`, `fits-table.test.ts`, `fits-tiles.test.ts` |
| `fits/render.ts` | `fits.test.ts`, `writers.test.ts`, `fits-image.test.ts`, `fits-tiles.test.ts` |
| `fits/rice.ts` | `fits-tiles.test.ts` |
| `fits/source.ts` | `fits-backends.test.ts` |
| `fits/stretch.ts` | `fits-stretch.test.ts`, `wasm-kernels.test.ts` |
| `fits/table-figure.ts` | `fits-table-corpus.test.ts`, `fits-table-figure.test.ts` |
| `fits/table.ts` | `fits-table.test.ts` |
| `geojson/backend-json.ts` | `geojson-backends.test.ts`, `geojson-corpus.test.ts`, `geojson-map-types.test.ts` |
| `geojson/backend-pdf.ts` | `geojson-backends.test.ts`, `geojson-map-types.test.ts` |
| `geojson/backend-svg.ts` | `geojson-backends.test.ts`, `geojson-map-types.test.ts` |
| `geojson/draw.ts` | `geojson-draw.test.ts` |
| `geojson/gpx.ts` | `gpx.test.ts`, `geojson-gpx.test.ts`, `reader-losses.test.ts` |
| `geojson/project.ts` | `geojson-project.test.ts` |
| `geojson/reader.ts` | `geojson-backends.test.ts`, `geojson-corpus.test.ts`, `geojson-draw.test.ts`, `geojson-gpx.test.ts`, `geojson-map-types.test.ts`, `geojson-reader.test.ts`, `geojson-wkt.test.ts` |
| `geojson/render.ts` | `gpx.test.ts`, `geojson-backends.test.ts`, `geojson-corpus.test.ts`, `geojson-draw.test.ts`, `geojson-map-types.test.ts` |
| `geojson/source.ts` | `geojson-map-types.test.ts` |
| `geojson/wkt.ts` | `geojson-wkt.test.ts` |
| `graph/backend-json.ts` | `structure-json.test.ts` |
| `graph/backend-pdf.ts` | `graph-dot-nesting.test.ts` |
| `graph/backend-png.ts` | `graph-dot-nesting.test.ts`, `graph-png.test.ts`, `svg-stage-png.test.ts` |
| `graph/backend-svg.ts` | `graph-svg-backend.test.ts`, `structure-json.test.ts` |
| `graph/dot-nesting.ts` | `graph-dot-nesting.test.ts` |
| `graph/dot.ts` | `route.test.ts`, `drawing.test.ts`, `route.test.ts`, `writers.test.ts`, `dmn-dot.test.ts`, `dot-omissions.test.ts`, `graph-corpus.test.ts`, `graph-dot-nesting.test.ts`, `graph-dot.test.ts`, `graph-network.test.ts`, `graph-nop-state.test.ts`, `graph-svg-backend.test.ts`, `mermaid-class.test.ts`, `mermaid-state.test.ts`, `mermaid-xml.test.ts`, `network-backends.test.ts`, `raster-warnings.test.ts`, `scxml-dot.test.ts` |
| `graph/image.ts` | `graph-image.test.ts`, `stage-bounds.test.ts` |
| `graph/structure.ts` | `structure-write.test.ts` |
| `graph/text.ts` | `graph-svg-backend.test.ts` |
| `hdf5/backend.ts` | `model-dataset-image.test.ts` |
| `hdf5/reader.ts` | `hdf5.test.ts` |
| `html/address.ts` | `html-address.test.ts`, `html-fetch-image.test.ts` |
| `html/convert.ts` | `html-convert-escape.test.ts`, `html-convert.test.ts`, `html-md-reader.test.ts`, `nesting-scan.test.ts`, `nesting.test.ts`, `reader-losses.test.ts` |
| `html/fetch-image.ts` | `html-address.test.ts`, `html-fetch-image.test.ts` |
| `html/images.ts` | `html-convert-escape.test.ts`, `html-md-render.test.ts` |
| `html/md.ts` | `html-address.test.ts`, `html-convert-escape.test.ts`, `html-md-render.test.ts`, `nesting-scan.test.ts` |
| `src/index.ts` | `additional.test.ts`, `model.test.ts`, `browser-egress.test.ts`, `browser-element.test.ts`, `browser-lifetime.test.ts`, `browser-navigation.test.ts`, `browser-render.test.ts`, `cdf-image-formats.test.ts`, `chem-pdf.test.ts`, `dicom-images.test.ts`, `fits-image-formats.test.ts`, `fits-table-formats.test.ts`, `format-pairs.test.ts`, `image-formats.test.ts`, `interchange-cdf.test.ts`, `interchange-ply.test.ts`, `ipynb-pdf.test.ts`, `las-images.test.ts`, `markdown-pdf.test.ts`, `mermaid-browser-capture.test.ts`, `mermaid-browser-corpus.test.ts`, `mermaid-browser.test.ts`, `mermaid-embedded-reach.test.ts`, `mesh-viewer.test.ts`, `molecule-viewer.test.ts`, `obj-3mf-browser.test.ts`, `pdf-pages.test.ts`, `plot-html.test.ts`, `plot-pdf.test.ts`, `svg-output-safety-browser.test.ts`, `tex-font-rdf.test.ts`, `tex-special-markup.test.ts`, `tikz-render.test.ts`, `usd-browser.test.ts`, `cad-deep-nesting.test.ts`, `cad-numeric-contract.test.ts`, `check.test.ts`, `cmmn-backends.test.ts`, `dxf-binary-render.test.ts`, `format-pairs.test.ts`, `gallery-page.test.ts`, `graph-dot-nesting.test.ts`, `hdf5-render.test.ts`, `html-md-render.test.ts`, `html-output-safety.test.ts`, `index-exports.test.ts`, `interchange-pairs.test.ts`, `interchange-render.test.ts`, `ipynb-document.test.ts`, `markdown-document.test.ts`, `math-char-limit.test.ts`, `math-chem-limit.test.ts`, `mdz.test.ts`, `mermaid-linear-scan.test.ts`, `mermaid-route-lenient.test.ts`, `mesh-drawing-limit.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-ply-render.test.ts`, `mesh-prc-render.test.ts`, `model-basic.test.ts`, `modelica-backends.test.ts`, `molecule-json.test.ts`, `nesting.test.ts`, `network-backends.test.ts`, `obj-3mf-render.test.ts`, `options-contract.test.ts`, `options-export.test.ts`, `outline.test.ts`, `ply-schema.test.ts`, `render-all.test.ts`, `returned-error.test.ts`, `sarif.test.ts`, `scxml-backends.test.ts`, `svg-output-safety.test.ts`, `tex-detect-scale.test.ts`, `usd-source-render.test.ts`, `usdc-render.test.ts`, `vcd-backends.test.ts`, `wavedrom-backends.test.ts`, `worker-pool.test.ts` |
| `interchange/basic-routes.ts` | `additional.test.ts`, `model.test.ts`, `browser-egress.test.ts`, `browser-element.test.ts`, `browser-lifetime.test.ts`, `browser-navigation.test.ts`, `browser-render.test.ts`, `cdf-image-formats.test.ts`, `chem-pdf.test.ts`, `dicom-images.test.ts`, `fits-image-formats.test.ts`, `fits-table-formats.test.ts`, `format-pairs.test.ts`, `image-formats.test.ts`, `interchange-cdf.test.ts`, `interchange-ply.test.ts`, `ipynb-pdf.test.ts`, `las-images.test.ts`, `markdown-pdf.test.ts`, `mermaid-browser-capture.test.ts`, `mermaid-browser-corpus.test.ts`, `mermaid-browser.test.ts`, `mermaid-embedded-reach.test.ts`, `mesh-viewer.test.ts`, `molecule-viewer.test.ts`, `obj-3mf-browser.test.ts`, `pdf-pages.test.ts`, `plot-html.test.ts`, `plot-pdf.test.ts`, `svg-output-safety-browser.test.ts`, `tex-font-rdf.test.ts`, `tex-special-markup.test.ts`, `tikz-render.test.ts`, `usd-browser.test.ts`, `cad-deep-nesting.test.ts`, `cad-numeric-contract.test.ts`, `check.test.ts`, `cmmn-backends.test.ts`, `dxf-binary-render.test.ts`, `format-pairs.test.ts`, `gallery-page.test.ts`, `graph-dot-nesting.test.ts`, `hdf5-render.test.ts`, `html-md-render.test.ts`, `html-output-safety.test.ts`, `index-exports.test.ts`, `interchange-pairs.test.ts`, `interchange-render.test.ts`, `ipynb-document.test.ts`, `markdown-document.test.ts`, `math-char-limit.test.ts`, `math-chem-limit.test.ts`, `mdz.test.ts`, `mermaid-linear-scan.test.ts`, `mermaid-route-lenient.test.ts`, `mesh-drawing-limit.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-ply-render.test.ts`, `mesh-prc-render.test.ts`, `model-basic.test.ts`, `modelica-backends.test.ts`, `molecule-json.test.ts`, `nesting.test.ts`, `network-backends.test.ts`, `obj-3mf-render.test.ts`, `options-contract.test.ts`, `options-export.test.ts`, `outline.test.ts`, `ply-schema.test.ts`, `render-all.test.ts`, `returned-error.test.ts`, `sarif.test.ts`, `scxml-backends.test.ts`, `svg-output-safety.test.ts`, `tex-detect-scale.test.ts`, `usd-source-render.test.ts`, `usdc-render.test.ts`, `vcd-backends.test.ts`, `wavedrom-backends.test.ts`, `worker-pool.test.ts` |
| `interchange/binary.ts` | `interchange-binary.test.ts` |
| `interchange/documents.ts` | `interchange-documents.test.ts` |
| `interchange/files.ts` | `additional.test.ts`, `model.test.ts`, `browser-egress.test.ts`, `browser-element.test.ts`, `browser-lifetime.test.ts`, `browser-navigation.test.ts`, `browser-render.test.ts`, `cdf-image-formats.test.ts`, `chem-pdf.test.ts`, `dicom-images.test.ts`, `fits-image-formats.test.ts`, `fits-table-formats.test.ts`, `format-pairs.test.ts`, `image-formats.test.ts`, `interchange-cdf.test.ts`, `interchange-ply.test.ts`, `ipynb-pdf.test.ts`, `las-images.test.ts`, `markdown-pdf.test.ts`, `mermaid-browser-capture.test.ts`, `mermaid-browser-corpus.test.ts`, `mermaid-browser.test.ts`, `mermaid-embedded-reach.test.ts`, `mesh-viewer.test.ts`, `molecule-viewer.test.ts`, `obj-3mf-browser.test.ts`, `pdf-pages.test.ts`, `plot-html.test.ts`, `plot-pdf.test.ts`, `svg-output-safety-browser.test.ts`, `tex-font-rdf.test.ts`, `tex-special-markup.test.ts`, `tikz-render.test.ts`, `usd-browser.test.ts`, `cad-deep-nesting.test.ts`, `cad-numeric-contract.test.ts`, `check.test.ts`, `cmmn-backends.test.ts`, `dxf-binary-render.test.ts`, `format-pairs.test.ts`, `gallery-page.test.ts`, `graph-dot-nesting.test.ts`, `hdf5-render.test.ts`, `html-md-render.test.ts`, `html-output-safety.test.ts`, `index-exports.test.ts`, `interchange-files.test.ts`, `interchange-pairs.test.ts`, `interchange-render.test.ts`, `ipynb-document.test.ts`, `markdown-document.test.ts`, `math-char-limit.test.ts`, `math-chem-limit.test.ts`, `mdz.test.ts`, `mermaid-linear-scan.test.ts`, `mermaid-route-lenient.test.ts`, `mesh-drawing-limit.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-ply-render.test.ts`, `mesh-prc-render.test.ts`, `model-basic.test.ts`, `modelica-backends.test.ts`, `molecule-json.test.ts`, `nesting.test.ts`, `network-backends.test.ts`, `obj-3mf-render.test.ts`, `options-contract.test.ts`, `options-export.test.ts`, `outline.test.ts`, `ply-schema.test.ts`, `render-all.test.ts`, `returned-error.test.ts`, `sarif.test.ts`, `scxml-backends.test.ts`, `svg-output-safety.test.ts`, `tex-detect-scale.test.ts`, `usd-source-render.test.ts`, `usdc-render.test.ts`, `vcd-backends.test.ts`, `wavedrom-backends.test.ts`, `worker-pool.test.ts` |
| `interchange/media-webp.ts` | `interchange-media.test.ts` |
| `interchange/media.ts` | `interchange-media.test.ts` |
| `ipynb/ansi.ts` | `ipynb-ansi.test.ts` |
| `ipynb/backend-md.ts` | `ipynb-document.test.ts` |
| `ipynb/backend-pdf.ts` | `ipynb-document.test.ts` |
| `ipynb/document.ts` | `ipynb-document.test.ts` |
| `ipynb/image.ts` | `ipynb-document.test.ts`, `ipynb-image.test.ts`, `mdz-page.test.ts` |
| `ipynb/markdown.ts` | `ipynb-document.test.ts` |
| `ipynb/plan.ts` | `ipynb-document.test.ts` |
| `ipynb/reader.ts` | `ipynb-document.test.ts`, `ipynb-reader.test.ts` |
| `lean/index.ts` | `format-pairs.test.ts`, `lean.test.ts`, `outline-translate.test.ts` |
| `lean/reader.ts` | `format-pairs.test.ts`, `lean.test.ts`, `outline-translate.test.ts` |
| `src/limits.ts` | `digest.test.ts`, `limits.test.ts`, `writers.test.ts`, `interchange-files.test.ts`, `mdz-page.test.ts`, `model-container.test.ts`, `model-limits.test.ts`, `outline-translate.test.ts`, `yaml-reader.test.ts` |
| `markdown/backend-pdf.ts` | `markdown-document.test.ts` |
| `markdown/blocks.ts` | `ipynb-document.test.ts`, `markdown-document.test.ts` |
| `markdown/document.ts` | `route.test.ts`, `ipynb-document.test.ts`, `markdown-document.test.ts`, `markdown-reader.test.ts`, `mdz-page.test.ts` |
| `markdown/inline-svg.ts` | `markdown-inline-svg.test.ts` |
| `markdown/reader.ts` | `ipynb-document.test.ts`, `markdown-document.test.ts`, `markdown-reader.test.ts`, `mdz-page.test.ts` |
| `math/backend-mathml-pdf.ts` | `mathml-input.test.ts` |
| `math/backend-mathml-png.ts` | `mathml-input.test.ts` |
| `math/backend-mathml-svg.ts` | `mathml-input.test.ts` |
| `math/backend-mathml.ts` | `mathml-output.test.ts` |
| `math/backend-pdf.ts` | `math-backends.test.ts`, `math-char-limit.test.ts` |
| `math/backend-png.ts` | `math-backends.test.ts`, `math-char-limit.test.ts` |
| `math/backend-svg.ts` | `math-backends.test.ts`, `math-char-limit.test.ts` |
| `math/font-lazy.ts` | `math-font-ranges.test.ts`, `mathml-output.test.ts` |
| `math/font-ranges.ts` | `math-backends.test.ts`, `math-font-ranges.test.ts`, `math-tag.test.ts`, `mathml-input.test.ts`, `mathml-output.test.ts`, `worker-pool.test.ts` |
| `math/index.ts` | `math-backends.test.ts`, `math-tag.test.ts`, `mathml-input.test.ts`, `worker-pool.test.ts` |
| `math/mathml-draw-async.ts` | `math-backends.test.ts`, `math-tag.test.ts`, `mathml-input.test.ts`, `worker-pool.test.ts` |
| `math/mathml-draw.ts` | `math-backends.test.ts`, `math-tag.test.ts`, `mathml-input.test.ts`, `worker-pool.test.ts` |
| `math/mathml-write.ts` | `math-backends.test.ts`, `math-tag.test.ts`, `mathml-input.test.ts`, `mathml-output.test.ts`, `worker-pool.test.ts` |
| `math/mathml.ts` | `format-pairs.test.ts`, `math-backends.test.ts`, `math-tag.test.ts`, `mathml-check.test.ts`, `mathml-input.test.ts`, `mathml-output.test.ts`, `worker-pool.test.ts` |
| `math/svg-post.ts` | `math-backends.test.ts`, `math-chem-limit.test.ts`, `math-svg.test.ts`, `math-tag.test.ts`, `mathml-input.test.ts`, `nesting.test.ts`, `worker-pool.test.ts` |
| `math/tag.ts` | `math-tag.test.ts` |
| `math/tex.ts` | `math-backends.test.ts`, `math-chem-limit.test.ts`, `math-svg.test.ts`, `math-tag.test.ts`, `mathml-input.test.ts`, `nesting.test.ts`, `worker-pool.test.ts` |
| `mdz/archive.ts` | `format-pairs.test.ts`, `mdz-archive.test.ts`, `mdz-page.test.ts`, `mdz-write.test.ts`, `mdz.test.ts`, `stage-network.test.ts` |
| `mdz/index.ts` | `mdz-write.test.ts`, `mdz.test.ts` |
| `mdz/page.ts` | `mdz-page.test.ts` |
| `mdz/write.ts` | `mdz-write.test.ts`, `mdz.test.ts`, `stage-network.test.ts` |
| `mermaid/backend-json.ts` | `options.test.ts`, `structure-json.test.ts` |
| `mermaid/browser.ts` | `browser-svg-page-policy.test.ts`, `mermaid-browser-capture.test.ts`, `browser-pinned.test.ts` |
| `mermaid/class.ts` | `mermaid-class.test.ts`, `mermaid-linear-scan.test.ts`, `mermaid-xml.test.ts` |
| `mermaid/common.ts` | `mermaid-browser-corpus.test.ts`, `capability-routes.test.ts`, `error-column.test.ts`, `mermaid-class.test.ts`, `mermaid-common.test.ts`, `mermaid-linear-scan.test.ts`, `mermaid-routing-scan.test.ts`, `mermaid-routing.test.ts`, `mermaid-sequence.test.ts`, `mermaid-state.test.ts`, `mermaid-xml.test.ts`, `nesting.test.ts` |
| `mermaid/diagrams.ts` | `capability-routes.test.ts` |
| `mermaid/render.ts` | `mermaid-corpus.test.ts`, `mermaid-xml.test.ts` |
| `mermaid/sequence-layout.ts` | `mermaid-sequence.test.ts`, `mermaid-xml.test.ts` |
| `mermaid/sequence.ts` | `mermaid-linear-scan.test.ts`, `mermaid-sequence.test.ts`, `mermaid-xml.test.ts`, `nesting.test.ts` |
| `mermaid/state.ts` | `mermaid-linear-scan.test.ts`, `mermaid-state.test.ts`, `mermaid-xml.test.ts` |
| `mermaid/structure.ts` | `structure-write.test.ts` |
| `mesh/backend-3mf.ts` | `cad-names.test.ts`, `mesh-3mf.test.ts`, `mesh-finite.test.ts` |
| `mesh/backend-dfm.ts` | `cad-names.test.ts`, `mesh-dfm-cost.test.ts`, `mesh-dfm-curved.test.ts`, `mesh-dfm-orientation.test.ts`, `mesh-dfm-reach.test.ts`, `mesh-dfm.test.ts`, `mesh-finite.test.ts` |
| `mesh/backend-dxf.ts` | `cad-names.test.ts`, `mesh-drawing-limit.test.ts`, `mesh-dxf.test.ts` |
| `mesh/backend-glb.ts` | `mesh-viewer.test.ts`, `cad-build.test.ts`, `cad-names.test.ts`, `mesh-3mf.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-finite.test.ts`, `mesh-limit.test.ts`, `mesh-points.test.ts`, `mesh-usd.test.ts`, `molecule-backends.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `mesh/backend-html.ts` | `cad-build.test.ts`, `cad-names.test.ts`, `mesh-finite.test.ts`, `molecule-backends.test.ts` |
| `mesh/backend-json.ts` | `structure-json.test.ts`, `structure-write.test.ts` |
| `mesh/backend-pdf.ts` | `mesh-drawing-limit.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-drawing.test.ts`, `mesh-file-drawing.test.ts` |
| `mesh/backend-png.ts` | `mesh-finite.test.ts`, `mesh-png-order.test.ts` |
| `mesh/backend-stl.ts` | `cad-build.test.ts`, `cad-names.test.ts`, `mesh-3mf.test.ts`, `mesh-finite.test.ts` |
| `mesh/backend-svg.ts` | `mesh-drawing-svg.test.ts`, `mesh-file-drawing.test.ts` |
| `mesh/backend-usda.ts` | `mesh-usd.test.ts` |
| `mesh/backend-usdz.ts` | `mesh-usd.test.ts` |
| `mesh/cad-build.ts` | `mesh-viewer.test.ts`, `cad-build.test.ts`, `cad-deep-nesting.test.ts`, `cad-names.test.ts`, `cad-numeric-contract.test.ts`, `cad-walk-order.test.ts`, `mesh-drawing-limit.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-drawing.test.ts`, `mesh-dxf.test.ts`, `mesh-edges-linear.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-finite.test.ts`, `mesh-holes.test.ts`, `mesh-png-order.test.ts`, `mesh-section-index.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `mesh/cad-builder.ts` | `mesh-viewer.test.ts`, `cad-build.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `mesh/cad-document.ts` | `mesh-viewer.test.ts`, `cad-build.test.ts`, `cad-deep-nesting.test.ts`, `cad-document.test.ts`, `cad-names.test.ts`, `cad-numeric-contract.test.ts`, `cad-walk-order.test.ts`, `mesh-dfm.test.ts`, `mesh-drawing-limit.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-drawing.test.ts`, `mesh-edges-linear.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-finite.test.ts`, `mesh-holes.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `structure-write.test.ts`, `usd-source-render.test.ts` |
| `mesh/dfm.ts` | `mesh-viewer.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `mesh/drawing.ts` | `mesh-viewer.test.ts`, `cad-names.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-finite.test.ts`, `mesh-holes.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `mesh/dxf.ts` | `mesh-viewer.test.ts`, `dxf-backends.test.ts`, `mesh-dxf.test.ts`, `mesh-file-render.test.ts`, `mesh-finite.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `mesh/edges.ts` | `mesh-edges-linear.test.ts`, `mesh-edges.test.ts` |
| `mesh/file-unit.ts` | `mesh-unit-scan.test.ts`, `mesh-units.test.ts` |
| `mesh/finite.ts` | `mesh-finite.test.ts` |
| `mesh/glb.ts` | `mesh-viewer.test.ts`, `glb-writer.test.ts`, `mesh-file-render.test.ts`, `mesh-finite.test.ts`, `mesh-points.test.ts`, `mesh-read-glb.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts`, `wasm-kernels.test.ts` |
| `mesh/index.ts` | `mesh-viewer.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `mesh/las.ts` | `array-budgets.test.ts`, `las.test.ts` |
| `mesh/part-frame.ts` | `mesh-dfm-orientation.test.ts` |
| `mesh/pdf3d.ts` | `interchange-binary.test.ts`, `pdf3d.test.ts` |
| `mesh/pinned-fourjs.ts` | `mesh-viewer.test.ts`, `molecule-viewer.test.ts`, `mesh-viewer.test.ts` |
| `mesh/prc-bits.ts` | `mesh-prc.test.ts` |
| `mesh/prc.ts` | `interchange-binary.test.ts`, `mesh-prc.test.ts` |
| `mesh/read-3mf.ts` | `mesh-viewer.test.ts`, `format-pairs.test.ts`, `mesh-file-render.test.ts`, `mesh-read-3mf.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `outline-mesh.test.ts`, `usd-source-render.test.ts` |
| `mesh/read-glb.ts` | `mesh-viewer.test.ts`, `array-budgets.test.ts`, `mesh-file-render.test.ts`, `mesh-read-glb.test.ts`, `mesh-usd.test.ts`, `molecule-backends.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `mesh/read-obj.ts` | `mesh-viewer.test.ts`, `geometry.test.ts`, `mesh-file-render.test.ts`, `mesh-read-obj.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `mesh/read-ply.ts` | `mesh-viewer.test.ts`, `geometry-size.test.ts`, `geometry.test.ts`, `array-budgets.test.ts`, `mesh-file-render.test.ts`, `mesh-ply.test.ts`, `mesh-usd.test.ts`, `model-inventory.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `mesh/read-stl.ts` | `mesh-viewer.test.ts`, `array-budgets.test.ts`, `format-pairs.test.ts`, `mesh-file-render.test.ts`, `mesh-read-stl.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `reader-losses.test.ts`, `usd-source-render.test.ts` |
| `mesh/read-usd.ts` | `usd-source-render.test.ts` |
| `mesh/read.ts` | `mesh-viewer.test.ts`, `geometry-size.test.ts`, `geometry.test.ts`, `cad-numeric-contract.test.ts`, `format-pairs.test.ts`, `glb-writer.test.ts`, `interchange-binary.test.ts`, `mesh-dxf.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-finite.test.ts`, `mesh-glb.test.ts`, `mesh-limit.test.ts`, `mesh-read-3mf.test.ts`, `mesh-units.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `u3d.test.ts`, `usd-source-render.test.ts`, `usda-mesh.test.ts`, `usdz-read.test.ts` |
| `mesh/section-index.ts` | `mesh-section-index.test.ts` |
| `mesh/stl.ts` | `mesh-viewer.test.ts`, `mesh-file-render.test.ts`, `mesh-finite.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts`, `wasm-kernels.test.ts` |
| `mesh/structure.ts` | `mesh-viewer.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `structure-write.test.ts`, `usd-source-render.test.ts` |
| `mesh/threemf-model.ts` | `mesh-3mf-copies.test.ts`, `mesh-3mf-model.test.ts`, `mesh-read-3mf.test.ts` |
| `mesh/threemf.ts` | `mesh-viewer.test.ts`, `cad-names.test.ts`, `mesh-3mf.test.ts`, `mesh-file-render.test.ts`, `mesh-finite.test.ts`, `mesh-read-3mf.test.ts`, `mesh-usd.test.ts`, `mesh-zip.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `mesh/u3d.ts` | `mesh-viewer.test.ts`, `interchange-binary.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `u3d.test.ts`, `usd-source-render.test.ts` |
| `mesh/unzip.ts` | `mesh-unzip.test.ts`, `usdz-read.test.ts` |
| `mesh/usd.ts` | `mesh-viewer.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts`, `usda-mesh.test.ts`, `usdz-read.test.ts` |
| `mesh/usda-mesh.ts` | `mesh-viewer.test.ts`, `format-pairs.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `outline-mesh.test.ts`, `usd-source-render.test.ts`, `usda-mesh.test.ts`, `usdc.test.ts` |
| `mesh/usda-parse.ts` | `geometry.test.ts`, `usda-parse.test.ts` |
| `mesh/usda-tokens.ts` | `usda-tokens.test.ts` |
| `mesh/usdc-tables.ts` | `geometry-size.test.ts`, `usdc.test.ts` |
| `mesh/usdc.ts` | `mesh-viewer.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts`, `usdc.test.ts` |
| `mesh/usdz-read.ts` | `mesh-viewer.test.ts`, `geometry-size.test.ts`, `format-pairs.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `obj-3mf-render.test.ts`, `outline-mesh.test.ts`, `usd-source-render.test.ts`, `usdc.test.ts`, `usdz-read.test.ts` |
| `mesh/viewer-script.ts` | `fourjs-pinned.test.ts`, `mesh-viewer-script.test.ts` |
| `mesh/viewer.ts` | `mesh-viewer.test.ts`, `mesh-viewer-script.test.ts`, `mesh-viewer.test.ts` |
| `mesh/wall-clearance.ts` | `cad-names.test.ts`, `mesh-dfm.test.ts` |
| `mesh/zip.ts` | `fits-png.test.ts`, `mdz.test.ts`, `mesh-unzip.test.ts`, `mesh-zip.test.ts`, `usdz-read.test.ts` |
| `model/container.ts` | `digest.test.ts`, `writers.test.ts`, `model-container.test.ts` |
| `model/digest.ts` | `digest.test.ts`, `large-keys.test.ts`, `gpx.test.ts`, `vectors.test.ts` |
| `model/expand.ts` | `reader.test.ts`, `vectors.test.ts` |
| `model/index.ts` | `files.test.ts`, `format-pairs.test.ts`, `interchange-files.test.ts`, `interchange-pairs.test.ts`, `interchange-render.test.ts` |
| `model/json.ts` | `digest.test.ts`, `controls.test.ts`, `measure.test.ts`, `large-keys.test.ts`, `blocks.test.ts`, `source.test.ts`, `model-container.test.ts`, `model-json-fuzz.test.ts`, `model-json.test.ts` |
| `model/manifest.ts` | `conformance.test.ts`, `files.test.ts`, `breaks.test.ts`, `history.test.ts`, `manifest.test.ts` |
| `model/names.ts` | `model-json.test.ts` |
| `model/numbers.ts` | `model-json.test.ts` |
| `model/reader.ts` | `additional.test.ts`, `conformance.test.ts`, `digest.test.ts`, `controls.test.ts`, `mapping.test.ts`, `large-keys.test.ts`, `reader.test.ts`, `route.test.ts`, `drawing.test.ts`, `blocks.test.ts`, `source.test.ts`, `fits.test.ts`, `gpx.test.ts`, `writers.test.ts`, `vectors.test.ts`, `model-container.test.ts`, `model-json-fuzz.test.ts`, `source-budget.test.ts` |
| `model/schema.ts` | `conformance.test.ts`, `reader.test.ts` |
| `model/vocabulary.ts` | `conformance.test.ts`, `vectors.test.ts` |
| `modelica/annotation.ts` | `modelica-backends.test.ts` |
| `modelica/dot.ts` | `modelica-backends.test.ts`, `modelica-views.test.ts` |
| `modelica/index.ts` | `modelica-backends.test.ts` |
| `modelica/layout.ts` | `modelica-backends.test.ts`, `modelica-views.test.ts` |
| `modelica/parse.ts` | `structures-size.test.ts`, `modelica-backends.test.ts`, `modelica-corpus.test.ts`, `modelica-parse.test.ts`, `modelica-views.test.ts` |
| `modelica/render.ts` | `modelica-backends.test.ts`, `modelica-corpus.test.ts` |
| `modelica/structure.ts` | `structures-size.test.ts`, `modelica-backends.test.ts`, `modelica-corpus.test.ts`, `modelica-views.test.ts` |
| `modelica/tokens.ts` | `modelica-backends.test.ts`, `modelica-tokens.test.ts` |
| `molecule/backend-json.ts` | `molecule-json.test.ts` |
| `molecule/bonds.ts` | `mesh-viewer.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `molecule-bonds.test.ts`, `molecule-cif.test.ts`, `molecule-json.test.ts`, `molecule-mesh.test.ts`, `molecule-pdb.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `molecule/build.ts` | `mesh-viewer.test.ts`, `array-budgets.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `molecule-json.test.ts`, `molecule-mesh.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `molecule/cell.ts` | `mesh-viewer.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `molecule-cell.test.ts`, `molecule-json.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `molecule/elements.ts` | `mesh-viewer.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `molecule-json.test.ts`, `molecule-xyz.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `molecule/index.ts` | `mesh-viewer.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `molecule-json.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `molecule/model.ts` | `mesh-viewer.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `molecule-bonds.test.ts`, `molecule-cif.test.ts`, `molecule-json.test.ts`, `molecule-mesh.test.ts`, `molecule-pdb.test.ts`, `molecule-xyz.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `molecule/read-cif.ts` | `mesh-viewer.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `molecule-cif.test.ts`, `molecule-json.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `molecule/read-pdb.ts` | `mesh-viewer.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `molecule-json.test.ts`, `molecule-pdb.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `molecule/read-xyz.ts` | `mesh-viewer.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `molecule-bonds.test.ts`, `molecule-json.test.ts`, `molecule-mesh.test.ts`, `molecule-xyz.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `molecule/read.ts` | `mesh-viewer.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `molecule-json.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `molecule/render.ts` | `molecule-backends.test.ts` |
| `molecule/shapes.ts` | `mesh-viewer.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `molecule-json.test.ts`, `molecule-mesh.test.ts`, `obj-3mf-render.test.ts`, `usd-source-render.test.ts` |
| `src/nesting.ts` | `bpmn-xml.test.ts`, `chem-source.test.ts`, `cmmn-model.test.ts`, `ipynb-reader.test.ts`, `markdown-reader.test.ts`, `modelica-parse.test.ts`, `modelica-tokens.test.ts`, `nesting-scan.test.ts`, `nesting.test.ts`, `newick-reader.test.ts`, `usda-parse.test.ts`, `wavedrom-reader.test.ts` |
| `netcdf/backend.ts` | `model-dataset-image.test.ts`, `netcdf.test.ts` |
| `netcdf/reader.ts` | `netcdf.test.ts` |
| `network/backend-json.ts` | `options.test.ts`, `network-structure.test.ts` |
| `network/dot.ts` | `network-dot.test.ts` |
| `network/gexf.ts` | `network-dot.test.ts`, `network-gexf.test.ts`, `network-structure.test.ts` |
| `network/graphml.ts` | `network-dot.test.ts`, `network-graphml.test.ts`, `network-structure.test.ts`, `reader-losses.test.ts` |
| `network/labels.ts` | `network-corpus.test.ts`, `network-dot.test.ts`, `network-structure.test.ts` |
| `network/model.ts` | `network-dot.test.ts`, `network-graphml.test.ts` |
| `network/options.ts` | `network-backends.test.ts`, `network-dot.test.ts` |
| `network/render.ts` | `network-backends.test.ts`, `network-corpus.test.ts` |
| `network/structure.ts` | `network-structure.test.ts` |
| `newick/backend-json.ts` | `newick-backends.test.ts`, `newick-corpus.test.ts` |
| `newick/backend-pdf.ts` | `newick-backends.test.ts` |
| `newick/backend-svg.ts` | `newick-backends.test.ts` |
| `newick/draw.ts` | `newick-draw.test.ts` |
| `newick/reader.ts` | `newick-backends.test.ts`, `newick-draw.test.ts`, `newick-reader.test.ts` |
| `newick/render.ts` | `newick-backends.test.ts`, `newick-corpus.test.ts`, `newick-draw.test.ts` |
| `src/option-limits.ts` | `fits.test.ts`, `array-budgets.test.ts`, `cdf-figure.test.ts`, `cdf-nasa.test.ts`, `dicom.test.ts`, `fits-image.test.ts`, `fits-reader.test.ts`, `fits-stretch.test.ts`, `fits-table-backends.test.ts`, `fits-table-corpus.test.ts`, `fits-table-figure.test.ts`, `fits-table.test.ts`, `fits-tiles.test.ts`, `geojson-backends.test.ts`, `geojson-corpus.test.ts`, `geojson-draw.test.ts`, `geojson-gpx.test.ts`, `geojson-map-types.test.ts`, `geojson-project.test.ts`, `geojson-reader.test.ts`, `geojson-wkt.test.ts`, `interchange-cdf.test.ts`, `las.test.ts`, `plot-table-corpus.test.ts`, `plot-table.test.ts`, `plot-touchstone-corpus.test.ts`, `plot-touchstone.test.ts`, `stage-bounds.test.ts`, `vcd-corpus.test.ts`, `vcd-reader.test.ts`, `vcd-sample.test.ts`, `wasm-kernels.test.ts` |
| `src/options.ts` | `additional.test.ts`, `model.test.ts`, `browser-egress.test.ts`, `browser-element.test.ts`, `browser-lifetime.test.ts`, `browser-navigation.test.ts`, `browser-render.test.ts`, `cdf-image-formats.test.ts`, `chem-pdf.test.ts`, `dicom-images.test.ts`, `fits-image-formats.test.ts`, `fits-table-formats.test.ts`, `format-pairs.test.ts`, `image-formats.test.ts`, `interchange-cdf.test.ts`, `interchange-ply.test.ts`, `ipynb-pdf.test.ts`, `las-images.test.ts`, `markdown-pdf.test.ts`, `mermaid-browser-capture.test.ts`, `mermaid-browser-corpus.test.ts`, `mermaid-browser.test.ts`, `mermaid-embedded-reach.test.ts`, `mesh-viewer.test.ts`, `molecule-viewer.test.ts`, `obj-3mf-browser.test.ts`, `pdf-pages.test.ts`, `plot-html.test.ts`, `plot-pdf.test.ts`, `svg-output-safety-browser.test.ts`, `tex-font-rdf.test.ts`, `tex-special-markup.test.ts`, `tikz-render.test.ts`, `usd-browser.test.ts`, `cad-deep-nesting.test.ts`, `cad-numeric-contract.test.ts`, `cdf-backends.test.ts`, `check.test.ts`, `chem-render.test.ts`, `chem-sdf-render.test.ts`, `cmmn-backends.test.ts`, `dmn-backends.test.ts`, `dmn-md.test.ts`, `dmn-structure.test.ts`, `dxf-binary-render.test.ts`, `fits-table-backends.test.ts`, `format-pairs.test.ts`, `gallery-page.test.ts`, `geojson-map-types.test.ts`, `graph-dot-nesting.test.ts`, `hdf5-render.test.ts`, `html-md-render.test.ts`, `html-output-safety.test.ts`, `image-formats.test.ts`, `index-exports.test.ts`, `interchange-pairs.test.ts`, `interchange-render.test.ts`, `ipynb-document.test.ts`, `markdown-document.test.ts`, `math-char-limit.test.ts`, `math-chem-limit.test.ts`, `mdz.test.ts`, `mermaid-linear-scan.test.ts`, `mermaid-route-lenient.test.ts`, `mesh-drawing-limit.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-ply-render.test.ts`, `mesh-prc-render.test.ts`, `mesh-usd.test.ts`, `model-basic.test.ts`, `modelica-backends.test.ts`, `molecule-backends.test.ts`, `molecule-json.test.ts`, `nesting.test.ts`, `network-backends.test.ts`, `obj-3mf-render.test.ts`, `options-contract.test.ts`, `options-export.test.ts`, `options-table.test.ts`, `outline.test.ts`, `plot-jcamp-render.test.ts`, `plot-table-render.test.ts`, `plot-touchstone-render.test.ts`, `ply-schema.test.ts`, `render-all.test.ts`, `returned-error.test.ts`, `sarif.test.ts`, `scxml-backends.test.ts`, `svg-output-safety.test.ts`, `tex-detect-scale.test.ts`, `usd-source-render.test.ts`, `usdc-render.test.ts`, `vcd-backends.test.ts`, `wavedrom-backends.test.ts`, `worker-pool.test.ts` |
| `outline/mesh.ts` | `outline-mesh.test.ts` |
| `outline/model.ts` | `interchange-files.test.ts` |
| `outline/rows.ts` | `interchange-files.test.ts`, `outline-mesh.test.ts` |
| `outline/translate.ts` | `outline-translate.test.ts` |
| `src/pairs.ts` | `docs-truth.test.mjs`, `browser-pdf-pairs.test.ts`, `cdf-backends.test.ts`, `chem-render.test.ts`, `chem-sdf-render.test.ts`, `corpus-coverage.test.ts`, `dmn-md.test.ts`, `dmn-structure.test.ts`, `dxf-backends.test.ts`, `experimental-label.test.ts`, `fits-table-backends.test.ts`, `geojson-map-types.test.ts`, `image-formats.test.ts`, `interchange-pairs.test.ts`, `mesh-3mf.test.ts`, `mesh-dfm.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-drawing.test.ts`, `mesh-dxf.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-usd.test.ts`, `model-basic.test.ts`, `model-inventory.test.ts`, `model-release.test.ts`, `molecule-backends.test.ts`, `molecule-json.test.ts`, `obj-3mf-render.test.ts`, `options-export.test.ts`, `options-render.test.ts`, `options-table.test.ts`, `plot-jcamp-render.test.ts`, `plot-pdf.test.ts`, `plot-table-render.test.ts`, `plot-touchstone-render.test.ts`, `stage-network.test.ts`, `tex-wiring.test.ts`, `usd-source-render.test.ts` |
| `plot/backend-json.ts` | `options.test.ts`, `structure-json.test.ts` |
| `plot/backend-pdf.ts` | `plot-pdf.test.ts` |
| `plot/backend-svg.ts` | `cdf-backends.test.ts` |
| `plot/control.ts` | `plot-control.test.ts` |
| `plot/jcamp.ts` | `plot-jcamp-corpus.test.ts`, `plot-jcamp.test.ts` |
| `plot/plotter.ts` | `plot-control.test.ts`, `plot-corpus.test.ts`, `plot-date-axis.test.ts`, `plot-jcamp-corpus.test.ts`, `plot-jcamp.test.ts`, `plot-pdf.test.ts`, `plot-svg.test.ts`, `plot-table-corpus.test.ts`, `plot-table.test.ts`, `plot-touchstone-corpus.test.ts` |
| `plot/reader.ts` | `cdf-figure.test.ts`, `plot-date-axis.test.ts`, `plot-reader.test.ts`, `plot-table.test.ts` |
| `plot/structure.ts` | `plot-date-axis.test.ts`, `structure-write.test.ts` |
| `plot/table.ts` | `fits-table-figure.test.ts`, `interchange-cdf.test.ts`, `plot-table-corpus.test.ts`, `plot-table.test.ts` |
| `plot/ticks.ts` | `plot-date-axis.test.ts`, `plot-ticks.test.ts` |
| `plot/touchstone.ts` | `plot-touchstone-corpus.test.ts`, `plot-touchstone.test.ts` |
| `src/range.ts` | `options-table.test.ts` |
| `raster/index.ts` | `graph-network.test.ts`, `mermaid-xml.test.ts`, `raster.test.ts`, `svg-output-safety.test.ts` |
| `raster/warnings.ts` | `raster-warnings.test.ts` |
| `src/registry.ts` | `browser-pdf-pairs.test.ts`, `browser-stage.test.ts`, `capability-routes.test.ts`, `cdf-backends.test.ts`, `cdf-corpus.test.ts`, `chem-render.test.ts`, `chem-sdf-render.test.ts`, `dmn-md.test.ts`, `dmn-structure.test.ts`, `dxf-backends.test.ts`, `fits-backends.test.ts`, `fits-corpus.test.ts`, `fits-table-backends.test.ts`, `fits-table-corpus.test.ts`, `format-pairs.test.ts`, `geojson-backends.test.ts`, `geojson-map-types.test.ts`, `graph-png.test.ts`, `graph-registry.test.ts`, `image-formats.test.ts`, `interchange-pairs.test.ts`, `interchange-render.test.ts`, `ipynb-document.test.ts`, `las.test.ts`, `markdown-document.test.ts`, `math-registry.test.ts`, `mermaid-registry.test.ts`, `mesh-corpus.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-drawing.test.ts`, `mesh-dxf.test.ts`, `mesh-file-corpus.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-glb.test.ts`, `mesh-large.test.ts`, `mesh-units.test.ts`, `mesh-usd.test.ts`, `mesh-viewer.test.ts`, `model-inventory.test.ts`, `model-release.test.ts`, `molecule-backends.test.ts`, `molecule-json.test.ts`, `newick-backends.test.ts`, `obj-3mf-render.test.ts`, `pdf3d-render.test.ts`, `plot-html.test.ts`, `plot-jcamp-render.test.ts`, `plot-pdf.test.ts`, `plot-registry.test.ts`, `plot-table-render.test.ts`, `plot-touchstone-render.test.ts`, `ply-schema.test.ts`, `render-all.test.ts`, `render-bom.test.ts`, `returned-error.test.ts`, `source-bytes.test.ts`, `stage-network.test.ts`, `tex-bundle-download.test.ts`, `tex-bundle-wiring.test.ts`, `tex-core-preload.test.ts`, `tex-wiring.test.ts`, `u3d-render.test.ts`, `usd-source-render.test.ts`, `vcd-backends.test.ts`, `warning-cap.test.ts`, `warning-text.test.ts`, `wavedrom-backends.test.ts` |
| `src/sarif.ts` | `additional.test.ts`, `model.test.ts`, `browser-egress.test.ts`, `browser-element.test.ts`, `browser-lifetime.test.ts`, `browser-navigation.test.ts`, `browser-render.test.ts`, `cdf-image-formats.test.ts`, `chem-pdf.test.ts`, `dicom-images.test.ts`, `fits-image-formats.test.ts`, `fits-table-formats.test.ts`, `format-pairs.test.ts`, `image-formats.test.ts`, `interchange-cdf.test.ts`, `interchange-ply.test.ts`, `ipynb-pdf.test.ts`, `las-images.test.ts`, `markdown-pdf.test.ts`, `mermaid-browser-capture.test.ts`, `mermaid-browser-corpus.test.ts`, `mermaid-browser.test.ts`, `mermaid-embedded-reach.test.ts`, `mesh-viewer.test.ts`, `molecule-viewer.test.ts`, `obj-3mf-browser.test.ts`, `pdf-pages.test.ts`, `plot-html.test.ts`, `plot-pdf.test.ts`, `svg-output-safety-browser.test.ts`, `tex-font-rdf.test.ts`, `tex-special-markup.test.ts`, `tikz-render.test.ts`, `usd-browser.test.ts`, `cad-deep-nesting.test.ts`, `cad-numeric-contract.test.ts`, `check.test.ts`, `cmmn-backends.test.ts`, `dxf-binary-render.test.ts`, `format-pairs.test.ts`, `gallery-page.test.ts`, `graph-dot-nesting.test.ts`, `hdf5-render.test.ts`, `html-md-render.test.ts`, `html-output-safety.test.ts`, `index-exports.test.ts`, `interchange-pairs.test.ts`, `interchange-render.test.ts`, `ipynb-document.test.ts`, `markdown-document.test.ts`, `math-char-limit.test.ts`, `math-chem-limit.test.ts`, `mdz.test.ts`, `mermaid-linear-scan.test.ts`, `mermaid-route-lenient.test.ts`, `mesh-drawing-limit.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-ply-render.test.ts`, `mesh-prc-render.test.ts`, `model-basic.test.ts`, `modelica-backends.test.ts`, `molecule-json.test.ts`, `nesting.test.ts`, `network-backends.test.ts`, `obj-3mf-render.test.ts`, `options-contract.test.ts`, `options-export.test.ts`, `outline.test.ts`, `ply-schema.test.ts`, `render-all.test.ts`, `returned-error.test.ts`, `sarif.test.ts`, `scxml-backends.test.ts`, `svg-output-safety.test.ts`, `tex-detect-scale.test.ts`, `usd-source-render.test.ts`, `usdc-render.test.ts`, `vcd-backends.test.ts`, `wavedrom-backends.test.ts`, `worker-pool.test.ts` |
| `src/scan-work.ts` | `bpmn-linear-scan.test.ts`, `geojson-wkt.test.ts`, `ipynb-ansi.test.ts`, `math-char-limit.test.ts`, `mermaid-linear-scan.test.ts`, `mesh-dfm-cost.test.ts`, `mesh-section-index.test.ts`, `mesh-unit-scan.test.ts`, `nesting-scan.test.ts`, `nesting.test.ts`, `tex-core-preload.test.ts`, `tex-detect-scale.test.ts`, `vcd-reader.test.ts` |
| `scxml/backend-json.ts` | `scxml-structure.test.ts` |
| `scxml/dot.ts` | `scxml-dot.test.ts` |
| `scxml/model.ts` | `reader-losses.test.ts`, `scxml-backends.test.ts`, `scxml-corpus.test.ts`, `scxml-dot.test.ts`, `scxml-model.test.ts`, `scxml-structure.test.ts` |
| `scxml/render.ts` | `scxml-corpus.test.ts`, `scxml-dot.test.ts` |
| `scxml/structure.ts` | `scxml-corpus.test.ts`, `scxml-structure.test.ts` |
| `structure/schemas.ts` | `additional.test.ts`, `model.test.ts`, `options.test.ts`, `browser-egress.test.ts`, `browser-element.test.ts`, `browser-lifetime.test.ts`, `browser-navigation.test.ts`, `browser-render.test.ts`, `cdf-image-formats.test.ts`, `chem-pdf.test.ts`, `dicom-images.test.ts`, `fits-image-formats.test.ts`, `fits-table-formats.test.ts`, `format-pairs.test.ts`, `image-formats.test.ts`, `interchange-cdf.test.ts`, `interchange-ply.test.ts`, `ipynb-pdf.test.ts`, `las-images.test.ts`, `markdown-pdf.test.ts`, `mermaid-browser-capture.test.ts`, `mermaid-browser-corpus.test.ts`, `mermaid-browser.test.ts`, `mermaid-embedded-reach.test.ts`, `mesh-viewer.test.ts`, `molecule-viewer.test.ts`, `obj-3mf-browser.test.ts`, `pdf-pages.test.ts`, `plot-html.test.ts`, `plot-pdf.test.ts`, `svg-output-safety-browser.test.ts`, `tex-font-rdf.test.ts`, `tex-special-markup.test.ts`, `tikz-render.test.ts`, `usd-browser.test.ts`, `cad-deep-nesting.test.ts`, `cad-numeric-contract.test.ts`, `cdf-backends.test.ts`, `check.test.ts`, `chem-sdf-render.test.ts`, `cmmn-backends.test.ts`, `dicom.test.ts`, `dmn-corpus.test.ts`, `dmn-structure.test.ts`, `dxf-backends.test.ts`, `dxf-binary-render.test.ts`, `fits-backends.test.ts`, `format-pairs.test.ts`, `gallery-page.test.ts`, `geojson-backends.test.ts`, `geojson-map-types.test.ts`, `graph-dot-nesting.test.ts`, `hdf5-render.test.ts`, `html-md-render.test.ts`, `html-output-safety.test.ts`, `index-exports.test.ts`, `interchange-pairs.test.ts`, `interchange-render.test.ts`, `ipynb-document.test.ts`, `las.test.ts`, `markdown-document.test.ts`, `math-char-limit.test.ts`, `math-chem-limit.test.ts`, `mdz.test.ts`, `mermaid-linear-scan.test.ts`, `mermaid-route-lenient.test.ts`, `mesh-drawing-limit.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-ply-render.test.ts`, `mesh-prc-render.test.ts`, `model-basic.test.ts`, `model-inventory.test.ts`, `modelica-backends.test.ts`, `molecule-json.test.ts`, `nesting.test.ts`, `network-backends.test.ts`, `newick-backends.test.ts`, `obj-3mf-render.test.ts`, `options-contract.test.ts`, `options-export.test.ts`, `outline.test.ts`, `ply-schema.test.ts`, `render-all.test.ts`, `returned-error.test.ts`, `sarif.test.ts`, `scxml-backends.test.ts`, `svg-output-safety.test.ts`, `tex-detect-scale.test.ts`, `usd-source-render.test.ts`, `usdc-render.test.ts`, `vcd-backends.test.ts`, `wavedrom-backends.test.ts`, `worker-pool.test.ts` |
| `structure/types.ts` | `additional.test.ts`, `model.test.ts`, `browser-egress.test.ts`, `browser-element.test.ts`, `browser-lifetime.test.ts`, `browser-navigation.test.ts`, `browser-render.test.ts`, `cdf-image-formats.test.ts`, `chem-pdf.test.ts`, `dicom-images.test.ts`, `fits-image-formats.test.ts`, `fits-table-formats.test.ts`, `format-pairs.test.ts`, `image-formats.test.ts`, `interchange-cdf.test.ts`, `interchange-ply.test.ts`, `ipynb-pdf.test.ts`, `las-images.test.ts`, `markdown-pdf.test.ts`, `mermaid-browser-capture.test.ts`, `mermaid-browser-corpus.test.ts`, `mermaid-browser.test.ts`, `mermaid-embedded-reach.test.ts`, `mesh-viewer.test.ts`, `molecule-viewer.test.ts`, `obj-3mf-browser.test.ts`, `pdf-pages.test.ts`, `plot-html.test.ts`, `plot-pdf.test.ts`, `svg-output-safety-browser.test.ts`, `tex-font-rdf.test.ts`, `tex-special-markup.test.ts`, `tikz-render.test.ts`, `usd-browser.test.ts`, `cad-deep-nesting.test.ts`, `cad-numeric-contract.test.ts`, `check.test.ts`, `cmmn-backends.test.ts`, `dmn-structure.test.ts`, `dxf-binary-render.test.ts`, `format-pairs.test.ts`, `gallery-page.test.ts`, `graph-dot-nesting.test.ts`, `hdf5-render.test.ts`, `html-md-render.test.ts`, `html-output-safety.test.ts`, `index-exports.test.ts`, `interchange-pairs.test.ts`, `interchange-render.test.ts`, `ipynb-document.test.ts`, `markdown-document.test.ts`, `math-char-limit.test.ts`, `math-chem-limit.test.ts`, `mdz.test.ts`, `mermaid-linear-scan.test.ts`, `mermaid-route-lenient.test.ts`, `mesh-drawing-limit.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-ply-render.test.ts`, `mesh-prc-render.test.ts`, `model-basic.test.ts`, `modelica-backends.test.ts`, `molecule-json.test.ts`, `nesting.test.ts`, `network-backends.test.ts`, `obj-3mf-render.test.ts`, `options-contract.test.ts`, `options-export.test.ts`, `outline.test.ts`, `ply-schema.test.ts`, `render-all.test.ts`, `returned-error.test.ts`, `sarif.test.ts`, `scxml-backends.test.ts`, `structure-write.test.ts`, `svg-output-safety.test.ts`, `tex-detect-scale.test.ts`, `usd-source-render.test.ts`, `usdc-render.test.ts`, `vcd-backends.test.ts`, `wavedrom-backends.test.ts`, `worker-pool.test.ts` |
| `structure/write.ts` | `additional.test.ts`, `dmn-structure.test.ts`, `structure-write.test.ts` |
| `svg/safe.ts` | `drawing.test.ts`, `writers.test.ts`, `bpmn-svg.test.ts`, `cdf-backends.test.ts`, `chem-draw.test.ts`, `dmn-table.test.ts`, `dxf-draw.test.ts`, `fits-backends.test.ts`, `geojson-draw.test.ts`, `interchange-media.test.ts`, `mathml-input.test.ts`, `mathml-output.test.ts`, `mermaid-xml.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-file-drawing.test.ts`, `newick-draw.test.ts`, `structure-json.test.ts`, `structure-write.test.ts`, `svg-animation.test.ts`, `svg-sanitize-html.test.ts`, `svg-sanitize.test.ts`, `tex-svg-sanitize.test.ts` |
| `sysml/backend-json.ts` | `options.test.ts`, `structure-json.test.ts` |
| `sysml/backend-png.ts` | `svg-stage-png.test.ts` |
| `sysml/parse.ts` | `nesting.test.ts`, `structure-json.test.ts`, `sysml-parse.test.ts`, `sysml-views.test.ts` |
| `sysml/render.ts` | `sysml-bdd-inherited.test.ts`, `sysml-corpus.test.ts`, `sysml-views.test.ts` |
| `sysml/structure.ts` | `structure-json.test.ts` |
| `sysml/tokens.ts` | `sysml-parse.test.ts` |
| `sysml/views.ts` | `structure-json.test.ts`, `sysml-views.test.ts` |
| `tex/backend-png.ts` | `svg-stage-png.test.ts` |
| `tex/backend-svg.ts` | `tex-wiring.test.ts` |
| `tex/bundles.ts` | `tex-fontenc.test.ts`, `tex-latin-modern.test.ts`, `tex-libraries.test.ts`, `tex-bundle-download.test.ts`, `tex-bundle-service.test.ts`, `tex-bundle-wiring.test.ts`, `tex-bundles.test.ts`, `tex-core-preload.test.ts`, `tex-libraries.test.ts` |
| `tex/detect.ts` | `tex-fontenc.test.ts`, `tex-libraries.test.ts`, `tex-bundle-service.test.ts`, `tex-bundle-wiring.test.ts`, `tex-detect-scale.test.ts`, `tex-detect.test.ts`, `tex-libraries.test.ts`, `tex-preamble.test.ts` |
| `tex/dvi.ts` | `tex-dvi.test.ts` |
| `tex/fontmap.ts` | `tex-latin-modern.test.ts`, `tex-fontmap.test.ts` |
| `tex/host.ts` | `tex-host-names.test.ts`, `tex-limits.test.ts` |
| `tex/preamble.ts` | `tex-detect-scale.test.ts`, `tex-preamble.test.ts` |
| `tex/render.ts` | `tex-render.test.ts`, `tex-font-missing.test.ts`, `tex-limits.test.ts` |
| `tex/run.ts` | `tex-run.test.ts` |
| `tex/specials.ts` | `tex-specials.test.ts` |
| `tex/stage.ts` | `tex-bundle-wiring.test.ts`, `tex-core-preload.test.ts`, `tex-preamble.test.ts`, `tex-wiring.test.ts` |
| `tex/tfm.ts` | `tex-tfm.test.ts` |
| `tex/type1.ts` | `tex-latin-modern.test.ts`, `tex-type1.test.ts` |
| `tex/vfs.ts` | `tex-host-names.test.ts`, `tex-run.test.ts`, `tex-vfs.test.ts` |
| `tex/wasm.ts` | `tex-run.test.ts` |
| `src/timer.ts` | `options-contract.test.ts` |
| `src/types.ts` | `additional.test.ts`, `model.test.ts`, `browser-egress.test.ts`, `browser-element.test.ts`, `browser-lifetime.test.ts`, `browser-navigation.test.ts`, `browser-render.test.ts`, `cdf-image-formats.test.ts`, `chem-pdf.test.ts`, `dicom-images.test.ts`, `fits-image-formats.test.ts`, `fits-table-formats.test.ts`, `format-pairs.test.ts`, `image-formats.test.ts`, `interchange-cdf.test.ts`, `interchange-ply.test.ts`, `ipynb-pdf.test.ts`, `las-images.test.ts`, `markdown-pdf.test.ts`, `mermaid-browser-capture.test.ts`, `mermaid-browser-corpus.test.ts`, `mermaid-browser.test.ts`, `mermaid-embedded-reach.test.ts`, `mesh-viewer.test.ts`, `molecule-viewer.test.ts`, `obj-3mf-browser.test.ts`, `pdf-pages.test.ts`, `plot-html.test.ts`, `plot-pdf.test.ts`, `svg-output-safety-browser.test.ts`, `tex-font-rdf.test.ts`, `tex-special-markup.test.ts`, `tikz-render.test.ts`, `usd-browser.test.ts`, `fit.test.ts`, `docs-truth.test.mjs`, `cad-deep-nesting.test.ts`, `cad-numeric-contract.test.ts`, `capability-routes.test.ts`, `cdf-backends.test.ts`, `check.test.ts`, `cmmn-backends.test.ts`, `corpus-coverage.test.ts`, `dxf-backends.test.ts`, `dxf-binary-render.test.ts`, `error-column.test.ts`, `fits-backends.test.ts`, `format-pairs.test.ts`, `gallery-page.test.ts`, `graph-dot-nesting.test.ts`, `hdf5-render.test.ts`, `html-md-render.test.ts`, `html-output-safety.test.ts`, `image-formats.test.ts`, `index-exports.test.ts`, `interchange-files.test.ts`, `interchange-pairs.test.ts`, `interchange-render.test.ts`, `ipynb-document.test.ts`, `markdown-document.test.ts`, `math-char-limit.test.ts`, `math-chem-limit.test.ts`, `mdz.test.ts`, `mermaid-linear-scan.test.ts`, `mermaid-route-lenient.test.ts`, `mesh-3mf.test.ts`, `mesh-drawing-limit.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-dxf.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-ply-render.test.ts`, `mesh-prc-render.test.ts`, `mesh-usd.test.ts`, `model-basic.test.ts`, `model-inventory.test.ts`, `model-release.test.ts`, `modelica-backends.test.ts`, `molecule-backends.test.ts`, `molecule-json.test.ts`, `nesting.test.ts`, `network-backends.test.ts`, `obj-3mf-render.test.ts`, `options-contract.test.ts`, `options-export.test.ts`, `options-render.test.ts`, `options-table.test.ts`, `outline.test.ts`, `ply-schema.test.ts`, `render-all.test.ts`, `render-bom.test.ts`, `render.test.ts`, `returned-error.test.ts`, `sarif.test.ts`, `scxml-backends.test.ts`, `structure-json.test.ts`, `svg-output-safety.test.ts`, `tex-detect-scale.test.ts`, `usd-source-render.test.ts`, `usdc-render.test.ts`, `vcd-backends.test.ts`, `wavedrom-backends.test.ts`, `worker-pool.test.ts` |
| `vcd/backend-json.ts` | `vcd-backends.test.ts` |
| `vcd/backend-pdf.ts` | `vcd-backends.test.ts` |
| `vcd/backend-svg.ts` | `vcd-backends.test.ts` |
| `vcd/reader.ts` | `stage-bounds.test.ts`, `vcd-corpus.test.ts`, `vcd-reader.test.ts`, `vcd-sample.test.ts` |
| `vcd/render.ts` | `vcd-backends.test.ts`, `vcd-corpus.test.ts` |
| `vcd/sample.ts` | `vcd-corpus.test.ts`, `vcd-sample.test.ts` |
| `src/version.ts` | `config-assets.test.ts`, `sarif.test.ts`, `version.test.ts` |
| `wasm/index.ts` | `wasm-kernels.test.ts` |
| `wasm/kernels.ts` | `wasm-kernels.test.ts` |
| `wasm/loader.ts` | `wasm-kernels.test.ts` |
| `wavedrom/annotations.ts` | `wavedrom-annotations.test.ts` |
| `wavedrom/backend-pdf.ts` | `wavedrom-backends.test.ts` |
| `wavedrom/draw.ts` | `wavedrom-draw.test.ts`, `wavedrom-overlay.test.ts` |
| `wavedrom/reader.ts` | `stage-bounds.test.ts`, `vcd-sample.test.ts`, `wavedrom-annotations.test.ts`, `wavedrom-draw.test.ts`, `wavedrom-overlay.test.ts`, `wavedrom-reader.test.ts` |
| `wavedrom/render.ts` | `wavedrom-backends.test.ts`, `wavedrom-corpus.test.ts`, `wavedrom-draw.test.ts`, `wavedrom-overlay.test.ts` |
| `worker/heap-flags.ts` | `worker-heap-flags.test.ts` |
| `worker/pool.ts` | `worker-pool.test.ts` |
| `worker/protocol.ts` | `browser-element.test.ts`, `browser-stage.test.ts`, `cad-build.test.ts`, `cad-names.test.ts`, `chem-render.test.ts`, `chem-sdf-render.test.ts`, `cmmn-structure.test.ts`, `dmn-corpus.test.ts`, `dmn-md.test.ts`, `dmn-structure.test.ts`, `dxf-backends.test.ts`, `geojson-backends.test.ts`, `geojson-map-types.test.ts`, `graph-dot-nesting.test.ts`, `graph-png.test.ts`, `graph-svg-backend.test.ts`, `interchange-binary.test.ts`, `interchange-cdf.test.ts`, `interchange-documents.test.ts`, `interchange-media.test.ts`, `math-backends.test.ts`, `mathml-input.test.ts`, `mathml-output.test.ts`, `mesh-3mf.test.ts`, `mesh-dfm-cost.test.ts`, `mesh-dfm-curved.test.ts`, `mesh-dfm-orientation.test.ts`, `mesh-dfm-reach.test.ts`, `mesh-dfm.test.ts`, `mesh-drawing-limit.test.ts`, `mesh-drawing-svg.test.ts`, `mesh-drawing.test.ts`, `mesh-dxf.test.ts`, `mesh-file-drawing.test.ts`, `mesh-file-render.test.ts`, `mesh-finite.test.ts`, `mesh-limit.test.ts`, `mesh-png-order.test.ts`, `mesh-usd.test.ts`, `network-structure.test.ts`, `newick-backends.test.ts`, `obj-3mf-render.test.ts`, `outline-mesh.test.ts`, `plot-pdf.test.ts`, `scxml-structure.test.ts`, `stage-network.test.ts`, `structure-json.test.ts`, `svg-stage-png.test.ts`, `vcd-backends.test.ts`, `wavedrom-backends.test.ts` |
| `worker/run.ts` | `browser-lifetime.test.ts`, `mermaid-embedded-reach.test.ts`, `writers.test.ts`, `model-limits.test.ts`, `nesting.test.ts`, `options-contract.test.ts`, `reap-job.test.ts`, `warning-cap.test.ts`, `worker-exec-argv.test.ts`, `worker-reap.test.ts`, `worker-run.test.ts`, `worker-wasm-limit.test.ts` |
| `worker/thrown.ts` | `worker-wasm-limit.test.ts` |
| `xml/strict.ts` | `writers.test.ts`, `bpmn-linear-scan.test.ts`, `bpmn-xml.test.ts`, `geojson-gpx.test.ts`, `mathml-output.test.ts`, `svg-sanitize-html.test.ts`, `xml-take.test.ts` |
| `yaml/index.ts` | `format-pairs.test.ts`, `outline-translate.test.ts`, `outline.test.ts`, `yaml-reader.test.ts` |
| `yaml/reader.ts` | `format-pairs.test.ts`, `outline-translate.test.ts`, `outline.test.ts`, `yaml-reader.test.ts` |

---

## Test File Details

| Test File | Imports from Source |
|-----------|---------------------|
| `fit/additional.test.ts` | 13 files |
| `fit/controls.test.ts` | 0 files |
| `fit/model.test.ts` | 11 files |
| `fit/options.test.ts` | 5 files |
| `integration/browser-egress.test.ts` | 11 files |
| `integration/browser-element.test.ts` | 11 files |
| `integration/browser-lifetime.test.ts` | 15 files |
| `integration/browser-navigation.test.ts` | 11 files |
| `integration/browser-render.test.ts` | 14 files |
| `integration/browser-svg-page-policy.test.ts` | 2 files |
| `integration/cdf-image-formats.test.ts` | 11 files |
| `integration/chem-pdf.test.ts` | 11 files |
| `integration/dicom-images.test.ts` | 11 files |
| `integration/fits-image-formats.test.ts` | 11 files |
| `integration/fits-table-formats.test.ts` | 11 files |
| `integration/format-pairs.test.ts` | 11 files |
| `integration/gallery.test.ts` | 0 files |
| `integration/image-formats.test.ts` | 11 files |
| `integration/interchange-cdf.test.ts` | 11 files |
| `integration/interchange-ply.test.ts` | 11 files |
| `integration/ipynb-pdf.test.ts` | 13 files |
| `integration/las-images.test.ts` | 11 files |
| `integration/markdown-pdf.test.ts` | 13 files |
| `integration/mermaid-browser-capture.test.ts` | 15 files |
| `integration/mermaid-browser-corpus.test.ts` | 12 files |
| `integration/mermaid-browser.test.ts` | 11 files |
| `integration/mermaid-embedded-reach.test.ts` | 14 files |
| `integration/mesh-viewer.test.ts` | 49 files |
| `integration/molecule-viewer.test.ts` | 12 files |
| `integration/obj-3mf-browser.test.ts` | 11 files |
| `integration/page-checker.test.ts` | 0 files |
| `integration/pdf-pages.test.ts` | 11 files |
| `integration/plot-html.test.ts` | 13 files |
| `integration/plot-pdf.test.ts` | 12 files |
| `integration/svg-output-safety-browser.test.ts` | 11 files |
| `integration/tex-font-rdf.test.ts` | 11 files |
| `integration/tex-fontenc.test.ts` | 2 files |
| `integration/tex-latin-modern.test.ts` | 3 files |
| `integration/tex-libraries.test.ts` | 2 files |
| `integration/tex-render.test.ts` | 1 files |
| `integration/tex-special-markup.test.ts` | 11 files |
| `integration/tikz-corpus.test.ts` | 0 files |
| `integration/tikz-render.test.ts` | 11 files |
| `integration/usd-browser.test.ts` | 11 files |
| `integration/viewer-watch.test.ts` | 0 files |
| `model/anchors.test.ts` | 0 files |
| `model/conformance.test.ts` | 4 files |
| `model/digest-depth.test.ts` | 0 files |
| `model/digest.test.ts` | 5 files |
| `model/files.test.ts` | 2 files |
| `fit2/breaks.test.ts` | 1 files |
| `fit2/controls.test.ts` | 2 files |
| `fit2/documents-size.test.ts` | 0 files |
| `fit2/documents.test.ts` | 0 files |
| `fit2/fit.test.ts` | 1 files |
| `fit2/geometry-size.test.ts` | 4 files |
| `fit2/geometry.test.ts` | 4 files |
| `fit2/mapping.test.ts` | 1 files |
| `fit2/measure.test.ts` | 1 files |
| `fit2/report.test.ts` | 0 files |
| `fit2/science-size.test.ts` | 0 files |
| `fit2/science.test.ts` | 0 files |
| `fit2/structures-size.test.ts` | 2 files |
| `fit2/structures.test.ts` | 0 files |
| `model/history.test.ts` | 1 files |
| `model/large-keys.test.ts` | 3 files |
| `model/manifest.test.ts` | 1 files |
| `model/reader.test.ts` | 3 files |
| `safety/limits.test.ts` | 1 files |
| `safety/routes.test.ts` | 0 files |
| `slice/coverage.test.ts` | 0 files |
| `dot/controls.test.ts` | 0 files |
| `dot/route.test.ts` | 2 files |
| `drawing/drawing.test.ts` | 3 files |
| `dxf/blocks.test.ts` | 5 files |
| `dxf/source.test.ts` | 2 files |
| `fits/fits.test.ts` | 4 files |
| `gpx/gpx.test.ts` | 4 files |
| `markdown/route.test.ts` | 2 files |
| `slice/recorder.test.ts` | 0 files |
| `slice/writers.test.ts` | 10 files |
| `model/snapshot-app.test.ts` | 0 files |
| `model/vectors.test.ts` | 4 files |
| `mutation/run-mutants-policy.test.ts` | 0 files |
| `mutation/run-mutants.test.ts` | 0 files |
| `scripts/audit-gate.test.mjs` | 0 files |
| `scripts/browser-soak.test.mjs` | 1 files |
| `scripts/build-changelog.test.mjs` | 0 files |
| `scripts/check-installed.test.mjs` | 0 files |
| `scripts/ci-coverage.test.mjs` | 0 files |
| `scripts/docs-truth.test.mjs` | 2 files |
| `scripts/embedded-version-lib.test.mjs` | 0 files |
| `scripts/embedded-versions.test.mjs` | 0 files |
| `scripts/mermaid-licenses.test.mjs` | 0 files |
| `scripts/mutation-ci.test.mjs` | 0 files |
| `scripts/mutation-plan.test.mjs` | 0 files |
| `scripts/own-temp-child.test.mjs` | 0 files |
| `scripts/package-scripts.test.mjs` | 0 files |
| `scripts/pin-literals.test.mjs` | 0 files |
| `scripts/release-guard.test.mjs` | 0 files |
| `scripts/release-procedure.test.mjs` | 0 files |
| `scripts/release-requirements.test.mjs` | 1 files |
| `scripts/release-workflow.test.mjs` | 0 files |
| `scripts/repo-tools-pin.test.mjs` | 0 files |
| `scripts/runtime-closure.test.mjs` | 0 files |
| `scripts/site.test.mjs` | 0 files |
| `scripts/sync-pins.test.mjs` | 0 files |
| `scripts/temp-leaks.test.mjs` | 0 files |
| `scripts/tex-gate-bundle-url.test.mjs` | 0 files |
| `scripts/workflow-policy.test.mjs` | 0 files |
| `tex-tools/etrip-gate.test.mjs` | 0 files |
| `tex-tools/library-table.test.mjs` | 0 files |
| `tex-tools/primitives.test.mjs` | 0 files |
| `tex-tools/release-sources.test.mjs` | 0 files |
| `tex-tools/tangle.test.mjs` | 0 files |
| `tex-tools/trip-gate.test.mjs` | 0 files |
| `unit/array-budgets.test.ts` | 8 files |
| `unit/assets.test.ts` | 2 files |
| `unit/bpmn-backends.test.ts` | 0 files |
| `unit/bpmn-corpus.test.ts` | 2 files |
| `unit/bpmn-di.test.ts` | 2 files |
| `unit/bpmn-dot.test.ts` | 3 files |
| `unit/bpmn-linear-scan.test.ts` | 3 files |
| `unit/bpmn-model.test.ts` | 1 files |
| `unit/bpmn-pools.test.ts` | 3 files |
| `unit/bpmn-svg.test.ts` | 4 files |
| `unit/bpmn-xml.test.ts` | 2 files |
| `unit/browser-capture.test.ts` | 3 files |
| `unit/browser-cdp.test.ts` | 1 files |
| `unit/browser-element.test.ts` | 5 files |
| `unit/browser-env.test.ts` | 1 files |
| `unit/browser-flags.test.ts` | 1 files |
| `unit/browser-input.test.ts` | 1 files |
| `unit/browser-kill-tree.test.ts` | 1 files |
| `unit/browser-launcher.test.ts` | 2 files |
| `unit/browser-page.test.ts` | 2 files |
| `unit/browser-pdf-pairs.test.ts` | 3 files |
| `unit/browser-pinned.test.ts` | 2 files |
| `unit/browser-profile.test.ts` | 1 files |
| `unit/browser-proxy.test.ts` | 1 files |
| `unit/browser-stage.test.ts` | 5 files |
| `unit/browser-wait-exit.test.ts` | 1 files |
| `unit/cad-build.test.ts` | 7 files |
| `unit/cad-deep-nesting.test.ts` | 13 files |
| `unit/cad-document.test.ts` | 2 files |
| `unit/cad-names.test.ts` | 12 files |
| `unit/cad-numeric-contract.test.ts` | 14 files |
| `unit/cad-walk-order.test.ts` | 2 files |
| `unit/capability-routes.test.ts` | 5 files |
| `unit/cdf-backends.test.ts` | 11 files |
| `unit/cdf-corpus.test.ts` | 2 files |
| `unit/cdf-figure.test.ts` | 3 files |
| `unit/cdf-nasa.test.ts` | 9 files |
| `unit/cdf-records.test.ts` | 1 files |
| `unit/cdf-time.test.ts` | 1 files |
| `unit/cdf-values.test.ts` | 2 files |
| `unit/check-stages.test.ts` | 2 files |
| `unit/check.test.ts` | 13 files |
| `unit/chem-corpus.test.ts` | 1 files |
| `unit/chem-draw.test.ts` | 2 files |
| `unit/chem-render.test.ts` | 13 files |
| `unit/chem-sdf-draw.test.ts` | 3 files |
| `unit/chem-sdf-render.test.ts` | 17 files |
| `unit/chem-sdf.test.ts` | 2 files |
| `unit/chem-source.test.ts` | 2 files |
| `unit/cleanup-failure.test.ts` | 1 files |
| `unit/cmmn-backends.test.ts` | 12 files |
| `unit/cmmn-corpus.test.ts` | 3 files |
| `unit/cmmn-dot.test.ts` | 3 files |
| `unit/cmmn-model.test.ts` | 2 files |
| `unit/cmmn-structure.test.ts` | 4 files |
| `unit/cmmndi.test.ts` | 2 files |
| `unit/config-assets.test.ts` | 3 files |
| `unit/config.test.ts` | 1 files |
| `unit/corpus-coverage.test.ts` | 2 files |
| `unit/crash-handler-wait.test.ts` | 0 files |
| `unit/dataset-render.test.ts` | 1 files |
| `unit/declared-imports.test.ts` | 0 files |
| `unit/dicom.test.ts` | 4 files |
| `unit/dmn-backends.test.ts` | 2 files |
| `unit/dmn-corpus.test.ts` | 6 files |
| `unit/dmn-dot.test.ts` | 3 files |
| `unit/dmn-md.test.ts` | 7 files |
| `unit/dmn-model.test.ts` | 1 files |
| `unit/dmn-render.test.ts` | 2 files |
| `unit/dmn-structure.test.ts` | 10 files |
| `unit/dmn-table.test.ts` | 3 files |
| `unit/dot-omissions.test.ts` | 1 files |
| `unit/dxf-backends.test.ts` | 13 files |
| `unit/dxf-binary-render.test.ts` | 11 files |
| `unit/dxf-binary.test.ts` | 2 files |
| `unit/dxf-corpus.test.ts` | 3 files |
| `unit/dxf-draw.test.ts` | 4 files |
| `unit/dxf-expand.test.ts` | 2 files |
| `unit/dxf-geometry.test.ts` | 1 files |
| `unit/dxf-reader.test.ts` | 1 files |
| `unit/dxf-text.test.ts` | 1 files |
| `unit/error-column.test.ts` | 3 files |
| `unit/errors.test.ts` | 1 files |
| `unit/experimental-label.test.ts` | 1 files |
| `unit/fits-backends.test.ts` | 9 files |
| `unit/fits-cards.test.ts` | 1 files |
| `unit/fits-corpus.test.ts` | 2 files |
| `unit/fits-image.test.ts` | 4 files |
| `unit/fits-png.test.ts` | 2 files |
| `unit/fits-reader.test.ts` | 2 files |
| `unit/fits-stretch.test.ts` | 2 files |
| `unit/fits-table-backends.test.ts` | 9 files |
| `unit/fits-table-corpus.test.ts` | 6 files |
| `unit/fits-table-figure.test.ts` | 4 files |
| `unit/fits-table.test.ts` | 3 files |
| `unit/fits-tiles.test.ts` | 6 files |
| `unit/format-pairs.test.ts` | 25 files |
| `unit/fourjs-pinned.test.ts` | 2 files |
| `unit/gallery-page.test.ts` | 11 files |
| `unit/geojson-backends.test.ts` | 11 files |
| `unit/geojson-corpus.test.ts` | 4 files |
| `unit/geojson-draw.test.ts` | 5 files |
| `unit/geojson-gpx.test.ts` | 4 files |
| `unit/geojson-map-types.test.ts` | 14 files |
| `unit/geojson-project.test.ts` | 2 files |
| `unit/geojson-reader.test.ts` | 2 files |
| `unit/geojson-wkt.test.ts` | 4 files |
| `unit/glb-writer.test.ts` | 2 files |
| `unit/graph-corpus.test.ts` | 1 files |
| `unit/graph-dot-nesting.test.ts` | 16 files |
| `unit/graph-dot.test.ts` | 2 files |
| `unit/graph-image.test.ts` | 1 files |
| `unit/graph-large.test.ts` | 0 files |
| `unit/graph-network.test.ts` | 2 files |
| `unit/graph-nop-state.test.ts` | 1 files |
| `unit/graph-png.test.ts` | 5 files |
| `unit/graph-registry.test.ts` | 2 files |
| `unit/graph-svg-backend.test.ts` | 4 files |
| `unit/hdf5-render.test.ts` | 11 files |
| `unit/hdf5.test.ts` | 1 files |
| `unit/heap-floor-bun.test.ts` | 1 files |
| `unit/html-address.test.ts` | 3 files |
| `unit/html-convert-escape.test.ts` | 3 files |
| `unit/html-convert.test.ts` | 1 files |
| `unit/html-fetch-image.test.ts` | 2 files |
| `unit/html-md-reader.test.ts` | 1 files |
| `unit/html-md-render.test.ts` | 13 files |
| `unit/html-output-safety.test.ts` | 11 files |
| `unit/image-formats.test.ts` | 7 files |
| `unit/index-exports.test.ts` | 11 files |
| `unit/interchange-binary.test.ts` | 7 files |
| `unit/interchange-cdf.test.ts` | 4 files |
| `unit/interchange-documents.test.ts` | 2 files |
| `unit/interchange-files.test.ts` | 6 files |
| `unit/interchange-media.test.ts` | 4 files |
| `unit/interchange-pairs.test.ts` | 14 files |
| `unit/interchange-render.test.ts` | 14 files |
| `unit/ipynb-ansi.test.ts` | 2 files |
| `unit/ipynb-document.test.ts` | 23 files |
| `unit/ipynb-image.test.ts` | 1 files |
| `unit/ipynb-reader.test.ts` | 3 files |
| `unit/las.test.ts` | 6 files |
| `unit/lean.test.ts` | 2 files |
| `unit/markdown-document.test.ts` | 17 files |
| `unit/markdown-inline-svg.test.ts` | 1 files |
| `unit/markdown-reader.test.ts` | 3 files |
| `unit/math-backends.test.ts` | 12 files |
| `unit/math-char-limit.test.ts` | 15 files |
| `unit/math-chem-limit.test.ts` | 13 files |
| `unit/math-corpus.test.ts` | 0 files |
| `unit/math-font-ranges.test.ts` | 2 files |
| `unit/math-registry.test.ts` | 2 files |
| `unit/math-svg.test.ts` | 2 files |
| `unit/math-tag.test.ts` | 9 files |
| `unit/mathml-check.test.ts` | 2 files |
| `unit/mathml-input.test.ts` | 14 files |
| `unit/mathml-output.test.ts` | 8 files |
| `unit/mdz-archive.test.ts` | 1 files |
| `unit/mdz-page.test.ts` | 6 files |
| `unit/mdz-write.test.ts` | 3 files |
| `unit/mdz.test.ts` | 15 files |
| `unit/mermaid-browser-route.test.ts` | 0 files |
| `unit/mermaid-class.test.ts` | 3 files |
| `unit/mermaid-common.test.ts` | 1 files |
| `unit/mermaid-corpus.test.ts` | 1 files |
| `unit/mermaid-linear-scan.test.ts` | 16 files |
| `unit/mermaid-network.test.ts` | 0 files |
| `unit/mermaid-registry.test.ts` | 2 files |
| `unit/mermaid-render.test.ts` | 0 files |
| `unit/mermaid-route-lenient.test.ts` | 11 files |
| `unit/mermaid-routing-scan.test.ts` | 1 files |
| `unit/mermaid-routing.test.ts` | 1 files |
| `unit/mermaid-sequence.test.ts` | 3 files |
| `unit/mermaid-state.test.ts` | 3 files |
| `unit/mermaid-xml.test.ts` | 9 files |
| `unit/mesh-3mf-copies.test.ts` | 1 files |
| `unit/mesh-3mf-model.test.ts` | 1 files |
| `unit/mesh-3mf.test.ts` | 7 files |
| `unit/mesh-corpus.test.ts` | 2 files |
| `unit/mesh-dfm-cost.test.ts` | 3 files |
| `unit/mesh-dfm-curved.test.ts` | 2 files |
| `unit/mesh-dfm-orientation.test.ts` | 3 files |
| `unit/mesh-dfm-reach.test.ts` | 2 files |
| `unit/mesh-dfm.test.ts` | 5 files |
| `unit/mesh-drawing-limit.test.ts` | 16 files |
| `unit/mesh-drawing-svg.test.ts` | 20 files |
| `unit/mesh-drawing.test.ts` | 7 files |
| `unit/mesh-dxf.test.ts` | 8 files |
| `unit/mesh-edges-linear.test.ts` | 3 files |
| `unit/mesh-edges.test.ts` | 1 files |
| `unit/mesh-file-corpus.test.ts` | 2 files |
| `unit/mesh-file-drawing.test.ts` | 21 files |
| `unit/mesh-file-render.test.ts` | 49 files |
| `unit/mesh-finite.test.ts` | 17 files |
| `unit/mesh-glb.test.ts` | 3 files |
| `unit/mesh-holes.test.ts` | 3 files |
| `unit/mesh-large.test.ts` | 3 files |
| `unit/mesh-limit.test.ts` | 3 files |
| `unit/mesh-ply-render.test.ts` | 11 files |
| `unit/mesh-ply.test.ts` | 1 files |
| `unit/mesh-png-order.test.ts` | 5 files |
| `unit/mesh-points.test.ts` | 2 files |
| `unit/mesh-prc-render.test.ts` | 11 files |
| `unit/mesh-prc.test.ts` | 2 files |
| `unit/mesh-read-3mf.test.ts` | 4 files |
| `unit/mesh-read-glb.test.ts` | 2 files |
| `unit/mesh-read-obj.test.ts` | 1 files |
| `unit/mesh-read-stl.test.ts` | 1 files |
| `unit/mesh-section-index.test.ts` | 3 files |
| `unit/mesh-unit-scan.test.ts` | 3 files |
| `unit/mesh-units.test.ts` | 4 files |
| `unit/mesh-unzip.test.ts` | 2 files |
| `unit/mesh-usd.test.ts` | 42 files |
| `unit/mesh-viewer-script.test.ts` | 2 files |
| `unit/mesh-viewer.test.ts` | 5 files |
| `unit/mesh-zip.test.ts` | 2 files |
| `unit/model-basic.test.ts` | 12 files |
| `unit/model-container.test.ts` | 4 files |
| `unit/model-dataset-image.test.ts` | 2 files |
| `unit/model-inventory.test.ts` | 6 files |
| `unit/model-json-fuzz.test.ts` | 3 files |
| `unit/model-json.test.ts` | 3 files |
| `unit/model-limits.test.ts` | 7 files |
| `unit/model-numeric-parity.test.ts` | 0 files |
| `unit/model-plan.test.ts` | 0 files |
| `unit/model-release.test.ts` | 4 files |
| `unit/modelica-backends.test.ts` | 19 files |
| `unit/modelica-corpus.test.ts` | 3 files |
| `unit/modelica-parse.test.ts` | 2 files |
| `unit/modelica-tokens.test.ts` | 2 files |
| `unit/modelica-views.test.ts` | 4 files |
| `unit/molecule-backends.test.ts` | 9 files |
| `unit/molecule-bonds.test.ts` | 3 files |
| `unit/molecule-cell.test.ts` | 1 files |
| `unit/molecule-cif.test.ts` | 3 files |
| `unit/molecule-json.test.ts` | 27 files |
| `unit/molecule-mesh.test.ts` | 5 files |
| `unit/molecule-pdb.test.ts` | 3 files |
| `unit/molecule-xyz.test.ts` | 3 files |
| `unit/nesting-scan.test.ts` | 4 files |
| `unit/nesting.test.ts` | 22 files |
| `unit/netcdf.test.ts` | 3 files |
| `unit/network-backends.test.ts` | 14 files |
| `unit/network-corpus.test.ts` | 2 files |
| `unit/network-dot.test.ts` | 6 files |
| `unit/network-gexf.test.ts` | 1 files |
| `unit/network-graphml.test.ts` | 2 files |
| `unit/network-structure.test.ts` | 6 files |
| `unit/newick-backends.test.ts` | 11 files |
| `unit/newick-corpus.test.ts` | 2 files |
| `unit/newick-draw.test.ts` | 4 files |
| `unit/newick-reader.test.ts` | 2 files |
| `unit/no-bun-api.test.ts` | 0 files |
| `unit/no-sandbox-flag.test.ts` | 0 files |
| `unit/obj-3mf-corpus.test.ts` | 0 files |
| `unit/obj-3mf-render.test.ts` | 49 files |
| `unit/options-contract.test.ts` | 16 files |
| `unit/options-export.test.ts` | 12 files |
| `unit/options-render.test.ts` | 2 files |
| `unit/options-table.test.ts` | 4 files |
| `unit/options-types-gate.test.ts` | 0 files |
| `unit/outline-mesh.test.ts` | 6 files |
| `unit/outline-translate.test.ts` | 6 files |
| `unit/outline.test.ts` | 13 files |
| `unit/page-checker-io.test.ts` | 0 files |
| `unit/pdf3d-render.test.ts` | 2 files |
| `unit/pdf3d.test.ts` | 2 files |
| `unit/plot-control.test.ts` | 3 files |
| `unit/plot-corpus.test.ts` | 1 files |
| `unit/plot-date-axis.test.ts` | 4 files |
| `unit/plot-html.test.ts` | 3 files |
| `unit/plot-jcamp-corpus.test.ts` | 2 files |
| `unit/plot-jcamp-render.test.ts` | 5 files |
| `unit/plot-jcamp.test.ts` | 2 files |
| `unit/plot-pdf.test.ts` | 7 files |
| `unit/plot-reader.test.ts` | 2 files |
| `unit/plot-registry.test.ts` | 2 files |
| `unit/plot-svg.test.ts` | 2 files |
| `unit/plot-table-corpus.test.ts` | 3 files |
| `unit/plot-table-render.test.ts` | 4 files |
| `unit/plot-table.test.ts` | 4 files |
| `unit/plot-ticks.test.ts` | 2 files |
| `unit/plot-touchstone-corpus.test.ts` | 3 files |
| `unit/plot-touchstone-render.test.ts` | 5 files |
| `unit/plot-touchstone.test.ts` | 2 files |
| `unit/ply-schema.test.ts` | 13 files |
| `unit/process-group.test.ts` | 1 files |
| `unit/process-guard.test.ts` | 1 files |
| `unit/process-list.test.ts` | 0 files |
| `unit/profile-singleton.test.ts` | 1 files |
| `unit/raster-init.test.ts` | 0 files |
| `unit/raster-warnings.test.ts` | 2 files |
| `unit/raster.test.ts` | 1 files |
| `unit/reader-losses.test.ts` | 7 files |
| `unit/readme-config.test.ts` | 1 files |
| `unit/readme-mermaid.test.ts` | 0 files |
| `unit/reap-job.test.ts` | 4 files |
| `unit/remove-temp-folder.test.ts` | 0 files |
| `unit/render-all.test.ts` | 14 files |
| `unit/render-bom.test.ts` | 3 files |
| `unit/render-cleanup.test.ts` | 3 files |
| `unit/render-page-config.test.ts` | 2 files |
| `unit/render.test.ts` | 4 files |
| `unit/returned-error.test.ts` | 13 files |
| `unit/review-page.test.ts` | 0 files |
| `unit/sarif.test.ts` | 12 files |
| `unit/scxml-backends.test.ts` | 12 files |
| `unit/scxml-corpus.test.ts` | 3 files |
| `unit/scxml-dot.test.ts` | 4 files |
| `unit/scxml-model.test.ts` | 1 files |
| `unit/scxml-structure.test.ts` | 4 files |
| `unit/source-budget.test.ts` | 1 files |
| `unit/source-bytes.test.ts` | 2 files |
| `unit/stage-bounds.test.ts` | 5 files |
| `unit/stage-network.test.ts` | 5 files |
| `unit/structure-json.test.ts` | 12 files |
| `unit/structure-write.test.ts` | 9 files |
| `unit/svg-animation.test.ts` | 1 files |
| `unit/svg-compare.test.ts` | 0 files |
| `unit/svg-labels.test.ts` | 0 files |
| `unit/svg-output-safety.test.ts` | 12 files |
| `unit/svg-sanitize-html.test.ts` | 3 files |
| `unit/svg-sanitize.test.ts` | 2 files |
| `unit/svg-stage-png.test.ts` | 5 files |
| `unit/sysml-backends.test.ts` | 0 files |
| `unit/sysml-bdd-inherited.test.ts` | 1 files |
| `unit/sysml-corpus.test.ts` | 1 files |
| `unit/sysml-parse.test.ts` | 2 files |
| `unit/sysml-views.test.ts` | 3 files |
| `unit/teardown.test.ts` | 0 files |
| `unit/tex-bundle-download.test.ts` | 3 files |
| `unit/tex-bundle-service.test.ts` | 3 files |
| `unit/tex-bundle-wiring.test.ts` | 5 files |
| `unit/tex-bundles.test.ts` | 1 files |
| `unit/tex-core-preload.test.ts` | 6 files |
| `unit/tex-detect-scale.test.ts` | 14 files |
| `unit/tex-detect.test.ts` | 1 files |
| `unit/tex-dvi.test.ts` | 1 files |
| `unit/tex-folder.test.ts` | 0 files |
| `unit/tex-font-missing.test.ts` | 1 files |
| `unit/tex-fontmap.test.ts` | 1 files |
| `unit/tex-host-names.test.ts` | 2 files |
| `unit/tex-libraries.test.ts` | 2 files |
| `unit/tex-limits.test.ts` | 2 files |
| `unit/tex-preamble.test.ts` | 3 files |
| `unit/tex-render-budget.test.ts` | 0 files |
| `unit/tex-render-gate.test.ts` | 0 files |
| `unit/tex-run.test.ts` | 3 files |
| `unit/tex-specials.test.ts` | 1 files |
| `unit/tex-svg-sanitize.test.ts` | 1 files |
| `unit/tex-tfm.test.ts` | 1 files |
| `unit/tex-type1.test.ts` | 1 files |
| `unit/tex-vfs.test.ts` | 1 files |
| `unit/tex-wiring.test.ts` | 4 files |
| `unit/third-party-notices.test.ts` | 0 files |
| `unit/u3d-render.test.ts` | 2 files |
| `unit/u3d.test.ts` | 2 files |
| `unit/usd-corpus.test.ts` | 0 files |
| `unit/usd-source-render.test.ts` | 49 files |
| `unit/usda-mesh.test.ts` | 3 files |
| `unit/usda-parse.test.ts` | 2 files |
| `unit/usda-tokens.test.ts` | 2 files |
| `unit/usdc-render.test.ts` | 11 files |
| `unit/usdc.test.ts` | 4 files |
| `unit/usdz-read.test.ts` | 5 files |
| `unit/vcd-backends.test.ts` | 19 files |
| `unit/vcd-corpus.test.ts` | 4 files |
| `unit/vcd-reader.test.ts` | 3 files |
| `unit/vcd-sample.test.ts` | 4 files |
| `unit/version.test.ts` | 1 files |
| `unit/warning-cap.test.ts` | 6 files |
| `unit/warning-text.test.ts` | 3 files |
| `unit/wasm-kernels.test.ts` | 7 files |
| `unit/wavedrom-annotations.test.ts` | 2 files |
| `unit/wavedrom-backends.test.ts` | 17 files |
| `unit/wavedrom-corpus.test.ts` | 1 files |
| `unit/wavedrom-draw.test.ts` | 3 files |
| `unit/wavedrom-overlay.test.ts` | 3 files |
| `unit/wavedrom-reader.test.ts` | 2 files |
| `unit/worker-exec-argv.test.ts` | 3 files |
| `unit/worker-heap-flags.test.ts` | 1 files |
| `unit/worker-pool.test.ts` | 20 files |
| `unit/worker-reap.test.ts` | 4 files |
| `unit/worker-run.test.ts` | 4 files |
| `unit/worker-wasm-limit.test.ts` | 4 files |
| `unit/xml-take.test.ts` | 1 files |
| `unit/yaml-reader.test.ts` | 3 files |

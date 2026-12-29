<!-- repo-map:no-verification -->
<!-- GENERATED FILE -- do not edit by hand.
     Regenerate with `repo-tools map`. -->

# Unused Files and Exports Analysis

## Summary

- **Files with no in-repo importer**: 16
- **Dormant files**: 20
  - **Orphaned (reachable from nothing)**: 20
  - **Test-only (only a test reaches them)**: 0
- **Potentially unused exports**: 139
  - **Unreferenced anywhere**: 14
  - **Referenced in their own module**: 125
  - **Not classified**: 0

## Caveats

- A literal relative `import(...)` is a graph edge. A runtime call is a namespace use (`*`), so the exports of that file count as used. A type-position `import(...).Name` counts only `Name`, and `typeof import(...)` counts none. A dynamic import built from a variable or a template, and other runtime loads (e.g. `new Worker(path)`), are still invisible -- a file or export reached ONLY through one of those is reported as no-importer/unreferenced even though it may be live.
- `noImporterFiles` is NOT a deletion-candidate list. A file with zero in-repo importers is expected, not suspicious, for: a standalone script invoked directly (e.g. a smoketest run via `node script.mjs`, never `import`ed by anything), or a build/lint config file loaded by its own tool rather than by source code (e.g. `eslint.config.mjs`, read by eslint itself). Cross-check against package.json scripts / tool configs before treating any entry here as dead.
- Only NAMED exports are analysed (`FileNode.exports` carries named exports only) -- `export default` usage is not checked here.
- The split of exports into `referencedInModule` and `unreferencedAnywhere` is a TEXT-LEVEL heuristic. The analysis counts whole-identifier occurrences in the source of the defining file, minus the declaration site itself. The count is not an AST reference count. The analysis can over-count a name that also appears in a string literal or comment. When the source text cannot be read (no `RepoGraph.root_path`, or the file is missing), the export lands in `unclassifiedExports`. The analysis does not guess a bucket for it.
- `unreferencedAnywhereNotes`'s dynamic-import check (`_dynamic_import_referrers`) only sees `import(...)` calls with a LITERAL string specifier. A dynamic import built from a variable or template literal (e.g. `import(`./cmds/${name}.js`)`, a command-dispatcher pattern) is invisible to it -- 'found none' in a note means no LITERAL match was found, NOT that nothing imports the file.

## Dormant files: orphaned

Source files that no root and no test reaches. Verify each one before you delete it.

- `assembly/index.ts`
- `trials/t1-graph/compare-layout.mjs`
- `trials/t1-graph/make-sources.mjs`
- `trials/t1-graph/measure.mjs`
- `trials/t2-mesh/measure.mjs`
- `trials/t3-tex/shim/index.cjs`
- `trials/t4-browser/assets/pinned.js`
- `trials/t4-browser/measure.mjs`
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

## Dormant files: test-only

Source files that only a test reaches. They ship nothing, but a test uses them.

_None._

## Files with no in-repo importer

No file of this repository imports these files. Do not use the list as a deletion list.

- `assembly/index.ts`
- `src/mesh/occt-import-js.d.ts`
- `trials/t1-graph/compare-layout.mjs`
- `trials/t1-graph/make-sources.mjs`
- `trials/t1-graph/measure.mjs`
- `trials/t2-mesh/measure.mjs`
- `trials/t3-tex/shim/index.cjs`
- `trials/t4-browser/assets/pinned.js`
- `trials/t4-browser/measure.mjs`
- `trials/t7-universal-fit/gen-cad.ts`
- `trials/t7-universal-fit/gen-opts.ts`
- `trials/t7-universal-fit/gen.ts`
- `trials/t7-universal-fit/keys.ts`
- `trials/t7-universal-fit/sanity.ts`
- `trials/t7-universal-fit/stats.ts`
- `trials/t7-universal-fit/v.ts`

## Exports unreferenced anywhere

No other file imports these names, and their own module does not use them.

- `assembly/index.ts`: `encodeStlFacets`, `ensureScratch`, `getScratchBase`, `meshBoundsAndFinite`, `stretchGreyPixels`
- `src/check/backend.ts`: `check`
- `src/dicom/backend.ts`: `render`
- `src/interchange/backend.ts`: `render`
- `src/ipynb/backend-html.ts`: `render`
- `src/markdown/backend-html.ts`: `render`
- `src/mesh/backend-las.ts`: `render`
- `src/mesh/backend-ply.ts`: `render`
- `src/modelica/backend-json.ts`: `render`
- `src/tex/backend-pdf.ts`: `render`

### Notes

- `assembly/index.ts` `encodeStlFacets`: Checked for a dynamic import() call with a LITERAL string specifier resolving to 'assembly/index.ts' across the whole repo and found none. This scan can only see import() calls with a literal string specifier -- a dynamic import built from a variable or template literal (e.g. import(`./cmds/${name}.js`)) is invisible to it, so 'found none' means no LITERAL match was found, NOT that nothing imports this. 'encodeStlFacets' may still be consumed via such a call. Also verify against consumption this scan cannot see at all (docs examples, published API surface, a runtime-built path/`new Worker(...)`) before deleting.
- `assembly/index.ts` `ensureScratch`: Checked for a dynamic import() call with a LITERAL string specifier resolving to 'assembly/index.ts' across the whole repo and found none. This scan can only see import() calls with a literal string specifier -- a dynamic import built from a variable or template literal (e.g. import(`./cmds/${name}.js`)) is invisible to it, so 'found none' means no LITERAL match was found, NOT that nothing imports this. 'ensureScratch' may still be consumed via such a call. Also verify against consumption this scan cannot see at all (docs examples, published API surface, a runtime-built path/`new Worker(...)`) before deleting.
- `assembly/index.ts` `getScratchBase`: Checked for a dynamic import() call with a LITERAL string specifier resolving to 'assembly/index.ts' across the whole repo and found none. This scan can only see import() calls with a literal string specifier -- a dynamic import built from a variable or template literal (e.g. import(`./cmds/${name}.js`)) is invisible to it, so 'found none' means no LITERAL match was found, NOT that nothing imports this. 'getScratchBase' may still be consumed via such a call. Also verify against consumption this scan cannot see at all (docs examples, published API surface, a runtime-built path/`new Worker(...)`) before deleting.
- `assembly/index.ts` `meshBoundsAndFinite`: Checked for a dynamic import() call with a LITERAL string specifier resolving to 'assembly/index.ts' across the whole repo and found none. This scan can only see import() calls with a literal string specifier -- a dynamic import built from a variable or template literal (e.g. import(`./cmds/${name}.js`)) is invisible to it, so 'found none' means no LITERAL match was found, NOT that nothing imports this. 'meshBoundsAndFinite' may still be consumed via such a call. Also verify against consumption this scan cannot see at all (docs examples, published API surface, a runtime-built path/`new Worker(...)`) before deleting.
- `assembly/index.ts` `stretchGreyPixels`: Checked for a dynamic import() call with a LITERAL string specifier resolving to 'assembly/index.ts' across the whole repo and found none. This scan can only see import() calls with a literal string specifier -- a dynamic import built from a variable or template literal (e.g. import(`./cmds/${name}.js`)) is invisible to it, so 'found none' means no LITERAL match was found, NOT that nothing imports this. 'stretchGreyPixels' may still be consumed via such a call. Also verify against consumption this scan cannot see at all (docs examples, published API surface, a runtime-built path/`new Worker(...)`) before deleting.
- `src/check/backend.ts` `check`: Checked for a dynamic import() call with a LITERAL string specifier resolving to 'src/check/backend.ts' across the whole repo and found none. This scan can only see import() calls with a literal string specifier -- a dynamic import built from a variable or template literal (e.g. import(`./cmds/${name}.js`)) is invisible to it, so 'found none' means no LITERAL match was found, NOT that nothing imports this. 'check' may still be consumed via such a call. Also verify against consumption this scan cannot see at all (docs examples, published API surface, a runtime-built path/`new Worker(...)`) before deleting.
- `src/dicom/backend.ts` `render`: Checked for a dynamic import() call with a LITERAL string specifier resolving to 'src/dicom/backend.ts' across the whole repo and found none. This scan can only see import() calls with a literal string specifier -- a dynamic import built from a variable or template literal (e.g. import(`./cmds/${name}.js`)) is invisible to it, so 'found none' means no LITERAL match was found, NOT that nothing imports this. 'render' may still be consumed via such a call. Also verify against consumption this scan cannot see at all (docs examples, published API surface, a runtime-built path/`new Worker(...)`) before deleting.
- `src/interchange/backend.ts` `render`: Checked for a dynamic import() call with a LITERAL string specifier resolving to 'src/interchange/backend.ts' across the whole repo and found none. This scan can only see import() calls with a literal string specifier -- a dynamic import built from a variable or template literal (e.g. import(`./cmds/${name}.js`)) is invisible to it, so 'found none' means no LITERAL match was found, NOT that nothing imports this. 'render' may still be consumed via such a call. Also verify against consumption this scan cannot see at all (docs examples, published API surface, a runtime-built path/`new Worker(...)`) before deleting.
- `src/ipynb/backend-html.ts` `render`: Checked for a dynamic import() call with a LITERAL string specifier resolving to 'src/ipynb/backend-html.ts' across the whole repo and found none. This scan can only see import() calls with a literal string specifier -- a dynamic import built from a variable or template literal (e.g. import(`./cmds/${name}.js`)) is invisible to it, so 'found none' means no LITERAL match was found, NOT that nothing imports this. 'render' may still be consumed via such a call. Also verify against consumption this scan cannot see at all (docs examples, published API surface, a runtime-built path/`new Worker(...)`) before deleting.
- `src/markdown/backend-html.ts` `render`: Checked for a dynamic import() call with a LITERAL string specifier resolving to 'src/markdown/backend-html.ts' across the whole repo and found none. This scan can only see import() calls with a literal string specifier -- a dynamic import built from a variable or template literal (e.g. import(`./cmds/${name}.js`)) is invisible to it, so 'found none' means no LITERAL match was found, NOT that nothing imports this. 'render' may still be consumed via such a call. Also verify against consumption this scan cannot see at all (docs examples, published API surface, a runtime-built path/`new Worker(...)`) before deleting.
- `src/mesh/backend-las.ts` `render`: Checked for a dynamic import() call with a LITERAL string specifier resolving to 'src/mesh/backend-las.ts' across the whole repo and found none. This scan can only see import() calls with a literal string specifier -- a dynamic import built from a variable or template literal (e.g. import(`./cmds/${name}.js`)) is invisible to it, so 'found none' means no LITERAL match was found, NOT that nothing imports this. 'render' may still be consumed via such a call. Also verify against consumption this scan cannot see at all (docs examples, published API surface, a runtime-built path/`new Worker(...)`) before deleting.
- `src/mesh/backend-ply.ts` `render`: Checked for a dynamic import() call with a LITERAL string specifier resolving to 'src/mesh/backend-ply.ts' across the whole repo and found none. This scan can only see import() calls with a literal string specifier -- a dynamic import built from a variable or template literal (e.g. import(`./cmds/${name}.js`)) is invisible to it, so 'found none' means no LITERAL match was found, NOT that nothing imports this. 'render' may still be consumed via such a call. Also verify against consumption this scan cannot see at all (docs examples, published API surface, a runtime-built path/`new Worker(...)`) before deleting.
- `src/modelica/backend-json.ts` `render`: Checked for a dynamic import() call with a LITERAL string specifier resolving to 'src/modelica/backend-json.ts' across the whole repo and found none. This scan can only see import() calls with a literal string specifier -- a dynamic import built from a variable or template literal (e.g. import(`./cmds/${name}.js`)) is invisible to it, so 'found none' means no LITERAL match was found, NOT that nothing imports this. 'render' may still be consumed via such a call. Also verify against consumption this scan cannot see at all (docs examples, published API surface, a runtime-built path/`new Worker(...)`) before deleting.
- `src/tex/backend-pdf.ts` `render`: Checked for a dynamic import() call with a LITERAL string specifier resolving to 'src/tex/backend-pdf.ts' across the whole repo and found none. This scan can only see import() calls with a literal string specifier -- a dynamic import built from a variable or template literal (e.g. import(`./cmds/${name}.js`)) is invisible to it, so 'found none' means no LITERAL match was found, NOT that nothing imports this. 'render' may still be consumed via such a call. Also verify against consumption this scan cannot see at all (docs examples, published API surface, a runtime-built path/`new Worker(...)`) before deleting.

## Exports referenced in their own module

No other file imports these names, but their own module uses them.

- `src/bpmn/backend-pdf.ts`: `render`
- `src/bpmn/backend-png.ts`: `render`
- `src/bpmn/di.ts`: `DC_NAMESPACE`, `DI_NAMESPACE`, `DiagramInput`
- `src/browser/element.ts`: `ElementCheck`, `ElementClip`
- `src/browser/input.ts`: `ImageOptions`, `PngOptions`
- `src/browser/page.ts`: `scriptData`
- `src/browser/processes.ts`: `ProcStat`
- `src/cdf/compression.ts`: `MAX_EXPANDED_BYTES`
- `src/chem/draw.ts`: `ChemCanvas`
- `src/chem/sdf-draw.ts`: `SdfGridCell`
- `src/cmmn/backend-pdf.ts`: `render`
- `src/cmmn/backend-png.ts`: `render`
- `src/dmn/backend-pdf.ts`: `render`
- `src/dmn/backend-png.ts`: `render`
- `src/dxf/backend-png.ts`: `render`
- `src/errors.ts`: `RenderErrorPosition`
- `src/fits/content.ts`: `FitsContent`
- `src/geojson/backend-png.ts`: `render`
- `src/geojson/collect.ts`: `MapCounts`
- `src/graph/dot-nesting.ts`: `DOT_MAX_NESTING`, `DOT_MAX_RECORD_NESTING`, `MODEL_DOT_MAX_NESTING`
- `src/hdf5/storage.ts`: `Budget`
- `src/html/address.ts`: `BlockedRange`
- `src/html/convert.ts`: `Asset`, `ConvertOptions`, `ConvertResult`
- `src/html/fetch-image.ts`: `ImageFetcherOptions`
- `src/html/md.ts`: `PageOptions`, `PageResult`
- `src/interchange/basic.ts`: `render`
- `src/ipynb/image.ts`: `DecodedBase64`
- `src/ipynb/markdown.ts`: `NotebookMarkdown`
- `src/ipynb/plan.ts`: `NOT_SHOWN`, `NotebookPlan`, `TextRole`, `WarningList`
- `src/markdown/blocks.ts`: `DIAGRAM_LANGUAGES`, `DiagramSvg`
- `src/markdown/document.ts`: `DocumentBody`
- `src/markdown/inline.ts`: `LINK_WARNING`
- `src/markdown/reader.ts`: `Alignment`, `ListItem`
- `src/mdz/backend-write.ts`: `render`
- `src/mdz/backend.ts`: `render`
- `src/mermaid/backend-pdf.ts`: `render`
- `src/mermaid/backend-png.ts`: `render`
- `src/mesh/drawing.ts`: `DrawingLayout`, `SCALES`
- `src/mesh/edges.ts`: `EDGE_PIECES`, `FEATURE_ANGLE`, `FeatureEdge`, `View`
- `src/mesh/part-frame.ts`: `PartAxes`
- `src/mesh/pdf3d.ts`: `SceneBounds`
- `src/mesh/stl.ts`: `stlFacetCount`
- `src/mesh/threemf-model.ts`: `THREEMF_CORE_NAMESPACE`
- `src/mesh/threemf.ts`: `escapeAttribute`
- `src/mesh/unzip.ts`: `ZipDirectoryEntry`
- `src/mesh/usda-parse.ts`: `MAX_USDA_OPS`, `UsdaArray`, `UsdaOp`, `UsdaOpOrder`, `UsdaPrimType`
- `src/mesh/usda-tokens.ts`: `UsdaTokenKind`
- `src/mesh/viewer.ts`: `ViewerOptions`
- `src/mesh/wall-clearance.ts`: `CurvedNotchProfiles`
- `src/mesh/zip.ts`: `ZipEntry`
- `src/model/container.ts`: `ChunkUse`
- `src/model/index.ts`: `ModelFile`
- `src/modelica/backend-pdf.ts`: `render`
- `src/modelica/backend-png.ts`: `render`
- `src/molecule/bonds.ts`: `MIN_CELL`
- `src/molecule/build.ts`: `BALL_BOND_RADIUS`, `BALL_FACTOR`, `CELL_COLOR`, `CELL_EDGE_RADIUS`, `STICK_RADIUS`
- `src/molecule/elements.ts`: `DEFAULT_COLOR`, `DEFAULT_COVALENT`, `DEFAULT_DISPLAY`
- `src/molecule/model.ts`: `LineReader`
- `src/molecule/read-pdb.ts`: `MAX_EXPLICIT_BONDS_PER_ATOM`
- `src/network/backend-pdf.ts`: `render`
- `src/network/backend-png.ts`: `render`
- `src/network/model.ts`: `AttributeDeclaration`, `NetworkBuilder`
- `src/newick/backend-png.ts`: `render`
- `src/options.ts`: `DXF_LAYERS_MAX`, `TABLE_TITLE_MAX`
- `src/pairs.ts`: `RouteSpec`
- `src/plot/control.ts`: `FrequencyOptions`, `RootLocusOptions`, `TimeOptions`
- `src/plot/ticks.ts`: `DateTick`, `LogTick`
- `src/raster/index.ts`: `SvgToPngOptions`
- `src/raster/warnings.ts`: `CoverageTest`
- `src/scxml/backend-pdf.ts`: `render`
- `src/scxml/backend-png.ts`: `render`
- `src/structure/types.ts`: `PlotRecord`
- `src/structure/write.ts`: `StructureOutput`
- `src/sysml/backend-pdf.ts`: `render`
- `src/tex/fontmap.ts`: `MapEntry`
- `src/tex/stage.ts`: `LoadedCore`
- `src/vcd/backend-png.ts`: `render`
- `src/wavedrom/backend-png.ts`: `render`
- `src/wavedrom/overlay.ts`: `Point`
- `src/worker/heap-flags.ts`: `StartedWorker`
- `src/worker/thrown.ts`: `MAX_THROWN_TEXT`
- `trials/t7-universal-fit/core.ts`: `CheckResult`, `DOC_FIELDS`, `DTYPES`, `KindDef`, `Loss`, `NODE_FIELDS`, `OpaqueField`, `Point`, `Position`, `Scalar`, `VType`

## Exports not classified

The analysis could not read the source of these names.

_None._

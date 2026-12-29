<!-- repo-map:no-verification -->
<!-- GENERATED FILE -- do not edit by hand.
     Regenerate with `repo-tools map`. -->

# Duplicate Symbols

A name is listed here when two or more distinct files across the monorepo define it. A file that only re-exports the name does not count. Each name carries one tag (see `DupEntryTag`), so the actionable subset is clear:

- `TRUE_DUPLICATE`: a real merge target.
- `DISPATCH_VARIANT`: two or more `mathTyped(...)` registrations of the same public name. The registrations are distinct dispatch surfaces, not copy-paste bodies.
- `ALIAS_DELEGATION`: a `const X = importedY` forward. The entry is excluded once fewer than two real bodies remain.
- `ALLOWLISTED`: the name matches `duplicate-allowlist.json`. Examples are hot-path `is*` guards, mirrors in another language and per-package `VERSION` strings.

> **Note:** This report groups names by OWN definition, not by call graph, then classifies each flagged name (see DupEntryTag): TRUE_DUPLICATE (the actionable merge targets), DISPATCH_VARIANT (>=2 mathTyped(...) registrations of the same public name — distinct dispatch surfaces, not copy-paste bodies), ALIAS_DELEGATION (a const-alias forward to an imported symbol, not an independent body — excluded once fewer than 2 real bodies remain), and ALLOWLISTED (matches duplicate-allowlist.json: for example hot-path is* guards, mirrors in another language, per-package VERSION strings). NOT detected: same-file typed-dispatch overload polymorphism for different argument shapes within one registration — a human still triages TRUE_DUPLICATE entries using the defining files + public flags before merging anything.

## Summary — runtime (function/constant/class)

| Category | Count |
| --- | --: |
| **TRUE_DUPLICATE** (actionable) | 14 |
| DISPATCH_VARIANT | 0 |
| ALIAS_DELEGATION | 0 |
| ALLOWLISTED | 0 |
| _Total flagged names_ | 14 |

## Summary — types (interface/type/enum)

| Category | Count |
| --- | --: |
| **TRUE_DUPLICATE** (actionable) | 9 |
| DISPATCH_VARIANT | 0 |
| ALIAS_DELEGATION | 0 |
| ALLOWLISTED | 0 |
| _Total flagged names_ | 9 |

## Runtime duplicates

### TRUE_DUPLICATE — actionable merge targets

| Name | Category | Defining files (package, public?, sub-tag) | Canonical hint |
| --- | --- | --- | --- |
| `render` | function | `src/bpmn/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/bpmn/backend-png.ts` (unknown, public, PLAIN)<br>`src/bpmn/backend-svg.ts` (unknown, public, PLAIN)<br>`src/browser/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/browser/backend-png.ts` (unknown, public, PLAIN)<br>`src/browser/backend-svg-image.ts` (unknown, public, PLAIN)<br>`src/cdf/backend-json.ts` (unknown, public, PLAIN)<br>`src/chem/backend-json.ts` (unknown, public, PLAIN)<br>`src/chem/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/chem/backend-png.ts` (unknown, public, PLAIN)<br>`src/chem/backend-svg.ts` (unknown, public, PLAIN)<br>`src/cmmn/backend-json.ts` (unknown, public, PLAIN)<br>`src/cmmn/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/cmmn/backend-png.ts` (unknown, public, PLAIN)<br>`src/cmmn/backend-svg.ts` (unknown, public, PLAIN)<br>`src/dicom/backend.ts` (unknown, public, PLAIN)<br>`src/dmn/backend-json.ts` (unknown, public, PLAIN)<br>`src/dmn/backend-md.ts` (unknown, public, PLAIN)<br>`src/dmn/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/dmn/backend-png.ts` (unknown, public, PLAIN)<br>`src/dmn/backend-svg.ts` (unknown, public, PLAIN)<br>`src/dxf/backend-json.ts` (unknown, public, PLAIN)<br>`src/dxf/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/dxf/backend-png.ts` (unknown, public, PLAIN)<br>`src/dxf/backend-svg.ts` (unknown, public, PLAIN)<br>`src/fits/backend-image.ts` (unknown, public, PLAIN)<br>`src/fits/backend-json.ts` (unknown, public, PLAIN)<br>`src/fits/backend-plot.ts` (unknown, public, PLAIN)<br>`src/fits/backend-png.ts` (unknown, public, PLAIN)<br>`src/geojson/backend-json.ts` (unknown, public, PLAIN)<br>`src/geojson/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/geojson/backend-png.ts` (unknown, public, PLAIN)<br>`src/geojson/backend-svg.ts` (unknown, public, PLAIN)<br>`src/graph/backend-json.ts` (unknown, public, PLAIN)<br>`src/graph/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/graph/backend-png.ts` (unknown, public, PLAIN)<br>`src/graph/backend-svg.ts` (unknown, public, PLAIN)<br>`src/hdf5/backend.ts` (unknown, public, PLAIN)<br>`src/html/backend-md.ts` (unknown, public, PLAIN)<br>`src/index.ts` (unknown, public, PLAIN)<br>`src/interchange/backend.ts` (unknown, public, PLAIN)<br>`src/interchange/basic.ts` (unknown, public, PLAIN)<br>`src/ipynb/backend-html.ts` (unknown, public, PLAIN)<br>`src/ipynb/backend-md.ts` (unknown, public, PLAIN)<br>`src/ipynb/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/markdown/backend-html.ts` (unknown, public, PLAIN)<br>`src/markdown/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/math/backend-mathml-pdf.ts` (unknown, public, PLAIN)<br>`src/math/backend-mathml-png.ts` (unknown, public, PLAIN)<br>`src/math/backend-mathml-svg.ts` (unknown, public, PLAIN)<br>`src/math/backend-mathml.ts` (unknown, public, PLAIN)<br>`src/math/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/math/backend-png.ts` (unknown, public, PLAIN)<br>`src/math/backend-svg.ts` (unknown, public, PLAIN)<br>`src/mdz/backend-write.ts` (unknown, public, PLAIN)<br>`src/mdz/backend.ts` (unknown, public, PLAIN)<br>`src/mermaid/backend-json.ts` (unknown, public, PLAIN)<br>`src/mermaid/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/mermaid/backend-png.ts` (unknown, public, PLAIN)<br>`src/mermaid/backend-svg.ts` (unknown, public, PLAIN)<br>`src/mesh/backend-3mf.ts` (unknown, public, PLAIN)<br>`src/mesh/backend-dfm.ts` (unknown, public, PLAIN)<br>`src/mesh/backend-dxf.ts` (unknown, public, PLAIN)<br>`src/mesh/backend-glb.ts` (unknown, public, PLAIN)<br>`src/mesh/backend-html.ts` (unknown, public, PLAIN)<br>`src/mesh/backend-json.ts` (unknown, public, PLAIN)<br>`src/mesh/backend-las.ts` (unknown, public, PLAIN)<br>`src/mesh/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/mesh/backend-pdf3d.ts` (unknown, public, PLAIN)<br>`src/mesh/backend-ply.ts` (unknown, public, PLAIN)<br>`src/mesh/backend-png.ts` (unknown, public, PLAIN)<br>`src/mesh/backend-prc.ts` (unknown, public, PLAIN)<br>`src/mesh/backend-stl.ts` (unknown, public, PLAIN)<br>`src/mesh/backend-svg.ts` (unknown, public, PLAIN)<br>`src/mesh/backend-u3d.ts` (unknown, public, PLAIN)<br>`src/mesh/backend-usda.ts` (unknown, public, PLAIN)<br>`src/mesh/backend-usdz.ts` (unknown, public, PLAIN)<br>`src/modelica/backend-json.ts` (unknown, public, PLAIN)<br>`src/modelica/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/modelica/backend-png.ts` (unknown, public, PLAIN)<br>`src/modelica/backend-svg.ts` (unknown, public, PLAIN)<br>`src/molecule/backend-json.ts` (unknown, public, PLAIN)<br>`src/netcdf/backend.ts` (unknown, public, PLAIN)<br>`src/network/backend-json.ts` (unknown, public, PLAIN)<br>`src/network/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/network/backend-png.ts` (unknown, public, PLAIN)<br>`src/network/backend-svg.ts` (unknown, public, PLAIN)<br>`src/newick/backend-json.ts` (unknown, public, PLAIN)<br>`src/newick/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/newick/backend-png.ts` (unknown, public, PLAIN)<br>`src/newick/backend-svg.ts` (unknown, public, PLAIN)<br>`src/outline/backend.ts` (unknown, public, PLAIN)<br>`src/plot/backend-html.ts` (unknown, public, PLAIN)<br>`src/plot/backend-json.ts` (unknown, public, PLAIN)<br>`src/plot/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/plot/backend-png.ts` (unknown, public, PLAIN)<br>`src/plot/backend-svg.ts` (unknown, public, PLAIN)<br>`src/scxml/backend-json.ts` (unknown, public, PLAIN)<br>`src/scxml/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/scxml/backend-png.ts` (unknown, public, PLAIN)<br>`src/scxml/backend-svg.ts` (unknown, public, PLAIN)<br>`src/sysml/backend-json.ts` (unknown, public, PLAIN)<br>`src/sysml/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/sysml/backend-png.ts` (unknown, public, PLAIN)<br>`src/sysml/backend-svg.ts` (unknown, public, PLAIN)<br>`src/tex/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/tex/backend-png.ts` (unknown, public, PLAIN)<br>`src/tex/backend-svg.ts` (unknown, public, PLAIN)<br>`src/vcd/backend-json.ts` (unknown, public, PLAIN)<br>`src/vcd/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/vcd/backend-png.ts` (unknown, public, PLAIN)<br>`src/vcd/backend-svg.ts` (unknown, public, PLAIN)<br>`src/wavedrom/backend-pdf.ts` (unknown, public, PLAIN)<br>`src/wavedrom/backend-png.ts` (unknown, public, PLAIN)<br>`src/wavedrom/backend-svg.ts` (unknown, public, PLAIN) | **AMBIGUOUS** |
| `check` | function | `src/check/backend.ts` (unknown, public, PLAIN)<br>`src/index.ts` (unknown, public, PLAIN)<br>`src/interchange/binary-check.ts` (unknown, public, PLAIN) | **AMBIGUOUS** |
| `unsupported` | function | `src/hdf5/objects.ts` (unknown, public, PLAIN)<br>`src/mesh/usdc-tables.ts` (unknown, public, PLAIN)<br>`src/model/fields.ts` (unknown, public, PLAIN) | **AMBIGUOUS** |
| `MAX_SIDE` | constant | `src/browser/input.ts` (unknown, public, PLAIN)<br>`src/fits/image.ts` (unknown, public, PLAIN) | **AMBIGUOUS** |
| `MAX_TEXT_CHARS` | constant | `src/molecule/model.ts` (unknown, public, PLAIN)<br>`src/wavedrom/reader.ts` (unknown, public, PLAIN) | **AMBIGUOUS** |
| `count` | function | `src/model/fields.ts` (unknown, public, PLAIN)<br>`src/scan-work.ts` (unknown, public, PLAIN) | **AMBIGUOUS** |
| `crc32` | function | `src/fits/png.ts` (unknown, public, PLAIN)<br>`src/mesh/zip.ts` (unknown, public, PLAIN) | **AMBIGUOUS** |
| `encodeStlFacets` | function | `assembly/index.ts` (unknown, internal, PLAIN)<br>`src/wasm/kernels.ts` (unknown, public, PLAIN) | `src/wasm/kernels.ts` |
| `invalid` | function | `src/mesh/usdc-tables.ts` (unknown, public, PLAIN)<br>`src/model/fields.ts` (unknown, public, PLAIN) | **AMBIGUOUS** |
| `loadConfig` | function | `src/config.ts` (unknown, public, PLAIN)<br>`src/index.ts` (unknown, public, PLAIN) | **AMBIGUOUS** |
| `meshBoundsAndFinite` | function | `assembly/index.ts` (unknown, internal, PLAIN)<br>`src/wasm/kernels.ts` (unknown, public, PLAIN) | `src/wasm/kernels.ts` |
| `nodeLabel` | function | `src/network/labels.ts` (unknown, public, PLAIN)<br>`src/wavedrom/overlay.ts` (unknown, public, PLAIN) | **AMBIGUOUS** |
| `stretchGreyPixels` | function | `assembly/index.ts` (unknown, internal, PLAIN)<br>`src/wasm/kernels.ts` (unknown, public, PLAIN) | `src/wasm/kernels.ts` |
| `tokenize` | function | `src/modelica/tokens.ts` (unknown, public, PLAIN)<br>`src/sysml/tokens.ts` (unknown, public, PLAIN) | **AMBIGUOUS** |

### DISPATCH_VARIANT — distinct public typed-dispatch surfaces

_None._

### ALIAS_DELEGATION — const-alias forwards (not independent bodies)

_None._

### ALLOWLISTED — accepted layering (see duplicate-allowlist.json)

_None._

## Type duplicates (lower priority)

### TRUE_DUPLICATE

| Name | Category | Defining files (package, public?, sub-tag) | Canonical hint |
| --- | --- | --- | --- |
| `Box` | interface | `src/dxf/draw.ts` (unknown, public, PLAIN)<br>`src/mesh/section-index.ts` (unknown, public, PLAIN) | **AMBIGUOUS** |
| `CheckResult` | interface | `src/types.ts` (unknown, public, PLAIN)<br>`trials/t7-universal-fit/core.ts` (unknown, internal, PLAIN) | `src/types.ts` |
| `End` | interface | `src/sysml/parse.ts` (unknown, public, PLAIN)<br>`trials/t7-universal-fit/core.ts` (unknown, internal, PLAIN) | `src/sysml/parse.ts` |
| `Part` | interface+type | `src/ipynb/plan.ts` (unknown, public, PLAIN)<br>`src/model/manifest.ts` (unknown, public, PLAIN) | **AMBIGUOUS** |
| `Placement` | interface | `src/model/expand.ts` (unknown, public, PLAIN)<br>`src/modelica/annotation.ts` (unknown, public, PLAIN) | **AMBIGUOUS** |
| `Point` | interface+type | `src/wavedrom/overlay.ts` (unknown, public, PLAIN)<br>`trials/t7-universal-fit/core.ts` (unknown, internal, PLAIN) | `src/wavedrom/overlay.ts` |
| `SolidNode` | interface+type | `src/mesh/cad-document.ts` (unknown, public, PLAIN)<br>`src/structure/types.ts` (unknown, public, PLAIN) | **AMBIGUOUS** |
| `Token` | interface | `src/modelica/tokens.ts` (unknown, public, PLAIN)<br>`src/sysml/tokens.ts` (unknown, public, PLAIN) | **AMBIGUOUS** |
| `TokenKind` | type | `src/modelica/tokens.ts` (unknown, public, PLAIN)<br>`src/sysml/tokens.ts` (unknown, public, PLAIN) | **AMBIGUOUS** |

### DISPATCH_VARIANT

_None._

### ALIAS_DELEGATION

_None._

### ALLOWLISTED

_None._

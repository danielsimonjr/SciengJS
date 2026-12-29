<!-- repo-map:no-verification -->
<!-- GENERATED FILE -- do not edit by hand.
     Regenerate with `repo-tools map`. -->

# @danielsimonjr/sciengjs - Dependency Graph

**Version**: 1.5.0

This document provides a comprehensive dependency graph of all files, components, imports, functions, and variables in the codebase.

---

## Table of Contents

1. [Overview](#overview)
2. [Assembly Dependencies](#assembly-dependencies)
3. [Root Dependencies](#root-dependencies)
4. [Bpmn Dependencies](#bpmn-dependencies)
5. [Browser Dependencies](#browser-dependencies)
6. [Cdf Dependencies](#cdf-dependencies)
7. [Check Dependencies](#check-dependencies)
8. [Chem Dependencies](#chem-dependencies)
9. [Cmmn Dependencies](#cmmn-dependencies)
10. [Dataset Dependencies](#dataset-dependencies)
11. [Dicom Dependencies](#dicom-dependencies)
12. [Dmn Dependencies](#dmn-dependencies)
13. [Dxf Dependencies](#dxf-dependencies)
14. [Fits Dependencies](#fits-dependencies)
15. [Geojson Dependencies](#geojson-dependencies)
16. [Graph Dependencies](#graph-dependencies)
17. [Hdf5 Dependencies](#hdf5-dependencies)
18. [Html Dependencies](#html-dependencies)
19. [Entry Dependencies](#entry-dependencies)
20. [Interchange Dependencies](#interchange-dependencies)
21. [Ipynb Dependencies](#ipynb-dependencies)
22. [Lean Dependencies](#lean-dependencies)
23. [Markdown Dependencies](#markdown-dependencies)
24. [Math Dependencies](#math-dependencies)
25. [Mdz Dependencies](#mdz-dependencies)
26. [Mermaid Dependencies](#mermaid-dependencies)
27. [Mesh Dependencies](#mesh-dependencies)
28. [Model Dependencies](#model-dependencies)
29. [Modelica Dependencies](#modelica-dependencies)
30. [Molecule Dependencies](#molecule-dependencies)
31. [Netcdf Dependencies](#netcdf-dependencies)
32. [Network Dependencies](#network-dependencies)
33. [Newick Dependencies](#newick-dependencies)
34. [Outline Dependencies](#outline-dependencies)
35. [Plot Dependencies](#plot-dependencies)
36. [Raster Dependencies](#raster-dependencies)
37. [Scxml Dependencies](#scxml-dependencies)
38. [Structure Dependencies](#structure-dependencies)
39. [Svg Dependencies](#svg-dependencies)
40. [Sysml Dependencies](#sysml-dependencies)
41. [Tex Dependencies](#tex-dependencies)
42. [Vcd Dependencies](#vcd-dependencies)
43. [Wasm Dependencies](#wasm-dependencies)
44. [Wavedrom Dependencies](#wavedrom-dependencies)
45. [Worker Dependencies](#worker-dependencies)
46. [Xml Dependencies](#xml-dependencies)
47. [Yaml Dependencies](#yaml-dependencies)
48. [Trials/t1 graph Dependencies](#trials-t1-graph-dependencies)
49. [Trials/t2 mesh Dependencies](#trials-t2-mesh-dependencies)
50. [Trials/t3 tex Dependencies](#trials-t3-tex-dependencies)
51. [Trials/t4 browser Dependencies](#trials-t4-browser-dependencies)
52. [Trials/t7 universal fit Dependencies](#trials-t7-universal-fit-dependencies)
53. [Dependency Matrix](#dependency-matrix)
54. [Circular Dependency Analysis](#circular-dependency-analysis)
55. [Visual Dependency Graph](#visual-dependency-graph)
56. [Summary Statistics](#summary-statistics)

---

<a id="overview"></a>
## Overview

The codebase is organized into the following modules:

- **assembly**: 1 file
- **root**: 18 files
- **bpmn**: 9 files
- **browser**: 16 files
- **cdf**: 11 files
- **check**: 2 files
- **chem**: 9 files
- **cmmn**: 10 files
- **dataset**: 1 file
- **dicom**: 2 files
- **dmn**: 12 files
- **dxf**: 12 files
- **fits**: 18 files
- **geojson**: 13 files
- **graph**: 10 files
- **hdf5**: 4 files
- **html**: 7 files
- **entry**: 1 file
- **interchange**: 13 files
- **ipynb**: 9 files
- **lean**: 3 files
- **markdown**: 7 files
- **math**: 20 files
- **mdz**: 8 files
- **mermaid**: 15 files
- **mesh**: 64 files
- **model**: 14 files
- **modelica**: 12 files
- **molecule**: 13 files
- **netcdf**: 2 files
- **network**: 13 files
- **newick**: 8 files
- **outline**: 6 files
- **plot**: 14 files
- **raster**: 2 files
- **scxml**: 9 files
- **structure**: 3 files
- **svg**: 1 file
- **sysml**: 10 files
- **tex**: 18 files
- **vcd**: 9 files
- **wasm**: 3 files
- **wavedrom**: 9 files
- **worker**: 8 files
- **xml**: 2 files
- **yaml**: 3 files
- **trials/t1-graph**: 3 files
- **trials/t2-mesh**: 1 file
- **trials/t3-tex**: 1 file
- **trials/t4-browser**: 2 files
- **trials/t7-universal-fit**: 12 files

---

<a id="assembly-dependencies"></a>

## Assembly Dependencies

### `assembly/index.ts` - Ensures the linear-memory scratch region has at least `byteLength` bytes available,

**Exports:**
- Functions: `getScratchBase`, `ensureScratch`, `encodeStlFacets`, `meshBoundsAndFinite`, `stretchGreyPixels`

---

<a id="root-dependencies"></a>

## Root Dependencies

### `src/assets.ts` - assets module

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `fs` | `readFileSync` |
| `url` | `fileURLToPath` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./errors.ts` | `RenderError` | Import |

**Exports:**
- Functions: `checkAssetsUrl`, `assetFile`, `bundledFontPathIn`, `readAsset`
- Constants: `BUNDLED_FONT_FILE`, `RESVG_WASM_FILE`

---

### `src/batch.ts` - Runs one task for each item, with not more than `limit` tasks at one time. A new task starts when one task ends.

**Exports:**
- Functions: `runBounded`

---

### `src/config.ts` - The longest wait to remove the profile folder of one browser, in milliseconds. A browser that was killed can hold a

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `os` | `homedir` |
| `fs` | `readFileSync, statSync` |
| `fs/promises` | `readFile` |
| `path` | `default` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./errors.ts` | `RenderError` | Import |
| `./version.ts` | `ENGINE_VERSION` | Import |
| `./assets.ts` | `checkAssetsUrl` | Import |
| `./range.ts` | `inRange` | Import |
| `./timer.ts` | `MAX_TIMER_MS` | Import |

**Exports:**
- Interfaces: `SciengConfig`, `ConfigDeps`
- Types: `NetworkPolicy`
- Functions: `defaultTexBundleUrl`, `loadConfig`
- Constants: `DEFAULT_ASSETS_URL`, `ENV`, `DEFAULT_PROFILE_REMOVE_MS`, `MIN_MAX_MEMORY_MB`, `MAX_BATCH_REQUESTS`, `MAX_BATCH_CONCURRENCY`

---

### `src/core.ts` - Removes one byte order mark from the start of a text source. A second mark, and a mark that is not first, stay in the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./config.ts` | `loadConfig, MAX_BATCH_REQUESTS, ConfigDeps, SciengConfig` | Import |
| `./errors.ts` | `isRenderError, RenderError, copyError` | Import |
| `./options.ts` | `checkOptions` | Import |
| `./pairs.ts` | `PAIRS, findPair` | Import |
| `./interchange/basic-routes.ts` | `isBasicFormat, isNativeSource` | Import |
| `./registry.ts` | `BackendEntry, Registry` | Import (type-only) |
| `./diagnostics.ts` | `MAX_WARNING_CODE_POINTS, cappedDiagnostics, cappedWarnings, errorDiagnostic, isSourceFault, returnedDiagnostic, returnedError, returnedText, warningDiagnostic, Diagnostic` | Import |
| `./worker/protocol.ts` | `BackendSettings, BackendOutput, WorkerInputType` | Import (type-only) |
| `./types.ts` | `BINARY_INPUT_TYPES, INPUT_TYPES, OUTPUT_FORMATS, Capability, CheckRequest, CheckResult, InputType, OutputFormat, RenderOptions, RenderRequest, RenderResult, RenderSettled` | Import |
| `./batch.ts` | `*` | Import |
| `./check/stages.ts` | `*` | Import |
| `./limits.ts` | `*` | Import |
| `./registry.ts` | `*` | Import |
| `./worker/pool.ts` | `*` | Import |
| `./worker/run.ts` | `*` | Import |

**Exports:**
- Functions: `stripByteOrderMark`, `renderWithRegistry`, `renderAllWithRegistry`, `readRequest`, `ownSource`, `warningDiagnostics`, `checkWithDeps`, `capabilitiesWithRegistry`

---

### `src/diagnostics.ts` - The codes of a diagnostic. The list is a public contract: the design holds the meaning of each code. A later release

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./errors.ts` | `RenderError, copyError, ErrorLimit` | Import |

**Exports:**
- Classes: `WarningKinds`
- Interfaces: `Diagnostic`
- Types: `DiagnosticCode`, `DiagnosticSeverity`
- Functions:

  ```text
  isSourceFault, errorDiagnostic, warningDiagnostic, returnedText, returnedError, returnedDiagnostic,
  addWarning, addSkip, numberedSkips, addFault, cappedWarnings, withAddedWarnings, cappedDiagnostics
  ```

- Constants: `DIAGNOSTIC_CODES`, `MAX_WARNING_CODE_POINTS`, `MAX_ERROR_CODE_POINTS`, `MAX_RETURNED_WARNINGS`

---

### `src/errors.ts` - The one-based source column, when the stage knows it. The column counts UTF-16 code units from the start of the line

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./limits.ts` | `LimitId` | Import (type-only) |

**Exports:**
- Classes: `RenderError`
- Interfaces: `RenderErrorPosition`
- Types: `RenderErrorCode`, `ErrorLimit`
- Functions: `limitError`, `stageError`, `copyError`, `isRenderError`, `withCleanupFailure`, `inputError`
- Constants: `RENDER_ERROR_CODES`

---

### `src/limits.ts` - Only these limits are configurable in the internal model validator.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./errors.ts` | `limitError, RenderError` | Import |

**Exports:**
- Types: `LimitId`, `ModelLimits`
- Functions: `modelHeapMb`, `modelLimits`
- Constants: `LIMITS`

---

### `src/nesting.ts` - The deepest nesting that a source may have, in levels. Each stage that walks a nested source with recursion checks

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./errors.ts` | `RenderError` | Import |

**Exports:**
- Functions: `nestingError`, `stackOverflowError`
- Constants: `MAX_NESTING`

---

### `src/option-limits.ts` - Shared scalar and enum limits referenced by `src/options.ts` and re-exported by their owning stages.

**Exports:**
- Constants:

  ```text
  TABLE_TYPES, MAX_TOUCHSTONE_PORTS, TOUCHSTONE_PARAMS_MAX, TOUCHSTONE_VIEWS, MIN_MAP_SIDE,
  MAX_MAP_SIDE, MAX_PROPERTY_NAME_CHARS, MAX_VCD_SIGNALS, DEFAULT_VCD_SIGNALS, DEFAULT_VCD_CELLS,
  MAX_VCD_SIGNALS_CHARS, MAX_UNITS, STRETCHES, LAS_LIMIT, LAS_COLORS, MAX_FRAMES, CDF_Y_MAX,
  CDF_X_MAX, CDF_TIMES
  ```


---

### `src/options.ts` - The options of the image outputs of an SD file. The backend has the rules that span two of them. The three bounds

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./interchange/pairs.ts` | `sourceEntries` | Import |
| `./browser/input.ts` | `MAX_SCALE, MAX_SELECTOR_CHARS, MAX_SIDE` | Import |
| `./errors.ts` | `RenderError` | Import |
| `./range.ts` | `describeNumber, inRange, NumberRange` | Import |
| `./network/options.ts` | `LABEL_OPTION_MAX, NETWORK_LAYOUTS, RANK_DIRECTIONS` | Import |
| `./option-limits.ts` | `CDF_TIMES, CDF_X_MAX, CDF_Y_MAX, DEFAULT_VCD_CELLS, DEFAULT_VCD_SIGNALS, LAS_COLORS, LAS_LIMIT, MAX_FRAMES, MAX_MAP_SIDE, MAX_PROPERTY_NAME_CHARS, MAX_TOUCHSTONE_PORTS, MAX_UNITS, MAX_VCD_SIGNALS, MAX_VCD_SIGNALS_CHARS, MIN_MAP_SIDE, STRETCHES, TABLE_TYPES, TOUCHSTONE_PARAMS_MAX, TOUCHSTONE_VIEWS` | Import |
| `./types.ts` | `RenderOptions` | Import (type-only) |

**Exports:**
- Interfaces: `BooleanSpec`, `NumberSpec`, `StringSpec`, `EnumSpec`
- Types: `OptionSpec`, `PairKey`, `OptionsOf`, `OptionsFor`
- Functions: `describeSpec`, `checkOptions`
- Constants:

  ```text
  LINEAR_UNITS, SYSML_VIEWS, MODELICA_VIEWS, MODELICA_LAYOUTS, MODELICA_CLASS_MAX, NEWICK_LAYOUTS,
  GEOJSON_PROJECTIONS, TITLE_MAX, MOLECULE_STYLES, DMN_VIEWS, DECISION_MAX, DXF_LAYERS_MAX,
  TABLE_TITLE_MAX, OPTION_TABLE
  ```


---

### `src/pairs.ts` - One route of a pair: the part of its inputs that one stage draws. The inputs of a route are the Mermaid header words

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./interchange/pairs.ts` | `SOURCE_PAIRS` | Import |
| `./mermaid/diagrams.ts` | `BROWSER_HEADERS, NATIVE_HEADERS` | Import |
| `./types.ts` | `InputType, OutputFormat` | Import (type-only) |

**Exports:**
- Interfaces: `RouteSpec`, `PairSpec`
- Functions: `findPair`
- Constants: `PAIRS`

---

### `src/range.ts` - The values that a number may take. Each bound is optional. A bound is inclusive unless its `Exclusive` flag is set.

**Exports:**
- Interfaces: `NumberRange`
- Functions: `inRange`, `describeNumber`

---

### `src/registry.ts` - Loads data in the parent process before the worker starts. The worker gets the result as `settings.texCore`.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `path` | `extname` |
| `url` | `fileURLToPath` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./interchange/pairs.ts` | `sourceEntries` | Import |
| `./tex/bundles.ts` | `BundleService, BundleSettings` | Import (type-only) |
| `./tex/bundles.ts` | `*` | Import |

**Exports:**
- Interfaces: `BackendEntry`
- Types: `Registry`
- Functions: `registryKey`
- Constants: `CHECK_MODULE_URL`, `SOURCE_MODULE_URL`, `BASIC_MODULE_URL`, `DEFAULT_REGISTRY`

---

### `src/sarif.ts` - Writes a list of diagnostics as one SARIF 2.1.0 log with one run. The function is pure: it reads no file and it

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./diagnostics.ts` | `DIAGNOSTIC_CODES, Diagnostic, DiagnosticCode, DiagnosticSeverity` | Import |
| `./version.ts` | `ENGINE_VERSION` | Import |

**Exports:**
- Interfaces: `SarifRule`, `SarifLocation`, `SarifResult`, `SarifLog`, `SarifOptions`
- Functions: `toSarif`

---

### `src/scan-work.ts` - The work that a scan of a source has done. Every search, loop and expression in a scan adds the characters (or the

**Exports:**
- Classes: `ScanLimitError`
- Functions: `count`, `countSteps`, `countSection`, `countRead`, `countCopy`, `indexFrom`
- Constants: `scanWork`

---

### `src/timer.ts` - The longest delay of a timer, in milliseconds (2^31-1). Node and Bun cut a longer delay, and a delay that is not a

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./errors.ts` | `RenderError` | Import |

**Exports:**
- Functions: `checkDelay`, `startTimer`, `sleep`, `timeoutSignal`
- Constants: `MAX_TIMER_MS`

---

### `src/types.ts` - One render request with the options typed for its pair. An option name that the pair does not take is a compile

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./diagnostics.ts` | `Diagnostic` | Import (type-only) |
| `./errors.ts` | `RenderError` | Import (type-only) |
| `./options.ts` | `OptionsFor` | Import (type-only) |

**Exports:**
- Interfaces: `RenderRequest`, `TypedRenderRequest`, `RenderAsset`, `RenderResult`, `CheckRequest`, `CheckResult`, `CapabilityRoute`, `Capability`
- Types: `InputType`, `RenderInputType`, `OutputFormat`, `RenderOptions`, `RenderSettled`
- Constants: `INPUT_TYPES`, `MODEL_INPUT_TYPES`, `OUTPUT_FORMATS`, `BINARY_INPUT_TYPES`

---

### `src/version.ts` - Generated by scripts/prepare-build.mjs from package.json. Do not edit this file by hand.

**Exports:**
- Constants: `ENGINE_VERSION`

---

<a id="bpmn-dependencies"></a>

## Bpmn Dependencies

### `src/bpmn/backend-pdf.ts` - backend-pdf module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../mermaid/browser.ts` | `drawSvgToPdf` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `renderBpmnSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/bpmn/backend-png.ts` - Renders one BPMN source to PNG: the SVG of the process, then the raster stage. The option scale multiplies the pixel

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/backend-png.ts` | `renderSvgStageToPng` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `renderBpmnSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/bpmn/backend-svg.ts` - backend-svg module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `../graph/text.ts` | `sourceText` | Import |
| `./render.ts` | `renderBpmnSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/bpmn/di.ts` - The reader of the diagram positions of a BPMN file (BPMN diagram interchange). It reads the shapes and the edges of

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../xml/strict.ts` | `shownName, xmlAttribute, XmlElement` | Import |
| `./model.ts` | `BpmnFrame, BpmnModel, BpmnNode` | Import (type-only) |

**Exports:**
- Interfaces: `BpmnBounds`, `BpmnPoint`, `BpmnShape`, `BpmnEdge`, `BpmnDiagram`, `DiagramTarget`, `DiagramInput`
- Functions: `readDecimal`, `readDiagram`
- Constants: `BPMNDI_NAMESPACE`, `DC_NAMESPACE`, `DI_NAMESPACE`, `MAX_BPMN_NUMBER`, `MAX_BPMN_COORDINATE`, `MAX_BPMN_PAGE`

---

### `src/bpmn/dot.ts` - The DOT writer of the BPMN stage. Each identifier of the DOT text is a number of the engine. Each name of the file

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `escapeDot` | Import |
| `./model.ts` | `BpmnFrame, BpmnModel, BpmnNode` | Import (type-only) |

**Exports:**
- Functions: `bpmnToDot`

---

### `src/bpmn/index.ts` - The public surface of the BPMN stage. The surface holds the strict XML reader, the mapper of the BPMN 2.0 subset, the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../xml/strict.ts` | `readXml, xmlAttribute, xmlPosition, MAX_XML_ATTRIBUTES, MAX_XML_ELEMENTS, MAX_XML_NAME, MAX_XML_TEXT, MAX_XML_VALUE, XmlAttribute, XmlDocument, XmlElement` | Re-export |
| `./model.ts` | `readBpmn, BPMN_NAMESPACE, BpmnAttachment, BpmnFlow, BpmnFrame, BpmnModel, BpmnNode, BpmnNodeKind` | Re-export |
| `./di.ts` | `MAX_BPMN_COORDINATE, MAX_BPMN_NUMBER, MAX_BPMN_PAGE, BpmnBounds, BpmnDiagram, BpmnEdge, BpmnPoint, BpmnShape` | Re-export |
| `./svg.ts` | `drawBpmn, BpmnDrawing` | Re-export |
| `./dot.ts` | `bpmnToDot` | Re-export |
| `./render.ts` | `renderBpmnSvg, BpmnSvg` | Re-export |

**Exports:**
- Re-exports:

  ```text
  readXml, xmlAttribute, xmlPosition, MAX_XML_ATTRIBUTES, MAX_XML_ELEMENTS, MAX_XML_NAME,
  MAX_XML_TEXT, MAX_XML_VALUE, XmlAttribute, XmlDocument, XmlElement, readBpmn, BPMN_NAMESPACE,
  BpmnAttachment, BpmnFlow, BpmnFrame, BpmnModel, BpmnNode, BpmnNodeKind, MAX_BPMN_COORDINATE,
  MAX_BPMN_NUMBER, MAX_BPMN_PAGE, BpmnBounds, BpmnDiagram, BpmnEdge, BpmnPoint, BpmnShape, drawBpmn,
  BpmnDrawing, bpmnToDot, renderBpmnSvg, BpmnSvg
  ```


---

### `src/bpmn/model.ts` - The BPMN mapper. It reads the tree of the XML reader and gives the model of the drawing: the tasks, the events, the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../xml/omissions.ts` | `omittedElements` | Import |
| `../diagnostics.ts` | `WarningKinds` | Import |
| `../errors.ts` | `inputError, RenderError` | Import |
| `./di.ts` | `BPMNDI_NAMESPACE, readDiagram, BpmnDiagram, DiagramTarget` | Import |
| `../xml/strict.ts` | `readXml, shownName, xmlAttribute, xmlLines, xmlPosition, XmlElement` | Import |

**Exports:**
- Interfaces: `BpmnNode`, `BpmnFlow`, `BpmnAttachment`, `BpmnFrame`, `BpmnModel`
- Types: `BpmnNodeKind`
- Functions: `readBpmn`
- Constants: `BPMN_NAMESPACE`

---

### `src/bpmn/render.ts` - Renders one BPMN 2.0 source to SVG: the XML reader and the mapper, then one of two drawings. A file with complete

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/dot.ts` | `modelDotToSvg` | Import |
| `../svg/safe.ts` | `sanitizeSvg` | Import |
| `./dot.ts` | `bpmnToDot` | Import |
| `./model.ts` | `readBpmn` | Import |
| `./svg.ts` | `drawBpmn` | Import |

**Exports:**
- Interfaces: `BpmnSvg`
- Functions: `renderBpmnSvg`

---

### `src/bpmn/svg.ts` - The SVG writer of the BPMN stage. It draws a model at the positions of its file, so the graph stage does not run.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../dmn/table.ts` | `textUnits, wrapCell` | Import |
| `../svg/safe.ts` | `escapeXml` | Import |
| `./di.ts` | `BpmnBounds, BpmnDiagram, BpmnEdge, BpmnPoint` | Import (type-only) |
| `./model.ts` | `BpmnFlow, BpmnFrame, BpmnModel, BpmnNode` | Import (type-only) |

**Exports:**
- Interfaces: `BpmnDrawing`
- Functions: `arrowHead`, `labelAnchor`, `drawBpmn`

---

<a id="browser-dependencies"></a>

## Browser Dependencies

### `src/browser/backend-pdf.ts` - backend-pdf module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./input.ts` | `blockedWarnings, browserPathOf, htmlSource, parsePdfOptions` | Import |
| `./render.ts` | `renderHtmlPage` | Import |

**Exports:**
- Functions: `render`

---

### `src/browser/backend-png.ts` - Renders html to png, webp or jpeg: a screenshot of the page in the headless browser, or of one element when the option

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./input.ts` | `blockedWarnings, browserPathOf, htmlSource, parseImageOptions, rasterFormatOf` | Import |
| `./render.ts` | `renderHtmlPage` | Import |

**Exports:**
- Functions: `render`

---

### `src/browser/backend-svg-image.ts` - Renders a source of an SVG stage to webp or jpeg. The SVG backend of the input type draws the SVG with each option

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/backend-png.ts` | `readCappedScale` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../mermaid/browser.ts` | `drawMermaidInBrowser, drawSvgToImage, MERMAID_NATIVE_PDF_BACKEND` | Import |
| `../mermaid/common.ts` | `readLenient, routesToBrowser` | Import |
| `../types.ts` | `InputType` | Import (type-only) |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./input.ts` | `browserPathOf, isImageFormat, readQuality` | Import |
| `../graph/backend-svg.ts` | `*` | Import |
| `../mermaid/backend-svg.ts` | `*` | Import |
| `../math/backend-svg.ts` | `*` | Import |
| `../tex/backend-svg.ts` | `*` | Import |
| `../plot/backend-svg.ts` | `*` | Import |
| `../chem/backend-svg.ts` | `*` | Import |
| `../sysml/backend-svg.ts` | `*` | Import |
| `../wavedrom/backend-svg.ts` | `*` | Import |
| `../vcd/backend-svg.ts` | `*` | Import |
| `../bpmn/backend-svg.ts` | `*` | Import |
| `../scxml/backend-svg.ts` | `*` | Import |
| `../cmmn/backend-svg.ts` | `*` | Import |
| `../modelica/backend-svg.ts` | `*` | Import |
| `../newick/backend-svg.ts` | `*` | Import |
| `../dmn/backend-svg.ts` | `*` | Import |
| `../math/backend-mathml-svg.ts` | `*` | Import |
| `../outline/backend.ts` | `*` | Import |
| `../network/backend-svg.ts` | `*` | Import |
| `../geojson/backend-svg.ts` | `*` | Import |
| `../dxf/backend-svg.ts` | `*` | Import |

**Exports:**
- Functions: `render`
- Constants: `SVG_BACKENDS`

---

### `src/browser/cdp.ts` - Sends one request. A request with no reply before its deadline rejects with E_TIMEOUT, and its pending entry

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../timer.ts` | `startTimer` | Import |

**Exports:**
- Classes: `CdpConnection`
- Interfaces: `CdpSocket`
- Functions: `connectCdp`

---

### `src/browser/element.ts` - The function that the client runs in the page to find the element of a selector. The selector is the argument of

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `./input.ts` | `MAX_DEVICE_PIXELS, MAX_SIDE` | Import |

**Exports:**
- Interfaces: `ElementClip`, `ElementCheck`
- Functions: `checkElementReport`
- Constants: `ELEMENT_FINDER`

---

### `src/browser/flags.ts` - True for a viewer page of WebGL. The browser then draws WebGL in software, also when its build does not

**Exports:**
- Interfaces: `FlagInputs`
- Functions: `forcedBrowserFlags`

---

### `src/browser/index.ts` - Package entry point for browser (re-exports 10 symbols)

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./cdp.ts` | `CdpConnection, CdpSocket` | Re-export |
| `./flags.ts` | `forcedBrowserFlags, FlagInputs` | Re-export |
| `./proxy.ts` | `startRefusingProxy, RefusingProxy` | Re-export |
| `./render.ts` | `renderHtmlPage, HtmlPageRequest, HtmlPageResult, HtmlFormat` | Re-export |

**Exports:**
- Re-exports:

  ```text
  CdpConnection, CdpSocket, forcedBrowserFlags, FlagInputs, startRefusingProxy, RefusingProxy,
  renderHtmlPage, HtmlPageRequest, HtmlPageResult, HtmlFormat
  ```


---

### `src/browser/input.ts` - Checks the options of html to png. An unknown key, a bad value, a side over MAX_SIDE, a scale over MAX_SCALE

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Interfaces: `PngOptions`, `ImageOptions`
- Types: `ImageFormat`, `RasterFormat`
- Functions:

  ```text
  parsePngOptions, isImageFormat, rasterFormatOf, readQuality, checkImageSize, parseImageOptions,
  parsePdfOptions, htmlSource, browserPathOf, blockedWarnings
  ```

- Constants:

  ```text
  DEFAULT_WIDTH, DEFAULT_HEIGHT, DEFAULT_SCALE, MAX_SIDE, MAX_SCALE, MAX_DEVICE_PIXELS, IMAGE_FORMATS,
  DEFAULT_QUALITY, MAX_WEBP_SIDE, MAX_JPEG_SIDE, MAX_SELECTOR_CHARS, MAX_BLOCKED_WARNINGS,
  MAX_WARNING_URL_CHARS
  ```


---

### `src/browser/launcher.ts` - The part of a started browser process that the render reads: its id, its exit and its start error. A `ChildProcess`

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `child_process` | `spawn, ChildProcess, SpawnOptions` |
| `events` | `EventEmitter` |
| `worker_threads` | `MessagePort` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../timer.ts` | `startTimer` | Import |
| `./profile.ts` | `BrowserRecord` | Import (type-only) |

**Exports:**
- Interfaces: `BrowserProcess`, `LaunchRequest`
- Types: `BrowserLauncher`, `LaunchEvent`, `RecordCheck`
- Functions: `setBrowserLauncher`, `launchBrowser`, `isLaunchRequest`, `parentLauncher`, `serveLaunch`, `waitForExits`, `parentRecordCheck`
- Constants: `spawnHere`

---

### `src/browser/page.ts` - A page that loads the pinned Plotly build with its Subresource Integrity value and draws one figure.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../svg/safe.ts` | `escapeHtmlText` | Import |

**Exports:**
- Functions: `scriptJson`, `scriptData`, `plotlyPageHtml`, `svgPageHtml`, `mermaidPageHtml`
- Constants: `SVG_PAGE_POLICY`

---

### `src/browser/pinned.ts` - The modules that the viewer page loads. The GLTFLoader imports the two utility modules by relative path, and

**Exports:**
- Interfaces: `PinnedAsset`, `ThreeModule`
- Constants:

  ```text
  MERMAID_VERSION, MERMAID_SHA256, MERMAID_FILE, MERMAID_CDN_URL, PINNED_ASSETS, PLOTLY_VERSION,
  PLOTLY_SHA256, PLOTLY_SRI, PLOTLY_CDN_URL, THREE_VERSION, THREE_CDN_BASE, THREE_MODULES,
  THREE_MAIN_URL
  ```


---

### `src/browser/processes.ts` - The longest run of the check of one process id, in milliseconds. A check that takes longer counts as not run. Windows

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `child_process` | `spawnSync` |
| `fs` | `readdirSync, readFileSync` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../timer.ts` | `sleep` | Import |
| `./profile.ts` | `BrowserRecord` | Import (type-only) |

**Exports:**
- Interfaces: `ProcessEntry`, `ProcStat`, `ProcTable`
- Functions:

  ```text
  listProcesses, listCommandLines, holdsFolder, isRunning, processesHoldingFolder, processesHolding,
  isRecordedBrowser, killProcessTrees, parseProcStat, liveInGroup, groupHasLiveProcess,
  waitForGroupsGone
  ```


---

### `src/browser/profile.ts` - Sets the folder that holds each new profile of this thread. The render worker sets the job folder of the parent,

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `fs` | `mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, writeFileSync` |
| `os` | `tmpdir` |
| `path` | `dirname, isAbsolute, join` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../timer.ts` | `sleep` | Import |

**Exports:**
- Interfaces: `BrowserRecord`, `UnreadableRecord`
- Functions:

  ```text
  setProfileRoot, hasProfileRoot, makeOwnJobFolder, seedProfile, makeProfile, recordBrowser,
  forgetBrowser, readBrowserRecords, singletonFolder, removeProfile
  ```

- Constants: `JOB_PREFIX`, `PROFILE_PREFIX`

---

### `src/browser/proxy.ts` - The host of an absolute URL, or of the authority of a CONNECT request ("host:port"). A value that is

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `net` | `Server, Socket` |
| `events` | `once` |
| `http` | `IncomingMessage, ServerResponse` |
| `http` | `createServer` |

**Exports:**
- Interfaces: `RefusingProxy`
- Functions: `startRefusingProxy`

---

### `src/browser/reap.ts` - Whether the reap lists, kills and waits for each process that names the job folder, on every path, before it settles.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `fs` | `readdirSync, rmdirSync` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../timer.ts` | `sleep` | Import |
| `./processes.ts` | `isRecordedBrowser, killProcessTrees, processesHoldingFolder, waitForGroupsGone, ProcessEntry` | Import |
| `./profile.ts` | `readBrowserRecords, removeProfile, BrowserRecord` | Import |
| `../worker/thrown.ts` | `describeThrown` | Import |

**Exports:**
- Interfaces: `ReapDeps`
- Functions: `reapJob`

---

### `src/browser/render.ts` - The most refused URLs that one render keeps. A page can send requests without end, so the record keeps the first ones

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `child_process` | `spawnSync` |
| `fs` | `readdirSync, readFileSync, existsSync` |
| `path` | `basename, join` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../config.ts` | `DEFAULT_PROFILE_REMOVE_MS` | Import |
| `../errors.ts` | `RenderError, withCleanupFailure` | Import |
| `../timer.ts` | `sleep, startTimer` | Import |
| `./cdp.ts` | `CdpConnection, connectCdp` | Import |
| `./element.ts` | `checkElementReport, ELEMENT_FINDER` | Import |
| `./flags.ts` | `forcedBrowserFlags` | Import |
| `./input.ts` | `checkImageSize, DEFAULT_QUALITY, MAX_DEVICE_PIXELS, MAX_SIDE, RasterFormat` | Import |
| `./launcher.ts` | `launchBrowser, parentRecordCheck, BrowserProcess` | Import |
| `./processes.ts` | `groupHasLiveProcess, isRecordedBrowser, waitForGroupsGone` | Import |
| `./profile.ts` | `forgetBrowser, hasProfileRoot, makeOwnJobFolder, makeProfile, recordBrowser, removeProfile` | Import |
| `./reap.ts` | `reapJob, ReapDeps` | Import |
| `./proxy.ts` | `startRefusingProxy, RefusingProxy` | Import |

**Exports:**
- Interfaces: `PinnedBytes`, `ScreenshotRequest`, `HtmlPageResult`, `PortWait`, `StepRecord`, `CaptureTimeoutFacts`, `RenderDeps`
- Types: `HtmlFormat`, `HtmlPageRequest`
- Functions:

  ```text
  watchChild, portTimeoutMessage, waitForBrowser, capturePage, describeCaptureTimeout, encoding,
  waitForExit, killTree, browserEnv, renderHtmlPage
  ```

- Constants: `MAX_BLOCKED_URLS`, `MAX_BLOCKED_URL_CHARS`, `PAGE_URL`, `REMOVE_PEER_INTERFACES`, `RASTER_UNIT_FACTOR`, `RASTER_UNITS_SCRIPT`

---

<a id="cdf-dependencies"></a>

## Cdf Dependencies

### `src/cdf/backend-json.ts` - Renders a CDF file to json: the `cdf` schema of the structure output, with each variable and each attribute.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../structure/write.ts` | `joinWarnings, writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./records.ts` | `readCdf` | Import |
| `./source.ts` | `cdfBytes` | Import |
| `./structure.ts` | `cdfStructure` | Import |

**Exports:**
- Functions: `render`

---

### `src/cdf/compression.ts` - compression module

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `zlib` | `gunzipSync` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Functions: `expandCdf`
- Constants: `MAX_EXPANDED_BYTES`

---

### `src/cdf/figure.ts` - Builds a figure of the plot subset from the variables of a CDF file. The option `y` names the variables of the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../option-limits.ts` | `CDF_TIMES, CDF_X_MAX, CDF_Y_MAX` | Import |
| `../plot/table.ts` | `TableFigure` | Import (type-only) |
| `./records.ts` | `readCdf, CdfFile, CdfVariable` | Import |
| `./time.ts` | `epoch16ToUnixMs, epochToUnixMs, tt2000ToUnixMs` | Import |
| `./values.ts` | `readValues, valuesInRecord, CdfValues` | Import |
| `../option-limits.ts` | `CDF_TIMES, CDF_X_MAX, CDF_Y_MAX` | Re-export |

**Exports:**
- Interfaces: `CdfPlotOptions`
- Functions: `cdfToFigure`, `cdfPlotFigure`
- Constants: `MAX_CDF_PLOT_RECORDS`, `MAX_CDF_TRACES`
- Re-exports: `CDF_TIMES`, `CDF_X_MAX`, `CDF_Y_MAX`

---

### `src/cdf/index.ts` - The public surface of the CDF stage. The surface holds the record reader of a CDF file of version 2 or 3, the value

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./records.ts` | `readCdf, CDF_TYPES, MAX_FILE_RECORDS, MAX_VARIABLES, MAX_ATTRIBUTES, MAX_DIMS, MAX_INDEX_DEPTH, MAX_ENTRY_ELEMENTS, CdfAttribute, CdfCompression, CdfEntry, CdfFile, CdfKind, CdfSegment, CdfType, CdfValue, CdfVariable, CdfVariableEntry` | Re-export |
| `./values.ts` | `readValues, rowPositions, valuesInRecord, MAX_VALUE_BYTES, CdfValues` | Re-export |
| `./time.ts` | `epochToUnixMs, epoch16ToUnixMs, hasEpoch, hasEpoch16, tt2000ToUnixMs, EPOCH_UNIX_MS, LEAP_SECONDS, LEAP_TABLE_END_MS, TT2000_NO_VALUE, Tt2000Date` | Re-export |
| `./figure.ts` | `cdfToFigure, CDF_TIMES, CDF_X_MAX, CDF_Y_MAX, MAX_CDF_PLOT_RECORDS, MAX_CDF_TRACES, CdfPlotOptions` | Re-export |
| `./structure.ts` | `cdfStructure` | Re-export |

**Exports:**
- Re-exports:

  ```text
  readCdf, CDF_TYPES, MAX_FILE_RECORDS, MAX_VARIABLES, MAX_ATTRIBUTES, MAX_DIMS, MAX_INDEX_DEPTH,
  MAX_ENTRY_ELEMENTS, CdfAttribute, CdfCompression, CdfEntry, CdfFile, CdfKind, CdfSegment, CdfType,
  CdfValue, CdfVariable, CdfVariableEntry, readValues, rowPositions, valuesInRecord, MAX_VALUE_BYTES,
  CdfValues, epochToUnixMs, epoch16ToUnixMs, hasEpoch, hasEpoch16, tt2000ToUnixMs, EPOCH_UNIX_MS,
  LEAP_SECONDS, LEAP_TABLE_END_MS, TT2000_NO_VALUE, Tt2000Date, cdfToFigure, CDF_TIMES, CDF_X_MAX,
  CDF_Y_MAX, MAX_CDF_PLOT_RECORDS, MAX_CDF_TRACES, CdfPlotOptions, cdfStructure
  ```


---

### `src/cdf/legacy.ts` - Widens the records of a version 2 file to the version 3 layout. The first pass bounds each span and assigns

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `./compression.ts` | `expandCdf` | Import |

**Exports:**
- Functions: `expandFile`, `widenFile`

---

### `src/cdf/plot-input.ts` - Reads the figure and the options of a `cdf` request for a plot backend. The options are x, y, time and title, and

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `WorkerJob` | Import (type-only) |
| `./figure.ts` | `cdfPlotFigure, CdfPlotOptions` | Import |
| `./source.ts` | `cdfBytes` | Import |

**Exports:**
- Functions: `cdfPlotInput`

---

### `src/cdf/records.ts` - Reads the records of a CDF file of version 2 or 3 in one file: the CDR, the GDR, each VDR with its index and each ADR

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./legacy.ts` | `expandFile, widenFile` | Import |
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Interfaces: `CdfType`, `CdfVariableEntry`, `CdfEntry`, `CdfAttribute`, `CdfSegment`, `CdfVariable`, `CdfFile`
- Types: `CdfKind`, `CdfCompression`, `CdfValue`
- Functions: `indexedBytes`, `readCdf`
- Constants: `MAX_FILE_RECORDS`, `MAX_VARIABLES`, `MAX_ATTRIBUTES`, `MAX_DIMS`, `MAX_INDEX_DEPTH`, `MAX_ENTRY_ELEMENTS`, `CDF_TYPES`

---

### `src/cdf/source.ts` - source module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Functions: `cdfBytes`

---

### `src/cdf/structure.ts` - The `cdf` structure of a file: the format numbers, the encoding, the majority, each global attribute with its

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../structure/types.ts` | `STRUCTURE_VERSION, CdfStructure` | Import |
| `./records.ts` | `CdfFile` | Import (type-only) |

**Exports:**
- Functions: `cdfStructure`

---

### `src/cdf/time.ts` - The difference of TAI and UTC in seconds from a UTC date, as the count of milliseconds from 1970. The table ends

**Exports:**
- Interfaces: `Tt2000Date`
- Functions: `hasEpoch`, `epochToUnixMs`, `hasEpoch16`, `epoch16ToUnixMs`, `tt2000ToUnixMs`
- Constants: `EPOCH_UNIX_MS`, `LEAP_SECONDS`, `LEAP_TABLE_END_MS`, `TT2000_NO_VALUE`

---

### `src/cdf/values.ts` - The position in row order of each value of a record in column order. In column order the first dimension changes

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `zlib` | `gunzipSync` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./records.ts` | `indexedBytes` | Import |
| `./compression.ts` | `expandCdf` | Import |
| `../errors.ts` | `RenderError` | Import |
| `./records.ts` | `CdfFile, CdfSegment, CdfVariable` | Import (type-only) |

**Exports:**
- Interfaces: `CdfValues`
- Functions: `valuesInRecord`, `rowPositions`, `readValues`
- Constants: `MAX_VALUE_BYTES`

---

<a id="check-dependencies"></a>

## Check Dependencies

### `src/check/backend.ts` - The worker side of the call `check`. The worker calls this function in place of the `render` of a backend. The

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./stages.ts` | `checkSource` | Import |

**Exports:**
- Functions: `check`

---

### `src/check/stages.ts` - The native readers of the class, state and sequence diagrams read the source with the strict grammar. A reader

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `isRenderError, RenderError` | Import |
| `../diagnostics.ts` | `addFault, errorDiagnostic, isSourceFault, warningDiagnostic, Diagnostic` | Import |
| `../types.ts` | `InputType` | Import (type-only) |
| `../graph/dot.ts` | `*` | Import |
| `../mermaid/common.ts` | `*` | Import |
| `../mermaid/class.ts` | `*` | Import |
| `../mermaid/state.ts` | `*` | Import |
| `../mermaid/sequence.ts` | `*` | Import |
| `../math/source.ts` | `*` | Import |
| `../math/tex.ts` | `*` | Import |
| `../math/mathml.ts` | `*` | Import |
| `../plot/reader.ts` | `*` | Import |
| `../plot/plotter.ts` | `*` | Import |
| `../chem/sdf.ts` | `*` | Import |
| `../plot/jcamp.ts` | `*` | Import |
| `../sysml/parse.ts` | `*` | Import |
| `../bpmn/model.ts` | `*` | Import |
| `../cmmn/model.ts` | `*` | Import |
| `../modelica/parse.ts` | `*` | Import |
| `../scxml/model.ts` | `*` | Import |
| `../plot/touchstone.ts` | `*` | Import |
| `../geojson/reader.ts` | `*` | Import |
| `../geojson/source.ts` | `*` | Import |
| `../newick/reader.ts` | `*` | Import |
| `../wavedrom/reader.ts` | `*` | Import |
| `../vcd/reader.ts` | `*` | Import |
| `../vcd/sample.ts` | `*` | Import |
| `../dmn/model.ts` | `*` | Import |
| `../network/render.ts` | `*` | Import |
| `../network/labels.ts` | `*` | Import |
| `../dxf/reader.ts` | `*` | Import |
| `../dxf/expand.ts` | `*` | Import |
| `../dxf/binary.ts` | `*` | Import |
| `../mesh/cad-document.ts` | `*` | Import |
| `../molecule/read.ts` | `*` | Import |
| `../fits/reader.ts` | `*` | Import |
| `../fits/table.ts` | `*` | Import |
| `../fits/tiles.ts` | `*` | Import |
| `../mesh/usda-mesh.ts` | `*` | Import |
| `../mesh/las.ts` | `*` | Import |
| `../dicom/reader.ts` | `*` | Import |
| `../netcdf/reader.ts` | `*` | Import |
| `../cdf/records.ts` | `*` | Import |
| `../mesh/usdz-read.ts` | `*` | Import |
| `../mesh/read-ply.ts` | `*` | Import |
| `../hdf5/reader.ts` | `*` | Import |
| `../mesh/usdc.ts` | `*` | Import |
| `../mdz/archive.ts` | `*` | Import |
| `../ipynb/reader.ts` | `*` | Import |
| `../lean/index.ts` | `*` | Import |
| `../yaml/index.ts` | `*` | Import |

**Exports:**
- Interfaces: `CheckLimits`
- Functions: `noCheck`, `checkSource`
- Constants: `CHECKED_TYPES`

---

<a id="chem-dependencies"></a>

## Chem Dependencies

### `src/chem/backend-json.ts` - Renders sdf to json: the records schema of the structure output, with the data fields of each record. The record

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../structure/types.ts` | `RecordsStructure` | Import (type-only) |
| `../structure/types.ts` | `STRUCTURE_VERSION` | Import |
| `../structure/write.ts` | `writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./sdf.ts` | `checkSdfRecord, readSdf` | Import |

**Exports:**
- Functions: `render`

---

### `src/chem/backend-pdf.ts` - Renders smiles, mol or sdf to pdf: the SVG of the structure, then the pdf of that SVG in the browser stage. The page has

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../mermaid/browser.ts` | `drawSvgToPdf` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-svg.ts` | `drawRequest` | Import |

**Exports:**
- Functions: `render`

---

### `src/chem/backend-png.ts` - Renders smiles, mol or sdf to png: the SVG of the structure, then the PNG of that SVG at the option scale. The raster

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/backend-png.ts` | `readScale, svgDocumentToPng` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-svg.ts` | `drawRequest` | Import |

**Exports:**
- Functions: `render`

---

### `src/chem/backend-svg.ts` - Draws the structure of a `smiles` or `mol` request, or the record or the grid of an `sdf` request. Each option name

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./draw.ts` | `chemToSvg, ChemSvg, ChemType` | Import |
| `./sdf-draw.ts` | `readSdfOptions, sdfToSvg` | Import |

**Exports:**
- Functions: `drawRequest`, `render`

---

### `src/chem/draw.ts` - The options of the SVG writer of the toolkit. The crop does not hold the chirality note that the toolkit writes

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../nesting.ts` | `stackOverflowError` | Import |
| `../svg/safe.ts` | `sanitizeSvg` | Import |
| `../worker/thrown.ts` | `describeThrown` | Import |
| `./source.ts` | `checkMolfile, checkSmiles` | Import |

**Exports:**
- Interfaces: `ChemCanvas`, `ChemSvg`, `ChemToolkit`
- Types: `ChemType`
- Functions: `loadChemToolkit`, `cleanToolkitSvg`, `drawChecked`, `chemToSvg`, `toolkitMessage`
- Constants: `CHEM_CANVAS_WIDTH`, `CHEM_CANVAS_HEIGHT`, `CHEM_MARGIN`

---

### `src/chem/index.ts` - The chem stage: the source checks of SMILES and V2000 Molfile, the record reader of an SD file, and the structure

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./draw.ts` | `chemToSvg` | Re-export |
| `./draw.ts` | `ChemSvg, ChemType` | Re-export (type-only) |
| `./source.ts` | `checkSmiles, checkMolfile, MAX_SMILES_CHARS, MAX_CHEM_ATOMS, MAX_ATOM_BONDS, MAX_CHEM_RINGS` | Re-export |
| `./source.ts` | `ChemSource` | Re-export (type-only) |
| `./sdf.ts` | `readSdf, selectSdfRecord, checkSdfRecord, MAX_SDF_RECORDS, MAX_SDF_FIELDS, MAX_SDF_NAME_CHARS, MAX_SDF_VALUE_CHARS, MAX_SDF_GRID, MAX_SDF_COLUMNS` | Re-export |
| `./sdf.ts` | `SdfField, SdfRecord` | Re-export (type-only) |
| `./sdf-draw.ts` | `sdfToSvg, MAX_SDF_LABEL_CHARS` | Re-export |
| `./sdf-draw.ts` | `SdfDrawOptions` | Re-export (type-only) |

**Exports:**
- Re-exports:

  ```text
  chemToSvg, ChemSvg, ChemType, checkSmiles, checkMolfile, MAX_SMILES_CHARS, MAX_CHEM_ATOMS,
  MAX_ATOM_BONDS, MAX_CHEM_RINGS, ChemSource, readSdf, selectSdfRecord, checkSdfRecord,
  MAX_SDF_RECORDS, MAX_SDF_FIELDS, MAX_SDF_NAME_CHARS, MAX_SDF_VALUE_CHARS, MAX_SDF_GRID,
  MAX_SDF_COLUMNS, SdfField, SdfRecord, sdfToSvg, MAX_SDF_LABEL_CHARS, SdfDrawOptions
  ```


---

### `src/chem/sdf-draw.ts` - The drawing of an SD file: one record as one structure, or the first records as a grid of structures with a label

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../range.ts` | `inRange` | Import |
| `../svg/safe.ts` | `escapeXml, sanitizeSvg` | Import |
| `./draw.ts` | `CHEM_MARGIN, drawChecked, loadChemToolkit, ChemSvg, ChemToolkit` | Import |
| `./sdf.ts` | `checkSdfRecord, MAX_SDF_COLUMNS, MAX_SDF_GRID, MAX_SDF_NAME_CHARS, MAX_SDF_RECORDS, readSdf, selectSdfRecord` | Import |

**Exports:**
- Interfaces: `SdfDrawOptions`, `SdfGridCell`
- Functions: `readSdfOptions`, `sdfLabel`, `gridSvg`, `sdfToSvg`
- Constants: `SDF_CELL_WIDTH`, `SDF_CELL_HEIGHT`, `SDF_LABEL_HEIGHT`, `MAX_SDF_LABEL_CHARS`

---

### `src/chem/sdf.ts` - The record reader of an SD file (structure-data file): many V2000 Molfiles in one text, each with data fields and a

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `isRenderError, RenderError, copyError, stageError, ErrorLimit` | Import |
| `./source.ts` | `checkMolfile, rejectControlChars, ChemSource` | Import |

**Exports:**
- Interfaces: `SdfField`, `SdfRecord`
- Functions: `readSdf`, `selectSdfRecord`, `checkSdfRecord`
- Constants: `MAX_SDF_RECORDS`, `MAX_SDF_FIELDS`, `MAX_SDF_NAME_CHARS`, `MAX_SDF_VALUE_CHARS`, `MAX_SDF_GRID`, `MAX_SDF_COLUMNS`

---

### `src/chem/source.ts` - The checks of a chemical structure source before the toolkit loads: the control characters, the shape of a SMILES

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |

**Exports:**
- Interfaces: `ChemSource`
- Types: `ChemBond`
- Functions: `rejectControlChars`, `checkChemGraph`, `trimBlanks`, `checkSmiles`, `checkMolfile`
- Constants: `MAX_SMILES_CHARS`, `MAX_CHEM_ATOMS`, `MAX_ATOM_BONDS`, `MAX_CHEM_RINGS`

---

<a id="cmmn-dependencies"></a>

## Cmmn Dependencies

### `src/cmmn/backend-json.ts` - Renders one CMMN source to json: the graph schema, with the items, the arrows of the sentries and the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../structure/write.ts` | `joinWarnings, writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./model.ts` | `readCmmn` | Import |
| `./structure.ts` | `cmmnToGraph` | Import |

**Exports:**
- Functions: `render`

---

### `src/cmmn/backend-pdf.ts` - backend-pdf module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../mermaid/browser.ts` | `drawSvgToPdf` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `renderCmmnSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/cmmn/backend-png.ts` - Renders one CMMN source to PNG: the SVG of the case, then the raster stage. The option scale multiplies the pixel

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/backend-png.ts` | `renderSvgStageToPng` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `renderCmmnSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/cmmn/backend-svg.ts` - backend-svg module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `../graph/text.ts` | `sourceText` | Import |
| `./render.ts` | `renderCmmnSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/cmmn/di.ts` - di module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../bpmn/di.ts` | `MAX_BPMN_COORDINATE, MAX_BPMN_PAGE, readDecimal, BpmnBounds, BpmnPoint` | Import |
| `../svg/safe.ts` | `escapeXml, sanitizeSvg` | Import |
| `../xml/strict.ts` | `xmlAttribute, XmlElement` | Import |
| `./dot.ts` | `arrowLabel, markerRow` | Import |
| `./model.ts` | `CmmnModel, CmmnItem` | Import (type-only) |

**Exports:**
- Interfaces: `Layout`
- Functions: `readLayout`, `drawLayout`

---

### `src/cmmn/dot.ts` - The DOT writer of the CMMN stage. Each identifier of the DOT text is a number of the engine. Each name and each

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `escapeDot` | Import |
| `./model.ts` | `CmmnItem, CmmnKind, CmmnModel` | Import (type-only) |

**Exports:**
- Functions: `markerRow`, `arrowLabel`, `cmmnToDot`

---

### `src/cmmn/index.ts` - The public surface of the CMMN stage. The surface holds the mapper of the CMMN 1.1 subset, the DOT writer, the graph

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./model.ts` | `readCmmn, CMMN_NAMESPACE, MAX_CMMN_ARROWS, MAX_CMMN_ID, MAX_CMMN_ITEMS, MAX_CMMN_LABEL, CmmnArrow, CmmnDefinitionKind, CmmnItem, CmmnKind, CmmnModel` | Re-export |
| `./dot.ts` | `cmmnToDot, arrowLabel, markerRow` | Re-export |
| `./structure.ts` | `cmmnToGraph` | Re-export |
| `./render.ts` | `renderCmmnSvg, CmmnSvg` | Re-export |

**Exports:**
- Re-exports:

  ```text
  readCmmn, CMMN_NAMESPACE, MAX_CMMN_ARROWS, MAX_CMMN_ID, MAX_CMMN_ITEMS, MAX_CMMN_LABEL, CmmnArrow,
  CmmnDefinitionKind, CmmnItem, CmmnKind, CmmnModel, cmmnToDot, arrowLabel, markerRow, cmmnToGraph,
  renderCmmnSvg, CmmnSvg
  ```


---

### `src/cmmn/model.ts` - The CMMN mapper. It reads the tree of the XML reader and gives the model of the case plan model of the first case:

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./di.ts` | `readLayout, Layout` | Import |
| `../diagnostics.ts` | `WarningKinds` | Import |
| `../errors.ts` | `inputError, RenderError` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |
| `../xml/strict.ts` | `readXml, shownName, xmlAttribute, xmlLines, xmlPosition, XmlElement` | Import |

**Exports:**
- Interfaces: `CmmnItem`, `CmmnArrow`, `CmmnModel`
- Types: `CmmnDefinitionKind`, `CmmnKind`
- Functions: `readCmmn`
- Constants: `CMMN_NAMESPACE`, `MAX_CMMN_ITEMS`, `MAX_CMMN_ARROWS`, `MAX_CMMN_ID`, `MAX_CMMN_LABEL`

---

### `src/cmmn/render.ts` - Renders one CMMN source to SVG: the XML reader, the mapper, the DOT writer, then the graph stage with its

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./di.ts` | `drawLayout` | Import |
| `../graph/dot.ts` | `modelDotToSvg` | Import |
| `./dot.ts` | `cmmnToDot` | Import |
| `./model.ts` | `readCmmn` | Import |

**Exports:**
- Interfaces: `CmmnSvg`
- Functions: `renderCmmnSvg`

---

### `src/cmmn/structure.ts` - The graph of a case plan model. The case plan model, each plan item and each case file item is a node. The case plan

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../structure/types.ts` | `STRUCTURE_VERSION, GraphEdge, GraphGroup, GraphNode, GraphStructure` | Import |
| `./dot.ts` | `arrowLabel` | Import |
| `./model.ts` | `CmmnItem, CmmnModel` | Import (type-only) |

**Exports:**
- Functions: `cmmnToGraph`

---

<a id="dataset-dependencies"></a>

## Dataset Dependencies

### `src/dataset/render.ts` - render module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/input.ts` | `browserPathOf, isImageFormat, readQuality` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../fits/image.ts` | `checkImageMemory` | Import |
| `../fits/png.ts` | `writeRgbPng` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `../fits/backend-image.ts` | `*` | Import |
| `../svg/safe.ts` | `*` | Import |
| `../mermaid/browser.ts` | `*` | Import |
| `../plot/backend-svg.ts` | `*` | Import |
| `../plot/backend-png.ts` | `*` | Import |
| `../browser/backend-svg-image.ts` | `*` | Import |
| `../plot/backend-pdf.ts` | `*` | Import |
| `../plot/backend-html.ts` | `*` | Import |

**Exports:**
- Interfaces: `DatasetVariable`
- Functions: `renderDataset`

---

<a id="dicom-dependencies"></a>

## Dicom Dependencies

### `src/dicom/backend.ts` - backend module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/input.ts` | `browserPathOf, isImageFormat, readQuality` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../fits/backend-image.ts` | `pngInSvg` | Import |
| `../fits/png.ts` | `writeGreyPng, writeRgbPng` | Import |
| `../mermaid/browser.ts` | `drawSvgToImage` | Import |
| `../structure/write.ts` | `writeStructure` | Import |
| `../svg/safe.ts` | `sanitizeSvg` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./reader.ts` | `readDicom, imagePixels` | Import |

**Exports:**
- Functions: `render`

---

### `src/dicom/reader.ts` - reader module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../option-limits.ts` | `MAX_FRAMES` | Import |
| `../structure/types.ts` | `STRUCTURE_VERSION, DicomStructure` | Import |
| `../option-limits.ts` | `MAX_FRAMES` | Re-export |

**Exports:**
- Interfaces: `DicomImage`
- Functions: `readDicom`, `imagePixels`
- Re-exports: `MAX_FRAMES`

---

<a id="dmn-dependencies"></a>

## Dmn Dependencies

### `src/dmn/backend-json.ts` - Renders one DMN source to json: the `decision` schema of the structure output. The output runs no layout and loads

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../structure/write.ts` | `joinWarnings, writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./model.ts` | `readDmn` | Import |
| `./render.ts` | `readDmnDataOptions, selectDmnDecision` | Import |
| `./structure.ts` | `dmnToStructure` | Import |

**Exports:**
- Functions: `render`

---

### `src/dmn/backend-md.ts` - Renders one DMN source to a Markdown document: each decision table as a pipe table, and the list of the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./md.ts` | `dmnMarkdownOutput, writeDmnMarkdown` | Import |
| `./model.ts` | `readDmn` | Import |
| `./render.ts` | `readDmnDataOptions, selectDmnDecision` | Import |

**Exports:**
- Functions: `render`

---

### `src/dmn/backend-pdf.ts` - Renders one DMN source to pdf: the SVG of the view, then the pdf of that SVG in the browser stage. The page of a

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/input.ts` | `MAX_SIDE` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../mermaid/browser.ts` | `drawSvgToPdf` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `renderDmnSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/dmn/backend-png.ts` - Renders one DMN source to PNG: the SVG of the view, then the raster stage. The option scale multiplies the pixel

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/backend-png.ts` | `renderSvgStageToPng` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `renderDmnSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/dmn/backend-svg.ts` - backend-svg module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `../graph/text.ts` | `sourceText` | Import |
| `./render.ts` | `renderDmnSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/dmn/dot.ts` - The DOT writer of the DMN requirements diagram. Each identifier of the DOT text is a number of the engine. Each name

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `escapeDot` | Import |
| `./model.ts` | `DmnModel, DmnNodeKind, DmnRequirementKind` | Import (type-only) |

**Exports:**
- Functions: `dmnToDot`

---

### `src/dmn/index.ts` - The public surface of the DMN stage. The surface holds the mapper of the DMN subset, the DOT writer of the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./model.ts` | `readDmn, DMN_NAMESPACES, MAX_DMN_CELL, MAX_DMN_COLUMNS, MAX_DMN_RULES, DmnInput, DmnModel, DmnNode, DmnNodeKind, DmnOutput, DmnRequirement, DmnRequirementKind, DmnRule, DmnTable, DmnVersion` | Re-export |
| `./dot.ts` | `dmnToDot` | Re-export |
| `./table.ts` | `drawDmnTable, textUnits, wrapCell, CELL_CAP, CELL_LINES, DmnTableDrawing, WrappedCell` | Re-export |
| `./structure.ts` | `dmnToStructure` | Re-export |
| `./md.ts` | `dmnMarkdownOutput, escapeDmnMarkdown, writeDmnMarkdown` | Re-export |
| `./render.ts` | `renderDmnSvg, readDmnOptions, readDmnDataOptions, selectDmnDecision, DMN_VIEWS, DECISION_MAX, DmnOptions, DmnSvg, DmnView` | Re-export |

**Exports:**
- Re-exports:

  ```text
  readDmn, DMN_NAMESPACES, MAX_DMN_CELL, MAX_DMN_COLUMNS, MAX_DMN_RULES, DmnInput, DmnModel, DmnNode,
  DmnNodeKind, DmnOutput, DmnRequirement, DmnRequirementKind, DmnRule, DmnTable, DmnVersion, dmnToDot,
  drawDmnTable, textUnits, wrapCell, CELL_CAP, CELL_LINES, DmnTableDrawing, WrappedCell,
  dmnToStructure, dmnMarkdownOutput, escapeDmnMarkdown, writeDmnMarkdown, renderDmnSvg,
  readDmnOptions, readDmnDataOptions, selectDmnDecision, DMN_VIEWS, DECISION_MAX, DmnOptions, DmnSvg,
  DmnView
  ```


---

### `src/dmn/md.ts` - The Markdown writer of a DMN file: a heading with the name of the definitions, one pipe table for each decision

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `buffer` | `Buffer` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../svg/safe.ts` | `FORBIDDEN_CHAR_WARNING, xmlSafe` | Import |
| `./model.ts` | `DmnModel, DmnNode, DmnNodeKind, DmnTable` | Import (type-only) |

**Exports:**
- Functions: `escapeDmnMarkdown`, `writeDmnMarkdown`, `dmnMarkdownOutput`

---

### `src/dmn/model.ts` - The DMN mapper. It reads the tree of the XML reader and gives the model of the file: the nodes and the requirements

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../xml/omissions.ts` | `omittedElements` | Import |
| `../diagnostics.ts` | `addWarning, WarningKinds` | Import |
| `../errors.ts` | `stageError, ErrorLimit` | Import |
| `../xml/strict.ts` | `readXml, shownName, xmlAttribute, xmlLines, xmlPosition, XmlElement` | Import |

**Exports:**
- Interfaces: `DmnInput`, `DmnOutput`, `DmnRule`, `DmnTable`, `DmnNode`, `DmnRequirement`, `DmnModel`
- Types: `DmnVersion`, `DmnNodeKind`, `DmnRequirementKind`
- Functions: `readDmn`
- Constants: `DMN_NAMESPACES`, `MAX_DMN_RULES`, `MAX_DMN_COLUMNS`, `MAX_DMN_CELL`

---

### `src/dmn/render.ts` - Reads the options of a data output of a DMN source: the pair `json` or `md`. The one option is `decision`. A bad

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../graph/dot.ts` | `modelDotToSvg` | Import |
| `../options.ts` | `DECISION_MAX, DMN_VIEWS` | Import |
| `../svg/safe.ts` | `sanitizeSvg` | Import |
| `../xml/strict.ts` | `shownName` | Import |
| `./dot.ts` | `dmnToDot` | Import |
| `./model.ts` | `readDmn, DmnModel, DmnNode` | Import |
| `./table.ts` | `drawDmnTable` | Import |

**Exports:**
- Interfaces: `DmnOptions`, `DmnSvg`
- Types: `DmnView`
- Functions: `readDmnOptions`, `readDmnDataOptions`, `selectDmnDecision`, `renderDmnSvg`

---

### `src/dmn/structure.ts` - The mapper from the model of a DMN file to the `decision` schema of the structure output. The output holds the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../structure/types.ts` | `STRUCTURE_VERSION, DecisionNode, DecisionStructure, DecisionTable` | Import |
| `./model.ts` | `DmnModel, DmnNode, DmnNodeKind` | Import (type-only) |

**Exports:**
- Functions: `dmnToStructure`

---

### `src/dmn/table.ts` - The layout and the SVG writer of a DMN decision table. The layout is a grid: one column for the rule numbers, then

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../svg/safe.ts` | `escapeXml` | Import |
| `./model.ts` | `DmnTable` | Import (type-only) |

**Exports:**
- Interfaces: `DmnTableDrawing`, `WrappedCell`
- Functions: `textUnits`, `wrapCell`, `drawDmnTable`
- Constants: `CELL_CAP`, `CELL_LINES`

---

<a id="dxf-dependencies"></a>

## Dxf Dependencies

### `src/dxf/backend-json.ts` - The drawing schema of one drawing: the units, the header box, the layers, the blocks, the entity counts by kind and

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../structure/types.ts` | `STRUCTURE_VERSION, DrawingBox, DrawingStructure` | Import |
| `../structure/write.ts` | `joinWarnings, writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./draw.ts` | `finiteBox` | Import |
| `./expand.ts` | `expandDrawing` | Import |
| `./reader.ts` | `readDxf, unitName, DxfDrawing` | Import |

**Exports:**
- Functions: `dxfToDrawing`, `render`

---

### `src/dxf/backend-pdf.ts` - Renders one DXF source to pdf: the SVG of the drawing, then the pdf of that SVG in the browser stage. The page has

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../mermaid/browser.ts` | `drawSvgToPdf` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `readDxfPage, renderDxfSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/dxf/backend-png.ts` - Renders one DXF source to PNG: the SVG of the drawing, then the raster stage at the option scale. The raster stage

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/backend-png.ts` | `readScale, svgDocumentToPng` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `readDxfPage, renderDxfSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/dxf/backend-svg.ts` - backend-svg module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `readDxfPage, renderDxfSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/dxf/binary.ts` - binary module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `isRenderError, RenderError, RenderErrorCode, ErrorLimit` | Import |
| `./reader.ts` | `DxfGroup` | Import (type-only) |

**Exports:**
- Classes: `DxfByteError`
- Functions: `isBinaryDxf`, `atByteOffset`, `binaryGroups`

---

### `src/dxf/draw.ts` - The page and the SVG writer of the DXF stage. The writer puts each coordinate on the page itself, so the stroke

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../svg/safe.ts` | `escapeXml` | Import |
| `./expand.ts` | `DxfShape` | Import (type-only) |
| `./geometry.ts` | `cubicRange` | Import |

**Exports:**
- Interfaces: `Box`, `DxfPage`, `DxfSvgDrawing`
- Functions: `shapesBox`, `finiteBox`, `drawDxf`
- Constants: `DXF_MARGIN`, `DXF_DEFAULT_WIDTH`, `DXF_MIN_SIDE`, `DXF_MAX_SIDE`

---

### `src/dxf/expand.ts` - The block expansion of the DXF stage: the entities of a drawing become shapes in the coordinates of the drawing.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./binary.ts` | `atByteOffset` | Import |
| `../errors.ts` | `inputError, RenderError` | Import |
| `./geometry.ts` | `bulgeArc, ellipseCubics, IDENTITY, insertMatrix, multiply, sweepBetween, Matrix` | Import |
| `./reader.ts` | `BY_LAYER, DxfBlock, DxfDrawing, DxfEntity, DxfVertex` | Import |

**Exports:**
- Interfaces: `PathShape`, `TextShape`, `Expansion`
- Types: `DxfShape`
- Functions: `colourOf`, `checkBlocks`, `expandDrawing`
- Constants: `MAX_DXF_DEPTH`, `MAX_DXF_EXPANSION`, `MAX_DXF_TEXT_BYTES`

---

### `src/dxf/geometry.ts` - The geometry of the DXF stage: the arc of a bulge, the cubic curves of an arc of an ellipse, the box of a cubic

**Exports:**
- Interfaces: `Arc`
- Types: `Matrix`
- Functions: `bulgeArc`, `sweepBetween`, `ellipseCubics`, `cubicRange`, `multiply`, `insertMatrix`
- Constants: `IDENTITY`

---

### `src/dxf/index.ts` - The public surface of the DXF stage. The surface holds the reader of ASCII and binary DXF, the block expansion, the arc

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./reader.ts` | `readDxf, recordReader, unitName, DXF_KINDS, DXF_UNITS, MAX_DXF_BLOCKS, MAX_DXF_ENTITIES, MAX_DXF_GROUPS, MAX_DXF_KINDS, MAX_DXF_LAYERS, MAX_DXF_NAME_CHARS, MAX_DXF_TEXT_CHARS, MAX_DXF_VERTICES, DxfBlock, DxfDrawing, DxfEntity, DxfGroup, DxfLayer, DxfRecord, DxfVertex, KindCount` | Re-export |
| `./text.ts` | `decodeMtext, decodeText` | Re-export |
| `./geometry.ts` | `bulgeArc, cubicRange, ellipseCubics, insertMatrix, multiply, sweepBetween, Arc, Matrix` | Re-export |
| `./expand.ts` | `checkBlocks, colourOf, expandDrawing, MAX_DXF_DEPTH, MAX_DXF_EXPANSION, DxfShape, Expansion, PathShape, TextShape` | Re-export |
| `./draw.ts` | `drawDxf, finiteBox, shapesBox, DXF_DEFAULT_WIDTH, DXF_MARGIN, DXF_MAX_SIDE, DXF_MIN_SIDE, Box, DxfPage, DxfSvgDrawing` | Re-export |
| `./render.ts` | `readDxfPage, renderDxfSvg, DxfRenderOptions, DxfSvg` | Re-export |
| `./backend-json.ts` | `dxfToDrawing` | Re-export |

**Exports:**
- Re-exports:

  ```text
  readDxf, recordReader, unitName, DXF_KINDS, DXF_UNITS, MAX_DXF_BLOCKS, MAX_DXF_ENTITIES,
  MAX_DXF_GROUPS, MAX_DXF_KINDS, MAX_DXF_LAYERS, MAX_DXF_NAME_CHARS, MAX_DXF_TEXT_CHARS,
  MAX_DXF_VERTICES, DxfBlock, DxfDrawing, DxfEntity, DxfGroup, DxfLayer, DxfRecord, DxfVertex,
  KindCount, decodeMtext, decodeText, bulgeArc, cubicRange, ellipseCubics, insertMatrix, multiply,
  sweepBetween, Arc, Matrix, checkBlocks, colourOf, expandDrawing, MAX_DXF_DEPTH, MAX_DXF_EXPANSION,
  DxfShape, Expansion, PathShape, TextShape, drawDxf, finiteBox, shapesBox, DXF_DEFAULT_WIDTH,
  DXF_MARGIN, DXF_MAX_SIDE, DXF_MIN_SIDE, Box, DxfPage, DxfSvgDrawing, readDxfPage, renderDxfSvg,
  DxfRenderOptions, DxfSvg, dxfToDrawing
  ```


---

### `src/dxf/reader.ts` - The reader of text and binary DXF of the design section "DXF". The reader is one loop across the lines of the source, wi

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./binary.ts` | `atByteOffset, binaryGroups` | Import |
| `../errors.ts` | `inputError, RenderError` | Import |
| `./text.ts` | `decodeMtext, decodeText` | Import |

**Exports:**
- Interfaces: `DxfGroup`, `DxfRecord`, `DxfLayer`, `DxfVertex`, `DxfBlock`, `KindCount`, `DxfDrawing`
- Types: `DxfEntity`
- Functions: `recordReader`, `unitName`, `readDxf`
- Constants:

  ```text
  MAX_DXF_GROUPS, MAX_DXF_ENTITIES, MAX_DXF_VERTICES, MAX_DXF_LAYERS, MAX_DXF_BLOCKS, MAX_DXF_KINDS,
  MAX_DXF_NAME_CHARS, MAX_DXF_TEXT_CHARS, BY_LAYER, DXF_KINDS, DXF_UNITS
  ```


---

### `src/dxf/render.ts` - Renders one DXF source to SVG: the reader, the block expansion, the drawing, then the sanitiser of the SVG output.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../svg/safe.ts` | `FORBIDDEN_CHAR_WARNING, holdsForbiddenChar, sanitizeSvg` | Import |
| `./draw.ts` | `DXF_MAX_SIDE, DXF_MIN_SIDE, drawDxf, DxfPage` | Import |
| `./expand.ts` | `expandDrawing` | Import |
| `./reader.ts` | `readDxf` | Import |

**Exports:**
- Interfaces: `DxfRenderOptions`, `DxfSvg`
- Functions: `readDxfPage`, `renderDxfSvg`

---

### `src/dxf/text.ts` - The text routines of the DXF stage: the special codes of a TEXT and the format codes of an MTEXT. Each routine is one

**Exports:**
- Functions: `decodeText`, `decodeMtext`

---

<a id="fits-dependencies"></a>

## Fits Dependencies

### `src/fits/backend-image.ts` - Renders one image of a FITS file to webp or jpeg. The stage writes the PNG of the image first. The browser then

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `buffer` | `Buffer` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/input.ts` | `browserPathOf, isImageFormat, readQuality` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../ipynb/image.ts` | `MAX_IMAGE_BYTES, MAX_IMAGE_PIXELS, MAX_IMAGE_SIDE` | Import |
| `../mermaid/browser.ts` | `drawSvgToImage` | Import |
| `../svg/safe.ts` | `sanitizeSvg` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./content.ts` | `readContent, renderTable` | Import |
| `./render.ts` | `renderFitsPng` | Import |
| `./source.ts` | `fitsBytes` | Import |

**Exports:**
- Functions: `pngInSvg`, `render`

---

### `src/fits/backend-json.ts` - Renders a FITS file to json: the `fits` schema of the structure output, with the cards and the shape of each unit,

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../structure/write.ts` | `joinWarnings, writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./reader.ts` | `readFits` | Import |
| `./source.ts` | `fitsBytes` | Import |
| `./structure.ts` | `fitsStructure` | Import |

**Exports:**
- Functions: `render`

---

### `src/fits/backend-plot.ts` - Renders one table of a FITS file to svg, pdf or html, through the plot stage. The unit is the unit of the option

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./content.ts` | `readContent, renderTable` | Import |

**Exports:**
- Functions: `render`

---

### `src/fits/backend-png.ts` - Renders one image of a FITS file to a grey PNG. The PNG writer of the stage writes the file, so the render needs no

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./content.ts` | `readContent, renderTable` | Import |
| `./render.ts` | `renderFitsPng` | Import |
| `./source.ts` | `fitsBytes` | Import |

**Exports:**
- Functions: `render`

---

### `src/fits/cards.ts` - Reads a string that starts with the quote at `start`. Two quotes in a row are one quote of the string. The result is

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Interfaces: `FitsCard`, `ReadCard`
- Functions: `readCard`, `continueString`
- Constants: `CARD_CHARS`, `MAX_STRING_CHARS`

---

### `src/fits/content.ts` - Chooses the content of a render. The option hdu names the unit, and the kind of that unit decides: a table unit is

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./image.ts` | `chooseImage` | Import |
| `./reader.ts` | `readFits, FitsFile, FitsUnit` | Import |
| `./render.ts` | `readImageOptions` | Import |
| `./source.ts` | `fitsBytes` | Import |
| `./table-figure.ts` | `fitsTableToFigure, readTableOptions, TABLE_OPTION_NAMES` | Import |
| `./table.ts` | `isTableUnit, isTileImage` | Import |
| `../plot/backend-svg.ts` | `*` | Import |
| `../plot/backend-png.ts` | `*` | Import |
| `../plot/backend-pdf.ts` | `*` | Import |
| `../plot/backend-html.ts` | `*` | Import |
| `../browser/backend-svg-image.ts` | `*` | Import |

**Exports:**
- Types: `FitsContent`
- Functions: `chooseContent`, `readContent`, `renderTable`
- Constants: `FIGURE_FORMATS`, `IMAGE_ONLY_OPTIONS`, `TABLE_BACKEND_NAMES`

---

### `src/fits/image.ts` - Chooses the image of a render. The option hdu names the unit. Without it, the image is the first unit with two or

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./table.ts` | `isTileImage` | Import |
| `./tiles.ts` | `readTiles, tileAxes` | Import |
| `../errors.ts` | `RenderError` | Import |
| `./reader.ts` | `findCard, FitsFile, FitsUnit` | Import |

**Exports:**
- Interfaces: `ImageChoice`, `ChoiceOptions`, `PlaneValues`
- Functions: `chooseImage`, `checkImageMemory`, `readPlane`
- Constants: `MAX_PIXELS`, `MAX_SIDE`, `WORK_BYTES_PER_PIXEL`

---

### `src/fits/index.ts` - The public surface of the FITS stage. The surface holds the card reader, the reader of the units of a file, the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./cards.ts` | `readCard, continueString, CARD_CHARS, MAX_STRING_CHARS, FitsCard` | Re-export |
| `./reader.ts` | `readFits, findCard, BLOCK_BYTES, MAX_UNITS, MAX_AXES, BITPIX_VALUES, FitsFile, FitsKind, FitsUnit` | Re-export |
| `./image.ts` | `chooseImage, checkImageMemory, readPlane, MAX_PIXELS, MAX_SIDE, WORK_BYTES_PER_PIXEL, ChoiceOptions, ImageChoice, PlaneValues` | Re-export |
| `./stretch.ts` | `percentileOf, limitsOf, stretchOf, greyOf, greyPixels, STRETCHES, LOG_FACTOR, ASINH_FACTOR, DEFAULT_PERCENTILE, Limits, LimitOptions, Stretch` | Re-export |
| `./png.ts` | `crc32, writeGreyPng` | Re-export |
| `./render.ts` | `renderFitsPng, readImageOptions, FitsImageOptions, FitsPng` | Re-export |
| `./structure.ts` | `fitsStructure` | Re-export |
| `./table.ts` | `readBinaryFormat, readAsciiFormat, readAsciiNumber, describeTable, readColumn, isDrawable, isTableUnit, isTileImage, checkTables, MAX_FIELDS, ELEMENT_BYTES, AsciiFormat, BinaryFormat, FitsColumn, FitsTable` | Re-export |
| `./table-figure.ts` | `fitsTableToFigure, readTableOptions, MAX_FITS_POINTS, FitsTableOptions` | Re-export |

**Exports:**
- Re-exports:

  ```text
  readCard, continueString, CARD_CHARS, MAX_STRING_CHARS, FitsCard, readFits, findCard, BLOCK_BYTES,
  MAX_UNITS, MAX_AXES, BITPIX_VALUES, FitsFile, FitsKind, FitsUnit, chooseImage, checkImageMemory,
  readPlane, MAX_PIXELS, MAX_SIDE, WORK_BYTES_PER_PIXEL, ChoiceOptions, ImageChoice, PlaneValues,
  percentileOf, limitsOf, stretchOf, greyOf, greyPixels, STRETCHES, LOG_FACTOR, ASINH_FACTOR,
  DEFAULT_PERCENTILE, Limits, LimitOptions, Stretch, crc32, writeGreyPng, renderFitsPng,
  readImageOptions, FitsImageOptions, FitsPng, fitsStructure, readBinaryFormat, readAsciiFormat,
  readAsciiNumber, describeTable, readColumn, isDrawable, isTableUnit, isTileImage, checkTables,
  MAX_FIELDS, ELEMENT_BYTES, AsciiFormat, BinaryFormat, FitsColumn, FitsTable, fitsTableToFigure,
  readTableOptions, MAX_FITS_POINTS, FitsTableOptions
  ```


---

### `src/fits/png.ts` - Writes a grey image of 8 bits as a PNG file. The pixels are one byte each, the top row first. The file has the

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `zlib` | `deflateSync` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../mesh/zip.ts` | `crc32` | Import |

**Exports:**
- Functions: `crc32`, `writeGreyPng`, `writeRgbPng`, `pngRows`

---

### `src/fits/reader.ts` - Reads the cards of one header from the offset to the END card. A byte outside the printable ASCII range rejects

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../option-limits.ts` | `MAX_UNITS` | Import |
| `./cards.ts` | `CARD_CHARS, continueString, readCard, FitsCard, ReadCard` | Import |
| `../option-limits.ts` | `MAX_UNITS` | Re-export |

**Exports:**
- Interfaces: `FitsUnit`, `FitsFile`
- Types: `FitsKind`
- Functions: `findCard`, `readFits`
- Constants: `BLOCK_BYTES`, `MAX_AXES`, `BITPIX_VALUES`
- Re-exports: `MAX_UNITS`

---

### `src/fits/render.ts` - Reads the options of an image. A name that is not an option of an image, and a value of the wrong kind or outside

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./table.ts` | `isTileImage` | Import |
| `./tiles.ts` | `tileWork` | Import |
| `../errors.ts` | `RenderError` | Import |
| `./image.ts` | `checkImageMemory, chooseImage, readPlane` | Import |
| `./png.ts` | `writeGreyPng` | Import |
| `./reader.ts` | `readFits` | Import |
| `./stretch.ts` | `DEFAULT_PERCENTILE, greyPixels, limitsOf, STRETCHES, Stretch` | Import |

**Exports:**
- Interfaces: `FitsImageOptions`, `FitsPng`
- Functions: `readImageOptions`, `renderFitsPng`

---

### `src/fits/rice.ts` - rice module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Functions: `decodeRice`

---

### `src/fits/source.ts` - source module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Functions: `fitsBytes`

---

### `src/fits/stretch.ts` - Builds a uniform lookup table over `[0, maxT]` with `bins` entries. Each entry stores the exact rounded grey level

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../option-limits.ts` | `STRETCHES` | Import |
| `../wasm/index.ts` | `isWasmKernelsAvailable, STRETCH_WASM_MIN_PIXELS, stretchGreyPixels` | Import |
| `../option-limits.ts` | `STRETCHES` | Re-export |

**Exports:**
- Interfaces: `Limits`, `LimitOptions`
- Types: `Stretch`
- Functions: `percentileOf`, `limitsOf`, `stretchOf`, `greyOf`, `greyPixels`
- Constants: `LOG_FACTOR`, `ASINH_FACTOR`, `DEFAULT_PERCENTILE`
- Re-exports: `STRETCHES`

---

### `src/fits/structure.ts` - The `fits` structure of a file: for each unit its index, its kind, its name, its shape, the byte count of its data

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../structure/types.ts` | `STRUCTURE_VERSION, FitsStructure` | Import |
| `../errors.ts` | `isRenderError` | Import |
| `./reader.ts` | `FitsFile, FitsUnit` | Import (type-only) |
| `./table.ts` | `describeTable, isTableUnit` | Import |

**Exports:**
- Functions: `fitsStructure`

---

### `src/fits/table-figure.ts` - Reads the selected columns of one table unit and builds a figure of the plot subset. Each y column gives one trace

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../plot/table.ts` | `barFigure, columnOf, MAX_BARS, MAX_TABLE_ROWS, TABLE_TYPES, ySelectors, TableFigure` | Import |
| `./reader.ts` | `FitsUnit` | Import (type-only) |
| `./table.ts` | `checkDrawable, columnLabel, describeTable, isDrawable, readColumn, FitsColumn` | Import |

**Exports:**
- Interfaces: `FitsTableOptions`
- Functions: `readTableOptions`, `fitsTableToFigure`
- Constants: `MAX_FITS_POINTS`, `TABLE_OPTION_NAMES`

---

### `src/fits/table.ts` - Reads the TFORM value of a binary table: an optional repeat count, which is 1 by default, and one type letter. Text

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `./cards.ts` | `FitsCard` | Import (type-only) |
| `./reader.ts` | `findCard, FitsFile, FitsUnit` | Import |

**Exports:**
- Interfaces: `BinaryFormat`, `AsciiFormat`, `FitsColumn`, `FitsTable`
- Functions:

  ```text
  readBinaryFormat, readAsciiFormat, readAsciiNumber, isTileImage, isTableUnit, describeTable,
  columnLabel, isDrawable, checkDrawable, readColumn, checkTables
  ```

- Constants: `MAX_FIELDS`, `ELEMENT_BYTES`

---

### `src/fits/tiles.ts` - tiles module

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `zlib` | `gunzipSync` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `./reader.ts` | `BITPIX_VALUES, findCard, FitsUnit` | Import |
| `./table.ts` | `describeTable, FitsColumn` | Import |
| `./rice.ts` | `decodeRice` | Import |
| `./image.ts` | `PlaneValues` | Import (type-only) |

**Exports:**
- Functions: `tileAxes`, `tileWork`, `checkTiles`, `readTiles`

---

<a id="geojson-dependencies"></a>

## Geojson Dependencies

### `src/geojson/backend-json.ts` - Renders one source of the map stage to json: the map schema of the structure output. The output runs no projection, so i

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../structure/types.ts` | `STRUCTURE_VERSION, MapStructure` | Import |
| `../structure/write.ts` | `joinWarnings, writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./project.ts` | `Projection` | Import (type-only) |
| `./reader.ts` | `GeoData` | Import (type-only) |
| `./render.ts` | `readProjection` | Import |
| `./source.ts` | `mapSourceName, readMapSource, MapSourceType` | Import |

**Exports:**
- Functions: `geoJsonToMap`, `render`

---

### `src/geojson/backend-pdf.ts` - Renders one GeoJSON source to pdf: the SVG of the map, then the pdf of that SVG in the browser stage. The page has

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../mermaid/browser.ts` | `drawSvgToPdf` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `readMapOptions, renderGeoJsonSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/geojson/backend-png.ts` - Renders one GeoJSON source to PNG: the SVG of the map, then the raster stage at the option scale. The raster stage

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/backend-png.ts` | `readScale, svgDocumentToPng` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `readMapOptions, renderGeoJsonSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/geojson/backend-svg.ts` - backend-svg module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `readMapOptions, renderGeoJsonSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/geojson/collect.ts` - The counts and the bounds that the WKT reader and the GPX mapper collect, and the end of a read. The two readers

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./reader.ts` | `GeoData, GeoFeature, GeometryType` | Import (type-only) |

**Exports:**
- Interfaces: `MapCounts`
- Functions: `newCounts`, `rangeMessage`, `addPosition`, `addSpan`, `finishMap`

---

### `src/geojson/draw.ts` - The SVG writer of a map of the design section "GeoJSON": the style of each feature, the labels, the graticule and

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../svg/safe.ts` | `escapeXml` | Import |
| `./project.ts` | `degreeLabel, fitMap, graticuleLines, graticuleStep, lineMiddle, mapBounds, mercatorY, ringCentroid, scaleBar, MapFit, Projection` | Import |
| `./reader.ts` | `GeoData, GeoFeature` | Import (type-only) |

**Exports:**
- Interfaces: `MapOptions`, `MapStyle`, `MapDrawing`
- Functions: `featureStyle`, `labelText`, `drawMap`
- Constants: `MAX_LABEL_CHARS`

---

### `src/geojson/gpx.ts` - The mapper of a GPX 1.1 source of the design section "WKT and GPX". The strict XML reader reads the text, so a

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../xml/omissions.ts` | `omittedElements` | Import |
| `../errors.ts` | `stageError, ErrorLimit` | Import |
| `../xml/strict.ts` | `readXml, xmlAttribute, xmlPosition, XmlElement` | Import |
| `./collect.ts` | `addPosition, addSpan, finishMap, newCounts, rangeMessage` | Import |
| `./reader.ts` | `MAX_FEATURES, MAX_LINE_POSITIONS, MAX_POSITIONS, GeoData, GeoFeature, GeoShape` | Import |

**Exports:**
- Functions: `readGpx`
- Constants: `GPX_NAMESPACE`, `MAX_GPX_ELEMENTS`

---

### `src/geojson/index.ts` - The public surface of the GeoJSON stage. The surface holds the reader of a GeoJSON text, the projections and the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./reader.ts` | `readGeoJson, GEOMETRY_TYPES, MAX_COLLECTION_NESTING, MAX_FEATURES, MAX_LINE_POSITIONS, MAX_POSITIONS, MAX_PROPERTY_NAME_CHARS, GeoBounds, GeoData, GeoFeature, GeoShape, GeometryType` | Re-export |
| `./project.ts` | `fitMap, graticuleLines, graticuleStep, lineMiddle, mapBounds, mercatorY, projectX, projectY, ringCentroid, scaleBar, EARTH_RADIUS_KM, KM_PER_UNIT, MAX_MAP_SIDE, MERCATOR_MAX_LAT, MIN_MAP_SIDE, MapFit, PageBox, Projection` | Re-export |
| `./draw.ts` | `drawMap, featureStyle, labelText, MAX_LABEL_CHARS, MapDrawing, MapOptions, MapStyle` | Re-export |
| `./render.ts` | `readMapOptions, readProjection, renderGeoJsonSvg, GeoJsonSvg` | Re-export |
| `../options.ts` | `GEOJSON_PROJECTIONS` | Re-export |
| `./backend-json.ts` | `geoJsonToMap` | Re-export |
| `./wkt.ts` | `readWkt, MAX_WKT_NUMBER_CHARS` | Re-export |
| `./gpx.ts` | `readGpx, GPX_NAMESPACE, MAX_GPX_ELEMENTS` | Re-export |
| `./source.ts` | `mapSourceName, readMapSource, MAP_SOURCE_TYPES, MapSourceType` | Re-export |

**Exports:**
- Re-exports:

  ```text
  readGeoJson, GEOMETRY_TYPES, MAX_COLLECTION_NESTING, MAX_FEATURES, MAX_LINE_POSITIONS,
  MAX_POSITIONS, MAX_PROPERTY_NAME_CHARS, GeoBounds, GeoData, GeoFeature, GeoShape, GeometryType,
  fitMap, graticuleLines, graticuleStep, lineMiddle, mapBounds, mercatorY, projectX, projectY,
  ringCentroid, scaleBar, EARTH_RADIUS_KM, KM_PER_UNIT, MAX_MAP_SIDE, MERCATOR_MAX_LAT, MIN_MAP_SIDE,
  MapFit, PageBox, Projection, drawMap, featureStyle, labelText, MAX_LABEL_CHARS, MapDrawing,
  MapOptions, MapStyle, readMapOptions, readProjection, renderGeoJsonSvg, GeoJsonSvg,
  GEOJSON_PROJECTIONS, geoJsonToMap, readWkt, MAX_WKT_NUMBER_CHARS, readGpx, GPX_NAMESPACE,
  MAX_GPX_ELEMENTS, mapSourceName, readMapSource, MAP_SOURCE_TYPES, MapSourceType
  ```


---

### `src/geojson/project.ts` - The numeric routines of a map of the design section "GeoJSON": the two projections, the bounds, the fit to the page,

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../options.ts` | `GEOJSON_PROJECTIONS` | Import (type-only) |
| `./reader.ts` | `GeoBounds` | Import (type-only) |
| `../option-limits.ts` | `MAX_MAP_SIDE, MIN_MAP_SIDE` | Re-export |

**Exports:**
- Interfaces: `PageBox`, `MapFit`
- Types: `Projection`
- Functions:

  ```text
  mercatorY, projectX, projectY, mapBounds, fitMap, graticuleStep, graticuleLines, degreeLabel,
  roundLength, scaleBar, ringCentroid, lineMiddle
  ```

- Constants: `MERCATOR_MAX_LAT`, `EARTH_RADIUS_KM`, `KM_PER_UNIT`
- Re-exports: `MAX_MAP_SIDE`, `MIN_MAP_SIDE`

---

### `src/geojson/reader.ts` - The reader of a GeoJSON text (RFC 7946) of the design section "GeoJSON". A linear scan checks the nesting of the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError, stageError, ErrorLimit` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |
| `../option-limits.ts` | `MAX_PROPERTY_NAME_CHARS` | Import |
| `../option-limits.ts` | `MAX_PROPERTY_NAME_CHARS` | Re-export |

**Exports:**
- Interfaces: `GeoShape`, `GeoFeature`, `GeoBounds`, `GeoData`
- Types: `GeometryType`
- Functions: `readGeoJson`
- Constants: `MAX_FEATURES`, `MAX_POSITIONS`, `MAX_LINE_POSITIONS`, `MAX_COLLECTION_NESTING`, `GEOMETRY_TYPES`
- Re-exports: `MAX_PROPERTY_NAME_CHARS`

---

### `src/geojson/render.ts` - Reads the options of a map drawing: `projection`, `width`, `height`, `label`, `graticule` and `scaleBar`. A bad

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../options.ts` | `GEOJSON_PROJECTIONS` | Import |
| `../svg/safe.ts` | `FORBIDDEN_CHAR_WARNING, holdsForbiddenChar, sanitizeSvg` | Import |
| `./draw.ts` | `drawMap, MapOptions` | Import |
| `./project.ts` | `MAX_MAP_SIDE, MIN_MAP_SIDE, Projection` | Import |
| `./reader.ts` | `MAX_PROPERTY_NAME_CHARS` | Import |
| `./source.ts` | `readMapSource` | Import |

**Exports:**
- Interfaces: `GeoJsonSvg`
- Functions: `readProjection`, `readMapOptions`, `renderGeoJsonSvg`

---

### `src/geojson/source.ts` - The readers of the map stage, by input type. The types `wkt` and `gpx` share the stage of `geojson`: each reader

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./gpx.ts` | `readGpx` | Import |
| `./reader.ts` | `readGeoJson, GeoData` | Import |
| `./wkt.ts` | `readWkt` | Import |

**Exports:**
- Types: `MapSourceType`
- Functions: `readMapSource`, `mapSourceName`
- Constants: `MAP_SOURCE_TYPES`

---

### `src/geojson/wkt.ts` - The reader of a Well-Known Text source of the design section "WKT and GPX". The reader makes one pass over the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `stageError, ErrorLimit` | Import |
| `../scan-work.ts` | `count` | Import |
| `../xml/strict.ts` | `shownName` | Import |
| `./collect.ts` | `addPosition, addSpan, finishMap, newCounts, rangeMessage` | Import |
| `./reader.ts` | `MAX_COLLECTION_NESTING, MAX_FEATURES, MAX_LINE_POSITIONS, MAX_POSITIONS, GeoData, GeoFeature, GeoShape, GeometryType` | Import |

**Exports:**
- Functions: `readWkt`
- Constants: `MAX_WKT_NUMBER_CHARS`

---

<a id="graph-dependencies"></a>

## Graph Dependencies

### `src/graph/backend-json.ts` - Renders dot to json: the graph schema of the structure output. The backend takes no options, so any option is an

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../structure/write.ts` | `joinWarnings, writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./dot.ts` | `dotToGraph` | Import |
| `./text.ts` | `sourceText` | Import |

**Exports:**
- Functions: `render`

---

### `src/graph/backend-pdf.ts` - backend-pdf module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `../mermaid/browser.ts` | `drawSvgToPdf` | Import |
| `./dot.ts` | `dotToSvg` | Import |
| `./text.ts` | `sourceText` | Import |

**Exports:**
- Functions: `render`

---

### `src/graph/backend-png.ts` - Rasterizes one SVG document to PNG at the given scale. The font follows render: the rasterFont setting when set,

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `fs` | `readFileSync, statSync` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/input.ts` | `MAX_SCALE` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../assets.ts` | `bundledFontPathIn` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./dot.ts` | `dotToSvg` | Import |
| `./text.ts` | `sourceText` | Import |
| `../raster/index.ts` | `isFontFile, svgToPng` | Import |
| `../raster/warnings.ts` | `rasterWarnings` | Import |

**Exports:**
- Functions: `readScale`, `readCappedScale`, `render`, `renderPng`, `svgDocumentToPng`, `renderSvgStageToPng`

---

### `src/graph/backend-svg.ts` - backend-svg module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./dot.ts` | `dotToSvg` | Import |
| `./text.ts` | `sourceText` | Import |

**Exports:**
- Functions: `render`

---

### `src/graph/dot-nesting.ts` - The nesting scan of a DOT source (design section "The nesting limit of a DOT source"). Graphviz WASM has a small

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../nesting.ts` | `nestingError` | Import |

**Exports:**
- Functions: `scanDotNesting`, `scanModelDotNesting`
- Constants: `DOT_MAX_NESTING`, `DOT_MAX_RECORD_NESTING`, `MODEL_DOT_MAX_NESTING`

---

### `src/graph/dot.ts` - The Graphviz module of the engine `nop`, apart from the module of each drawing. The engine `nop` sets a global flag

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../diagnostics.ts` | `addWarning, MAX_WARNING_CODE_POINTS, returnedText` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../svg/safe.ts` | `FORBIDDEN_CHAR_WARNING, sanitizeSvg, xmlSafe` | Import |
| `../structure/types.ts` | `GraphStructure` | Import (type-only) |
| `./dot-nesting.ts` | `scanDotNesting, scanModelDotNesting` | Import |
| `./image.ts` | `stripImageAttributes` | Import |
| `./structure.ts` | `graphOfDotJson` | Import |

**Exports:**
- Interfaces: `DotSvgResult`, `DotGraphResult`
- Types: `LayoutEngine`
- Functions: `checkDot`, `dotToGraph`, `dotToSvg`, `modelDotToSvg`

---

### `src/graph/image.ts` - Removes each image and stylesheet attribute of a DOT source, each font name with a character outside FONT_NAME and

**Exports:**
- Interfaces: `ImageRemoval`, `StripResult`
- Functions: `stripImageAttributes`

---

### `src/graph/index.ts` - Package entry point for graph (re-exports 7 symbols)

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./dot.ts` | `checkDot, dotToGraph, dotToSvg` | Re-export |
| `./dot.ts` | `DotGraphResult, DotSvgResult, LayoutEngine` | Re-export (type-only) |
| `./structure.ts` | `graphOfDotJson` | Re-export |

**Exports:**
- Re-exports: `checkDot`, `dotToGraph`, `dotToSvg`, `DotGraphResult`, `DotSvgResult`, `LayoutEngine`, `graphOfDotJson`

---

### `src/graph/structure.ts` - The attributes of Graphviz that hold a position or a size. The structure output gives no layout, so these names are

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../structure/types.ts` | `STRUCTURE_VERSION, GraphEdge, GraphGroup, GraphNode, GraphStructure` | Import |

**Exports:**
- Functions: `graphOfDotJson`

---

### `src/graph/text.ts` - text module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../svg/safe.ts` | `xmlSafe` | Import |

**Exports:**
- Functions: `sourceText`, `escapeDot`, `escapeRecord`

---

<a id="hdf5-dependencies"></a>

## Hdf5 Dependencies

### `src/hdf5/backend.ts` - backend module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../dataset/render.ts` | `renderDataset` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../structure/write.ts` | `writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./reader.ts` | `readHdf5` | Import |

**Exports:**
- Functions: `render`

---

### `src/hdf5/objects.ts` - objects module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Classes: `Bytes`, `HdfFile`
- Interfaces: `Message`
- Functions: `bad`, `unsupported`, `bounded`

---

### `src/hdf5/reader.ts` - reader module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./objects.ts` | `bad, bounded, Bytes, HdfFile, unsupported, Message` | Import |
| `./storage.ts` | `numeric, product, storage` | Import |

**Exports:**
- Functions: `readHdf5`

---

### `src/hdf5/storage.ts` - storage module

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `zlib` | `inflateSync` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./objects.ts` | `bad, bounded, Bytes, HdfFile, unsupported` | Import |

**Exports:**
- Interfaces: `Budget`
- Functions: `numeric`, `product`, `storage`

---

<a id="html-dependencies"></a>

## Html Dependencies

### `src/html/address.ts` - The one table of the addresses that the image fetcher refuses. It holds the IANA special-purpose ranges of IPv4 and

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `net` | `isIP` |

**Exports:**
- Interfaces: `BlockedRange`
- Functions: `isBlockedAddress`
- Constants: `BLOCKED_IPV4`, `BLOCKED_IPV6`

---

### `src/html/backend-md.ts` - backend-md module

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `dns/promises` | `lookup` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `../errors.ts` | `RenderError` | Import |
| `../browser/input.ts` | `browserPathOf, blockedWarnings` | Import |
| `../browser/render.ts` | `renderHtmlPage` | Import |
| `./md.ts` | `convertPage` | Import |
| `./fetch-image.ts` | `createImageFetcher` | Import |

**Exports:**
- Functions: `render`

---

### `src/html/convert.ts` - The warning of a footnote whose text starts with a URL that the link rule refuses. A Markdown reader with no footnotes

**External Dependencies:**
| Package | Import |
|---------|--------|
| `parse5` | `parse, DefaultTreeAdapterMap` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../diagnostics.ts` | `addWarning` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |
| `../scan-work.ts` | `countRead, indexFrom` | Import |
| `../svg/safe.ts` | `escapeXml, imageUrlAllowed, linkUrlAllowed, sanitizeSvg` | Import |

**Exports:**
- Interfaces: `Asset`, `ConvertOptions`, `AssetCounter`, `ConvertResult`
- Functions: `prescanHtmlDepth`, `checkHtmlDepth`, `isDropped`, `convertHtml`, `htmlToMarkdown`

---

### `src/html/fetch-image.ts` - Checks the scheme and the host before the request. An IP address is checked here, because a connection to an IP

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `http` | `request, IncomingMessage` |
| `https` | `request` |
| `net` | `isIP, LookupFunction` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./images.ts` | `FetchedImage, FetchImage` | Import (type-only) |
| `../timer.ts` | `timeoutSignal` | Import |
| `./address.ts` | `isBlockedAddress` | Import |

**Exports:**
- Interfaces: `ImageFetcherOptions`
- Types: `LookupAll`
- Functions: `createImageFetcher`

---

### `src/html/images.ts` - images module

**Exports:**
- Interfaces: `FetchedImage`
- Types: `FetchImage`
- Functions: `isDataUrl`, `decodeDataUrl`, `extensionForMime`

---

### `src/html/index.ts` - Package entry point for html (re-exports 1 symbols)

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./convert.ts` | `htmlToMarkdown` | Re-export |

**Exports:**
- Re-exports: `htmlToMarkdown`

---

### `src/html/md.ts` - The bytes of an SVG image after the SVG sanitiser, with its warnings, or the reason that the image is not saved. An

**External Dependencies:**
| Package | Import |
|---------|--------|
| `parse5` | `parse, serialize, DefaultTreeAdapterMap` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../diagnostics.ts` | `addWarning, cappedWarnings` | Import |
| `./convert.ts` | `checkHtmlDepth, convertHtml, prescanHtmlDepth, isDropped, AssetCounter` | Import |
| `./images.ts` | `decodeDataUrl, extensionForMime, isDataUrl, FetchImage` | Import |
| `../config.ts` | `NetworkPolicy` | Import (type-only) |
| `../errors.ts` | `RenderError` | Import |
| `../svg/safe.ts` | `sanitizeSvg` | Import |
| `../types.ts` | `RenderAsset` | Import (type-only) |

**Exports:**
- Interfaces: `PageOptions`, `PageResult`
- Functions: `inPool`, `convertPage`
- Constants: `IMAGE_CONCURRENCY`

---

<a id="entry-dependencies"></a>

## Entry Dependencies

### `src/index.ts` - Checks one source with the reader of its stage and returns the diagnostics. The call makes no output. A fault of

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./config.ts` | `ConfigDeps, SciengConfig` | Import (type-only) |
| `./diagnostics.ts` | `returnedError` | Import |
| `./errors.ts` | `isRenderError` | Import |
| `./types.ts` | `Capability, CheckRequest, CheckResult, RenderInputType, OutputFormat, RenderRequest, RenderResult, RenderSettled, TypedRenderRequest` | Import (type-only) |
| `./errors.ts` | `RenderError, RENDER_ERROR_CODES, RenderErrorCode` | Re-export |
| `./diagnostics.ts` | `DIAGNOSTIC_CODES, Diagnostic, DiagnosticCode, DiagnosticSeverity` | Re-export |
| `./sarif.ts` | `toSarif, SarifLocation, SarifLog, SarifOptions, SarifResult, SarifRule` | Re-export |
| `./options.ts` | `OPTION_TABLE, BooleanSpec, EnumSpec, NumberSpec, OptionSpec, OptionsFor, OptionsOf, PairKey, StringSpec` | Re-export |
| `./structure/types.ts` | `STRUCTURE_VERSION, DecisionEdge, DecisionInput, DecisionNode, DecisionOutput, DecisionRule, DecisionStructure, DecisionTable, DrawingBox, DrawingKindCount, DrawingLayer, DrawingStructure, GraphEdge, GraphGroup, GraphNode, FitsCardStructure, FitsStructure, FitsUnitStructure, CdfAttributeStructure, CdfEntryStructure, LasHeader, LasStructure, PlySummary, DicomStructure, CdfStructure, DatasetStructure, DatasetAttribute, CdfVariableStructure, GraphStructure, LeanStructure, YamlStructure, MdzStructure, PlotAxis, PlotStructure, PlotTrace, RecordField, RecordsStructure, SequenceActor, SequenceMessage, SequenceNote, SequenceStructure, SolidNode, SolidStructure, TreeNode, TreeStructure, MapStructure, Structure, StructureRecord, WaveformScope, WaveformSignal, WaveformStructure, WaveformVariable, MoleculeAtomEntry, MoleculeCellEntry, MoleculeStructure` | Re-export |
| `./interchange/basic-routes.ts` | `MODEL_BASIC_FORMATS, modelBasicRoutes, ModelBasicFormat, ModelBasicRoute` | Re-export |
| `./interchange/files.ts` | `packSourceFile, unpackSourceFile, SourceFormat` | Re-export |
| `./structure/schemas.ts` | `STRUCTURE_SCHEMAS` | Re-export |
| `./config.ts` | `SciengConfig, NetworkPolicy` | Re-export (type-only) |
| `./types.ts` | `INPUT_TYPES, MODEL_INPUT_TYPES, RenderInputType, BINARY_INPUT_TYPES, OUTPUT_FORMATS, InputType, OutputFormat, RenderOptions, RenderRequest, TypedRenderRequest, RenderResult, RenderSettled, RenderAsset, CheckRequest, CheckResult, Capability, CapabilityRoute` | Re-export |
| `./core.ts` | `*` | Import |
| `./registry.ts` | `*` | Import |
| `./config.ts` | `*` | Import |

**Exports:**
- Functions: `render`, `check`, `renderAll`, `capabilities`, `loadConfig`
- Re-exports:

  ```text
  RenderError, RENDER_ERROR_CODES, RenderErrorCode, DIAGNOSTIC_CODES, Diagnostic, DiagnosticCode,
  DiagnosticSeverity, toSarif, SarifLocation, SarifLog, SarifOptions, SarifResult, SarifRule,
  OPTION_TABLE, BooleanSpec, EnumSpec, NumberSpec, OptionSpec, OptionsFor, OptionsOf, PairKey,
  StringSpec, STRUCTURE_VERSION, DecisionEdge, DecisionInput, DecisionNode, DecisionOutput,
  DecisionRule, DecisionStructure, DecisionTable, DrawingBox, DrawingKindCount, DrawingLayer,
  DrawingStructure, GraphEdge, GraphGroup, GraphNode, FitsCardStructure, FitsStructure,
  FitsUnitStructure, CdfAttributeStructure, CdfEntryStructure, LasHeader, LasStructure, PlySummary,
  DicomStructure, CdfStructure, DatasetStructure, DatasetAttribute, CdfVariableStructure,
  GraphStructure, LeanStructure, YamlStructure, MdzStructure, PlotAxis, PlotStructure, PlotTrace,
  RecordField, RecordsStructure, SequenceActor, SequenceMessage, SequenceNote, SequenceStructure,
  SolidNode, SolidStructure, TreeNode, TreeStructure, MapStructure, Structure, StructureRecord,
  WaveformScope, WaveformSignal, WaveformStructure, WaveformVariable, MoleculeAtomEntry,
  MoleculeCellEntry, MoleculeStructure, MODEL_BASIC_FORMATS, modelBasicRoutes, ModelBasicFormat,
  ModelBasicRoute, packSourceFile, unpackSourceFile, SourceFormat, STRUCTURE_SCHEMAS, SciengConfig,
  NetworkPolicy, INPUT_TYPES, MODEL_INPUT_TYPES, RenderInputType, BINARY_INPUT_TYPES, OUTPUT_FORMATS,
  InputType, OutputFormat, RenderOptions, RenderRequest, TypedRenderRequest, RenderResult,
  RenderSettled, RenderAsset, CheckRequest, CheckResult, Capability, CapabilityRoute
  ```


---

<a id="interchange-dependencies"></a>

## Interchange Dependencies

### `src/interchange/backend.ts` - backend module

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `buffer` | `isUtf8` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../dxf/binary.ts` | `isBinaryDxf` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../model/index.ts` | `convertModelFile` | Import |
| `../mesh/read-ply.ts` | `isPlyPointCloud` | Import |
| `../mermaid/common.ts` | `routesToBrowser` | Import |
| `../types.ts` | `RenderInputType` | Import (type-only) |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./basic-routes.ts` | `basicVia, isBasicFormat, isNativeSource` | Import |
| `./files.ts` | `isBinarySource, packSourceFile, unpackSourceFile` | Import |

**Exports:**
- Functions: `render`

---

### `src/interchange/basic-routes.ts` - basic-routes module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../pairs.ts` | `findPair` | Import |
| `../types.ts` | `INPUT_TYPES, OUTPUT_FORMATS, InputType, OutputFormat` | Import |
| `./files.ts` | `SourceFormat` | Import (type-only) |

**Exports:**
- Interfaces: `ModelBasicRoute`
- Types: `ModelBasicFormat`
- Functions: `isNativeSource`, `isBasicFormat`, `basicVia`, `modelBasicRoutes`
- Constants: `MODEL_BASIC_FORMATS`

---

### `src/interchange/basic.ts` - Reuse a native writer with its default options inside the same worker and time budget.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../outline/rows.ts` | `jsonNumber, outlineRows` | Import |
| `../outline/views.ts` | `drawing` | Import |
| `../registry.ts` | `DEFAULT_REGISTRY, registryKey` | Import |
| `../types.ts` | `InputType` | Import (type-only) |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./files.ts` | `SourceFormat` | Import (type-only) |
| `./media.ts` | `fromSvg, pngSvg, renderMedia` | Import |
| `./documents.ts` | `*` | Import |
| `./binary.ts` | `*` | Import |

**Exports:**
- Functions: `render`

---

### `src/interchange/binary-check.ts` - binary-check module

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `zlib` | `inflateSync` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `limitError, RenderError` | Import |

**Exports:**
- Functions: `check`, `checkSize`, `inflate`

---

### `src/interchange/binary-mesh.ts` - binary-mesh module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../mesh/triangle-view.ts` | `triangleView, ReadMesh` | Import |
| `../mesh/prc-bits.ts` | `EXPONENTS` | Import |
| `../worker/protocol.ts` | `BackendSettings` | Import (type-only) |
| `./binary-check.ts` | `check, checkSize, inflate` | Import |

**Exports:**
- Functions: `meshPreview`

---

### `src/interchange/binary-page.ts` - binary-page module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `limitError` | Import |
| `../svg/safe.ts` | `escapeXml` | Import |
| `./binary-check.ts` | `check, checkSize` | Import |

**Exports:**
- Functions: `pageSvg`

---

### `src/interchange/binary-pdf.ts` - binary-pdf module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `limitError` | Import |
| `../fits/png.ts` | `pngRows, writeRgbPng` | Import |
| `../limits.ts` | `LIMITS` | Import |
| `./binary-check.ts` | `check, checkSize, inflate` | Import |
| `./binary-page.ts` | `pageSvg` | Import |
| `./media.ts` | `pngSvg` | Import |

**Exports:**
- Functions: `pdfPreview`

---

### `src/interchange/binary.ts` - binary module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerInputType, WorkerJob` | Import (type-only) |
| `./binary-check.ts` | `check, checkSize` | Import |
| `./binary-mesh.ts` | `meshPreview` | Import |
| `./binary-pdf.ts` | `pdfPreview` | Import |
| `./media.ts` | `fromSvg` | Import |

**Exports:**
- Functions: `renderBinary`

---

### `src/interchange/documents.ts` - Use the HTML and PDF page builders for a restored document. Capture the entire scrollable area, including content

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/input.ts` | `blockedWarnings, browserPathOf, DEFAULT_HEIGHT, DEFAULT_SCALE, DEFAULT_WIDTH, rasterFormatOf, readQuality` | Import |
| `../browser/page.ts` | `SVG_PAGE_POLICY, svgPageHtml` | Import |
| `../browser/render.ts` | `renderHtmlPage` | Import |
| `../diagnostics.ts` | `withAddedWarnings` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../ipynb/document.ts` | `buildNotebook` | Import |
| `../ipynb/plan.ts` | `readNotebookOptions` | Import |
| `../markdown/document.ts` | `buildDocument, DocumentPage` | Import |
| `../worker/protocol.ts` | `BackendSettings, BackendOutput, WorkerInputType, WorkerJob` | Import (type-only) |
| `./media.ts` | `pngSvg` | Import |

**Exports:**
- Functions: `renderDocument`, `captureDocument`

---

### `src/interchange/files.ts` - A full part takes 4 MiB of ASCII, within the model string limit. Only the last part can need padding.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `buffer` | `isUtf8` |
| `util` | `isDeepStrictEqual` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `limitError, RenderError` | Import |
| `../limits.ts` | `LIMITS` | Import |
| `../model/index.ts` | `convertModelFile, readModelFile, ModelFileFormat, ModelFileOutput` | Import |
| `../outline/rows.ts` | `readOutline` | Import |
| `../types.ts` | `BINARY_INPUT_TYPES, INPUT_TYPES, OUTPUT_FORMATS, InputType, OutputFormat` | Import |

**Exports:**
- Types: `SourceFormat`
- Functions: `isBinarySource`, `packSourceFile`, `unpackSourceFile`

---

### `src/interchange/media-webp.ts` - Bound the dimensions before Chromium decodes a still WebP. Skip padded metadata chunks. An extended

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `limitError, RenderError` | Import |
| `../ipynb/image.ts` | `MAX_IMAGE_PIXELS, MAX_IMAGE_SIDE, PixelSize` | Import |

**Exports:**
- Functions: `webpSize`

---

### `src/interchange/media.ts` - The SVG sanitizer accepts PNG and JPEG images. Decode WebP into a transparent PNG in a private

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/input.ts` | `browserPathOf, checkImageSize, DEFAULT_QUALITY` | Import |
| `../browser/page.ts` | `scriptJson, svgPageHtml` | Import |
| `../browser/render.ts` | `renderHtmlPage` | Import |
| `../errors.ts` | `limitError, RenderError` | Import |
| `../graph/backend-png.ts` | `svgDocumentToPng` | Import |
| `../ipynb/image.ts` | `checkImage, MAX_IMAGE_BYTES, ImageMime, PixelSize` | Import |
| `../mermaid/browser.ts` | `drawSvgToImage, drawSvgToPdf` | Import |
| `../svg/safe.ts` | `sanitizeSvg` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerInputType, WorkerJob` | Import (type-only) |
| `./media-webp.ts` | `webpSize` | Import |

**Exports:**
- Functions: `pngSvg`, `fromSvg`, `renderMedia`

---

### `src/interchange/pairs.ts` - The two outline writers also include parsed data and already have their own pairs.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../types.ts` | `INPUT_TYPES, InputType` | Import |

**Exports:**
- Functions: `sourceEntries`
- Constants: `SOURCE_PAIRS`

---

<a id="ipynb-dependencies"></a>

## Ipynb Dependencies

### `src/ipynb/ansi.ts` - Removes each ANSI escape sequence and each control character from a text of a notebook output. The tab and the line

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../scan-work.ts` | `count` | Import |

**Exports:**
- Functions: `stripAnsi`

---

### `src/ipynb/backend-html.ts` - backend-html module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./document.ts` | `buildNotebook` | Import |
| `./plan.ts` | `readNotebookOptions` | Import |

**Exports:**
- Functions: `render`

---

### `src/ipynb/backend-md.ts` - backend-md module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./markdown.ts` | `notebookMarkdown` | Import |
| `./plan.ts` | `readNotebookOptions` | Import |

**Exports:**
- Functions: `render`

---

### `src/ipynb/backend-pdf.ts` - Renders a Jupyter notebook to pdf: the page of the notebook, then the print of that page in the browser stage. The

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/input.ts` | `blockedWarnings, browserPathOf` | Import |
| `../browser/page.ts` | `SVG_PAGE_POLICY` | Import |
| `../browser/render.ts` | `renderHtmlPage` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../diagnostics.ts` | `withAddedWarnings` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./document.ts` | `buildNotebook` | Import |
| `./plan.ts` | `readNotebookOptions` | Import |

**Exports:**
- Functions: `render`

---

### `src/ipynb/document.ts` - Builds the page of a Jupyter notebook. The reader and the plan run first: each limit and each image check is done

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `isRenderError, RenderError, copyError` | Import |
| `../markdown/blocks.ts` | `drawBlock, DiagramLanguage, DrawBlock` | Import |
| `../markdown/document.ts` | `BLOCK_ERROR_CODES, bodyHtml, diagramBlocks, MAX_DIAGRAM_BLOCKS, MAX_DOCUMENT_BYTES, pageHtml, sourceAttributes, DocumentPage` | Import |
| `../markdown/inline-svg.ts` | `inlineSvg` | Import |
| `../markdown/reader.ts` | `readMarkdown, Block, CodeBlock` | Import |
| `../nesting.ts` | `stackOverflowError` | Import |
| `../svg/safe.ts` | `escapeXml` | Import |
| `../worker/protocol.ts` | `BackendSettings` | Import (type-only) |
| `./plan.ts` | `planNotebook, NotebookOptions, Part` | Import |
| `./reader.ts` | `readNotebook` | Import |

**Exports:**
- Functions: `buildNotebook`

---

### `src/ipynb/image.ts` - Checks a base64 text with the strict alphabet and decodes it. Line feeds and carriage returns between the characters

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../scan-work.ts` | `count` | Import |

**Exports:**
- Interfaces: `PixelSize`, `CheckedImage`, `DecodedBase64`
- Types: `ImageMime`
- Functions: `readBase64`, `pngSize`, `jpegSize`, `checkImage`
- Constants: `MAX_IMAGE_BYTES`, `MAX_IMAGE_SIDE`, `MAX_IMAGE_PIXELS`

---

### `src/ipynb/markdown.ts` - Writes a notebook as a Markdown text. A Markdown cell is copied as it is. A code cell becomes a fenced block with the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./plan.ts` | `IMAGE_NOT_SHOWN, planNotebook, NotebookOptions` | Import |
| `./reader.ts` | `readNotebook` | Import |

**Exports:**
- Interfaces: `NotebookMarkdown`
- Functions: `fenced`, `notebookMarkdown`

---

### `src/ipynb/plan.ts` - One part of a notebook page, in the order of the notebook. `cell` is the number of the cell, from 1. `count` is the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `isRenderError, RenderError, copyError` | Import |
| `../markdown/reader.ts` | `MAX_DOCUMENT_WARNINGS` | Import |
| `../svg/safe.ts` | `sanitizeSvg` | Import |
| `./ansi.ts` | `stripAnsi` | Import |
| `./image.ts` | `checkImage, MAX_IMAGE_BYTES, CheckedImage, ImageMime` | Import |
| `./reader.ts` | `Notebook, NotebookOutput` | Import (type-only) |

**Exports:**
- Interfaces: `NotebookOptions`, `NotebookPlan`, `WarningList`
- Types: `TextRole`, `Part`
- Functions: `warningList`, `formulaOf`, `planNotebook`, `readNotebookOptions`
- Constants: `MAX_NOTEBOOK_IMAGES`, `MAX_NOTEBOOK_IMAGE_BYTES`, `NOT_SHOWN`, `IMAGE_NOT_SHOWN`

---

### `src/ipynb/reader.ts` - Checks the nesting of a JSON text in one linear scan, before JSON.parse reads the text. Each `[` and each `{` outside

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |
| `../scan-work.ts` | `count` | Import |

**Exports:**
- Interfaces: `Notebook`
- Types: `UsedMime`, `NotebookOutput`, `NotebookCell`
- Functions: `jsonPosition`, `readNotebook`
- Constants: `MAX_NOTEBOOK_CELLS`, `MAX_CELL_OUTPUTS`, `MAX_NOTEBOOK_TEXT`, `USED_MIME_TYPES`

---

<a id="lean-dependencies"></a>

## Lean Dependencies

### `src/lean/headers.ts` - Reads up to four words of each command line outside groups. That covers a keyword, a second

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `inputError` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |

---

### `src/lean/index.ts` - Package entry point for lean (re-exports 3 symbols)

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./reader.ts` | `parseLean, LeanDeclaration, LeanOutline` | Re-export |

**Exports:**
- Re-exports: `parseLean`, `LeanDeclaration`, `LeanOutline`

---

### `src/lean/reader.ts` - An escaped identifier can contain dots. Each part of a dotted namespace opens a scope.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `inputError, limitError` | Import |
| `../limits.ts` | `LIMITS` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |
| `./headers.ts` | `headers` | Import |

**Exports:**
- Interfaces: `LeanDeclaration`, `LeanOutline`
- Functions: `parseLean`

---

<a id="markdown-dependencies"></a>

## Markdown Dependencies

### `src/markdown/backend-html.ts` - backend-html module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./document.ts` | `buildDocument, readStrict` | Import |

**Exports:**
- Functions: `render`

---

### `src/markdown/backend-pdf.ts` - Renders a Markdown document to pdf: the page of the document, then the print of that page in the browser stage. The

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/input.ts` | `blockedWarnings, browserPathOf` | Import |
| `../browser/page.ts` | `SVG_PAGE_POLICY` | Import |
| `../browser/render.ts` | `renderHtmlPage` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../diagnostics.ts` | `withAddedWarnings` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./document.ts` | `buildDocument, readStrict` | Import |

**Exports:**
- Functions: `render`

---

### `src/markdown/blocks.ts` - The sanitiser warning of a `data-latex` attribute. MathJax writes the TeX source of each node into that attribute. The

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../svg/safe.ts` | `sanitizeSvg` | Import |
| `../worker/protocol.ts` | `BackendOutput, BackendSettings, WorkerJob` | Import (type-only) |
| `../types.ts` | `InputType` | Import (type-only) |
| `../graph/backend-svg.ts` | `*` | Import |
| `../mermaid/backend-svg.ts` | `*` | Import |
| `../math/backend-svg.ts` | `*` | Import |
| `../sysml/backend-svg.ts` | `*` | Import |
| `../plot/backend-svg.ts` | `*` | Import |
| `../wavedrom/backend-svg.ts` | `*` | Import |
| `../mermaid/common.ts` | `*` | Import |

**Exports:**
- Interfaces: `DiagramSvg`
- Types: `DiagramLanguage`, `DrawBlock`
- Functions: `diagramLanguage`
- Constants: `DIAGRAM_LANGUAGES`, `drawBlock`

---

### `src/markdown/document.ts` - Writes the blocks of a document as the body of a page. `diagram` gives the HTML of a diagram block, or undefined for

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/page.ts` | `SVG_PAGE_POLICY` | Import |
| `../errors.ts` | `isRenderError, RenderError, RenderErrorCode, copyError` | Import |
| `../nesting.ts` | `stackOverflowError` | Import |
| `../svg/safe.ts` | `escapeXml` | Import |
| `../worker/protocol.ts` | `BackendSettings` | Import (type-only) |
| `./blocks.ts` | `diagramLanguage, drawBlock, DiagramLanguage, DrawBlock` | Import |
| `./inline.ts` | `Inline` | Import (type-only) |
| `./inline-svg.ts` | `inlineSvg` | Import |
| `./reader.ts` | `MAX_DOCUMENT_WARNINGS, readMarkdown, Block, CodeBlock, ListBlock, MarkdownDocument` | Import |

**Exports:**
- Interfaces: `DocumentBody`, `DocumentPage`
- Functions: `bodyHtml`, `pageHtml`, `diagramBlocks`, `sourceAttributes`, `buildDocument`, `readStrict`
- Constants: `MAX_DIAGRAM_BLOCKS`, `MAX_DOCUMENT_BYTES`, `BLOCK_ERROR_CODES`

---

### `src/markdown/inline-svg.ts` - Makes a sanitised SVG document safe to stand in an HTML page beside other SVGs. The result starts at the root element:

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../svg/safe.ts` | `escapeXml` | Import |

**Exports:**
- Functions: `inlineSvg`

---

### `src/markdown/inline.ts` - The positions of a text that pass one test, in rising order. The list is built on the first question, in one pass.

**Exports:**
- Interfaces: `OfflineMedia`
- Types: `Inline`
- Functions: `referenceLabel`, `linkAllowed`, `readInline`
- Constants: `IMAGE_WARNING`, `LINK_WARNING`

---

### `src/markdown/reader.ts` - Reads a Markdown source. The reader takes the subset of the design section "Markdown documents". Each construct

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |
| `./inline.ts` | `readInline, referenceLabel, Inline, OfflineMedia` | Import |

**Exports:**
- Interfaces: `CodeBlock`, `OfflineDocument`, `ListItem`, `ListBlock`, `MarkdownDocument`
- Types: `Alignment`, `Block`
- Functions: `readMarkdown`
- Constants: `MAX_DOCUMENT_WARNINGS`

---

<a id="math-dependencies"></a>

## Math Dependencies

### `src/math/adaptor.ts` - Shared MathJax liteAdaptor for this isolate and a fast iterative XML serializer for LiteElement trees.

**External Dependencies:**
| Package | Import |
|---------|--------|
| `@mathjax/src/js/adaptors/liteAdaptor.js` | `liteAdaptor` |
| `@mathjax/src/js/handlers/html.js` | `RegisterHTMLHandler` |

**Exports:**
- Functions: `sharedAdaptor`, `serializeLiteXml`

---

### `src/math/backend-mathml-pdf.ts` - backend-mathml-pdf module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../mermaid/browser.ts` | `drawSvgToPdf` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./source.ts` | `mathmlRequestToSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/math/backend-mathml-png.ts` - backend-mathml-png module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../graph/backend-png.ts` | `readScale, svgDocumentToPng` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./source.ts` | `mathmlRequestToSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/math/backend-mathml-svg.ts` - backend-mathml-svg module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./source.ts` | `mathmlRequestToSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/math/backend-mathml.ts` - Renders math to MathML text. The backend takes no options, so any option is an input error. The length check runs

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./source.ts` | `checkMathChars` | Import |
| `./mathml-write.ts` | `*` | Import |

**Exports:**
- Functions: `render`

---

### `src/math/backend-pdf.ts` - backend-pdf module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../mermaid/browser.ts` | `drawSvgToPdf` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./source.ts` | `requestToSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/math/backend-png.ts` - backend-png module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../graph/backend-png.ts` | `readScale, svgDocumentToPng` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./source.ts` | `requestToSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/math/backend-svg.ts` - backend-svg module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./source.ts` | `requestToSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/math/font-lazy.ts` - Lazy dynamic font loading and mhchem arrow aliases for MathJax-Newcm.

**External Dependencies:**
| Package | Import |
|---------|--------|
| `@mathjax/src/js/mathjax.js` | `mathjax` |

**Exports:**
- Functions: `loadFontRanges`, `defineMhchemVariant`, `enableDynamicFontLoading`
- Constants: `MHCHEM_ALIASES`

---

### `src/math/font-ranges.ts` - Static imports of every dynamic font range of MathJax-Newcm, the default math font. Each import

**External Dependencies:**
| Package | Import |
|---------|--------|
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/PUA.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/accents-b-i.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/accents.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/arabic.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/arrows.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/braille-d.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/braille.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/calligraphic.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/cherokee.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/cyrillic-ss.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/cyrillic.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/devanagari.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/double-struck.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/fraktur.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/greek-ss.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/greek.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/hebrew.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/latin-b.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/latin-bi.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/latin-i.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/latin.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/marrows.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/math.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/monospace-ex.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/monospace-l.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/monospace.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/mshapes.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/phonetics-ss.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/phonetics.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/sans-serif-b.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/sans-serif-bi.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/sans-serif-ex.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/sans-serif-i.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/sans-serif-r.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/sans-serif.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/script.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/shapes.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/symbols-b-i.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/symbols.js` | `` |
| `@mathjax/mathjax-newcm-font/js/svg/dynamic/variants.js` | `` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./font-lazy.ts` | `MHCHEM_ALIASES, defineMhchemVariant, loadFontRanges` | Re-export |

**Exports:**
- Re-exports: `MHCHEM_ALIASES`, `defineMhchemVariant`, `loadFontRanges`

---

### `src/math/index.ts` - Package entry point for math (re-exports 12 symbols)

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./tex.ts` | `mathToSvg` | Re-export |
| `./tex.ts` | `MathOptions` | Re-export (type-only) |
| `./mathml-write.ts` | `mathToMathml` | Re-export |
| `./mathml.ts` | `readMathml, mathmlValueAllowed, MATHML_ATTRIBUTES, MATHML_ELEMENTS, MATHML_NAMESPACE, CheckedMathml, MathmlAttributeKind` | Re-export |
| `./mathml-draw.ts` | `mathmlToSvg, MathmlSvg` | Re-export |

**Exports:**
- Re-exports:

  ```text
  mathToSvg, MathOptions, mathToMathml, readMathml, mathmlValueAllowed, MATHML_ATTRIBUTES,
  MATHML_ELEMENTS, MATHML_NAMESPACE, CheckedMathml, MathmlAttributeKind, mathmlToSvg, MathmlSvg
  ```


---

### `src/math/mathml-draw-async.ts` - Async MathML-to-SVG drawing with on-demand dynamic font loading and shared SVG output reuse.

**External Dependencies:**
| Package | Import |
|---------|--------|
| `@mathjax/src/js/input/mathml.js` | `MathML` |
| `@mathjax/src/js/mathjax.js` | `mathjax` |
| `@mathjax/src/js/util/Entities.js` | `options` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `isRenderError, RenderError` | Import |
| `../svg/safe.ts` | `sanitizeSvg` | Import |
| `./mathml.ts` | `MATHML_ATTRIBUTES` | Import |
| `./adaptor.ts` | `serializeLiteXml, sharedAdaptor` | Import |
| `./runtime.ts` | `resetSharedSvgOutput, sharedSvgOutput, svgOutputGeneration` | Import |
| `./svg-post.ts` | `rejectFontFallback, standaloneSvg` | Import |

**Exports:**
- Interfaces: `MathmlSvg`
- Functions: `finishMathmlSvg`, `sharedMathmlDocument`, `drawMathmlAsync`

---

### `src/math/mathml-draw.ts` - Draws checked MathML text to a standalone SVG with the glyphs as paths. The text must come from `readMathml`: this

**External Dependencies:**
| Package | Import |
|---------|--------|
| `@mathjax/src/js/util/Entities.js` | `options` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `isRenderError, RenderError` | Import |
| `./font-ranges.ts` | `` | Import |
| `./mathml.ts` | `readMathml` | Import |
| `./mathml-draw-async.ts` | `finishMathmlSvg, sharedMathmlDocument, MathmlSvg` | Import |
| `./adaptor.ts` | `serializeLiteXml, sharedAdaptor` | Import |
| `./runtime.ts` | `resetSharedSvgOutput` | Import |
| `./mathml-draw-async.ts` | `MathmlSvg` | Re-export (type-only) |

**Exports:**
- Functions: `drawMathml`, `mathmlToSvg`
- Re-exports: `MathmlSvg`

---

### `src/math/mathml-write.ts` - The writer of the MathML output. It writes the internal tree of MathJax as presentation MathML. It keeps an attribute

**External Dependencies:**
| Package | Import |
|---------|--------|
| `@mathjax/src/js/core/MathItem.js` | `STATE` |
| `@mathjax/src/js/core/MmlTree/MmlNode.js` | `MmlNode, TextNode` |
| `@mathjax/src/js/core/MmlTree/SerializedMmlVisitor.js` | `SerializedMmlVisitor` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../svg/safe.ts` | `FORBIDDEN_CHAR_WARNING, xmlSafe` | Import |
| `./font-lazy.ts` | `MHCHEM_ALIASES` | Import |
| `./mathml.ts` | `MATHML_NAMESPACE, mathmlValueAllowed` | Import |
| `./adaptor.ts` | `sharedAdaptor` | Import |
| `./tex.ts` | `checkTexNesting, sharedTexOnlyDocument, stripRequires, MathOptions` | Import |

**Exports:**
- Functions: `mathToMathml`

---

### `src/math/mathml.ts` - The checker of the MathML input. The strict XML reader reads the source first, so a DOCTYPE, each entity declaration

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../xml/strict.ts` | `readXml, xmlPosition, XmlElement` | Import |
| `../errors.ts` | `isRenderError, RenderError, stageError, ErrorLimit` | Import |

**Exports:**
- Interfaces: `CheckedMathml`
- Types: `MathmlAttributeKind`
- Functions: `mathmlValueAllowed`, `readMathml`
- Constants: `MATHML_NAMESPACE`, `MATHML_ELEMENTS`, `MATHML_ATTRIBUTES`

---

### `src/math/runtime.ts` - Shared MathJax adaptor and SVG output jax for the math stage.

**External Dependencies:**
| Package | Import |
|---------|--------|
| `@mathjax/src/js/output/svg.js` | `SVG` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./font-lazy.ts` | `defineMhchemVariant, enableDynamicFontLoading, loadFontRanges` | Import |

**Exports:**
- Functions: `svgOutputGeneration`, `sharedSvgOutput`, `resetSharedSvgOutput`

---

### `src/math/source.ts` - Rejects with E_LIMIT a math source that holds more than `maxMathChars` characters (UTF-16 code units). MathJax pays a

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `WorkerJob` | Import (type-only) |
| `./tex.ts` | `*` | Import |
| `./mathml.ts` | `*` | Import |
| `./mathml-draw-async.ts` | `*` | Import |

**Exports:**
- Functions: `checkMathChars`, `requestToSvg`, `mathmlRequestToSvg`

---

### `src/math/svg-post.ts` - Pure SVG post-processing helpers shared by the TeX and MathML math renderers.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Functions: `rejectFontFallback`, `exToPx`, `standaloneSvg`

---

### `src/math/tag.ts` - True when MathJax drew the formula at the full width of its container. MathJax does that for a formula with a tag:

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Functions: `isFullWidth`, `fixedWidthSvg`

---

### `src/math/tex.ts` - Removes each `\require{...}` command from the source and returns the rest. The build loads every

**External Dependencies:**
| Package | Import |
|---------|--------|
| `@mathjax/src/js/mathjax.js` | `mathjax` |
| `@mathjax/src/js/input/tex.js` | `TeX` |
| `@mathjax/src/js/core/MathItem.js` | `STATE` |
| `@mathjax/src/js/input/tex/base/BaseConfiguration.js` | `` |
| `@mathjax/src/js/input/tex/ams/AmsConfiguration.js` | `` |
| `@mathjax/src/js/input/tex/boldsymbol/BoldsymbolConfiguration.js` | `` |
| `@mathjax/src/js/input/tex/color/ColorConfiguration.js` | `` |
| `@mathjax/src/js/input/tex/mhchem/MhchemConfiguration.js` | `` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |
| `../scan-work.ts` | `count` | Import |
| `./adaptor.ts` | `serializeLiteXml, sharedAdaptor` | Import |
| `./runtime.ts` | `resetSharedSvgOutput, sharedSvgOutput, svgOutputGeneration` | Import |
| `./svg-post.ts` | `rejectFontFallback, standaloneSvg` | Import |
| `./tag.ts` | `fixedWidthSvg, isFullWidth` | Import |
| `./svg-post.ts` | `exToPx, rejectFontFallback, standaloneSvg` | Re-export |

**Exports:**
- Interfaces: `MathOptions`, `TexReader`
- Functions: `stripRequires`, `chemArgumentChars`, `checkTexNesting`, `texReader`, `sharedTexOnlyDocument`, `checkMath`, `mathToSvg`
- Constants: `MATH_PACKAGES`
- Re-exports: `exToPx`, `rejectFontFallback`, `standaloneSvg`

---

<a id="mdz-dependencies"></a>

## Mdz Dependencies

### `src/mdz/archive.ts` - archive module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../limits.ts` | `LIMITS` | Import |
| `../mesh/unzip.ts` | `readZipDirectory, readZipEntry, shown` | Import |
| `./manifest.ts` | `readManifest` | Import |

**Exports:**
- Interfaces: `MdzDocument`
- Functions: `validateMdzPath`, `validateMdzPaths`, `readMdz`
- Constants: `MDZ_MAX_ENTRIES`, `MDZ_MAX_BYTES`

---

### `src/mdz/backend-write.ts` - backend-write module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./write.ts` | `writeMdz` | Import |
| `../html/backend-md.ts` | `*` | Import |
| `../ipynb/backend-md.ts` | `*` | Import |
| `../mesh/backend-dfm.ts` | `*` | Import |
| `../dmn/backend-md.ts` | `*` | Import |
| `../outline/backend.ts` | `*` | Import |

**Exports:**
- Functions: `render`

---

### `src/mdz/backend.ts` - backend module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/input.ts` | `blockedWarnings, browserPathOf` | Import |
| `../browser/page.ts` | `SVG_PAGE_POLICY` | Import |
| `../browser/render.ts` | `renderHtmlPage` | Import |
| `../diagnostics.ts` | `withAddedWarnings` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../structure/write.ts` | `writeStructure` | Import |
| `../types.ts` | `RenderAsset` | Import (type-only) |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./archive.ts` | `MDZ_MAX_BYTES, readMdz, MdzDocument` | Import |
| `./page.ts` | `mdzPage` | Import |
| `../interchange/documents.ts` | `*` | Import |

**Exports:**
- Functions: `render`

---

### `src/mdz/index.ts` - Package entry point for mdz (re-exports 4 symbols)

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./archive.ts` | `readMdz, MdzDocument` | Re-export |
| `./write.ts` | `writeMdz, MdzOptions` | Re-export |

**Exports:**
- Re-exports: `readMdz`, `MdzDocument`, `writeMdz`, `MdzOptions`

---

### `src/mdz/manifest.ts` - manifest module

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `crypto` | `createHash` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `limitError, RenderError` | Import |
| `../limits.ts` | `LIMITS` | Import |
| `../mesh/unzip.ts` | `shown` | Import |
| `../model/json.ts` | `parseModelJson, writeModelJson` | Import |
| `./archive.ts` | `MdzDocument` | Import (type-only) |

**Exports:**
- Functions: `readManifest`

---

### `src/mdz/page-images.ts` - page-images module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `isRenderError, limitError` | Import |
| `../interchange/media-webp.ts` | `webpSize` | Import |
| `../ipynb/image.ts` | `checkImage, MAX_IMAGE_BYTES` | Import |
| `../limits.ts` | `LIMITS` | Import |
| `../markdown/inline.ts` | `OfflineMedia` | Import (type-only) |
| `../svg/safe.ts` | `sanitizeSvg` | Import |
| `./archive.ts` | `MdzDocument` | Import (type-only) |

**Exports:**
- Functions: `archiveImages`

---

### `src/mdz/page.ts` - page module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `limitError` | Import |
| `../limits.ts` | `LIMITS` | Import |
| `../markdown/blocks.ts` | `drawBlock` | Import |
| `../markdown/document.ts` | `buildDocument, DocumentPage` | Import |
| `../markdown/inline.ts` | `IMAGE_WARNING` | Import |
| `../markdown/reader.ts` | `MAX_DOCUMENT_WARNINGS, readMarkdown, OfflineDocument` | Import |
| `../worker/protocol.ts` | `BackendSettings` | Import (type-only) |
| `./archive.ts` | `MdzDocument` | Import (type-only) |
| `./page-images.ts` | `archiveImages` | Import |

**Exports:**
- Functions: `mdzPage`

---

### `src/mdz/write.ts` - UUIDv8 with the first 122 available bits of the SHA-256 of the ordered document description.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `buffer` | `Buffer` |
| `crypto` | `createHash` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `limitError, RenderError` | Import |
| `../limits.ts` | `LIMITS` | Import |
| `../mesh/zip.ts` | `writeStoredZip` | Import |
| `../types.ts` | `RenderAsset` | Import (type-only) |
| `./archive.ts` | `MDZ_MAX_BYTES, MDZ_MAX_ENTRIES, validateMdzPaths` | Import |

**Exports:**
- Interfaces: `MdzOptions`
- Functions: `writeMdz`

---

<a id="mermaid-dependencies"></a>

## Mermaid Dependencies

### `src/mermaid/backend-json.ts` - Renders one Mermaid source to json: the graph schema for a class or state diagram, and the sequence schema for a

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../diagnostics.ts` | `numberedSkips` | Import |
| `../structure/write.ts` | `joinWarnings, writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./structure.ts` | `mermaidStructure` | Import |

**Exports:**
- Functions: `render`

---

### `src/mermaid/backend-pdf.ts` - Renders one Mermaid source to pdf in the browser stage. A native diagram is laid out first, then its SVG is

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `../graph/text.ts` | `sourceText` | Import |
| `./common.ts` | `readLenient, routesToBrowser` | Import |
| `./browser.ts` | `drawMermaidInBrowser, drawSvgToPdf, MERMAID_NATIVE_PDF_BACKEND` | Import |
| `./render.ts` | `renderMermaidSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/mermaid/backend-png.ts` - Renders one Mermaid source to PNG. A native diagram is drawn to SVG and then to PNG by the raster stage.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/backend-png.ts` | `readCappedScale, renderSvgStageToPng` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `../graph/text.ts` | `sourceText` | Import |
| `./common.ts` | `readLenient, routesToBrowser` | Import |
| `./browser.ts` | `drawMermaidInBrowser` | Import |
| `./render.ts` | `renderMermaidSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/mermaid/backend-svg.ts` - Renders one Mermaid source to SVG. A native diagram goes through the native layouts. Any other Mermaid type goes

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `../graph/text.ts` | `sourceText` | Import |
| `./common.ts` | `readLenient, routesToBrowser` | Import |
| `./browser.ts` | `drawMermaidInBrowser` | Import |
| `./render.ts` | `renderMermaidSvg` | Import |
| `../svg/safe.ts` | `sanitizeSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/mermaid/browser.ts` - Draws one Mermaid source of a browser type through the browser stage. The page names the pinned Mermaid URL.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `crypto` | `createHash` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/input.ts` | `blockedWarnings, browserPathOf, ImageFormat` | Import |
| `../browser/pinned.ts` | `MERMAID_CDN_URL, MERMAID_FILE, MERMAID_SHA256` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../browser/page.ts` | `mermaidPageHtml, svgPageHtml, SVG_PAGE_POLICY` | Import |
| `../browser/render.ts` | `renderHtmlPage, HtmlFormat, HtmlPageRequest, PinnedBytes` | Import |
| `../assets.ts` | `readAsset` | Import |

**Exports:**
- Interfaces: `BrowserSettings`, `ImageDraw`, `BrowserDraw`
- Functions: `drawMermaidInBrowser`, `drawSvgToPdf`, `drawSvgToImage`, `pinnedMermaid`
- Constants: `MERMAID_BROWSER_BACKEND`, `MERMAID_NATIVE_PDF_BACKEND`

---

### `src/mermaid/class.ts` - Reads `A [ "n" ] arrow [ "m" ] B [ : label ]`, with one or more spaces around the arrow. Each run of spaces has one

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `inputError` | Import |
| `../graph/text.ts` | `escapeDot, escapeRecord` | Import |
| `./common.ts` | `emptyDiagram, outside, ContentLine, Source` | Import |
| `./line-reader.ts` | `LineReader, readLabel` | Import |

**Exports:**
- Interfaces: `ClassArrow`, `ClassDef`, `ClassRelation`, `ClassModel`
- Types: `Marker`
- Functions: `parseClassDiagram`, `classToDot`

---

### `src/mermaid/common.ts` - One content line of a source: its one-based number, the one-based column of the first character of its text in the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../diagnostics.ts` | `addFault, addSkip, addWarning` | Import |
| `../errors.ts` | `inputError, RenderError` | Import |
| `../svg/safe.ts` | `FORBIDDEN_CHAR_WARNING, xmlSafe` | Import |
| `./diagrams.ts` | `BROWSER_HEADERS, NATIVE_HEADERS, DiagramKind` | Import |

**Exports:**
- Interfaces: `ContentLine`, `Context`, `Source`
- Functions: `readLenient`, `outside`, `fault`, `emptyDiagram`, `prepare`, `routesToBrowser`

---

### `src/mermaid/diagrams.ts` - The header words that the native layouts draw, with the kind of each. This table and `BROWSER_HEADERS` are the one

**Exports:**
- Types: `DiagramKind`
- Constants: `NATIVE_HEADERS`, `BROWSER_HEADERS`

---

### `src/mermaid/index.ts` - The public surface of the Mermaid native layouts. It holds the header and option reader, the parsers,

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./common.ts` | `prepare, Source` | Re-export |
| `./class.ts` | `parseClassDiagram, classToDot, ClassModel, ClassDef, ClassRelation, ClassArrow, Marker` | Re-export |
| `./state.ts` | `parseStateDiagram, stateToDot, StateModel, StateDef, StateTransition` | Re-export |
| `./sequence.ts` | `parseSequenceDiagram, SequenceModel, SeqEvent, Participant, MessageEvent, NoteEvent, ActivateEvent, DeactivateEvent, Branch, BlockEvent` | Re-export |
| `./sequence-layout.ts` | `layoutSequence` | Re-export |
| `./render.ts` | `renderMermaidSvg, MermaidSvg` | Re-export |
| `./structure.ts` | `classToGraph, mermaidStructure, sequenceToStructure, stateToGraph, STATE_END, STATE_START, MermaidStructure` | Re-export |

**Exports:**
- Re-exports:

  ```text
  prepare, Source, parseClassDiagram, classToDot, ClassModel, ClassDef, ClassRelation, ClassArrow,
  Marker, parseStateDiagram, stateToDot, StateModel, StateDef, StateTransition, parseSequenceDiagram,
  SequenceModel, SeqEvent, Participant, MessageEvent, NoteEvent, ActivateEvent, DeactivateEvent,
  Branch, BlockEvent, layoutSequence, renderMermaidSvg, MermaidSvg, classToGraph, mermaidStructure,
  sequenceToStructure, stateToGraph, STATE_END, STATE_START, MermaidStructure
  ```


---

### `src/mermaid/line-reader.ts` - A forward-only reader of one content line. Each method reads characters from the position `at` and never moves

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../scan-work.ts` | `count` | Import |

**Exports:**
- Classes: `LineReader`
- Functions: `readKeywordLine`, `readLabel`

---

### `src/mermaid/render.ts` - Renders one Mermaid source to SVG. A class or state diagram goes through DOT and the graph stage.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/dot.ts` | `modelDotToSvg` | Import |
| `../svg/safe.ts` | `sanitizeSvg` | Import |
| `./class.ts` | `classToDot, parseClassDiagram` | Import |
| `./common.ts` | `prepare` | Import |
| `./sequence.ts` | `parseSequenceDiagram` | Import |
| `./sequence-layout.ts` | `layoutSequence` | Import |
| `./state.ts` | `parseStateDiagram, stateToDot` | Import |

**Exports:**
- Interfaces: `MermaidSvg`
- Functions: `renderMermaidSvg`

---

### `src/mermaid/sequence-layout.ts` - Lays out one sequence model into one SVG document string.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../svg/safe.ts` | `escapeXml` | Import |
| `./sequence.ts` | `BlockEvent, Branch, MessageEvent, SeqEvent, SequenceModel` | Import (type-only) |

**Exports:**
- Functions: `layoutSequence`

---

### `src/mermaid/sequence.ts` - Reads `ID [blanks] arrow [blanks] [+|-] [blanks] ID [blanks] : text`. Each run of blanks has one reader, so no

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `inputError` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |
| `./common.ts` | `emptyDiagram, fault, outside, Source` | Import |
| `./line-reader.ts` | `LineReader, readKeywordLine, readLabel` | Import |

**Exports:**
- Interfaces: `Participant`, `MessageEvent`, `NoteEvent`, `ActivateEvent`, `DeactivateEvent`, `Branch`, `BlockEvent`, `SequenceModel`
- Types: `SeqEvent`
- Functions: `parseSequenceDiagram`

---

### `src/mermaid/state.ts` - state module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `escapeDot` | Import |
| `./common.ts` | `emptyDiagram, outside, ContentLine, Source` | Import |
| `./line-reader.ts` | `LineReader, readLabel` | Import |

**Exports:**
- Interfaces: `StateDef`, `StateTransition`, `StateModel`
- Functions: `parseStateDiagram`, `stateToDot`

---

### `src/mermaid/structure.ts` - The graph of a parsed state diagram: each state is a node and each transition is an edge. A transition from `[*]`

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../structure/types.ts` | `STRUCTURE_VERSION, GraphEdge, GraphNode, GraphStructure, SequenceMessage, SequenceNote, SequenceStructure` | Import |
| `./class.ts` | `parseClassDiagram, ClassModel` | Import |
| `./common.ts` | `prepare` | Import |
| `./sequence.ts` | `parseSequenceDiagram, SeqEvent, SequenceModel` | Import |
| `./state.ts` | `parseStateDiagram, StateModel` | Import |

**Exports:**
- Interfaces: `MermaidStructure`
- Functions: `classToGraph`, `stateToGraph`, `sequenceToStructure`, `mermaidStructure`
- Constants: `STATE_START`, `STATE_END`

---

<a id="mesh-dependencies"></a>

## Mesh Dependencies

### `src/mesh/ascii-number.ts` - Fast exact decimal float parsers for ASCII mesh formats (OBJ, STL, PLY).

**Exports:**
- Functions: `parseStringFloat`, `parseAsciiFloat`

---

### `src/mesh/backend-3mf.ts` - Renders a CAD document to a 3MF Core package. The worker calls this function. The package keeps the colours and

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-glb.ts` | `GlbDeps, readMeshes` | Import |
| `./threemf.ts` | `threemfByteLength, write3mf` | Import |

**Exports:**
- Functions: `render`

---

### `src/mesh/backend-dfm.ts` - Renders a CAD document to a Markdown report of the design for manufacture. The worker calls this function.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-glb.ts` | `readCadRequest` | Import |
| `./cad-build.ts` | `measureCad` | Import |
| `./cad-build.ts` | `CadMeasures` | Import (type-only) |
| `./finite.ts` | `assertFinite` | Import |
| `./dfm.ts` | `DfmOptions` | Import (type-only) |
| `./dfm.ts` | `DFM_DEFAULTS, writeDfmReport` | Import |

**Exports:**
- Functions: `assertMeasuresFinite`, `render`

---

### `src/mesh/backend-dxf.ts` - Renders a CAD document, a STEP, IGES or BREP file, or an STL or glTF binary file, to a DXF drawing in the X-Y plane. The

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-glb.ts` | `GlbDeps, readCadRequest, readMeshes` | Import |
| `./cad-build.ts` | `drawCad, drawMeshes` | Import |
| `./dxf.ts` | `dxfByteLength, writeDxf` | Import |

**Exports:**
- Functions: `render`

---

### `src/mesh/backend-glb.ts` - The number of copies of the geometry that a glb render holds at its peak: the typed arrays of the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./glb.ts` | `writeGlb` | Import |
| `./cad-build.ts` | `buildCad` | Import |
| `./cad-document.ts` | `parseCadDocument, CadDocument` | Import |
| `./read.ts` | `LINEAR_UNITS, readCad, CadFormat, CadMesh, LinearUnit, MeshFile` | Import |
| `./las.ts` | `lasPoints` | Import |
| `./read-3mf.ts` | `read3mf` | Import |
| `./read-glb.ts` | `readGlb` | Import |
| `./backend-ply.ts` | `readPlyRequest` | Import |
| `./read-obj.ts` | `readObj` | Import |
| `./read-stl.ts` | `readStl` | Import |
| `../molecule/render.ts` | `isMoleculeType, moleculeMeshes` | Import |
| `./read-usd.ts` | `readUsdRequest, USD_SOURCE_TYPES` | Import |

**Exports:**
- Interfaces: `GlbDeps`
- Functions: `estimateGlbBytes`, `checkGlbLimit`, `readMeshOptions`, `readCadRequest`, `readMeshes`, `render`
- Constants: `GLB_COPIES`

---

### `src/mesh/backend-html.ts` - Renders a CAD document, a CAD file or a mesh file to html: one page with a Three.js viewer that embeds the glb. The page

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-glb.ts` | `render, GlbDeps` | Import |
| `./viewer.ts` | `viewerPageHtml` | Import |

**Exports:**
- Functions: `render`

---

### `src/mesh/backend-json.ts` - Renders a CAD document to json: the solid schema of the structure output. The output gives the CSG tree as a flat

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../structure/types.ts` | `STRUCTURE_VERSION, SolidStructure` | Import |
| `../structure/write.ts` | `writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-glb.ts` | `readCadRequest` | Import |
| `./cad-build.ts` | `sizeCad` | Import |
| `./finite.ts` | `assertFinite` | Import |
| `./structure.ts` | `solidNodes` | Import |

**Exports:**
- Functions: `render`

---

### `src/mesh/backend-las.ts` - backend-las module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../structure/types.ts` | `STRUCTURE_VERSION` | Import |
| `../structure/write.ts` | `writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./las.ts` | `lasHeader` | Import |

**Exports:**
- Functions: `render`

---

### `src/mesh/backend-pdf.ts` - Draws the three views of the request, with the title of the drawing. A CAD document gives its own solid, and the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../options.ts` | `TITLE_MAX` | Import |
| `../mermaid/browser.ts` | `drawSvgToPdf` | Import |
| `../svg/safe.ts` | `FORBIDDEN_CHAR_WARNING, holdsForbiddenChar` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-glb.ts` | `GlbDeps, readCadRequest, readMeshes` | Import |
| `./triangle-view.ts` | `triangleView` | Import |
| `./cad-build.ts` | `OpenMeshError, CadViews, drawCadViews, drawMeshViews` | Import |
| `./drawing.ts` | `drawingByteLength, layoutViews, writeCadDrawingSvg` | Import |

**Exports:**
- Functions: `cadDrawingSvg`, `render`

---

### `src/mesh/backend-pdf3d.ts` - backend-pdf3d module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `./backend-prc.ts` | `prcScene` | Import |
| `../browser/input.ts` | `blockedWarnings, browserPathOf` | Import |
| `../browser/render.ts` | `renderHtmlPage` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-glb.ts` | `checkGlbLimit, readMeshes` | Import |
| `./glb.ts` | `writeGlb` | Import |
| `./pdf3d.ts` | `writePdf3d` | Import |
| `./pinned-three.ts` | `pinnedThree` | Import |
| `./read.ts` | `LinearUnit` | Import (type-only) |
| `./u3d.ts` | `writeU3d` | Import |
| `./usd.ts` | `USD_METERS_PER_UNIT` | Import |
| `./viewer.ts` | `viewerPageHtml` | Import |

**Exports:**
- Functions: `render`

---

### `src/mesh/backend-ply.ts` - backend-ply module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./read-ply.ts` | `readPly, PlyFile` | Import |

**Exports:**
- Functions: `readPlyRequest`, `render`

---

### `src/mesh/backend-png.ts` - Renders a CAD document, a CAD file or a mesh file to png, webp or jpeg: the viewer page in the headless browser.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/input.ts` | `blockedWarnings, browserPathOf, parseImageOptions, rasterFormatOf` | Import |
| `../browser/render.ts` | `renderHtmlPage` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-glb.ts` | `render, GlbDeps` | Import |
| `./pinned-three.ts` | `pinnedThree` | Import |
| `./viewer.ts` | `viewerPageHtml` | Import |

**Exports:**
- Functions: `render`

---

### `src/mesh/backend-prc.ts` - backend-prc module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-glb.ts` | `GlbDeps, readMeshes` | Import |
| `./prc.ts` | `writePrc` | Import |
| `./read.ts` | `readCad, CadProduct, LinearUnit` | Import |
| `./usd.ts` | `USD_METERS_PER_UNIT` | Import |

**Exports:**
- Functions: `prcScene`, `render`

---

### `src/mesh/backend-stl.ts` - Renders a CAD document or a glTF binary file to a binary STL file. The worker calls this function. STL holds no colour a

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-glb.ts` | `GlbDeps, readMeshes` | Import |
| `./stl.ts` | `stlByteLength, writeStl` | Import |

**Exports:**
- Functions: `render`

---

### `src/mesh/backend-svg.ts` - Renders a CAD document, or a STEP, IGES or BREP file, to the SVG of the third-angle drawing. The worker calls this

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../svg/safe.ts` | `sanitizeSvg` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-glb.ts` | `GlbDeps` | Import (type-only) |
| `./backend-pdf.ts` | `cadDrawingSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/mesh/backend-u3d.ts` - backend-u3d module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-glb.ts` | `GlbDeps, readMeshes` | Import |
| `./read.ts` | `LinearUnit` | Import (type-only) |
| `./u3d.ts` | `writeU3d` | Import |
| `./usd.ts` | `USD_METERS_PER_UNIT` | Import |

**Exports:**
- Functions: `render`

---

### `src/mesh/backend-usda.ts` - Renders a mesh source to one of the USD output formats. A package can select its up axis.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-glb.ts` | `GlbDeps, readMeshes` | Import |
| `./read.ts` | `LinearUnit` | Import (type-only) |
| `./usd.ts` | `USD_METERS_PER_UNIT, usdaByteLength, usdzByteLength, usdUpAxis, writeUsda, writeUsdz` | Import |

**Exports:**
- Functions: `renderUsd`, `render`

---

### `src/mesh/backend-usdz.ts` - Renders a CAD document, a STEP, IGES or BREP file, or an STL or glTF binary file, to a USD package. The worker calls

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-glb.ts` | `GlbDeps` | Import (type-only) |
| `./backend-usda.ts` | `renderUsd` | Import |

**Exports:**
- Functions: `render`

---

### `src/mesh/cad-build.ts` - Builds a node. A node with no colour or no name takes the colour or the name of the nearest node above it. The

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `./cad-document.ts` | `BooleanNode, CadDocument, ProfileNode, Rgb, SolidNode, Vec3` | Import (type-only) |
| `./cad-document.ts` | `DEFAULT_SEGMENTS, MAX_LENGTH` | Import |
| `./read.ts` | `CadFace, CadMesh` | Import (type-only) |
| `./edges.ts` | `VIEWS, viewEdges` | Import |
| `./edges.ts` | `EdgeMesh, ViewEdges` | Import (type-only) |
| `./holes.ts` | `findHoles` | Import |
| `./holes.ts` | `Hole` | Import (type-only) |
| `./wall-clearance.ts` | `curvedNotchProfiles, possibleWallIntervals, intersectsWallIntervals` | Import |
| `./wall-clearance.ts` | `WallProjection` | Import (type-only) |
| `./part-frame.ts` | `PART_WORLD, partAxes` | Import |
| `../scan-work.ts` | `countSection, countSteps` | Import |
| `./section-index.ts` | `BoxIndex, PartEdges, boxOfPolygons` | Import |
| `./section-index.ts` | `Box` | Import (type-only) |

**Exports:**
- Classes: `OpenMeshError`
- Interfaces: `CadBuildResult`, `CadDrawing`, `CadViews`, `ThinSection`, `CadMeasures`, `CadSize`
- Functions: `loadManifold`, `buildCad`, `drawCad`, `drawMeshes`, `drawCadViews`, `drawMeshViews`, `measureCad`, `sizeCad`
- Constants: `WALL_SECTIONS`

---

### `src/mesh/cad-builder.ts` - The builder API: functions that write the nodes of a CAD document. A program that uses the builder functions runs in the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./cad-document.ts` | `BooleanNode, CadDocument, CadStyle, CircleNode, CubeNode, CylinderNode, ExtrudeNode, MirrorNode, PolygonNode, PolyhedronNode, ProfileNode, RectangleNode, RevolveNode, RotateNode, ScaleNode, SolidNode, SphereNode, TranslateNode, Vec2, Vec3` | Import (type-only) |

**Exports:**
- Types: `CubeOptions`, `RoundOptions`, `ExtrudeOptions`
- Functions:

  ```text
  cube, cylinder, sphere, polyhedron, rectangle, circle, polygon, extrude, revolve, union, difference,
  intersection, translate, rotate, scale, mirror, cadDocument
  ```


---

### `src/mesh/cad-document.ts` - The largest absolute value of a length, and the largest reach of a model, in millimetres. A single-precision

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Interfaces:

  ```text
  CadStyle, CubeNode, CylinderNode, SphereNode, PolyhedronNode, RectangleNode, CircleNode,
  PolygonNode, ExtrudeNode, RevolveNode, BooleanNode, TranslateNode, RotateNode, ScaleNode,
  MirrorNode, CadDocument, CadLimits, CheckedCadDocument
  ```

- Types: `Vec2`, `Vec3`, `Rgb`, `ProfileNode`, `SolidNode`, `CadNode`
- Functions: `sphereFacets`, `checkCadDocument`, `parseCadDocument`
- Constants: `DEFAULT_SEGMENTS`, `MIN_SEGMENTS`, `MAX_SEGMENTS`, `MAX_LENGTH`, `MAX_NAME`, `MIN_LENGTH`

---

### `src/mesh/dfm.ts` - The area of the faces that need support when the model is printed upwards along +Z. A face needs support when

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./cad-build.ts` | `CadMeasures` | Import (type-only) |
| `./cad-build.ts` | `ThinSection` | Import (type-only) |
| `./cad-build.ts` | `WALL_SECTIONS` | Import |

**Exports:**
- Interfaces: `DfmOptions`
- Functions: `supportArea`, `writeDfmReport`
- Constants: `DFM_DEFAULTS`

---

### `src/mesh/drawing.ts` - The third-angle drawing of a CAD model on one A4 landscape sheet, written as SVG in sheet millimetres. The

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./finite.ts` | `assertFinite` | Import |
| `./cad-build.ts` | `CadViews` | Import (type-only) |
| `./holes.ts` | `Hole` | Import (type-only) |
| `../svg/safe.ts` | `escapeXml` | Import |

**Exports:**
- Interfaces: `DrawingOptions`, `DrawingLayout`
- Functions: `chooseScale`, `layoutViews`, `drawingByteLength`, `titleSize`, `writeCadDrawingSvg`
- Constants: `SHEET`, `SCALES`

---

### `src/mesh/dxf.ts` - The DXF writer of the mesh stage (design section "CAD"). The output is ASCII DXF of release R12 (AC1009): a

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./finite.ts` | `assertFinite` | Import |

**Exports:**
- Functions: `dxfByteLength`, `writeDxf`

---

### `src/mesh/edges.ts` - The feature edges of a triangle mesh and their visibility in one view of a drawing. A feature edge is an edge with

**Exports:**
- Interfaces: `EdgeMesh`, `ViewEdges`, `FeatureEdge`, `EdgePiece`, `CoverStats`
- Types: `View`
- Functions: `triangleNormal`, `featureEdges`, `onSegment`, `edgePieces`, `keepUncoveredPieces`, `viewEdges`
- Constants: `VIEWS`, `FEATURE_ANGLE`, `EDGE_PIECES`

---

### `src/mesh/file-unit.ts` - The length unit that a STEP or IGES file declares. The reader of the files (occt-import-js) converts the lengths of a

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../scan-work.ts` | `count, countCopy, countRead` | Import |

**Exports:**
- Functions: `checkFileUnit`
- Constants: `STEP_SI_PREFIXES`, `IGES_UNIT_FLAGS`, `IGES_UNIT_NAMES`

---

### `src/mesh/finite.ts` - Rejects each value that is not a finite number with E_INPUT. The message names the output format, the list of values

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Functions: `assertFinite`

---

### `src/mesh/glb.ts` - Assigns each triangle a compact integer style ID from `mesh.faces`, or returns `null` when every triangle has the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../wasm/index.ts` | `MESH_BOUNDS_WASM_MIN_VERTS, meshBoundsAndFinite` | Import |
| `./finite.ts` | `assertFinite` | Import |
| `./read.ts` | `CadFace, CadMesh` | Import (type-only) |

**Exports:**
- Interfaces: `TriangleGroup`
- Functions: `materialName`, `triangleGroups`, `writeGlb`
- Constants: `DEFAULT_COLOUR`

---

### `src/mesh/grow.ts` - A typed array with room for `extra` values after its first `used` values. The function gives the same array when it

**Exports:**
- Functions: `withRoom`

---

### `src/mesh/holes.ts` - The round holes of a triangle mesh whose axis is the X, the Y or the Z axis. A hole is a closed ring of wall

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./edges.ts` | `EdgeMesh` | Import (type-only) |

**Exports:**
- Interfaces: `Hole`
- Functions: `findHoles`

---

### `src/mesh/index.ts` - Package entry point for mesh (re-exports 55 symbols)

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./read.ts` | `readCad` | Re-export |
| `./read-stl.ts` | `readStl` | Re-export |
| `./read-glb.ts` | `readGlb` | Re-export |
| `./read-obj.ts` | `readObj` | Re-export |
| `./read-ply.ts` | `readPly, PlyFile` | Re-export |
| `./read-3mf.ts` | `read3mf` | Re-export |
| `./usdc.ts` | `readUsdc` | Re-export |
| `./usda-mesh.ts` | `readUsda` | Re-export |
| `./usda-mesh.ts` | `UsdaResult` | Re-export (type-only) |
| `./usdz-read.ts` | `readUsdz` | Re-export |
| `./read-3mf.ts` | `ThreeMfLimits` | Re-export (type-only) |
| `./read.ts` | `CadFormat, CadFace, CadMesh, LinearUnit, MeshFile` | Re-export (type-only) |
| `./glb.ts` | `writeGlb` | Re-export |
| `./backend-glb.ts` | `readMeshOptions` | Re-export |
| `./stl.ts` | `writeStl` | Re-export |
| `./threemf.ts` | `write3mf` | Re-export |
| `./usd.ts` | `writeUsda, writeUsdz` | Re-export |
| `./u3d.ts` | `writeU3d` | Re-export |
| `./usd.ts` | `UsdOptions` | Re-export (type-only) |
| `./dxf.ts` | `writeDxf` | Re-export |
| `./dfm.ts` | `DFM_DEFAULTS, supportArea, writeDfmReport` | Re-export |
| `./dfm.ts` | `DfmOptions` | Re-export (type-only) |
| `./cad-document.ts` | `checkCadDocument, parseCadDocument, DEFAULT_SEGMENTS, MAX_SEGMENTS, MIN_SEGMENTS` | Re-export |
| `./cad-document.ts` | `*` | Re-export (type-only) |
| `./cad-build.ts` | `buildCad, drawCad, drawCadViews, drawMeshes, measureCad, sizeCad, WALL_SECTIONS` | Re-export |
| `./cad-build.ts` | `CadBuildResult, CadDrawing, CadMeasures, CadSize, CadViews, ThinSection` | Re-export (type-only) |
| `./drawing.ts` | `chooseScale, writeCadDrawingSvg` | Re-export |
| `./drawing.ts` | `DrawingOptions` | Re-export (type-only) |
| `./cad-builder.ts` | `*` | Re-export |
| `./structure.ts` | `solidNodes` | Re-export |
| `../molecule/index.ts` | `*` | Re-export |

**Exports:**
- Re-exports:

  ```text
  readCad, readStl, readGlb, readObj, readPly, PlyFile, read3mf, readUsdc, readUsda, UsdaResult,
  readUsdz, ThreeMfLimits, CadFormat, CadFace, CadMesh, LinearUnit, MeshFile, writeGlb,
  readMeshOptions, writeStl, write3mf, writeUsda, writeUsdz, writeU3d, UsdOptions, writeDxf,
  DFM_DEFAULTS, supportArea, writeDfmReport, DfmOptions, checkCadDocument, parseCadDocument,
  DEFAULT_SEGMENTS, MAX_SEGMENTS, MIN_SEGMENTS, type * from ./cad-document.ts, buildCad, drawCad,
  drawCadViews, drawMeshes, measureCad, sizeCad, WALL_SECTIONS, CadBuildResult, CadDrawing,
  CadMeasures, CadSize, CadViews, ThinSection, chooseScale, writeCadDrawingSvg, DrawingOptions, cad,
  solidNodes, molecule
  ```


---

### `src/mesh/las.ts` - las module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../option-limits.ts` | `LAS_COLORS, LAS_LIMIT` | Import |
| `../structure/types.ts` | `LasHeader` | Import (type-only) |
| `./read.ts` | `CadMesh` | Import (type-only) |
| `../option-limits.ts` | `LAS_COLORS, LAS_LIMIT` | Re-export |

**Exports:**
- Functions: `lasHeader`, `lasPoints`
- Re-exports: `LAS_COLORS`, `LAS_LIMIT`

---

### `src/mesh/occt-import-js.d.ts` - The package occt-import-js 0.0.23 ships no type declarations. This file declares its factory.

**Exports:**
- Default: `default`

---

### `src/mesh/part-frame.ts` - The frame of a part: three orthogonal unit axes, one row each. The wall check and the gap check cut the sections

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./edges.ts` | `EdgeMesh` | Import (type-only) |

**Exports:**
- Types: `PartAxes`
- Functions: `partAxes`
- Constants: `PART_WORLD`

---

### `src/mesh/pdf3d.ts` - pdf3d module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Interfaces: `SceneBounds`
- Functions: `writePdf3d`

---

### `src/mesh/pinned-three.ts` - Reads the pinned Three.js files from the assets folder and checks the SHA-256 of each. A missing file rejects with

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `crypto` | `createHash` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/pinned.ts` | `THREE_MODULES` | Import |
| `../browser/render.ts` | `PinnedBytes` | Import (type-only) |
| `../assets.ts` | `readAsset` | Import |
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Functions: `pinnedThree`

---

### `src/mesh/prc-bits.ts` - Wire values for the binary exponents -149 through 127 of single precision inputs.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Classes: `PrcBits`
- Constants: `EXPONENTS`

---

### `src/mesh/prc.ts` - prc module

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `crypto` | `createHash` |
| `zlib` | `deflateSync` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `./finite.ts` | `assertFinite` | Import |
| `./glb.ts` | `DEFAULT_COLOUR, triangleGroups, TriangleGroup` | Import |
| `./prc-bits.ts` | `PrcBits` | Import |
| `./read.ts` | `CadMesh, CadProduct` | Import (type-only) |

**Exports:**
- Functions: `writePrc`

---

### `src/mesh/read-3mf.ts` - The 3MF reader of the mesh stage (design section "OBJ and 3MF"). A 3MF file is a ZIP archive. The reader reads the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError, copyError` | Import |
| `../xml/strict.ts` | `readXml, xmlAttribute, XmlElement` | Import |
| `./read.ts` | `MeshFile` | Import (type-only) |
| `./threemf-model.ts` | `MAX_3MF_COPIES, read3mfModel` | Import |
| `./unzip.ts` | `ZIP_LIMITS, readZipDirectory, readZipEntry, ZipDirectory, ZipLimits` | Import |

**Exports:**
- Interfaces: `ThreeMfLimits`
- Functions: `read3mf`
- Constants: `THREEMF_LIMITS`, `THREEMF_FALLBACK_WARNING`

---

### `src/mesh/read-glb.ts` - Rejects JSON text that nests deeper than MAX_NESTING with E_LIMIT, in one pass over the bytes, before the JSON parser

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |
| `./read.ts` | `MESH_NAME_MAX, CadFace, CadMesh` | Import |

**Exports:**
- Functions: `readGlb`

---

### `src/mesh/read-obj.ts` - The OBJ reader of the mesh stage (design section "OBJ and 3MF"). The source is text. The reader reads the vertices

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError, inputError` | Import |
| `./ascii-number.ts` | `parseStringFloat` | Import |
| `./grow.ts` | `withRoom` | Import |
| `./read.ts` | `MESH_NAME_MAX, CadMesh, MeshFile` | Import |

**Exports:**
- Functions: `readObj`
- Constants: `MAX_OBJ_STATEMENT`, `OBJ_FAN_WARNING`, `OBJ_MATERIAL_WARNING`, `OBJ_LINES_WARNING`

---

### `src/mesh/read-ply.ts` - Select the point viewer for model files with no face records. The chosen backend still validates every record

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `./ascii-number.ts` | `parseAsciiFloat` | Import |
| `./grow.ts` | `withRoom` | Import |
| `./read.ts` | `CadMesh` | Import (type-only) |

**Exports:**
- Interfaces: `PlyFile`
- Functions: `isPlyPointCloud`, `readPly`

---

### `src/mesh/read-stl.ts` - The facet count of a binary STL file, or undefined when the bytes are not a binary file. A file is binary when its

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError, inputError` | Import |
| `./ascii-number.ts` | `parseAsciiFloat` | Import |
| `./read.ts` | `MESH_NAME_MAX, CadMesh` | Import |

**Exports:**
- Functions: `binaryFacetCount`, `startsWithSolid`, `readStl`

---

### `src/mesh/read-usd.ts` - The USD sources of the mesh stage (design section "USD input"): the reader of a render request with the input type

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `WorkerJob` | Import (type-only) |
| `./read.ts` | `CadMesh` | Import (type-only) |
| `./usdc.ts` | `readUsdc` | Import |
| `./usda-mesh.ts` | `readUsda` | Import |
| `./usdz-read.ts` | `readUsdz` | Import |

**Exports:**
- Functions: `readUsdRequest`
- Constants: `USD_SOURCE_TYPES`

---

### `src/mesh/read.ts` - Reads a STEP, IGES or BREP file to meshes. The linear unit applies to STEP and IGES only.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../options.ts` | `LINEAR_UNITS` | Import |
| `./file-unit.ts` | `checkFileUnit` | Import |

**Exports:**
- Interfaces: `CadFace`, `CadMesh`, `MeshFile`, `CadProduct`
- Types: `CadFormat`, `LinearUnit`
- Functions: `readCad`
- Constants: `MESH_NAME_MAX`

---

### `src/mesh/section-index.ts` - A grid over a list of boxes. A query gives the index of each box that meets the query box, in ascending order. The

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../scan-work.ts` | `countSteps` | Import |

**Exports:**
- Classes: `BoxIndex`, `PartEdges`
- Interfaces: `Box`
- Functions: `boxOfPolygons`

---

### `src/mesh/stl.ts` - Writes the meshes as one binary STL file, little-endian. Each facet normal comes from the vertices of the facet

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../wasm/index.ts` | `encodeStlFacets, MESH_BOUNDS_WASM_MIN_VERTS, meshBoundsAndFinite, STL_WASM_MIN_FACETS` | Import |
| `./finite.ts` | `assertFinite` | Import |
| `./read.ts` | `CadMesh` | Import (type-only) |

**Exports:**
- Functions: `stlFacetCount`, `stlByteLength`, `writeStl`

---

### `src/mesh/structure.ts` - The flat node list of a checked CAD document: the parent before its children, the root first. Each node keeps its

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../structure/types.ts` | `SolidNode` | Import (type-only) |
| `./cad-document.ts` | `CadDocument, CadNode` | Import (type-only) |

**Exports:**
- Functions: `solidNodes`

---

### `src/mesh/threemf-model.ts` - The reader of the 3D model part of a 3MF package (design section "OBJ and 3MF"). The part goes through the strict

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../diagnostics.ts` | `WarningKinds` | Import |
| `../errors.ts` | `RenderError, stageError, ErrorLimit` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |
| `../xml/strict.ts` | `readXml, xmlAttribute, xmlPosition, XmlElement` | Import |
| `./ascii-number.ts` | `parseStringFloat` | Import |
| `./grow.ts` | `withRoom` | Import |
| `./read.ts` | `MESH_NAME_MAX, CadFace, CadMesh, MeshFile` | Import |

**Exports:**
- Functions: `read3mfModel`
- Constants: `THREEMF_CORE_NAMESPACE`, `MAX_3MF_COPIES`, `THREEMF_PROPERTY_WARNING`

---

### `src/mesh/threemf.ts` - The 3MF writer of the mesh stage (design section "CAD"). The output is a 3MF Core package: a ZIP archive with

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../svg/safe.ts` | `escapeXml` | Import |
| `./finite.ts` | `assertFinite` | Import |
| `./glb.ts` | `DEFAULT_COLOUR, materialName, triangleGroups` | Import |
| `./read.ts` | `CadMesh` | Import (type-only) |
| `./zip.ts` | `writeStoredZip` | Import |

**Exports:**
- Functions: `escapeAttribute`, `threemfByteLength`, `write3mf`

---

### `src/mesh/triangle-view.ts` - triangle-view module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `limitError, RenderError` | Import |
| `../svg/safe.ts` | `escapeXml` | Import |
| `../worker/protocol.ts` | `BackendSettings` | Import (type-only) |

**Exports:**
- Types: `ReadMesh`
- Functions: `triangleView`

---

### `src/mesh/u3d.ts` - u3d module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `./finite.ts` | `assertFinite` | Import |
| `./read.ts` | `CadMesh` | Import (type-only) |

**Exports:**
- Functions: `writeU3d`

---

### `src/mesh/unzip.ts` - The ZIP reader of the mesh stage (design section "OBJ and 3MF"). The 3MF reader and the USD package reader use it.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `zlib` | `inflateRawSync` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../limits.ts` | `LimitId` | Import (type-only) |
| `./zip.ts` | `crc32` | Import |

**Exports:**
- Interfaces: `ZipLimits`, `ZipDirectoryEntry`, `ZipDirectory`
- Functions: `shown`, `readZipDirectory`, `readZipEntry`
- Constants: `ZIP_LIMITS`, `DESCRIPTOR_FLAG`

---

### `src/mesh/usd.ts` - The USD writers of the mesh stage (design section "USD output"). The `usda` output is a Universal Scene Description

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `./finite.ts` | `assertFinite` | Import |
| `./glb.ts` | `DEFAULT_COLOUR, materialName, triangleGroups` | Import |
| `./read.ts` | `CadMesh, LinearUnit` | Import (type-only) |
| `./zip.ts` | `writeStoredZip` | Import |

**Exports:**
- Interfaces: `UsdOptions`
- Functions:

  ```text
  usdUpAxis, floatText, usdIdentifier, uniqueIdentifier, escapeUsdString, usdaByteLength,
  usdzByteLength, writeUsda, writeUsdz
  ```

- Constants: `USD_METERS_PER_UNIT`

---

### `src/mesh/usda-mesh.ts` - The USD text reader of the mesh stage (design section "USD input"). It gives the meshes of one `usda` text in the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError, inputError, stageError, ErrorLimit` | Import |
| `./read.ts` | `MESH_NAME_MAX, CadFace, CadMesh` | Import |
| `./usda-parse.ts` | `parseUsda, UsdaLayer, UsdaMesh, UsdaPosition, UsdaPrim` | Import |

**Exports:**
- Interfaces: `UsdaResult`
- Functions: `readUsda`, `buildUsdMeshes`

---

### `src/mesh/usda-parse.ts` - The parser of the USD text reader (design sections "USD text grammar", "USD stage data and prims" and "USD

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../diagnostics.ts` | `WarningKinds` | Import |
| `../errors.ts` | `RenderError, inputError, ErrorLimit, stageError` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |
| `./ascii-number.ts` | `parseStringFloat` | Import |
| `./usda-tokens.ts` | `decodeUsdaString, nextToken, skipUsdaBlanks, usdaScanner, UsdaScanner, UsdaToken` | Import |

**Exports:**
- Interfaces: `UsdaPosition`, `UsdaArray`, `UsdaOp`, `UsdaOpOrder`, `UsdaMesh`, `UsdaPrim`, `UsdaLayer`
- Types: `UsdaPrimType`
- Functions: `parseUsda`
- Constants: `MAX_USDA_OPS`

---

### `src/mesh/usda-tokens.ts` - The tokenizer of the USD text reader (design section "USD text tokens"). It reads each character one time, from left

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError, inputError` | Import |
| `./ascii-number.ts` | `parseStringFloat` | Import |

**Exports:**
- Interfaces: `UsdaToken`, `UsdaScanner`
- Types: `UsdaTokenKind`
- Functions: `usdaScanner`, `skipUsdaBlanks`, `nextToken`, `decodeUsdaString`
- Constants: `MAX_USDA_TOKENS`

---

### `src/mesh/usdc-tables.ts` - usdc-tables module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Classes: `CrateCursor`
- Interfaces: `CratePath`
- Functions: `invalid`, `unsupported`, `cap`, `decodeLz4`, `differences`, `crateTables`

---

### `src/mesh/usdc.ts` - usdc module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `isRenderError, copyError` | Import |
| `./usda-mesh.ts` | `buildUsdMeshes, UsdaResult` | Import |
| `./usda-parse.ts` | `UsdaLayer, UsdaPrim` | Import (type-only) |
| `./usdc-tables.ts` | `cap, CrateCursor, crateTables, invalid, unsupported, CratePath` | Import |

**Exports:**
- Functions: `readUsdc`

---

### `src/mesh/usdz-read.ts` - The reader of a USD package (design section "USD input", part "USD packages"). A `usdz` file is a ZIP archive with

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `./unzip.ts` | `DESCRIPTOR_FLAG, readZipDirectory, shown` | Import |
| `./zip.ts` | `crc32` | Import |
| `./usdc.ts` | `readUsdc` | Import |
| `./usda-mesh.ts` | `readUsda, UsdaResult` | Import |

**Exports:**
- Interfaces: `UsdzEntry`, `UsdzLayer`
- Functions: `readUsdzEntries`, `readUsdzLayer`, `readUsdz`

---

### `src/mesh/viewer-script.ts` - The module script of the viewer page. The page builder replaces three markers before it writes the page:

**Exports:**
- Constants: `VIEWER_SCRIPT`

---

### `src/mesh/viewer.ts` - The JSON text of a value for the body of a script element. Each < becomes the six characters backslash, u, 0, 0, 3 and

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/pinned.ts` | `THREE_MAIN_URL, THREE_MODULES` | Import |
| `../svg/safe.ts` | `escapeHtmlText` | Import |
| `./viewer-script.ts` | `VIEWER_SCRIPT` | Import |

**Exports:**
- Interfaces: `ViewerOptions`
- Functions: `jsonForScript`, `viewerPageHtml`

---

### `src/mesh/wall-clearance.ts` - The possible thin-wall intervals of a solid with three common orthogonal face directions. A lower and upper face

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./cad-document.ts` | `SolidNode, Vec3` | Import (type-only) |
| `./edges.ts` | `EdgeMesh` | Import (type-only) |

**Exports:**
- Interfaces: `WallProjection`, `CurvedNotchProfiles`
- Functions: `possibleWallIntervals`, `intersectsWallIntervals`, `curvedNotchProfiles`

---

### `src/mesh/zip.ts` - The ZIP writer of the mesh stage (design sections "CAD" and "USD output"). The archive holds stored entries only:

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `zlib` | `*` |

**Exports:**
- Interfaces: `ZipEntry`
- Functions: `crc32`, `writeStoredZip`

---

<a id="model-dependencies"></a>

## Model Dependencies

### `src/model/arrays.ts` - The same checks apply to an axis at a scope root and to a sibling declaration.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `limitError` | Import |
| `../limits.ts` | `ModelLimits` | Import (type-only) |
| `./fields.ts` | `count, fields, invalid, list, object, text, unsupported, Fields` | Import |
| `./names.ts` | `validId` | Import |
| `./numbers.ts` | `readNumber, NumericType` | Import |
| `./json.ts` | `writeModelJson` | Import |
| `./vocabulary.ts` | `UNITS` | Import |

**Exports:**
- Interfaces: `Axes`
- Functions: `checkAxis`, `checkTable`, `axisScope`, `checkTick`, `checkArray`

---

### `src/model/container.ts` - The model scanner has already excluded cycles. Keep deep unknown fields off the call stack.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `crypto` | `createHash` |
| `zlib` | `inflateSync` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `limitError, RenderError` | Import |
| `../limits.ts` | `ModelLimits` | Import (type-only) |
| `./json.ts` | `writeModelJson` | Import |
| `./fields.ts` | `count, object, Fields` | Import |

**Exports:**
- Interfaces: `ChunkUse`
- Functions: `collectChunkUses`, `readContainer`, `writeContainer`

---

### `src/model/digest.ts` - Each pass uses bounded storage, independent of the number of values.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `crypto` | `createHash` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `isRenderError` | Import |
| `./fields.ts` | `object, own, Fields` | Import |
| `./json.ts` | `streamModelJson` | Import |
| `./numbers.ts` | `readNumber, numberValue, NumericType` | Import |
| `./reader.ts` | `Checked, Element, Model` | Import (type-only) |
| `./vocabulary.ts` | `BASE, CORE` | Import |

**Exports:**
- Functions: `modelDigest`

---

### `src/model/expand.ts` - One scan per placed definition. Repeated uses multiply the resulting cost.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `limitError` | Import |
| `./fields.ts` | `count, fields, invalid, list, object, text` | Import |
| `./json.ts` | `streamModelJson` | Import |
| `./names.ts` | `IdScope` | Import |
| `./reader.ts` | `Checked, Element` | Import (type-only) |

**Exports:**
- Interfaces: `Placement`
- Functions: `checkExpansion`, `expandUses`

---

### `src/model/fields.ts` - fields module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Types: `Fields`
- Functions: `invalid`, `unsupported`, `object`, `fields`, `count`, `list`, `text`, `own`

---

### `src/model/index.ts` - The worker can lower the array limit. An application cannot raise the file codec budget.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../limits.ts` | `LIMITS` | Import |
| `../errors.ts` | `RenderError` | Import |
| `./json.ts` | `writeModelJson` | Import |
| `./reader.ts` | `packInlineModel, readModel, readModelContainer, Model` | Import |

**Exports:**
- Interfaces: `ModelFile`, `ModelFileOutput`
- Types: `ModelFileFormat`
- Functions: `modelFormatFromPath`, `modelFileName`, `readModelFile`, `convertModelFile`
- Constants: `MODEL_FILE_FORMATS`

---

### `src/model/json.ts` - json module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `inputError, limitError, RenderError` | Import |
| `../limits.ts` | `LIMITS, modelLimits, ModelLimits` | Import |

**Exports:**
- Functions: `parseModelJson`, `writeModelJson`, `streamModelJson`

---

### `src/model/keys.ts` - keys module

**Exports:**
- Constants: `entryKeys`

---

### `src/model/manifest.ts` - The first column is permanent. Names and wire types may change under the version rules.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./vocabulary.ts` | `BASE, CORE, UNITS, Vocabulary` | Import |
| `../limits.ts` | `LIMITS` | Import |
| `./keys.ts` | `entryKeys` | Import |

**Exports:**
- Interfaces: `Entry`, `Part`
- Functions: `manifest`

---

### `src/model/names.ts` - names module

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `crypto` | `createHash` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Classes: `IdScope`
- Interfaces: `IdParts`
- Functions: `validFixedName`, `validPrefix`, `validVersion`, `validId`, `validOpenName`, `axisName`, `makeId`

---

### `src/model/numbers.ts` - numbers module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Types: `NumericType`
- Functions: `readNumber`, `numberValue`, `equalDerived`, `equal`

---

### `src/model/reader.ts` - Charge the decoded payload, including strings that live outside the JSON region.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `limitError` | Import |
| `../limits.ts` | `modelLimits, ModelLimits` | Import |
| `./arrays.ts` | `axisScope, checkArray, checkAxis, checkTable, checkTick, Axes` | Import |
| `./container.ts` | `collectChunkUses, readContainer, writeContainer` | Import |
| `./digest.ts` | `modelDigest` | Import |
| `./expand.ts` | `checkExpansion` | Import |
| `./fields.ts` | `count, fields, invalid, list, object, own, text, unsupported, Fields` | Import |
| `./json.ts` | `parseModelJson` | Import |
| `./names.ts` | `validFixedName, validId, validOpenName, validPrefix, validVersion` | Import |
| `./vocabulary.ts` | `BASE, CORE, UNITS, Kind, Vocabulary` | Import |

**Exports:**
- Interfaces: `Element`, `Model`, `Checked`
- Functions: `readModel`, `readModelAndDigest`, `packInlineModel`, `readModelContainer`

---

### `src/model/schema.ts` - schema module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./vocabulary.ts` | `BASE, CORE, Vocabulary` | Import |

**Exports:**
- Functions: `modelSchema`
- Constants: `engineChecks`

---

### `src/model/vocabulary.ts` - vocabulary module

**Exports:**
- Interfaces: `Kind`, `Vocabulary`
- Constants: `UNITS`, `BASE`, `CORE`

---

<a id="modelica-dependencies"></a>

## Modelica Dependencies

### `src/modelica/annotation.ts` - The bounded reader of the placement of a component. It reads the tokens of one annotation and takes number literals

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./tokens.ts` | `Token` | Import (type-only) |

**Exports:**
- Interfaces: `Placement`
- Functions: `readPlacement`
- Constants: `MAX_PLACEMENT_VALUE`, `UNREADABLE`

---

### `src/modelica/backend-json.ts` - Renders one Modelica source to json: the graph schema, with the graph of the selected view. The options are those

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../structure/write.ts` | `joinWarnings, writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./parse.ts` | `parseModelica` | Import |
| `./structure.ts` | `modelicaToGraph, readModelicaOptions` | Import |

**Exports:**
- Functions: `render`

---

### `src/modelica/backend-pdf.ts` - backend-pdf module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../mermaid/browser.ts` | `drawSvgToPdf` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `renderModelicaSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/modelica/backend-png.ts` - Renders one Modelica source to PNG: the SVG of the view, then the raster stage. The option scale multiplies the pixel

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/backend-png.ts` | `renderSvgStageToPng` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `renderModelicaSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/modelica/backend-svg.ts` - backend-svg module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `../graph/text.ts` | `sourceText` | Import |
| `./render.ts` | `renderModelicaSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/modelica/dot.ts` - The DOT writer of the Modelica stage. Each identifier of the DOT text is a number that the engine makes. Each text

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `escapeDot, escapeRecord` | Import |
| `../graph/dot.ts` | `LayoutEngine` | Import (type-only) |
| `../structure/types.ts` | `GraphNode, GraphStructure` | Import (type-only) |
| `./layout.ts` | `placementFactor, PlacedBox` | Import |

**Exports:**
- Interfaces: `ModelicaDot`
- Functions: `modelicaToDot`
- Constants: `OVERLAP_WARNING`

---

### `src/modelica/index.ts` - The public surface of the Modelica stage. The surface holds the tokenizer, the parser of the design subset, the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./tokens.ts` | `tokenize, stringValue, KEYWORDS, MAX_MODELICA_NAME, MAX_MODELICA_TOKENS, Token, TokenKind` | Re-export |
| `./parse.ts` | `parseModelica, CLASS_KINDS, MAX_MODELICA_PATH, MAX_MODELICA_TEXT, ModelicaModel, ModelicaClass, ModelicaKind, ModelicaComponent, ModelicaConnect, ModelicaReference, ModelicaExtends` | Re-export |
| `./annotation.ts` | `readPlacement, MAX_PLACEMENT_VALUE, UNREADABLE, Placement` | Re-export |
| `./structure.ts` | `readModelicaOptions, modelicaToGraph, MAX_MODELICA_NODES, MAX_MODELICA_EDGES, ModelicaOptions, ModelicaView, ModelicaLayout, ModelicaGraph` | Re-export |
| `./dot.ts` | `modelicaToDot, OVERLAP_WARNING, ModelicaDot` | Re-export |
| `./layout.ts` | `placementFactor, MAX_DRAWING_SIDE, PlacedBox` | Re-export |
| `./render.ts` | `renderModelicaSvg, ModelicaSvg` | Re-export |

**Exports:**
- Re-exports:

  ```text
  tokenize, stringValue, KEYWORDS, MAX_MODELICA_NAME, MAX_MODELICA_TOKENS, Token, TokenKind,
  parseModelica, CLASS_KINDS, MAX_MODELICA_PATH, MAX_MODELICA_TEXT, ModelicaModel, ModelicaClass,
  ModelicaKind, ModelicaComponent, ModelicaConnect, ModelicaReference, ModelicaExtends, readPlacement,
  MAX_PLACEMENT_VALUE, UNREADABLE, Placement, readModelicaOptions, modelicaToGraph,
  MAX_MODELICA_NODES, MAX_MODELICA_EDGES, ModelicaOptions, ModelicaView, ModelicaLayout,
  ModelicaGraph, modelicaToDot, OVERLAP_WARNING, ModelicaDot, placementFactor, MAX_DRAWING_SIDE,
  PlacedBox, renderModelicaSvg, ModelicaSvg
  ```


---

### `src/modelica/layout.ts` - The scale of the placement layout. The layout multiplies each centre of the source by one factor, so the positions

**Exports:**
- Interfaces: `PlacedBox`
- Functions: `placementFactor`
- Constants: `MAX_DRAWING_SIDE`

---

### `src/modelica/parse.ts` - The parser of the Modelica stage. It reads the subset of the design: the classes, the component clauses, the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `inputError, RenderError` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |
| `../options.ts` | `MODELICA_CLASS_MAX` | Import |
| `./annotation.ts` | `readPlacement, UNREADABLE, Placement` | Import |
| `./tokens.ts` | `MAX_MODELICA_TOKENS, stringValue, tokenize, Token` | Import |

**Exports:**
- Interfaces: `ModelicaComponent`, `ModelicaReference`, `ModelicaConnect`, `ModelicaExtends`, `ModelicaClass`, `ModelicaModel`
- Types: `ModelicaKind`
- Functions: `parseModelica`
- Constants: `MAX_MODELICA_TEXT`, `MAX_MODELICA_PATH`, `CLASS_KINDS`

---

### `src/modelica/render.ts` - Renders one Modelica source to SVG: the options, the parser, the graph of the view, the DOT writer, then the graph

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/dot.ts` | `modelDotToSvg` | Import |
| `../svg/safe.ts` | `FORBIDDEN_CHAR_WARNING, holdsForbiddenChar` | Import |
| `./dot.ts` | `modelicaToDot` | Import |
| `./parse.ts` | `parseModelica` | Import |
| `./structure.ts` | `modelicaToGraph, readModelicaOptions` | Import |

**Exports:**
- Interfaces: `ModelicaSvg`
- Functions: `renderModelicaSvg`

---

### `src/modelica/structure.ts` - The views of the Modelica stage. Each view is a graph of the `graph` schema. The DOT writer draws that graph, and the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError, inputError` | Import |
| `../options.ts` | `MODELICA_CLASS_MAX, MODELICA_LAYOUTS, MODELICA_VIEWS` | Import |
| `../structure/types.ts` | `STRUCTURE_VERSION, GraphEdge, GraphNode, GraphStructure` | Import |
| `./parse.ts` | `ModelicaClass, ModelicaComponent, ModelicaModel, ModelicaReference` | Import (type-only) |

**Exports:**
- Interfaces: `ModelicaOptions`, `ModelicaGraph`
- Types: `ModelicaView`, `ModelicaLayout`
- Functions: `readModelicaOptions`, `modelicaToGraph`
- Constants: `MAX_MODELICA_NODES`, `MAX_MODELICA_EDGES`

---

### `src/modelica/tokens.ts` - The tokenizer of the Modelica stage. It reads the source one time. It checks that the brackets are balanced, so the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `inputError, RenderError` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |

**Exports:**
- Interfaces: `Token`
- Types: `TokenKind`
- Functions: `stringValue`, `tokenize`
- Constants: `MAX_MODELICA_TOKENS`, `MAX_MODELICA_NAME`, `KEYWORDS`

---

<a id="molecule-dependencies"></a>

## Molecule Dependencies

### `src/molecule/backend-json.ts` - The molecule schema of one molecule: each atom of the source, the bonds and the counts. The explicit bonds of the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../structure/types.ts` | `STRUCTURE_VERSION, MoleculeAtomEntry, MoleculeStructure` | Import |
| `../structure/write.ts` | `joinWarnings, writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./bonds.ts` | `moleculeBonds` | Import |
| `./model.ts` | `Molecule` | Import (type-only) |
| `./read.ts` | `readMoleculeRequest` | Import |

**Exports:**
- Functions: `moleculeStructure`, `render`

---

### `src/molecule/bonds.ts` - Finds the bonds of the atoms from their distances. The search puts each atom in a cell of a uniform grid and compares

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `./elements.ts` | `elementData` | Import |
| `./model.ts` | `Molecule, MoleculeAtom` | Import (type-only) |

**Exports:**
- Interfaces: `BondSearch`, `MoleculeBonds`
- Functions: `findBonds`, `moleculeBonds`
- Constants: `BOND_FACTOR`, `MIN_BOND`, `MIN_CELL`, `MAX_COMPARISONS_PER_ATOM`, `MAX_BONDS_PER_ATOM`

---

### `src/molecule/build.ts` - Checks the options of a molecule drawing. An unknown key or a bad value rejects with E_INPUT. Only `pdb` takes

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../mesh/read.ts` | `CadFace, CadMesh` | Import (type-only) |
| `./elements.ts` | `elementData` | Import |
| `./model.ts` | `Molecule, MoleculeType` | Import (type-only) |
| `./shapes.ts` | `DETAIL_LEVELS, unitCylinder, unitSphere, UnitShape` | Import |
| `../options.ts` | `MOLECULE_STYLES` | Import |

**Exports:**
- Interfaces: `MoleculeOptions`, `MoleculeMesh`
- Types: `MoleculeStyle`
- Functions: `readMoleculeOptions`, `chooseDetail`, `buildMoleculeMesh`
- Constants: `DETAIL_BUDGET`, `AUTO_STICK_ATOMS`, `BALL_FACTOR`, `BALL_BOND_RADIUS`, `STICK_RADIUS`, `CELL_EDGE_RADIUS`, `CELL_COLOR`

---

### `src/molecule/cell.ts` - The vectors of a cell with the lengths a, b and c and the angles alpha, beta and gamma in degrees. The axis a is along

**Exports:**
- Types: `CellVectors`
- Functions: `cellVectors`, `fractionalToCartesian`

---

### `src/molecule/elements.ts` - The element table of the molecule readers, of the design section "The element table". The numbers are common textbook

**Exports:**
- Interfaces: `ElementData`
- Functions: `normalizeSymbol`, `isKnownElement`, `symbolOfNumber`, `elementData`
- Constants: `DEFAULT_COVALENT`, `DEFAULT_DISPLAY`, `DEFAULT_COLOR`, `ELEMENT_COUNT`

---

### `src/molecule/index.ts` - Package entry point for molecule (re-exports 40 symbols)

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./elements.ts` | `ELEMENT_COUNT, elementData, isKnownElement, normalizeSymbol, symbolOfNumber` | Re-export |
| `./elements.ts` | `ElementData` | Re-export (type-only) |
| `./model.ts` | `MAX_ATOMS, MAX_COORDINATE, MAX_LINE_CHARS, MAX_TEXT_CHARS, MOLECULE_TYPES` | Re-export |
| `./model.ts` | `Molecule, MoleculeAtom, MoleculeCell, MoleculeType` | Re-export (type-only) |
| `./read-xyz.ts` | `readXyz` | Re-export |
| `./read-pdb.ts` | `readPdb` | Re-export |
| `./read-cif.ts` | `cifTokens, parseCifNumber, readCif` | Re-export |
| `./read-cif.ts` | `CifToken` | Re-export (type-only) |
| `./cell.ts` | `cellVectors, fractionalToCartesian` | Re-export |
| `./cell.ts` | `CellVectors` | Re-export (type-only) |
| `./bonds.ts` | `findBonds, moleculeBonds` | Re-export |
| `./bonds.ts` | `BondSearch, MoleculeBonds` | Re-export (type-only) |
| `./shapes.ts` | `unitCylinder, unitSphere, DETAIL_LEVELS` | Re-export |
| `./build.ts` | `buildMoleculeMesh, chooseDetail, readMoleculeOptions, MOLECULE_STYLES` | Re-export |
| `./build.ts` | `MoleculeMesh, MoleculeOptions, MoleculeStyle` | Re-export (type-only) |
| `./read.ts` | `isMoleculeType, readMolecule` | Re-export |

**Exports:**
- Re-exports:

  ```text
  ELEMENT_COUNT, elementData, isKnownElement, normalizeSymbol, symbolOfNumber, ElementData, MAX_ATOMS,
  MAX_COORDINATE, MAX_LINE_CHARS, MAX_TEXT_CHARS, MOLECULE_TYPES, Molecule, MoleculeAtom,
  MoleculeCell, MoleculeType, readXyz, readPdb, cifTokens, parseCifNumber, readCif, CifToken,
  cellVectors, fractionalToCartesian, CellVectors, findBonds, moleculeBonds, BondSearch,
  MoleculeBonds, unitCylinder, unitSphere, DETAIL_LEVELS, buildMoleculeMesh, chooseDetail,
  readMoleculeOptions, MOLECULE_STYLES, MoleculeMesh, MoleculeOptions, MoleculeStyle, isMoleculeType,
  readMolecule
  ```


---

### `src/molecule/model.ts` - The atom model that the XYZ, PDB and CIF readers share, with the limits and the line reader of the design section

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `inputError, RenderError` | Import |
| `./cell.ts` | `CellVectors` | Import (type-only) |
| `./elements.ts` | `isKnownElement, normalizeSymbol` | Import |

**Exports:**
- Interfaces: `MoleculeAtom`, `MoleculeCell`, `Molecule`, `LineReader`
- Types: `MoleculeType`
- Functions: `lineReader`, `parseDecimal`, `readCoordinate`, `cutText`, `checkAtomCount`, `unknownElementWarnings`, `symbolOf`
- Constants: `MOLECULE_TYPES`, `MAX_ATOMS`, `MAX_LINE_CHARS`, `MAX_TEXT_CHARS`, `MAX_COORDINATE`

---

### `src/molecule/read-cif.ts` - The reader of a CIF file, of the design section "CIF source": a tokenizer for a subset of the CIF 1.1 syntax, and the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `inputError, RenderError` | Import |
| `./cell.ts` | `cellVectors, fractionalToCartesian` | Import |
| `./elements.ts` | `isKnownElement, normalizeSymbol` | Import |
| `./model.ts` | `cutText, lineReader, MAX_COORDINATE, parseDecimal, unknownElementWarnings, Molecule, MoleculeAtom, MoleculeCell` | Import |

**Exports:**
- Interfaces: `CifToken`
- Functions: `parseCifNumber`, `readCif`
- Constants: `MAX_CIF_LOOP_ROWS`, `MAX_CIF_LOOP_COLUMNS`, `MAX_CIF_TEXT_CHARS`

---

### `src/molecule/read-pdb.ts` - Reads the first model of a PDB file: the ATOM and HETATM records, and the CONECT records as explicit bonds. A fault

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `inputError, RenderError` | Import |
| `./elements.ts` | `isKnownElement, normalizeSymbol` | Import |
| `./model.ts` | `checkAtomCount, cutText, lineReader, MAX_ATOMS, MAX_TEXT_CHARS, readCoordinate, unknownElementWarnings, Molecule, MoleculeAtom` | Import |

**Exports:**
- Functions: `readPdb`
- Constants: `MAX_EXPLICIT_BONDS_PER_ATOM`

---

### `src/molecule/read-xyz.ts` - Reads the first frame of an XYZ file. A fault of the source rejects with E_INPUT and its line, and a limit with

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `inputError` | Import |
| `./elements.ts` | `symbolOfNumber` | Import |
| `./model.ts` | `checkAtomCount, cutText, lineReader, readCoordinate, symbolOf, unknownElementWarnings, Molecule, MoleculeAtom` | Import |

**Exports:**
- Functions: `readXyz`

---

### `src/molecule/read.ts` - read module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `WorkerJob` | Import (type-only) |
| `./model.ts` | `MOLECULE_TYPES, Molecule, MoleculeType` | Import |
| `./read-cif.ts` | `readCif` | Import |
| `./read-pdb.ts` | `readPdb` | Import |
| `./read-xyz.ts` | `readXyz` | Import |

**Exports:**
- Functions: `isMoleculeType`, `readMolecule`, `readMoleculeRequest`

---

### `src/molecule/render.ts` - Reads the molecule of a render request and builds its mesh. The options are checked before the source is read. The

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../mesh/read.ts` | `CadMesh` | Import (type-only) |
| `../worker/protocol.ts` | `WorkerJob` | Import (type-only) |
| `./bonds.ts` | `moleculeBonds` | Import |
| `./build.ts` | `buildMoleculeMesh, readMoleculeOptions` | Import |
| `./model.ts` | `MoleculeType` | Import (type-only) |
| `./read.ts` | `isMoleculeType, readMoleculeRequest` | Import |

**Exports:**
- Functions: `moleculeMeshes`

---

### `src/molecule/shapes.ts` - The unit sphere of a level: an icosahedron or an octahedron, with each triangle divided into four as many times as

**Exports:**
- Interfaces: `UnitShape`
- Functions: `unitSphere`, `unitCylinder`
- Constants: `DETAIL_LEVELS`

---

<a id="netcdf-dependencies"></a>

## Netcdf Dependencies

### `src/netcdf/backend.ts` - backend module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../dataset/render.ts` | `renderDataset` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../structure/write.ts` | `writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./reader.ts` | `readNetcdf` | Import |

**Exports:**
- Functions: `render`

---

### `src/netcdf/reader.ts` - Reads the three classic formats of netCDF. Counts and offsets are big-endian. The byte cursor checks every

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../dataset/render.ts` | `DatasetVariable` | Import (type-only) |
| `../errors.ts` | `RenderError` | Import |
| `../structure/types.ts` | `DatasetAttribute, DatasetStructure` | Import (type-only) |

**Exports:**
- Interfaces: `NetcdfFile`
- Functions: `readNetcdf`

---

<a id="network-dependencies"></a>

## Network Dependencies

### `src/network/backend-json.ts` - Renders one GraphML or GEXF source to json: the graph schema. The output takes the option label only, and no limit

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../structure/write.ts` | `joinWarnings, writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./labels.ts` | `selectLabel` | Import |
| `./options.ts` | `readNetworkOptions` | Import |
| `./render.ts` | `networkFormat, readNetwork` | Import |
| `./structure.ts` | `networkToGraph` | Import |

**Exports:**
- Functions: `render`

---

### `src/network/backend-pdf.ts` - backend-pdf module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../mermaid/browser.ts` | `drawSvgToPdf` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `networkFormat, renderNetworkSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/network/backend-png.ts` - Renders one GraphML or GEXF source to PNG: the SVG of the graph, then the raster stage. The option scale multiplies

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/backend-png.ts` | `renderSvgStageToPng` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `networkFormat, renderNetworkSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/network/backend-svg.ts` - backend-svg module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `../graph/text.ts` | `sourceText` | Import |
| `./render.ts` | `networkFormat, renderNetworkSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/network/dot.ts` - The DOT writer of the network stage. Each identifier of the DOT text is a number of the engine. Each label of the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `escapeDot` | Import |
| `./labels.ts` | `edgeLabel, nodeLabel` | Import |
| `./model.ts` | `NetworkGraph, NetworkNode` | Import (type-only) |
| `./options.ts` | `NetworkLayout, RankDirection` | Import (type-only) |

**Exports:**
- Interfaces: `NetworkDotOptions`, `NetworkDot`
- Functions: `weightOf`, `lineWidths`, `networkToDot`

---

### `src/network/gexf.ts` - The GEXF reader. It reads the tree of the XML reader and gives the model of the first graph: the nodes, the edges,

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../xml/strict.ts` | `readXml, shownName, xmlAttribute, XmlElement` | Import |
| `./graphml.ts` | `VENDOR_KIND` | Import |
| `./model.ts` | `attributeClass, EDGE_DIRECTIONS, networkBuilder, AttributeClass, EdgeDirection, NetworkGraph, NetworkNode` | Import |

**Exports:**
- Functions: `readGexf`
- Constants: `GEXF_NAMESPACES`

---

### `src/network/graphml.ts` - The GraphML reader. It reads the tree of the XML reader and gives the model of the first graph: the nodes, the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../xml/strict.ts` | `readXml, shownName, xmlAttribute, XmlElement` | Import |
| `./model.ts` | `attributeClass, networkBuilder, AttributeClass, EdgeDirection, NetworkGraph, NetworkNode` | Import |

**Exports:**
- Functions: `readGraphml`
- Constants: `GRAPHML_NAMESPACE`, `VENDOR_KIND`

---

### `src/network/index.ts` - The public surface of the network stage. The surface holds the GraphML reader, the GEXF reader, the graph model, the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./graphml.ts` | `readGraphml, GRAPHML_NAMESPACE` | Re-export |
| `./gexf.ts` | `readGexf, GEXF_NAMESPACES` | Re-export |
| `./model.ts` | `MAX_NETWORK_ATTRIBUTES, MAX_NETWORK_EDGES, MAX_NETWORK_LABEL, MAX_NETWORK_NODES, EdgeDirection, NetworkEdge, NetworkFormat, NetworkGraph, NetworkNode` | Re-export |
| `./labels.ts` | `selectLabel` | Re-export |
| `./options.ts` | `checkLayoutLimits, LAYOUT_LIMITS, NETWORK_LAYOUTS, RANK_DIRECTIONS, NetworkLayout, NetworkOptions, RankDirection` | Re-export |
| `./dot.ts` | `networkToDot, NetworkDot, NetworkDotOptions` | Re-export |
| `./structure.ts` | `networkToGraph` | Re-export |
| `./render.ts` | `readNetwork, renderNetworkSvg, NetworkSvg` | Re-export |

**Exports:**
- Re-exports:

  ```text
  readGraphml, GRAPHML_NAMESPACE, readGexf, GEXF_NAMESPACES, MAX_NETWORK_ATTRIBUTES,
  MAX_NETWORK_EDGES, MAX_NETWORK_LABEL, MAX_NETWORK_NODES, EdgeDirection, NetworkEdge, NetworkFormat,
  NetworkGraph, NetworkNode, selectLabel, checkLayoutLimits, LAYOUT_LIMITS, NETWORK_LAYOUTS,
  RANK_DIRECTIONS, NetworkLayout, NetworkOptions, RankDirection, networkToDot, NetworkDot,
  NetworkDotOptions, networkToGraph, readNetwork, renderNetworkSvg, NetworkSvg
  ```


---

### `src/network/labels.ts` - Selects the node attribute that the drawing shows, and checks the length of each label. The result is the name of

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../xml/strict.ts` | `shownName` | Import |
| `./model.ts` | `MAX_NETWORK_LABEL, NetworkEdge, NetworkGraph, NetworkNode` | Import |

**Exports:**
- Functions: `nodeLabel`, `edgeLabel`, `selectLabel`

---

### `src/network/model.ts` - The graph model of the network stage: the nodes, the edges and the declared attributes of one GraphML or GEXF file.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../diagnostics.ts` | `WarningKinds` | Import |
| `../errors.ts` | `stageError, ErrorLimit` | Import |
| `../xml/strict.ts` | `shownName, xmlLines, xmlPosition, XmlElement` | Import |

**Exports:**
- Interfaces: `NetworkNode`, `NetworkEdge`, `NetworkGraph`, `AttributeDeclaration`, `AttributeClass`, `NetworkBuilder`
- Types: `NetworkFormat`, `EdgeDirection`
- Functions: `attributeClass`, `networkBuilder`
- Constants: `MAX_NETWORK_NODES`, `MAX_NETWORK_EDGES`, `MAX_NETWORK_ATTRIBUTES`, `MAX_NETWORK_LABEL`, `EDGE_DIRECTIONS`

---

### `src/network/options.ts` - The most nodes and edges that each engine draws. The time of a layout grows fast with the size, and each engine

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../graph/dot.ts` | `LayoutEngine` | Import (type-only) |

**Exports:**
- Interfaces: `NetworkOptions`
- Types: `NetworkLayout`, `RankDirection`
- Functions: `readNetworkOptions`, `checkLayoutLimits`
- Constants: `NETWORK_LAYOUTS`, `RANK_DIRECTIONS`, `LABEL_OPTION_MAX`, `LAYOUT_LIMITS`

---

### `src/network/render.ts` - Renders one GraphML or GEXF source to SVG: the options, the reader, the label selection and the limits of the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/dot.ts` | `modelDotToSvg` | Import |
| `./dot.ts` | `networkToDot` | Import |
| `./gexf.ts` | `readGexf` | Import |
| `./graphml.ts` | `readGraphml` | Import |
| `./labels.ts` | `selectLabel` | Import |
| `./model.ts` | `NetworkFormat, NetworkGraph` | Import (type-only) |
| `./options.ts` | `checkLayoutLimits, readNetworkOptions` | Import |

**Exports:**
- Interfaces: `NetworkSvg`
- Functions: `readNetwork`, `networkFormat`, `renderNetworkSvg`

---

### `src/network/structure.ts` - Maps a network model to the graph schema. `labelAttribute` is the result of `selectLabel`. A node with a nested

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../structure/types.ts` | `STRUCTURE_VERSION, GraphEdge, GraphGroup, GraphNode, GraphStructure` | Import |
| `./labels.ts` | `edgeLabel, nodeLabel` | Import |
| `./model.ts` | `NetworkGraph, NetworkNode` | Import (type-only) |

**Exports:**
- Functions: `networkToGraph`

---

<a id="newick-dependencies"></a>

## Newick Dependencies

### `src/newick/backend-json.ts` - Renders one Newick source to json: the tree schema of the structure output. The output runs no layout, so it gives

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../structure/types.ts` | `STRUCTURE_VERSION, TreeNode, TreeStructure` | Import |
| `../structure/write.ts` | `writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./reader.ts` | `readNewick, NewickTree` | Import |

**Exports:**
- Functions: `newickToTree`, `render`

---

### `src/newick/backend-pdf.ts` - Renders one Newick source to pdf: the SVG of the tree, then the pdf of that SVG in the browser stage. The page has

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/input.ts` | `MAX_SIDE` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../mermaid/browser.ts` | `drawSvgToPdf` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `readNewickLayout, renderNewickSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/newick/backend-png.ts` - Renders one Newick source to PNG: the SVG of the tree, then the raster stage at the option scale. The raster stage

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/backend-png.ts` | `readScale, svgDocumentToPng` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `readNewickLayout, renderNewickSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/newick/backend-svg.ts` - backend-svg module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `readNewickLayout, renderNewickSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/newick/draw.ts` - The layout and the SVG writer of a Newick tree. Each step is a loop across the flat node list, with no recursion: a

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../options.ts` | `NEWICK_LAYOUTS` | Import (type-only) |
| `../svg/safe.ts` | `escapeXml` | Import |
| `./reader.ts` | `NewickNode, NewickTree` | Import (type-only) |

**Exports:**
- Interfaces: `TreeLayout`, `NewickDrawing`
- Types: `NewickLayout`
- Functions: `layoutTree`, `scaleBarLength`, `drawNewickTree`

---

### `src/newick/index.ts` - The public surface of the Newick stage. The surface holds the reader of the Newick grammar, the layout and the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./reader.ts` | `readNewick, MAX_NAME_CHARS, MAX_NEWICK_LEAVES, MAX_NEWICK_NODES, NewickNode, NewickTree` | Re-export |
| `./draw.ts` | `drawNewickTree, layoutTree, scaleBarLength, NewickDrawing, NewickLayout, TreeLayout` | Re-export |
| `./render.ts` | `readNewickLayout, renderNewickSvg, NewickSvg` | Re-export |
| `../options.ts` | `NEWICK_LAYOUTS` | Re-export |
| `./backend-json.ts` | `newickToTree` | Re-export |

**Exports:**
- Re-exports:

  ```text
  readNewick, MAX_NAME_CHARS, MAX_NEWICK_LEAVES, MAX_NEWICK_NODES, NewickNode, NewickTree,
  drawNewickTree, layoutTree, scaleBarLength, NewickDrawing, NewickLayout, TreeLayout,
  readNewickLayout, renderNewickSvg, NewickSvg, NEWICK_LAYOUTS, newickToTree
  ```


---

### `src/newick/reader.ts` - The reader of the Newick grammar of the design section "Newick". The reader is one loop with its own stack of the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `inputError, RenderError` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |

**Exports:**
- Interfaces: `NewickNode`, `NewickTree`
- Functions: `readNewick`
- Constants: `MAX_NEWICK_LEAVES`, `MAX_NEWICK_NODES`, `MAX_NAME_CHARS`

---

### `src/newick/render.ts` - Renders one Newick source to SVG: the reader, the drawing, then the sanitiser of the SVG output. The warnings of the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../svg/safe.ts` | `FORBIDDEN_CHAR_WARNING, holdsForbiddenChar, sanitizeSvg` | Import |
| `../options.ts` | `NEWICK_LAYOUTS` | Import |
| `./draw.ts` | `drawNewickTree, NewickLayout` | Import |
| `./reader.ts` | `readNewick` | Import |

**Exports:**
- Interfaces: `NewickSvg`
- Functions: `readNewickLayout`, `renderNewickSvg`

---

<a id="outline-dependencies"></a>

## Outline Dependencies

### `src/outline/backend.ts` - backend module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../structure/write.ts` | `writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./rows.ts` | `outlineRows, readOutline` | Import |
| `./translate.ts` | `isLeanDocument, leanToYaml, writeYaml, yamlToLean` | Import |
| `./views.ts` | `drawing, html, markdown, mathml` | Import |
| `./model.ts` | `*` | Import |
| `../graph/backend-png.ts` | `*` | Import |
| `../mermaid/browser.ts` | `*` | Import |
| `./mesh.ts` | `*` | Import |

**Exports:**
- Functions: `render`

---

### `src/outline/mesh.ts` - A bar per row, in millimetres. Read from high Y to low Y, with 1 mm gaps.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../mesh/backend-3mf.ts` | `render` | Import |
| `../mesh/backend-dxf.ts` | `render` | Import |
| `../mesh/backend-glb.ts` | `render` | Import |
| `../mesh/backend-pdf3d.ts` | `render` | Import |
| `../mesh/backend-prc.ts` | `render` | Import |
| `../mesh/backend-stl.ts` | `render` | Import |
| `../mesh/backend-u3d.ts` | `render` | Import |
| `../mesh/backend-usda.ts` | `render` | Import |
| `../mesh/backend-usdz.ts` | `render` | Import |
| `../mesh/cad-builder.ts` | `cadDocument, cube, translate, union` | Import |
| `../mesh/cad-document.ts` | `Rgb` | Import (type-only) |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./rows.ts` | `OutlineRow` | Import (type-only) |

**Exports:**
- Functions: `renderOutlineMesh`

---

### `src/outline/model.ts` - model module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../interchange/files.ts` | `packSourceFile` | Import |
| `../limits.ts` | `LIMITS` | Import |
| `../model/index.ts` | `convertModelFile, ModelFileFormat` | Import |
| `../worker/protocol.ts` | `BackendOutput` | Import (type-only) |
| `./rows.ts` | `Outline` | Import (type-only) |

**Exports:**
- Functions: `saveOutline`

---

### `src/outline/rows.ts` - rows module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `limitError, RenderError` | Import |
| `../lean/index.ts` | `parseLean` | Import |
| `../limits.ts` | `LIMITS` | Import |
| `../structure/types.ts` | `LeanStructure, YamlStructure` | Import (type-only) |
| `../yaml/index.ts` | `parseYaml` | Import |

**Exports:**
- Interfaces: `OutlineRow`
- Types: `Outline`
- Functions: `readOutline`, `jsonNumber`, `outlineRows`

---

### `src/outline/translate.ts` - JSON quoting also works for YAML. Escape control and line separator characters that JSON can leave intact.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `util` | `isDeepStrictEqual` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `inputError, isRenderError, limitError, RenderError` | Import |
| `../lean/index.ts` | `parseLean, LeanOutline` | Import |
| `../limits.ts` | `LIMITS` | Import |
| `../yaml/index.ts` | `parseYaml, YamlValue` | Import |
| `../yaml/scalar.ts` | `fitsImplicitKey` | Import |

**Exports:**
- Functions: `writeYaml`, `isLeanDocument`, `yamlToLean`, `leanToYaml`

---

### `src/outline/views.ts` - views module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../svg/safe.ts` | `escapeHtmlText, escapeXml, FORBIDDEN_CHAR_WARNING, sanitizeSvg, xmlSafe` | Import |
| `./rows.ts` | `OutlineRow` | Import (type-only) |

**Exports:**
- Functions: `markdown`, `html`, `mathml`, `drawing`

---

<a id="plot-dependencies"></a>

## Plot Dependencies

### `src/plot/backend-html.ts` - backend-html module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/page.ts` | `plotlyPageHtml` | Import |
| `../browser/pinned.ts` | `PLOTLY_CDN_URL, PLOTLY_SRI` | Import |
| `../svg/safe.ts` | `FORBIDDEN_CHAR_WARNING, holdsForbiddenChar` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-svg.ts` | `plotInput` | Import |
| `./reader.ts` | `readPlotFigure` | Import |

**Exports:**
- Functions: `render`

---

### `src/plot/backend-json.ts` - Renders plot, csv, tsv, touchstone or jcamp to json: the plot schema of the structure output. The reader checks the figu

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../diagnostics.ts` | `numberedSkips` | Import |
| `../structure/write.ts` | `joinWarnings, writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-svg.ts` | `plotInput` | Import |
| `./jcamp.ts` | `readJcamp` | Import |
| `./plotter.ts` | `plotToSvg` | Import |
| `./reader.ts` | `readPlotFigure` | Import |
| `./structure.ts` | `plotStructure` | Import |

**Exports:**
- Functions: `render`

---

### `src/plot/backend-pdf.ts` - Renders plot, csv, tsv, touchstone or jcamp to pdf: the SVG of the figure, then the pdf of that SVG in the browser stage

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/input.ts` | `MAX_SIDE` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../mermaid/browser.ts` | `drawSvgToPdf` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./backend-svg.ts` | `plotInput` | Import |
| `./plotter.ts` | `plotToSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/plot/backend-png.ts` - backend-png module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/backend-png.ts` | `readScale, svgDocumentToPng` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./plotter.ts` | `plotToSvg` | Import |
| `./backend-svg.ts` | `plotInput` | Import |

**Exports:**
- Functions: `render`

---

### `src/plot/backend-svg.ts` - Reads the figure source and the options of a plot backend. A `plot` request gives its JSON text and the lenient

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./plotter.ts` | `plotToSvg` | Import |
| `./jcamp.ts` | `jcampToFigure` | Import |
| `./table.ts` | `tableToFigure, TableOptions` | Import |
| `./touchstone.ts` | `touchstoneToFigure, TouchstoneOptions` | Import |
| `../cdf/plot-input.ts` | `cdfPlotInput` | Import |

**Exports:**
- Functions: `readPlotOptions`, `plotInput`, `render`

---

### `src/plot/control.ts` - Key values of a step response: final value, rise and settling times, overshoot in percent, and peak time.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Interfaces:

  ```text
  TransferFunction, Complex, ControlFigure, ControlResult, FrequencyOptions, TimeOptions,
  RootLocusOptions, BodeNumbers, StepNumbers, ImpulseNumbers, PoleZeroNumbers, NyquistNumbers,
  RootLocusNumbers
  ```

- Functions: `checkTransferFunction`, `polynomialRoots`, `bode`, `step`, `impulse`, `poleZero`, `nyquist`, `rootLocus`

---

### `src/plot/index.ts` - Package entry point for plot (re-exports 47 symbols)

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./plotter.ts` | `plotToSvg` | Re-export |
| `./plotter.ts` | `PlotSvg` | Re-export (type-only) |
| `./reader.ts` | `readPlotFigure` | Re-export |
| `./structure.ts` | `plotStructure` | Re-export |
| `./structure.ts` | `PlotFigure` | Re-export (type-only) |
| `./table.ts` | `tableToFigure` | Re-export |
| `./table.ts` | `TableFigure, TableOptions` | Re-export (type-only) |
| `./touchstone.ts` | `readTouchstone, touchstoneToFigure, magnitudeOf, toDb, toPhase, toVswr` | Re-export |
| `./touchstone.ts` | `TouchstoneData, TouchstoneOptions, TouchstoneFormat, TouchstoneParameter, TouchstoneUnit, TouchstoneView` | Re-export (type-only) |
| `./jcamp.ts` | `decodeAsdfLine, jcampToFigure, readJcamp` | Re-export |
| `./jcamp.ts` | `AsdfLine, JcampRecord, JcampSpectrum` | Re-export (type-only) |
| `./ticks.ts` | `linearTicks, logTicks, paddedRange` | Re-export |
| `./control.ts` | `bode, step, impulse, poleZero, nyquist, rootLocus, checkTransferFunction, polynomialRoots` | Re-export |
| `./control.ts` | `TransferFunction, Complex, ControlFigure, ControlResult, BodeNumbers, StepNumbers, ImpulseNumbers, PoleZeroNumbers, NyquistNumbers, RootLocusNumbers` | Re-export (type-only) |

**Exports:**
- Re-exports:

  ```text
  plotToSvg, PlotSvg, readPlotFigure, plotStructure, PlotFigure, tableToFigure, TableFigure,
  TableOptions, readTouchstone, touchstoneToFigure, magnitudeOf, toDb, toPhase, toVswr,
  TouchstoneData, TouchstoneOptions, TouchstoneFormat, TouchstoneParameter, TouchstoneUnit,
  TouchstoneView, decodeAsdfLine, jcampToFigure, readJcamp, AsdfLine, JcampRecord, JcampSpectrum,
  linearTicks, logTicks, paddedRange, bode, step, impulse, poleZero, nyquist, rootLocus,
  checkTransferFunction, polynomialRoots, TransferFunction, Complex, ControlFigure, ControlResult,
  BodeNumbers, StepNumbers, ImpulseNumbers, PoleZeroNumbers, NyquistNumbers, RootLocusNumbers
  ```


---

### `src/plot/jcamp.ts` - Decodes one data line of an XYDATA table: one X value, then the Y values in the forms AFFN, PAC, SQZ, DIF and DUP.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `./table.ts` | `MAX_BARS, barFigure, TableFigure` | Import |

**Exports:**
- Interfaces: `JcampRecord`, `AsdfLine`, `JcampSpectrum`
- Functions: `decodeAsdfLine`, `readJcamp`, `jcampToFigure`
- Constants: `MAX_JCAMP_POINTS`, `MAX_JCAMP_LINE_CHARS`, `MAX_JCAMP_RECORDS`, `MAX_JCAMP_VALUE_CHARS`

---

### `src/plot/plotter.ts` - Plotly figure subset to standalone SVG. Every number is formatted with a fixed

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../svg/safe.ts` | `escapeXml, FORBIDDEN_CHAR_WARNING, holdsForbiddenChar, sanitizeSvg` | Import |
| `../errors.ts` | `RenderError` | Import |
| `./reader.ts` | `readPlotFigure` | Import |
| `./ticks.ts` | `DATE_END_MS, DATE_START_MS, MAX_TICKS, dateTicks, linearTicks, logTicks, paddedRange` | Import |

**Exports:**
- Interfaces: `PlotSvg`
- Functions: `plotToSvg`
- Constants: `defaultColor`

---

### `src/plot/reader.ts` - Reads a Plotly figure subset from JSON text or a parsed object. Rejects with E_INPUT and the key path. With a list

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../diagnostics.ts` | `addFault, addSkip` | Import |
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Functions: `readPlotFigure`

---

### `src/plot/structure.ts` - The structure of a checked figure. A trace gives its type, its name and its mode when the source gives them, the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../structure/types.ts` | `STRUCTURE_VERSION, PlotAxis, PlotStructure, PlotTrace` | Import |

**Exports:**
- Interfaces: `PlotFigure`
- Functions: `plotStructure`

---

### `src/plot/table.ts` - Reads a table by RFC 4180 and gives each record to `onRecord` with the line of its start. The reader reads each

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../option-limits.ts` | `TABLE_TYPES` | Import |
| `./plotter.ts` | `defaultColor` | Import |
| `../option-limits.ts` | `TABLE_TYPES` | Re-export |

**Exports:**
- Interfaces: `TableOptions`, `TableFigure`
- Functions: `scanTable`, `parseCellSpan`, `parseCell`, `columnOf`, `ySelectors`, `barFigure`, `tableToFigure`
- Constants: `MAX_TABLE_ROWS`, `MAX_TABLE_COLUMNS`, `MAX_FIELD_CHARS`, `MAX_BARS`
- Re-exports: `TABLE_TYPES`

---

### `src/plot/ticks.ts` - The steps of months: 1, 2, 3 and 6 months, then 1, 2 or 5 years times a power of ten. The last step is 2000 years:

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Interfaces: `LogTick`, `DateTick`
- Functions: `paddedRange`, `linearTicks`, `logTicks`, `dateTicks`
- Constants: `MAX_TICKS`, `DATE_START_MS`, `DATE_END_MS`, `MAX_DATE_TICKS`

---

### `src/plot/touchstone.ts` - The data of a Touchstone file. The index of a parameter is (row - 1) * ports + (column - 1), so the order is S11,

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../diagnostics.ts` | `addWarning` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../option-limits.ts` | `MAX_TOUCHSTONE_PORTS, TOUCHSTONE_VIEWS` | Import |
| `./table.ts` | `parseCell, parseCellSpan, TableFigure` | Import |
| `../option-limits.ts` | `MAX_TOUCHSTONE_PORTS, TOUCHSTONE_PARAMS_MAX, TOUCHSTONE_VIEWS` | Re-export |

**Exports:**
- Interfaces: `TouchstoneOptions`, `TouchstoneData`
- Types: `TouchstoneFormat`, `TouchstoneUnit`, `TouchstoneParameter`, `TouchstoneView`
- Functions: `magnitudeOf`, `toDb`, `toPhase`, `toVswr`, `readTouchstone`, `touchstoneToFigure`
- Constants: `MAX_TOUCHSTONE_RECORDS`, `MAX_TOUCHSTONE_LINE_CHARS`
- Re-exports: `MAX_TOUCHSTONE_PORTS`, `TOUCHSTONE_PARAMS_MAX`, `TOUCHSTONE_VIEWS`

---

<a id="raster-dependencies"></a>

## Raster Dependencies

### `src/raster/index.ts` - The most megabytes of RGBA pixels that one PNG render accepts. Measured: a render holds about two

**External Dependencies:**
| Package | Import |
|---------|--------|
| `@resvg/resvg-wasm` | `initWasm, Resvg` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../assets.ts` | `readAsset, RESVG_WASM_FILE` | Import |
| `../config.ts` | `DEFAULT_ASSETS_URL` | Import |
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Interfaces: `SvgToPngOptions`
- Functions: `svgToPng`, `isFontFile`
- Constants: `MAX_PNG_PIXEL_MB`

---

### `src/raster/warnings.ts` - Reads the Unicode character map of a TrueType or OpenType font (formats 4 and 12).

**Exports:**
- Types: `CoverageTest`
- Functions: `fontCovers`, `rasterWarnings`

---

<a id="scxml-dependencies"></a>

## Scxml Dependencies

### `src/scxml/backend-json.ts` - Renders one SCXML source to json: the graph schema, with the states, the initial nodes, the transitions and the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../structure/write.ts` | `joinWarnings, writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./model.ts` | `readScxml` | Import |
| `./structure.ts` | `scxmlToGraph` | Import |

**Exports:**
- Functions: `render`

---

### `src/scxml/backend-pdf.ts` - backend-pdf module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../mermaid/browser.ts` | `drawSvgToPdf` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `renderScxmlSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/scxml/backend-png.ts` - Renders one SCXML source to PNG: the SVG of the chart, then the raster stage. The option scale multiplies the pixel

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/backend-png.ts` | `renderSvgStageToPng` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `renderScxmlSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/scxml/backend-svg.ts` - backend-svg module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `../graph/text.ts` | `sourceText` | Import |
| `./render.ts` | `renderScxmlSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/scxml/dot.ts` - The DOT writer of the SCXML stage. Each identifier of the DOT text is a number of the engine. Each id and each label

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `escapeDot` | Import |
| `./model.ts` | `ScxmlModel, ScxmlState` | Import (type-only) |

**Exports:**
- Functions: `transitionLabel`, `scxmlToDot`
- Constants: `ENTRY_ROW`, `EXIT_ROW`

---

### `src/scxml/index.ts` - The public surface of the SCXML stage. The surface holds the mapper of the State Chart XML subset, the DOT writer,

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./model.ts` | `readScxml, MAX_SCXML_ARROWS, MAX_SCXML_ID, MAX_SCXML_LABEL, MAX_SCXML_STATES, SCXML_NAMESPACE, ScxmlModel, ScxmlState, ScxmlStateKind, ScxmlTransition` | Re-export |
| `./dot.ts` | `scxmlToDot, transitionLabel, ENTRY_ROW, EXIT_ROW` | Re-export |
| `./structure.ts` | `scxmlToGraph, CHART_INITIAL` | Re-export |
| `./render.ts` | `renderScxmlSvg, ScxmlSvg` | Re-export |

**Exports:**
- Re-exports:

  ```text
  readScxml, MAX_SCXML_ARROWS, MAX_SCXML_ID, MAX_SCXML_LABEL, MAX_SCXML_STATES, SCXML_NAMESPACE,
  ScxmlModel, ScxmlState, ScxmlStateKind, ScxmlTransition, scxmlToDot, transitionLabel, ENTRY_ROW,
  EXIT_ROW, scxmlToGraph, CHART_INITIAL, renderScxmlSvg, ScxmlSvg
  ```


---

### `src/scxml/model.ts` - The SCXML mapper. It reads the tree of the XML reader and gives the model of one state chart: the states with their

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../xml/omissions.ts` | `omittedElements` | Import |
| `../diagnostics.ts` | `WarningKinds` | Import |
| `../errors.ts` | `inputError, RenderError` | Import |
| `../xml/strict.ts` | `readXml, shownName, xmlAttribute, xmlLines, xmlPosition, XmlElement` | Import |

**Exports:**
- Interfaces: `ScxmlState`, `ScxmlTransition`, `ScxmlModel`
- Types: `ScxmlStateKind`
- Functions: `readScxml`
- Constants: `SCXML_NAMESPACE`, `MAX_SCXML_STATES`, `MAX_SCXML_ARROWS`, `MAX_SCXML_ID`, `MAX_SCXML_LABEL`

---

### `src/scxml/render.ts` - Renders one SCXML source to SVG: the XML reader, the mapper, the DOT writer, then the graph stage with its

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/dot.ts` | `modelDotToSvg` | Import |
| `./dot.ts` | `scxmlToDot` | Import |
| `./model.ts` | `readScxml` | Import |

**Exports:**
- Interfaces: `ScxmlSvg`
- Functions: `renderScxmlSvg`

---

### `src/scxml/structure.ts` - The graph of a state chart. Each state is a node, and each initial dot is a node of the kind `initial`. Each state

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../structure/types.ts` | `STRUCTURE_VERSION, GraphEdge, GraphGroup, GraphNode, GraphStructure` | Import |
| `./dot.ts` | `transitionLabel` | Import |
| `./model.ts` | `ScxmlModel, ScxmlState` | Import (type-only) |

**Exports:**
- Functions: `scxmlToGraph`
- Constants: `CHART_INITIAL`

---

<a id="structure-dependencies"></a>

## Structure Dependencies

### `src/structure/schemas.ts` - The JSON Schema (draft 2020-12) for each JSON output. PLY uses the input type as its key. Other outputs give a field `sc

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `fs` | `readFileSync` |

**Exports:**
- Constants: `STRUCTURE_SCHEMAS`

---

### `src/structure/types.ts` - The types of the JSON output. PLY gives a summary. Each other output has a schema field.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../lean/index.ts` | `LeanOutline` | Import (type-only) |
| `../yaml/index.ts` | `YamlValue` | Import (type-only) |

**Exports:**
- Interfaces:

  ```text
  LeanStructure, MdzStructure, YamlStructure, GraphNode, GraphEdge, GraphGroup, GraphStructure,
  SequenceActor, SequenceMessage, SequenceNote, SequenceStructure, PlotTrace, PlotAxis, PlotRecord,
  PlotStructure, SolidNode, SolidStructure, TreeNode, TreeStructure, RecordField, StructureRecord,
  RecordsStructure, WaveformScope, WaveformVariable, WaveformSignal, WaveformStructure,
  FitsCardStructure, FitsUnitStructure, FitsStructure, CdfEntryStructure, CdfAttributeStructure,
  CdfVariableStructure, CdfStructure, MapStructure, DecisionNode, DecisionEdge, DecisionInput,
  DecisionOutput, DecisionRule, DecisionTable, DecisionStructure, MoleculeAtomEntry,
  MoleculeCellEntry, MoleculeStructure, DrawingLayer, DrawingBox, DrawingKindCount, DrawingStructure,
  LasHeader, LasStructure, DicomStructure, DatasetAttribute, DatasetStructure, PlySummary
  ```

- Types: `Structure`
- Constants: `STRUCTURE_VERSION`

---

### `src/structure/write.ts` - Copies a value for the JSON text. Each string and each key goes through the forbidden-character rule. A number that

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `buffer` | `Buffer` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../svg/safe.ts` | `FORBIDDEN_CHAR_WARNING, xmlSafe` | Import |
| `./types.ts` | `Structure` | Import (type-only) |

**Exports:**
- Interfaces: `StructureOutput`
- Functions: `writeStructure`, `joinWarnings`

---

<a id="svg-dependencies"></a>

## Svg Dependencies

### `src/svg/safe.ts` - The SVG output safety of the engine: one text escape and one output sanitiser.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../ipynb/image.ts` | `checkImage` | Import |
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Interfaces: `SanitizeResult`
- Functions: `xmlSafe`, `holdsForbiddenChar`, `escapeXml`, `escapeHtmlText`, `linkUrlAllowed`, `imageUrlAllowed`, `cssSafe`, `sanitizeSvg`
- Constants: `FORBIDDEN_CHAR_WARNING`, `ANIMATED_ATTRIBUTES`, `SVG_ATTRIBUTES`

---

<a id="sysml-dependencies"></a>

## Sysml Dependencies

### `src/sysml/backend-json.ts` - Renders one SysML source to json: the graph schema, with the graph of the selected view. The options are those of

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../diagnostics.ts` | `numberedSkips` | Import |
| `../structure/write.ts` | `joinWarnings, writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./parse.ts` | `parseSysml` | Import |
| `./structure.ts` | `sysmlToGraph` | Import |
| `./views.ts` | `readSysmlOptions` | Import |

**Exports:**
- Functions: `render`

---

### `src/sysml/backend-pdf.ts` - backend-pdf module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../mermaid/browser.ts` | `drawSvgToPdf` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `renderSysmlSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/sysml/backend-png.ts` - Renders one SysML source to PNG: the SVG of the view, then the raster stage. The option scale multiplies the pixel

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/backend-png.ts` | `renderSvgStageToPng` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `renderSysmlSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/sysml/backend-svg.ts` - backend-svg module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `../graph/text.ts` | `sourceText` | Import |
| `./render.ts` | `renderSysmlSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/sysml/index.ts` - The public surface of the SysML stage. The surface holds the tokenizer, the parser of the design subset, the option read

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./tokens.ts` | `tokenize, Token, TokenKind` | Re-export |
| `./parse.ts` | `parseSysml, baseChain, SysmlModel, PartDef, PlainDef, PartUsage, PortUsage, Attribute, Connection, End, Requirement, RequirementDef, Satisfy` | Re-export |
| `./views.ts` | `readSysmlOptions, sysmlToDot, SysmlOptions, SysmlView` | Re-export |
| `./render.ts` | `renderSysmlSvg, SysmlSvg` | Re-export |
| `./structure.ts` | `sysmlToGraph` | Re-export |

**Exports:**
- Re-exports:

  ```text
  tokenize, Token, TokenKind, parseSysml, baseChain, SysmlModel, PartDef, PlainDef, PartUsage,
  PortUsage, Attribute, Connection, End, Requirement, RequirementDef, Satisfy, readSysmlOptions,
  sysmlToDot, SysmlOptions, SysmlView, renderSysmlSvg, SysmlSvg, sysmlToGraph
  ```


---

### `src/sysml/parse.ts` - Parses a source of the SysML subset of the design. A construct outside the subset rejects with E_INPUT and the line.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../diagnostics.ts` | `addSkip` | Import |
| `../errors.ts` | `inputError, RenderError` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |
| `./tokens.ts` | `tokenize, Token` | Import |
| `../svg/safe.ts` | `xmlSafe` | Import |

**Exports:**
- Interfaces:

  ```text
  Attribute, PartUsage, PortUsage, End, Connection, PartDef, PlainDef, Requirement, RequirementDef,
  Satisfy, SysmlModel, Specializable
  ```

- Functions: `parseSysml`, `baseChain`

---

### `src/sysml/render.ts` - render module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/dot.ts` | `modelDotToSvg` | Import |
| `../svg/safe.ts` | `FORBIDDEN_CHAR_WARNING, holdsForbiddenChar` | Import |
| `./parse.ts` | `parseSysml` | Import |
| `./views.ts` | `readSysmlOptions, sysmlToDot` | Import |

**Exports:**
- Interfaces: `SysmlSvg`
- Functions: `renderSysmlSvg`

---

### `src/sysml/structure.ts` - The bdd view: each part def, port def and interface def is a node. The rows of a part def are its attributes, its

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../structure/types.ts` | `STRUCTURE_VERSION, GraphEdge, GraphGroup, GraphNode, GraphStructure` | Import |
| `./parse.ts` | `Attribute, PlainDef, Requirement, RequirementDef, SysmlModel` | Import (type-only) |
| `./views.ts` | `attributeText, chain, inheritedAttributes, SysmlOptions` | Import |

**Exports:**
- Functions: `sysmlToGraph`

---

### `src/sysml/tokens.ts` - Splits a SysML source into tokens. The function skips comments and white space. An unclosed comment, an unclosed string

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `inputError` | Import |

**Exports:**
- Interfaces: `Token`
- Types: `TokenKind`
- Functions: `tokenize`

---

### `src/sysml/views.ts` - Reads the options `view`, `root` and `lenient`. Another key, an unknown view, `ibd` without `root`, and `root` with

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../options.ts` | `SYSML_VIEWS` | Import |
| `../graph/text.ts` | `escapeDot, escapeRecord` | Import |
| `./parse.ts` | `baseChain, Attribute, PartDef, PlainDef, Requirement, RequirementDef, SysmlModel` | Import |

**Exports:**
- Interfaces: `SysmlOptions`
- Types: `SysmlView`
- Functions: `readSysmlOptions`, `sysmlToDot`, `attributeText`, `inheritedAttributes`, `chain`

---

<a id="tex-dependencies"></a>

## Tex Dependencies

### `src/tex/backend-pdf.ts` - backend-pdf module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../mermaid/browser.ts` | `drawSvgToPdf` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./stage.ts` | `renderTikzSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/tex/backend-png.ts` - Renders one tikz source to PNG: the SVG of the tex stage, then the raster stage. The option scale multiplies the pixel

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/backend-png.ts` | `renderSvgStageToPng` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./stage.ts` | `renderTikzSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/tex/backend-svg.ts` - backend-svg module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./stage.ts` | `renderTikzSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/tex/bundles.ts` - Returns the verified bytes of a bundle. The order is the cache, then the download.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `crypto` | `createHash, randomBytes` |
| `fs/promises` | `mkdir, open, rename, rm, stat, writeFile` |
| `path` | `default` |
| `url` | `fileURLToPath` |
| `zlib` | `inflateRawSync` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../config.ts` | `NetworkPolicy` | Import (type-only) |
| `../errors.ts` | `isRenderError, RENDER_ERROR_CODES, RenderError, RenderErrorCode, copyError, ErrorLimit` | Import |
| `../timer.ts` | `timeoutSignal` | Import |
| `./detect.ts` | `BundleName` | Import (type-only) |

**Exports:**
- Interfaces: `BundleEntry`, `BundleSettings`, `BundleService`
- Types: `BundlePort`, `BundleLoader`, `BundleFiles`
- Functions:

  ```text
  cachePath, bundleUrl, findBundle, loadBundleBytes, unpackBundle, texBundleFiles, texCoreFiles,
  serveBundles, requestBundles, loadBundles
  ```

- Constants: `BUNDLES`, `CACHE_SUBFOLDER`

---

### `src/tex/detect.ts` - Package detection of the TeX stage.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../scan-work.ts` | `count, countRead, indexFrom` | Import |

**Exports:**
- Interfaces: `Detection`
- Types: `BundleName`, `LibraryKind`
- Functions: `knownPackages`, `knownLibraries`, `libraryBundles`, `seeker`, `sanitize`, `detectBundles`
- Constants: `COLOR_TABLES`

---

### `src/tex/dvi.ts` - Tells whether the page is inside a transformed group. While it gives true, the boxes of glyphs and rules do not

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./tfm.ts` | `readTfm, Tfm` | Import |
| `./type1.ts` | `readType1, Type1Font` | Import |
| `./specials.ts` | `SpecialPosition, SpecialResult` | Import (type-only) |

**Exports:**
- Interfaces: `FontFiles`, `DviOptions`, `DviSvg`
- Functions: `dviToSvg`

---

### `src/tex/fontmap.ts` - Reads the text of a dvips map file. Each line holds a TFM name, a PostScript name, an optional quoted PostScript part an

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./dvi.ts` | `FontFiles` | Import (type-only) |

**Exports:**
- Interfaces: `MapEntry`
- Functions: `parseFontMap`, `parseEncoding`, `fontLookup`
- Constants: `FONT_MAP_FILES`

---

### `src/tex/host.ts` - The default bound on the bytes that one run writes, in the terminal output and in the output files together.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../errors.ts` | `isRenderError` | Import |
| `./wasm.ts` | `EngineImports, WasmInstance, WasmMemory` | Import (type-only) |
| `./vfs.ts` | `treeName, TexTree` | Import |

**Exports:**
- Classes: `ExitSignal`, `TexHost`
- Interfaces: `HostOptions`
- Constants: `DEFAULT_MAX_OUTPUT_BYTES`

---

### `src/tex/index.ts` - The runtime of the TeX stage: the virtual file tree, the host functions of the WASM engine, the run function,

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./vfs.ts` | `TexTree, treeName, TreeFile` | Re-export |
| `./host.ts` | `TexHost, ExitSignal, DEFAULT_MAX_OUTPUT_BYTES, HostOptions` | Re-export |
| `./run.ts` | `runProgram, RunOptions, RunResult, EngineSymbols` | Re-export |
| `./tfm.ts` | `readTfm, Tfm` | Re-export |
| `./type1.ts` | `readType1, decryptType1, Type1Font, Type1Glyph` | Re-export |
| `./dvi.ts` | `dviToSvg, DviOptions, DviSvg, FontFiles` | Re-export |
| `./specials.ts` | `createSpecials, SPECIAL_UNIT_PER_PT, Specials, SpecialPosition, SpecialResult` | Re-export |
| `./render.ts` | `renderTex, TexEngine, RenderTexOptions, RenderTexResult` | Re-export |
| `./bundles.ts` | `BUNDLES, CACHE_SUBFOLDER, bundleUrl, cachePath, findBundle, loadBundleBytes, loadBundles, unpackBundle, BundleEntry, BundleSettings` | Re-export |
| `./detect.ts` | `COLOR_TABLES, detectBundles, knownLibraries, libraryBundles, BundleName, Detection, LibraryKind` | Re-export |
| `./preamble.ts` | `preambleCommands, splitPreamble, PreambleSplit` | Re-export |
| `./stage.ts` | `renderTikzSvg, wrapSource, TikzSvg` | Re-export |

**Exports:**
- Re-exports:

  ```text
  TexTree, treeName, TreeFile, TexHost, ExitSignal, DEFAULT_MAX_OUTPUT_BYTES, HostOptions, runProgram,
  RunOptions, RunResult, EngineSymbols, readTfm, Tfm, readType1, decryptType1, Type1Font, Type1Glyph,
  dviToSvg, DviOptions, DviSvg, FontFiles, createSpecials, SPECIAL_UNIT_PER_PT, Specials,
  SpecialPosition, SpecialResult, renderTex, TexEngine, RenderTexOptions, RenderTexResult, BUNDLES,
  CACHE_SUBFOLDER, bundleUrl, cachePath, findBundle, loadBundleBytes, loadBundles, unpackBundle,
  BundleEntry, BundleSettings, COLOR_TABLES, detectBundles, knownLibraries, libraryBundles,
  BundleName, Detection, LibraryKind, preambleCommands, splitPreamble, PreambleSplit, renderTikzSvg,
  wrapSource, TikzSvg
  ```


---

### `src/tex/preamble.ts` - The preamble of a bare TikZ source.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../scan-work.ts` | `count, countRead` | Import |

**Exports:**
- Interfaces: `PreambleSplit`
- Functions: `preambleCommands`, `splitPreamble`

---

### `src/tex/render.ts` - The tree with the bundles: the macro files, the TFM files and the PFB files.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `isRenderError, RenderError` | Import |
| `./dvi.ts` | `dviToSvg, DviSvg` | Import |
| `./fontmap.ts` | `fontLookup` | Import |
| `./run.ts` | `runProgram, EngineSymbols` | Import |
| `./specials.ts` | `createSpecials, SPECIAL_UNIT_PER_PT` | Import |
| `../svg/safe.ts` | `sanitizeSvg` | Import |
| `./vfs.ts` | `TexTree` | Import (type-only) |
| `./wasm.ts` | `WasmModule` | Import (type-only) |

**Exports:**
- Interfaces: `TexEngine`, `RenderTexOptions`, `RenderTexResult`
- Functions: `firstTexError`, `fontNotLoadable`, `renderTex`

---

### `src/tex/run.ts` - The time limit in milliseconds. The host checks the clock at the file calls of the program.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `isRenderError, RenderError` | Import |
| `./host.ts` | `ExitSignal, TexHost` | Import |
| `./vfs.ts` | `TexTree` | Import (type-only) |
| `./wasm.ts` | `instantiate, WasmModule` | Import |

**Exports:**
- Interfaces: `EngineSymbols`, `RunOptions`, `RunResult`
- Functions: `runProgram`

---

### `src/tex/specials.ts` - Tells whether the page is inside a raw group with a `transform` attribute. A pgf picture moves its text

**Exports:**
- Interfaces: `SpecialPosition`, `SpecialResult`, `Specials`
- Functions: `createSpecials`
- Constants: `SPECIAL_UNIT_PER_PT`

---

### `src/tex/stage.ts` - Loads the core bundle once per process. The loaded value is reused while the pinned hash is the same. When the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError, copyError` | Import |
| `../worker/protocol.ts` | `BackendSettings` | Import (type-only) |
| `./bundles.ts` | `findBundle, loadBundleBytes, loadBundles, requestBundles, unpackBundle, BundlePort, BundleSettings` | Import |
| `./detect.ts` | `detectBundles, sanitize, BundleName` | Import |
| `./preamble.ts` | `splitPreamble` | Import |
| `./render.ts` | `renderTex, RenderTexResult, TexEngine` | Import |
| `./vfs.ts` | `TexTree` | Import |

**Exports:**
- Interfaces: `LoadedCore`, `TikzSvg`
- Functions: `loadCore`, `wrapSource`, `loadExtra`, `renderTikzSvg`

---

### `src/tex/tfm.ts` - Reads the character widths and the design size of a TFM file.

**Exports:**
- Interfaces: `Tfm`
- Functions: `readTfm`

---

### `src/tex/type1.ts` - Decrypts Type 1 data with the cipher of the font format: `c1 = 52845`, `c2 = 22719`.

**Exports:**
- Interfaces: `Type1Glyph`, `Type1Font`
- Functions: `decryptType1`, `readType1`

---

### `src/tex/vfs.ts` - Reduces a file name of TeX to the key of the tree. The tree has one flat name space in lower case.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Classes: `TexTree`
- Types: `TreeFile`
- Functions: `treeName`

---

### `src/tex/wasm.ts` - The WebAssembly types that the TeX runtime needs. The build uses the Node types only, which do not declare

**Exports:**
- Interfaces: `WasmInstance`, `WasmMemory`, `EngineImports`
- Types: `WasmModule`
- Functions: `instantiate`

---

<a id="vcd-dependencies"></a>

## Vcd Dependencies

### `src/vcd/backend-json.ts` - Renders one VCD source to json: the waveform schema, with the scopes, the variables and the sample of the window.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../structure/write.ts` | `joinWarnings, writeStructure` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./reader.ts` | `readVcd` | Import |
| `./render.ts` | `readVcdOptions` | Import |
| `./sample.ts` | `sampleVcd` | Import |
| `./structure.ts` | `vcdToStructure` | Import |

**Exports:**
- Functions: `render`

---

### `src/vcd/backend-pdf.ts` - Renders one VCD source to pdf: the SVG of the window, then the pdf of that SVG in the browser stage. The page has

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../wavedrom/backend-pdf.ts` | `timingDiagramToPdf` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `readVcdOptions, renderVcdSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/vcd/backend-png.ts` - Renders one VCD source to PNG: the SVG of the window, then the raster stage at the option scale. The raster stage

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/backend-png.ts` | `readScale, svgDocumentToPng` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `readVcdOptions, renderVcdSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/vcd/backend-svg.ts` - backend-svg module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `readVcdOptions, renderVcdSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/vcd/index.ts` - The public surface of the VCD reader. The surface holds the reader of the four-state value change dump, the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./reader.ts` | `readVcd, DEFAULT_VCD_CELLS, DEFAULT_VCD_SIGNALS, MAX_VCD_CELLS, MAX_VCD_CHANGES, MAX_VCD_DECLARATIONS, MAX_VCD_SCOPE_DEPTH, MAX_VCD_SIGNALS, MAX_VCD_SIGNALS_CHARS, MAX_VCD_VECTOR_BITS, MAX_VCD_WORD_CHARS, VcdDump, VcdOptions, VcdScope, VcdSignal, VcdTimescale, VcdVariable, VcdWindow` | Re-export |
| `./sample.ts` | `hexOf, sampleToDiagram, sampleVcd, waveText, VcdSample, VcdSampleRow, VcdWaveText` | Re-export |
| `./render.ts` | `readVcdOptions, renderVcdSvg` | Re-export |
| `./structure.ts` | `vcdToStructure` | Re-export |

**Exports:**
- Re-exports:

  ```text
  readVcd, DEFAULT_VCD_CELLS, DEFAULT_VCD_SIGNALS, MAX_VCD_CELLS, MAX_VCD_CHANGES,
  MAX_VCD_DECLARATIONS, MAX_VCD_SCOPE_DEPTH, MAX_VCD_SIGNALS, MAX_VCD_SIGNALS_CHARS,
  MAX_VCD_VECTOR_BITS, MAX_VCD_WORD_CHARS, VcdDump, VcdOptions, VcdScope, VcdSignal, VcdTimescale,
  VcdVariable, VcdWindow, hexOf, sampleToDiagram, sampleVcd, waveText, VcdSample, VcdSampleRow,
  VcdWaveText, readVcdOptions, renderVcdSvg, vcdToStructure
  ```


---

### `src/vcd/reader.ts` - The reader of the four-state value change dump of the design section "VCD". The reader makes one forward scan of the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../diagnostics.ts` | `WarningKinds` | Import |
| `../errors.ts` | `inputError, RenderError, stageError` | Import |
| `../option-limits.ts` | `DEFAULT_VCD_CELLS, DEFAULT_VCD_SIGNALS, MAX_VCD_SIGNALS` | Import |
| `../scan-work.ts` | `countRead` | Import |
| `../option-limits.ts` | `DEFAULT_VCD_CELLS, DEFAULT_VCD_SIGNALS, MAX_VCD_SIGNALS, MAX_VCD_SIGNALS_CHARS` | Re-export |

**Exports:**
- Interfaces: `VcdOptions`, `VcdTimescale`, `VcdScope`, `VcdVariable`, `VcdSignal`, `VcdWindow`, `VcdDump`
- Functions: `readVcd`
- Constants: `MAX_VCD_SCOPE_DEPTH`, `MAX_VCD_DECLARATIONS`, `MAX_VCD_WORD_CHARS`, `MAX_VCD_VECTOR_BITS`, `MAX_VCD_CELLS`, `MAX_VCD_CHANGES`
- Re-exports: `DEFAULT_VCD_CELLS`, `DEFAULT_VCD_SIGNALS`, `MAX_VCD_SIGNALS`, `MAX_VCD_SIGNALS_CHARS`

---

### `src/vcd/render.ts` - Reads the options of the window from the options of a request: `signals`, `from`, `to` and `step`. Each other name

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError` | Import |
| `../types.ts` | `RenderOptions` | Import (type-only) |
| `../wavedrom/render.ts` | `renderWaveDiagramSvg, WavedromSvg` | Import |
| `./reader.ts` | `readVcd, VcdOptions` | Import |
| `./sample.ts` | `sampleToDiagram, sampleVcd` | Import |

**Exports:**
- Functions: `readVcdOptions`, `renderVcdSvg`

---

### `src/vcd/sample.ts` - The sampling of a VCD window: one cell for each step of each selected signal. The sample becomes the rows of a

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../wavedrom/reader.ts` | `SignalRow, WaveDiagram, WaveKind, WaveRun` | Import (type-only) |
| `./reader.ts` | `VcdDump, VcdSignal, VcdWindow` | Import (type-only) |

**Exports:**
- Interfaces: `VcdSampleRow`, `VcdSample`, `VcdWaveText`
- Functions: `hexOf`, `sampleVcd`, `waveText`, `sampleToDiagram`

---

### `src/vcd/structure.ts` - Gives a dump and its sample as the waveform schema of the structure output: the timescale, the flat scope list,

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../structure/types.ts` | `STRUCTURE_VERSION, WaveformStructure` | Import |
| `./reader.ts` | `VcdDump` | Import (type-only) |
| `./sample.ts` | `waveText, VcdSample` | Import |

**Exports:**
- Functions: `vcdToStructure`

---

<a id="wasm-dependencies"></a>

## Wasm Dependencies

### `src/wasm/index.ts` - AssemblyScript-compiled WebAssembly SIMD kernels with reusable linear-memory scratch buffers,

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./loader.ts` | `getWasmKernels, initWasmKernels, initWasmKernelsAsync, isWasmKernelsAvailable, KERNELS_WASM_FILE, MAX_WASM_SCRATCH_BYTES, resetWasmKernels, setWasmKernelsEnabled, WasmKernelExports, WasmKernelState, WasmMemoryLike, WasmModuleLike` | Re-export |
| `./kernels.ts` | `encodeStlFacets, encodeStlFacetsJs, MESH_BOUNDS_WASM_MIN_VERTS, meshBoundsAndFinite, meshBoundsAndFiniteJs, MeshBoundsResult, STL_WASM_MIN_FACETS, StlEncodeResult, STRETCH_WASM_MIN_PIXELS, stretchGreyPixels, stretchGreyPixelsJs, WasmStretchKind` | Re-export |

**Exports:**
- Re-exports:

  ```text
  getWasmKernels, initWasmKernels, initWasmKernelsAsync, isWasmKernelsAvailable, KERNELS_WASM_FILE,
  MAX_WASM_SCRATCH_BYTES, resetWasmKernels, setWasmKernelsEnabled, WasmKernelExports, WasmKernelState,
  WasmMemoryLike, WasmModuleLike, encodeStlFacets, encodeStlFacetsJs, MESH_BOUNDS_WASM_MIN_VERTS,
  meshBoundsAndFinite, meshBoundsAndFiniteJs, MeshBoundsResult, STL_WASM_MIN_FACETS, StlEncodeResult,
  STRETCH_WASM_MIN_PIXELS, stretchGreyPixels, stretchGreyPixelsJs, WasmStretchKind
  ```


---

### `src/wasm/kernels.ts` - Pure-JS optimized binary STL facet encoder (50 bytes per facet, IEEE-754 f64 normal, bit-identical to `Math.hypot`).

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./loader.ts` | `getWasmKernels, MAX_WASM_SCRATCH_BYTES` | Import |

**Exports:**
- Types: `WasmStretchKind`, `StlEncodeResult`, `MeshBoundsResult`
- Functions: `encodeStlFacetsJs`, `encodeStlFacets`, `meshBoundsAndFiniteJs`, `meshBoundsAndFinite`, `stretchGreyPixelsJs`, `stretchGreyPixels`
- Constants: `STL_WASM_MIN_FACETS`, `MESH_BOUNDS_WASM_MIN_VERTS`, `STRETCH_WASM_MIN_PIXELS`

---

### `src/wasm/loader.ts` - Synchronously compiles and instantiates the WebAssembly kernels from raw bytes or a pre-compiled `WebAssembly.Module`.

**Exports:**
- Interfaces: `WasmMemoryLike`, `WasmKernelExports`, `WasmKernelState`
- Types: `WasmModuleLike`
- Functions: `initWasmKernels`, `initWasmKernelsAsync`, `getWasmKernels`, `isWasmKernelsAvailable`, `setWasmKernelsEnabled`, `resetWasmKernels`
- Constants: `KERNELS_WASM_FILE`, `MAX_WASM_SCRATCH_BYTES`

---

<a id="wavedrom-dependencies"></a>

## Wavedrom Dependencies

### `src/wavedrom/annotations.ts` - The reader of the annotations of a WaveJSON source: the nodes of a signal, the edges between the nodes, the head, the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../diagnostics.ts` | `addWarning` | Import |
| `../errors.ts` | `RenderError` | Import |

**Exports:**
- Interfaces: `WaveNode`, `WaveEdge`, `WaveCaption`
- Types: `EdgeLine`
- Functions: `readNodes`, `readEdges`, `readCaption`, `readConfig`
- Constants: `MAX_EDGES`, `MAX_NOTE_CHARS`, `MAX_HSCALE`, `MAX_TICK`, `MAX_EVERY`, `EDGE_SHAPES`

---

### `src/wavedrom/backend-pdf.ts` - Prints the SVG of one timing diagram to pdf in the browser stage. The page has the size of the diagram. A side over

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../browser/input.ts` | `MAX_SIDE` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../mermaid/browser.ts` | `drawSvgToPdf, BrowserSettings` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `renderWavedromSvg, WavedromSvg` | Import |

**Exports:**
- Functions: `timingDiagramToPdf`, `render`

---

### `src/wavedrom/backend-png.ts` - Renders one WaveJSON source to PNG: the SVG of the diagram, then the raster stage at the option scale. The raster

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/backend-png.ts` | `readScale, svgDocumentToPng` | Import |
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `renderWavedromSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/wavedrom/backend-svg.ts` - backend-svg module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../graph/text.ts` | `sourceText` | Import |
| `../worker/protocol.ts` | `BackendOutput, WorkerJob` | Import (type-only) |
| `./render.ts` | `renderWavedromSvg` | Import |

**Exports:**
- Functions: `render`

---

### `src/wavedrom/draw.ts` - The layout and the SVG writer of a timing diagram. The layout is a grid: one row for each signal and one column for

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../svg/safe.ts` | `escapeXml` | Import |
| `./overlay.ts` | `captionBands, captionWidth, drawCaption, drawEdges, nodeLabel, Frame` | Import |
| `./reader.ts` | `SignalRow, WaveDiagram, WaveKind, WaveRow, WaveRun` | Import (type-only) |

**Exports:**
- Interfaces: `WaveDrawing`
- Functions: `drawWaveDiagram`

---

### `src/wavedrom/index.ts` - The public surface of the WaveDrom stage. The surface holds the reader of the WaveJSON subset, the drawing of a

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./annotations.ts` | `EDGE_SHAPES, MAX_EDGES, MAX_EVERY, MAX_HSCALE, MAX_NOTE_CHARS, MAX_TICK, EdgeLine, WaveCaption, WaveEdge, WaveNode` | Re-export |
| `./reader.ts` | `readWaveJson, parseWave, MAX_COLUMNS, MAX_GROUP_DEPTH, MAX_PERIOD, MAX_PHASE, MAX_ROWS, MAX_TEXT_CHARS, MAX_TOTAL_CELLS, MAX_WAVE_CHARS, GroupRow, SignalRow, WaveDiagram, WaveKind, WaveRow, WaveRun` | Re-export |
| `./draw.ts` | `drawWaveDiagram, WaveDrawing` | Re-export |
| `./render.ts` | `renderWaveDiagramSvg, renderWavedromSvg, WavedromSvg` | Re-export |

**Exports:**
- Re-exports:

  ```text
  EDGE_SHAPES, MAX_EDGES, MAX_EVERY, MAX_HSCALE, MAX_NOTE_CHARS, MAX_TICK, EdgeLine, WaveCaption,
  WaveEdge, WaveNode, readWaveJson, parseWave, MAX_COLUMNS, MAX_GROUP_DEPTH, MAX_PERIOD, MAX_PHASE,
  MAX_ROWS, MAX_TEXT_CHARS, MAX_TOTAL_CELLS, MAX_WAVE_CHARS, GroupRow, SignalRow, WaveDiagram,
  WaveKind, WaveRow, WaveRun, drawWaveDiagram, WaveDrawing, renderWaveDiagramSvg, renderWavedromSvg,
  WavedromSvg
  ```


---

### `src/wavedrom/overlay.ts` - The drawing of the annotations of a timing diagram: the title, the caption and the column numbers of the head and

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../svg/safe.ts` | `escapeXml` | Import |
| `./annotations.ts` | `EdgeLine, WaveCaption, WaveEdge` | Import (type-only) |

**Exports:**
- Interfaces: `Frame`
- Types: `Point`
- Functions: `captionBands`, `captionWidth`, `drawCaption`, `nodeLabel`, `drawEdges`

---

### `src/wavedrom/reader.ts` - The reader of the WaveJSON subset of the design section "WaveDrom". The reader takes strict JSON text and gives the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../diagnostics.ts` | `addWarning` | Import |
| `../errors.ts` | `RenderError` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |
| `./annotations.ts` | `readCaption, readConfig, readEdges, readNodes, WaveCaption, WaveEdge, WaveNode` | Import |

**Exports:**
- Interfaces: `WaveRun`, `SignalRow`, `GroupRow`, `WaveDiagram`
- Types: `WaveKind`, `WaveRow`
- Functions: `parseWave`, `readWaveJson`
- Constants: `MAX_GROUP_DEPTH`, `MAX_ROWS`, `MAX_WAVE_CHARS`, `MAX_TOTAL_CELLS`, `MAX_COLUMNS`, `MAX_TEXT_CHARS`, `MAX_PERIOD`, `MAX_PHASE`

---

### `src/wavedrom/render.ts` - Renders one diagram to SVG: the drawing, then the sanitiser of the SVG output. The warnings of the diagram come

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../svg/safe.ts` | `FORBIDDEN_CHAR_WARNING, holdsForbiddenChar, sanitizeSvg` | Import |
| `./draw.ts` | `drawWaveDiagram` | Import |
| `./reader.ts` | `readWaveJson, WaveDiagram` | Import |

**Exports:**
- Interfaces: `WavedromSvg`
- Functions: `renderWaveDiagramSvg`, `renderWavedromSvg`

---

<a id="worker-dependencies"></a>

## Worker Dependencies

### `src/worker/entry.ts` - The worker side of a render. The worker loads the backend module, runs one request and posts one message. The message

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `worker_threads` | `parentPort, workerData` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError, RENDER_ERROR_CODES, isRenderError, RenderErrorCode` | Import |
| `./protocol.ts` | `BackendOutput, PooledWorkerInit, WorkerInputType, WorkerJob, WorkerMessage` | Import (type-only) |
| `../diagnostics.ts` | `cappedDiagnostics, cappedWarnings` | Import |
| `../nesting.ts` | `stackOverflowError` | Import |
| `./thrown.ts` | `describeThrown` | Import |
| `./wasm-limit.ts` | `installWasmLimit, WasmLimit` | Import |
| `../browser/profile.ts` | `*` | Import |
| `../browser/launcher.ts` | `*` | Import |

---

### `src/worker/heap-flags.ts` - The heap flags of the host process, and the start of a worker under its own heap limit.

**Exports:**
- Interfaces: `StartedWorker`
- Functions: `hostHeapFlags`, `startUnderOwnLimit`

---

### `src/worker/pool.ts` - Bounded warm worker pool for pure, stateless, non-browser render backends.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `worker_threads` | `Worker` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError, copyError` | Import |
| `../timer.ts` | `checkDelay, startTimer` | Import |
| `../types.ts` | `RenderOptions` | Import (type-only) |
| `./protocol.ts` | `BackendOutput, PooledWorkerInit, WorkerInputType, WorkerJob, WorkerMessage` | Import (type-only) |
| `./spawn.ts` | `DEFAULT_TERMINATE_WAIT_MS, spawnConfiguredWorker, stopWorker, workerEntryUrl` | Import |
| `./thrown.ts` | `describeThrown` | Import |

**Exports:**
- Functions: `canPoolBackend`, `runInPooledWorker`

---

### `src/worker/protocol.ts` - The error of a preload of the core TeX bundle that failed in the parent process. The worker reports this error at the

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../interchange/basic-routes.ts` | `ModelBasicRoute` | Import (type-only) |
| `../interchange/files.ts` | `SourceFormat` | Import (type-only) |
| `../limits.ts` | `ModelLimits` | Import (type-only) |
| `../config.ts` | `NetworkPolicy` | Import (type-only) |
| `../errors.ts` | `RenderErrorCode, ErrorLimit` | Import (type-only) |
| `../diagnostics.ts` | `Diagnostic` | Import (type-only) |
| `../types.ts` | `InputType, RenderInputType, OutputFormat, RenderAsset, RenderOptions` | Import (type-only) |

**Exports:**
- Interfaces: `BackendSettings`, `WorkerJob`, `BackendOutput`, `PooledWorkerInit`
- Types: `WorkerInputType`, `WorkerMessage`

---

### `src/worker/run.ts` - The heap limit of the worker, in megabytes. Node enforces it. Bun 1.4.4 accepts the option

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `worker_threads` | `Worker` |
| `fs` | `mkdtempSync, rmdirSync` |
| `os` | `tmpdir` |
| `path` | `join` |
| `child_process` | `ChildProcess` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError, withCleanupFailure, copyError, limitError` | Import |
| `../limits.ts` | `modelHeapMb, modelLimits, ModelLimits` | Import |
| `../timer.ts` | `checkDelay, startTimer` | Import |
| `./protocol.ts` | `BackendOutput, WorkerInputType, WorkerJob, WorkerMessage` | Import (type-only) |
| `./spawn.ts` | `DEFAULT_REAP_WAIT_MS, DEFAULT_TERMINATE_WAIT_MS, constructWorker, createDefaultWorker, spawnConfiguredWorker, stopWorker, workerEntryUrl, workerExecArgv` | Import |
| `./thrown.ts` | `describeThrown` | Import |
| `../diagnostics.ts` | `withAddedWarnings` | Import |
| `../browser/profile.ts` | `JOB_PREFIX` | Re-export |
| `../browser/reap.ts` | `reapJob, ReapDeps` | Re-export |
| `../browser/reap.ts` | `reapJob, ReapDeps` | Import |
| `../browser/profile.ts` | `JOB_PREFIX` | Import |
| `../browser/launcher.ts` | `isLaunchRequest, parentRecordCheck, serveLaunch, waitForExits` | Import |
| `../browser/processes.ts` | `isRecordedBrowser` | Import |

**Exports:**
- Interfaces: `WorkerExit`, `WorkerLimits`
- Functions: `runInWorker`
- Re-exports: `JOB_PREFIX`, `reapJob`, `ReapDeps`

---

### `src/worker/spawn.ts` - Lightweight worker-spawning helpers shared by both the warm worker pool and one-shot worker runner.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `v8` | `setFlagsFromString` |
| `worker_threads` | `Worker, WorkerOptions` |
| `path` | `extname` |
| `url` | `fileURLToPath` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../timer.ts` | `startTimer` | Import |
| `./heap-flags.ts` | `hostHeapFlags, startUnderOwnLimit` | Import |
| `./protocol.ts` | `WorkerInputType, WorkerJob` | Import (type-only) |

**Exports:**
- Functions: `workerExecArgv`, `constructWorker`, `workerEntryUrl`, `spawnConfiguredWorker`, `createDefaultWorker`, `stopWorker`
- Constants: `DEFAULT_REAP_WAIT_MS`, `DEFAULT_TERMINATE_WAIT_MS`

---

### `src/worker/thrown.ts` - Describes any thrown value as a readable text. An Error gives its message (or its name when the message is empty).

**Exports:**
- Functions: `describeThrown`
- Constants: `MAX_THROWN_TEXT`

---

### `src/worker/wasm-limit.ts` - The WebAssembly memory bound of a render worker. The heap limit of a worker (`resourceLimits`) does not count

**Exports:**
- Interfaces: `WasmLimit`
- Functions: `installWasmLimit`

---

<a id="xml-dependencies"></a>

## Xml Dependencies

### `src/xml/omissions.ts` - Counts omitted elements in document order. Each reader supplies a fixed set of warning names. The strict XML

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./strict.ts` | `XmlElement` | Import (type-only) |

**Exports:**
- Functions: `omittedElements`

---

### `src/xml/strict.ts` - The strict XML reader of the BPMN and DMN inputs. The reader has no dependency. It reads the XML declaration, elements,

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `RenderError, stageError, ErrorLimit` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |
| `../scan-work.ts` | `count, indexFrom` | Import |

**Exports:**
- Interfaces: `XmlAttribute`, `XmlElement`, `XmlDocument`, `XmlReadOptions`
- Functions: `xmlPosition`, `xmlLines`, `xmlAttribute`, `shownName`, `readXml`
- Constants: `MAX_XML_ELEMENTS`, `MAX_XML_ATTRIBUTES`, `MAX_XML_NAME`, `MAX_XML_VALUE`, `MAX_XML_TEXT`

---

<a id="yaml-dependencies"></a>

## Yaml Dependencies

### `src/yaml/index.ts` - Package entry point for yaml (re-exports 2 symbols)

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./reader.ts` | `parseYaml, YamlValue` | Re-export |

**Exports:**
- Re-exports: `parseYaml`, `YamlValue`

---

### `src/yaml/reader.ts` - reader module

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `inputError, limitError` | Import |
| `../limits.ts` | `LIMITS` | Import |
| `../nesting.ts` | `MAX_NESTING, nestingError` | Import |
| `./scalar.ts` | `YamlLine` | Import |

**Exports:**
- Types: `YamlValue`
- Functions: `parseYaml`

---

### `src/yaml/scalar.ts` - The scalar grammar of the YAML 1.2.2 core schema, section 10.3.2.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../errors.ts` | `inputError, RenderError` | Import |

**Exports:**
- Classes: `YamlLine`
- Functions: `fitsImplicitKey`

---

<a id="trials-t1-graph-dependencies"></a>

## Trials/t1 graph Dependencies

### `trials/t1-graph/compare-layout.mjs` - Trial T1: compare the node layout of two Graphviz SVG files of the same DOT source.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `fs` | `readFileSync` |

---

### `trials/t1-graph/make-sources.mjs` - Writes the generated DOT sources of trial T1. The measurement script and the

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `fs` | `writeFileSync` |
| `path` | `dirname, join` |
| `url` | `fileURLToPath` |

---

### `trials/t1-graph/measure.mjs` - Trial T1: measure @viz-js/viz on Bun or Node. Runs unchanged under both.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `crypto` | `createHash` |
| `fs` | `existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync` |
| `path` | `dirname, join` |
| `url` | `fileURLToPath` |

---

<a id="trials-t2-mesh-dependencies"></a>

## Trials/t2 mesh Dependencies

### `trials/t2-mesh/measure.mjs` - Trial T2: measure occt-import-js on Bun or Node. Runs unchanged under both.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `crypto` | `createHash` |
| `fs` | `readFileSync, readdirSync, statSync` |
| `path` | `dirname, join` |
| `url` | `fileURLToPath` |

---

<a id="trials-t3-tex-dependencies"></a>

## Trials/t3 tex Dependencies

### `trials/t3-tex/shim/index.cjs` - Stand-in for the node-kpathsea addon that web2js library.js requires.

---

<a id="trials-t4-browser-dependencies"></a>

## Trials/t4 browser Dependencies

### `trials/t4-browser/assets/pinned.js` - The local copy of the pinned asset. The client serves it for the pinned URL in config.json.

---

### `trials/t4-browser/measure.mjs` - A proxy that refuses every connection. It records each attempt (the first line of the request)

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `child_process` | `spawn` |
| `net` | `createServer` |
| `fs` | `existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, appendFileSync` |
| `os` | `arch, platform, release, tmpdir` |
| `path` | `dirname, join` |
| `url` | `fileURLToPath` |
| `zlib` | `inflateSync` |

---

<a id="trials-t7-universal-fit-dependencies"></a>

## Trials/t7 universal fit Dependencies

### `trials/t7-universal-fit/check.ts` - The fit check: for each sample, toCore, the strict validator, fromCore, the lossless return and the "no cheating" walk.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `fs` | `readFileSync, writeFileSync` |
| `util` | `isDeepStrictEqual` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./core.ts` | `validate, isArray, isQuantity, isOpaque, CoreDoc, CoreNode, End` | Import |
| `./mappings.ts` | `MAPPINGS, schemaOf` | Import |
| `./vocab.ts` | `VOCABS` | Import |

**Exports:**
- Functions: `noCheating`

---

### `trials/t7-universal-fit/controls.ts` - controls module

**Exports:**
- Constants: `cases`

---

### `trials/t7-universal-fit/core.ts` - An inline array. BEND: `unit` is not in the decision record (the record gives a unit to a quantity and to a time

**Exports:**
- Interfaces:

  ```text
  Quantity, InlineArray, OpaqueField, End, Point, Position, CoreNode, Loss, CoreDoc, KindDef,
  VocabDef, CheckResult
  ```

- Types: `Scalar`, `DType`, `Value`, `VType`
- Functions: `isQuantity`, `isArray`, `isOpaque`, `validate`
- Constants: `DTYPES`, `NODE_FIELDS`, `DOC_FIELDS`

---

### `trials/t7-universal-fit/gen-cad.ts` - gen-cad module

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `path` | `join` |
| `fs` | `readdirSync, readFileSync, writeFileSync` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../../src/index.ts` | `render` | Import |

---

### `trials/t7-universal-fit/gen-opts.ts` - Adds samples that use request options of the json pairs.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `path` | `join` |
| `fs` | `readFileSync, writeFileSync` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../../src/index.ts` | `render` | Import |

---

### `trials/t7-universal-fit/gen.ts` - Generates real json outputs of the engine from the corpus.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `fs` | `readdirSync, readFileSync, writeFileSync` |
| `path` | `join, basename` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `../../src/index.ts` | `render` | Import |

---

### `trials/t7-universal-fit/keys.ts` - keys module

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `path` | `join` |
| `fs` | `readdirSync, readFileSync` |

---

### `trials/t7-universal-fit/mappings.ts` - toCore and fromCore for each of the 13 schemas of the json output.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./core.ts` | `CoreDoc, CoreNode, DType, End, InlineArray, Quantity, Value` | Import (type-only) |
| `./core.ts` | `isArray, isQuantity` | Import |
| `./vocab.ts` | `VOCABS` | Import |

**Exports:**
- Functions: `schemaOf`
- Constants: `MAPPINGS`

---

### `trials/t7-universal-fit/sanity.ts` - Negative controls: each mutation must make at least one check fail.

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `fs` | `readFileSync` |
| `util` | `isDeepStrictEqual` |

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./controls.ts` | `cases` | Import |
| `./core.ts` | `validate` | Import |
| `./mappings.ts` | `MAPPINGS` | Import |
| `./vocab.ts` | `VOCABS` | Import |
| `./check.ts` | `noCheating` | Import |

---

### `trials/t7-universal-fit/stats.ts` - stats module

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `path` | `join` |
| `fs` | `readFileSync, readdirSync` |

---

### `trials/t7-universal-fit/v.ts` - v module

**Node.js Built-in Dependencies:**
| Module | Import |
|--------|--------|
| `path` | `join` |
| `fs` | `readFileSync, readdirSync` |

---

### `trials/t7-universal-fit/vocab.ts` - The vocabularies of the fit check, as data. `base: true` marks the shared base vocabularies of the decision record.

**Internal Dependencies:**
| File | Imports | Type |
|------|---------|------|
| `./core.ts` | `VocabDef` | Import (type-only) |

**Exports:**
- Constants: `VOCABS`

---

<a id="dependency-matrix"></a>
## Dependency Matrix

### File Import/Export Matrix

| File | Imports From | Exports To |
|------|--------------|------------|
| `src/errors` | 1 file | 230 files |
| `src/worker/protocol` | 7 files | 139 files |
| `src/graph/text` | 1 file | 76 files |
| `src/svg/safe` | 2 files | 53 files |
| `src/check/stages` | 51 files | 2 files |
| `src/diagnostics` | 1 file | 32 files |
| `src/mermaid/browser` | 6 files | 27 files |
| `src/browser/backend-svg-image` | 28 files | 2 files |
| `src/mesh/backend-glb` | 14 files | 16 files |
| `src/structure/types` | 2 files | 28 files |
| `src/graph/backend-png` | 8 files | 21 files |
| `src/mesh/read` | 3 files | 24 files |
| `src/structure/write` | 3 files | 24 files |
| `src/nesting` | 1 file | 25 files |
| `src/browser/render` | 12 files | 13 files |
| `src/browser/input` | 1 file | 23 files |
| `src/limits` | 1 file | 23 files |
| `src/graph/dot` | 7 files | 16 files |
| `src/mesh/index` | 23 files | 0 files |
| `src/options` | 7 files | 16 files |
| `src/types` | 3 files | 18 files |
| `src/xml/strict` | 3 files | 18 files |
| `src/mermaid/common` | 4 files | 13 files |
| `src/mesh/cad-build` | 9 files | 8 files |
| `src/dataset/render` | 13 files | 3 files |
| `src/fits/content` | 13 files | 3 files |
| `src/core` | 14 files | 1 file |
| `src/index` | 12 files | 3 files |
| `src/outline/mesh` | 14 files | 1 file |
| `src/plot/backend-svg` | 7 files | 8 files |
| `src/dmn/render` | 8 files | 6 files |
| `src/interchange/media` | 10 files | 4 files |
| `src/markdown/blocks` | 11 files | 3 files |
| `src/markdown/document` | 9 files | 5 files |
| `src/math/source` | 6 files | 8 files |
| `src/mesh/backend-pdf3d` | 13 files | 1 file |
| `src/scan-work` | 0 files | 14 files |
| `src/dmn/model` | 4 files | 9 files |
| `src/fits/reader` | 3 files | 10 files |
| `src/geojson/reader` | 3 files | 10 files |

---

<a id="circular-dependency-analysis"></a>
## Circular Dependency Analysis

**8 cyclic components detected** (strongly connected components of the import graph):

- **Runtime components**: 0 (0 files; require attention)
- **Type-only components**: 8 (19 files; a type-only import closes each cycle)

### Type-Only Cyclic Components

Each component needs a type-only import to close its cycle. Type imports are erased at runtime. Each line shows the shortest cycle through the first member:

- src/bpmn/di.ts -> src/bpmn/model.ts -> src/bpmn/di.ts
  - Members (2): `src/bpmn/di.ts`, `src/bpmn/model.ts`
- src/cmmn/di.ts -> src/cmmn/model.ts -> src/cmmn/di.ts
  - Members (3): `src/cmmn/di.ts`, `src/cmmn/dot.ts`, `src/cmmn/model.ts`
- src/dxf/binary.ts -> src/dxf/reader.ts -> src/dxf/binary.ts
  - Members (2): `src/dxf/binary.ts`, `src/dxf/reader.ts`
- src/errors.ts -> src/limits.ts -> src/errors.ts
  - Members (2): `src/errors.ts`, `src/limits.ts`
- src/fits/image.ts -> src/fits/tiles.ts -> src/fits/image.ts
  - Members (2): `src/fits/image.ts`, `src/fits/tiles.ts`
- src/interchange/pairs.ts -> src/types.ts -> src/options.ts -> src/interchange/pairs.ts
  - Members (3): `src/interchange/pairs.ts`, `src/options.ts`, `src/types.ts`
- src/mdz/archive.ts -> src/mdz/manifest.ts -> src/mdz/archive.ts
  - Members (2): `src/mdz/archive.ts`, `src/mdz/manifest.ts`
- src/model/digest.ts -> src/model/reader.ts -> src/model/digest.ts
  - Members (3): `src/model/digest.ts`, `src/model/expand.ts`, `src/model/reader.ts`

---

<a id="visual-dependency-graph"></a>
## Visual Dependency Graph

```mermaid
graph TD
    subgraph Assembly
        N0[index]
    end

    subgraph Root
        N1[assets]
        N2[batch]
        N3[config]
        N4[core]
        N5[diagnostics]
        N6[errors]
        N7[limits]
        N8[nesting]
        N9[option-limits]
        N10[options]
        N11[...8 more]
    end

    subgraph Bpmn
        N12[backend-pdf]
        N13[backend-png]
        N14[backend-svg]
        N15[di]
        N16[dot]
        N17[index]
        N18[model]
        N19[render]
        N20[svg]
    end

    subgraph Browser
        N21[backend-pdf]
        N22[backend-png]
        N23[backend-svg-image]
        N24[cdp]
        N25[element]
        N26[flags]
        N27[index]
        N28[input]
        N29[launcher]
        N30[page]
        N31[...6 more]
    end

    subgraph Cdf
        N32[backend-json]
        N33[compression]
        N34[figure]
        N35[index]
        N36[legacy]
        N37[plot-input]
        N38[records]
        N39[source]
        N40[structure]
        N41[time]
        N42[...1 more]
    end

    subgraph Check
        N43[backend]
        N44[stages]
    end

    subgraph Chem
        N45[backend-json]
        N46[backend-pdf]
        N47[backend-png]
        N48[backend-svg]
        N49[draw]
        N50[index]
        N51[sdf-draw]
        N52[sdf]
        N53[source]
    end

    subgraph Cmmn
        N54[backend-json]
        N55[backend-pdf]
        N56[backend-png]
        N57[backend-svg]
        N58[di]
        N59[dot]
        N60[index]
        N61[model]
        N62[render]
        N63[structure]
    end

    subgraph Dataset
        N64[render]
    end

    subgraph Dicom
        N65[backend]
        N66[reader]
    end

    subgraph Dmn
        N67[backend-json]
        N68[backend-md]
        N69[backend-pdf]
        N70[backend-png]
        N71[backend-svg]
        N72[dot]
        N73[index]
        N74[md]
        N75[model]
        N76[render]
        N77[...2 more]
    end

    subgraph Dxf
        N78[backend-json]
        N79[backend-pdf]
        N80[backend-png]
        N81[backend-svg]
        N82[binary]
        N83[draw]
        N84[expand]
        N85[geometry]
        N86[index]
        N87[reader]
        N88[...2 more]
    end

    subgraph Fits
        N89[backend-image]
        N90[backend-json]
        N91[backend-plot]
        N92[backend-png]
        N93[cards]
        N94[content]
        N95[image]
        N96[index]
        N97[png]
        N98[reader]
        N99[...8 more]
    end

    subgraph Geojson
        N100[backend-json]
        N101[backend-pdf]
        N102[backend-png]
        N103[backend-svg]
        N104[collect]
        N105[draw]
        N106[gpx]
        N107[index]
        N108[project]
        N109[reader]
        N110[...3 more]
    end

    subgraph Graph
        N111[backend-json]
        N112[backend-pdf]
        N113[backend-png]
        N114[backend-svg]
        N115[dot-nesting]
        N116[dot]
        N117[image]
        N118[index]
        N119[structure]
        N120[text]
    end

    subgraph Hdf5
        N121[backend]
        N122[objects]
        N123[reader]
        N124[storage]
    end

    subgraph Html
        N125[address]
        N126[backend-md]
        N127[convert]
        N128[fetch-image]
        N129[images]
        N130[index]
        N131[md]
    end

    subgraph Entry
        N132[index]
    end

    subgraph Interchange
        N133[backend]
        N134[basic-routes]
        N135[basic]
        N136[binary-check]
        N137[binary-mesh]
        N138[binary-page]
        N139[binary-pdf]
        N140[binary]
        N141[documents]
        N142[files]
        N143[...3 more]
    end

    subgraph Ipynb
        N144[ansi]
        N145[backend-html]
        N146[backend-md]
        N147[backend-pdf]
        N148[document]
        N149[image]
        N150[markdown]
        N151[plan]
        N152[reader]
    end

    subgraph Lean
        N153[headers]
        N154[index]
        N155[reader]
    end

    subgraph Markdown
        N156[backend-html]
        N157[backend-pdf]
        N158[blocks]
        N159[document]
        N160[inline-svg]
        N161[inline]
        N162[reader]
    end

    subgraph Math
        N163[adaptor]
        N164[backend-mathml-pdf]
        N165[backend-mathml-png]
        N166[backend-mathml-svg]
        N167[backend-mathml]
        N168[backend-pdf]
        N169[backend-png]
        N170[backend-svg]
        N171[font-lazy]
        N172[font-ranges]
        N173[...10 more]
    end

    subgraph Mdz
        N174[archive]
        N175[backend-write]
        N176[backend]
        N177[index]
        N178[manifest]
        N179[page-images]
        N180[page]
        N181[write]
    end

    subgraph Mermaid
        N182[backend-json]
        N183[backend-pdf]
        N184[backend-png]
        N185[backend-svg]
        N186[browser]
        N187[class]
        N188[common]
        N189[diagrams]
        N190[index]
        N191[line-reader]
        N192[...5 more]
    end

    subgraph Mesh
        N193[ascii-number]
        N194[backend-3mf]
        N195[backend-dfm]
        N196[backend-dxf]
        N197[backend-glb]
        N198[backend-html]
        N199[backend-json]
        N200[backend-las]
        N201[backend-pdf]
        N202[backend-pdf3d]
        N203[...54 more]
    end

    subgraph Model
        N204[arrays]
        N205[container]
        N206[digest]
        N207[expand]
        N208[fields]
        N209[index]
        N210[json]
        N211[keys]
        N212[manifest]
        N213[names]
        N214[...4 more]
    end

    subgraph Modelica
        N215[annotation]
        N216[backend-json]
        N217[backend-pdf]
        N218[backend-png]
        N219[backend-svg]
        N220[dot]
        N221[index]
        N222[layout]
        N223[parse]
        N224[render]
        N225[...2 more]
    end

    subgraph Molecule
        N226[backend-json]
        N227[bonds]
        N228[build]
        N229[cell]
        N230[elements]
        N231[index]
        N232[model]
        N233[read-cif]
        N234[read-pdb]
        N235[read-xyz]
        N236[...3 more]
    end

    subgraph Netcdf
        N237[backend]
        N238[reader]
    end

    subgraph Network
        N239[backend-json]
        N240[backend-pdf]
        N241[backend-png]
        N242[backend-svg]
        N243[dot]
        N244[gexf]
        N245[graphml]
        N246[index]
        N247[labels]
        N248[model]
        N249[...3 more]
    end

    subgraph Newick
        N250[backend-json]
        N251[backend-pdf]
        N252[backend-png]
        N253[backend-svg]
        N254[draw]
        N255[index]
        N256[reader]
        N257[render]
    end

    subgraph Outline
        N258[backend]
        N259[mesh]
        N260[model]
        N261[rows]
        N262[translate]
        N263[views]
    end

    subgraph Plot
        N264[backend-html]
        N265[backend-json]
        N266[backend-pdf]
        N267[backend-png]
        N268[backend-svg]
        N269[control]
        N270[index]
        N271[jcamp]
        N272[plotter]
        N273[reader]
        N274[...4 more]
    end

    subgraph Raster
        N275[index]
        N276[warnings]
    end

    subgraph Scxml
        N277[backend-json]
        N278[backend-pdf]
        N279[backend-png]
        N280[backend-svg]
        N281[dot]
        N282[index]
        N283[model]
        N284[render]
        N285[structure]
    end

    subgraph Structure
        N286[schemas]
        N287[types]
        N288[write]
    end

    subgraph Svg
        N289[safe]
    end

    subgraph Sysml
        N290[backend-json]
        N291[backend-pdf]
        N292[backend-png]
        N293[backend-svg]
        N294[index]
        N295[parse]
        N296[render]
        N297[structure]
        N298[tokens]
        N299[views]
    end

    subgraph Tex
        N300[backend-pdf]
        N301[backend-png]
        N302[backend-svg]
        N303[bundles]
        N304[detect]
        N305[dvi]
        N306[fontmap]
        N307[host]
        N308[index]
        N309[preamble]
        N310[...8 more]
    end

    subgraph Vcd
        N311[backend-json]
        N312[backend-pdf]
        N313[backend-png]
        N314[backend-svg]
        N315[index]
        N316[reader]
        N317[render]
        N318[sample]
        N319[structure]
    end

    subgraph Wasm
        N320[index]
        N321[kernels]
        N322[loader]
    end

    subgraph Wavedrom
        N323[annotations]
        N324[backend-pdf]
        N325[backend-png]
        N326[backend-svg]
        N327[draw]
        N328[index]
        N329[overlay]
        N330[reader]
        N331[render]
    end

    subgraph Worker
        N332[entry]
        N333[heap-flags]
        N334[pool]
        N335[protocol]
        N336[run]
        N337[spawn]
        N338[thrown]
        N339[wasm-limit]
    end

    subgraph Xml
        N340[omissions]
        N341[strict]
    end

    subgraph Yaml
        N342[index]
        N343[reader]
        N344[scalar]
    end

    subgraph Trials/t1-graph
        N345[compare-layout.mjs]
        N346[make-sources.mjs]
        N347[measure.mjs]
    end

    subgraph Trials/t2-mesh
        N348[measure.mjs]
    end

    subgraph Trials/t3-tex
        N349[index.cjs]
    end

    subgraph Trials/t4-browser
        N350[pinned.js]
        N351[measure.mjs]
    end

    subgraph Trials/t7-universal-fit
        N352[check]
        N353[controls]
        N354[core]
        N355[gen-cad]
        N356[gen-opts]
        N357[gen]
        N358[keys]
        N359[mappings]
        N360[sanity]
        N361[stats]
        N362[...2 more]
    end

    N1 --> N6
    N12 --> N186
    N12 --> N120
    N12 --> N335
    N12 --> N19
    N13 --> N113
    N13 --> N120
    N13 --> N335
    N13 --> N19
    N14 --> N335
    N14 --> N120
    N14 --> N19
    N15 --> N341
    N15 --> N18
    N16 --> N120
    N16 --> N18
    N17 --> N341
    N17 --> N18
    N17 --> N15
    N17 --> N20
    N17 --> N16
    N17 --> N19
    N18 --> N340
    N18 --> N5
    N18 --> N6
    N18 --> N15
    N18 --> N341
    N19 --> N116
    N19 --> N289
    N19 --> N16
    N19 --> N18
    N19 --> N20
    N20 --> N289
    N20 --> N15
    N20 --> N18
    N21 --> N335
    N21 --> N28
    N22 --> N335
    N22 --> N28
    N23 --> N113
    N23 --> N120
    N23 --> N6
    N23 --> N186
    N23 --> N188
    N23 --> N335
    N23 --> N28
    N23 --> N114
    N23 --> N185
    N23 --> N170
    N23 --> N302
    N23 --> N268
    N23 --> N48
    N23 --> N293
    N23 --> N326
    N23 --> N314
    N23 --> N14
    N23 --> N280
    N23 --> N57
    N23 --> N219
    N23 --> N253
    N23 --> N71
    N23 --> N166
    N23 --> N258
    N23 --> N242
    N23 --> N103
    N23 --> N81
    N24 --> N6
    N25 --> N6
    N25 --> N28
    N27 --> N24
    N27 --> N26
    N28 --> N6
    N30 --> N289
    N32 --> N6
    N32 --> N288
```

---

<a id="summary-statistics"></a>
## Summary Statistics

| Category | Count |
|----------|-------|
| Total Source Files | 1230 |
| Subsystems | 51 |
| Total Lines of Code | 181065 |
| Total Exports | 3588 |
| Total Re-exports | 930 |
| Total Classes | 22 |
| Total Interfaces | 559 |
| Total Functions | 1353 |
| Total Type Guards | 34 |
| Total Enums | 0 |
| Type-only Imports | 486 |
| Runtime Cyclic Components | 0 |
| Type-only Cyclic Components | 8 |
| Files in Runtime Cycles | 0 |
| Files in Type-only Cycles | 19 |

---

*Version*: 1.5.0

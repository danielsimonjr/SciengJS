# sciengjs components

The sections below describe selected modules. See the [inventory](FILE_INVENTORY.md) for all tracked source paths.

## `src/index.ts`

Purpose: the public entry point of the package.

```ts
export function render<T extends RenderInputType, F extends OutputFormat>(req: TypedRenderRequest<T, F>, config?: Partial<SciengConfig>): Promise<RenderResult>;
export function check(req: CheckRequest, config?: Partial<SciengConfig>): Promise<CheckResult>;
export function renderAll(requests: readonly RenderRequest[], config?: Partial<SciengConfig>): Promise<RenderSettled[]>;
export function capabilities(config?: Partial<SciengConfig>): Promise<Capability[]>;
```

The [entry module](../../src/index.ts) also exports `loadConfig`, `RenderError` and `toSarif`.
Run `bun run docs:map` to generate `docs/architecture/package-export-surfaces.json`. That report lists the declarations under `entry`.

## Execution modules

| Module | Responsibility |
|---|---|
| [Core](../../src/core.ts) | `renderAllWithRegistry` schedules a bounded batch. `checkWithDeps` converts source findings to diagnostics. |
| [Worker pool](../../src/worker/pool.ts) | `canPoolBackend` decides eligibility. `runInPooledWorker` handles a reusable worker. |
| [Worker lifecycle](../../src/worker/spawn.ts) | `spawnConfiguredWorker` creates the worker. `stopWorker` handles termination. |
| [Model files](../../src/model/index.ts) | `readModelFile` and `convertModelFile` read and convert model files. |

## `src/core.ts`

Purpose: the render and capability logic. The registry and the configuration dependencies are parameters, so that tests inject them.

```ts
export function renderWithRegistry(request: RenderRequest, options: Partial<SciengConfig>, registry: Registry, configDeps?: Partial<ConfigDeps>): Promise<RenderResult>;

export function capabilitiesWithRegistry(
  options: Partial<SciengConfig>,
  registry: Registry,
  configDeps?: Partial<ConfigDeps>,
): Promise<Capability[]>;
```

## `src/config.ts`

Purpose: the configuration loader. It holds the only defaults of the engine.

```ts
export type NetworkPolicy = "none" | "tex-bundles" | "tex-bundles,images";

export interface SciengConfig {
  browser?: string;
  cacheDir: string;
  texBundleUrl: string;
  timeoutMs: number;
  maxSourceBytes: number;
  maxMemoryMb: number;
  allowNetwork: NetworkPolicy;
  assetsUrl: string;
  rasterFont?: string;
  imageTimeoutMs: number;
  profileRemoveMs: number;
  maxImageBytes: number;
  maxCadNodes: number;
  maxCadFacets: number;
  maxChemChars: number;
  maxMathChars: number;
  maxDrawingFacets: number;
  maxBatchRequests: number;
  batchConcurrency: number;
}

export function loadConfig(
  options?: Partial<SciengConfig>,
  deps?: Partial<ConfigDeps>,
): Promise<SciengConfig>;
```

`ConfigDeps` holds the environment, the platform, the home folder, the file reader and the engine version. A test injects each one.

## `src/errors.ts`

Purpose: the error type of the engine.

```ts
export const RENDER_ERROR_CODES: readonly [
  "E_INPUT", "E_UNSUPPORTED", "E_LIMIT", "E_TIMEOUT",
  "E_STAGE_MISSING", "E_CONFIG", "E_INTEGRITY", "E_INTERNAL"
];

export class RenderError extends Error {
  readonly code: RenderErrorCode;
  readonly line: number | undefined;
  readonly column: number | undefined;
  readonly limit?: ErrorLimit;
  constructor(code: Exclude<RenderErrorCode, "E_LIMIT">, message: string, position?: RenderErrorPosition);
  constructor(code: RenderErrorCode, message: string, position: RenderErrorPosition & {
    limit: ErrorLimit;
  });
}

export function inputError(line: number, message: string, column?: number): RenderError;
```

`inputError` gives an `E_INPUT` error whose message starts with `line N:` and whose `line` is N.

## `src/registry.ts`

Purpose: maps `type:format` to a backend module. An entry can have a `preload` that runs in the parent process before the worker starts. The tikz entries run the package detection, then `texCoreFiles`. A source that the detection rejects loads no bundle.

```ts
export interface BackendEntry {
  backend: string;
  moduleUrl: string;
  preload?: (settings: BundleSettings, source: string | Uint8Array) => Promise<ReadonlyMap<string, Uint8Array> | undefined>;
  serve?: (settings: BundleSettings) => BundleService | Promise<BundleService>;
}
export type Registry = Record<string, BackendEntry>;
export const DEFAULT_REGISTRY: Registry;
export function registryKey(type: string, format: string): string;
```

For example, `DEFAULT_REGISTRY` names the backends of `dot` to `svg`, `dot` to `png`, `mermaid` to `svg` and `mermaid` to `png`.

## `src/pairs.ts`

Purpose: the table of supported pairs and the stage of each pair.

```ts
export interface RouteSpec { route: "native" | "browser"; stage: string; diagrams?: readonly string[]; option?: { name: string; value: boolean }; }
export interface PairSpec { type: InputType; format: OutputFormat; stage: string; note?: string; routes?: readonly RouteSpec[]; }
export const PAIRS: readonly PairSpec[];
export function findPair(type: InputType, format: OutputFormat): PairSpec | undefined;
```

## `src/worker/run.ts`

The [runner](../../src/worker/run.ts) handles a render in a dedicated worker.
`WorkerLimits` includes the timeout, the memory limit and optional cleanup controls.

```ts
export function runInWorker(job: WorkerJob<WorkerInputType>, limits: WorkerLimits): Promise<BackendOutput>;
```

## `src/worker/entry.ts`

A pooled worker listens for jobs on `parentPort`. A dedicated worker takes its job from `workerData`.
The [worker entry](../../src/worker/entry.ts) runs the backend and posts one reply per job.

## `src/worker/protocol.ts`

Purpose: the message shapes that the two sides share. It exports `WorkerJob`, `BackendOutput` and `WorkerMessage`.

## `src/graph/dot.ts`

Purpose: renders a DOT source to SVG with the viz library. The module removes the image attributes first. For a source of the user, the nesting scan of `src/graph/dot-nesting.ts` then rejects a deep source with `E_LIMIT`. It maps the library messages to warnings. The library loads on the first call, and one module-level promise holds it.

```ts
export interface DotSvgResult { svg: string; warnings: string[] }
export function dotToSvg(source: string, getViz?: () => Promise<Viz>, engine?: LayoutEngine): Promise<DotSvgResult>;
export function modelDotToSvg(source: string, engine?: LayoutEngine): Promise<DotSvgResult>;
```

`modelDotToSvg` draws the DOT text that a stage writes from its model, with no nesting scan. The reader of that stage bounds the nesting of the model.

`getViz` returns the viz instance. The default is the shared instance. A test passes a new instance for each source, so that the library gives its warnings for each source.

## `src/graph/text.ts`

Purpose: the text helpers of the adapters that write DOT. The Mermaid and SysML stages use them.

```ts
export function sourceText(source: string | Uint8Array): string;
export function escapeDot(text: string): string;
export function escapeRecord(text: string): string;
```

`sourceText` reads a byte source as UTF-8. [`xmlSafe`](../../src/svg/safe.ts) replaces each code point that XML 1.0 forbids with U+FFFD. `escapeDot` escapes text for a quoted DOT string. `escapeRecord` also escapes the record symbols `{ } | < >`.

## `src/graph/image.ts`

The scanner removes image and stylesheet attributes from DOT input.
The [SVG sanitiser](../../src/svg/safe.ts) checks the output.

```ts
export function stripImageAttributes(source: string, report?: (item: ImageRemoval) => void, omitted?: (name: string, line: number) => void): StripResult;
```

## `src/graph/backend-svg.ts`

Purpose: the backend of `dot` to `svg`. It takes no options. Any option rejects with `E_INPUT`.

## `src/graph/backend-png.ts`

Purpose: the backend of `dot` to `png`. It takes the option `scale`. It reads the raster font, which is the file of `rasterFont` or the bundled font. It renders the SVG with `dotToSvg`, and then it renders the PNG with `svgToPng`.

```ts
export function svgDocumentToPng(svg: string, request: Pick<WorkerJob["request"], "settings">, scale?: number): Promise<BackendOutput>;
```

`svgDocumentToPng` renders an SVG document to PNG with the font rule of the DOT backend. The Mermaid PNG backend uses it.

## `src/raster/index.ts`

Purpose: SVG to PNG through resvg. The raster module loads the WASM file once for the process. It checks the pixel buffer against `maxMemoryMb` and against the fixed cap of 1024 MB before it renders. It checks the signature of a font file.

```ts
export interface SvgToPngOptions {
  scale: number;
  maxMemoryMb: number;
  font?: Uint8Array;
  assetsUrl?: string;
  readWasm?: () => Uint8Array;
}
export function svgToPng(svg: string, options: SvgToPngOptions): Promise<Uint8Array>;
export function isFontFile(bytes: Uint8Array): boolean;
```

`readWasm` replaces the reader of the resvg WASM file. The tests use it to fail the first start.

## `src/mermaid/diagrams.ts`

Purpose: the one table of the Mermaid header words and their route. The router in `common.ts` and the capability answer both read it. The file imports nothing.

```ts
export type DiagramKind = "class" | "state" | "sequence";
export const NATIVE_HEADERS: ReadonlyMap<string, DiagramKind>;
export const BROWSER_HEADERS: readonly string[];
```

`NATIVE_HEADERS` holds the four header words that the native layouts draw. `BROWSER_HEADERS` holds the other Mermaid types. They route to the browser stage.

## `src/mermaid/common.ts`

The router checks the first content line against `BROWSER_HEADERS`.
The native parser reads front matter, directives and comments.
`readLenient` accepts the `lenient` flag and any extra keys that the backend permits.

```ts
export type { DiagramKind } from "./diagrams.ts";
export function prepare(source: string, options: Record<string, unknown>, extra?: readonly string[], faults?: RenderError[]): Source;
export function routesToBrowser(source: string): boolean;
```

`Source` holds the diagram kind, the header line, the content lines, the lenient flag and the warnings.

## `src/mermaid/class.ts`

Purpose: parses a `classDiagram` and builds the DOT source of the diagram.

```ts
export function parseClassDiagram(src: Source): ClassModel;
export function classToDot(model: ClassModel): string;
```

It exports the types `ClassModel`, `ClassDef`, `ClassRelation`, `ClassArrow` and `Marker`.

## `src/mermaid/state.ts`

Purpose: parses a `stateDiagram-v2` and builds the DOT source of the diagram. A composite state is outside the grammar. In lenient mode, the parser skips the state and its body.

```ts
export function parseStateDiagram(src: Source): StateModel;
export function stateToDot(model: StateModel): string;
```

It exports the types `StateModel`, `StateDef` and `StateTransition`.

## `src/mermaid/sequence.ts`

Purpose: parses a `sequenceDiagram` into participants and events. The events are messages, notes, activations, deactivations and blocks. A block holds one or more branches.

```ts
export function parseSequenceDiagram(src: Source): SequenceModel;
```

It exports the types `SequenceModel`, `Participant`, `MessageEvent`, `NoteEvent`, `ActivateEvent`, `DeactivateEvent`, `Branch`, `BlockEvent` and `SeqEvent`.

## `src/mermaid/sequence-layout.ts`

Purpose: lays out a sequence model as one SVG document. There is one column for each participant. There is one row for each message or note. Each element carries its source line in `data-scieng-line`.

```ts
export function layoutSequence(model: SequenceModel): string;
```

The layout measures each text run as 8 px for each character.

## `src/mermaid/render.ts`

Purpose: renders one Mermaid source to SVG. A class diagram or a state diagram goes through its DOT builder and `modelDotToSvg`. A sequence diagram goes through `layoutSequence`.

```ts
export interface MermaidSvg { svg: string; warnings: string[] }
export function renderMermaidSvg(source: string, options: Record<string, unknown>): Promise<MermaidSvg>;
```

## `src/mermaid/backend-svg.ts`

The SVG backend calls `renderMermaidSvg` for native diagrams. It sanitises the SVG from `drawMermaidInBrowser` for browser diagrams.

```ts
export function render(request: WorkerJob["request"]): Promise<BackendOutput>;
```

## `src/mermaid/backend-png.ts`

The PNG backend calls `renderSvgStageToPng` for native diagrams. Other supported headers select a browser screenshot. Both routes accept `scale`.

```ts
export function render(request: WorkerJob["request"]): Promise<BackendOutput>;
```

## `src/mermaid/index.ts`

Purpose: the public entry of the `./mermaid` subpath. It re-exports the functions and the types of the Mermaid stage.

## `src/sysml/tokens.ts`

Purpose: splits a SysML source into tokens. The tokenizer skips the comments and the white space. The longest symbol wins, so `:>`, `::` and `..` are one token each.

```ts
export type TokenKind = "name" | "number" | "string" | "symbol";
export interface Token { readonly kind: TokenKind; readonly value: string; readonly line: number; readonly column: number }
export function tokenize(source: string): Token[];
```

## `src/sysml/parse.ts`

Purpose: the recursive-descent parser of the SysML subset. It reads the whole source, then resolves the names. Each rejection is `E_INPUT` with the line.

```ts
export interface SysmlModel {
  partDefs: PartDef[]; portDefs: PlainDef[]; interfaceDefs: PlainDef[];
  requirementDefs: RequirementDef[]; requirements: Requirement[]; satisfies: Satisfy[]; warnings: string[];
}
export interface Specializable {
  name: string;
  base: string | undefined;
  line: number;
  column: number;
}
export function parseSysml(source: string, lenient: boolean): SysmlModel;
export function baseChain<T extends Specializable>(defs: readonly T[], def: T): T[];
```

`baseChain` returns a definition and its bases. The parser and the views use `baseChain` for the inherited parts, ports and connections.

## `src/sysml/views.ts`

Purpose: reads the options and builds the DOT source of one view.

```ts
export type SysmlView = (typeof SYSML_VIEWS)[number];
export interface SysmlOptions { view: SysmlView; root: string | undefined; lenient: boolean }
export function readSysmlOptions(options: Record<string, unknown>): SysmlOptions;
export function sysmlToDot(model: SysmlModel, options: SysmlOptions): string;
```

## `src/sysml/render.ts`

Purpose: renders one SysML source to SVG: the options, the parser, the view and `modelDotToSvg`.

```ts
export interface SysmlSvg { svg: string; warnings: string[] }
export function renderSysmlSvg(source: string, options: Record<string, unknown>): Promise<SysmlSvg>;
```

## `src/sysml/backend-svg.ts`, `src/sysml/backend-png.ts`, `src/sysml/backend-pdf.ts`

Purpose: the backends of `sysml` to `svg`, `png` and `pdf`. The png backend reads `scale` and calls `svgDocumentToPng`. The pdf backend calls `drawSvgToPdf` in the browser stage.

```ts
export function render(request: WorkerJob["request"]): Promise<BackendOutput>;
```

## `src/sysml/index.ts`

Purpose: the public entry of the `./sysml` subpath. It re-exports the functions and the types of the SysML stage.

## `src/tex/bundles.ts`

Purpose: the bundle manager of the tex stage. `loadBundleBytes` resolves one bundle from the cache folder (`<cacheDir>/tex-bundles/<file>`) and hashes the file on every load. `loadBundleBytes` deletes a cached file with a wrong hash. A download needs `tex-bundles` in `allowNetwork`. `loadBundleBytes` reads `<texBundleUrl><file>` over `https:`, `http:` or `file:`. It writes a temporary file. It checks the size and the sha256. It renames the file into place. `loadBundleBytes` deletes a wrong file and rejects with `E_INTEGRITY`. If the cache does not hold a bundle and `allowNetwork` does not allow the download, `loadBundleBytes` rejects with `E_STAGE_MISSING`. The message names the bundle and the URL. `unpackBundle` reads the SCTB1 container that `tools/tex/bundles.mjs` writes. `texCoreFiles` loads and unpacks the core bundle once in the parent process. A rejected load is not kept, so a later render tries again.

```ts
export const BUNDLES: readonly BundleEntry[];
export function loadBundleBytes(entry: BundleEntry, settings: BundleSettings): Promise<Uint8Array>;
export function loadBundles(names: readonly BundleName[], settings: BundleSettings, bundles?: readonly BundleEntry[]): Promise<Map<BundleName, Map<string, Uint8Array>>>;
export function unpackBundle(bytes: Uint8Array): Map<string, Uint8Array>;
export function texCoreFiles(settings: BundleSettings, load?: BundleLoader): Promise<ReadonlyMap<string, Uint8Array>>;
```

## `src/tex/bundles.json`

Purpose: the pinned list of the four bundles (name, file, sha256, bytes). `tools/tex/bundles.mjs pack` writes the list. The CI job `tex` fails when a built bundle differs from this file.

## `src/tex/stage.ts`

Purpose: the tikz render. `renderTikzSvg` calls `detectBundles`. `renderTikzSvg` calls `loadCore`. `loadCore` builds the engine files, the format and the core tree from `settings.texCore` when the parent gives the files. Without them, `loadCore` loads the core bundle once per process. Then `renderTikzSvg` forks the tree. `renderTikzSvg` adds the files of the other detected bundles. `renderTikzSvg` calls `renderTex`. `wrapSource` puts a bare picture in a `standalone` document with the class option `dvisvgm`, and adds that option to a source with its own `documentclass`. The option `margin` sets the border of the SVG.

## `src/tex/backend-svg.ts`, `src/tex/backend-png.ts`, `src/tex/backend-pdf.ts`

Purpose: the backends of `tikz` to `svg`, `png` and `pdf`. The png backend reads `scale` and calls `svgDocumentToPng`. The pdf backend calls `drawSvgToPdf` in the browser stage.

## `src/math/tex.ts`

Purpose: the MathJax stage of the math subpath. It converts LaTeX math to a standalone SVG. The module holds the list `MATH_PACKAGES` and the type `MathOptions`.

```ts
export function stripRequires(source: string): string;
export { exToPx, rejectFontFallback, standaloneSvg } from "./svg-post.ts";
export async function mathToSvg(source: string, options: MathOptions): Promise<string>;
```

The function `stripRequires` removes each `\require` command of a held package. A `\require` of any other package rejects with `E_UNSUPPORTED`.

## `src/math/font-ranges.ts`

Purpose: the font ranges of the math stage. It registers the dynamic font ranges of MathJax-Newcm, so that no range loads at run time. The module holds the table `MHCHEM_ALIASES`.

```ts
export { MHCHEM_ALIASES, defineMhchemVariant, loadFontRanges } from "./font-lazy.ts";
```

## `src/math/backend-svg.ts`

Purpose: the math to SVG backend. The worker calls the function `render`. The backend takes no options. Any option rejects with `E_INPUT`.

```ts
export async function render(request: WorkerJob["request"]): Promise<BackendOutput>;
```

## `src/math/backend-png.ts`

Purpose: the math to PNG backend. It renders the SVG of the formula. Then it converts that SVG to PNG at the option scale.

```ts
export async function render(request: WorkerJob["request"]): Promise<BackendOutput>;
```

## `src/math/backend-pdf.ts`

Purpose: the math to PDF backend. It renders the SVG of the formula. Then it draws that SVG to PDF in the browser stage. The backend takes no options.

```ts
export async function render(request: WorkerJob["request"]): Promise<BackendOutput>;
```

## `src/math/index.ts`

Purpose: the public entry of the `./math` subpath. It re-exports the function `mathToSvg` and the type `MathOptions`.

## `src/plot/reader.ts`

Purpose: the reader of the Plotly JSON subset. Each allowed key maps to a type rule. A key outside the tables rejects with its full path. In lenient mode, the reader drops that key and adds a warning.

```ts
export function readPlotFigure(input: unknown, options?: {
  lenient?: boolean;
  faults?: string[];
}): {
  figure: { data: Array<Record<string, unknown>>; layout: Record<string, unknown> };
  warnings: string[];
};
```

## `src/plot/plotter.ts`

Purpose: the plotter. It converts a Plotly figure subset to a standalone SVG. Every number has a fixed count of decimals. So one figure always gives the same bytes. The result also holds the `width` and the `height` of the figure in CSS pixels.

```ts
export interface PlotSvg {
  svg: string;
  warnings: string[];
  width: number;
  height: number;
}
export function plotToSvg(source: string | object, options?: { lenient?: boolean }): PlotSvg;
```

## `src/plot/ticks.ts`

Purpose: the tick algorithm of the plot stage. The module holds the type `LogTick` and the constant `MAX_TICKS`. The constant sets the most ticks for one axis. A larger request rejects with `E_INPUT`.

```ts
export function paddedRange(min: number, max: number): [number, number];
export function linearTicks(min: number, max: number): number[];
export function logTicks(min: number, max: number): LogTick[];
```

## `src/plot/control.ts`

Purpose: the control-system helpers. The helpers draw Bode, step, impulse, pole-zero, Nyquist and root locus figures. Each helper returns a figure in the Plotly subset that `readPlotFigure` accepts. Each helper also returns the numbers of its analysis. The helpers use `RenderError` from the engine.

```ts
export function checkTransferFunction(input: unknown): TransferFunction;
export function polynomialRoots(coeffs: number[]): Complex[];
export function bode(input: unknown, options?: FrequencyOptions): ControlResult<BodeNumbers>;
export function step(input: unknown, options?: TimeOptions): ControlResult<StepNumbers>;
export function impulse(input: unknown, options?: TimeOptions): ControlResult<ImpulseNumbers>;
export function poleZero(input: unknown): ControlResult<PoleZeroNumbers>;
export function nyquist(input: unknown, options?: FrequencyOptions): ControlResult<NyquistNumbers>;
export function rootLocus(input: unknown, options?: RootLocusOptions): ControlResult<RootLocusNumbers>;
```

## `src/plot/backend-svg.ts`

Purpose: the plot to SVG backend. The function `readPlotOptions` checks the options. The only option is `lenient`, a boolean. The function `render` calls `plotToSvg` with that option.

```ts
export function readPlotOptions(options: Record<string, unknown>, allowed: readonly string[]): { lenient: boolean };
export async function render(request: WorkerJob["request"]): Promise<BackendOutput>;
```

## `src/plot/backend-png.ts`

Purpose: the plot to PNG backend. It renders the SVG of the figure. Then it converts that SVG to PNG at the option scale. The accepted options are `lenient` and `scale`.

```ts
export async function render(request: WorkerJob["request"]): Promise<BackendOutput>;
```

## `src/plot/backend-pdf.ts`

Purpose: the plot to PDF backend. It renders the SVG of the figure. Then `drawSvgToPdf` prints that SVG in the browser stage. The page has the size of the figure, so the pdf has one page of vector paths and text. The only option is `lenient`. A figure side over `MAX_SIDE` (16384 CSS pixels) rejects with `E_LIMIT` before the browser starts.

```ts
export async function render(request: WorkerJob["request"]): Promise<BackendOutput>;
```

## `src/plot/backend-html.ts`

Purpose: the plot to HTML backend. The output page contains the figure data. When you open the page, the browser loads Plotly Basic from jsDelivr and checks its integrity. The page title is the figure title, or `plot` when the figure has no title.

```ts
export async function render(request: WorkerJob["request"]): Promise<BackendOutput>;
```

## `src/plot/index.ts`

Purpose: the public entry of the `./plot` subpath. It re-exports the plotter, the reader, the tick functions, the control helpers and their types.

## `src/html/convert.ts`

Purpose: the HTML to Markdown converter. The parse5 library parses the document. A tree walk emits GitHub Flavored Markdown. The module holds the types `Asset`, `ConvertOptions`, `AssetCounter` and `ConvertResult`.

```ts
export function isDropped(el: Element): boolean;
export function convertHtml(html: string, options?: ConvertOptions): ConvertResult;
export function htmlToMarkdown(html: string, options?: ConvertOptions): string;
```

## `src/html/md.ts`

Purpose: the page conversion of the html stage. The function `convertPage` converts an HTML page to Markdown. When `downloadImages` is true, the function saves each image as an asset.

```ts
export async function convertPage(html: string, options: PageOptions): Promise<PageResult>;
```

## `src/html/images.ts`

Purpose: the image helpers of the html stage. The function `decodeDataUrl` decodes a `data:` URL. The function `extensionForMime` maps a media type to a file extension. The module holds the types `FetchedImage` and `FetchImage`.

```ts
export function decodeDataUrl(url: string): FetchedImage | undefined;
export function extensionForMime(mime: string): string;
```

## `src/html/fetch-image.ts`

Purpose: the remote image download of the html stage. The function follows redirects by hand. It checks the address of each hop. The function sets a time limit and a size limit on each download.

```ts
export function createImageFetcher(opts: ImageFetcherOptions): FetchImage;
```

The fetcher calls [`isBlockedAddress`](../../src/html/address.ts) to check IP addresses.

## `src/html/backend-md.ts`

Purpose: the HTML to Markdown backend. The function `render` checks the options. Each option is a boolean. When `browser` is true, the function loads the page in the headless browser first. Then it converts the page with `convertPage`.

```ts
export async function render(request: WorkerJob["request"]): Promise<BackendOutput>;
```

## `src/html/index.ts`

Purpose: the public entry of the `./html` subpath. It re-exports the function `htmlToMarkdown`.

## `src/browser/cdp.ts`

Purpose: the Chrome DevTools Protocol client. The client has no npm dependency. The class `CdpConnection` sends protocol commands over one socket. The function `connectCdp` opens that connection before the deadline.

```ts
export function connectCdp(address: string, deadline: number, makeSocket?: (address: string) => CdpSocket, context?: () => string, now?: () => number): Promise<CdpConnection>;
```

## `src/browser/flags.ts`

Purpose: the forced flags of the headless browser. The function builds the command-line flags from a profile folder and the port of the refusing proxy. The type `FlagInputs` holds those two values.

```ts
export function forcedBrowserFlags(input: FlagInputs): string[];
```

## `src/browser/input.ts`

Purpose: the option parsers of the html stage. The functions parse the options of html to PNG and html to PDF. The options of html to PNG are `width`, `height`, `scale` and `selector`. The option `selector` is text of 1 to `MAX_SELECTOR_CHARS` (512) characters. The module holds the default and limit constants, such as `DEFAULT_WIDTH` and `MAX_SIDE`. It also holds the type `PngOptions`.

```ts
export function parsePngOptions(options: Record<string, unknown>): PngOptions;
export function parsePdfOptions(options: Record<string, unknown>): void;
export function htmlSource(source: string | Uint8Array): string;
export function browserPathOf(browser: string | undefined): string;
export function blockedWarnings(blocked: readonly string[], total?: number): string[];
```

## `src/browser/element.ts`

Purpose: the screenshot of one element. The constant `ELEMENT_FINDER` is the text of the function that the client runs in the page. The selector is the argument of that call, so it never becomes script text. The function `checkElementReport` checks the report of the page and returns the box to capture. No match rejects with `E_INPUT`. A selector that is not CSS rejects with `E_INPUT`. A box with no size rejects with `E_INPUT`. A box left of or above the page also rejects with `E_INPUT`. A box over `MAX_SIDE` or over `MAX_DEVICE_PIXELS` at the scale rejects with `E_LIMIT`. More than one match gives one warning.

```ts
export const ELEMENT_FINDER: string;
export function checkElementReport(selector: string, report: unknown, scale: number): ElementCheck;
```

## `src/browser/page.ts`

Purpose: the HTML page builders of the browser stage. Each function returns the text of one page. The functions escape each value, so that a value cannot end a script element.

```ts
export function scriptJson(text: string): string;
export function scriptData(value: unknown): string;
export function plotlyPageHtml(figure: unknown, cdnUrl: string, sri: string, title?: string): string;
export function svgPageHtml(svg: string): string;
export function mermaidPageHtml(source: string, cdnUrl: string): string;
```

## `src/browser/pinned.ts`

The module pins the versions, URLs and SHA-256 hashes for Mermaid, Plotly Basic and fourJS Math.
The browser checks the integrity of the Plotly Basic script and each viewer module.
The `FourJSModule` interface extends `PinnedAsset` with the module path, hash and integrity value.

## `src/browser/profile.ts`

Purpose: the profile folders of the headless browser. The function `makeProfile` creates a new profile folder. Each folder name starts with the constant `PROFILE_PREFIX`. The function `removeProfile` removes a profile folder within a deadline.

```ts
export function makeProfile(root?: string | undefined): string;
export function removeProfile(profile: string, windowMs: number, remove?: (path: string) => void): Promise<void>;
```

## `src/browser/proxy.ts`

Purpose: the refusing proxy. The proxy refuses every request. It records the host of each attempt. The function `startRefusingProxy` starts the proxy on a loopback port. The module holds the type `RefusingProxy`.

```ts
export async function startRefusingProxy(): Promise<RefusingProxy>;
```

## `src/browser/render.ts`

Purpose: the page renderer of the headless browser. The function `renderHtmlPage` draws one HTML page in a new headless browser. The function returns the bytes of the requested format. The browser runs with a new profile, the forced flags and the refusing proxy. The sandbox of the browser stays on.

```ts
export function capturePage(cdp: CdpConnection, req: HtmlPageRequest, deadline: number, context?: () => string): Promise<HtmlPageResult>;
export function renderHtmlPage(req: HtmlPageRequest, deps?: Partial<RenderDeps>): Promise<HtmlPageResult>;
```

A failed launch can throw or emit an error without a process ID.
In both cases, the renderer closes the proxy and removes the profile without a browser process sweep.

The constant `PAGE_URL` holds the address of the loaded page. The client answers that address from memory.

## `src/browser/backend-png.ts`

Purpose: the html to PNG backend. The backend parses the options `width`, `height`, `scale` and `selector`. Then it takes a screenshot of the page in the headless browser. With the option `selector`, the screenshot shows the box of the first element that matches.

```ts
export async function render(request: WorkerJob["request"]): Promise<BackendOutput>;
```

## `src/browser/backend-pdf.ts`

Purpose: the html to PDF backend. The backend calls `Page.printToPDF` in the headless browser. The backend takes no options.

```ts
export async function render(request: WorkerJob["request"]): Promise<BackendOutput>;
```

## `src/browser/index.ts`

Purpose: the public entry of the `./browser` subpath. It re-exports the class `CdpConnection`, the function `forcedBrowserFlags`, the function `startRefusingProxy`, the function `renderHtmlPage` and their types.

## `src/mesh/viewer.ts`

`viewerPageHtml` embeds the GLB and the WebGL 2 viewer script in the HTML page.
The import map and preload links pin the fourJS Math modules.
The HTML backend enables the controls. Image and 3D PDF renders hide them.

## `src/mesh/pinned-fourjs.ts`

`pinnedFourJS` checks each local module against its SHA-256 hash.
The browser interceptor serves the checked bytes for the matching URL.

## `src/mesh/cad-document.ts`

Purpose: the reader of a CAD document. The reader checks the JSON value against the node types and gives the JSON path of a bad value with `E_INPUT`. The reader counts the nodes and estimates the facets of each primitive before any solid operation. A count over a limit rejects with `E_LIMIT`. The reader accepts a 2D profile only as the child of `extrude` or `revolve`.

```ts
export function parseCadDocument(text: string, limits: CadLimits): CheckedCadDocument;
export function checkCadDocument(value: unknown, limits: CadLimits): CheckedCadDocument;
export function sphereFacets(segments: number): number;
```

## `src/mesh/cad-build.ts`

Purpose: the solid operations of a checked document through manifold-3d. The WASM module loads once for each process. Each primitive becomes an original solid with its colour. Each run of output triangles keeps the colour of the primitive that made the run. The build frees every WASM object in a `finally` block. A result over the facet limit rejects with `E_LIMIT`. `drawCad` gives the closed contours of the outline of the solid, or of the section at a height. `measureCad` gives the measures of the solid and the thin and narrow sections of the wall check and the gap check.

```ts
export function loadManifold(): Promise<ManifoldModule & {
  Mesh: MeshCtor;
}>;
export function buildCad(document: CadDocument, maxFacets: number): Promise<CadBuildResult>;
export function drawCad(document: CadDocument, maxFacets: number, z?: number): Promise<CadDrawing>;
export function measureCad(document: CadDocument, maxFacets: number, minWall: number, minGap: number): Promise<CadMeasures>;
```

## `src/mesh/cad-builder.ts`

Purpose: the builder functions. Each function returns a plain node object with only the keys that the caller gives. `cadDocument` wraps the model in a document. The `./mesh` subpath exports the module as `cad`.

## `src/mesh/stl.ts`

Purpose: the binary STL writer: an 80-byte header, a 32-bit facet count, and 50 bytes for each facet, little-endian. The facet normal comes from the vertex order. STL holds no colour and no name.

```ts
export function writeStl(meshes: CadMesh[]): Uint8Array;
export function stlByteLength(meshes: CadMesh[]): number;
```

## `src/mesh/threemf.ts`

Purpose: the 3MF writer. The output is a ZIP archive with three parts: `[Content_Types].xml`, `_rels/.rels` and `3D/3dmodel.model`. Each part is stored without compression, with a fixed date. The unit is millimeter. Each mesh is one object with its name. The colours are one `basematerials` group.

```ts
export function write3mf(meshes: CadMesh[]): Uint8Array;
export function threemfByteLength(meshes: CadMesh[]): number;
```

## `src/mesh/dxf.ts`

Purpose: the DXF writer. The output is ASCII DXF of release R12 (`AC1009`). Each contour is one closed `POLYLINE` on layer `0`. The lines end with CR LF.

```ts
export function writeDxf(contours: number[][][]): Uint8Array;
export function dxfByteLength(contours: number[][][]): number;
```

## `src/mesh/backend-glb.ts`

Purpose: the backend of `step`, `iges`, `brep` and `cad` to `glb`. `readCadRequest` reads and checks the CAD document of a request; the glb and dxf backends share it. `readMeshes` reads the meshes of a mesh render: a CAD document through the reader and the build, a STEP, IGES or BREP file through occt-import-js. The html and png backends also call `readMeshes` through this render. An output over `maxMemoryMb` rejects with `E_LIMIT`.

```ts
export function readCadRequest(request: WorkerJob["request"]): CadDocument;
export function readMeshes(request: WorkerJob["request"], deps?: Partial<GlbDeps>, warnings?: string[]): Promise<CadMesh[]>;
export function render(request: WorkerJob["request"], deps?: Partial<GlbDeps>): Promise<BackendOutput>;
```

## `src/mesh/backend-stl.ts`

Purpose: the backend of `cad` to `stl`. A model with a colour gives a warning, because STL holds no colour. An output over `maxMemoryMb` rejects with `E_LIMIT`.

## `src/mesh/backend-3mf.ts`

Purpose: the backend of `cad` to `3mf`. The package keeps the colours and the names. An output over `maxMemoryMb` rejects with `E_LIMIT` before the writer starts.

## `src/mesh/backend-dxf.ts`

Purpose: the backend of `cad`, `step`, `iges` and `brep` to `dxf`. With no option, the drawing is the outline of the solid. The option `z` gives the section at that height. A STEP, IGES or BREP mesh is read as a closed solid; a mesh that is not one rejects with `E_INPUT`. A model with a colour gives a warning. A drawing with no contour rejects with `E_INPUT`. An output over `maxMemoryMb` rejects with `E_LIMIT` before the writer starts.

## `src/mesh/dfm.ts`

Purpose: the report of the design for manufacture. `supportArea` gives the area of the faces that need support for a print along +Z. A face on the lowest plane stands on the bed. `writeDfmReport` writes the measures and the three checks as GitHub Flavored Markdown.

```ts
export function supportArea(positions: Float32Array, triangles: Uint32Array, minZ: number, overhang: number): number;
export function writeDfmReport(measures: CadMeasures, options: DfmOptions): Uint8Array;
```

## `src/mesh/backend-dfm.ts`

Purpose: the backend of `cad` to `md`. The options are `overhang` (degrees, larger than 0 and smaller than 90) `minWall` (millimetres, larger than 0) and `minGap` (millimetres, larger than 0). Any other option rejects with `E_INPUT`. A failed check does not reject the render.

## `src/types.ts`

Purpose: the public types. It exports `INPUT_TYPES`, `OUTPUT_FORMATS`, `BINARY_INPUT_TYPES`, `RenderRequest`, `RenderResult`, `RenderAsset`, `Capability`, `CapabilityRoute` and `RenderOptions`.

## Website

[`scripts/generate-site.mjs`](../../scripts/generate-site.mjs) collects the README example, package metadata and public exports.
[`writeSite`](../../scripts/site.mjs) writes the landing page and the searchable API reference.
See [how the generator builds the reference](DATAFLOW.md#website-build) and [how to test the pages](../README.md#website).

## Verification

Run `bun run docs:map` to generate the dependency graph in `docs/architecture/dependency-graph.json`. Run `bun run docs:check` to verify the claims.

| Claim | Value | Source |
|---|---|---|
| totalSourceFiles | generated | dependency-graph.json |
| totalFunctions | generated | dependency-graph.json |
| totalInterfaces | generated | dependency-graph.json |

import { loadConfig, MAX_BATCH_REQUESTS, type ConfigDeps, type SciengConfig } from "./config.ts";
import { isRenderError, RenderError, copyError } from "./errors.ts";
import { checkOptions } from "./options.ts";
import { PAIRS, findPair } from "./pairs.ts";
import { isBasicFormat, isNativeSource } from "./interchange/basic-routes.ts";
import type { BackendEntry, Registry } from "./registry.ts";
import {
  MAX_WARNING_CODE_POINTS,
  cappedDiagnostics,
  cappedWarnings,
  errorDiagnostic,
  isSourceFault,
  returnedDiagnostic,
  returnedError,
  returnedText,
  warningDiagnostic,
  type Diagnostic,
} from "./diagnostics.ts";
import type { BackendSettings, BackendOutput, WorkerInputType } from "./worker/protocol.ts";
import { BINARY_INPUT_TYPES, INPUT_TYPES, OUTPUT_FORMATS, type Capability, type CheckRequest, type CheckResult, type InputType, type OutputFormat, type RenderOptions, type RenderRequest, type RenderResult, type RenderSettled } from "./types.ts";

type BatchModule = typeof import("./batch.ts");
type CheckStagesModule = typeof import("./check/stages.ts");
type LimitsModule = typeof import("./limits.ts");
type RegistryModule = typeof import("./registry.ts");
type WorkerPoolModule = typeof import("./worker/pool.ts");
type WorkerRunModule = typeof import("./worker/run.ts");

let batchMod: BatchModule | undefined;
let checkStagesMod: CheckStagesModule | undefined;
let limitsMod: LimitsModule | undefined;
let registryMod: RegistryModule | undefined;
let workerPoolMod: WorkerPoolModule | undefined;
let workerRunMod: WorkerRunModule | undefined;

async function getBatch(): Promise<BatchModule> {
  return (batchMod ??= await import("./batch.ts"));
}

async function getCheckStages(): Promise<CheckStagesModule> {
  return (checkStagesMod ??= await import("./check/stages.ts"));
}

async function getLimits(): Promise<LimitsModule> {
  return (limitsMod ??= await import("./limits.ts"));
}

async function getRegistry(): Promise<RegistryModule> {
  return (registryMod ??= await import("./registry.ts"));
}

async function getWorkerPool(): Promise<WorkerPoolModule> {
  return (workerPoolMod ??= await import("./worker/pool.ts"));
}

async function getWorkerRun(): Promise<WorkerRunModule> {
  return (workerRunMod ??= await import("./worker/run.ts"));
}

function registryKey(type: string, format: string): string {
  return `${type}:${format}`;
}

/** The MIME type of each output format. */
const MIME: Record<OutputFormat, string> = {
  svg: "image/svg+xml",
  png: "image/png",
  webp: "image/webp",
  jpeg: "image/jpeg",
  pdf: "application/pdf",
  html: "text/html; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  mdz: "application/vnd.mdz-container+zip",
  glb: "model/gltf-binary",
  stl: "model/stl",
  "3mf": "model/3mf",
  usda: "model/vnd.usda",
  usdz: "model/vnd.usdz+zip",
  u3d: "model/u3d",
  pdf3d: "application/pdf",
  prc: "model/prc",
  dxf: "image/vnd.dxf",
  json: "application/json",
  mathml: "application/mathml+xml",
  lean: "text/plain; charset=utf-8",
  yaml: "application/yaml",
  scng: "application/vnd.scieng.model",
  model: "application/vnd.scieng.model+json",
};

const INPUT_TYPE_SET: ReadonlySet<string> = new Set(INPUT_TYPES);
const OUTPUT_FORMAT_SET: ReadonlySet<string> = new Set(OUTPUT_FORMATS);
const BINARY_INPUT_TYPE_SET: ReadonlySet<string> = new Set(BINARY_INPUT_TYPES);

/** The byte order mark of a UTF-8 text. A text editor on Windows can write it at the start of a file. */
const BYTE_ORDER_MARK = "\uFEFF";

/**
 * Removes one byte order mark from the start of a text source. A second mark, and a mark that is not first, stay in the
 * source. This is the one place that decodes a source: each text input type reads the source after this call.
 */
export function stripByteOrderMark(source: string): string {
  return source.startsWith(BYTE_ORDER_MARK) ? source.slice(BYTE_ORDER_MARK.length) : source;
}

/**
 * Renders one request. The registry and the config dependencies are parameters so that tests
 * inject them. The public `render` passes the built-in registry.
 */
export async function renderWithRegistry(
  request: RenderRequest,
  options: Partial<SciengConfig>,
  registry: Registry,
  configDeps?: Partial<ConfigDeps>,
): Promise<RenderResult> {
  try {
    return await renderChecked(readRequest(request), options, registry, configDeps);
  } catch (err) {
    throw apiError(err, "the render failed");
  }
}

/**
 * The error of a failed call as the API returns it. A RenderError keeps its code, and any other thrown value maps to
 * E_INTERNAL with `what` and its text. The message then goes through `returnedError`.
 */
function apiError(err: unknown, what: string): RenderError {
  return returnedError(isRenderError(err) ? err : new RenderError("E_INTERNAL", `${what}: ${messageOf(err)}`));
}

/**
 * Renders a list of requests. The result has one settled item for each request, in the order of the requests. Each
 * request is one call of `renderWithRegistry` with the same configuration, so it keeps its own worker and its own
 * limits, and one failure does not stop the others. Not more than `batchConcurrency` renders run at one time.
 *
 * The call rejects in three cases only: a value that is not an array or cannot be read (E_INPUT), a bad configuration
 * (E_CONFIG), and more requests than `maxBatchRequests` (E_LIMIT). The list is copied before the first wait, so a
 * later change of the array does not change the batch. A list over MAX_BATCH_REQUESTS is not copied: it is over each
 * limit that the configuration can hold.
 */
export async function renderAllWithRegistry(
  requests: readonly RenderRequest[],
  options: Partial<SciengConfig>,
  registry: Registry,
  configDeps?: Partial<ConfigDeps>,
): Promise<RenderSettled[]> {
  try {
    if (!Array.isArray(requests)) throw new RenderError("E_INPUT", "the requests must be an array of render requests");
    let count: number;
    let list: unknown[];
    try {
      count = requests.length;
      list = count > MAX_BATCH_REQUESTS ? [] : Array.from({ length: count }, (_, i) => requests[i] as unknown);
    } catch (err) {
      throw new RenderError("E_INPUT", `cannot read the requests: ${messageOf(err)}`);
    }
    const cfg = await loadConfig(options, configDeps);
    if (count > cfg.maxBatchRequests) {
      throw new RenderError("E_LIMIT", `the call has ${count} requests; the limit maxBatchRequests is ${cfg.maxBatchRequests}`, { limit: "maxBatchRequests" });
    }
    const { runBounded } = batchMod ?? (await getBatch());
    return await runBounded(list, cfg.batchConcurrency, async (request): Promise<RenderSettled> => {
      try {
        return { ok: true, result: await renderCheckedWithConfig(readRequest(request), cfg, registry) };
      } catch (err) {
        return { ok: false, error: apiError(err, "the render failed") };
      }
    });
  } catch (err) {
    throw apiError(err, "the batch failed");
  }
}

/**
 * Reads the request once, before any other step. A request that is not an object, a field that cannot be read,
 * options that are not a plain object, and options that cannot pass to a worker reject with E_INPUT. The rest of the
 * render uses this copy only, so a getter of the caller runs once and cannot change a value after its check.
 */
export function readRequest(req: unknown): RenderRequest {
  if (typeof req !== "object" || req === null || Array.isArray(req)) {
    throw new RenderError("E_INPUT", "the request must be an object with type, format and source");
  }
  let copy: RenderRequest;
  try {
    const { type, format, source, options } = req as RenderRequest;
    copy = { type, format, source, options };
  } catch (err) {
    throw new RenderError("E_INPUT", `cannot read the request: ${messageOf(err)}`);
  }
  const opts: unknown = copy.options;
  if (opts !== undefined) {
    const proto: unknown = typeof opts === "object" && opts !== null ? Object.getPrototypeOf(opts) : undefined;
    if (proto !== Object.prototype && proto !== null) {
      throw new RenderError("E_INPUT", "the request options must be a plain object");
    }
    try {
      copy.options = structuredClone(opts) as RenderOptions;
    } catch (err) {
      throw new RenderError("E_INPUT", `the request options cannot pass to the render worker: ${messageOf(err)}`);
    }
  }
  return copy;
}

/** The message of a thrown value. A value that is not an Error gives its text. */
function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Names the kind of a source for the check of the input type. Only a string is text and only a
 * Uint8Array is bytes. Each other value gets a name that the E_INPUT message can show.
 */
function sourceKind(source: unknown): string {
  if (typeof source === "string") {
    return "text";
  }
  if (source instanceof Uint8Array) {
    return "bytes";
  }
  if (source === null) {
    return "null";
  }
  return typeof source === "object" ? "an object" : typeof source;
}

/** Rejects with E_INPUT a type that is not an input type of the design. */
function checkInputType(type: unknown): asserts type is InputType {
  if (!INPUT_TYPE_SET.has(type as string)) {
    throw new RenderError("E_INPUT", `unknown input type: ${String(type)}`);
  }
}

/**
 * The source as it goes to a worker. The structured clone of a Uint8Array copies all of the buffer under the view, and a
 * view on a SharedArrayBuffer stays shared with the caller. So a byte source becomes a new Uint8Array with a copy of its
 * bytes when its buffer is not an ArrayBuffer or is larger than the view. A view at an offset is shorter than its buffer.
 * A text source, and a view that covers all of its ArrayBuffer, do not change. The caller checks the size first.
 */
export function ownSource(source: string | Uint8Array): string | Uint8Array {
  if (typeof source === "string") return source;
  const whole = source.buffer instanceof ArrayBuffer && source.buffer.byteLength === source.byteLength;
  return whole ? source : new Uint8Array(source);
}

/**
 * Checks the kind of a source against its input type, removes one byte order mark from a text source and measures
 * the source. A source of the wrong kind rejects with E_INPUT. The caller compares the size with `maxSourceBytes`.
 */
function readSource(type: InputType, raw: unknown): { source: string | Uint8Array; sourceBytes: number } {
  const isBinary = BINARY_INPUT_TYPE_SET.has(type);
  const kind = sourceKind(raw);
  if (isBinary && kind !== "bytes") {
    throw new RenderError("E_INPUT", `${type} takes bytes, not ${kind}`);
  }
  if (!isBinary && kind !== "text" && !(type === "dxf" && kind === "bytes")) {
    throw new RenderError("E_INPUT", `${type} takes text, not ${kind}`);
  }
  const source = typeof raw === "string" ? stripByteOrderMark(raw) : (raw as Uint8Array);
  const sourceBytes = typeof source === "string" ? Buffer.byteLength(source, "utf8") : source.byteLength;
  return { source, sourceBytes };
}

/** The E_LIMIT error of a source that is larger than `maxSourceBytes`. */
function sourceSizeError(sourceBytes: number, maxSourceBytes: number): RenderError {
  return new RenderError("E_LIMIT", `source is ${sourceBytes} bytes; the limit is ${maxSourceBytes}`, { limit: "maxSourceBytes" });
}

/** The values of the configuration that go to a worker. */
function backendSettings(cfg: SciengConfig): BackendSettings {
  return {
    maxMemoryMb: cfg.maxMemoryMb,
    rasterFont: cfg.rasterFont,
    assetsUrl: cfg.assetsUrl,
    browser: cfg.browser,
    timeoutMs: cfg.timeoutMs,
    allowNetwork: cfg.allowNetwork,
    imageTimeoutMs: cfg.imageTimeoutMs,
    profileRemoveMs: cfg.profileRemoveMs,
    maxCadNodes: cfg.maxCadNodes,
    maxCadFacets: cfg.maxCadFacets,
    maxChemChars: cfg.maxChemChars,
    maxMathChars: cfg.maxMathChars,
    maxDrawingFacets: cfg.maxDrawingFacets,
    maxImageBytes: cfg.maxImageBytes,
    cacheDir: cfg.cacheDir,
    texBundleUrl: cfg.texBundleUrl,
  };
}

/** The warnings of a render as diagnostics: one `W_STAGE` diagnostic for each text, in the same order. */
export function warningDiagnostics(warnings: readonly string[]): Diagnostic[] {
  return warnings.map(warningDiagnostic);
}

/**
 * Checks one source and returns its diagnostics. The call reads the request and the configuration as a render does,
 * and applies `maxSourceBytes`. The reader of the stage runs in a worker with the time limit and the memory limit of
 * a render. A fault of the source is a diagnostic. A bad request, a bad configuration and a defect of the engine
 * reject with a RenderError. The config dependencies and the module of the worker are parameters so that tests
 * inject them. The public `check` passes neither.
 */
export async function checkWithDeps(
  request: CheckRequest,
  options: Partial<SciengConfig>,
  configDeps?: Partial<ConfigDeps>,
  moduleUrl?: string,
): Promise<CheckResult> {
  try {
    const found = await checkRead(readCheckRequest(request), options, configDeps, moduleUrl);
    return { diagnostics: cappedDiagnostics(found).map(returnedDiagnostic) };
  } catch (err) {
    throw apiError(err, "the check failed");
  }
}

/** Reads the type and the source of a check request once. A request that is not an object, or a field that cannot be read, rejects with E_INPUT. */
function readCheckRequest(req: unknown): CheckRequest {
  if (typeof req !== "object" || req === null || Array.isArray(req)) {
    throw new RenderError("E_INPUT", "the request must be an object with type and source");
  }
  try {
    const { type, source } = req as CheckRequest;
    return { type, source };
  } catch (err) {
    throw new RenderError("E_INPUT", `cannot read the request: ${messageOf(err)}`);
  }
}

/** The diagnostics of a check as the stage gives them, before the cap and the escapes of the API boundary. */
async function checkRead(
  req: CheckRequest,
  options: Partial<SciengConfig>,
  configDeps: Partial<ConfigDeps> | undefined,
  moduleUrl: string | undefined,
): Promise<Diagnostic[]> {
  const cfg = await loadConfig(options, configDeps);
  checkInputType(req.type);
  const { source, sourceBytes } = readSource(req.type, req.source);
  if (sourceBytes > cfg.maxSourceBytes) return [errorDiagnostic(sourceSizeError(sourceBytes, cfg.maxSourceBytes))];
  const { CHECKED_TYPES, noCheck } = checkStagesMod ?? (await getCheckStages());
  // A type with no check needs no worker: the answer does not read the source.
  if (!(CHECKED_TYPES as readonly string[]).includes(req.type)) return [noCheck(req.type)];
  const resolvedUrl = moduleUrl ?? (registryMod ?? (await getRegistry())).CHECK_MODULE_URL;
  const { runInWorker } = workerRunMod ?? (await getWorkerRun());
  try {
    const out = await runInWorker(
      {
        moduleUrl: resolvedUrl,
        backend: "check",
        call: "check",
        request: { type: req.type, format: "svg", source: ownSource(source), options: {}, settings: backendSettings(cfg) },
      },
      { timeoutMs: cfg.timeoutMs, maxMemoryMb: cfg.maxMemoryMb },
    );
    return out.diagnostics ?? [];
  } catch (err) {
    if (!isRenderError(err) || !isSourceFault(err)) throw err;
    const message = err.code === "E_TIMEOUT" ? `check did not finish within ${cfg.timeoutMs} ms` : err.message;
    return [errorDiagnostic(copyError(err, message, { line: err.line, column: err.column }))];
  }
}

// Decode inside a worker. Only its source type and bytes can affect native dispatch.
// Pass no caller options to the decoder. The native pair will validate them.
async function openModel(req: RenderRequest, cfg: SciengConfig) {
  const { type, format, source } = req;
  const toModel = format === "scng" || format === "model";
  if (toModel && Object.keys(req.options ?? {}).length) {
    throw new RenderError("E_INPUT", "model file conversion takes no options");
  }
  if (!(source instanceof Uint8Array) && !(type === "model" && typeof source === "string")) {
    throw new RenderError("E_INPUT", "expected .scng bytes or .scng.json text or bytes");
  }
  const size = typeof source === "string" ? Buffer.byteLength(source) : source.byteLength;
  const { LIMITS } = limitsMod ?? (await getLimits());
  if (size > LIMITS.maxModelBytes.default) {
    throw new RenderError("E_LIMIT", "model file exceeds 64 MiB", { limit: "maxModelBytes" });
  }
  const [{ SOURCE_MODULE_URL }, { runInWorker }] = await Promise.all([
    registryMod ? Promise.resolve(registryMod) : getRegistry(),
    workerRunMod ? Promise.resolve(workerRunMod) : getWorkerRun(),
  ]);
  return runInWorker({
    moduleUrl: SOURCE_MODULE_URL,
    backend: "model/file",
    request: { type, format, options: {}, source: ownSource(source), settings: backendSettings(cfg) },
  }, { timeoutMs: cfg.timeoutMs, maxMemoryMb: cfg.maxMemoryMb, model: {} });
}

async function renderChecked(
  req: RenderRequest,
  options: Partial<SciengConfig>,
  registry: Registry,
  configDeps?: Partial<ConfigDeps>,
): Promise<RenderResult> {
  const cfg = await loadConfig(options, configDeps);
  return renderCheckedWithConfig(req, cfg, registry);
}

async function renderCheckedWithConfig(
  req: RenderRequest,
  cfg: SciengConfig,
  registry: Registry,
): Promise<RenderResult> {
  const started = performance.now();
  const prior: string[] = [];
  if (!OUTPUT_FORMAT_SET.has(req.format)) {
    throw new RenderError("E_INPUT", `unknown output format: ${String(req.format)}`);
  }
  const fromModel = req.type === "scng" || req.type === "model";
  if (fromModel) {
    const file = await openModel(req, cfg);
    prior.push(...(file.warnings ?? []));
    if (req.format === "scng" || req.format === "model") {
      return renderResult(file, req.format, "model/file");
    }
    if (!file.restored) throw new RenderError("E_INTERNAL", "model reader did not return a source");
    const { type, binary, via } = file.restored;
    const reader = type === "md" ? "markdown" : type;
    const raw = binary ? file.bytes : new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(file.bytes);
    if (isNativeSource(reader) && (via === "native" || via === "markdown")) {
      req.type = reader;
      req.source = raw;
    } else {
      if (!isBasicFormat(req.format)) throw new RenderError("E_UNSUPPORTED", `${type} to ${req.format} is not a supported pair`);
      if (Object.keys(req.options ?? {}).length) throw new RenderError("E_INPUT", "a basic model view takes no options");
      if (file.bytes.length > cfg.maxSourceBytes) throw sourceSizeError(file.bytes.length, cfg.maxSourceBytes);
      const source = via !== "source" && typeof raw === "string" ? stripByteOrderMark(raw) : raw;
      // The TeX service belongs to the parent, including when the SVG goes inside a page.
      const tex = type === "tikz" && via === "svg" ? registry["tikz:svg"] : undefined;
      const { BASIC_MODULE_URL } = registryMod ?? (await getRegistry());
      const entry = { ...tex, backend: "model/" + via, moduleUrl: BASIC_MODULE_URL };
      const drawing = via === "png" || via === "svg" ? via : undefined;
      return dispatch({ type, format: req.format, drawing }, source, entry, cfg, started, prior);
    }
  }
  checkInputType(req.type);
  const pair = findPair(req.type, req.format);
  if (pair === undefined) {
    throw new RenderError("E_UNSUPPORTED", `${req.type} to ${req.format} is not a supported pair`);
  }
  checkOptions(req.type, req.format, req.options ?? {});

  const read = readSource(req.type, req.source);
  if (read.sourceBytes > cfg.maxSourceBytes) throw sourceSizeError(read.sourceBytes, cfg.maxSourceBytes);
  const source = ownSource(read.source);

  const entry = registry[registryKey(req.type, req.format)];
  if (entry === undefined) {
    throw new RenderError("E_UNSUPPORTED", `no ${req.type} to ${req.format} backend is built in this release`);
  }
  if (pair.stage === "browser" && cfg.browser === undefined) {
    throw new RenderError("E_STAGE_MISSING", "the browser stage needs SCIENG_BROWSER or the browser configuration key");
  }

  return dispatch(req, source, entry, cfg, started, prior, fromModel);
}

async function dispatch(
  req: { type: WorkerInputType; format: OutputFormat; options?: RenderOptions; drawing?: "png" | "svg" },
  source: string | Uint8Array,
  entry: BackendEntry,
  cfg: SciengConfig,
  started: number,
  prior: string[],
  fromModel = false,
): Promise<RenderResult> {
  const settings = backendSettings(cfg);
  if (entry.preload) {
    settings.timeoutMs = Math.floor(cfg.timeoutMs - (performance.now() - started));
    if (settings.timeoutMs <= 0) throw new RenderError("E_TIMEOUT", "time limit before preload");
  }
  // A failed preload does not fail the render here. The worker gets the error and reports it at the step where it
  // loads the core bundle, so the error codes and their order stay the same as without a preload, and the worker does
  // not download the bundle again. The time of the preload counts against timeoutMs.
  if (entry.preload !== undefined) {
    try {
      const preloaded = await entry.preload(settings, source);
      if (preloaded !== undefined) settings.texCore = preloaded;
    } catch (e) {
      if (isRenderError(e)) settings.texCoreError = { code: e.code, message: e.message, ...(e.limit === undefined ? {} : { limit: e.limit }) };
    }
  }
  const remainingMs = Math.floor(cfg.timeoutMs - (performance.now() - started));
  if (remainingMs <= 0) throw new RenderError("E_TIMEOUT", `render did not finish within ${cfg.timeoutMs} ms`);

  settings.timeoutMs = remainingMs;
  // The service of the parent gives the worker the extra bundles of its source. It ends with the render, whatever the result.
  const service = await entry.serve?.(settings);
  if (service !== undefined) settings.texBundles = service.port;
  const job = {
    moduleUrl: entry.moduleUrl,
    backend: entry.backend,
    ...(service === undefined ? {} : { ports: [service.port] }),
    request: {
      type: req.type,
      ...(fromModel && { fromModel }),
      ...(req.drawing && { drawing: req.drawing }),
      format: req.format,
      source,
      options: (req.options ?? {}) as RenderOptions,
      settings,
    },
  };
  const limits = { timeoutMs: remainingMs, maxMemoryMb: cfg.maxMemoryMb };
  let out: BackendOutput;
  try {
    const mayPool =
      service === undefined &&
      entry.preload === undefined &&
      !fromModel &&
      req.format !== "scng" &&
      req.format !== "model";
    const pool = mayPool ? (workerPoolMod ?? (await getWorkerPool())) : undefined;
    if (pool !== undefined && pool.canPoolBackend(entry.backend, entry.moduleUrl, req.options)) {
      out = await pool.runInPooledWorker(job, limits);
    } else {
      const { runInWorker } = workerRunMod ?? (await getWorkerRun());
      out = await runInWorker(
        job,
        { ...limits, ...(req.format === "scng" && { model: {} }) },
      );
    }
  } finally {
    service?.close();
  }

  if (prior.length) out.warnings = [...prior, ...(out.warnings ?? [])];
  return renderResult(out, req.format, entry.backend);
}

function renderResult(out: BackendOutput, format: OutputFormat, backend: string): RenderResult {
  const warnings = cappedWarnings(out.warnings ?? []).map((text) => returnedText(text, MAX_WARNING_CODE_POINTS));
  return {
    bytes: out.bytes,
    mime: MIME[format],
    backend: out.backend ?? backend,
    warnings,
    diagnostics: warningDiagnostics(warnings),
    ...(out.assets !== undefined && out.assets.length > 0 ? { assets: out.assets } : {}),
  };
}

/** Reports every pair of the design with its stage and its readiness on this machine. */
export async function capabilitiesWithRegistry(
  options: Partial<SciengConfig>,
  registry: Registry,
  configDeps?: Partial<ConfigDeps>,
): Promise<Capability[]> {
  let cfg: SciengConfig;
  try {
    cfg = await loadConfig(options, configDeps);
  } catch (err) {
    throw isRenderError(err) ? returnedError(err) : err;
  }
  return PAIRS.map((pair) => {
    const registered = registry[registryKey(pair.type, pair.format)] !== undefined;
    const cap: Capability = { type: pair.type, format: pair.format, stage: pair.stage, ...readiness(pair.stage, registered, cfg) };
    if (pair.note !== undefined) cap.note = pair.note;
    if (pair.routes !== undefined) {
      cap.routes = pair.routes.map((spec) => ({
        route: spec.route,
        stage: spec.stage,
        ...readiness(spec.stage, registered, cfg),
        ...(spec.diagrams !== undefined ? { diagrams: [...spec.diagrams] } : {}),
        ...(spec.option !== undefined ? { option: { ...spec.option } } : {}),
      }));
    }
    return cap;
  });
}

/** The readiness of one stage of a pair: ready when the registry has its backend and, for the browser stage, a browser is set. */
function readiness(stage: string, registered: boolean, cfg: SciengConfig): { ready: boolean; reason?: string } {
  if (!registered) return { ready: false, reason: "no backend is built in this release" };
  if (stage === "browser" && cfg.browser === undefined) {
    return { ready: false, reason: "no browser path is configured (SCIENG_BROWSER)" };
  }
  return { ready: true };
}

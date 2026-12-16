import { loadConfig, type ConfigDeps, type SciengConfig } from "./config.ts";
import { isRenderError, RenderError } from "./errors.ts";
import { checkOptions } from "./options.ts";
import { PAIRS, findPair } from "./pairs.ts";
import { registryKey, type Registry } from "./registry.ts";
import { runInWorker } from "./worker/run.ts";
import type { BackendSettings } from "./worker/protocol.ts";
import { BINARY_INPUT_TYPES, INPUT_TYPES, OUTPUT_FORMATS, type Capability, type OutputFormat, type RenderOptions, type RenderRequest, type RenderResult } from "./types.ts";

/** The MIME type of each output format. */
const MIME: Record<OutputFormat, string> = {
  svg: "image/svg+xml",
  png: "image/png",
  pdf: "application/pdf",
  html: "text/html; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  glb: "model/gltf-binary",
  stl: "model/stl",
  "3mf": "model/3mf",
  dxf: "image/vnd.dxf",
};

const encoder = new TextEncoder();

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
    if (isRenderError(err)) throw err;
    throw new RenderError("E_INTERNAL", `the render failed: ${messageOf(err)}`);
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

async function renderChecked(
  req: RenderRequest,
  options: Partial<SciengConfig>,
  registry: Registry,
  configDeps?: Partial<ConfigDeps>,
): Promise<RenderResult> {
  const cfg = await loadConfig(options, configDeps);

  if (!(INPUT_TYPES as readonly string[]).includes(req.type)) {
    throw new RenderError("E_INPUT", `unknown input type: ${String(req.type)}`);
  }
  if (!(OUTPUT_FORMATS as readonly string[]).includes(req.format)) {
    throw new RenderError("E_INPUT", `unknown output format: ${String(req.format)}`);
  }
  const pair = findPair(req.type, req.format);
  if (pair === undefined) {
    throw new RenderError("E_UNSUPPORTED", `${req.type} to ${req.format} is not a supported pair`);
  }
  checkOptions(req.type, req.format, req.options ?? {});

  const isBinary = (BINARY_INPUT_TYPES as readonly string[]).includes(req.type);
  const kind = sourceKind(req.source);
  if (isBinary && kind !== "bytes") {
    throw new RenderError("E_INPUT", `${req.type} takes bytes, not ${kind}`);
  }
  if (!isBinary && kind !== "text") {
    throw new RenderError("E_INPUT", `${req.type} takes text, not ${kind}`);
  }

  const source = typeof req.source === "string" ? stripByteOrderMark(req.source) : req.source;
  const sourceBytes = typeof source === "string" ? encoder.encode(source).byteLength : source.byteLength;
  if (sourceBytes > cfg.maxSourceBytes) {
    throw new RenderError("E_LIMIT", `source is ${sourceBytes} bytes; the limit is ${cfg.maxSourceBytes}`);
  }

  const entry = registry[registryKey(req.type, req.format)];
  if (entry === undefined) {
    throw new RenderError("E_UNSUPPORTED", `no ${req.type} to ${req.format} backend is built in this release`);
  }
  if (pair.stage === "browser" && cfg.browser === undefined) {
    throw new RenderError("E_STAGE_MISSING", "the browser stage needs SCIENG_BROWSER or the browser configuration key");
  }

  const settings: BackendSettings = {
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
  // A failed preload does not fail the render here. The worker gets the error and reports it at the step where it
  // loads the core bundle, so the error codes and their order stay the same as without a preload, and the worker does
  // not download the bundle again. The time of the preload counts against timeoutMs.
  const started = performance.now();
  if (entry.preload !== undefined) {
    try {
      const preloaded = await entry.preload(settings, source);
      if (preloaded !== undefined) settings.texCore = preloaded;
    } catch (e) {
      if (isRenderError(e)) settings.texCoreError = { code: e.code, message: e.message };
    }
  }
  const remainingMs = Math.floor(cfg.timeoutMs - (performance.now() - started));
  if (remainingMs <= 0) throw new RenderError("E_TIMEOUT", `render did not finish within ${cfg.timeoutMs} ms`);

  // The service of the parent gives the worker the extra bundles of its source. It ends with the render, whatever the result.
  const service = entry.serve?.(settings);
  if (service !== undefined) settings.texBundles = service.port;
  let out: Awaited<ReturnType<typeof runInWorker>>;
  try {
    out = await runInWorker(
      {
        moduleUrl: entry.moduleUrl,
        backend: entry.backend,
        ...(service === undefined ? {} : { ports: [service.port] }),
        request: {
          type: req.type,
          format: req.format,
          source,
          options: (req.options ?? {}) as RenderOptions,
          settings,
        },
      },
      { timeoutMs: remainingMs, maxMemoryMb: cfg.maxMemoryMb },
    );
  } finally {
    service?.close();
  }

  return {
    bytes: out.bytes,
    mime: MIME[req.format],
    backend: out.backend ?? entry.backend,
    warnings: out.warnings ?? [],
    ...(out.assets !== undefined && out.assets.length > 0 ? { assets: out.assets } : {}),
  };
}

/** Reports every pair of the design with its stage and its readiness on this machine. */
export async function capabilitiesWithRegistry(
  options: Partial<SciengConfig>,
  registry: Registry,
  configDeps?: Partial<ConfigDeps>,
): Promise<Capability[]> {
  const cfg = await loadConfig(options, configDeps);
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

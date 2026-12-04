import { loadConfig, type ConfigDeps, type SciengConfig } from "./config.ts";
import { isRenderError, RenderError } from "./errors.ts";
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

  const isBinary = (BINARY_INPUT_TYPES as readonly string[]).includes(req.type);
  if (isBinary && typeof req.source === "string") {
    throw new RenderError("E_INPUT", `${req.type} takes bytes, not text`);
  }
  if (!isBinary && typeof req.source !== "string") {
    throw new RenderError("E_INPUT", `${req.type} takes text, not bytes`);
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
    maxCadNodes: cfg.maxCadNodes,
    maxCadFacets: cfg.maxCadFacets,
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

  const out = await runInWorker(
    {
      moduleUrl: entry.moduleUrl,
      backend: entry.backend,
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
    const browserReady = pair.stage !== "browser" || cfg.browser !== undefined;
    const ready = registered && browserReady;
    const cap: Capability = { type: pair.type, format: pair.format, stage: pair.stage, ready };
    if (pair.note !== undefined) cap.note = pair.note;
    if (!registered) cap.reason = "no backend is built in this release";
    else if (!browserReady) cap.reason = "no browser path is configured (SCIENG_BROWSER)";
    return cap;
  });
}

import { homedir as osHomedir } from "node:os";
import { readFileSync, statSync } from "node:fs";
import { readFile as fsReadFile } from "node:fs/promises";
import path from "node:path";
import { RenderError } from "./errors.ts";
import { ENGINE_VERSION } from "./version.ts";
import { checkAssetsUrl } from "./assets.ts";
import { inRange } from "./range.ts";
import { MAX_TIMER_MS } from "./timer.ts";

/** The network uses that a render may make. The design lists these three network values only. */
export type NetworkPolicy = "none" | "tex-bundles" | "tex-bundles,images";

/** The resolved configuration. Every field has one default, set in this file only. */
export interface SciengConfig {
  /** Path of Chromium or Chrome. Required by the browser stage only. */
  browser?: string;
  cacheDir: string;
  texBundleUrl: string;
  timeoutMs: number;
  maxSourceBytes: number;
  maxMemoryMb: number;
  allowNetwork: NetworkPolicy;
  /** The folder URL that holds the fonts folder and the resvg WASM file. */
  assetsUrl: string;
  /** Path of a TrueType or OpenType file that the raster stage uses in place of the bundled font. */
  rasterFont?: string;
  /** The time limit of one remote image download, in milliseconds, over all its redirects. */
  imageTimeoutMs: number;
  /**
   * The longest wait to remove the profile folder of one browser, in milliseconds. A browser that was killed can hold a
   * file of its profile for some time, most of all on a loaded machine. The removal is retried inside this window.
   */
  profileRemoveMs: number;
  /** The size limit of the body of one remote image, in bytes. */
  maxImageBytes: number;
  /** The node limit of one CAD document. */
  maxCadNodes: number;
  /** The facet (triangle) limit of one CAD model. */
  maxCadFacets: number;
  /** The cap of the sum of the \ce and \pu argument lengths of one math source, in characters. */
  maxChemChars: number;
  /** The cap of the length of one math source, in characters. */
  maxMathChars: number;
  /** The cap of the triangles of a solid for the pdf drawing. The drawing costs time in step with the triangles. */
  maxDrawingFacets: number;
  /** The limit of the number of requests of one `renderAll` call. */
  maxBatchRequests: number;
  /** The largest number of renders of one `renderAll` call that run at one time. */
  batchConcurrency: number;
}

/** The inputs of the loader. A caller injects them in a test. */
export interface ConfigDeps {
  env: Record<string, string | undefined>;
  platform: string;
  homedir: string;
  readFile: (filePath: string) => Promise<string>;
  engineVersion: string;
}

/** The assets folder of the package, resolved relative to this file. */
export const DEFAULT_ASSETS_URL = new URL("../assets/", import.meta.url).href;

/** The environment variable that sets each configuration key. `configFile` names the JSON configuration file. */
export const ENV = {
  configFile: "SCIENG_CONFIG",
  browser: "SCIENG_BROWSER",
  cacheDir: "SCIENG_CACHE_DIR",
  texBundleUrl: "SCIENG_TEX_BUNDLE_URL",
  timeoutMs: "SCIENG_TIMEOUT_MS",
  maxSourceBytes: "SCIENG_MAX_SOURCE_BYTES",
  maxMemoryMb: "SCIENG_MAX_MEMORY_MB",
  allowNetwork: "SCIENG_ALLOW_NETWORK",
  assetsUrl: "SCIENG_ASSETS_URL",
  rasterFont: "SCIENG_RASTER_FONT",
  imageTimeoutMs: "SCIENG_IMAGE_TIMEOUT_MS",
  profileRemoveMs: "SCIENG_PROFILE_REMOVE_MS",
  maxImageBytes: "SCIENG_MAX_IMAGE_BYTES",
  maxCadNodes: "SCIENG_MAX_CAD_NODES",
  maxCadFacets: "SCIENG_MAX_CAD_FACETS",
  maxChemChars: "SCIENG_MAX_CHEM_CHARS",
  maxMathChars: "SCIENG_MAX_MATH_CHARS",
  maxDrawingFacets: "SCIENG_MAX_DRAWING_FACETS",
  maxBatchRequests: "SCIENG_MAX_BATCH_REQUESTS",
  batchConcurrency: "SCIENG_BATCH_CONCURRENCY",
} as const;

const RELEASE_URL_BASE = "https://github.com/danielsimonjr/sciengjs/releases/download";
const NETWORK_POLICIES: readonly NetworkPolicy[] = ["none", "tex-bundles", "tex-bundles,images"];
const CONFIG_FILE_NAME = "config.json";
const APP_FOLDER = "scieng";

type ConfigKey = keyof SciengConfig;

/**
 * Where one kind of folder lives on each platform: the environment variable on Windows, the folder
 * under the home folder on macOS, and the XDG variable with its fallback under the home folder elsewhere.
 */
interface BaseDirRule {
  readonly windowsVar: string;
  readonly macOs: readonly string[];
  readonly xdgVar: string;
  readonly xdgFallback: string;
}

const BASE_DIRS = {
  config: { windowsVar: "APPDATA", macOs: ["Library", "Application Support"], xdgVar: "XDG_CONFIG_HOME", xdgFallback: ".config" },
  cache: { windowsVar: "LOCALAPPDATA", macOs: ["Library", "Caches"], xdgVar: "XDG_CACHE_HOME", xdgFallback: ".cache" },
} as const satisfies Record<string, BaseDirRule>;

/** The platform folder for the configuration or for the cache. A missing platform variable fails loudly. */
function platformBaseDir(d: ConfigDeps, kind: keyof typeof BASE_DIRS): string {
  const rule: BaseDirRule = BASE_DIRS[kind];
  if (d.platform === "win32") return requireVar(d.env, rule.windowsVar, "Windows");
  if (d.platform === "darwin") return path.posix.join(d.homedir, ...rule.macOs);
  return nonEmpty(d.env[rule.xdgVar]) ?? path.posix.join(d.homedir, rule.xdgFallback);
}

function requireVar(env: Record<string, string | undefined>, name: string, platform: string): string {
  const value = nonEmpty(env[name]);
  if (value === undefined) {
    throw new RenderError("E_CONFIG", `${name} is not set; ${platform} needs it for the default folders`);
  }
  return value;
}

function nonEmpty(value: string | undefined): string | undefined {
  return value === undefined || value === "" ? undefined : value;
}

/**
 * The release URL that holds the TeX bundles of one engine version. The engine uses it as the default of `texBundleUrl`,
 * and the release guard reads it from the built file, so the URL is written once.
 */
export function defaultTexBundleUrl(engineVersion: string): string {
  return `${RELEASE_URL_BASE}/v${engineVersion}/`;
}

/** The default of `profileRemoveMs`, in milliseconds. The browser stage uses it for a caller that gives no value. */
export const DEFAULT_PROFILE_REMOVE_MS = 15000;

/** The defaults that need no platform folder. This file is the only place that holds the defaults. */
function defaults(engineVersion: string): Required<Omit<SciengConfig, "browser" | "cacheDir" | "rasterFont">> {
  return {
    texBundleUrl: defaultTexBundleUrl(engineVersion),
    timeoutMs: 60000,
    maxSourceBytes: 10485760,
    maxMemoryMb: 2048,
    allowNetwork: "tex-bundles",
    assetsUrl: DEFAULT_ASSETS_URL,
    imageTimeoutMs: 15000,
    profileRemoveMs: DEFAULT_PROFILE_REMOVE_MS,
    maxImageBytes: 10485760,
    maxCadNodes: 10000,
    maxCadFacets: 2000000,
    maxChemChars: 1000,
    maxMathChars: 8000,
    maxDrawingFacets: 100000,
    maxBatchRequests: 100,
    batchConcurrency: 4,
  };
}

function defaultConfigPath(d: ConfigDeps): string {
  const p = d.platform === "win32" ? path.win32 : path.posix;
  return p.join(platformBaseDir(d, "config"), APP_FOLDER, CONFIG_FILE_NAME);
}

/**
 * The smallest heap limit of a render worker, in megabytes. Node ends the whole process when a worker starts with a
 * heap limit of 1 or 2 MB, and rejects cleanly from 3 MB. The floor has a margin over that measure.
 */
export const MIN_MAX_MEMORY_MB = 16;

/** The largest value of `maxBatchRequests`. The batch call copies its list before it reads the configuration, and this value bounds that copy. */
export const MAX_BATCH_REQUESTS = 10000;
/** The largest value of `batchConcurrency`. Each render can hold a worker and a browser. */
export const MAX_BATCH_CONCURRENCY = 64;

type NumberKey = "timeoutMs" | "maxSourceBytes" | "maxMemoryMb" | "imageTimeoutMs" | "profileRemoveMs" | "maxImageBytes" | "maxCadNodes" | "maxCadFacets" | "maxChemChars" | "maxMathChars" | "maxDrawingFacets" | "maxBatchRequests" | "batchConcurrency";

/** The range of each number key. A time limit goes to a timer, so it is not more than MAX_TIMER_MS. */
const NUMBER_RANGES: Record<NumberKey, readonly [number, number]> = {
  timeoutMs: [1, MAX_TIMER_MS],
  imageTimeoutMs: [1, MAX_TIMER_MS],
  profileRemoveMs: [1, MAX_TIMER_MS],
  maxMemoryMb: [MIN_MAX_MEMORY_MB, Number.MAX_SAFE_INTEGER],
  maxSourceBytes: [1, Number.MAX_SAFE_INTEGER],
  maxImageBytes: [1, Number.MAX_SAFE_INTEGER],
  maxCadNodes: [1, Number.MAX_SAFE_INTEGER],
  maxCadFacets: [1, Number.MAX_SAFE_INTEGER],
  maxChemChars: [1, Number.MAX_SAFE_INTEGER],
  maxMathChars: [1, Number.MAX_SAFE_INTEGER],
  maxDrawingFacets: [1, Number.MAX_SAFE_INTEGER],
  maxBatchRequests: [1, MAX_BATCH_REQUESTS],
  batchConcurrency: [1, MAX_BATCH_CONCURRENCY],
};

/** Checks one value against the type of the key. Returns the value, or throws E_CONFIG. */
function checkValue(key: ConfigKey, value: unknown, source: string): SciengConfig[ConfigKey] {
  const fail = (why: string): never => {
    throw new RenderError("E_CONFIG", `${source}: ${key} ${why}`);
  };
  switch (key) {
    case "browser":
    case "cacheDir":
    case "texBundleUrl":
    case "rasterFont":
      if (typeof value !== "string" || value === "") return fail("must be a non-empty string");
      return value;
    case "timeoutMs":
    case "maxSourceBytes":
    case "maxMemoryMb":
    case "imageTimeoutMs":
    case "profileRemoveMs":
    case "maxImageBytes":
    case "maxCadNodes":
    case "maxCadFacets":
    case "maxChemChars":
    case "maxMathChars":
    case "maxDrawingFacets":
    case "maxBatchRequests":
    case "batchConcurrency": {
      const [low, high] = NUMBER_RANGES[key];
      if (!inRange(value, { min: low, max: high, integer: true })) {
        return fail(`must be a whole number from ${low} to ${high}, got ${String(value)}`);
      }
      return value;
    }
    case "allowNetwork":
      if (typeof value !== "string" || !NETWORK_POLICIES.includes(value as NetworkPolicy)) {
        return fail(`must be one of ${NETWORK_POLICIES.join(", ")}`);
      }
      return value as NetworkPolicy;
    case "assetsUrl":
      return checkAssetsUrl(value, `${source}: ${key}`);
  }
}


/** Converts an environment text to a value of the key. Numbers must be whole and positive. */
function fromEnvText(key: ConfigKey, text: string, envName: string): SciengConfig[ConfigKey] {
  if (key in NUMBER_RANGES) {
    if (!/^\d+$/.test(text)) {
      const [low, high] = NUMBER_RANGES[key as keyof typeof NUMBER_RANGES];
      throw new RenderError("E_CONFIG", `${envName}: ${key} must be a whole number from ${low} to ${high}, got "${text}"`);
    }
    return checkValue(key, Number(text), envName);
  }
  return checkValue(key, text, envName);
}

const ENV_KEYS: Record<Exclude<ConfigKey, never>, string> = {
  browser: ENV.browser,
  cacheDir: ENV.cacheDir,
  texBundleUrl: ENV.texBundleUrl,
  timeoutMs: ENV.timeoutMs,
  maxSourceBytes: ENV.maxSourceBytes,
  maxMemoryMb: ENV.maxMemoryMb,
  allowNetwork: ENV.allowNetwork,
  assetsUrl: ENV.assetsUrl,
  rasterFont: ENV.rasterFont,
  imageTimeoutMs: ENV.imageTimeoutMs,
  profileRemoveMs: ENV.profileRemoveMs,
  maxImageBytes: ENV.maxImageBytes,
  maxCadNodes: ENV.maxCadNodes,
  maxCadFacets: ENV.maxCadFacets,
  maxChemChars: ENV.maxChemChars,
  maxMathChars: ENV.maxMathChars,
  maxDrawingFacets: ENV.maxDrawingFacets,
  maxBatchRequests: ENV.maxBatchRequests,
  batchConcurrency: ENV.batchConcurrency,
};

const ENV_KEY_LIST: readonly ConfigKey[] = Object.keys(ENV_KEYS) as ConfigKey[];
const KNOWN_CONFIG_KEYS: ReadonlySet<string> = new Set(ENV_KEY_LIST);
const EMPTY_FILE_CONFIG: Readonly<Partial<Record<ConfigKey, unknown>>> = Object.freeze({});
const DEFAULT_READ_FILE: ConfigDeps["readFile"] = (p) => fsReadFile(p, "utf8");

interface CachedConfigFile {
  readonly path: string;
  readonly mtimeMs: number;
  readonly size: number;
  readonly parsed: Partial<Record<ConfigKey, unknown>>;
}

let cachedConfigFile: CachedConfigFile | undefined;

function parseConfigJson(text: string, filePath: string): Partial<Record<ConfigKey, unknown>> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new RenderError("E_CONFIG", `config file ${filePath} is not valid JSON: ${(err as Error).message}`);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new RenderError("E_CONFIG", `config file ${filePath} must hold a JSON object`);
  }
  for (const key of Object.keys(parsed)) {
    if (!KNOWN_CONFIG_KEYS.has(key)) throw new RenderError("E_CONFIG", `config file ${filePath} has an unknown key: ${key}`);
  }
  return parsed as Partial<Record<ConfigKey, unknown>>;
}

/** Reads the config file. A missing file is fine only at the default path. */
async function readConfigFile(
  filePath: string,
  explicit: boolean,
  d: ConfigDeps,
): Promise<Partial<Record<ConfigKey, unknown>>> {
  if (d.readFile === DEFAULT_READ_FILE) {
    try {
      const st = statSync(filePath);
      if (
        cachedConfigFile !== undefined &&
        cachedConfigFile.path === filePath &&
        cachedConfigFile.mtimeMs === st.mtimeMs &&
        cachedConfigFile.size === st.size
      ) {
        return cachedConfigFile.parsed;
      }
      const parsed = parseConfigJson(readFileSync(filePath, "utf8"), filePath);
      cachedConfigFile = { path: filePath, mtimeMs: st.mtimeMs, size: st.size, parsed };
      return parsed;
    } catch (err) {
      if (err instanceof RenderError) throw err;
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "ENOENT" && !explicit) return EMPTY_FILE_CONFIG;
      throw new RenderError("E_CONFIG", `cannot read config file ${filePath}: ${(err as Error).message}`);
    }
  }
  let text: string;
  try {
    text = await d.readFile(filePath);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT" && !explicit) return EMPTY_FILE_CONFIG;
    throw new RenderError("E_CONFIG", `cannot read config file ${filePath}: ${(err as Error).message}`);
  }
  return parseConfigJson(text, filePath);
}

/**
 * Resolves the configuration. Precedence: call option, then environment, then file, then default.
 * Any unreadable or invalid source rejects with E_CONFIG. The loader never falls back to defaults for the source.
 */
export async function loadConfig(
  options: Partial<SciengConfig> = {},
  deps: Partial<ConfigDeps> = {},
): Promise<SciengConfig> {
  const platform = deps.platform ?? process.platform;
  const d: ConfigDeps = {
    env: deps.env ?? process.env,
    platform,
    homedir: deps.homedir ?? (platform === "win32" ? "" : osHomedir()),
    readFile: deps.readFile ?? DEFAULT_READ_FILE,
    engineVersion: deps.engineVersion ?? ENGINE_VERSION,
  };
  if (typeof options !== "object" || options === null || Array.isArray(options)) {
    throw new RenderError("E_CONFIG", "the configuration must be an object");
  }
  for (const key of Object.keys(options)) {
    if (!(key in ENV_KEYS)) throw new RenderError("E_CONFIG", `call option: unknown key ${key}`);
  }
  const explicitPath = nonEmpty(d.env[ENV.configFile]);
  const filePath = explicitPath ?? defaultConfigPath(d);
  const fromFile = await readConfigFile(filePath, explicitPath !== undefined, d);
  const base = defaults(d.engineVersion);

  const resolved: Partial<Record<ConfigKey, unknown>> = { ...base };
  if (fromFile !== EMPTY_FILE_CONFIG) {
    for (const key of ENV_KEY_LIST) {
      const fileValue = fromFile[key];
      if (fileValue !== undefined) resolved[key] = checkValue(key, fileValue, filePath);
    }
  }
  for (const key of ENV_KEY_LIST) {
    const envName = ENV_KEYS[key];
    const text = nonEmpty(d.env[envName]);
    if (text !== undefined) resolved[key] = fromEnvText(key, text, envName);
  }
  for (const key of Object.keys(options) as ConfigKey[]) {
    const value = options[key];
    if (value !== undefined) resolved[key] = checkValue(key, value, "call option");
  }
  // The cache folder depends on the platform. Resolve it only when no source gave a value.
  if (resolved.cacheDir === undefined) {
    const p = d.platform === "win32" ? path.win32 : path.posix;
    resolved.cacheDir = p.join(platformBaseDir(d, "cache"), APP_FOLDER);
  }
  return resolved as unknown as SciengConfig;
}

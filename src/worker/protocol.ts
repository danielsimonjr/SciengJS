import type { ModelBasicRoute } from "../interchange/basic-routes.ts";
import type { SourceFormat } from "../interchange/files.ts";
import type { ModelLimits } from "../limits.ts";
import type { NetworkPolicy } from "../config.ts";
import type { RenderErrorCode, ErrorLimit } from "../errors.ts";
import type { Diagnostic } from "../diagnostics.ts";
import type { InputType, RenderInputType, OutputFormat, RenderAsset, RenderOptions } from "../types.ts";

/** The configuration values that a backend reads. */
export interface BackendSettings {
  /** The checked limits of a model job, with the array reserve of this worker. */
  model?: ModelLimits;
  /** The memory limit of one render, in megabytes. */
  maxMemoryMb: number;
  /** The path of the raster font that replaces the bundled font, or undefined for the bundled font. */
  rasterFont: string | undefined;
  /** The folder URL of the bundled files: the raster font and the resvg WASM file. */
  assetsUrl: string;
  /** The path of the Chromium or Chrome executable, or undefined when no browser is configured. */
  browser: string | undefined;
  /** The time limit of one render, in milliseconds. A browser backend cleans up inside this limit. */
  timeoutMs: number;
  /** The network rule of the configuration. The html to md stage reads it for remote images. */
  allowNetwork: NetworkPolicy;
  /** The time limit of one remote image download, in milliseconds. */
  imageTimeoutMs: number;
  /** The longest wait to remove the profile folder of one browser, in milliseconds. */
  profileRemoveMs: number;
  /** The node limit of one CAD document. */
  maxCadNodes: number;
  /** The facet limit of one CAD model. */
  maxCadFacets: number;
  /** The cap of the sum of the \ce and \pu argument lengths of one math source, in characters. */
  maxChemChars: number;
  /** The cap of the length of one math source, in characters. */
  maxMathChars: number;
  /** The cap of the triangles of a solid for the pdf drawing. */
  maxDrawingFacets: number;
  /** The size limit of one remote image body, in bytes. */
  maxImageBytes: number;
  /** The cache folder. The tex stage keeps its bundles there. */
  cacheDir: string;
  /** The base URL of the TeX bundles. */
  texBundleUrl: string;
  /** The files of the core TeX bundle, checked and unpacked by the parent process. Only a tex render has them. */
  texCore?: ReadonlyMap<string, Uint8Array>;
  /**
   * The error of a preload of the core TeX bundle that failed in the parent process. The worker reports this error at the
   * step where it loads the core bundle, so it does not download the bundle a second time.
   */
  texCoreError?: { code: RenderErrorCode; limit?: ErrorLimit; message: string };
  /**
   * The port of the bundle service of the parent (`serveBundles`). The worker asks it for the extra TeX bundles of a source,
   * so that the parent loads each bundle once for all workers. Only a tex render has it. The port moves to the worker
   * with the job (`WorkerJob.ports`).
   */
  texBundles?: InstanceType<typeof MessagePort>;
}

/** A public input, or the type of a source inside a checked model file. */
export type WorkerInputType = RenderInputType | SourceFormat;

/** What the worker receives: one render request and the backend module that serves it. */
export interface WorkerJob<T extends WorkerInputType = InputType> {
  moduleUrl: string;
  /** The ports of the request that move to the worker with the job. A port that the worker uses must be in this list. */
  ports?: readonly InstanceType<typeof MessagePort>[];
  /** The job folder of the parent. A browser profile of the job goes in it, so that the parent can reap it. */
  jobDir?: string;
  /** The memory limit of the render, in megabytes. The worker bounds its WebAssembly memory with it. */
  maxMemoryMb?: number;
  backend: string;
  /** The export of the module that the worker calls. A render calls `render`, the default. The call `check` calls `check`. */
  call?: "render" | "check";
  request: {
    type: T;
    /** Only the parent may enable alternate views for a native pair restored from a model. */
    fromModel?: boolean;
    /** The intermediate drawing of a basic output, selected by the model reader. */
    drawing?: "png" | "svg";
    format: OutputFormat;
    source: string | Uint8Array;
    options: RenderOptions;
    settings: BackendSettings;
  };
}

/** The value that a backend module returns from `render`. */
export interface BackendOutput {
  /** Only the model reader returns source metadata. The parent selects the actual writer. */
  restored?: { type: SourceFormat; binary: boolean; via: ModelBasicRoute["via"] };
  bytes: Uint8Array;
  warnings?: string[];
  /** The backend name of this output, when it differs from the registry entry (a route chosen per source). */
  backend?: string;
  /** Extra files of the render, for example the images of an html to md render. */
  assets?: RenderAsset[];
  /** The diagnostics of a check. A render gives none. */
  diagnostics?: Diagnostic[];
}

/** Initial data for a reusable pooled worker. */
export interface PooledWorkerInit {
  /** Distinguishes a pooled worker from a one-shot WorkerJob. */
  readonly pooled: true;
  /** The memory limit of the worker, in megabytes. */
  readonly maxMemoryMb: number;
}

/** The one message that a worker sends back. */
export type WorkerMessage =
  | { ok: true; restored?: BackendOutput["restored"]; bytes: Uint8Array; warnings: string[]; backend?: string; assets?: RenderAsset[]; diagnostics?: Diagnostic[]; wasmBytes?: number }
  | { ok: false; code: string; limit?: ErrorLimit; message: string; line?: number; column?: number };

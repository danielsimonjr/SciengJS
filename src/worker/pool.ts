/**
 * Bounded warm worker pool for pure, stateless, non-browser render backends.
 *
 * Each pooled worker enforces the exact same `timeoutMs`, V8 `resourceLimits.maxOldGenerationSizeMb`,
 * and `WebAssembly.Memory.prototype.grow` limit as a one-shot worker. Any timeout, heap exhaustion,
 * crash, backend error, high WebAssembly memory footprint, or job-count cap terminates and discards
 * the worker so state never leaks across renders. Idle workers are unref'd and expire after a short
 * idle TTL so host processes exit cleanly.
 */
import type { Worker } from "node:worker_threads";
import { RenderError, copyError } from "../errors.ts";
import { checkDelay, startTimer } from "../timer.ts";
import type { RenderOptions } from "../types.ts";
import type { BackendOutput, PooledWorkerInit, WorkerInputType, WorkerJob, WorkerMessage } from "./protocol.ts";
import { DEFAULT_TERMINATE_WAIT_MS, spawnConfiguredWorker, stopWorker, workerEntryUrl } from "./spawn.ts";
import { describeThrown } from "./thrown.ts";

/** Root URL of this package's modules (`src/` or `dist/`). External test stubs are never pooled. */
const PACKAGE_ROOT_URL = new URL("../", import.meta.url).href;

/** Pure, stateless, zero-browser, zero-tempdir backends mapped to their shared stage group. */
const POOLED_BACKEND_GROUP: ReadonlyMap<string, string> = new Map([
  ["math/mathjax", "math"],
  ["math/mathjax+raster/resvg", "math"],
  ["graph/viz", "graph"],
  ["graph/viz+raster/resvg", "graph"],
  ["graph/viz+structure", "graph"],
  ["sysml/graph", "graph"],
  ["sysml/graph+raster/resvg", "graph"],
  ["sysml/structure", "graph"],
  ["bpmn/graph", "graph"],
  ["bpmn/graph+raster/resvg", "graph"],
  ["scxml/graph", "graph"],
  ["scxml/graph+raster/resvg", "graph"],
  ["scxml/structure", "graph"],
  ["cmmn/graph", "graph"],
  ["cmmn/graph+raster/resvg", "graph"],
  ["cmmn/structure", "graph"],
  ["modelica/graph", "graph"],
  ["modelica/graph+raster/resvg", "graph"],
  ["modelica/structure", "graph"],
  ["dmn/graph", "graph"],
  ["dmn/graph+raster/resvg", "graph"],
  ["dmn/structure", "graph"],
  ["dmn/md", "graph"],
  ["dmn/md+mdz", "graph"],
  ["network/graph", "graph"],
  ["network/graph+raster/resvg", "graph"],
  ["network/structure", "graph"],
  ["chem/openchemlib", "chem"],
  ["chem/openchemlib+raster/resvg", "chem"],
  ["chem/structure", "chem"],
  ["plot/svg", "plot"],
  ["plot/svg+raster/resvg", "plot"],
  ["plot/structure", "plot"],
  ["plot/plotly", "plot"],
  ["wavedrom/svg", "wavedrom"],
  ["wavedrom/svg+raster/resvg", "wavedrom"],
  ["wavedrom/vcd", "wavedrom"],
  ["wavedrom/vcd+raster/resvg", "wavedrom"],
  ["wavedrom/vcd+structure", "wavedrom"],
  ["newick/svg", "newick"],
  ["newick/svg+raster/resvg", "newick"],
  ["newick/structure", "newick"],
  ["markdown/document", "document"],
  ["markdown/mdz", "document"],
  ["markdown/notebook", "document"],
  ["markdown/notebook+mdz", "document"],
  ["html/md", "html"],
  ["html/md+mdz", "html"],
  ["mermaid/native+structure", "mermaid"],
  ["geojson/svg", "geojson"],
  ["geojson/svg+raster/resvg", "geojson"],
  ["geojson/structure", "geojson"],
  ["dxf/svg", "dxf"],
  ["dxf/svg+raster/resvg", "dxf"],
  ["dxf/structure", "dxf"],
  ["mesh/stl+glb", "mesh-io"],
  ["mesh/stl+usda", "mesh-io"],
  ["mesh/stl+usdz", "mesh-io"],
  ["mesh/stl+u3d", "mesh-io"],
  ["mesh/stl+prc", "mesh-io"],
  ["mesh/gltf+stl", "mesh-io"],
  ["mesh/gltf+usda", "mesh-io"],
  ["mesh/gltf+usdz", "mesh-io"],
  ["mesh/gltf+u3d", "mesh-io"],
  ["mesh/gltf+prc", "mesh-io"],
  ["mesh/obj+glb", "mesh-io"],
  ["mesh/obj+stl", "mesh-io"],
  ["mesh/obj+usda", "mesh-io"],
  ["mesh/obj+usdz", "mesh-io"],
  ["mesh/obj+u3d", "mesh-io"],
  ["mesh/obj+prc", "mesh-io"],
  ["mesh/ply+glb", "mesh-io"],
  ["mesh/ply+stl", "mesh-io"],
  ["mesh/ply+json", "mesh-io"],
  ["mesh/3mf+glb", "mesh-io"],
  ["mesh/3mf+stl", "mesh-io"],
  ["mesh/3mf+usda", "mesh-io"],
  ["mesh/3mf+usdz", "mesh-io"],
  ["mesh/3mf+u3d", "mesh-io"],
  ["mesh/3mf+prc", "mesh-io"],
  ["mesh/usda+glb", "mesh-io"],
  ["mesh/usda+stl", "mesh-io"],
  ["mesh/usda+usdz", "mesh-io"],
  ["mesh/usda+u3d", "mesh-io"],
  ["mesh/usda+prc", "mesh-io"],
  ["mesh/usdc+glb", "mesh-io"],
  ["mesh/usdc+stl", "mesh-io"],
  ["mesh/usdc+usdz", "mesh-io"],
  ["mesh/usdc+u3d", "mesh-io"],
  ["mesh/usdc+prc", "mesh-io"],
  ["mesh/usdz+glb", "mesh-io"],
  ["mesh/usdz+stl", "mesh-io"],
  ["mesh/usdz+usda", "mesh-io"],
  ["mesh/usdz+u3d", "mesh-io"],
  ["mesh/usdz+prc", "mesh-io"],
  ["mesh/molecule+glb", "mesh-io"],
  ["mesh/molecule+structure", "mesh-io"],
  ["mesh/las+glb", "mesh-io"],
  ["mesh/las+structure", "mesh-io"],
  ["outline/lean", "outline"],
  ["outline/lean+raster/resvg", "outline"],
  ["outline/lean+mdz", "outline"],
  ["outline/yaml", "outline"],
  ["outline/yaml+raster/resvg", "outline"],
  ["outline/yaml+mdz", "outline"],
  ["fits/structure", "data"],
  ["fits/png", "data"],
  ["fits/table+plot/svg", "data"],
  ["fits/table+plot/plotly", "data"],
  ["cdf/structure", "data"],
  ["dicom/structure", "data"],
  ["dicom/png", "data"],
  ["netcdf/svg", "data"],
  ["netcdf/png", "data"],
  ["netcdf/html", "data"],
  ["netcdf/json", "data"],
  ["hdf5/svg", "data"],
  ["hdf5/png", "data"],
  ["hdf5/html", "data"],
  ["hdf5/json", "data"],
  ["netcdf4/svg", "data"],
  ["netcdf4/png", "data"],
  ["netcdf4/html", "data"],
  ["netcdf4/json", "data"],
]);

/** Maximum idle workers kept across all keys. */
const MAX_IDLE_TOTAL = 12;

/** Maximum idle workers kept per `(moduleUrl, maxMemoryMb, assetsUrl)` key. */
const MAX_IDLE_PER_KEY = 4;

/** Idle time after which an unused pooled worker is terminated, in milliseconds. */
const IDLE_TTL_MS = 30_000;

/** Maximum successful renders per worker before graceful recycle. */
const MAX_JOBS_PER_WORKER = 256;

/** Upper bound on retained WebAssembly memory before a pooled worker is recycled, in bytes. */
const MAX_RETAINED_WASM_BYTES = 64 * 1024 * 1024;

interface IdleSlot {
  readonly key: string;
  readonly worker: Worker;
  jobs: number;
  timer?: ReturnType<typeof setTimeout>;
  readonly onIdleExit: () => void;
  readonly onIdleError: () => void;
}

const idleByKey = new Map<string, IdleSlot[]>();
const idleLru: IdleSlot[] = [];

/** Tells whether a built-in backend is eligible for the warm worker pool. Backends that request Chromium are never pooled. */
export function canPoolBackend(backend: string, moduleUrl: string, options?: RenderOptions): boolean {
  if (options?.browser === true) return false;
  return POOLED_BACKEND_GROUP.has(backend) && moduleUrl.startsWith(PACKAGE_ROOT_URL);
}

function poolKey(job: WorkerJob<WorkerInputType>, maxMemoryMb: number): string {
  const group = POOLED_BACKEND_GROUP.get(job.backend) ?? job.moduleUrl;
  return `${group}\0${maxMemoryMb}\0${job.request.settings.assetsUrl}`;
}

function detachIdle(slot: IdleSlot): void {
  if (slot.timer !== undefined) {
    clearTimeout(slot.timer);
    slot.timer = undefined;
  }
  slot.worker.off("exit", slot.onIdleExit);
  slot.worker.off("error", slot.onIdleError);
  const bucket = idleByKey.get(slot.key);
  if (bucket !== undefined) {
    const idx = bucket.indexOf(slot);
    if (idx !== -1) bucket.splice(idx, 1);
    if (bucket.length === 0) idleByKey.delete(slot.key);
  }
  const lruIdx = idleLru.indexOf(slot);
  if (lruIdx !== -1) idleLru.splice(lruIdx, 1);
}

function evictSlot(slot: IdleSlot): void {
  detachIdle(slot);
  slot.worker.terminate().catch(() => undefined);
}

function acquireWorker(key: string, maxMemoryMb: number): { worker: Worker; jobs: number } {
  const bucket = idleByKey.get(key);
  if (bucket !== undefined && bucket.length > 0) {
    const slot = bucket.pop()!;
    detachIdle(slot);
    slot.worker.ref();
    return { worker: slot.worker, jobs: slot.jobs };
  }
  const init: PooledWorkerInit = { pooled: true, maxMemoryMb };
  let worker: Worker;
  try {
    worker = spawnConfiguredWorker(workerEntryUrl(), init, maxMemoryMb);
  } catch (err) {
    throw new RenderError("E_INTERNAL", `cannot start the render worker: ${describeThrown(err)}`);
  }
  return { worker, jobs: 0 };
}

function returnToPool(key: string, worker: Worker, jobs: number): void {
  let bucket = idleByKey.get(key);
  if (bucket !== undefined && bucket.length >= MAX_IDLE_PER_KEY) {
    worker.terminate().catch(() => undefined);
    return;
  }
  while (idleLru.length >= MAX_IDLE_TOTAL) {
    const oldest = idleLru[0];
    if (oldest === undefined) break;
    evictSlot(oldest);
  }
  const slot: IdleSlot = {
    key,
    worker,
    jobs,
    onIdleExit: () => detachIdle(slot),
    onIdleError: () => evictSlot(slot),
  };
  worker.once("exit", slot.onIdleExit);
  worker.once("error", slot.onIdleError);
  worker.unref();
  const timer = startTimer(() => evictSlot(slot), IDLE_TTL_MS);
  timer.unref();
  slot.timer = timer;
  if (bucket === undefined) {
    bucket = [];
    idleByKey.set(key, bucket);
  }
  bucket.push(slot);
  idleLru.push(slot);
}

/**
 * Runs one stateless non-browser render job on a warm pooled worker, enforcing `timeoutMs` and
 * `maxMemoryMb`. Any error, timeout, memory overrun, or high WebAssembly footprint terminates
 * and discards the worker.
 */
export function runInPooledWorker(
  job: WorkerJob<WorkerInputType>,
  limits: { timeoutMs: number; maxMemoryMb: number },
): Promise<BackendOutput> {
  return new Promise<BackendOutput>((resolve, reject) => {
    checkDelay(limits.timeoutMs);
    const key = poolKey(job, limits.maxMemoryMb);
    const { worker, jobs } = acquireWorker(key, limits.maxMemoryMb);
    const wasmRecycleBytes = Math.min(MAX_RETAINED_WASM_BYTES, Math.floor(limits.maxMemoryMb * 1024 * 1024 * 0.25));
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const cleanupListeners = (): void => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      worker.off("message", onMessage);
      worker.off("error", onError);
      worker.off("exit", onExit);
    };

    const discardAndSettle = (action: () => void): void => {
      if (settled) return;
      settled = true;
      cleanupListeners();
      stopWorker(worker, DEFAULT_TERMINATE_WAIT_MS).then(
        () => action(),
        () => action(),
      );
    };

    const onMessage = (raw: unknown): void => {
      if (settled) return;
      settled = true;
      cleanupListeners();
      const msg = raw as WorkerMessage;
      if (msg.ok) {
        const nextJobs = jobs + 1;
        const keep = nextJobs < MAX_JOBS_PER_WORKER && (msg.wasmBytes ?? 0) <= wasmRecycleBytes;
        const result: BackendOutput = {
          bytes: msg.bytes,
          ...(msg.restored && { restored: msg.restored }),
          warnings: msg.warnings,
          backend: msg.backend,
          assets: msg.assets,
          ...(msg.diagnostics === undefined ? {} : { diagnostics: msg.diagnostics }),
        };
        if (keep) {
          returnToPool(key, worker, nextJobs);
          // Let the worker message callback unwind before the caller can immediately
          // reuse this worker. Bun 1.4.4 can otherwise stall delivery of the next reply.
          if (process.versions.bun !== undefined) setImmediate(() => resolve(result));
          else resolve(result);
        } else {
          stopWorker(worker, DEFAULT_TERMINATE_WAIT_MS).then(
            () => resolve(result),
            () => resolve(result),
          );
        }
      } else {
        const code = msg.code as RenderError["code"];
        const error = copyError({ code, limit: msg.limit }, msg.message, { line: msg.line, column: msg.column });
        stopWorker(worker, DEFAULT_TERMINATE_WAIT_MS).then(
          () => reject(error),
          () => reject(error),
        );
      }
    };

    const onError = (err: unknown): void => {
      discardAndSettle(() => {
        if ((err as { code?: unknown } | null)?.code === "ERR_WORKER_OUT_OF_MEMORY") {
          reject(new RenderError("E_LIMIT", `render exceeded the heap limit of ${limits.maxMemoryMb} MB`, { limit: "maxMemoryMb" }));
        } else {
          reject(new RenderError("E_INTERNAL", `render worker failed: ${describeThrown(err)}`));
        }
      });
    };

    const onExit = (code: number): void => {
      discardAndSettle(() => {
        reject(new RenderError("E_INTERNAL", `render worker exited with code ${code} before it returned`));
      });
    };

    timer = startTimer(() => {
      discardAndSettle(() => {
        reject(new RenderError("E_TIMEOUT", `render did not finish within ${limits.timeoutMs} ms`));
      });
    }, limits.timeoutMs);

    worker.on("message", onMessage);
    worker.once("error", onError);
    worker.once("exit", onExit);
    try {
      worker.postMessage(job);
    } catch (err) {
      discardAndSettle(() => {
        reject(new RenderError("E_INTERNAL", `cannot send render job to worker: ${describeThrown(err)}`));
      });
    }
  });
}

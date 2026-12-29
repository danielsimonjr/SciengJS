/**
 * Lightweight worker-spawning helpers shared by both the warm worker pool and one-shot worker runner.
 * Keeping these helpers separate from browser process management avoids loading browser launcher and
 * reaping modules on pooled non-browser renders.
 */
import { setFlagsFromString } from "node:v8";
import { Worker, type WorkerOptions } from "node:worker_threads";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import { startTimer } from "../timer.ts";
import { hostHeapFlags, startUnderOwnLimit } from "./heap-flags.ts";
import type { WorkerInputType, WorkerJob } from "./protocol.ts";

/** The default longest wait to reap a job. It is the only place where this value is set. */
export const DEFAULT_REAP_WAIT_MS = 30000;
/**
 * The default longest wait for a worker to stop. It is the only place where this value is set. Under Bun at 48 busy loops on
 * 12 cores, `Worker.terminate` took up to 2.5 s for a small worker and more than 5 s for a worker after a large render. The
 * wait is the reap wait, so a loaded host does not turn a result into `E_INTERNAL`.
 */
export const DEFAULT_TERMINATE_WAIT_MS = DEFAULT_REAP_WAIT_MS;

/** Node flags that take their value from the next token, such as `-e <code>`. */
const VALUE_FLAGS = new Set(["-e", "--eval", "-p", "--print", "--input-type"]);

/** Node flags that change how the entry loads or runs. They take no value. */
const MODE_FLAGS = new Set(["-i", "--interactive", "-c", "--check"]);

/** A group of single-letter short flags, such as `-pe`. Only letters of the loader flags match. */
const SHORT_GROUP = /^-[epic]{2,}$/;

/**
 * The function returns the parent's execArgv without the flags that describe input or mode.
 * Node gives a worker the parent's execArgv by default. If you start the parent with
 * `--input-type`, the worker can not load its entry. The other flags pass to the worker
 * in the same order, with no change.
 */
export function workerExecArgv(parentArgv: readonly string[]): string[] {
  const kept: string[] = [];
  for (let i = 0; i < parentArgv.length; i++) {
    const token = parentArgv[i]!;
    if (MODE_FLAGS.has(token)) continue;
    if (SHORT_GROUP.test(token)) {
      if (/[ep]/.test(token)) i++;
      continue;
    }
    const eq = token.indexOf("=");
    const name = eq === -1 ? token : token.slice(0, eq);
    if (VALUE_FLAGS.has(name)) {
      if (eq === -1) i++;
      continue;
    }
    kept.push(token);
  }
  return kept;
}

/** The error code that Node throws when a worker rejects the execArgv it receives. */
const INVALID_EXEC_ARGV = "ERR_WORKER_INVALID_EXEC_ARGV";

/**
 * Creates a worker with the parent flags that a worker can take. The parent execArgv can hold flags
 * that a worker rejects, such as the expanded defaults of `node --test` and `--stack-trace-limit`.
 * Rules:
 * 1. When workerExecArgv removes no flag, the worker gets no execArgv key. Node then inherits the parent flags.
 * 2. When it removes a flag, the worker gets the filtered list.
 * 3. When the constructor throws `ERR_WORKER_INVALID_EXEC_ARGV`, the worker is constructed again with an empty list.
 * The empty list drops every parent flag, also `--conditions`, `--import` and `--require`. The built worker entry needs none of them.
 * Other errors pass through. `ctor` receives the options and returns the worker. Tests pass a double.
 */
export function constructWorker(
  ctor: (options: WorkerOptions) => Worker,
  base: WorkerOptions,
  parentArgv: readonly string[],
): Worker {
  const kept = workerExecArgv(parentArgv);
  const removedAny = kept.length !== parentArgv.length;
  try {
    return ctor(removedAny ? { ...base, execArgv: kept } : { ...base });
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code === INVALID_EXEC_ARGV) {
      return ctor({ ...base, execArgv: [] });
    }
    throw err;
  }
}

/**
 * The heap flags of the host, read one time. Bun has no V8 and does not apply the heap limit of a worker,
 * so the list is empty there.
 */
const HOST_HEAP_FLAGS: readonly string[] = process.versions.bun === undefined ? hostHeapFlags(process.execArgv, process.env.NODE_OPTIONS) : [];

const ENTRY_URL = new URL(`./entry${extname(fileURLToPath(import.meta.url))}`, import.meta.url);

/**
 * The entry file sits next to this module. Its extension follows this module:
 * `.ts` under Bun tests, `.js` in the built package.
 */
export function workerEntryUrl(): URL {
  return ENTRY_URL;
}

/** Creates a worker with the host heap flag workaround and filtered execArgv. */
export function spawnConfiguredWorker(entry: URL, data: unknown, maxMemoryMb: number): Worker {
  return startUnderOwnLimit(HOST_HEAP_FLAGS, setFlagsFromString, () =>
    constructWorker(
      (options) => new Worker(entry, options),
      { workerData: data, resourceLimits: { maxOldGenerationSizeMb: maxMemoryMb } },
      process.execArgv,
    ),
  );
}

/** Creates a one-shot worker with optional transferred message ports and filtered execArgv. */
export function createDefaultWorker(entry: URL, data: WorkerJob<WorkerInputType>, maxMemoryMb: number): Worker {
  return startUnderOwnLimit(HOST_HEAP_FLAGS, setFlagsFromString, () =>
    constructWorker(
      (options) => new Worker(entry, options),
      { workerData: data, resourceLimits: { maxOldGenerationSizeMb: maxMemoryMb }, ...(data.ports === undefined ? {} : { transferList: [...data.ports] }) },
      process.execArgv,
    ),
  );
}

/** Terminates the worker. It rejects when terminate throws, rejects or does not resolve within the wait. */
export function stopWorker(worker: Worker, waitMs: number): Promise<number> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const bound = new Promise<never>((_, reject) => {
    timer = startTimer(() => reject(new Error(`the worker did not stop within ${waitMs} ms`)), waitMs);
  });
  const stop = new Promise<number>((resolve) => resolve(worker.terminate()));
  return Promise.race([stop, bound]).finally(() => clearTimeout(timer));
}

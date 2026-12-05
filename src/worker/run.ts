import { Worker, type WorkerOptions } from "node:worker_threads";
import { mkdtempSync, readdirSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { killProcessTrees, processesHoldingFolder } from "../browser/processes.ts";
import { removeProfile } from "../browser/profile.ts";
import { fileURLToPath } from "node:url";
import { RenderError } from "../errors.ts";
import { checkDelay, sleep, startTimer } from "../timer.ts";
import type { BackendOutput, WorkerJob, WorkerMessage } from "./protocol.ts";
import { describeThrown } from "./thrown.ts";

/** The exit of one worker. The exit code is the code that `Worker.terminate` reports. */
export interface WorkerExit {
  exitCode: number;
}

/** The limits of one worker render. */
export interface WorkerLimits {
  /** The time limit of one render, in milliseconds. */
  timeoutMs: number;
  /**
   * The heap limit of the worker, in megabytes. Node enforces it. Bun 1.4.4 accepts the option
   * and does not enforce it, so the limit holds only under Node, the release runtime.
   */
  maxMemoryMb: number;
  /** Called once the worker has exited, before the render settles. Tests use it to prove the exit. */
  onWorkerExit?: (exit: WorkerExit) => void;
  /** The longest wait for the worker to stop after the render settles, in milliseconds. */
  terminateWaitMs?: number;
  /** The longest wait to reap the processes and the files of a job after its worker stopped, in milliseconds. */
  reapWaitMs?: number;
  /** Creates the worker. Tests replace it with a double. */
  createWorker?: (entry: URL, data: WorkerJob, maxMemoryMb: number) => Worker;
}

/** The default longest wait for a worker to stop. It is the only place where this value is set. */
const DEFAULT_TERMINATE_WAIT_MS = 5000;
/** The default longest wait to reap a job. It is the only place where this value is set. */
const DEFAULT_REAP_WAIT_MS = 30000;
/** The prefix of the job folder of each render. A browser profile of the job goes in it. */
export const JOB_PREFIX = "sciengjs-job-";
const REAP_POLL_MS = 200;

/**
 * Reaps a job after its worker stopped. An empty job folder means that the worker removed its own browser and
 * profile, so the folder goes and no process listing runs. Else each process whose command line holds the job
 * folder is killed by id with its tree, until none is left, and then the folder goes. The listing matches the
 * exact folder of this job, so no other process is a target. A job that is still held at the deadline rejects.
 */
export async function reapJob(jobDir: string, waitMs: number): Promise<void> {
  if (readdirSync(jobDir).length === 0) {
    rmdirSync(jobDir);
    return;
  }
  const deadline = Date.now() + waitMs;
  for (;;) {
    const held = processesHoldingFolder(jobDir);
    if (held.length === 0) break;
    // The browser process (the one with no --type flag) goes first, so that its tree goes with it.
    const order = [...held].sort((a, b) => Number(/--type=/.test(a.commandLine)) - Number(/--type=/.test(b.commandLine)));
    killProcessTrees(order.map((entry) => entry.pid));
    if (Date.now() >= deadline) {
      throw new Error(`${held.length} browser processes of the job folder ${jobDir} did not stop`);
    }
    await sleep(REAP_POLL_MS);
  }
  await removeProfile(jobDir, deadline);
}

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

function createDefaultWorker(entry: URL, data: WorkerJob, maxMemoryMb: number): Worker {
  return constructWorker(
    (options) => new Worker(entry, options),
    { workerData: data, resourceLimits: { maxOldGenerationSizeMb: maxMemoryMb } },
    process.execArgv,
  );
}

/** Terminates the worker. It rejects when terminate throws, rejects or does not resolve within the wait. */
function stopWorker(worker: Worker, waitMs: number): Promise<number> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const bound = new Promise<never>((_, reject) => {
    timer = startTimer(() => reject(new Error(`the worker did not stop within ${waitMs} ms`)), waitMs);
  });
  const stop = new Promise<number>((resolve) => resolve(worker.terminate()));
  return Promise.race([stop, bound]).finally(() => clearTimeout(timer));
}

function messageOf(err: unknown): string {
  return describeThrown(err);
}

/**
 * The entry file sits next to this module. Its extension follows this module:
 * `.ts` under Bun tests, `.js` in the built package.
 */
function entryUrl(): URL {
  const here = fileURLToPath(import.meta.url);
  return new URL(`./entry${extname(here)}`, import.meta.url);
}

/**
 * Runs one render in a fresh worker. The worker ends at the first of: its message, its error,
 * its exit, or the time limit. The promise settles only after the worker has exited.
 *
 * A heap exhaustion (`ERR_WORKER_OUT_OF_MEMORY`) maps to `E_LIMIT`. The design lists the heap
 * limit as a resource limit of a source. A crash of any other kind maps to `E_INTERNAL`.
 */
export function runInWorker(job: WorkerJob, limits: WorkerLimits): Promise<BackendOutput> {
  return new Promise<BackendOutput>((resolve, reject) => {
    const create = limits.createWorker ?? createDefaultWorker;
    // A bad time limit rejects before any folder or worker exists.
    checkDelay(limits.timeoutMs);
    // The parent owns the job folder, so it outlives a worker that ends at any point: a time limit, a heap
    // exhaustion, a crash or an error. The worker puts each browser profile in it.
    const jobDir = mkdtempSync(join(tmpdir(), JOB_PREFIX));
    let worker: Worker;
    try {
      worker = create(entryUrl(), { ...job, jobDir, maxMemoryMb: limits.maxMemoryMb }, limits.maxMemoryMb);
    } catch (err) {
      // No worker exists, so the folder is empty and goes now.
      rmdirSync(jobDir);
      throw new RenderError("E_INTERNAL", `cannot start the render worker: ${messageOf(err)}`);
    }
    const terminateWaitMs = limits.terminateWaitMs ?? DEFAULT_TERMINATE_WAIT_MS;
    const reapWaitMs = limits.reapWaitMs ?? DEFAULT_REAP_WAIT_MS;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const settle = (action: () => void): void => {
      if (settled) return;
      settled = true;
      if (timer !== undefined) clearTimeout(timer);
      stopWorker(worker, terminateWaitMs)
        .then((exitCode) => {
          limits.onWorkerExit?.({ exitCode });
        })
        .then(
          () =>
            reapJob(jobDir, reapWaitMs).then(action, (err: unknown) => {
              reject(new RenderError("E_INTERNAL", `cannot reap the browser of the render: ${messageOf(err)}`));
            }),
          (err: unknown) => {
            // The worker did not stop, so it can still start a browser. The reap still runs, as far as it can.
            reapJob(jobDir, reapWaitMs).catch(() => undefined);
            reject(new RenderError("E_INTERNAL", `render worker did not stop cleanly: ${messageOf(err)}`));
          },
        );
    };

    timer = startTimer(() => {
      settle(() => reject(new RenderError("E_TIMEOUT", `render did not finish within ${limits.timeoutMs} ms`)));
    }, limits.timeoutMs);

    worker.once("message", (msg: WorkerMessage) => {
      settle(() => {
        if (msg.ok) {
          resolve({ bytes: msg.bytes, warnings: msg.warnings, backend: msg.backend, assets: msg.assets });
        } else {
          const code = msg.code as RenderError["code"];
          reject(new RenderError(code, msg.message, { line: msg.line, column: msg.column }));
        }
      });
    });
    worker.once("error", (err: unknown) => {
      settle(() => {
        if ((err as { code?: unknown } | null)?.code === "ERR_WORKER_OUT_OF_MEMORY") {
          reject(new RenderError("E_LIMIT", `render exceeded the heap limit of ${limits.maxMemoryMb} MB`));
        } else {
          reject(new RenderError("E_INTERNAL", `render worker failed: ${messageOf(err)}`));
        }
      });
    });
    worker.once("exit", (code: number) => {
      settle(() => reject(new RenderError("E_INTERNAL", `render worker exited with code ${code} before it returned`)));
    });
  });
}

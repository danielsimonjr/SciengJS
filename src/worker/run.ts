import { setFlagsFromString } from "node:v8";
import { hostHeapFlags, startUnderOwnLimit } from "./heap-flags.ts";
import { Worker, type WorkerOptions } from "node:worker_threads";
import { mkdtempSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { RenderError, withCleanupFailure, copyError, limitError } from "../errors.ts";
import { modelHeapMb, modelLimits, type ModelLimits } from "../limits.ts";
import { checkDelay, startTimer } from "../timer.ts";
import type { BackendOutput, WorkerInputType, WorkerJob, WorkerMessage } from "./protocol.ts";
import { describeThrown } from "./thrown.ts";
import { withAddedWarnings } from "../diagnostics.ts";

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
  /** Reserve array storage before starting the internal model validator. Other routes keep the full heap. */
  model?: Partial<ModelLimits>;
  /** Called once the worker has exited, before the render settles. Tests use it to prove the exit. */
  onWorkerExit?: (exit: WorkerExit) => void;
  /** The longest wait for the worker to stop after the render settles, in milliseconds. */
  terminateWaitMs?: number;
  /** The longest wait to reap the processes and the files of a job after its worker stopped, in milliseconds. */
  reapWaitMs?: number;
  /** The calls that the reap makes. A test replaces some of them, to make the reap fail on purpose. */
  reapDeps?: Partial<ReapDeps>;
  /** Creates the worker. Tests replace it with a double. */
  createWorker?: (entry: URL, data: WorkerJob<WorkerInputType>, maxMemoryMb: number) => Worker;
}

/** The default longest wait to reap a job. It is the only place where this value is set. */
export const DEFAULT_REAP_WAIT_MS = 30000;
/**
 * The default longest wait for a worker to stop. It is the only place where this value is set. Under Bun at 48 busy loops on
 * 12 cores, `Worker.terminate` took up to 2.5 s for a small worker and more than 5 s for a worker after a large render. The
 * wait is the reap wait, so a loaded host does not turn a result into `E_INTERNAL`.
 */
export const DEFAULT_TERMINATE_WAIT_MS = DEFAULT_REAP_WAIT_MS;
export { JOB_PREFIX } from "../browser/profile.ts";
export { reapJob, type ReapDeps } from "../browser/reap.ts";
import { reapJob, type ReapDeps } from "../browser/reap.ts";
import { JOB_PREFIX } from "../browser/profile.ts";
import { isLaunchRequest, parentRecordCheck, serveLaunch, waitForExits } from "../browser/launcher.ts";
import { isRecordedBrowser } from "../browser/processes.ts";
import type { ChildProcess } from "node:child_process";

/** The text of one failed cleanup of a job, as a warning of a result or a part of the cause of an error. */
const reapText = (problem: string): string => `cleanup of the render job failed: ${problem}`;

/** The error of a render with the problems of its reap as its cause. The code and the message stay. */
function withReapProblems(error: RenderError, problems: readonly string[]): RenderError {
  if (problems.length > 0) withCleanupFailure(error, new Error(problems.map(reapText).join("; ")));
  return error;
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

/**
 * The heap flags of the host, read one time. Bun has no V8 and does not apply the heap limit of a worker,
 * so the list is empty there.
 */
const HOST_HEAP_FLAGS: readonly string[] = process.versions.bun === undefined ? hostHeapFlags(process.execArgv, process.env.NODE_OPTIONS) : [];

/**
 * The entry file sits next to this module. Its extension follows this module:
 * `.ts` under Bun tests, `.js` in the built package.
 */
export function workerEntryUrl(): URL {
  const here = fileURLToPath(import.meta.url);
  return new URL(`./entry${extname(here)}`, import.meta.url);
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

function createDefaultWorker(entry: URL, data: WorkerJob<WorkerInputType>, maxMemoryMb: number): Worker {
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

function messageOf(err: unknown): string {
  return describeThrown(err);
}

/**
 * Runs one render in a fresh worker. The worker ends at the first of: its message, its error,
 * its exit, or the time limit. The promise settles only after the worker has exited.
 *
 * A heap exhaustion (`ERR_WORKER_OUT_OF_MEMORY`) maps to `E_LIMIT`. The design lists the heap
 * limit as a resource limit of a source. A crash of any other kind maps to `E_INTERNAL`.
 */
export function runInWorker(job: WorkerJob<WorkerInputType>, limits: WorkerLimits): Promise<BackendOutput> {
  return new Promise<BackendOutput>((resolve, reject) => {
    const create = limits.createWorker ?? createDefaultWorker;
    // A bad time limit rejects before any folder or worker exists.
    checkDelay(limits.timeoutMs);
    const model = limits.model === undefined ? undefined : modelLimits(limits.model, limits.maxMemoryMb);
    if (model) {
      const source = job.request.source;
      if (typeof source === "string") {
        if (Buffer.byteLength(source) > model.maxModelBytes) throw limitError("maxModelBytes", "model text too large");
      } else if (source.byteLength > model.maxArrayBytes) {
        throw limitError("maxArrayBytes", "model container too large");
      }
    }
    const heapMb = model === undefined ? limits.maxMemoryMb : modelHeapMb(limits.maxMemoryMb, model.maxArrayBytes);
    const request = model === undefined ? job.request : { ...job.request, settings: { ...job.request.settings, model } };
    // The parent owns the job folder, so it outlives a worker that ends at any point: a time limit, a heap
    // exhaustion, a crash or an error. The worker puts each browser profile in it.
    const jobDir = mkdtempSync(join(tmpdir(), JOB_PREFIX));
    let worker: Worker;
    try {
      worker = create(workerEntryUrl(), { ...job, request, jobDir, maxMemoryMb: limits.maxMemoryMb }, heapMb);
    } catch (err) {
      // No worker exists, so the folder is empty and goes now.
      rmdirSync(jobDir);
      throw new RenderError("E_INTERNAL", `cannot start the render worker: ${messageOf(err)}`);
    }
    const terminateWaitMs = limits.terminateWaitMs ?? DEFAULT_TERMINATE_WAIT_MS;
    const reapWaitMs = limits.reapWaitMs ?? DEFAULT_REAP_WAIT_MS;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    // `endsInError` is true when the end of the render is a rejection. A worker that does not stop then adds its failure
    // to that rejection as a problem, and the code of the render stays. It replaces a result, because a result is not
    // delivered while the worker may still run.
    const settle = (action: (reapProblems: string[]) => void, endsInError: boolean): void => {
      if (settled) return;
      settled = true;
      if (timer !== undefined) clearTimeout(timer);
      stopWorker(worker, terminateWaitMs)
        .then((exitCode) => {
          limits.onWorkerExit?.({ exitCode });
        })
        .then(
          () =>
            reapJob(jobDir, reapWaitMs, reapDeps())
              .then(async (problems) => {
                // The reap killed each browser. The render settles after the parent read each exit, so no zombie stays.
                const open = await waitForExits(browsers, Date.now() + reapWaitMs);
                if (open.length > 0) problems.push(`the parent read no exit of the browsers ${open.join(", ")}`);
                return problems;
              })
              .then(action, (err: unknown) => {
              // The reap reports its problems as a list. A throw is a fault of the reap itself, and it too keeps the code of the render.
              action([`the reap threw: ${messageOf(err)}`]);
            }),
          (err: unknown) => {
            // The worker did not stop, so it can still start a browser. The reap still runs, as far as it can.
            reapJob(jobDir, reapWaitMs, reapDeps()).catch(() => undefined);
            if (endsInError) action([`render worker did not stop cleanly: ${messageOf(err)}`]);
            else reject(new RenderError("E_INTERNAL", `render worker did not stop cleanly: ${messageOf(err)}`));
          },
        );
    };

    timer = startTimer(() => {
      settle((problems) => reject(withReapProblems(new RenderError("E_TIMEOUT", `render did not finish within ${limits.timeoutMs} ms`), problems)), true);
    }, limits.timeoutMs);

    // The worker asks the parent to start each browser. The parent owns the process, so its exit is read after any end of
    // the worker, and no zombie stays. An event for a worker that has ended is dropped.
    const browsers: ChildProcess[] = [];
    const send = (event: unknown): void => {
      try {
        worker.postMessage(event);
      } catch {
        // The worker has ended.
      }
    };
    // A helper can leave the group of its browser, and on Windows a helper can be outside the tree that the kill walks. So
    // the reap of a job that started a browser lists the processes that name the job folder too, on each system. The parent
    // holds each browser that it started, so the check of a record of such a browser needs no process listing.
    const reapDeps = (): Partial<ReapDeps> => ({
      mustSweep: browsers.length > 0,
      ...limits.reapDeps,
      isRecordedBrowser: parentRecordCheck(browsers, limits.reapDeps?.isRecordedBrowser ?? isRecordedBrowser),
    });
    const onMessage = (msg: unknown): void => {
      if (isLaunchRequest(msg)) {
        if (settled) return;
        const child = serveLaunch(msg, send);
        if (child !== undefined) browsers.push(child);
        return;
      }
      worker.off("message", onMessage);
      onResult(msg as WorkerMessage);
    };
    worker.on("message", onMessage);
    const onResult = (msg: WorkerMessage): void => {
      settle((problems) => {
        if (msg.ok) {
          resolve({
            bytes: msg.bytes,
            ...(msg.restored && { restored: msg.restored }),
            warnings: problems.length === 0 ? msg.warnings : withAddedWarnings(msg.warnings, problems.map(reapText)),
            backend: msg.backend,
            assets: msg.assets,
            ...(msg.diagnostics === undefined ? {} : { diagnostics: msg.diagnostics }),
          });
        } else {
          const code = msg.code as RenderError["code"];
          reject(withReapProblems(copyError({ code, limit: msg.limit }, msg.message, { line: msg.line, column: msg.column }), problems));
        }
      }, !msg.ok);
    };
    worker.once("error", (err: unknown) => {
      settle((problems) => {
        if ((err as { code?: unknown } | null)?.code === "ERR_WORKER_OUT_OF_MEMORY") {
          reject(withReapProblems(new RenderError("E_LIMIT", `render exceeded the heap limit of ${heapMb} MB`, { limit: "maxMemoryMb" }), problems));
        } else {
          reject(withReapProblems(new RenderError("E_INTERNAL", `render worker failed: ${messageOf(err)}`), problems));
        }
      }, true);
    });
    worker.once("exit", (code: number) => {
      settle((problems) => reject(withReapProblems(new RenderError("E_INTERNAL", `render worker exited with code ${code} before it returned`), problems)), true);
    });
  });
}

import type { Worker } from "node:worker_threads";
import { mkdtempSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RenderError, withCleanupFailure, copyError, limitError } from "../errors.ts";
import { modelHeapMb, modelLimits, type ModelLimits } from "../limits.ts";
import { checkDelay, startTimer } from "../timer.ts";
import type { BackendOutput, WorkerInputType, WorkerJob, WorkerMessage } from "./protocol.ts";
import {
  DEFAULT_REAP_WAIT_MS,
  DEFAULT_TERMINATE_WAIT_MS,
  constructWorker,
  createDefaultWorker,
  spawnConfiguredWorker,
  stopWorker,
  workerEntryUrl,
  workerExecArgv,
} from "./spawn.ts";
import { describeThrown } from "./thrown.ts";
import { withAddedWarnings } from "../diagnostics.ts";

export {
  DEFAULT_REAP_WAIT_MS,
  DEFAULT_TERMINATE_WAIT_MS,
  constructWorker,
  spawnConfiguredWorker,
  stopWorker,
  workerEntryUrl,
  workerExecArgv,
};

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

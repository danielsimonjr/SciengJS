import { Worker, type WorkerOptions } from "node:worker_threads";
import { mkdtempSync, readdirSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { isRecordedBrowser, killProcessTrees, processesHoldingFolder, waitForGroupsGone, type ProcessEntry } from "../browser/processes.ts";
import { readBrowserRecords, removeProfile, type BrowserRecord } from "../browser/profile.ts";
import { fileURLToPath } from "node:url";
import { RenderError, withCleanupFailure } from "../errors.ts";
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
  /** The calls that the reap makes. A test replaces some of them, to make the reap fail on purpose. */
  reapDeps?: Partial<ReapDeps>;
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

/** The calls that the reap of a job makes. A test gives its own. */
export interface ReapDeps {
  /** The running processes that name the folder on their command line. It needs a listing of the processes of the machine. */
  listHolding: (folder: string) => ProcessEntry[];
  /** Kills the processes by id, each with its tree. */
  killTrees: (pids: readonly number[]) => void;
  /** Waits until no process of the group of each id runs, or until the time `deadline`. It returns the ids that still hold a running process. */
  waitForGroups: (pids: readonly number[], deadline: number) => Promise<number[]>;
  /** Whether the id of a record still names the browser of the job: `undefined` when the check could not run. */
  isRecordedBrowser: (record: BrowserRecord, folder: string) => boolean | undefined;
  /** Removes a folder, with the retry window in milliseconds. */
  removeFolder: (folder: string, windowMs: number) => Promise<void>;
}

const DEFAULT_REAP_DEPS: ReapDeps = {
  listHolding: processesHoldingFolder,
  killTrees: killProcessTrees,
  waitForGroups: waitForGroupsGone,
  isRecordedBrowser,
  removeFolder: removeProfile,
};

/**
 * Reaps a job after its worker stopped, and returns the problems that it met. An empty list means that the job is clean.
 * An empty job folder means that the worker removed its own browser and profile, so the folder goes. Else the worker left
 * the id of each browser that it did not see exit, in a record file of the job folder. The reap kills each recorded id with
 * its tree, after a check that the id still names the browser, and then removes the folder. No process listing runs in that
 * path, except for a record whose check could not run: then the reap lists the processes that name the job folder and kills
 * those. A folder that is still held after half of the wait gets one second chance: the reap lists the processes that name the folder
 * and kills them. A listing that fails is a problem of the list. It never skips a kill and it never skips the removal. A job
 * that is still held at the deadline is a problem of the list too. The reap never throws for these, so that the caller keeps
 * the result or the error code of the render.
 */
export async function reapJob(jobDir: string, waitMs: number, deps: Partial<ReapDeps> = {}): Promise<string[]> {
  const call: ReapDeps = { ...DEFAULT_REAP_DEPS, ...deps };
  if (readdirSync(jobDir).length === 0) {
    rmdirSync(jobDir);
    return [];
  }
  const problems: string[] = [];
  const deadline = Date.now() + waitMs;
  const sweepAt = Date.now() + waitMs / 2;
  try {
    const { records, unreadable } = readBrowserRecords(jobDir);
    for (const entry of unreadable) problems.push(`the record ${entry.file} cannot be read: ${entry.reason}`);
    // An id that the check says is free or belongs to another program is not killed. An id whose check could not run is
    // never killed bare: the processes that name the job folder are killed instead, so a reused id cannot be a target.
    const checks = records.map((record) => ({ pid: record.pid, owned: call.isRecordedBrowser(record, jobDir) }));
    const ids = checks.filter((check) => check.owned === true).map((check) => check.pid);
    if (checks.some((check) => check.owned === undefined)) {
      try {
        ids.push(...call.listHolding(jobDir).map((entry) => entry.pid).filter((pid) => !ids.includes(pid)));
      } catch (listErr) {
        problems.push(`cannot find the processes that hold the job folder ${jobDir}: ${messageOf(listErr)}`);
      }
    }
    if (ids.length > 0) {
      call.killTrees(ids);
      // A kill takes effect after the call returns. The reap settles only when the browsers have gone, so that no helper process of a browser is left.
      const alive = await call.waitForGroups(ids, deadline);
      if (alive.length > 0) problems.push(`the process groups ${alive.join(", ")} still hold a running process after the kill`);
    }
  } catch (err) {
    problems.push(`cannot kill the recorded browsers of the job folder ${jobDir}: ${messageOf(err)}`);
  }
  let swept = false;
  for (;;) {
    try {
      await call.removeFolder(jobDir, 0);
      return problems;
    } catch (err) {
      if (Date.now() >= deadline) {
        problems.push(messageOf(err));
        return problems;
      }
      if (!swept && Date.now() >= sweepAt) {
        swept = true;
        try {
          const held = call.listHolding(jobDir);
          // The browser process (the one with no --type flag) goes first, so that its tree goes with it.
          const order = [...held].sort((a, b) => Number(/--type=/.test(a.commandLine)) - Number(/--type=/.test(b.commandLine)));
          if (order.length > 0) call.killTrees(order.map((entry) => entry.pid));
        } catch (listErr) {
          problems.push(`cannot find the processes that hold the job folder ${jobDir}: ${messageOf(listErr)}`);
        }
      }
    }
    await sleep(REAP_POLL_MS);
  }
}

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
            reapJob(jobDir, reapWaitMs, limits.reapDeps).then(action, (err: unknown) => {
              // The reap reports its problems as a list. A throw is a fault of the reap itself, and it too keeps the code of the render.
              action([`the reap threw: ${messageOf(err)}`]);
            }),
          (err: unknown) => {
            // The worker did not stop, so it can still start a browser. The reap still runs, as far as it can.
            reapJob(jobDir, reapWaitMs, limits.reapDeps).catch(() => undefined);
            if (endsInError) action([`render worker did not stop cleanly: ${messageOf(err)}`]);
            else reject(new RenderError("E_INTERNAL", `render worker did not stop cleanly: ${messageOf(err)}`));
          },
        );
    };

    timer = startTimer(() => {
      settle((problems) => reject(withReapProblems(new RenderError("E_TIMEOUT", `render did not finish within ${limits.timeoutMs} ms`), problems)), true);
    }, limits.timeoutMs);

    worker.once("message", (msg: WorkerMessage) => {
      settle((problems) => {
        if (msg.ok) {
          resolve({ bytes: msg.bytes, warnings: [...msg.warnings, ...problems.map(reapText)], backend: msg.backend, assets: msg.assets });
        } else {
          const code = msg.code as RenderError["code"];
          reject(withReapProblems(new RenderError(code, msg.message, { line: msg.line, column: msg.column }), problems));
        }
      }, !msg.ok);
    });
    worker.once("error", (err: unknown) => {
      settle((problems) => {
        if ((err as { code?: unknown } | null)?.code === "ERR_WORKER_OUT_OF_MEMORY") {
          reject(withReapProblems(new RenderError("E_LIMIT", `render exceeded the heap limit of ${limits.maxMemoryMb} MB`), problems));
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

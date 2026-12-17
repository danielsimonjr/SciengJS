import { readdirSync, rmdirSync } from "node:fs";
import { sleep } from "../timer.ts";
import { isRecordedBrowser, killProcessTrees, processesHoldingFolder, waitForGroupsGone, type ProcessEntry } from "./processes.ts";
import { readBrowserRecords, removeProfile, type BrowserRecord } from "./profile.ts";
import { describeThrown } from "../worker/thrown.ts";

const REAP_POLL_MS = 200;
/** The poll step of the sweep that waits for the processes that name a job folder. */
const SWEEP_POLL_MS = REAP_POLL_MS;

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
  /**
   * Whether the reap lists, kills and waits for each process that names the job folder, on every path, before it settles.
   * A helper such as the crash handler can leave the process group of its browser, and a group wait cannot see it. On
   * Windows the tree kill reaches only the processes that are in the tree when it runs: a helper that the browser starts
   * during the kill, or a helper whose parent has exited, is not in it. The caller sets it on each system when a browser
   * started. On Windows each listing costs some seconds.
   */
  mustSweep: boolean;
}

const DEFAULT_REAP_DEPS: ReapDeps = {
  listHolding: processesHoldingFolder,
  killTrees: killProcessTrees,
  waitForGroups: waitForGroupsGone,
  isRecordedBrowser,
  removeFolder: removeProfile,
  mustSweep: false,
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
  const deadline = Date.now() + waitMs;
  if (readdirSync(jobDir).length === 0) {
    const problems = call.mustSweep ? await sweepHolding(jobDir, deadline, call) : [];
    rmdirSync(jobDir);
    return problems;
  }
  const problems: string[] = [];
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
    if (call.mustSweep) problems.push(...(await sweepHolding(jobDir, deadline, call)));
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

/**
 * Lists the processes that name the job folder, kills each one once with its tree, and lists again until none runs or the
 * deadline passes. It returns the problems: a failed listing, or the ids that still run at the deadline.
 */
async function sweepHolding(jobDir: string, deadline: number, call: ReapDeps): Promise<string[]> {
  const killed = new Set<number>();
  for (;;) {
    let held: number[];
    try {
      held = call.listHolding(jobDir).map((entry) => entry.pid);
    } catch (err) {
      return [`cannot find the processes that hold the job folder ${jobDir}: ${messageOf(err)}`];
    }
    if (held.length === 0) return [];
    if (Date.now() >= deadline) return [`the processes that name the job folder ${jobDir} still run after the kill: ${held.join(", ")}`];
    const fresh = held.filter((pid) => !killed.has(pid));
    if (fresh.length > 0) {
      call.killTrees(fresh);
      for (const pid of fresh) killed.add(pid);
    }
    await sleep(SWEEP_POLL_MS);
  }
}

function messageOf(err: unknown): string {
  return describeThrown(err);
}

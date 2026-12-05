// Helpers for the tests of the reap of a render job: a job folder with a browser profile in it, a stand-in for the
// browser process, the record of its id, and a PATH without the process tools.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PROFILE_PREFIX, removeProfile } from "../../src/browser/profile.ts";
import { JOB_PREFIX } from "../../src/worker/run.ts";
import { TEST_PROFILE_REMOVE_MS } from "./settings.ts";

/** The image name of the stand-in process, as the operating system reports it. */
export const STAND_IN_IMAGE = process.platform === "win32" ? "node.exe" : "node";

/** The job folders that the tests made. `cleanupFixtures` removes them. */
const jobFolders: string[] = [];

/** A job folder that holds one browser profile with one file in it. `cleanupFixtures` removes it. */
export function makeJobFolder(): { jobDir: string; profile: string } {
  const jobDir = mkdtempSync(join(tmpdir(), JOB_PREFIX));
  jobFolders.push(jobDir);
  const profile = mkdtempSync(join(jobDir, PROFILE_PREFIX));
  mkdirSync(join(profile, "Default"));
  writeFileSync(join(profile, "Default", "Preferences"), "{}");
  return { jobDir, profile };
}

const started: ChildProcess[] = [];

/**
 * Starts a process that does nothing and names the profile on its command line, as a browser does. Each test stops
 * its stand-ins with `stopStandIns`, by the id that this module started.
 */
export function startStandIn(profile: string): ChildProcess {
  const child = spawn("node", ["-e", "setInterval(() => {}, 1000)", "--", `--user-data-dir=${profile}`], { stdio: "ignore", windowsHide: true });
  started.push(child);
  return child;
}

/** Stops every stand-in that this module started, by its id, and forgets them. */
export function stopStandIns(): void {
  for (const child of started.splice(0)) {
    if (child.exitCode === null && child.signalCode === null) {
      try {
        child.kill();
      } catch {
        // The process is already gone.
      }
    }
  }
}

/**
 * Stops the stand-ins and removes the job folders of the tests. A stand-in can hold its folder for a moment after the
 * stop, so the removal retries. A folder that stays held fails the test run, and the leak check names it.
 */
export async function cleanupFixtures(): Promise<void> {
  stopStandIns();
  for (const folder of jobFolders.splice(0)) await removeProfile(folder, TEST_PROFILE_REMOVE_MS);
}

/** Resolves when the process has exited. It rejects after the limit, so that a kill that did not work fails the test. */
export function waitForExit(child: ChildProcess, limitMs = 15000): Promise<void> {
  return new Promise((resolve, reject) => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve();
    const timer = setTimeout(() => reject(new Error(`process ${child.pid} is still running after ${limitMs} ms`)), limitMs);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/** Writes the record of a browser id into a job folder, in the format of the worker. */
export function writeRecord(jobDir: string, pid: number, image: string): string {
  const file = join(jobDir, `browser-${pid}.pid`);
  writeFileSync(file, JSON.stringify({ pid, image }));
  return file;
}

/**
 * Runs the function with a PATH that holds no process listing tool: no powershell on Windows, no ps elsewhere. The
 * kill tool of Windows stays on the PATH, so that a kill by id can still run. The PATH comes back after the function.
 */
export async function withoutListingTool<T>(work: () => Promise<T>): Promise<T> {
  const saved = process.env.PATH;
  const system = process.env.SystemRoot ?? process.env.SYSTEMROOT ?? "C:\\Windows";
  // Only a system with no kill tool on the PATH needs an empty folder, and the folder goes with the call.
  const empty = process.platform === "win32" ? undefined : mkdtempSync(join(tmpdir(), "scieng-no-tools-"));
  process.env.PATH = empty === undefined ? join(system, "System32") : empty;
  try {
    return await work();
  } finally {
    process.env.PATH = saved;
    if (empty !== undefined) rmSync(empty, { recursive: true, force: true });
  }
}

/** True when the folder exists. */
export function exists(folder: string): boolean {
  return existsSync(folder);
}

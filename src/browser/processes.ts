import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { sleep } from "../timer.ts";
import type { BrowserRecord } from "./profile.ts";

const IS_WINDOWS = process.platform === "win32";
/** The longest run of one process listing, in milliseconds. */
const LIST_TIMEOUT_MS = 30000;
/**
 * The longest run of the check of one process id, in milliseconds. A check that takes longer counts as not run. Windows
 * starts PowerShell for the check, and a loaded machine needs seconds for that start.
 */
const GUARD_TIMEOUT_MS = 15000;
/** The time between two looks at a process group that was killed, in milliseconds. */
const GROUP_POLL_MS = 50;

/** One running process: its id and its command line. */
export interface ProcessEntry {
  pid: number;
  commandLine: string;
}

/**
 * Every running process with its command line. Windows reads the process table through PowerShell. Other systems
 * read ps. A listing that fails throws, so that a check that could not read never reports clean.
 */
export function listProcesses(): ProcessEntry[] {
  const result = IS_WINDOWS
    ? spawnSync(
        "powershell",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.CommandLine)" }',
        ],
        { encoding: "utf8", windowsHide: true, timeout: LIST_TIMEOUT_MS },
      )
    : spawnSync("ps", ["-axww", "-o", "pid=,args="], { encoding: "utf8", timeout: LIST_TIMEOUT_MS });
  if (result.error !== undefined || result.status !== 0) {
    throw new Error(`cannot list the processes: ${result.error?.message ?? result.stderr}`);
  }
  const entries: ProcessEntry[] = [];
  for (const line of result.stdout.split(/\r?\n/)) {
    const match = /^\s*(\d+) ?(.*)$/.exec(line);
    if (match === null || match[2]!.trim() === "") continue;
    entries.push({ pid: Number(match[1]), commandLine: match[2]! });
  }
  return entries;
}

/** The command line of every running process. */
export function listCommandLines(): string[] {
  return listProcesses().map((entry) => entry.commandLine);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * True when the command line names this folder as a whole. A folder whose name extends the given name does not
 * match, so a run that shares a prefix with this check cannot be reported as this check.
 */
export function holdsFolder(commandLine: string, folder: string): boolean {
  return new RegExp(`${escapeRegExp(folder)}(?![A-Za-z0-9_-])`).test(commandLine);
}

/**
 * True while the process has not exited. A process that has an exit code but is still in the process table (Windows
 * keeps a killed process there until its last handle closes) counts as exited.
 */
export function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

/**
 * The running processes that name this folder on their command line, without the listing process itself and without
 * a process that has already exited.
 */
export function processesHoldingFolder(folder: string): ProcessEntry[] {
  return listProcesses().filter(
    (entry) => holdsFolder(entry.commandLine, folder) && !entry.commandLine.includes("Get-CimInstance") && isRunning(entry.pid),
  );
}

/** The command lines of the running processes that name this folder. */
export function processesHolding(folder: string): string[] {
  return processesHoldingFolder(folder).map((entry) => entry.commandLine);
}

/**
 * Whether the id of a record still names the browser of the job. The reap calls it before a kill by id, because the
 * system can give the id of a process that has ended to another program. `false` means that the id is free or belongs to
 * another program, so no kill. `undefined` means that the check could not run: the caller then selects the processes by
 * the job folder on their command line, and never kills the bare id. On each system the command line of the process must
 * name the job folder as a whole. A reused id cannot share that folder, because the folder has a random name. The image
 * name proves nothing, because another browser of the user has the same image. The reap never selects a process by image
 * name.
 */
export function isRecordedBrowser(record: BrowserRecord, folder: string): boolean | undefined {
  if (process.platform === "linux") {
    // Linux tells the command line in /proc with no tool, so the check runs also when no listing tool can run.
    let raw: string;
    try {
      raw = readFileSync(`/proc/${record.pid}/cmdline`, "utf8");
    } catch (err) {
      return (err as NodeJS.ErrnoException).code === "ENOENT" ? false : undefined;
    }
    // A zombie has an empty command line: it has exited, and it holds no file of the job.
    return holdsFolder(raw.replaceAll(String.fromCharCode(0), " "), folder);
  }
  const result = IS_WINDOWS
    ? spawnSync(
        "powershell",
        ["-NoProfile", "-NonInteractive", "-Command", `(Get-CimInstance Win32_Process -Filter "ProcessId=${record.pid}").CommandLine`],
        { encoding: "utf8", windowsHide: true, timeout: GUARD_TIMEOUT_MS },
      )
    : spawnSync("ps", ["-p", String(record.pid), "-o", "args="], { encoding: "utf8", timeout: GUARD_TIMEOUT_MS });
  if (result.error !== undefined) return undefined;
  const text = result.stdout.trim();
  // An id with no process gives no text: PowerShell exits with 0 and ps exits with 1.
  if (text === "") return result.status === (IS_WINDOWS ? 0 : 1) ? false : undefined;
  if (result.status !== 0) return undefined;
  return holdsFolder(text, folder);
}

/**
 * Kills processes by id with every process that each started. Windows uses one `taskkill /T /F` for all ids; other
 * systems send SIGKILL to each process. A process that is already gone is not an error. The caller names only
 * processes whose command line holds a folder that this engine created, so no other process is a target.
 */
export function killProcessTrees(pids: readonly number[]): void {
  if (pids.length === 0) return;
  if (IS_WINDOWS) {
    spawnSync("taskkill", ["/T", "/F", ...pids.flatMap((pid) => ["/PID", String(pid)])], { stdio: "ignore", windowsHide: true });
    return;
  }
  for (const pid of pids) {
    // A browser leads its own process group, so one signal to the group reaches its helpers. An id that leads no group
    // gives ESRCH. macOS gives EPERM for a group that holds only zombies.
    try {
      process.kill(-pid, "SIGKILL");
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== "ESRCH" && code !== "EPERM") throw err;
    }
    try {
      process.kill(pid, "SIGKILL");
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ESRCH") throw err;
    }
  }
}

/** The state letter and the group id of a process, as /proc/<id>/stat tells them. */
export interface ProcStat {
  state: string;
  pgrp: number;
}

/**
 * Reads the state and the group id from the text of /proc/<id>/stat. The name of the process sits in brackets and can hold
 * spaces and brackets, so the fields start after the last closing bracket. A text with no name or too few fields gives
 * undefined.
 */
export function parseProcStat(text: string): ProcStat | undefined {
  const end = text.lastIndexOf(")");
  if (end < 0) return undefined;
  // The fields after the name are the state, the parent id and the group id.
  const fields = text.slice(end + 1).trim().split(" ");
  const pgrp = Number(fields[2]);
  if (fields.length < 3 || fields[0] === "" || !Number.isInteger(pgrp)) return undefined;
  return { state: fields[0]!, pgrp };
}

/** A table of processes in the format of /proc: the entry names, and the stat text of one entry. */
export interface ProcTable {
  names: () => string[];
  read: (name: string) => string;
}

const REAL_PROC: ProcTable = {
  names: () => readdirSync("/proc"),
  read: (name) => readFileSync(`/proc/${name}/stat`, "utf8"),
};

/**
 * Whether a process of the group still runs. A zombie does not count: it has exited and holds only its entry in the table
 * until its parent reads the exit. A process that ends while the table is read does not count either.
 */
export function liveInGroup(pgid: number, proc: ProcTable = REAL_PROC): boolean {
  for (const name of proc.names()) {
    if (!/^\d+$/.test(name)) continue;
    let text: string;
    try {
      text = proc.read(name);
    } catch {
      continue;
    }
    const stat = parseProcStat(text);
    if (stat !== undefined && stat.pgrp === pgid && stat.state !== "Z" && stat.state !== "X") return true;
  }
  return false;
}

/**
 * Whether a process of the group `pgid` still runs. The browser of a render leads its own group, and its group id is its
 * process id. Windows has no groups, and the kill of a tree there ends with the removal of the profile folder, so the
 * answer is false. Linux reads /proc, because a zombie browser that nobody read the exit of (the worker that started it is
 * gone) keeps the group visible to a signal for the life of the host. Other systems send signal 0: an empty group gives
 * ESRCH, and macOS gives EPERM for a group that holds only zombies.
 */
export function groupHasLiveProcess(pgid: number): boolean {
  if (IS_WINDOWS) return false;
  if (process.platform === "linux") {
    try {
      return liveInGroup(pgid);
    } catch {
      // /proc is not readable here. The signal below is the weaker answer, but it never says that a live group is gone.
    }
  }
  try {
    process.kill(-pgid, 0);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ESRCH" || code === "EPERM") return false;
    throw err;
  }
}

/**
 * Waits until no process of the group of each id runs, or until the time `deadline` (milliseconds since the epoch). A signal
 * that kills a process takes effect after the call returns, so a caller that must know that the browser has gone waits
 * here. It returns the ids whose group still holds a running process at the deadline.
 */
export async function waitForGroupsGone(pids: readonly number[], deadline: number): Promise<number[]> {
  let alive = pids.filter(groupHasLiveProcess);
  while (alive.length > 0 && Date.now() < deadline) {
    await sleep(GROUP_POLL_MS);
    alive = alive.filter(groupHasLiveProcess);
  }
  return alive;
}

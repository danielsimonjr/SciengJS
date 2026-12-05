import { spawnSync } from "node:child_process";
import type { BrowserRecord } from "./profile.ts";

const IS_WINDOWS = process.platform === "win32";
/** The longest run of one process listing, in milliseconds. */
const LIST_TIMEOUT_MS = 30000;
/** The longest run of the check of one process id, in milliseconds. A check that takes longer counts as not run. */
const GUARD_TIMEOUT_MS = 5000;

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
 * another program, so no kill. `undefined` means that the check could not run, and the caller kills: a check that fails
 * never skips a kill. Windows tells the image name of the process, and it must equal the image of the record. Other
 * systems tell the command line, and it must name the folder of the job. The reap never selects a process by image name.
 */
export function isRecordedBrowser(record: BrowserRecord, folder: string): boolean | undefined {
  if (IS_WINDOWS) {
    const result = spawnSync("tasklist", ["/FI", `PID eq ${record.pid}`, "/FO", "CSV", "/NH"], {
      encoding: "utf8",
      windowsHide: true,
      timeout: GUARD_TIMEOUT_MS,
    });
    if (result.error !== undefined || result.status !== 0) return undefined;
    // The answer for an id with no process is a line of text with no quote. A process is one line of CSV.
    const line = result.stdout.split(/\r?\n/).find((text) => text.startsWith('"'));
    if (line === undefined) return false;
    const image = /^"([^"]*)"/.exec(line)?.[1];
    return image !== undefined && image.toLowerCase() === record.image.toLowerCase();
  }
  const result = spawnSync("ps", ["-p", String(record.pid), "-o", "args="], { encoding: "utf8", timeout: GUARD_TIMEOUT_MS });
  if (result.error !== undefined) return undefined;
  const text = result.stdout.trim();
  if (text === "") return result.status === 1 ? false : undefined;
  return text.includes(folder);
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

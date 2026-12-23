import { mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { RenderError } from "../errors.ts";
import { sleep } from "../timer.ts";

/** The prefix of the job folder of each render. A browser profile of the job goes in it. */
export const JOB_PREFIX = "sciengjs-job-";

/** The prefix of every profile folder that a render creates. A test looks for it to find leaks. */
export const PROFILE_PREFIX = "sciengjs-browser-";

/** The codes that Windows gives while the browser still holds a file of the profile. */
const HOLD_CODES = new Set(["EBUSY", "EPERM", "ENOTEMPTY"]);
const RETRY_MS = 250;

/** The folder that holds the profiles of this thread, or undefined for the temporary folder of the system. */
let profileRoot: string | undefined;

/**
 * Sets the folder that holds each new profile of this thread. The render worker sets the job folder of the parent,
 * so that the parent finds and removes every browser process and profile of the job on every exit path.
 */
export function setProfileRoot(folder: string | undefined): void {
  profileRoot = folder;
}

/** True when this thread has a profile root, which means that a parent reaps the job folder after the thread ends. */
export function hasProfileRoot(): boolean {
  return profileRoot !== undefined;
}

/**
 * Creates the job folder of a render that has no parent to reap it: a direct caller of `renderHtmlPage`. The render owns
 * the folder and reaps it before it returns. The folder is passed on each call, so that two renders of one thread never
 * share it.
 */
export function makeOwnJobFolder(): string {
  return mkdtempSync(join(tmpdir(), JOB_PREFIX));
}

/** The milliseconds from 1601-01-01, the start of the time of Chrome on Windows, to 1970-01-01. */
const WINDOWS_EPOCH_MS = 11644473600000;

/**
 * Writes the first preferences of a new profile. Only Windows needs one.
 *
 * Chrome on Windows tests if the password of the user is blank: it logs on with an empty password. It does this once
 * for each profile that does not know when the password changed. The logon fails, and Windows counts it for the lockout
 * of the account. Ten renders in ten minutes could lock the user out. The preference says that the password was not
 * blank at this moment, so Chrome makes no logon. The preference is in the temporary profile of the render only.
 */
export function seedProfile(profile: string, platform: NodeJS.Platform = process.platform, nowMs: number = Date.now()): void {
  if (platform !== "win32") return;
  const changed = String((nowMs + WINDOWS_EPOCH_MS) * 1000);
  writeFileSync(join(profile, "Local State"), JSON.stringify({ password_manager: { os_password_blank: false, os_password_last_changed: changed } }));
}

/** Creates a new profile folder in `root`, else in the profile root, else in the temporary folder of the system. */
export function makeProfile(root: string | undefined = profileRoot): string {
  const profile = mkdtempSync(join(root ?? tmpdir(), PROFILE_PREFIX));
  seedProfile(profile);
  return profile;
}

/** The id of a browser that a job started, with the image name of its executable, as the worker records it. */
export interface BrowserRecord {
  pid: number;
  image: string;
}

/** A record file that cannot be read, with the reason. */
export interface UnreadableRecord {
  file: string;
  reason: string;
}

const RECORD_NAME = /^browser-\d+\.pid$/;
const recordName = (pid: number): string => `browser-${pid}.pid`;

/**
 * Writes the id of a browser that this worker started into the profile root, which is the job folder of the parent.
 * The parent reaps by these ids, so that a reap needs no listing of the processes of the machine. `root` is the job
 * folder, by default the profile root. With no folder there is no reap, and nothing is written.
 */
export function recordBrowser(pid: number, image: string, root: string | undefined = profileRoot): void {
  if (root === undefined) return;
  writeFileSync(join(root, recordName(pid)), JSON.stringify({ pid, image }));
}

/** Removes the record of a browser after the worker saw the browser exit. A missing record is fine. */
export function forgetBrowser(pid: number, root: string | undefined = profileRoot): void {
  if (root === undefined) return;
  rmSync(join(root, recordName(pid)), { force: true });
}

/**
 * Reads the records of a job folder. A file of the record name that is not JSON or has no positive id and no image is
 * returned with its reason, so that the caller reports it. A folder that does not exist has no records.
 */
export function readBrowserRecords(folder: string): { records: BrowserRecord[]; unreadable: UnreadableRecord[] } {
  let names: string[];
  try {
    names = readdirSync(folder);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return { records: [], unreadable: [] };
    throw err;
  }
  const records: BrowserRecord[] = [];
  const unreadable: UnreadableRecord[] = [];
  for (const file of names.filter((name) => RECORD_NAME.test(name))) {
    try {
      const value = JSON.parse(readFileSync(join(folder, file), "utf8")) as Partial<BrowserRecord>;
      if (!Number.isInteger(value.pid) || (value.pid as number) <= 0) throw new Error("the id is not a positive whole number");
      if (typeof value.image !== "string" || value.image === "") throw new Error("the image name is missing");
      records.push({ pid: value.pid as number, image: value.image });
    } catch (err) {
      unreadable.push({ file, reason: (err as Error).message });
    }
  }
  return { records, unreadable };
}

/**
 * The folder of the singleton socket of the browser of a profile, or undefined. Chrome on Linux and macOS puts the socket in
 * a folder of the system temporary folder, links it from the profile as `SingletonSocket`, and removes the folder only at a
 * clean exit. The folder is selected by the link of this profile, never by a name pattern.
 */
export function singletonFolder(profile: string): string | undefined {
  let target: string;
  try {
    target = readlinkSync(join(profile, "SingletonSocket"));
  } catch {
    return undefined;
  }
  return isAbsolute(target) ? dirname(target) : undefined;
}

/**
 * Removes the profile. A held file is retried for `windowMs`, a window that starts at the call. Any other error, or a window
 * that ends with the folder still held, rejects with E_INTERNAL, so that a leak is never reported as clean. A window of 0
 * tries once. `remove` is the removal itself, and a test replaces it.
 */
export async function removeProfile(
  profile: string,
  windowMs: number,
  remove: (path: string) => void = (path) => rmSync(path, { recursive: true, force: true }),
): Promise<void> {
  if (!Number.isFinite(windowMs) || windowMs < 0) {
    throw new RenderError("E_CONFIG", `the removal window of the browser profile must be a number of milliseconds, got ${String(windowMs)}`);
  }
  const singleton = singletonFolder(profile);
  if (singleton !== undefined) rmSync(singleton, { recursive: true, force: true });
  const deadline = Date.now() + windowMs;
  for (;;) {
    try {
      remove(profile);
      return;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === undefined || !HOLD_CODES.has(code) || Date.now() >= deadline) {
        throw new RenderError("E_INTERNAL", `cannot remove the browser profile ${profile}: ${(err as Error).message}`);
      }
      await sleep(RETRY_MS);
    }
  }
}

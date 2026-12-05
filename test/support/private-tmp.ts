import { existsSync, mkdtempSync, readdirSync, rmdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** The error codes that Windows gives while a killed child still holds a file of the folder. */
const BUSY_CODES = new Set(["EBUSY", "EPERM", "EACCES", "ENOTEMPTY"]);

/** The bound of {@link removeTempFolder}: 20 attempts, 250 ms apart, so at most about 5 s of retries. */
const REMOVE_ATTEMPTS = 20;
const REMOVE_WAIT_MS = 250;

export interface RemoveOptions {
  attempts?: number;
  waitMs?: number;
  remove?: (path: string) => void;
  wait?: (ms: number) => void;
}

/** Blocks the thread for the time. The removal runs in a `finally` path that cannot wait for a promise. */
function blockFor(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * Removes a temporary folder of a test, and asserts that the folder is gone. After a killed child, Windows can hold the files
 * of the child for a short time, so a busy error is tried again, up to the bound. Another error, or a busy error at the last
 * attempt, throws. A folder that still exists after a removal without an error also throws.
 */
export function removeTempFolder(folder: string, options: RemoveOptions = {}): void {
  const attempts = options.attempts ?? REMOVE_ATTEMPTS;
  const waitMs = options.waitMs ?? REMOVE_WAIT_MS;
  const remove = options.remove ?? ((path: string) => rmSync(path, { recursive: true, force: true }));
  const wait = options.wait ?? blockFor;
  for (let attempt = 1; ; attempt++) {
    try {
      remove(folder);
      break;
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === undefined || !BUSY_CODES.has(code)) throw err;
      if (attempt >= attempts) throw new Error(`the temporary folder ${folder} stayed busy after ${attempts} attempts`, { cause: err });
      wait(waitMs);
    }
  }
  if (existsSync(folder)) throw new Error(`the temporary folder ${folder} still exists after its removal`);
}

/** The variables that `os.tmpdir()` reads, on each system. */
const TMP_VARS = ["TMPDIR", "TMP", "TEMP"] as const;

/**
 * Runs the work with a new empty temporary folder of its own, then gives the variables back. A test that counts the job or
 * profile folders of the temporary folder then counts only the folders that this work made: a parallel test file or another
 * process on the machine cannot add one. `os.tmpdir()` reads the variables at each call, under Node and under Bun. The
 * folder must be empty at the end, and it is removed then: a folder that is left is a leak, and the call throws with its
 * names.
 */
export async function withPrivateTmp<T>(work: (folder: string) => Promise<T>): Promise<T> {
  const folder = mkdtempSync(join(tmpdir(), "sciengjs-private-tmp-"));
  const saved = TMP_VARS.map((name) => process.env[name]);
  for (const name of TMP_VARS) process.env[name] = folder;
  try {
    return await work(folder);
  } finally {
    TMP_VARS.forEach((name, i) => {
      if (saved[i] === undefined) delete process.env[name];
      else process.env[name] = saved[i];
    });
    const left = readdirSync(folder);
    if (left.length > 0) throw new Error(`the work left ${left.join(", ")} in its temporary folder ${folder}`);
    rmdirSync(folder);
  }
}

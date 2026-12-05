import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Runs `node <args>` with a temporary folder of its own: TMP, TEMP and TMPDIR name a new folder, and the call removes
 * the folder on every exit. Other test files run at the same time and make job folders in the shared temporary folder,
 * so a count of the shared folder is not a count of this child. Returns the result of `spawnSync`.
 */
export function spawnWithOwnTemp(args, { prefix, timeoutMs }) {
  const temp = mkdtempSync(join(tmpdir(), prefix));
  try {
    return spawnSync(process.execPath, args, { encoding: "utf8", timeout: timeoutMs, env: { ...process.env, TMP: temp, TEMP: temp, TMPDIR: temp } });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

/** The JSON value of the last line of a child output. A child prints its result as its last line, after any log lines. */
export function lastJsonLine(text) {
  return JSON.parse(text.trim().split("\n").pop());
}

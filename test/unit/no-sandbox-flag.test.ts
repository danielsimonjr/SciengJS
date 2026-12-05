import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { LIMITS } from "../support/limits.ts";

const ROOT = join(import.meta.dir, "..", "..");
const THIS_FILE = "test/unit/no-sandbox-flag.test.ts";
/** The one line outside this file that may name the flag: the doc comment of the forced flags. */
const ALLOWED = [{ file: "src/browser/flags.ts", line: " * `--no-sandbox`. The renderer keeps the Chrome sandbox on." }];
const FLAG = ["no", "sandbox"].join("-");

/**
 * The files of src/ and test/ that git tracks. The set is fixed for one checkout, and a file that a parallel test writes
 * and removes is not in it, so the scan does the same work on every run.
 */
function trackedFiles(): string[] {
  return execFileSync("git", ["ls-files", "-z", "--", "src", "test"], { cwd: ROOT, encoding: "utf8" })
    .split("\0")
    .filter((file) => /\.(ts|mjs|js|json|html)$/.test(file))
    .map((file) => join(ROOT, file));
}

/**
 * The limit of the scan. It reads about 450 files: 0.3 s alone, 2.8 s beside 48 busy loops on 12 cores, and 12.7 s in one
 * full run on a loaded machine. The bun default of 5 s is less than that.
 */
const SCAN_LIMIT_MS = LIMITS.sourceScanMs;

test("no file in src/ or test/ names the flag that turns the browser sandbox off", () => {
  const hits: string[] = [];
  for (const path of trackedFiles()) {
    const file = relative(ROOT, path).split("\\").join("/");
    if (file === THIS_FILE) continue;
    readFileSync(path, "utf8")
      .split(/\r?\n/)
      .forEach((line, i) => {
        if (!line.includes(FLAG)) return;
        if (ALLOWED.some((allowed) => allowed.file === file && allowed.line === line)) return;
        hits.push(`${file}:${i + 1}`);
      });
  }
  expect(hits).toEqual([]);
}, SCAN_LIMIT_MS);

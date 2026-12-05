import { mkdtempSync, readdirSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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

// TEMPORARY diagnostic. It prints the process table of a browser tree before and after the reap. It is removed before the merge.
import { describe, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { groupHasLiveProcess, killProcessTrees } from "../../src/browser/processes.ts";
import { sleep } from "../../src/timer.ts";
import { runInWorker } from "../../src/worker/run.ts";
import { testSettings } from "../support/settings.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const run = process.platform !== "win32" && browserPath !== "" && existsSync(browserPath);

function probe(label: string, pid: number): void {
  let signal: string;
  try {
    process.kill(-pid, 0);
    signal = "kill(-pgid, 0) succeeds";
  } catch (err) {
    signal = `kill(-pgid, 0) gives ${(err as NodeJS.ErrnoException).code}`;
  }
  console.log(`DIAG ${label}: ${signal}; groupHasLiveProcess ${String(groupHasLiveProcess(pid))}`);
}

function snap(label: string): void {
  const r = spawnSync("ps", ["-axww", "-o", "pid=,ppid=,pgid=,stat=,args="], { encoding: "utf8" });
  const lines = (r.stdout ?? "").split("\n").filter((line) => line.includes("sciengjs-job-") || new RegExp(`^\\s*\\d+\\s+${process.pid}\\s`).test(line));
  console.log(`DIAG ${label} (test pid ${process.pid}, ${lines.length} lines)`);
  for (const line of lines) console.log(`DIAG   ${line.replace(/--(?!type|user-data-dir|crashpad)[a-z-]+(=\S*)?/g, "").slice(0, 200)}`);
}

describe.skipIf(!run)("diag: the process table of a browser tree", () => {
  for (const round of [1, 2, 3]) {
    test(`round ${round}`, async () => {
      const moduleUrl = new URL("../support/stubs/stub-browser-crash.ts", import.meta.url).href;
      const job = {
        moduleUrl,
        backend: "stub/browser-crash",
        request: { type: "html" as const, format: "png" as const, source: "", options: { crashAfterMs: 4000 }, settings: testSettings({ browser: browserPath }) },
      };
      let rootPid = 0;
      const killTrees = (ids: readonly number[]): void => {
        rootPid = ids[0]!;
        console.log(`DIAG round ${round}: kill ids ${ids.join(",")}`);
        snap(`round ${round} before the kill`);
        killProcessTrees(ids);
        probe(`round ${round} right after the kill call`, ids[0]!);
        snap(`round ${round} right after the kill call`);
      };
      await runInWorker(job, { timeoutMs: 60000, maxMemoryMb: 512, reapDeps: { killTrees } }).then(
        () => undefined,
        () => undefined,
      );
      snap(`round ${round} at the settle`);
      for (const wait of [50, 150, 800, 3000]) {
        await sleep(wait);
        snap(`round ${round} after ${wait} ms more`);
        if (wait === 3000) probe(`round ${round} after the last wait`, rootPid);
      }
    }, 120000);
  }
});

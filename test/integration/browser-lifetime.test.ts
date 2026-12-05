import { beforeEach, describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { render } from "../../src/index.ts";
import { PROFILE_PREFIX } from "../../src/browser/profile.ts";
import { isRunning, listProcesses } from "../../src/browser/processes.ts";
import { sleep } from "../../src/timer.ts";
import { JOB_PREFIX, runInWorker } from "../../src/worker/run.ts";
import { testSettings } from "../support/settings.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}

/**
 * Invariant: after any end of a render, no browser process and no profile folder that the render created remains.
 * The bound is the settle of the render promise: the parent reaps the job before it settles.
 */
function ownFolders(): string[] {
  return readdirSync(tmpdir()).filter((name) => name.startsWith(JOB_PREFIX) || name.startsWith(PROFILE_PREFIX));
}

/** The folders that exist before a test. A leftover of another test file is not counted against this test. */
let before: string[] = [];
beforeEach(() => {
  before = ownFolders();
});

function leftovers(): { folders: string[]; processes: string[] } {
  const folders = ownFolders().filter((name) => !before.includes(name));
  const jobRoot = join(tmpdir(), JOB_PREFIX);
  // A process that has an exit code counts as gone, also while Windows still lists it.
  const processes = listProcesses()
    .filter((entry) => (entry.commandLine.includes(jobRoot) || entry.commandLine.includes(join(tmpdir(), PROFILE_PREFIX))) && isRunning(entry.pid))
    .filter((entry) => !before.some((name) => entry.commandLine.includes(join(tmpdir(), name))))
    .map((entry) => entry.commandLine);
  return { folders, processes };
}

/** The longest wait for a killed process to leave the kernel, in milliseconds. A leak stays for longer than this. */
const EXIT_SETTLE_MS = 5000;

/**
 * The leftovers of the render. A folder must be gone when the render settles, so the folders come from the first
 * look. A signal that kills a process takes effect after the kill call returns, and a helper process of the browser can
 * still be in the kernel for some milliseconds after the settle. The processes get up to `EXIT_SETTLE_MS` to leave.
 */
async function settledLeftovers(): Promise<{ folders: string[]; processes: string[] }> {
  const first = leftovers();
  let last = first;
  const deadline = Date.now() + EXIT_SETTLE_MS;
  while (last.processes.length > 0 && Date.now() < deadline) {
    await sleep(100);
    last = leftovers();
  }
  return { folders: first.folders, processes: last.processes };
}

const HUNG = "<!DOCTYPE html><script>for(;;){}</script>";
// A worker floods the request guard while the page thread never ends, so the load event never comes and the CDP
// events keep the render worker busy. On a fast host a flood alone can finish before the time limit.
const FLOOD =
  "<p>x</p><script>new Worker(URL.createObjectURL(new Blob([\"(async()=>{for(;;){for(let i=0;i<500;i++){fetch('http://a.invalid/'+i+'/'+'z'.repeat(2000)).catch(()=>{});}await new Promise(r=>setTimeout(r,1));}})()\"],{type:'text/javascript'})));" +
  "for(;;){}</script>";

async function codeOf(work: Promise<unknown>): Promise<string> {
  try {
    await work;
    return "ok";
  } catch (err) {
    return (err as { code?: string }).code ?? String(err);
  }
}

describe.skipIf(!haveBrowser)("browser lifetime: every end of a render leaves nothing", () => {
  test("a hung page at a short time limit, through the worker", async () => {
    const code = await codeOf(render({ type: "html", format: "png", source: HUNG }, { browser: browserPath, timeoutMs: 4000 }));
    expect(code).toBe("E_TIMEOUT");
    expect(await settledLeftovers()).toEqual({ folders: [], processes: [] });
  }, 60000);

  test("a page that floods the request guard, through the worker", async () => {
    const code = await codeOf(render({ type: "html", format: "png", source: FLOOD }, { browser: browserPath, timeoutMs: 8000 }));
    expect(code).toBe("E_TIMEOUT");
    expect(await settledLeftovers()).toEqual({ folders: [], processes: [] });
  }, 60000);

  test("a worker that crashes while its browser runs", async () => {
    const moduleUrl = new URL("../support/stubs/stub-browser-crash.ts", import.meta.url).href;
    const job = {
      moduleUrl,
      backend: "stub/browser-crash",
      request: { type: "html" as const, format: "png" as const, source: "", options: { crashAfterMs: 4000 }, settings: testSettings({ browser: browserPath }) },
    };
    const code = await codeOf(runInWorker(job, { timeoutMs: 60000, maxMemoryMb: 512 }));
    expect(code).toBe("E_INTERNAL");
    expect(await settledLeftovers()).toEqual({ folders: [], processes: [] });
  }, 90000);

  test("a worker that crashes while its browser runs, with a process listing that fails", async () => {
    const moduleUrl = new URL("../support/stubs/stub-browser-crash.ts", import.meta.url).href;
    const job = {
      moduleUrl,
      backend: "stub/browser-crash",
      request: { type: "html" as const, format: "png" as const, source: "", options: { crashAfterMs: 4000 }, settings: testSettings({ browser: browserPath }) },
    };
    // The listing of the processes fails, as it does on a loaded runner. The reap kills the browser by the id that the worker
    // recorded in the job folder, so that no browser and no folder is left, and the crash keeps its code.
    const failingListing = (): never => {
      throw new Error("cannot list the processes: spawnSync powershell ETIMEDOUT");
    };
    const code = await codeOf(runInWorker(job, { timeoutMs: 60000, maxMemoryMb: 512, reapDeps: { listHolding: failingListing } }));
    expect(code).toBe("E_INTERNAL");
    expect(await settledLeftovers()).toEqual({ folders: [], processes: [] });
  }, 90000);

  test("two renders in a row: a hung page, then a normal page", async () => {
    const first = render({ type: "html", format: "png", source: HUNG }, { browser: browserPath, timeoutMs: 4000 });
    const second = render({ type: "html", format: "png", source: "<p>x</p>" }, { browser: browserPath });
    expect(await codeOf(first)).toBe("E_TIMEOUT");
    expect(await codeOf(second)).toBe("ok");
    expect(await settledLeftovers()).toEqual({ folders: [], processes: [] });
  }, 90000);

  test.skipIf(!process.env.SCIENG_TEX_BUNDLE_DIR)("tikz to pdf at a time limit that ends in the browser stage", async () => {
    const source = "\\begin{tikzpicture}\\draw (0,0) -- (1,1);\\end{tikzpicture}";
    const code = await codeOf(render({ type: "tikz", format: "pdf", source }, { browser: browserPath, timeoutMs: 3000 }));
    expect(["ok", "E_TIMEOUT"]).toContain(code);
    expect(await settledLeftovers()).toEqual({ folders: [], processes: [] });
  }, 90000);
});

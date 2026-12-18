import { afterEach, describe, expect, test } from "bun:test";
import { EventEmitter } from "node:events";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Worker } from "node:worker_threads";
import { RenderError } from "../../src/errors.ts";
import { runInWorker, type ReapDeps } from "../../src/worker/run.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { TEST_REGISTRY } from "../support/test-registry.ts";
import { withoutListingTool } from "../support/reap.ts";

const moduleUrl = TEST_REGISTRY["dot:svg"]!.moduleUrl;
const JOB = { moduleUrl, backend: "test/fixed", request: { type: "dot" as const, format: "svg" as const, source: "x", options: {}, settings: testSettings({ maxMemoryMb: 512 }) } };

/** The job folders that the doubles saw. A test removes them: the reap of a test that makes it fail leaves its folder. */
const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

type Answer = "silence" | "heap" | { ok: false; code: string; message: string } | { ok: true; warnings: string[] };

/**
 * A worker double. It puts one file in the job folder, as the profile of a browser, then answers as the test says.
 * `silence` never answers, so that the time limit ends the render. `terminate` is the stop of the worker, and it
 * resolves unless the test gives another one.
 */
function workerThat(answer: Answer, terminate: () => Promise<number> = () => Promise.resolve(1)): (entry: URL, data: WorkerJob, maxMemoryMb: number) => Worker {
  return (_entry, data) => {
    const jobDir = data.jobDir!;
    folders.push(jobDir);
    writeFileSync(join(jobDir, "profile-file"), "x");
    const fake = new EventEmitter() as EventEmitter & { terminate: () => Promise<number> };
    fake.terminate = terminate;
    setTimeout(() => {
      if (answer === "silence") return;
      if (answer === "heap") fake.emit("error", Object.assign(new Error("heap"), { code: "ERR_WORKER_OUT_OF_MEMORY" }));
      else if (answer.ok) fake.emit("message", { ok: true, bytes: new Uint8Array([1]), warnings: answer.warnings });
      else fake.emit("message", answer);
    }, 20);
    return fake as unknown as Worker;
  };
}

/** Reap deps in which the folder cannot be removed. */
const STUCK: Partial<ReapDeps> = {
  listHolding: () => [],
  removeFolder: async (folder) => {
    throw new RenderError("E_INTERNAL", `cannot remove the browser profile ${folder}: EBUSY`);
  },
};

const causeOf = (err: unknown): Error => {
  const cause = (err as { cause?: unknown }).cause;
  if (!(cause instanceof Error)) throw new Error(`the error has no cause: ${String(err)}`);
  return cause;
};

describe("runInWorker when the reap of the job fails", () => {
  test("a time limit keeps E_TIMEOUT, and the reap failure is its cause", async () => {
    const err = await rejectionOf(
      runInWorker(JOB, { timeoutMs: 200, maxMemoryMb: 512, reapWaitMs: 600, createWorker: workerThat("silence"), reapDeps: STUCK }),
    );
    expect(err).toMatchObject({ code: "E_TIMEOUT" });
    expect(causeOf(err).message).toContain("cannot remove the browser profile");
  });

  test("a heap exhaustion keeps E_LIMIT, and the reap failure is its cause", async () => {
    const err = await rejectionOf(
      runInWorker(JOB, { timeoutMs: 5000, maxMemoryMb: 512, reapWaitMs: 600, createWorker: workerThat("heap"), reapDeps: STUCK }),
    );
    expect(err).toMatchObject({ code: "E_LIMIT" });
    expect(causeOf(err).message).toContain("cannot remove the browser profile");
  });

  test("a typed rejection of the backend keeps its code and its message, and the reap failure is its cause", async () => {
    const err = await rejectionOf(
      runInWorker(JOB, {
        timeoutMs: 5000,
        maxMemoryMb: 512,
        reapWaitMs: 600,
        createWorker: workerThat({ ok: false, code: "E_INPUT", message: "line 3: bad source" }),
        reapDeps: STUCK,
      }),
    );
    expect(err).toMatchObject({ code: "E_INPUT", message: "line 3: bad source" });
    expect(causeOf(err).message).toContain("cannot remove the browser profile");
  });

  test("a result survives, and a warning names the reap failure", async () => {
    const out = await runInWorker(JOB, {
      timeoutMs: 5000,
      maxMemoryMb: 512,
      reapWaitMs: 600,
      createWorker: workerThat({ ok: true, warnings: ["first"] }),
      reapDeps: STUCK,
    });
    expect(out.bytes).toEqual(new Uint8Array([1]));
    // The added warning goes before the warnings of the worker, so that the cap of a long list keeps it.
    expect(out.warnings?.at(-1)).toBe("first");
    expect(out.warnings?.[0]).toContain("cleanup of the render job failed");
    expect(out.warnings?.[0]).toContain("cannot remove the browser profile");
  });

  test("the warning of the reap failure stays after a capped list, and the count of the list stays true", async () => {
    const texts = Array.from({ length: 100 }, (_, i) => `warning ${i + 1}`);
    const out = await runInWorker(JOB, {
      timeoutMs: 5000,
      maxMemoryMb: 512,
      reapWaitMs: 600,
      createWorker: workerThat({ ok: true, warnings: [...texts, "50 more warnings are not shown"] }),
      reapDeps: STUCK,
    });
    expect(out.warnings).toHaveLength(101);
    expect(out.warnings?.[0]).toContain("cleanup of the render job failed");
    expect(out.warnings?.slice(1)).toEqual([...texts.slice(0, 99), "51 more warnings are not shown"]);
  });

  test("a render that reaps clean has no cause and no added warning", async () => {
    const err = await rejectionOf(runInWorker(JOB, { timeoutMs: 200, maxMemoryMb: 512, createWorker: workerThat("silence") }));
    expect(err).toMatchObject({ code: "E_TIMEOUT" });
    expect((err as { cause?: unknown }).cause).toBeUndefined();
    const out = await runInWorker(JOB, { timeoutMs: 5000, maxMemoryMb: 512, createWorker: workerThat({ ok: true, warnings: [] }) });
    expect(out.warnings).toEqual([]);
  });

  test("a failing process listing changes no code and leaves no folder, with the real process tools", async () => {
    let folder = "";
    const base = workerThat("silence");
    const err = await withoutListingTool(() =>
      rejectionOf(
        runInWorker(JOB, {
          timeoutMs: 200,
          maxMemoryMb: 512,
          createWorker: (entry, data, mem) => {
            folder = data.jobDir!;
            return base(entry, data, mem);
          },
        }),
      ),
    );
    expect(err).toMatchObject({ code: "E_TIMEOUT" });
    expect((err as { cause?: unknown }).cause).toBeUndefined();
    expect(existsSync(folder)).toBe(false);
  });
});

describe("runInWorker when the worker does not stop", () => {
  const REJECTS = (): Promise<number> => Promise.reject(new Error("terminate failed"));
  const NEVER = (): Promise<number> => new Promise<number>(() => undefined);

  test("a time limit keeps E_TIMEOUT, and the stop failure is its cause", async () => {
    const err = await rejectionOf(runInWorker(JOB, { timeoutMs: 200, maxMemoryMb: 512, createWorker: workerThat("silence", REJECTS) }));
    expect(err).toMatchObject({ code: "E_TIMEOUT", message: "render did not finish within 200 ms" });
    expect(causeOf(err).message).toContain("did not stop cleanly: terminate failed");
  });

  test("a heap exhaustion keeps E_LIMIT, and the stop failure is its cause", async () => {
    const err = await rejectionOf(runInWorker(JOB, { timeoutMs: 5000, maxMemoryMb: 512, createWorker: workerThat("heap", REJECTS) }));
    expect(err).toMatchObject({ code: "E_LIMIT" });
    expect(causeOf(err).message).toContain("did not stop cleanly: terminate failed");
  });

  test("a typed rejection of the backend keeps its code and its message, and the stop failure is its cause", async () => {
    const err = await rejectionOf(
      runInWorker(JOB, { timeoutMs: 5000, maxMemoryMb: 512, createWorker: workerThat({ ok: false, code: "E_INPUT", message: "line 3: bad source" }, REJECTS) }),
    );
    expect(err).toMatchObject({ code: "E_INPUT", message: "line 3: bad source" });
    expect(causeOf(err).message).toContain("did not stop cleanly: terminate failed");
  });

  test("a stop that never ends keeps E_TIMEOUT within the terminate wait", async () => {
    const started = Date.now();
    const err = await rejectionOf(runInWorker(JOB, { timeoutMs: 200, maxMemoryMb: 512, terminateWaitMs: 100, createWorker: workerThat("silence", NEVER) }));
    expect(err).toMatchObject({ code: "E_TIMEOUT" });
    expect(causeOf(err).message).toContain("the worker did not stop within 100 ms");
    expect(Date.now() - started).toBeLessThan(3000);
  });

  test("a result is not delivered while the worker may still run, so it is E_INTERNAL", async () => {
    const err = await rejectionOf(runInWorker(JOB, { timeoutMs: 5000, maxMemoryMb: 512, createWorker: workerThat({ ok: true, warnings: [] }, REJECTS) }));
    expect(err).toMatchObject({ code: "E_INTERNAL" });
    expect(err.message).toContain("render worker did not stop cleanly: terminate failed");
  });
});

describe("runInWorker reaps a browser that the parent started without a process listing", () => {
  test("a live browser of the parent is killed by its handle, and no id check runs", async () => {
    let folder = "";
    let pid = 0;
    let listings = 0;
    let checks = 0;
    const err = await rejectionOf(
      runInWorker(JOB, {
        timeoutMs: 1500,
        maxMemoryMb: 512,
        reapWaitMs: 15000,
        createWorker: (_entry, data) => {
          folder = data.jobDir!;
          folders.push(folder);
          const fake = new EventEmitter() as EventEmitter & { terminate: () => Promise<number>; postMessage: (event: { kind: string; pid?: number }) => void };
          fake.terminate = () => Promise.resolve(1);
          // The parent answers the launch with the id of the process that it started. The double records that id, as the worker does.
          fake.postMessage = (event) => {
            if (event.kind !== "launched" || event.pid === undefined) return;
            pid = event.pid;
            writeFileSync(join(folder, `browser-${pid}.pid`), JSON.stringify({ pid, image: "node.exe" }));
          };
          setTimeout(() => {
            fake.emit("message", {
              kind: "launch",
              id: 0,
              file: process.execPath,
              args: ["-e", "setInterval(() => {}, 1000)"],
              options: { stdio: "ignore", windowsHide: true },
            });
          }, 20);
          return fake as unknown as Worker;
        },
        reapDeps: {
          // Each system sweeps the job folder after the kill of a browser that started, so the listing gives nothing here.
          listHolding: () => {
            listings++;
            return [];
          },
          isRecordedBrowser: () => {
            checks++;
            return undefined;
          },
        },
      }),
    );
    expect(err).toMatchObject({ code: "E_TIMEOUT" });
    expect((err as { cause?: unknown }).cause).toBeUndefined();
    expect(checks).toBe(0);
    // The id check needs no listing, but the sweep lists once on each system, also on Windows.
    expect(listings).toBeGreaterThanOrEqual(1);
    expect(pid).toBeGreaterThan(0);
    expect(existsSync(folder)).toBe(false);
  }, 30000);
});

describe("runInWorker sweeps the job folder on Windows when a browser started", () => {
  /** Runs the work while `process.platform` says win32, so that the rule of the parent for Windows runs on each system. */
  async function asWindows<T>(work: () => Promise<T>): Promise<T> {
    const real = Object.getOwnPropertyDescriptor(process, "platform")!;
    Object.defineProperty(process, "platform", { ...real, value: "win32" });
    try {
      return await work();
    } finally {
      Object.defineProperty(process, "platform", real);
    }
  }

  test("a helper that the tree kill did not reach and that holds no file of the profile is killed before the render settles", async () => {
    let folder = "";
    let pid = 0;
    const kills: number[][] = [];
    // The helper names the job folder, as a Chrome utility helper does with --user-data-dir. It runs until a kill names its id.
    const HELPER = 6161616;
    let helperRuns = true;
    const err = await asWindows(() =>
      rejectionOf(
        runInWorker(JOB, {
          timeoutMs: 20000,
          maxMemoryMb: 512,
          reapWaitMs: 15000,
          createWorker: (_entry, data) => {
            folder = data.jobDir!;
            folders.push(folder);
            const fake = new EventEmitter() as EventEmitter & { terminate: () => Promise<number>; postMessage: (event: { kind: string; pid?: number }) => void };
            fake.terminate = () => Promise.resolve(1);
            fake.postMessage = (event) => {
              if (event.kind !== "launched" || event.pid === undefined) return;
              pid = event.pid;
              writeFileSync(join(folder, `browser-${pid}.pid`), JSON.stringify({ pid, image: "chrome.exe" }));
              // The worker exhausts its heap while its browser runs, so the record stays for the reap.
              setTimeout(() => fake.emit("error", Object.assign(new Error("heap"), { code: "ERR_WORKER_OUT_OF_MEMORY" })), 0);
            };
            setTimeout(() => {
              fake.emit("message", { kind: "launch", id: 0, file: process.execPath, args: ["-e", "setInterval(() => {}, 1000)"], options: { stdio: "ignore", windowsHide: true } });
            }, 20);
            return fake as unknown as Worker;
          },
          reapDeps: {
            // The tree kill of Windows ends the browser, but not the helper: the helper was not in the tree when the kill ran.
            killTrees: (pids) => {
              kills.push([...pids]);
              for (const id of pids) {
                if (id === HELPER) helperRuns = false;
                else process.kill(id, "SIGKILL");
              }
            },
            // Windows has no process groups, so the wait for the groups ends at once.
            waitForGroups: async () => [],
            listHolding: () => (helperRuns ? [{ pid: HELPER, commandLine: `chrome.exe --type=utility --user-data-dir="${folder}\\sciengjs-browser-x"` }] : []),
          },
        }),
      ),
    );
    expect(err).toMatchObject({ code: "E_LIMIT" });
    expect((err as { cause?: unknown }).cause).toBeUndefined();
    expect(pid).toBeGreaterThan(0);
    expect(kills).toEqual([[pid], [HELPER]]);
    expect(helperRuns).toBe(false);
    expect(existsSync(folder)).toBe(false);
  }, 30000);
});

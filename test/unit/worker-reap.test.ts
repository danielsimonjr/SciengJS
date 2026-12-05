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
 * `silence` never answers, so that the time limit ends the render.
 */
function workerThat(answer: Answer): (entry: URL, data: WorkerJob, maxMemoryMb: number) => Worker {
  return (_entry, data) => {
    const jobDir = data.jobDir!;
    folders.push(jobDir);
    writeFileSync(join(jobDir, "profile-file"), "x");
    const fake = new EventEmitter() as EventEmitter & { terminate: () => Promise<number> };
    fake.terminate = () => Promise.resolve(1);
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
    expect(out.warnings?.[0]).toBe("first");
    expect(out.warnings?.some((text) => text.includes("cleanup of the render job failed") && text.includes("cannot remove the browser profile"))).toBe(true);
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

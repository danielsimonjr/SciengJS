import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isRecordedBrowser } from "../../src/browser/processes.ts";
import { makeJobFolder, startStandIn, STAND_IN_IMAGE, stopStandIns, waitForExit } from "../support/reap.ts";

afterEach(() => {
  stopStandIns();
});

/** Lets a started process publish its command line. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 700));

describe("isRecordedBrowser: the id of a record still belongs to the browser of the job", () => {
  test("a live process of the recorded image that names the job folder is the browser", async () => {
    const { jobDir, profile } = makeJobFolder();
    const child = startStandIn(profile);
    await settle();
    expect(isRecordedBrowser({ pid: child.pid!, image: STAND_IN_IMAGE }, jobDir)).toBe(true);
    rmSync(jobDir, { recursive: true, force: true });
  }, 30000);

  test("a process of another image or of another job folder is not the browser", async () => {
    const { jobDir, profile } = makeJobFolder();
    const child = startStandIn(profile);
    await settle();
    const other = mkdtempSync(join(tmpdir(), "scieng-other-job-"));
    // Windows tells the image only, and other systems tell the command line only, so each system has one wrong value.
    const wrong = process.platform === "win32" ? { record: { pid: child.pid!, image: "other.exe" }, folder: jobDir } : { record: { pid: child.pid!, image: STAND_IN_IMAGE }, folder: other };
    expect(isRecordedBrowser(wrong.record, wrong.folder)).toBe(false);
    rmSync(jobDir, { recursive: true, force: true });
    rmSync(other, { recursive: true, force: true });
  }, 30000);

  test("an id with no process is not the browser", async () => {
    const { jobDir, profile } = makeJobFolder();
    const child = startStandIn(profile);
    await settle();
    const pid = child.pid!;
    child.kill();
    await waitForExit(child);
    expect(isRecordedBrowser({ pid, image: STAND_IN_IMAGE }, jobDir)).toBe(false);
    rmSync(jobDir, { recursive: true, force: true });
  }, 30000);

  test("a check that cannot run gives undefined, so that the caller kills", () => {
    const saved = process.env.PATH;
    const empty = mkdtempSync(join(tmpdir(), "scieng-no-tools-"));
    process.env.PATH = empty;
    try {
      expect(isRecordedBrowser({ pid: process.pid, image: STAND_IN_IMAGE }, empty)).toBeUndefined();
    } finally {
      process.env.PATH = saved;
      rmSync(empty, { recursive: true, force: true });
    }
  });
});

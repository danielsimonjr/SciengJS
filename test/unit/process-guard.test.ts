import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isRecordedBrowser } from "../../src/browser/processes.ts";
import { cleanupFixtures, makeJobFolder, startStandIn, STAND_IN_IMAGE, waitForExit } from "../support/reap.ts";

afterEach(cleanupFixtures);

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

  test("a process of the recorded image that names another job folder is not the browser, on every system", async () => {
    const { jobDir, profile } = makeJobFolder();
    const child = startStandIn(profile);
    await settle();
    const other = mkdtempSync(join(tmpdir(), "scieng-other-job-"));
    // A reused id can name a process of the same image (another browser of the user), so the image alone proves nothing.
    expect(isRecordedBrowser({ pid: child.pid!, image: STAND_IN_IMAGE }, other)).toBe(false);
    // A folder whose name extends the job folder is another folder.
    expect(isRecordedBrowser({ pid: child.pid!, image: STAND_IN_IMAGE }, jobDir.slice(0, -1))).toBe(false);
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

  test("a check that cannot run gives undefined, so that the caller selects by the job folder", () => {
    const saved = process.env.PATH;
    const empty = mkdtempSync(join(tmpdir(), "scieng-no-tools-"));
    process.env.PATH = empty;
    try {
      // Linux reads /proc and needs no tool, so its check still runs: this process does not name the folder.
      const expected = process.platform === "linux" ? false : undefined;
      expect(isRecordedBrowser({ pid: process.pid, image: STAND_IN_IMAGE }, empty)).toBe(expected);
    } finally {
      process.env.PATH = saved;
      rmSync(empty, { recursive: true, force: true });
    }
  });
});

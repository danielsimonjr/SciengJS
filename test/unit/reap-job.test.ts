import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RenderError } from "../../src/errors.ts";
import { removeProfile } from "../../src/browser/profile.ts";
import { reapJob, type ReapDeps } from "../../src/worker/run.ts";
import { cleanupFixtures, exists, makeJobFolder, startStandIn, STAND_IN_IMAGE, waitForExit, withoutListingTool, writeRecord } from "../support/reap.ts";

afterEach(cleanupFixtures);

const LISTING_FAILURE = "cannot list the processes: spawnSync powershell ETIMEDOUT";
const NEVER_LIST = (): never => {
  throw new Error("the process listing must not run");
};
const ID = 4242424;

/** The deps of a test: a kill that only records the ids, a guard that accepts each id, and no listing. */
function fakeDeps(kills: number[][], overrides: Partial<ReapDeps> = {}): Partial<ReapDeps> {
  return {
    killTrees: (pids) => {
      kills.push([...pids]);
    },
    isRecordedBrowser: () => true,
    listHolding: NEVER_LIST,
    waitForGroups: async () => [],
    ...overrides,
  };
}

describe("reapJob with the id of each browser recorded in the job folder", () => {
  test("an empty job folder goes with no kill and no listing", async () => {
    const { jobDir, profile } = makeJobFolder();
    await removeProfile(profile, 0);
    const kills: number[][] = [];
    const problems = await reapJob(jobDir, 2000, fakeDeps(kills));
    expect(problems).toEqual([]);
    expect(kills).toEqual([]);
    expect(exists(jobDir)).toBe(false);
  });

  test("a recorded browser is killed by its id, and the folder goes, with no process listing", async () => {
    const { jobDir } = makeJobFolder();
    writeRecord(jobDir, ID, "chrome.exe");
    const kills: number[][] = [];
    const problems = await reapJob(jobDir, 2000, fakeDeps(kills));
    expect(problems).toEqual([]);
    expect(kills).toEqual([[ID]]);
    expect(exists(jobDir)).toBe(false);
  });

  test("the reap waits for the process groups of the killed browsers, after the kill and before the folder goes", async () => {
    const { jobDir } = makeJobFolder();
    writeRecord(jobDir, ID, "chrome.exe");
    const events: string[] = [];
    const waits: { pids: number[]; deadline: number }[] = [];
    const problems = await reapJob(
      jobDir,
      2000,
      fakeDeps([], {
        killTrees: () => void events.push("kill"),
        waitForGroups: async (pids, deadline) => {
          events.push("wait");
          waits.push({ pids: [...pids], deadline });
          return [];
        },
        removeFolder: async (folder, windowMs) => {
          events.push("remove");
          await removeProfile(folder, windowMs);
        },
      }),
    );
    expect(problems).toEqual([]);
    expect(events).toEqual(["kill", "wait", "remove"]);
    expect(waits[0]!.pids).toEqual([ID]);
    // The wait ends at the deadline of the reap, so a group that does not exit never holds the reap for longer.
    expect(waits[0]!.deadline).toBeLessThanOrEqual(Date.now() + 2000);
    expect(waits[0]!.deadline).toBeGreaterThan(Date.now());
  });

  test("a group that still holds a running process at the deadline is a problem, and the folder still goes", async () => {
    const { jobDir } = makeJobFolder();
    writeRecord(jobDir, ID, "chrome.exe");
    const problems = await reapJob(jobDir, 2000, fakeDeps([], { waitForGroups: async (pids) => [...pids] }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(`${ID}`);
    expect(problems[0]).toContain("still hold");
    expect(exists(jobDir)).toBe(false);
  });

  test("an id that the check refuses is not killed, and its group is not waited for", async () => {
    const { jobDir } = makeJobFolder();
    writeRecord(jobDir, ID, "chrome.exe");
    let waited = false;
    const kills: number[][] = [];
    await reapJob(
      jobDir,
      2000,
      fakeDeps(kills, {
        isRecordedBrowser: () => false,
        waitForGroups: async () => {
          waited = true;
          return [];
        },
      }),
    );
    expect(kills).toEqual([]);
    expect(waited).toBe(false);
  });

  test("a failing process listing does not skip the kill or the removal of the folder", async () => {
    const { jobDir } = makeJobFolder();
    writeRecord(jobDir, ID, "chrome.exe");
    const kills: number[][] = [];
    let listed = false;
    const problems = await reapJob(
      jobDir,
      2000,
      fakeDeps(kills, {
        // The folder is held until the second chance with the listing has run.
        removeFolder: async (folder, windowMs) => {
          if (!listed) throw new RenderError("E_INTERNAL", `cannot remove the browser profile ${folder}: EBUSY`);
          await removeProfile(folder, windowMs);
        },
        listHolding: () => {
          listed = true;
          throw new Error(LISTING_FAILURE);
        },
      }),
    );
    expect(kills).toEqual([[ID]]);
    expect(exists(jobDir)).toBe(false);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(LISTING_FAILURE);
  });

  test("a process that holds the folder and has no record is found by the second chance and killed", async () => {
    const { jobDir } = makeJobFolder();
    writeRecord(jobDir, ID, "chrome.exe");
    const kills: number[][] = [];
    let listed = false;
    const problems = await reapJob(
      jobDir,
      2000,
      fakeDeps(kills, {
        removeFolder: async (folder, windowMs) => {
          if (!listed) throw new RenderError("E_INTERNAL", `cannot remove the browser profile ${folder}: EBUSY`);
          await removeProfile(folder, windowMs);
        },
        listHolding: (folder) => {
          listed = true;
          return [{ pid: 777, commandLine: `chrome --user-data-dir=${folder}` }];
        },
      }),
    );
    expect(problems).toEqual([]);
    expect(kills).toEqual([[ID], [777]]);
    expect(exists(jobDir)).toBe(false);
  });

  test("a folder that stays held to the deadline is reported as a problem and not thrown", async () => {
    const { jobDir } = makeJobFolder();
    writeRecord(jobDir, ID, "chrome.exe");
    const kills: number[][] = [];
    const problems = await reapJob(
      jobDir,
      700,
      fakeDeps(kills, {
        removeFolder: async (folder) => {
          throw new RenderError("E_INTERNAL", `cannot remove the browser profile ${folder}: EBUSY`);
        },
        listHolding: () => [],
      }),
    );
    expect(kills).toEqual([[ID]]);
    expect(problems.some((text) => text.includes("cannot remove the browser profile"))).toBe(true);
    expect(exists(jobDir)).toBe(true);
  });

  test("an id that the system gave to another program is not killed", async () => {
    const { jobDir } = makeJobFolder();
    writeRecord(jobDir, ID, "chrome.exe");
    const kills: number[][] = [];
    const problems = await reapJob(jobDir, 2000, fakeDeps(kills, { isRecordedBrowser: () => false }));
    expect(problems).toEqual([]);
    expect(kills.flat()).toEqual([]);
    expect(exists(jobDir)).toBe(false);
  });

  test("a check of the id that cannot run kills by the job folder, never by the bare id", async () => {
    const { jobDir } = makeJobFolder();
    writeRecord(jobDir, ID, "chrome.exe");
    const kills: number[][] = [];
    const listed: string[] = [];
    const holder = { pid: 4242, commandLine: `chrome --user-data-dir=${jobDir}` };
    const problems = await reapJob(
      jobDir,
      2000,
      fakeDeps(kills, { isRecordedBrowser: () => undefined, listHolding: (folder) => (listed.push(folder), [holder]) }),
    );
    expect(problems).toEqual([]);
    expect(listed).toEqual([jobDir]);
    expect(kills).toEqual([[4242]]);
  });

  test("a check that cannot run and a listing that fails are both reported, and no id is killed", async () => {
    const { jobDir } = makeJobFolder();
    writeRecord(jobDir, ID, "chrome.exe");
    const kills: number[][] = [];
    const problems = await reapJob(
      jobDir,
      2000,
      fakeDeps(kills, {
        isRecordedBrowser: () => undefined,
        listHolding: () => {
          throw new Error("no listing");
        },
      }),
    );
    expect(kills).toEqual([]);
    expect(problems.some((text) => text.includes("no listing"))).toBe(true);
  });

  test("a record that cannot be read is reported, and the other records are killed", async () => {
    const { jobDir } = makeJobFolder();
    writeRecord(jobDir, ID, "chrome.exe");
    writeFileSync(join(jobDir, "browser-9.pid"), "this is not json");
    const kills: number[][] = [];
    const problems = await reapJob(jobDir, 2000, fakeDeps(kills));
    expect(kills).toEqual([[ID]]);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("browser-9.pid");
    expect(exists(jobDir)).toBe(false);
  });

  test("a kill that throws is reported, and the removal of the folder still runs", async () => {
    const { jobDir } = makeJobFolder();
    writeRecord(jobDir, ID, "chrome.exe");
    const problems = await reapJob(
      jobDir,
      2000,
      fakeDeps([], {
        killTrees: () => {
          throw new Error("taskkill is not there");
        },
      }),
    );
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("taskkill is not there");
    expect(exists(jobDir)).toBe(false);
  });
});

describe("reapJob with the real process tools", () => {
  test("with no process listing tool on the PATH, Linux kills the recorded process and other systems report the job and kill no bare id", async () => {
    const { jobDir, profile } = makeJobFolder();
    const child = startStandIn(profile);
    // The record is the only link between the job folder and the process: the folder names it nowhere else.
    writeRecord(jobDir, child.pid!, STAND_IN_IMAGE);
    await new Promise((resolve) => setTimeout(resolve, 500));
    const problems = await withoutListingTool(() => reapJob(jobDir, 20000));
    if (process.platform === "linux") {
      // Linux reads the command line of the id in /proc, so the guard needs no tool.
      await waitForExit(child);
      expect(problems).toEqual([]);
      expect(existsSync(jobDir)).toBe(false);
    } else {
      // The guard cannot read the process, so the bare id is not killed: the reap reports the job instead.
      expect(child.exitCode).toBeNull();
      expect(problems.some((text) => text.includes("cannot find the processes that hold the job folder"))).toBe(true);
    }
  }, 60000);
});

describe("reapJob with a sweep: no process that names the job folder outlives the reap", () => {
  const HANDLER = { pid: 5151515, commandLine: "chrome_crashpad_handler --monitor-self --database=/job/profile/Crashpad" };

  test("a helper outside the group of the browser is listed, killed and waited for, in the empty-folder path too", async () => {
    const { jobDir, profile } = makeJobFolder();
    await removeProfile(profile, 0);
    const kills: number[][] = [];
    let lists = 0;
    const problems = await reapJob(
      jobDir,
      2000,
      fakeDeps(kills, { mustSweep: true, listHolding: () => (++lists === 1 ? [HANDLER] : []) }),
    );
    expect(problems).toEqual([]);
    expect(kills).toEqual([[HANDLER.pid]]);
    expect(lists).toBe(2);
    expect(exists(jobDir)).toBe(false);
  });

  test("a recorded browser is killed, then the sweep finds and kills the helper that left the group", async () => {
    const { jobDir } = makeJobFolder();
    writeRecord(jobDir, ID, "chrome");
    const kills: number[][] = [];
    let lists = 0;
    const problems = await reapJob(jobDir, 2000, fakeDeps(kills, { mustSweep: true, listHolding: () => (++lists === 1 ? [HANDLER] : []) }));
    expect(problems).toEqual([]);
    expect(kills).toEqual([[ID], [HANDLER.pid]]);
  });

  test("a helper that does not go by the deadline is a problem of the reap", async () => {
    const { jobDir, profile } = makeJobFolder();
    await removeProfile(profile, 0);
    const kills: number[][] = [];
    const problems = await reapJob(jobDir, 300, fakeDeps(kills, { mustSweep: true, listHolding: () => [HANDLER] }));
    expect(problems.join(" ")).toContain(`still run after the kill: ${HANDLER.pid}`);
    expect(kills).toEqual([[HANDLER.pid]]);
  });

  test("a failed listing in the sweep is a problem, and the folder still goes", async () => {
    const { jobDir, profile } = makeJobFolder();
    await removeProfile(profile, 0);
    const problems = await reapJob(jobDir, 2000, fakeDeps([], { mustSweep: true, listHolding: () => { throw new Error(LISTING_FAILURE); } }));
    expect(problems.join(" ")).toContain(LISTING_FAILURE);
    expect(exists(jobDir)).toBe(false);
  });

  test("without mustSweep the empty-folder path lists nothing", async () => {
    const { jobDir, profile } = makeJobFolder();
    await removeProfile(profile, 0);
    expect(await reapJob(jobDir, 2000, fakeDeps([]))).toEqual([]);
  });
});

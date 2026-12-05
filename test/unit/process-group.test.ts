import { afterEach, describe, expect, test } from "bun:test";
import { spawn, type ChildProcess } from "node:child_process";
import { groupHasLiveProcess, liveInGroup, parseProcStat, waitForGroupsGone, type ProcTable } from "../../src/browser/processes.ts";

const POSIX = process.platform !== "win32";

describe("parseProcStat reads the state and the group of a process from /proc/<id>/stat", () => {
  test("a plain line", () => {
    expect(parseProcStat("1234 (chrome) S 1200 1234 1234 0 -1 4194560")).toEqual({ state: "S", pgrp: 1234 });
  });

  test("a name with spaces and with a closing bracket does not move the fields", () => {
    expect(parseProcStat("77 (Web Content) (x) Z 5 6 7 0")).toEqual({ state: "Z", pgrp: 6 });
  });

  test("a line that holds no name, or too few fields, is not a process", () => {
    expect(parseProcStat("")).toBeUndefined();
    expect(parseProcStat("12 chrome S 1 2 3")).toBeUndefined();
    expect(parseProcStat("12 (chrome) S 1")).toBeUndefined();
  });
});

/** A table in the format of /proc. */
function table(rows: Record<string, string>): ProcTable {
  return {
    names: () => [...Object.keys(rows), "self", "cpuinfo"],
    read: (name) => {
      const text = rows[name];
      if (text === undefined) throw new Error("ENOENT");
      return text;
    },
  };
}

describe("liveInGroup counts the processes of a group that have not exited", () => {
  test("a sleeping process of the group is alive", () => {
    expect(liveInGroup(500, table({ "501": "501 (chrome) S 500 500 500 0", "9": "9 (other) S 1 9 9 0" }))).toBe(true);
  });

  test("a zombie is not alive, because nothing runs in it and the kernel keeps it only until its parent reads the exit", () => {
    expect(liveInGroup(500, table({ "500": "500 (chrome) Z 1 500 500 0", "501": "501 (chrome) Z 500 500 500 0" }))).toBe(false);
  });

  test("a process of another group is not counted", () => {
    expect(liveInGroup(500, table({ "700": "700 (chrome) S 1 700 700 0" }))).toBe(false);
  });

  test("a process that ends while the table is read is skipped", () => {
    const rows = table({ "501": "501 (chrome) S 500 500 500 0" });
    const flaky: ProcTable = { names: () => ["600", "501"], read: (name) => rows.read(name) };
    expect(liveInGroup(500, flaky)).toBe(true);
  });
});

const started: ChildProcess[] = [];
afterEach(() => {
  for (const child of started.splice(0)) {
    try {
      if (child.pid !== undefined) process.kill(-child.pid, "SIGKILL");
    } catch {
      // The group is already gone.
    }
  }
});

/** A process that leads its own group and runs until it is killed, as the browser of a render does. */
function startLeader(): ChildProcess {
  const child = spawn("node", ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore", detached: true });
  started.push(child);
  return child;
}

describe.skipIf(!POSIX)("a real process group", () => {
  test("it has a live process until the kill, and waitForGroupsGone returns once the kill has taken effect", async () => {
    const leader = startLeader();
    const pid = leader.pid!;
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(groupHasLiveProcess(pid)).toBe(true);
    process.kill(-pid, "SIGKILL");
    expect(await waitForGroupsGone([pid], Date.now() + 10000)).toEqual([]);
    expect(groupHasLiveProcess(pid)).toBe(false);
  }, 30000);

  test("a group that is still alive at the deadline is returned", async () => {
    const leader = startLeader();
    const pid = leader.pid!;
    await new Promise((resolve) => setTimeout(resolve, 300));
    const t0 = Date.now();
    expect(await waitForGroupsGone([pid], Date.now() + 300)).toEqual([pid]);
    expect(Date.now() - t0).toBeLessThan(5000);
  }, 30000);

  test("an id that leads no group is gone at once", async () => {
    expect(await waitForGroupsGone([2147483000], Date.now() + 1000)).toEqual([]);
  });
});

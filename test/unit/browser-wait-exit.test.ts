import { describe, expect, test } from "bun:test";
import { spawn, type ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { waitForExit } from "../../src/browser/render.ts";

/** A child whose `exit` event the test controls: it has the id of a process and no exit code. */
function childWithId(pid: number): ChildProcess {
  return Object.assign(new EventEmitter(), { pid, exitCode: null, signalCode: null }) as unknown as ChildProcess;
}

/** The id of a process that has ended and been reaped. */
async function endedId(): Promise<number> {
  const ended = spawn(process.execPath, ["-e", "0"], { stdio: "ignore", windowsHide: true });
  await new Promise<void>((resolve) => ended.once("exit", () => resolve()));
  return ended.pid as number;
}

describe("waitForExit on a loaded machine", () => {
  test("a process that the system no longer lists counts as exited when its exit event comes late", async () => {
    const child = childWithId(await endedId());
    const started = Date.now();
    expect(await waitForExit(child, started + 4000)).toBe(true);
    expect(Date.now() - started).toBeLessThan(2000);
  });

  test("a process that still runs is still running at the deadline", async () => {
    const started = Date.now();
    expect(await waitForExit(childWithId(process.pid), started + 400)).toBe(false);
    expect(Date.now() - started).toBeGreaterThanOrEqual(350);
  });

  test("the exit event ends the wait", async () => {
    const child = childWithId(process.pid);
    setTimeout(() => {
      (child as unknown as { exitCode: number }).exitCode = 0;
      child.emit("exit", 0, null);
    }, 100);
    expect(await waitForExit(child, Date.now() + 4000)).toBe(true);
  });

  test("a child with no id is waited for until the deadline", async () => {
    const started = Date.now();
    expect(await waitForExit(childWithId(undefined as unknown as number), started + 300)).toBe(false);
  });
});

import { describe, expect, test } from "bun:test";
import type { ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MessageChannel } from "node:worker_threads";
import { isLaunchRequest, parentLauncher, parentRecordCheck, serveLaunch, waitForExits, type BrowserProcess, type LaunchEvent } from "../../src/browser/launcher.ts";
import { portTimeoutMessage, waitForBrowser } from "../../src/browser/render.ts";

/** A parent side on the other end of the channel: it serves each launch request and keeps each started process. */
function parentSide(): { launch: ReturnType<typeof parentLauncher>; started: ChildProcess[]; close: () => void } {
  const { port1, port2 } = new MessageChannel();
  const started: ChildProcess[] = [];
  port2.on("message", (msg: unknown) => {
    if (!isLaunchRequest(msg)) return;
    const child = serveLaunch(msg, (event: LaunchEvent) => port2.postMessage(event));
    if (child !== undefined) started.push(child);
  });
  return {
    launch: parentLauncher(port1),
    started,
    close: () => {
      port1.close();
      port2.close();
    },
  };
}

describe("the launcher of a worker: the parent starts the browser and sends its exit", () => {
  test("the stand-in gets the id of the process and its exit code", async () => {
    const side = parentSide();
    try {
      const child = await side.launch(process.execPath, ["-e", "process.exit(3)"], { stdio: "ignore" });
      expect(child.pid).toBe(side.started[0]!.pid);
      const events: Array<[number | null, string | null]> = [];
      child.once("exit", (code, signal) => events.push([code, signal]));
      // The parent reads the exit first. The event then crosses the channel; the stand-in sets its code just before it emits.
      expect(await waitForExits(side.started, Date.now() + 20000)).toEqual([]);
      for (let turn = 0; turn < 1000 && child.exitCode === null; turn++) await new Promise((r) => setTimeout(r, 10));
      expect(child.exitCode).toBe(3);
      expect(events).toEqual([[3, null]]);
    } finally {
      side.close();
    }
  }, 30000);

  test("waitForExits returns no id after the exit, and the id of a process that still runs at the deadline", async () => {
    const side = parentSide();
    try {
      await side.launch(process.execPath, ["-e", "process.exit(0)"], { stdio: "ignore" });
      expect(await waitForExits(side.started, Date.now() + 5000)).toEqual([]);
      const slow = await side.launch(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
      const running = side.started[1]!;
      expect(await waitForExits([running], Date.now())).toEqual([slow.pid!]);
      running.kill();
      expect(await waitForExits([running], Date.now() + 20000)).toEqual([]);
    } finally {
      for (const child of side.started) child.kill();
      side.close();
    }
  }, 40000);

  test("a file that cannot start rejects the launch", async () => {
    const side = parentSide();
    try {
      await expect(side.launch("sciengjs-no-such-program-x", [], { stdio: "ignore" })).rejects.toBeInstanceOf(Error);
    } finally {
      side.close();
    }
  }, 30000);
});

describe("parentRecordCheck: the parent answers for the browsers that it started", () => {
  const child = (pid: number, exitCode: number | null) => ({ pid, exitCode, signalCode: null }) as unknown as BrowserProcess;
  const refuse = (): boolean | undefined => {
    throw new Error("the check listed the processes");
  };
  test("a child with no exit is the browser, and the fallback does not run", () => {
    expect(parentRecordCheck([child(41, null)], refuse)({ pid: 41, image: "chrome.exe" }, "job")).toBe(true);
  });
  test("a child whose exit the parent read is not the browser, and the fallback does not run", () => {
    expect(parentRecordCheck([child(42, 0)], refuse)({ pid: 42, image: "chrome.exe" }, "job")).toBe(false);
  });
  test("an id that no child has goes to the fallback", () => {
    expect(parentRecordCheck([child(43, null)], () => undefined)({ pid: 44, image: "chrome.exe" }, "job")).toBeUndefined();
  });
});

describe("the last port poll shares the page deadline with the socket", () => {
  // The file appears at 47,981 ms. A fixed 100 ms sleep from 47,950 wakes after the 48 s deadline.
  async function poll(delay: number) {
    const folder = mkdtempSync(join(tmpdir(), "sciengjs-port-"));
    let time = 47950;
    let written = false;
    const clock = {
      now: () => time,
      sleep: async (ms: number) => {
        time += ms + delay;
        if (time >= 47981 && !written) {
          writeFileSync(join(folder, "DevToolsActivePort"), "9222\r\n/devtools/browser/test");
          written = true;
        }
      },
    };
    try {
      const state = { browser: "chrome", exited: false, code: null, signal: null };
      const address = await waitForBrowser(folder, state, 48000, time, undefined, clock);
      return { address, time };
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  }

  test("a port in the final interval still leaves time to connect", async () => {
    const result = await poll(0);
    expect(result.address).toBe("ws://127.0.0.1:9222/devtools/browser/test");
    expect(result.time).toBeLessThan(48000);
  });

  test("a delayed wake with a valid port reports the spent budget at the port step", async () => {
    await expect(poll(100)).rejects.toMatchObject({
      code: "E_TIMEOUT",
      message: expect.stringContaining("no time left to open the DevTools socket"),
    });
  });
});

describe("portTimeoutMessage: the port wait tells a slow start from a hung one", () => {
  test("the message names the launch delay, the wait, the port file, the browser state and the profile", () => {
    const text = portTimeoutMessage({ launchMs: 1234, waitedMs: 46766, fileSeen: true, readError: "EBUSY", running: true, entries: ["Default", "Local State"] });
    expect(text).toBe(
      "the browser did not publish its DevTools port in time: the launch came 1.2 s after the render start, the wait took 46.8 s, " +
        "the port file existed (last read error EBUSY), the browser is still running, and the profile holds: Default, Local State",
    );
    expect(portTimeoutMessage({ launchMs: 0, waitedMs: 0, fileSeen: false, running: false, entries: [] })).toContain(
      "the port file never existed, the browser has exited, and the profile holds: none",
    );
  });
});

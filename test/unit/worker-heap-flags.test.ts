import { describe, expect, test } from "bun:test";
import { hostHeapFlags, startUnderOwnLimit } from "../../src/worker/heap-flags.ts";

describe("hostHeapFlags", () => {
  test("no flag gives an empty list", () => {
    expect(hostHeapFlags([], undefined)).toEqual([]);
    expect(hostHeapFlags(["--stack-trace-limit=10", "--max-semi-space-size=64"], "--use-openssl-ca")).toEqual([]);
  });

  test("it reads each of the two flags from the command line and from NODE_OPTIONS", () => {
    expect(hostHeapFlags(["--max-old-space-size=8192"], undefined)).toEqual(["--max-old-space-size=8192"]);
    expect(hostHeapFlags([], "--use-openssl-ca  --max-heap-size=4096")).toEqual(["--max-heap-size=4096"]);
    expect(hostHeapFlags([], "--use-openssl-ca\t--max-heap-size=4096\n--max-old-space-size=1")).toEqual(["--max-old-space-size=1", "--max-heap-size=4096"]);
    expect(hostHeapFlags(["--max-heap-size=100"], "--max-old-space-size=200")).toEqual(["--max-old-space-size=200", "--max-heap-size=100"]);
  });

  test("an underscore form is the same flag, and the output has the hyphen form", () => {
    expect(hostHeapFlags(["--max_old_space_size=300"], "--max_heap-size=400")).toEqual(["--max-old-space-size=300", "--max-heap-size=400"]);
  });

  test("the last value of one flag wins, and the command line comes after NODE_OPTIONS", () => {
    expect(hostHeapFlags(["--max-old-space-size=3", "--max_old_space_size=4"], "--max-old-space-size=1 --max-old-space-size=2")).toEqual(["--max-old-space-size=4"]);
  });

  test("a value of 0 means no limit from the flag, so the flag drops out", () => {
    expect(hostHeapFlags(["--max-old-space-size=0"], "--max-old-space-size=500")).toEqual([]);
    expect(hostHeapFlags(["--max-heap-size=000"], undefined)).toEqual([]);
  });

  test("a token that only looks like the flag is not the flag", () => {
    const not = ["--max-old-space-size", "--max-old-space-size=", "--max-old-space-size=1x", "--max-old-space-size=-1", "-max-old-space-size=5", "--max-old-space-size-x=5", "x--max-heap-size=5", "--max-heap-size=5 "];
    for (const token of not) {
      expect(hostHeapFlags([token], undefined)).toEqual([]);
    }
  });
});

/** A worker double: it keeps the listeners of `once` and fires an event one time. */
function fakeWorker(): { once(event: string, fn: () => void): void; fire(event: string): void } {
  const listeners = new Map<string, Array<() => void>>();
  return {
    once(event, fn) {
      listeners.set(event, [...(listeners.get(event) ?? []), fn]);
    },
    fire(event) {
      const fns = listeners.get(event) ?? [];
      listeners.delete(event);
      for (const fn of fns) fn();
    },
  };
}

describe("startUnderOwnLimit", () => {
  const FLAGS = ["--max-old-space-size=8192", "--max-heap-size=4096"];

  test("with no host flag it sets nothing", () => {
    const calls: string[] = [];
    const worker = fakeWorker();
    expect(startUnderOwnLimit([], (f) => calls.push(f), () => worker)).toBe(worker);
    worker.fire("online");
    expect(calls).toEqual([]);
  });

  test("it clears each flag before the start and restores each flag when the worker is online", () => {
    const calls: string[] = [];
    const worker = fakeWorker();
    const out = startUnderOwnLimit(FLAGS, (f) => calls.push(f), () => {
      calls.push("start");
      return worker;
    });
    expect(out).toBe(worker);
    expect(calls).toEqual(["--max-old-space-size=0", "--max-heap-size=0", "start"]);
    worker.fire("online");
    expect(calls.slice(3)).toEqual(FLAGS);
    worker.fire("exit");
    worker.fire("error");
    expect(calls.length).toBe(5);
  });

  test("an error or an exit before online also restores, one time", () => {
    for (const first of ["error", "exit"]) {
      const calls: string[] = [];
      const worker = fakeWorker();
      startUnderOwnLimit(FLAGS, (f) => calls.push(f), () => worker);
      worker.fire(first);
      expect(calls.slice(2)).toEqual(FLAGS);
      worker.fire("online");
      worker.fire("exit");
      expect(calls).toEqual(["--max-old-space-size=0", "--max-heap-size=0", ...FLAGS]);
    }
  });

  test("a start that throws restores the flags and passes the error", () => {
    const calls: string[] = [];
    expect(() =>
      startUnderOwnLimit(FLAGS, (f) => calls.push(f), () => {
        throw new Error("no worker");
      }),
    ).toThrow("no worker");
    expect(calls).toEqual(["--max-old-space-size=0", "--max-heap-size=0", ...FLAGS]);
  });

  test("two starts clear one time, and the flags come back only after the last worker is online", () => {
    const calls: string[] = [];
    const a = fakeWorker();
    const b = fakeWorker();
    startUnderOwnLimit(FLAGS, (f) => calls.push(f), () => a);
    startUnderOwnLimit(FLAGS, (f) => calls.push(f), () => b);
    expect(calls).toEqual(["--max-old-space-size=0", "--max-heap-size=0"]);
    a.fire("online");
    expect(calls.length).toBe(2);
    b.fire("online");
    expect(calls.slice(2)).toEqual(FLAGS);
    const c = fakeWorker();
    startUnderOwnLimit(FLAGS, (f) => calls.push(f), () => c);
    expect(calls.slice(4)).toEqual(["--max-old-space-size=0", "--max-heap-size=0"]);
    c.fire("exit");
    expect(calls.slice(6)).toEqual(FLAGS);
  });
});

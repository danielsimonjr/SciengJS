// Invariant I2: a render cannot grow the process past its memory limit through WebAssembly memory, and a thrown value
// that is not an Error still gives a readable typed message. The heap limit of a worker does not count WebAssembly
// memory, so the worker refuses each growth past maxMemoryMb and the refusal maps to E_LIMIT.
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Worker } from "node:worker_threads";
import { runInWorker } from "../../src/worker/run.ts";
import { describeThrown } from "../../src/worker/thrown.ts";
import { rejectionOf } from "../support/rejections.ts";
import { removeTempFolder } from "../support/private-tmp.ts";

const backend = (name: string): string => pathToFileURL(join(import.meta.dir, "..", "node", "backends", `${name}.mjs`)).href;
const job = (name: string, source: string) =>
  ({ moduleUrl: backend(name), backend: `test/${name}`, request: { type: "dot", format: "svg", source, options: {}, settings: {} } }) as never;

describe("describeThrown names the kind and the content of any thrown value", () => {
  class ExitStatus {
    name = "ExitStatus";
    message = "Program terminated with exit(1)";
    status = 1;
  }
  const cycle: Record<string, unknown> = { reason: "loop" };
  cycle.self = cycle;
  const cases: [unknown, string[]][] = [
    [new TypeError("bad"), ["bad"]],
    [new Error(""), ["Error"]],
    [{ reason: "bad graph", line: 3 }, ["object", "reason", "bad graph", "3"]],
    ["plain text failure", ["string", "plain text failure"]],
    [42, ["number", "42"]],
    [undefined, ["undefined"]],
    [null, ["null"]],
    [Symbol("sym-failure"), ["symbol", "sym-failure"]],
    [new ExitStatus(), ["ExitStatus", "Program terminated with exit(1)", "status"]],
    [cycle, ["object", "loop", "[cycle]"]],
    [{ size: 10n }, ["object", "10"]],
  ];
  for (const [value, parts] of cases) {
    test(`${typeof value} ${String((value as { constructor?: { name?: string } } | null)?.constructor?.name ?? value)}`, () => {
      const text = describeThrown(value);
      for (const part of parts) expect(text).toContain(part);
      expect(text).not.toContain("[object Object]");
    });
  }

  test("an object that two fields share is not a cycle", () => {
    const shared = { v: 1 };
    expect(describeThrown({ a: shared, b: shared })).toBe(`a thrown object: {"a":{"v":1},"b":{"v":1}}`);
  });

  test("a long value is cut to a bound", () => {
    expect(describeThrown({ text: "x".repeat(10000) }).length).toBeLessThanOrEqual(1100);
  });
});

describe("the worker boundary gives a readable message for each thrown value", () => {
  const expected: Record<string, string[]> = {
    object: ["object", "bad graph"],
    string: ["string", "plain text failure"],
    number: ["number", "42"],
    undefined: ["undefined"],
    null: ["null"],
    symbol: ["symbol", "sym-failure"],
    exit: ["ExitStatus", "exit(1)"],
    cycle: ["loop", "[cycle]"],
    bigint: ["big", "10"],
    empty: ["Error"],
  };
  for (const [kind, parts] of Object.entries(expected)) {
    test(kind, async () => {
      const err = await rejectionOf(runInWorker(job("throws", kind), { timeoutMs: 30000, maxMemoryMb: 256 }));
      expect(err.code).toBe("E_INTERNAL");
      for (const part of parts) expect(err.message).toContain(part);
      expect(err.message).not.toContain("[object Object]");
    }, 40000);
  }

  test("a worker error event with a value that is not an Error gives a readable message", async () => {
    const fake = new EventEmitter() as EventEmitter & { terminate: () => Promise<number> };
    fake.terminate = async () => 1;
    const promise = runInWorker(job("throws", "object"), {
      timeoutMs: 30000,
      maxMemoryMb: 256,
      createWorker: () => {
        queueMicrotask(() => fake.emit("error", { reason: "foreign failure" }));
        return fake as unknown as Worker;
      },
    });
    const err = await rejectionOf(promise);
    expect(err.code).toBe("E_INTERNAL");
    expect(err.message).toContain("foreign failure");
    expect(err.message).not.toContain("undefined");
  });
});

describe("the WebAssembly memory of a render is bounded by maxMemoryMb", () => {
  test("a growth past the limit rejects with E_LIMIT that names the limit", async () => {
    const err = await rejectionOf(runInWorker(job("wasm-grow", "256"), { timeoutMs: 30000, maxMemoryMb: 64 }));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toContain("64 MB");
    expect(err.message).toContain("WebAssembly");
  }, 40000);

  test("the growth that would pass the limit is refused, not the one after it", async () => {
    const err = await rejectionOf(runInWorker(job("wasm-grow", "80"), { timeoutMs: 30000, maxMemoryMb: 64 }));
    expect(err.code).toBe("E_LIMIT");
  }, 40000);

  test("a growth up to the limit passes (no false kill)", async () => {
    const out = await runInWorker(job("wasm-grow", "64"), { timeoutMs: 30000, maxMemoryMb: 64 });
    expect(Number(new TextDecoder().decode(out.bytes))).toBe(64 * 2 ** 20);
  }, 40000);

  test("a large growth under the default limit passes (no false kill)", async () => {
    const out = await runInWorker(job("wasm-grow", "1024"), { timeoutMs: 60000, maxMemoryMb: 2048 });
    expect(Number(new TextDecoder().decode(out.bytes))).toBe(1024 * 2 ** 20);
  }, 70000);
});

describe("the public render of the Graphviz case of the finding", () => {
  const child = join(import.meta.dir, "..", "support", "wasm-growth-child.mjs");
  const index = join(import.meta.dir, "..", "..", "src", "index.ts");
  /** Runs one case in its own process with its own temporary folder, and removes the folder. */
  function run(which: string, mb: number): { result: string; message: string; baseMb: number; peakMb: number } {
    const temp = mkdtempSync(join(tmpdir(), "scieng-wasm-limit-"));
    try {
      const out = spawnSync(process.execPath, [child, index, which, String(mb)], {
        encoding: "utf8",
        timeout: 150000,
        env: { ...process.env, TMP: temp, TEMP: temp, TMPDIR: temp },
      });
      expect(out.status, out.stdout + out.stderr.slice(0, 400)).toBe(0);
      return JSON.parse(out.stdout.trim().split("\n").pop()!);
    } finally {
      removeTempFolder(temp);
    }
  }

  test("the dense graph under a limit of 64 MB ends with E_LIMIT, and the host stays under 600 MB", () => {
    const out = run("dense", 64);
    expect(out.result).toBe("E_LIMIT");
    expect(out.message).toContain("64 MB");
    expect(out.peakMb).toBeLessThan(600);
  }, 160000);

  test("a wide graph that grows the WebAssembly memory renders under the default limit of 2048 MB (no false kill)", () => {
    expect(run("wide", 2048).result).toBe("OK");
  }, 160000);
});

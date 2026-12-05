// The contract of the public call (invariant I1 of the design):
// - each configuration value is checked in loadConfig, for its type, its finiteness and its range, from every source;
// - the request is read once, before a worker starts, and a bad shape rejects with E_INPUT;
// - render never throws synchronously and never rejects with an error that is not a RenderError;
// - each timer of src goes through src/timer.ts, which refuses a delay that Node would cut to 1 ms.
import { describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { makeAssetsFolder, realFiles } from "../support/assets-fixture.ts";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig, MIN_MAX_MEMORY_MB, type ConfigDeps } from "../../src/config.ts";
import { render } from "../../src/index.ts";
import { MAX_TIMER_MS, checkDelay } from "../../src/timer.ts";
import { JOB_PREFIX, runInWorker } from "../../src/worker/run.ts";
import { renderWithRegistry } from "../../src/core.ts";
import { rejection, rejectionOf, resolved } from "../support/rejections.ts";
import { withPrivateTmp } from "../support/private-tmp.ts";

const ISOLATED: Partial<ConfigDeps> = { env: {}, platform: "linux", homedir: "/home/u", readFile: async () => { throw Object.assign(new Error("ENOENT"), { code: "ENOENT" }); } };
const DOT = { type: "dot", format: "svg", source: "digraph{a->b}" } as const;

function withFile(json: object, env: Record<string, string> = {}): Partial<ConfigDeps> {
  return { ...ISOLATED, env: { SCIENG_CONFIG: "/c.json", ...env }, readFile: async () => JSON.stringify(json) };
}

describe("the range of each number key, from each source", () => {
  const cases: [string, number, number][] = [
    ["timeoutMs", 1, MAX_TIMER_MS],
    ["imageTimeoutMs", 1, MAX_TIMER_MS],
    ["maxMemoryMb", MIN_MAX_MEMORY_MB, Number.MAX_SAFE_INTEGER],
    ["maxSourceBytes", 1, Number.MAX_SAFE_INTEGER],
    ["maxImageBytes", 1, Number.MAX_SAFE_INTEGER],
    ["maxCadNodes", 1, Number.MAX_SAFE_INTEGER],
    ["maxCadFacets", 1, Number.MAX_SAFE_INTEGER],
    ["maxChemChars", 1, Number.MAX_SAFE_INTEGER],
    ["maxMathChars", 1, Number.MAX_SAFE_INTEGER],
    ["maxDrawingFacets", 1, Number.MAX_SAFE_INTEGER],
  ];
  for (const [key, low, high] of cases) {
    test(`${key} takes ${low} and ${high}, and refuses ${low - 1} and ${high + 1} with a message that names the bound`, async () => {
      expect((await resolved(loadConfig({ [key]: low }, ISOLATED)))[key as "timeoutMs"]).toBe(low);
      expect((await resolved(loadConfig({ [key]: high }, ISOLATED)))[key as "timeoutMs"]).toBe(high);
      for (const bad of [low - 1, high + 1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 1e300]) {
        const err = await rejectionOf(loadConfig({ [key]: bad }, ISOLATED));
        expect(err.code).toBe("E_CONFIG");
        expect(err.message).toContain(key);
        expect(err.message).toContain(`from ${low} to ${high}`);
      }
    });
  }

  test("a timeoutMs over 2^31-1 is refused from the call option, the environment and the file", async () => {
    for (const value of [2147483648, 3_000_000_000, 4294967296]) {
      expect((await rejectionOf(loadConfig({ timeoutMs: value }, ISOLATED))).message).toMatch(/^call option: timeoutMs/);
      expect((await rejectionOf(loadConfig({}, { ...ISOLATED, env: { SCIENG_TIMEOUT_MS: String(value) } }))).message).toMatch(/^SCIENG_TIMEOUT_MS: timeoutMs/);
      expect((await rejectionOf(loadConfig({}, withFile({ timeoutMs: value })))).message).toMatch(/^\/c\.json: timeoutMs/);
    }
  });

  test("a bad value of a lower source rejects even when a higher source overrides it, in every order", async () => {
    // file bad, env good, call good
    expect((await rejectionOf(loadConfig({ timeoutMs: 1000 }, withFile({ timeoutMs: 2 ** 32 }, { SCIENG_TIMEOUT_MS: "1000" })))).code).toBe("E_CONFIG");
    // env bad, file good, call good
    expect((await rejectionOf(loadConfig({ timeoutMs: 1000 }, withFile({ timeoutMs: 1000 }, { SCIENG_TIMEOUT_MS: "4294967296" })))).code).toBe("E_CONFIG");
    // call bad, the rest good
    expect((await rejectionOf(loadConfig({ timeoutMs: 2 ** 32 }, withFile({ timeoutMs: 1000 }, { SCIENG_TIMEOUT_MS: "1000" })))).code).toBe("E_CONFIG");
    // the heap floor, from the environment
    expect((await rejectionOf(loadConfig({}, { ...ISOLATED, env: { SCIENG_MAX_MEMORY_MB: String(MIN_MAX_MEMORY_MB - 1) } }))).message).toContain(`from ${MIN_MAX_MEMORY_MB}`);
  });

  test("the heap floor is 16 MB: Node ends the whole process at 1 and 2 MB, and rejects cleanly from 3 MB", () => {
    expect(MIN_MAX_MEMORY_MB).toBe(16);
  });
});

describe("the shape of the configuration argument", () => {
  test("an unknown call option key rejects with E_CONFIG and names the key", async () => {
    const err = await rejectionOf(loadConfig({ timeoutms: 1 } as never, ISOLATED));
    expect(err.code).toBe("E_CONFIG");
    expect(err.message).toContain("timeoutms");
  });

  for (const [name, value] of [["a number", 5], ["a string", "x"], ["an array", []], ["null", null]] as const) {
    test(`a configuration that is ${name} rejects with E_CONFIG`, async () => {
      expect((await rejectionOf(loadConfig(value as never, ISOLATED))).code).toBe("E_CONFIG");
    });
  }
});

describe("the shape of the request, through the public render", () => {
  const bad: [string, () => unknown][] = [
    ["null", () => null],
    ["a string", () => "x"],
    ["an array", () => []],
    ["a request whose getter throws", () => ({ get type(): string { throw new Error("boom"); }, format: "svg", source: "" })],
    ["options that are a number", () => ({ ...DOT, options: 5 })],
    ["options that are true", () => ({ ...DOT, options: true })],
    ["options that are an array", () => ({ ...DOT, options: [] })],
    ["options that hold a function", () => ({ ...DOT, options: { f() {} } })],
    ["options that hold a symbol", () => ({ ...DOT, options: { s: Symbol("x") } })],
    ["options whose getter throws", () => ({ ...DOT, options: { get scale(): number { throw new Error("boom"); } } })],
  ];
  for (const [name, make] of bad) {
    test(`${name} rejects with E_INPUT, never throws synchronously, and leaves no job folder`, async () => {
      // A private temporary folder holds only the job folders of this call, so a parallel render cannot change the count.
      await withPrivateTmp(async (folder) => {
        let promise: Promise<unknown> | undefined;
        expect(() => {
          promise = render(make() as never, { timeoutMs: 20000 });
        }).not.toThrow();
        const err = await rejectionOf(promise!);
        expect(err.code).toBe("E_INPUT");
        expect(readdirSync(folder).filter((n) => n.startsWith(JOB_PREFIX))).toEqual([]);
      });
    });
  }

  test("a configuration that is not an object rejects with E_CONFIG through render", async () => {
    expect((await rejectionOf(render(DOT, 5 as never))).code).toBe("E_CONFIG");
  });

  test("a png scale that gives less than one pixel rejects with E_INPUT that names the option, and one that gives one pixel renders", async () => {
    const scratch = mkdtempSync(join(tmpdir(), "scieng-scale-"));
    try {
      const assetsUrl = makeAssetsFolder(scratch, "assets", realFiles());
      const png = (scale: number) => render({ type: "dot", format: "png", source: "digraph{a->b}", options: { scale } }, { timeoutMs: 30000, assetsUrl });
      const err = await rejectionOf(png(1e-6));
      expect(err.code).toBe("E_INPUT");
      expect(err.message).toContain("scale");
      expect((await resolved(png(0.02))).mime).toBe("image/png");
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }, 60000);
});

describe("the timer helper", () => {
  test("it takes 0 and 2^31-1 and refuses every other delay", () => {
    expect(checkDelay(0)).toBe(0);
    expect(checkDelay(MAX_TIMER_MS)).toBe(MAX_TIMER_MS);
    expect(MAX_TIMER_MS).toBe(2147483647);
    for (const bad of [-1, MAX_TIMER_MS + 1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(rejection(() => checkDelay(bad)).code).toBe("E_INTERNAL");
    }
  });

  test("no file of src starts a timer except through src/timer.ts", () => {
    const root = join(import.meta.dir, "..", "..", "src");
    const pattern = /\bsetTimeout\s*\(|\bsetInterval\s*\(|AbortSignal\.timeout\s*\(|timers\/promises/;
    // Page JavaScript runs in the browser, not in Node: a line that is part of a string sent to the page is not a Node timer.
    const PAGE_SCRIPT = /^\s*"new Promise\(\(resolve\) => \{ const poll = /;
    const hits: string[] = [];
    for (const file of readdirSync(root, { recursive: true }) as string[]) {
      if (!file.endsWith(".ts") || file.replaceAll("\\", "/") === "timer.ts") continue;
      readFileSync(join(root, file), "utf8").split("\n").forEach((line, i) => {
        if (pattern.test(line) && !PAGE_SCRIPT.test(line) && !/^\s*(\/\/|\*)/.test(line)) hits.push(`${file}:${i + 1}`);
      });
    }
    expect(hits).toEqual([]);
  });
});

describe("the last net of the render", () => {
  test("a thrown value that is not a RenderError maps to E_INTERNAL with its message", async () => {
    const registry = new Proxy({}, { get: () => { throw new TypeError("a broken registry"); } });
    const err = await rejectionOf(renderWithRegistry(DOT, {}, registry as never, ISOLATED));
    expect(err.code).toBe("E_INTERNAL");
    expect(err.message).toContain("a broken registry");
  });

  test("a worker that cannot start rejects with E_INTERNAL and leaves no job folder", async () => {
    await withPrivateTmp(async (folder) => {
      const job = { moduleUrl: "file:///none.js", backend: "none", request: { type: "dot", format: "svg", source: "", options: {}, settings: {} } };
      let promise: Promise<unknown> | undefined;
      expect(() => {
        promise = runInWorker(job as never, { timeoutMs: 1000, maxMemoryMb: 64, createWorker: () => { throw new Error("no worker"); } });
      }).not.toThrow();
      const err = await rejectionOf(promise!);
      expect(err.code).toBe("E_INTERNAL");
      expect(err.message).toContain("no worker");
      expect(readdirSync(folder).filter((n) => n.startsWith(JOB_PREFIX))).toEqual([]);
    });
  });
});

test("a request that is not an object names the shape that render needs", async () => {
  for (const value of [null, "x", [], 5]) {
    expect((await rejectionOf(render(value as never))).message).toBe("the request must be an object with type, format and source");
  }
});

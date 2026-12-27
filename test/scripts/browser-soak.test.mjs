// The soak of the browser start (scripts/browser-soak.mjs) and its workflow (.github/workflows/browser-soak.yml).
import { afterEach, describe, expect, test } from "bun:test";
import { writeFileSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { makeBrowserMeasure, DEFAULTS, main, parseOptions, percentile, renderSummary, runSoak, summarize } from "../../scripts/browser-soak.mjs";
import * as render from "../../src/browser/render.ts";
import { stepsOf, usesOf } from "../support/workflow-policy.mjs";

const repo = resolve(import.meta.dir, "..", "..");
const SCRIPT = join(repo, "scripts", "browser-soak.mjs");

const made = { files: [], folders: [] };
afterEach(() => {
  for (const file of made.files.splice(0)) unlinkSync(file);
  for (const folder of made.folders.splice(0)) rmdirSync(folder);
});
const tempFolder = () => {
  const folder = mkdtempSync(join(tmpdir(), "browser-soak-"));
  made.folders.push(folder);
  return folder;
};

const here = process.execPath;
const env = { SCIENG_BROWSER: here };

describe("percentile", () => {
  test("it is the nearest rank of a sorted list, and null for an empty list", () => {
    const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect([50, 90, 99, 100].map((p) => percentile(ten, p))).toEqual([5, 9, 10, 10]);
    expect(percentile([7], 50)).toBe(7);
    expect(percentile([], 50)).toBeNull();
  });
});

describe("summarize", () => {
  const records = [
    { index: 1, ok: true, spawnToPortMs: 300, portToSocketMs: 20 },
    { index: 2, ok: true, spawnToPortMs: 100, portToSocketMs: 10 },
    { index: 3, ok: false, step: "socket", error: "no open | in time", spawnToPortMs: 250 },
    { index: 4, ok: true, spawnToPortMs: 2000, portToSocketMs: 30 },
  ];

  test("it counts the starts and takes the percentiles over the starts that worked only", () => {
    const s = summarize(records);
    expect([s.starts, s.ok, s.failed]).toEqual([4, 3, 1]);
    expect(s.metrics.spawnToPortMs).toEqual({ count: 3, min: 100, p50: 300, p90: 2000, p99: 2000, max: 2000 });
    expect(s.metrics.portToSocketMs).toEqual({ count: 3, min: 10, p50: 20, p90: 30, p99: 30, max: 30 });
  });

  test("it lists each failed start with its step, its error and the time that it had", () => {
    expect(summarize(records).failures).toEqual([{ index: 3, step: "socket", error: "no open | in time", spawnToPortMs: 250, waitMs: null, browserState: "-" }]);
  });

  test("a run with no start that worked has no number, and no error", () => {
    const s = summarize([{ index: 1, ok: false, step: "port", error: "x" }]);
    expect(s.metrics.spawnToPortMs).toEqual({ count: 0, min: null, p50: null, p90: null, p99: null, max: null });
    expect(s.failures[0].spawnToPortMs).toBeNull();
  });
});

describe("renderSummary", () => {
  test("it gives the counts, one row for each step and the failed starts, and it keeps a bar of the error out of the table", () => {
    const text = renderSummary(summarize([
      { index: 1, ok: true, spawnToPortMs: 100.4, portToSocketMs: 10 },
      { index: 2, ok: false, step: "socket", error: "a | b\nc", spawnToPortMs: 90 },
    ]), { label: "bun on win32" });
    expect(text).toContain("## Browser soak: bun on win32");
    expect(text).toContain("2 starts, 1 worked, 1 failed.");
    expect(text).toContain("| spawn to port | 100 | 100 | 100 | 100 | 100 |");
    expect(text).toContain("| port to socket | 10 | 10 | 10 | 10 | 10 |");
    expect(text).toContain("| 2 | socket | 90 | - | - | a / b c |");
  });

  test("a run with no failed start says so", () => {
    expect(renderSummary(summarize([{ index: 1, ok: true, spawnToPortMs: 1, portToSocketMs: 1 }]), { label: "x" })).toContain("No start failed.");
  });

  test("the first start and the first start that worked stay distinct", () => {
    const summary = summarize([
      { index: 1, ok: false, step: "port", error: "late", waitMs: 60001, browserState: "running" },
      { index: 2, ok: true, spawnToPortMs: 4500, portToSocketMs: 850 },
      { index: 3, ok: true, spawnToPortMs: 200, portToSocketMs: 20 },
    ]);
    const report = renderSummary(summary, { label: "test" });
    expect(report).toContain("First start failed at the port step.");
    expect(report).toContain("First successful start (2) took 4500 ms to the port and 850 ms from the port to the socket.");
  });
});

describe("runSoak", () => {
  test("it measures each start in order, one after the other, and gives each record to the caller", async () => {
    let running = 0;
    let overlap = false;
    const seen = [];
    const records = await runSoak(3, async (index) => {
      running += 1;
      overlap ||= running > 1;
      await new Promise((done) => setTimeout(done, 1));
      running -= 1;
      return { spawnToPortMs: index * 10, portToSocketMs: index };
    }, (record) => seen.push(record.index));
    expect(overlap).toBe(false);
    expect(records.map((r) => [r.index, r.ok, r.spawnToPortMs])).toEqual([[1, true, 10], [2, true, 20], [3, true, 30]]);
    expect(seen).toEqual([1, 2, 3]);
  });

  test("a start that throws is a failed record with its step and error, and the run goes on", async () => {
    const records = await runSoak(3, async (index) => {
      if (index === 2) throw Object.assign(new Error("the socket did not open"), { step: "socket", times: { spawnToPortMs: 55 } });
      if (index === 3) throw new Error("plain");
      return { spawnToPortMs: 1, portToSocketMs: 1 };
    });
    expect(records[1]).toEqual({ index: 2, ok: false, step: "socket", error: "the socket did not open", spawnToPortMs: 55 });
    expect(records[2]).toEqual({ index: 3, ok: false, step: "unknown", error: "plain" });
    expect(records.map((r) => r.ok)).toEqual([true, false, false]);
  });
});

describe("parseOptions", () => {
  test("it takes the browser and the number of starts from the arguments, else from the variables, else the default", () => {
    expect(parseOptions(["--browser=/b", "--starts=7"], {}).starts).toBe(7);
    expect(parseOptions(["--browser=/b"], { SOAK_STARTS: "9" }).starts).toBe(9);
    expect(parseOptions([], { SCIENG_BROWSER: "/env" }).starts).toBe(200);
    expect(parseOptions([], { SCIENG_BROWSER: "/env" })).toMatchObject({ browser: "/env", starts: DEFAULTS.starts, stepTimeoutMs: DEFAULTS.stepTimeoutMs, pollMs: DEFAULTS.pollMs, out: null, summary: null });
    expect(parseOptions(["--browser=/arg"], { SCIENG_BROWSER: "/env" }).browser).toBe("/arg");
  });

  test("it refuses a missing browser, an unknown option, and a number that is not a whole number of at least 1", () => {
    expect(() => parseOptions([], {})).toThrow(/no browser/);
    expect(() => parseOptions(["--browser=/b", "--bogus=1"], {})).toThrow(/unknown option --bogus=1/);
    expect(() => parseOptions(["--browser=/b", "--starts=0"], {})).toThrow(/--starts must be a whole number of at least 1, got 0/);
    expect(() => parseOptions(["--browser=/b", "--starts=2.5"], {})).toThrow(/got 2\.5/);
    expect(() => parseOptions(["--browser=/b", "--step-timeout-ms=abc"], {})).toThrow(/--step-timeout-ms must be/);
    expect(() => parseOptions(["--browser=/b", "--poll-ms=0"], {})).toThrow(/--poll-ms must be/);
  });
});

describe("main", () => {
  test("it writes one line of JSON for each start and the summary, and it exits 0 when each start worked", async () => {
    const folder = tempFolder();
    const out = join(folder, "soak.ndjson");
    const summary = join(folder, "summary.md");
    made.files.push(out, summary);
    const image = { ImageOS: "win25", ImageVersion: "20261103.298.1" };
    const code = await main([`--starts=3`, `--out=${out}`, `--summary=${summary}`, "--label=test"], { ...env, ...image }, {
      engine: {},
      measure: async (index) => ({ spawnToPortMs: index, portToSocketMs: 1 }),
    });
    expect(code).toBe(0);
    const lines = readFileSync(out, "utf8").trim().split("\n").map((line) => JSON.parse(line));
    expect(lines.map((l) => [l.index, l.ok])).toEqual([[1, true], [2, true], [3, true]]);
    const report = readFileSync(summary, "utf8");
    expect(report).toContain("## Browser soak: test");
    expect(report).toContain(`bun ${Bun.version}`);
    expect(report).toContain("win25 20261103.298.1");
    expect(report).toContain("First successful start (1) took 1 ms to the port and 1 ms from the port to the socket.");
  });

  test("it exits 1 when a start failed, and it still writes each record", async () => {
    const folder = tempFolder();
    const out = join(folder, "soak.ndjson");
    made.files.push(out);
    const code = await main([`--starts=2`, `--out=${out}`], env, {
      engine: {},
      measure: async (index) => {
        if (index === 2) throw Object.assign(new Error("boom"), { step: "port" });
        return { spawnToPortMs: 1, portToSocketMs: 1 };
      },
    });
    expect(code).toBe(1);
    expect(readFileSync(out, "utf8").trim().split("\n")).toHaveLength(2);
  });

  test("a browser that does not exist exits 2 with the path", async () => {
    expect(await main(["--browser=/no/such/browser", "--starts=1"], {}, { engine: {}, measure: async () => ({}) })).toBe(2);
  });

  test("a built package that is missing exits 2 and names the folder, through the command line", () => {
    const folder = tempFolder();
    const r = spawnSync(process.execPath, [SCRIPT, `--browser=${here}`, "--starts=1", `--dist=${folder}`], { encoding: "utf8", timeout: 60000 });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("no built package");
    expect(r.stderr).toContain("bun run build");
  }, 60000);
});

describe("the soak workflow", () => {
  const text = readFileSync(join(repo, ".github", "workflows", "browser-soak.yml"), "utf8").replace(/\r\n/g, "\n");
  const code = text.split("\n").filter((line) => !/^\s*#/.test(line)).join("\n");

  test("it runs on a schedule and on demand, and an input sets the number of starts, 200 by default", () => {
    expect(code).toMatch(/^on:\n {2}schedule:/m);
    expect(code).toContain("workflow_dispatch:");
    expect(code).toMatch(/starts:\n(?: {6,}.*\n)*? {8}default: '?200'?/);
  });

  test("it runs each runtime on windows-latest, and it starts the soak with the input", () => {
    expect(code).toContain("runs-on: windows-latest");
    expect(code).toMatch(/runtime: \[bun, node\]/);
    expect(code).toContain("scripts/browser-soak.mjs");
    // The input goes through the environment, never into the text of the shell command.
    expect(code).toContain("SOAK_STARTS: ${{ inputs.starts || '200' }}");
    expect(code).not.toMatch(/run:[^\n]*inputs\./);
  });

  test("it needs no secret and takes the read permission only", () => {
    expect(code).not.toContain("secrets.");
    expect(code).toMatch(/^permissions:\n {2}contents: read$/m);
    expect(code).toContain("persist-credentials: false");
  });

  test("it builds the package, writes the summary of the job and keeps the numbers of each start as an artifact", () => {
    const steps = stepsOf(text).map((step) => step.text);
    expect(steps.some((s) => /bun run build/.test(s))).toBe(true);
    expect(steps.some((s) => /GITHUB_STEP_SUMMARY/.test(s))).toBe(true);
    expect(usesOf(text).map((u) => u.value).some((v) => v.startsWith("actions/upload-artifact@"))).toBe(true);
    expect(code).toContain("if: always()");
  });
});

describe("failed start measurements", () => {
  for (const mode of ["socket", "exit", "signal", "port", "spawn"]) {
    test(`the ${mode} failure keeps the elapsed wait and the process state before cleanup`, async () => {
      const profile = tempFolder();
      const child = {
        once(event, listener) { if (mode === "spawn" && event === "error") listener(new Error("cannot spawn")); },
        exitCode: mode === "exit" ? 7 : null, signalCode: mode === "signal" ? "SIGTERM" : null,
      };
      if (mode === "socket") {
        const file = join(profile, "DevToolsActivePort");
        made.files.push(file);
        writeFileSync(file, "9222\n/devtools/browser/test");
      }
      const engine = {
        watchChild: render.watchChild, waitForBrowser: render.waitForBrowser,
        makeProfile: () => profile, startRefusingProxy: () => ({ port: 1, close() {} }),
        forcedBrowserFlags: () => [], browserEnv: () => ({}), launchBrowser: () => child,
        connectCdp() { throw new Error("socket timed out"); },
        killTree() { child.exitCode = 99; }, waitForExit() { return true; }, removeProfile() {},
      };
      const measure = makeBrowserMeasure(engine, { browser: here, stepTimeoutMs: mode === "socket" ? 5000 : 1, pollMs: 1, removeMs: 1 });
      const [record] = await runSoak(1, measure);
      const step = mode === "socket" || mode === "spawn" ? mode : "port";
      const state = mode === "exit" ? "exit 7" : mode === "signal" ? "signal SIGTERM" : "running";
      expect(record).toMatchObject({ ok: false, step, browserState: state });
      expect(record.waitMs).toBeGreaterThanOrEqual(0);
      if (mode === "port") {
        expect(record.code).toBe("E_TIMEOUT");
        expect(record.error).toContain("the port file never existed");
      }
      if (mode === "signal") expect(record.error).toContain("SIGTERM");
      if (mode === "socket") expect(record.spawnToPortMs).toBeGreaterThanOrEqual(0);
      else expect(record.spawnToPortMs).toBeUndefined();
      const summary = summarize([record]);
      expect(summary.metrics.portToSocketMs.count).toBe(0);
      expect(renderSummary(summary, { label: "test" })).toContain(`| ${Math.round(record.waitMs)} | ${state} |`);
      expect(child.exitCode).toBe(99);
    });
  }

  test("cleanup failures cannot hide a socket failure or stop the remaining cleanup", async () => {
    const cleanup = [];
    const child = { once() {}, exitCode: null, signalCode: null };
    const engine = {
      makeProfile: tempFolder, startRefusingProxy: () => ({ port: 1, close() { cleanup.push("proxy"); } }),
      forcedBrowserFlags: () => [], browserEnv: () => ({}), launchBrowser: () => child,
      watchChild: render.watchChild,
      waitForBrowser: () => "ws://127.0.0.1:9222/devtools/browser/test",
      connectCdp() { throw new Error("socket timed out"); },
      killTree() { cleanup.push("kill"); child.exitCode = 99; throw new Error("kill failed"); },
      waitForExit() { cleanup.push("exit"); return true; },
      removeProfile() { cleanup.push("profile"); throw new Error("profile held"); },
    };
    const [record] = await runSoak(1, makeBrowserMeasure(engine, { browser: here, stepTimeoutMs: 100, pollMs: 1, removeMs: 1 }));
    expect(cleanup).toEqual(["kill", "exit", "proxy", "profile"]);
    expect(record).toMatchObject({ ok: false, step: "socket", browserState: "running", error: "socket timed out", cleanupError: "kill failed; profile held" });
    expect(record.waitMs).toBeGreaterThanOrEqual(0);
    expect(record.spawnToPortMs).toBeGreaterThanOrEqual(0);
    expect(renderSummary(summarize([record]), { label: "test" })).toContain("kill failed; profile held");
  });

  test("a browser that does not exit after a successful start fails at cleanup", async () => {
    const engine = {
      makeProfile: tempFolder, startRefusingProxy: () => ({ port: 1, close() {} }),
      forcedBrowserFlags: () => [], browserEnv: () => ({}), launchBrowser: () => ({ once() {}, exitCode: null, signalCode: null }),
      watchChild: render.watchChild,
      waitForBrowser: () => "ws://127.0.0.1:9222/devtools/browser/test",
      connectCdp: () => ({ close() {} }), killTree() {}, waitForExit() { return false; }, removeProfile() {},
    };
    const [record] = await runSoak(1, makeBrowserMeasure(engine, { browser: here, stepTimeoutMs: 100, pollMs: 1, removeMs: 1 }));
    expect(record).toMatchObject({ ok: false, step: "cleanup", error: "the browser did not exit" });
    expect(record.portToSocketMs).toBeGreaterThanOrEqual(0);
  });
});

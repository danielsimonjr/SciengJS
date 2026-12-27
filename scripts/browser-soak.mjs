#!/usr/bin/env node
// Soak of the browser start. It starts the browser many times, one after the other, with the flags and the profile
// folder of a render. For each start it records two times: the time from the spawn to the DevTools port file
// (spawn-to-port), and the time from the port file to the open DevTools socket (port-to-socket). It does not render a
// page and it changes no limit of the engine. The numbers show where a rare stall of the start sits.
//
// Usage: node scripts/browser-soak.mjs --browser=<executable> [--starts=<n>] [--dist=<folder>] [--out=<ndjson file>]
//          [--summary=<markdown file>] [--step-timeout-ms=<ms>] [--poll-ms=<ms>] [--label=<text>]
// Each option has an environment variable: SCIENG_BROWSER, SOAK_STARTS, SCIENG_DIST, SOAK_OUT, SOAK_SUMMARY,
// SOAK_STEP_TIMEOUT_MS, SOAK_POLL_MS and SOAK_LABEL. The built package (bun run build) must exist in the dist folder.
// Exit codes: 0 every start worked, 1 at least one start failed, 2 the options or the built package are wrong.
import { appendFileSync, existsSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

/** The defaults. They are the only place that holds a value of the soak. */
export const DEFAULTS = Object.freeze({ starts: 200, stepTimeoutMs: 60000, pollMs: 10, removeMs: 15000 });

/** The metrics of a start, in the order of the summary. */
export const METRICS = Object.freeze([
  { key: "spawnToPortMs", title: "spawn to port" },
  { key: "portToSocketMs", title: "port to socket" },
]);

/** A problem with the options or with the setup. The command prints it and exits 2. */
export class SoakError extends Error {}

/** The nearest-rank percentile of a list that is sorted from small to large. `null` for an empty list. */
export function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1];
}

/** The summary of a list of records: the counts, and for each metric the percentiles over the starts that worked. */
export function summarize(records) {
  const ok = records.filter((r) => r.ok);
  const metrics = {};
  for (const { key } of METRICS) {
    const sorted = ok.map((r) => r[key]).sort((a, b) => a - b);
    metrics[key] = {
      count: sorted.length,
      min: sorted[0] ?? null,
      p50: percentile(sorted, 50),
      p90: percentile(sorted, 90),
      p99: percentile(sorted, 99),
      max: sorted.at(-1) ?? null,
    };
  }
  return {
    starts: records.length,
    ok: ok.length,
    failed: records.length - ok.length,
    first: records[0],
    firstSuccess: ok[0],
    metrics,
    failures: records.filter((r) => !r.ok).map((r) => ({
      index: r.index, step: r.step, error: [r.code, r.error, r.cleanupError && `(cleanup: ${r.cleanupError})`].filter(Boolean).join(" "),
      spawnToPortMs: r.spawnToPortMs ?? null, waitMs: r.waitMs ?? null, browserState: r.browserState ?? "-",
    })),
  };
}

const fixed = (ms) => (ms === null ? "-" : `${Math.round(ms)}`);

/** The summary as a Markdown text for the job summary of a workflow. */
export function renderSummary(summary, meta) {
  const lines = [
    `## Browser soak: ${meta.label}`,
    "",
    `${summary.starts} starts, ${summary.ok} worked, ${summary.failed} failed. Times in milliseconds.`,
  ];
  if (meta.runtime) lines.push(`Runtime: ${meta.runtime}.${meta.image ? ` Runner image: ${meta.image}.` : ""}`);
  if (summary.first && !summary.first.ok) lines.push(`First start failed at the ${summary.first.step} step.`);
  const first = summary.firstSuccess;
  if (first) lines.push(`First successful start (${first.index}) took ${fixed(first.spawnToPortMs)} ms to the port and ${fixed(first.portToSocketMs)} ms from the port to the socket.`);
  lines.push(
    "",
    "| step | min | p50 | p90 | p99 | max |",
    "|---|---|---|---|---|---|",
  );
  for (const { key, title } of METRICS) {
    const m = summary.metrics[key];
    lines.push(`| ${title} | ${fixed(m.min)} | ${fixed(m.p50)} | ${fixed(m.p90)} | ${fixed(m.p99)} | ${fixed(m.max)} |`);
  }
  lines.push("");
  if (summary.failures.length === 0) lines.push("No start failed.");
  else {
    lines.push("| start | failed step | spawn to port (ms) | failed wait (ms) | browser | error |", "|---|---|---|---|---|---|");
    for (const f of summary.failures) lines.push(`| ${f.index} | ${f.step} | ${fixed(f.spawnToPortMs)} | ${fixed(f.waitMs)} | ${f.browserState} | ${String(f.error).replace(/\|/g, "/").replace(/\s+/g, " ")} |`);
  }
  lines.push("");
  return lines.join("\n");
}

/** Reads the options from the arguments and the environment. An unknown option, a missing browser or a bad number is an error. */
export function parseOptions(argv, env) {
  const known = new Set(["browser", "starts", "dist", "out", "summary", "step-timeout-ms", "poll-ms", "label"]);
  const given = {};
  for (const arg of argv) {
    const m = /^--([a-z-]+)=(.*)$/.exec(arg);
    if (m === null || !known.has(m[1])) throw new SoakError(`unknown option ${arg}`);
    given[m[1]] = m[2];
  }
  const pick = (name, variable) => given[name] ?? env[variable];
  const whole = (name, variable, fallback, minimum) => {
    const raw = pick(name, variable);
    if (raw === undefined || raw === "") return fallback;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < minimum) throw new SoakError(`--${name} must be a whole number of at least ${minimum}, got ${raw}`);
    return value;
  };
  const browser = pick("browser", "SCIENG_BROWSER");
  if (browser === undefined || browser === "") throw new SoakError("no browser: give --browser or set SCIENG_BROWSER");
  return {
    browser,
    starts: whole("starts", "SOAK_STARTS", DEFAULTS.starts, 1),
    stepTimeoutMs: whole("step-timeout-ms", "SOAK_STEP_TIMEOUT_MS", DEFAULTS.stepTimeoutMs, 1),
    pollMs: whole("poll-ms", "SOAK_POLL_MS", DEFAULTS.pollMs, 1),
    dist: resolve(pick("dist", "SCIENG_DIST") ?? join(HERE, "..", "dist")),
    out: pick("out", "SOAK_OUT") ?? null,
    summary: pick("summary", "SOAK_SUMMARY") ?? null,
    label: pick("label", "SOAK_LABEL") ?? `${typeof globalThis.Bun !== "undefined" ? "bun" : "node"} on ${process.platform}`,
  };
}

/**
 * Runs `measure` once for each start, one after the other. `measure(index)` returns the times of the start, or throws an
 * error that names the failed step in its `step` property. A failed start is a record and the run goes on.
 */
export async function runSoak(starts, measure, onRecord = () => {}) {
  const records = [];
  for (let index = 1; index <= starts; index += 1) {
    let record;
    try {
      record = { index, ok: true, ...(await measure(index)) };
    } catch (error) {
      record = { index, ok: false, step: error.step ?? "unknown", error: error.message, ...(error.times ?? {}) };
    }
    records.push(record);
    onRecord(record);
  }
  return records;
}

/** A failed step of one start, with the times that exist at that point. */
function stepError(step, message, times = {}) {
  return Object.assign(new Error(message), { step, times });
}

/** Loads the parts of the built package that the start needs. */
async function loadEngine(dist) {
  const load = async (name) => {
    const file = join(dist, "browser", name);
    if (!existsSync(file)) throw new SoakError(`no built package: ${file} is missing; run bun run build first`);
    return import(pathToFileURL(file).href);
  };
  const [launcher, flags, profile, proxy, cdp, render] = await Promise.all(["launcher.js", "flags.js", "profile.js", "proxy.js", "cdp.js", "render.js"].map(load));
  return { ...launcher, ...flags, ...profile, ...proxy, ...cdp, ...render };
}

/** The measure of one real start. The start is the start of a render: same flags, same profile folder, same environment. */
export function makeBrowserMeasure(engine, options) {
  const { browser, stepTimeoutMs, pollMs } = options;
  const isWindows = process.platform === "win32";
  return async function measure() {
    const profile = engine.makeProfile();
    let proxy;
    let child;
    let cdp;
    let times;
    let failure;
    try {
      proxy = await engine.startRefusingProxy();
      const t0 = performance.now();
      try {
        child = await engine.launchBrowser(browser, [...engine.forcedBrowserFlags({ profileDir: profile, proxyPort: proxy.port }), "about:blank"], {
          stdio: "ignore",
          windowsHide: true,
          detached: !isWindows,
          env: engine.browserEnv(profile),
        });
      } catch (err) {
        throw stepError("spawn", err.message, { code: err.code });
      }
      const state = engine.watchChild(child, browser);
      // Capture the state here. The cleanup below can change both the exit code and the signal.
      const browserState = () => state.code !== null ? `exit ${state.code}` : state.signal ? `signal ${state.signal}` : "running";
      const waiting = performance.now();
      let address;
      try {
        address = await engine.waitForBrowser(profile, state, Date.now() + stepTimeoutMs, Math.round(waiting - t0), pollMs);
      } catch (err) {
        throw stepError(state.error ? "spawn" : "port", err.message, { code: err.code, waitMs: performance.now() - waiting, browserState: browserState() });
      }
      const spawnToPortMs = performance.now() - t0;
      const t1 = performance.now();
      try {
        cdp = await engine.connectCdp(address, Date.now() + stepTimeoutMs);
      } catch (err) {
        throw stepError("socket", err.message, { code: err.code, spawnToPortMs, waitMs: performance.now() - t1, browserState: browserState() });
      }
      times = { spawnToPortMs, portToSocketMs: performance.now() - t1 };
    } catch (err) {
      failure = err;
    }

    // A failure of the cleanup must not replace the observations of the failed start.
    const problems = [];
    const clean = async (step) => {
      try { await step(); } catch (err) { problems.push(err.message); }
    };
    if (cdp) await clean(() => cdp.close());
    if (child) {
      await clean(() => engine.killTree(child));
      await clean(async () => {
        if (!(await engine.waitForExit(child, Date.now() + options.removeMs))) throw new Error("the browser did not exit");
      });
    }
    if (proxy) await clean(() => proxy.close());
    await clean(() => engine.removeProfile(profile, options.removeMs));
    if (problems.length) {
      const cleanupError = problems.join("; ");
      if (!failure) throw stepError("cleanup", cleanupError, times);
      failure.times = { ...failure.times, cleanupError };
    }
    if (failure) throw failure;
    return times;
  };
}

/** Runs the command. Returns the exit code. */
export async function main(argv, env = process.env, deps = {}) {
  let options;
  try {
    options = parseOptions(argv, env);
    if (!existsSync(options.browser)) throw new SoakError(`the browser does not exist: ${options.browser}`);
    const engine = deps.engine ?? (await loadEngine(options.dist));
    const measure = deps.measure ?? makeBrowserMeasure(engine, { ...options, removeMs: DEFAULTS.removeMs });
    if (options.out !== null) writeFileSync(options.out, "");
    const records = await runSoak(options.starts, measure, (record) => {
      if (options.out !== null) appendFileSync(options.out, `${JSON.stringify(record)}\n`);
      if (!record.ok) console.log(`Failed browser start: ${JSON.stringify(record)}`);
    });
    const summary = summarize(records);
    const runtime = globalThis.Bun ? `bun ${globalThis.Bun.version}` : `node ${process.version}`;
    const image = [env.ImageOS, env.ImageVersion].filter(Boolean).join(" ");
    const text = renderSummary(summary, { label: options.label, runtime, image });
    console.log(text);
    if (options.summary !== null) writeFileSync(options.summary, text);
    return summary.failed === 0 ? 0 : 1;
  } catch (error) {
    if (!(error instanceof SoakError)) throw error;
    console.error(`browser-soak: ${error.message}`);
    return 2;
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}

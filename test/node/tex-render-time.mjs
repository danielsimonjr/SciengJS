// The render-time gate of the tikz type. It runs under Node and under Bun against the BUILT package (dist/).
// It measures five things in one process, in turn, and judges four ratios between them (test/support/tex-render-gate.mjs):
//   kernel      a fixed piece of plain JavaScript work (the speed of the host)
//   ref         the warm TeX time of a minimal picture (the cost of the engine)
//   circuitTex  the warm TeX time of the sample of the budget file; circuitSvg is the time of its SVG step
//   load        the time to read, unpack and compile the core bundle (the first load)
// Each warm round runs kernel, ref and circuit one after the other, so a burst of load on the host changes all three of the round.
// The verdict never compares a time with a number of milliseconds. The calibrated ratios and the reasons for the margin are in the budget file.
//   SCIENG_TEX_BUNDLE_DIR    folder of the packed bundles (without it the gate skips with a printed reason)
//   SCIENG_TEX_BUDGET_FILE   budget file (default test/support/tex-render-budget.json)
//   SCIENG_TEX_TIME_REPORT   when set to 1, print the timings and the ratios and do not compare (used to calibrate a runtime)
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { render } from "../../dist/index.js";
import { TexTree, detectBundles, findBundle, loadBundleBytes, renderTex, unpackBundle, wrapSource } from "../../dist/tex/index.js";
import { judge, median, ratios } from "../support/tex-render-gate.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const bundleDir = process.env.SCIENG_TEX_BUNDLE_DIR;
if (!bundleDir) {
  console.log("SKIP test/node/tex-render-time.mjs: SCIENG_TEX_BUNDLE_DIR is not set. It names the folder that `node tools/tex/bundles.mjs pack` wrote.");
  process.exit(0);
}
const budgetFile = resolve(process.env.SCIENG_TEX_BUDGET_FILE ?? join(here, "..", "support", "tex-render-budget.json"));
const budget = JSON.parse(readFileSync(budgetFile, "utf8"));
const runtime = process.versions.bun ? "bun" : "node";
const key = `${process.platform}-${runtime}`;
const row = budget.runtimes[key];
const report = process.env.SCIENG_TEX_TIME_REPORT === "1";
if (!row && !report) {
  console.error(`FAIL: ${budgetFile} has no row for ${key}. Run the gate with SCIENG_TEX_TIME_REPORT=1 on this runtime and add the four ratios to the file.`);
  process.exit(1);
}

const source = readFileSync(join(here, "..", "corpus", "tikz", budget.sample), "utf8");
const cache = mkdtempSync(join(tmpdir(), "scieng-time-cache-"));
const bundleUrl = pathToFileURL(bundleDir).href + "/";
const cfg = { cacheDir: cache, texBundleUrl: bundleUrl, allowNetwork: "tex-bundles", timeoutMs: 120000 };
const ENGINE_FILES = new Set(["engine.wasm", "engine.symbols.json", "tex.pool", "scieng.fmt"]);

let sink = 0;
/** A fixed piece of plain JavaScript work. The result goes to a variable that the script reads at the end, so the work stays. */
function kernelMs() {
  const t = performance.now();
  let h = 0x811c9dc5;
  for (let i = 0; i < budget.kernelIterations; i++) h = Math.imul(h ^ i, 16777619) >>> 0;
  sink ^= h;
  return performance.now() - t;
}

const kernel = [];
const ref = [];
const circuitTex = [];
const circuitSvg = [];
const load = [];
const endToEnd = [];
let firstTex = 0;
try {
  // The first load: a new cache folder for each load, so each load reads the bundle from the folder of the bundles, checks it and unpacks it.
  let files;
  for (let i = 0; i < budget.loadRuns; i++) {
    const dir = mkdtempSync(join(tmpdir(), "scieng-time-load-"));
    try {
      kernel.push(kernelMs());
      const t = performance.now();
      files = unpackBundle(await loadBundleBytes(findBundle("core"), { cacheDir: dir, texBundleUrl: bundleUrl, allowNetwork: "tex-bundles", timeoutMs: 120000 }));
      await WebAssembly.compile(files.get("engine.wasm"));
      load.push(performance.now() - t);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  // The engine layer: the same calls as src/tex/stage.ts, with the core bundle loaded once.
  const tree = new TexTree();
  for (const [name, bytes] of files) if (!ENGINE_FILES.has(name)) tree.add(name, bytes);
  const engine = {
    module: await WebAssembly.compile(files.get("engine.wasm")),
    symbols: JSON.parse(new TextDecoder().decode(files.get("engine.symbols.json"))),
    pool: files.get("tex.pool"),
  };
  const format = { name: "scieng.fmt", bytes: files.get("scieng.fmt") };
  const wrapped = (text) => wrapSource(text, detectBundles(text).packages);
  const circuit = wrapped(source);
  const minimal = wrapped(budget.refSource);
  const run = (text) => renderTex({ engine, format, tree: tree.fork(), source: text, jobName: "job", timeoutMs: 120000 });
  firstTex = (await run(circuit)).texMs;
  await run(minimal);
  for (let i = 0; i < budget.warmRuns; i++) {
    kernel.push(kernelMs());
    ref.push((await run(minimal)).texMs);
    const c = await run(circuit);
    circuitTex.push(c.texMs);
    circuitSvg.push(c.svgMs);
  }
  // The public layer: render() end to end. Printed for the record; the gate does not compare it.
  for (let i = 0; i < 4; i++) {
    const t = performance.now();
    await render({ type: "tikz", format: "svg", source }, cfg);
    endToEnd.push(performance.now() - t);
  }
} finally {
  rmSync(cache, { recursive: true, force: true });
}
const measured = { kernel, ref, circuitTex, circuitSvg, load };
const fixed = (xs) => median(xs).toFixed(1);
console.log(
  `tex render time (${key}, ${process.versions.node}): kernel ${fixed(kernel)} ms, first load ${fixed(load)} ms, minimal picture ${fixed(ref)} ms, ` +
    `first TeX of the sample ${firstTex.toFixed(1)} ms, warm TeX ${fixed(circuitTex)} ms (min ${Math.min(...circuitTex).toFixed(1)}, max ${Math.max(...circuitTex).toFixed(1)}), ` +
    `warm SVG ${fixed(circuitSvg)} ms; render() end to end ${endToEnd.map((x) => x.toFixed(0)).join("/")} ms`,
);
const got = ratios(measured);
console.log(`ratios (${key}): pictureRatio ${got.picture.toFixed(3)}, engineRatio ${got.engine.toFixed(3)}, svgRatio ${got.svg.toFixed(4)}, loadRatio ${got.load.toFixed(3)}`);
if (report) {
  void sink;
  process.exit(0);
}

const verdict = judge(measured, row, budget);
for (const line of verdict.lines) console.log(line);
if (verdict.problems.length) {
  for (const problem of verdict.problems) console.error(`FAIL: ${problem}`);
  process.exit(1);
}
console.log("PASS");

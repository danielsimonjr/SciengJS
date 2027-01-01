// The browser gates of I4c. CI runs this file under Node 22 and under Bun, on each system. It renders through
// the built package (dist/), samples the browser process tree during each render, and checks three things:
// no socket of the tree leaves the host, no process carries the sandbox-off flag, and the screenshot arrives whole.
// A positive control proves that the socket sampler sees loopback sockets on this system.
// With GATE_REQUIRE_NETNS=1 (Linux, inside a network namespace with only loopback) it also checks that the
// namespace is real and that a negative render without the forced flags cannot load an external resource.
// Usage: SCIENG_BROWSER=<browser> [GATE_REQUIRE_NETNS=1] [SCIENG_DIST=<dist folder>] node test/node/browser-gates.mjs
import { execFile, spawn, spawnSync } from "node:child_process";
import { promisify } from "node:util";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createSampler, externalSockets, noSandboxAmong, rendererCount } from "./browser-probe.mjs";
import { checkCrashpadSamples, recordCrashpadSettings } from "../support/crashpad-settings.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const runtime = typeof globalThis.Bun !== "undefined" ? `bun ${globalThis.Bun.version}` : `node ${process.version}`;
const browser = process.env.SCIENG_BROWSER ?? "";
const requireNetns = process.env.GATE_REQUIRE_NETNS === "1";
const distDir = process.env.SCIENG_DIST ?? join(ROOT, "dist");
/** The default of the config key profileRemoveMs, in milliseconds. */
const PROFILE_REMOVE_MS = 15000;
const execFileAsync = promisify(execFile);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const failures = [];
// The least number of tree samples that must land during the large render. Override with GATE_MIN_LARGE_SAMPLES.
const minLargeSamples = Number(process.env.GATE_MIN_LARGE_SAMPLES ?? "5");
const sampler = createSampler();

function gate(name, ok, detail) {
  console.log(`GATE ${name} ${ok ? "PASS" : "FAIL"} ${JSON.stringify({ runtime, platform: process.platform, ...detail })}`);
  if (!ok) failures.push(name);
}

if (browser === "" || !existsSync(browser)) {
  console.error(`SCIENG_BROWSER does not name an existing browser: "${browser}"`);
  process.exit(1);
}
if (!existsSync(join(distDir, "browser", "render.js"))) {
  console.error(`no built package in ${distDir}: run bun run build first`);
  process.exit(1);
}
const { renderHtmlPage } = await import(pathToFileURL(join(distDir, "browser", "render.js")).href);

// The namespace is real when the only network interface is loopback.
if (requireNetns) {
  const interfaces = readdirSync("/sys/class/net").sort();
  gate("netns-loopback-only", interfaces.length === 1 && interfaces[0] === "lo", { interfaces });
}

// Positive control: a child process with a loopback socket must show up in the sampler. Without it, an empty
// socket list would prove nothing.
async function attributionControl() {
  const marker = `sciengjs-probe-${process.pid}-${Date.now()}`;
  // The child holds one connected loopback socket open until the gate kills it. Its own timer (120 s) is only a
  // backstop: a sampler slower than the child's lifetime must not turn the control into a false failure.
  // The child holds one connected loopback socket open until its timer ends. The connection must stay open:
  // ss and lsof list a connected socket with its owner, but a closed one (TIME-WAIT) has no owner.
  const code = 'const net=require("node:net");const peers=[];const s=net.createServer((c)=>{c.on("error",()=>{});peers.push(c);});s.listen(0,"127.0.0.1",()=>{const c=net.connect(s.address().port,"127.0.0.1");c.on("error",()=>{});setTimeout(()=>{c.destroy();for(const p of peers)p.destroy();s.close();},120000);});';
  const child = spawn(process.execPath, ["-e", code, marker], { stdio: ["ignore", "ignore", "inherit"] });
  let seen = null;
  const most = { processes: 0, loopbackSockets: 0 };
  try {
    const deadline = Date.now() + 60_000;
    while (seen === null && child.exitCode === null && Date.now() < deadline) {
      await sleep(250);
      const sample = await sampler.sample(marker);
      const loopback = sample.sockets.filter((socket) => externalSockets([socket]).length === 0);
      most.processes = Math.max(most.processes, sample.processes.length);
      most.loopbackSockets = Math.max(most.loopbackSockets, loopback.length);
      if (sample.processes.length > 0 && loopback.length > 0) seen = { processes: sample.processes.length, loopbackSockets: loopback.length };
    }
  } finally {
    child.kill();
  }
  gate("attribution-control", seen !== null, seen ?? { ...most, marker, childPid: child.pid, childExit: child.exitCode, childSignal: child.signalCode });
}

const NETWORK_PAGE = `<!DOCTYPE html><html><body><p id="drawing">x</p>
<img src="http://t4.sciengjs.invalid/image.png">
<script src="http://t4.sciengjs.invalid/script.js"></script></body></html>`;

// A page that fills a canvas of 2000 by 1500 CSS pixels with noise, so that the screenshot is large.
const BIG_PAGE = `<!DOCTYPE html><html><body style="margin:0"><canvas id="c" width="2000" height="1500"></canvas>
<script>
const c = document.getElementById("c").getContext("2d");
const img = c.createImageData(2000, 1500);
let s = 2463534242;
for (let i = 0; i < img.data.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; img.data[i] = s & 255; }
c.putImageData(img, 0, 0);
</script></body></html>`;

function pngSize(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** Renders one page and samples its browser tree until the render settles. The tree gate checks each sample. */
async function renderSampled(name, req) {
  const samples = [];
  let finished = false;
  let loop = Promise.resolve();
  const onProfile = (profile) => {
    loop = (async () => {
      while (!finished) {
        samples.push(await sampler.sample(profile));
        await sleep(100);
      }
    })();
  };
  let result;
  try {
    result = await renderHtmlPage({ ...req, browser, timeoutMs: 60000, profileRemoveMs: PROFILE_REMOVE_MS, onProfile });
  } finally {
    finished = true;
    await loop;
  }
  const processes = samples.flatMap((s) => s.processes);
  const external = samples.flatMap((s) => externalSockets(s.sockets));
  const loopback = samples.reduce((n, s) => n + s.sockets.length - externalSockets(s.sockets).length, 0);
  const sandboxOff = samples.flatMap((s) => noSandboxAmong(s.processes));
  const renderers = Math.max(0, ...samples.map((s) => rendererCount(s.processes)));
  const detail = { samples: samples.length, processesSeen: processes.length, renderers, loopbackSockets: loopback, external: external.map((s) => s.host), sandboxOff: sandboxOff.length };
  gate(`tree-${name}`, samples.length > 0 && (name !== "large-png" || (processes.length > 0 && samples.length >= minLargeSamples)) && external.length === 0 && sandboxOff.length === 0, detail);
  return { result, renderers };
}

await attributionControl();

const net = await renderSampled("network-png", { format: "png", html: NETWORK_PAGE, width: 400, height: 300, scale: 1 });
const netSize = pngSize(net.result.bytes);
gate("network-page-refused", net.result.blocked.length === 2 && netSize.width === 400 && netSize.height === 300, { blocked: net.result.blocked.length, ...netSize });
await renderSampled("network-pdf", { format: "pdf", html: NETWORK_PAGE, width: 400, height: 300, scale: 1 });
// A real pinned page. The page names the CDN address of the pinned Mermaid build, and the client answers that address
// from the copy in the package. The render needs no route off the host. In the namespace it passes only when the
// client serves the local copy, so the gate shows a render with the network off.
const { mermaidPageHtml } = await import(pathToFileURL(join(distDir, "browser", "page.js")).href);
const { MERMAID_CDN_URL } = await import(pathToFileURL(join(distDir, "browser", "pinned.js")).href);
const { pinnedMermaid } = await import(pathToFileURL(join(distDir, "mermaid", "browser.js")).href);
const { DEFAULT_ASSETS_URL } = await import(pathToFileURL(join(distDir, "config.js")).href);
const pinnedRender = await renderSampled("mermaid-pinned", {
  format: "svg",
  awaitDone: true,
  html: mermaidPageHtml("flowchart LR\nA --> B", MERMAID_CDN_URL),
  pinned: pinnedMermaid(DEFAULT_ASSETS_URL),
});
const pinnedSvg = Buffer.from(pinnedRender.result.bytes).toString("utf8");
gate("mermaid-pinned-offline", pinnedRender.result.blockedCount === 0 && pinnedSvg.includes("<svg"), { blocked: pinnedRender.result.blockedCount, bytes: pinnedRender.result.bytes.length });
const big = await renderSampled("large-png", { format: "png", html: BIG_PAGE, width: 2000, height: 1500, scale: 2 });
gate("large-tree-renderers", big.renderers > 0, { renderers: big.renderers });
const size = pngSize(big.result.bytes);
const iend = Buffer.from(big.result.bytes.subarray(big.result.bytes.length - 8, big.result.bytes.length - 4)).toString("latin1") === "IEND";
gate("large-png-whole", size.width === 4000 && size.height === 3000 && iend, { ...size, bytes: big.result.bytes.length, iend });

// The negative control: a browser with no forced flags loads no external image and no external script.
// It runs only in the namespace, where a failed load proves that the namespace has no route off the host.
if (requireNetns) {
  const profile = mkdtempSync(join(tmpdir(), "sciengjs-browser-negative-"));
  const page = `<!DOCTYPE html><html><body><img src="http://t4.sciengjs.invalid/image.png" onload="document.body.dataset.image='loaded'" onerror="document.body.dataset.image='failed'"><script src="http://t4.sciengjs.invalid/script.js" onload="document.body.dataset.script='loaded'" onerror="document.body.dataset.script='failed'"></script></body></html>`;
  const url = `data:text/html;base64,${Buffer.from(page).toString("base64")}`;
  const run = spawnSync(browser, ["--headless=new", "--disable-gpu", "--no-first-run", `--user-data-dir=${profile}`, "--dump-dom", "--virtual-time-budget=15000", url], { encoding: "utf8", timeout: 90000 });
  rmSync(profile, { recursive: true, force: true });
  const dom = run.stdout ?? "";
  gate("negative-control", dom.includes('data-image="failed"') && dom.includes('data-script="failed"'), { status: run.status, image: /data-image="(\w+)"/.exec(dom)?.[1] ?? "none", script: /data-script="(\w+)"/.exec(dom)?.[1] ?? "none" });
}

// The ends of a worker while its browser runs: the time limit of the parent, and a crash of the worker. After the settle,
// no process of this host is a zombie (an exited child whose exit nobody read), and no process names the job folder.
const { runInWorker, JOB_PREFIX } = await import(pathToFileURL(join(distDir, "worker", "run.js")).href);
const { listProcesses, isRunning } = await import(pathToFileURL(join(distDir, "browser", "processes.js")).href);

/** The child processes of this host that are zombies, from ps. Windows has no zombies, so the list is empty there. */
function zombieChildren() {
  if (process.platform === "win32") return [];
  const run = spawnSync("ps", ["-axo", "pid=,ppid=,stat=,args="], { encoding: "utf8" });
  return run.stdout
    .split("\n")
    .map((line) => /^\s*(\d+)\s+(\d+)\s+(\S+)\s*(.*)$/.exec(line))
    .filter((m) => m !== null && Number(m[2]) === process.pid && m[3].startsWith("Z"))
    .map((m) => ({ pid: Number(m[1]), args: m[4].slice(0, 120) }));
}

/** A crash handler process. A renderer names the handler in --crashpad-handler-pid, so that flag does not match. */
const CRASH_HANDLER = /chrome_crashpad_handler|--type=crashpad-handler/;

/** The crashpad handlers that run now, read without a block of the event loop, so that the render keeps running. */
async function crashpadHandlersAsync() {
  const run = process.platform === "win32"
    ? await execFileAsync("powershell", ["-NoProfile", "-NonInteractive", "-Command", "Get-CimInstance Win32_Process -Filter \"Name LIKE '%chrom%'\" | ForEach-Object { \"$($_.ProcessId) $($_.CommandLine)\" }"], { windowsHide: true, maxBuffer: 1 << 24 })
    : await execFileAsync("ps", ["-axww", "-o", "pid=,args="], { maxBuffer: 1 << 24 });
  return run.stdout.split(/\r?\n/).map((line) => /^\s*(\d+) (.*)$/.exec(line)).filter((m) => m !== null && CRASH_HANDLER.test(m[2])).map((m) => ({ pid: Number(m[1]), commandLine: m[2] }));
}

/** The crashpad handlers that run now, with their command line. */
function crashpadHandlers() {
  return listProcesses().filter((entry) => CRASH_HANDLER.test(entry.commandLine) && isRunning(entry.pid));
}

// The crash handler of a render. Each handler that starts with the browser keeps its database in the profile folder, its
// settings keep uploads off, and the crash folders of the user account do not change. The page holds its load for 2.5 s,
// so that the samples see the handler.
{
  const home = homedir();
  const userCrashFolders = [
    join(home, "Library", "Application Support", "Google", "Chrome", "Crashpad"),
    join(home, ".config", "google-chrome", "Crash Reports"),
    join(home, ".config", "google-chrome", "Crashpad"),
    join(home, ".config", "chromium", "Crash Reports"),
  ];
  const stamp = (folder) => (existsSync(folder) ? statSync(folder).mtimeMs : "absent");
  const userBefore = userCrashFolders.map(stamp);
  const before = new Set(crashpadHandlers().map((entry) => entry.pid));
  let profileDir = "";
  let rendering = true;
  const handlers = new Map();
  const settings = new Map();
  const partialSettings = new Map();
  let loop = Promise.resolve();
  await renderHtmlPage({
    html: "<!DOCTYPE html><p id=drawing>x</p><script>const t = Date.now(); while (Date.now() - t < 2500) {}</script>",
    format: "png", width: 100, height: 100, scale: 1, browser, timeoutMs: 60000, profileRemoveMs: PROFILE_REMOVE_MS,
    onProfile: (profile) => {
      profileDir = profile;
      loop = (async () => {
        while (rendering) {
          for (const entry of await crashpadHandlersAsync()) {
            if (before.has(entry.pid)) continue;
            const database = /--database=("?)(.*?)\1(?= --|$)/.exec(entry.commandLine)?.[2] ?? "";
            handlers.set(entry.pid, { database, commandLine: entry.commandLine.slice(0, 600) });
            const file = join(database, "settings.dat");
            if (database !== "" && existsSync(file)) {
              const bytes = readFileSync(file);
              recordCrashpadSettings(file, bytes, settings, partialSettings);
            }
          }
          await sleep(250);
        }
      })();
    },
  }).finally(() => {
    rendering = false;
  });
  await loop;
  try {
    checkCrashpadSamples(settings, partialSettings);
  } catch (err) {
    gate("crashpad-settings-complete", false, { message: err.message });
  }
  const list = [...handlers.values()];
  // A handler of an earlier render can still be on its way out: its database is in the profile of that render.
  const outside = list.filter((entry) => !entry.database.startsWith(profileDir) && !entry.database.includes("sciengjs-browser-"));
  const uploads = [...settings.values()].filter((entry) => entry.uploadsEnabled || entry.lastUpload !== 0);
  const userAfter = userCrashFolders.map(stamp);
  const userChanged = userCrashFolders.filter((_, i) => userBefore[i] !== userAfter[i]);
  // The handler is a helper of the browser: it ends with the render.
  const stillRunning = crashpadHandlers().filter((entry) => entry.commandLine.includes(profileDir));
  gate("crashpad-stays-in-job", outside.length === 0 && uploads.length === 0 && userChanged.length === 0 && stillRunning.length === 0, {
    stillRunning: stillRunning.length,
    profileDir,
    outside: outside.map((entry) => entry.database),
    handlers: list,
    settings: Object.fromEntries(settings),
    userChanged,
  });
}

for (const end of ["timeout", "crash"]) {
  const job = {
    moduleUrl: pathToFileURL(join(ROOT, "test", "node", "backends", "browser-hang.mjs")).href,
    backend: "test/browser-hang",
    request: { type: "html", format: "png", source: "", options: { crash: end === "crash" }, settings: { browser, profileRemoveMs: PROFILE_REMOVE_MS } },
  };
  const handlersBefore = new Set(crashpadHandlers().map((entry) => entry.pid));
  let code = "ok";
  try {
    await runInWorker(job, { timeoutMs: end === "crash" ? 60000 : 10000, maxMemoryMb: 512 });
  } catch (err) {
    code = err.code;
  }
  const jobRoot = join(tmpdir(), JOB_PREFIX);
  const left = listProcesses().filter((entry) => entry.commandLine.includes(jobRoot) && isRunning(entry.pid));
  const zombies = zombieChildren();
  const newHandlers = crashpadHandlers().filter((entry) => !handlersBefore.has(entry.pid));
  gate(`worker-${end}-reaped`, code !== "ok" && left.length === 0 && zombies.length === 0 && newHandlers.length === 0, {
    code,
    left: left.length,
    zombies,
    handlers: newHandlers.map((entry) => entry.commandLine.slice(0, 400)),
  });
}

await sampler.close();
if (failures.length > 0) {
  console.error(`browser gates failed: ${failures.join(", ")}`);
  process.exit(1);
}
console.log(`browser gates passed under ${runtime}`);

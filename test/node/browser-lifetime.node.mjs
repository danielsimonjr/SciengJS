// Runs under Node against the BUILT package (dist/). Bun does not enforce the worker heap limit, so the E_LIMIT end
// of a browser render is proved here. Invariant: no browser process and no profile folder remains at the settle.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JOB_PREFIX, runInWorker } from "../../dist/worker/run.js";
import { isRunning, listProcesses } from "../../dist/browser/processes.js";

const browser = process.env.SCIENG_BROWSER ?? "";
const here = dirname(fileURLToPath(import.meta.url));

test("a worker that ends with E_LIMIT while its browser runs leaves no process and no job folder", { skip: !existsSync(browser) && "SCIENG_BROWSER is not set" }, async () => {
  const job = {
    moduleUrl: pathToFileURL(join(here, "backends", "browser-oom.mjs")).href,
    backend: "test/browser-oom",
    request: { type: "html", format: "png", source: "", options: {}, settings: { browser, profileRemoveMs: 15000 } },
  };
  const before = readdirSync(tmpdir()).filter((name) => name.startsWith(JOB_PREFIX));
  let code = "ok";
  let message = "";
  try {
    await runInWorker(job, { timeoutMs: 90000, maxMemoryMb: 64 });
  } catch (err) {
    code = err.code;
    message = err.message;
  }
  assert.equal(code, "E_LIMIT", message);
  const jobRoot = join(tmpdir(), JOB_PREFIX);
  assert.deepEqual(readdirSync(tmpdir()).filter((name) => name.startsWith(JOB_PREFIX) && !before.includes(name)), []);
  assert.deepEqual(listProcesses().filter((entry) => entry.commandLine.includes(jobRoot) && isRunning(entry.pid)), []);
});

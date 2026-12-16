// The child of test/node/heap-flags.node.mjs. It runs under Node against the BUILT package (dist/).
// It gives a backend that keeps 96 MB a limit of 16 MB and prints the code of the rejection, or "none". Then it starts a plain
// worker and prints the heap limit of that worker in MB, to show that the flags of the host are back.
import { Worker } from "node:worker_threads";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { runInWorker } from "../../dist/worker/run.js";

const here = dirname(fileURLToPath(import.meta.url));
const moduleUrl = pathToFileURL(join(here, "..", "node", "backends", "heap-96.mjs")).href;
const job = { moduleUrl, backend: "test/heap-96", request: { type: "dot", format: "svg", source: "heap", options: {} } };

let code = "none";
try {
  await runInWorker(job, { timeoutMs: 20000, maxMemoryMb: 16 });
} catch (err) {
  code = `${err.code} ${err.message}`;
}
const limit = await new Promise((resolve, reject) => {
  const source = 'const v8=require("node:v8");require("node:worker_threads").parentPort.postMessage(v8.getHeapStatistics().heap_size_limit)';
  const worker = new Worker(source, { eval: true });
  worker.once("message", resolve);
  worker.once("error", reject);
});
console.log(JSON.stringify({ code, laterLimitMb: Math.round(limit / 1048576) }));

// One render with a given heap limit, in its own process. Start it as `<runtime> heap-floor-child.mjs <index module> <maxMemoryMb>`.
// The script prints one JSON line: the result code ("OK" or the error code) and the count of job folders that the render added.
// A host process that a worker heap limit ends prints nothing and exits with a code that is not 0.
import { readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";

const [modulePath, mbText] = process.argv.slice(2);
const { render } = await import(pathToFileURL(modulePath).href);
const jobs = () => readdirSync(tmpdir()).filter((name) => name.startsWith("sciengjs-job-")).length;
const before = jobs();
let result;
try {
  await render({ type: "dot", format: "svg", source: "digraph{a->b}" }, { maxMemoryMb: Number(mbText), timeoutMs: 60000 });
  result = "OK";
} catch (err) {
  result = err?.code ?? `untyped: ${String(err)}`;
}
console.log(JSON.stringify({ result, addedJobs: Math.max(0, jobs() - before) }));

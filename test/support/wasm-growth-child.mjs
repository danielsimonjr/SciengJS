// One Graphviz render in its own process. Start it as `<runtime> wasm-growth-child.mjs <index module> <case> <maxMemoryMb>`.
// Case "dense" is a graph of 300 nodes with 150 edges each, which grew the process past 2 GB under a limit of 64 MB.
// Case "wide" is a graph of 10000 nodes with labels of 400 characters, which grows the WebAssembly memory to about 34 MB.
// The script samples its own RSS every 20 ms and exits with code 9 when the RSS passes 1200 MB, so a missing bound
// fails by an assertion of the test and never fills the memory of the machine. It prints one JSON line: the result
// code ("OK" or the error code), the message, the RSS before the render and the peak RSS, in MB.
import { pathToFileURL } from "node:url";

const RSS_STOP_MB = 1200;
const [modulePath, which, mbText] = process.argv.slice(2);
const mb = () => process.memoryUsage().rss / 2 ** 20;
let peak = mb();
const sampler = setInterval(() => {
  peak = Math.max(peak, mb());
  if (peak > RSS_STOP_MB) {
    console.log(JSON.stringify({ result: "RSS_STOP", peakMb: Math.round(peak) }));
    process.exit(9);
  }
}, 20);
const { render } = await import(pathToFileURL(modulePath).href);
let source = "digraph{";
if (which === "dense") {
  for (let a = 0; a < 300; a++) for (let k = 1; k <= 150; k++) source += `n${a}->n${(a + k) % 300};`;
} else {
  const label = "x".repeat(400);
  for (let i = 0; i < 10000; i++) source += `n${i} [label="${label}"];`;
}
source += "}";
const baseMb = Math.round(mb());
let result;
let message = "";
try {
  await render({ type: "dot", format: "svg", source }, { maxMemoryMb: Number(mbText), timeoutMs: 120000 });
  result = "OK";
} catch (err) {
  result = err?.code ?? "untyped";
  message = String(err?.message ?? err);
}
clearInterval(sampler);
console.log(JSON.stringify({ result, message, baseMb, peakMb: Math.round(peak) }));

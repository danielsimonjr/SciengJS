// Test-only backend. It asks the bundle service of the parent for the math bundle, as the tex stage does for an extra bundle.
// The source gives the case: "ping <url>" asks for the bundle and then calls the URL, and "throw" fails after the request.
import { requestBundles } from "../../../src/tex/bundles.ts";

export async function render(request: {
  source: string | Uint8Array;
  settings: { texBundles?: import("node:worker_threads").MessagePort };
}): Promise<{ bytes: Uint8Array; warnings: string[] }> {
  const source = typeof request.source === "string" ? request.source : "";
  const port = request.settings.texBundles;
  if (port === undefined) return { bytes: new TextEncoder().encode(JSON.stringify(null)), warnings: [] };
  // The request goes first. The port delivers in order, so the answer for `color` proves that the service has the request for `math`.
  const math = requestBundles(port, ["math"]);
  await requestBundles(port, ["color"]);
  if (source.startsWith("ping ")) await fetch(source.slice(5));
  if (source === "throw") {
    math.catch(() => undefined);
    throw new Error("stub failure after the request");
  }
  const files = await math;
  return { bytes: new TextEncoder().encode(JSON.stringify([...files.get("math")!.keys()])), warnings: [] };
}

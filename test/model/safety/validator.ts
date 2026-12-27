import { modelLimits, type ModelLimits } from "../../../src/limits.ts";
import { collectChunkUses, writeContainer } from "../../../src/model/container.ts";
import { writeModelJson } from "../../../src/model/json.ts";
import { runInWorker } from "../../../src/worker/run.ts";
import { testSettings } from "../../support/settings.ts";
import type { Route } from "../routes.ts";

export const version = { version: "0.1", minVersion: "0.1" };
const url = "http://127.0.0.1:9/";
const marker = "modelSafetyMarker()";
const media = [
  "text/html", "Text/HTML; charset=x", "text/javascript", "application/javascript",
  "application/xhtml+xml", "text/xml", "application/xml", "application/vnd.jupyter.widget-view+json",
  "image/svg+xml", "image/png", "image/jpeg", "image/gif", "image/webp",
];

export const hostile = {
  scieng: version,
  vocabularies: { test: { ...version, id: "test", required: true } },
  request: { "test:style": url },
  root: {
    type: "test:group", key: url,
    props: { label: url, style: "url(" + url + ")", expression: { language: "javascript", text: marker } },
    data: { "test:link": url, "test:constructor": url, "test:__proto__": url },
    children: [
      { type: "core:comment", props: { text: url } },
      ...media.map(mediaType => {
        const text = mediaType.endsWith("javascript") ? marker :
          mediaType.endsWith("+json") ? JSON.stringify({ url, marker }) :
          '<svg xmlns="http://www.w3.org/2000/svg"><style>url(' + url + ')</style><script>' + marker + '</script></svg>';
        return { type: "core:opaque", props: { mediaType, text } };
      }),
    ],
  },
};

export function pack(doc: object, chunks = new Map<object, Uint8Array>()) {
  const limits = modelLimits();
  return writeContainer(doc, chunks, limits, text => {
    // Pack even the depth-limit fixture. The worker, rather than this writer, must run the scanner.
    const model = JSON.parse(text);
    return { model, uses: collectChunkUses(model, limits) };
  });
}

export async function run(route: Route, doc: object, model: Partial<ModelLimits> = {}, binary?: Uint8Array) {
  const source = binary ?? (route.input === "scng" ? pack(doc) : writeModelJson(doc));
  // The existing JSON transport supplies a worker without adding a public model pair.
  const out = await runInWorker({
    backend: "test/model", moduleUrl: new URL("./backend.ts", import.meta.url).href,
    request: { type: "fits", format: "json", source, options: { entry: route.entry }, settings: testSettings({ allowNetwork: "none" }) },
  }, { timeoutMs: 10000, maxMemoryMb: 2048, model });
  return JSON.parse(new TextDecoder().decode(out.bytes));
}

import assert from "node:assert/strict";
import { isMainThread, Worker, workerData } from "node:worker_threads";
import { modelLimits } from "../../src/limits.ts";
import { modelDigest } from "../../src/model/digest.ts";
import { writeContainer, collectChunkUses } from "../../src/model/container.ts";
import { parseModelJson, writeModelJson } from "../../src/model/json.ts";
import { equal } from "../../src/model/numbers.ts";
import { readModel, readModelContainer, type Model } from "../../src/model/reader.ts";

import { registry, options, nested, opaqueText } from "./deep.ts";

const scieng = { version: "0.1", minVersion: "0.1" };

function roundTrip(text: string): void {
  const parsed = readModel(text, options, registry);
  const again = readModel(writeModelJson(parsed.model), options, registry);
  const digest = modelDigest(parsed);
  assert(digest);
  assert(equal(parsed.model,again.model));
  assert.equal(modelDigest(again), digest);
  const binary = writeContainer(parsed.model, new Map(), parsed.limits, source => {
    const model = parseModelJson(source) as Model;
    return { model, uses: collectChunkUses(model,parsed.limits) };
  });
  const restored = readModelContainer(binary, options, registry);
  assert(equal(parsed.model,restored.model));
  assert.equal(modelDigest(restored), digest);
}

function depth(): void {
  const text = opaqueText();
  roundTrip(text);
  roundTrip(nested(4,1024));
  assert.throws(() => readModel(nested(5,2), options, registry), { limit: "maxEmbedDepth" });
  assert.throws(() => readModel(nested(0,1025), options, registry), { limit: "maxModelDepth" });
  assert.throws(() => readModel(text.replace("[]","[[]]")), { limit: "maxJsonDepth" });
}

/** The array alone fills the budget. A full container would also need space for the header. */
export function cost(): void {
  const limits = modelLimits();
  const data = new Uint8Array(limits.maxArrayBytes);
  const ref = { offset: 0, length: data.length, decodedLength: data.length };
  const coordinates = { dtype: "float32", shape: [data.length / 4], dims: ["_i"], chunks: [ref] };
  const node = { type: "core:comment", props: { text: "drawing" } };
  const levels = [{ name: "drawing", origin: "lowering", node, digest: "sha256:" + "0".repeat(64) }];
  const root = { type: "core:axis", props: { name: "a", length: data.length / 4, coordinates }, levels };
  const input = { model: { scieng, root }, chunks: new Map([[ref,data]]), limits, warnings: [], definitions: new Map() };
  const start = performance.now();
  const result = modelDigest(input);
  const elapsed = performance.now() - start;
  assert.match(result ?? "",/^sha256:[a-f0-9]{64}$/);
  assert(elapsed < 5000, "512 MiB digest took " + elapsed + " ms");
}

/** Run the same depth probe on the main thread and in a worker. */
export async function deepVectors(): Promise<void> {
  depth();
  await new Promise<void>((resolve,reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: "model-digest" });
    worker.on("error",reject);
    worker.on("exit",code => code === 0 ? resolve() : reject(new Error("worker exit " + code)));
  });
}

if (!isMainThread && workerData === "model-digest") depth();
else if (import.meta.main) {
  cost();
  await deepVectors();
}

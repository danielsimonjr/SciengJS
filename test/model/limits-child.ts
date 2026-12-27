// Each memory setting runs in a separate process. An abrupt exit must fail the test.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { isMainThread } from "node:worker_threads";
import { ownSource } from "../../src/core.ts";
import { modelLimits } from "../../src/limits.ts";
import { isRenderError } from "../../src/errors.ts";
import { writeContainer } from "../../src/model/container.ts";
import { readModel, readModelAndDigest, readModelContainer } from "../../src/model/reader.ts";
import { modelDigest } from "../../src/model/digest.ts";
import { runInWorker } from "../../src/worker/run.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { testSettings } from "../support/settings.ts";
import { registry, options, nested, opaqueText } from "./deep.ts";

// The test backend supplies the internal model route. The public registry has no model pair at P1.
export function render(request: WorkerJob["request"]) {
  const limits = request.settings.model;
  assert(limits);
  assert.equal(limits.maxArrayBytes, Math.floor(request.settings.maxMemoryMb / 4) * 2 ** 20);
  const { source } = request;
  if (typeof source === "string") {
    const {digest} = readModelAndDigest(source,limits,registry);
    assert(digest);
    return { bytes: new TextEncoder().encode(digest) };
  }
  assert.equal(source.byteLength, source.buffer.byteLength);
  const { model } = readModelContainer(source, limits);
  return { bytes: new TextEncoder().encode(model.root.type) };
}

async function run(source: string | Uint8Array, maxMemoryMb = 2048): Promise<string> {
  const request = {
    type: "fits" as const, format: "json" as const, source: ownSource(source), options: {},
    settings: testSettings({ maxMemoryMb, allowNetwork: "none" }),
  };
  const out = await runInWorker({ request, moduleUrl: import.meta.url, backend: "test/model" }, {
    model: options, maxMemoryMb, timeoutMs: 15000,
  });
  return new TextDecoder().decode(out.bytes);
}

async function memory(maxMemoryMb: number): Promise<void> {
  const model = { scieng: { version: "0.1", minVersion: "0.1" }, root: { type: "core:comment", props: { text: "example" } } };
  const source = writeContainer(model, new Map(), modelLimits(), text => ({ model: JSON.parse(text), uses: new Map() }));
  const view = new Uint8Array(source.length + 256).subarray(256);
  view.set(source);
  try {
    const result = await run(view, maxMemoryMb);
    assert(maxMemoryMb >= 24);
    assert.equal(result, "core:comment");
  } catch (error) {
    if (!isRenderError(error) || error.code !== "E_LIMIT" || maxMemoryMb >= 512) throw error;
    assert.equal(error.limit, "maxMemoryMb");
  }
}

if (isMainThread && process.argv[2] !== undefined) {
  await memory(Number(process.argv[2]));
} else if (isMainThread) {
  for (const mb of [16, 20, 24, 512, 514, 2048]) {
    const args = [fileURLToPath(import.meta.url), String(mb)];
    if (!process.versions.bun) args.unshift("--experimental-strip-types");
    const child = spawnSync(process.execPath, args, { stdio: "inherit", timeout: 30000 });
    assert.equal(child.status, 0, "child process failed at " + mb + " MiB");
  }
  const text = opaqueText();
  for (const source of [nested(4, 1024), text]) {
    assert.equal(await run(source), modelDigest(readModel(source, options, registry)));
  }
  await assert.rejects(run(nested(5, 2)), { code: "E_LIMIT", limit: "maxEmbedDepth" });
  await assert.rejects(run(nested(0, 1025)), { code: "E_LIMIT", limit: "maxModelDepth" });
  await assert.rejects(run(text.replace("[]", "[[]]")), { code: "E_LIMIT", limit: "maxJsonDepth" });
}

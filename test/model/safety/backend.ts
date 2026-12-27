import assert from "node:assert/strict";
import { readModel, readModelAndDigest, readModelContainer } from "../../../src/model/reader.ts";
import { writeModelJson } from "../../../src/model/json.ts";
import type { WorkerJob } from "../../../src/worker/protocol.ts";

const registry = {
  test: {
    name: "test", open: "text", request: { style: "text" },
    kinds: { group: { props: { label: "text", style: "text", expression: "opaque" }, children: ["test:group", "core:embed"] } },
  },
};

// Each request runs in a fresh worker. Stop before any request or dynamic evaluation.
export function render({ source, settings, options }: WorkerJob["request"]) {
  assert.equal(settings.allowNetwork, "none");
  const limits = settings.model;
  assert(limits);
  let network = 0, scripts = 0;
  function denyNetwork(): never { network++; throw new Error("network in validator"); }
  function denyScript(): never { scripts++; throw new Error("script in validator"); }
  for (const name of ["fetch", "WebSocket", "XMLHttpRequest"]) {
    Object.defineProperty(globalThis, name, { configurable: true, value: denyNetwork });
  }
  for (const name of ["eval", "Function", "modelSafetyMarker"]) {
    Object.defineProperty(globalThis, name, { configurable: true, value: denyScript });
  }
  let checked;
  switch (options.entry) {
    case "model/reader.ts#readModel":
      assert(typeof source === "string");
      checked = readModel(source, limits, registry);
      break;
    case "model/reader.ts#readModelAndDigest": {
      assert(typeof source === "string");
      const result = readModelAndDigest(source, limits, registry);
      assert(result.digest);
      checked = result.checked;
      break;
    }
    case "model/reader.ts#readModelContainer":
      assert(typeof source !== "string");
      checked = readModelContainer(source, limits, registry);
      break;
    default: throw new Error("no validator for this route");
  }
  const { model, warnings } = checked;
  const expected = typeof source === "string" ? source :
    new TextDecoder().decode(source.subarray(64, 64 + Number(new DataView(source.buffer, source.byteOffset).getBigUint64(24, true)))).trimEnd();
  return { bytes: new TextEncoder().encode(JSON.stringify({ network, scripts, warnings, unchanged: writeModelJson(model) === expected })) };
}

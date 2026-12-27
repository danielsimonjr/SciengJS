import assert from "node:assert/strict";
import { readModel } from "../../../src/model/reader.ts";
import { modelDotToSvg } from "../../../src/graph/dot.ts";
import type { WorkerJob } from "../../../src/worker/protocol.ts";
import { registry, writeDot } from "./dot/route.ts";
import { drawingSvg, ink } from "./drawing/route.ts";
import { scngToPng } from "./fits/route.ts";
import { modelToSvg } from "./gpx/route.ts";
import { renderChecked, registry as md } from "./markdown/route.ts";
import { drawBlocks, registry as dxf } from "./dxf/blocks.ts";

export async function render({ source, options, settings }: WorkerJob["request"]) {
  assert.equal(settings.allowNetwork,"none");
  const calls: string[] = [];
  for (const name of ["fetch","WebSocket","XMLHttpRequest","eval","modelSafetyMarker"]) {
    Object.defineProperty(globalThis, name, { configurable: true, value: () => {
      calls.push(name);
      throw Error("forbidden " + name);
    } });
  }
  async function project() {
    if (options.route === "fits") {
      assert(typeof source !== "string");
      return scngToPng(source);
    }
    assert(typeof source === "string");
    switch (options.route) {
      case "dot": return (await modelDotToSvg(writeDot(readModel(source,{},registry).model))).svg;
      case "markdown": return (await renderChecked(readModel(source,{},md).model)).html;
      case "drawing": return drawingSvg(readModel(source,{},{...registry, ink}).model);
      case "gpx": return modelToSvg(source,{ label: "name" }).svg;
      case "dxf": return drawBlocks(readModel(source,{},dxf)).svg;
      default: throw Error("unregistered model writer");
    }
  }
  const result = await project();
  assert.deepEqual(calls,[]);
  return { bytes: typeof result === "string" ? new TextEncoder().encode(result) : result };
}

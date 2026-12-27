// One shape per process for full runs. The smoke run can also check all generators.
// bun test/model/benchmark.ts many-keys-in-one-object --smoke
// node --experimental-strip-types test/model/benchmark.ts deep
import assert from "node:assert/strict";
import { LIMITS, modelLimits } from "../../src/limits.ts";
import { modelDigest } from "../../src/model/digest.ts";
import { readModelAndDigest } from "../../src/model/reader.ts";
import { nested, options, registry } from "./deep.ts";

const shapes = [
  "deep", "deep-embeds", "wide", "many-axes", "many-values",
  "many-keys-in-one-object", "many-unknown-fields", "shared-level", "model-bytes",
] as const;
type Shape = typeof shapes[number];
const limits = modelLimits(options);
const scieng = { version: "0.1", minVersion: "0.1" };
const header = JSON.stringify({ scieng, vocabularies: {
  x: { ...scieng, id: "org.example.benchmark", required: false },
} }).slice(0,-1);
const opaque = header + ',"root":{"type":"x:item","props":{"series":';
const group = JSON.stringify({ scieng, vocabularies: {
  test: { ...scieng, id: "test", required: true },
} }).slice(0,-1) + ',"root":{"type":"test:group","children":[';

function repeat(item: string, count: number): string {
  return (item + ",").repeat(count - 1) + item;
}

// Do not allocate a second array of millions of strings while making the input.
function keys(count: number): string {
  const parts: string[] = [];
  let block = "";
  for (let i = 0; i < count; i++) {
    block += (i ? "," : "") + '"' + i + '":0';
    if (block.length >= 65536) {
      parts.push(block);
      block = "";
    }
  }
  return "{" + parts.join("") + block + "}";
}

function generate(shape: Shape, smoke: boolean): { source: string; count: number } {
  switch (shape) {
    case "deep": {
      const count = smoke ? 128 : LIMITS.maxJsonDepth.default;
      return { source: opaque + "[".repeat(count - 3) + "]".repeat(count - 3) + "}}}", count };
    }
    case "deep-embeds": {
      const count = smoke ? 16 : limits.maxModelDepth;
      return { source: nested(limits.maxEmbedDepth,count), count };
    }
    case "wide": {
      const count = smoke ? 1000 : limits.maxModelElements;
      return { source: group + repeat('{"type":"test:group"}',count - 1) + "]}}", count };
    }
    case "many-axes": {
      const count = smoke ? 16 : limits.maxAxes;
      const children = Array.from({ length: count }, (_, i) => ({ type: "core:axis", props: { name: "a" + i, length: 1 } }));
      return { source: group + children.map(c => JSON.stringify(c)).join(",") + "]}}", count };
    }
    case "many-values": {
      // The document, scieng, vocabularies, root, props and list contribute 14 values.
      const count = smoke ? 8000 : limits.maxJsonValues;
      return { source: opaque + "[" + repeat("0",count - 14) + "]}}}", count };
    }
    case "many-keys-in-one-object": {
      const count = smoke ? 5000 : 5_000_000;
      return { source: opaque + keys(count) + "}}}", count };
    }
    case "many-unknown-fields": {
      const count = smoke ? 1000 : limits.maxModelElements;
      const child = '{"type":"x:item","future":{"a":1,"b":2,"c":3}}';
      return { source: header + ',"root":{"type":"x:item","children":[' + repeat(child,count - 1) + "]}}", count };
    }
    case "shared-level": {
      const count = smoke ? 100 : 250_000;
      const level = { name: "layout", origin: "lowering", digest: "sha256:" + "0".repeat(64) };
      const first = JSON.stringify({ ...level, node: { type: "core:comment", id: "base" } });
      const next = JSON.stringify({ ...level, node: { type: "core:comment" }, input: "base" });
      return { source: JSON.stringify({ scieng }).slice(0,-1) + ',"root":{"type":"core:comment","levels":[' +
        first + "," + repeat(next,count) + "]}}", count };
    }
    case "model-bytes": {
      const count = smoke ? 65536 : limits.maxModelBytes;
      const size = count - Buffer.byteLength(opaque + '["","","","","","","",""]}}}');
      const pieces = Array.from({ length: 8 }, (_, i) => "x".repeat(Math.floor(size / 8) + Number(i < size % 8)));
      const source = opaque + JSON.stringify(pieces) + "}}}";
      assert.equal(Buffer.byteLength(source),count);
      return { source, count };
    }
  }
}

function measure(shape: Shape, smoke: boolean): void {
  const { source, count } = generate(shape, smoke);
  const bytes = Buffer.byteLength(source);
  assert(bytes <= limits.maxModelBytes);
  const start = performance.now();
  let validated = start;
  const {checked,digest} = readModelAndDigest(source,options,registry,()=>{validated = performance.now();});
  // All dependent entries name the same input. Hash that entry once.
  const input = checked.model.root.levels?.[0];
  const shared = input && modelDigest(checked,input);
  const end = performance.now();
  assert(digest && (!input || shared));
  const validationMs = validated - start;
  const digestMs = end - validated;
  const ok = validationMs < 10_000 && digestMs < 5_000;
  console.log(JSON.stringify({
    runtime: process.versions.bun ? "bun " + process.versions.bun : "node " + process.versions.node,
    shape, smoke, count, bytes, validationMs, digestMs, digest, shared, ok,
    heapUsedBytes: process.memoryUsage().heapUsed, peakRssKiB: process.resourceUsage().maxRSS,
  }));
  if (!ok) process.exitCode = 1;
}

const args = process.argv.slice(2);
const smoke = args.includes("--smoke");
const names = args.filter(arg => arg !== "--smoke");
if (smoke && names.length === 0) {
  for (const shape of shapes) measure(shape,true);
} else if (names.length === 1 && shapes.includes(names[0] as Shape)) {
  measure(names[0] as Shape,smoke);
} else {
  console.error("Select one shape from " + shapes.join(", ") + ". Use --smoke for small inputs.");
  process.exitCode = 2;
}

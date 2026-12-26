import { expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { render } from "../../src/index.ts";
import { readModel } from "../../src/model/reader.ts";
import { writeStructure } from "../../src/structure/write.ts";
import { testSettings } from "../support/settings.ts";
import { noCheating } from "./check.ts";
import { MAPPINGS } from "./mappings.ts";
import { VOCABS } from "./vocab.ts";
import type { CoreDoc } from "./core.ts";

const names = ["constructor","prototype","__proto__","New York",""];
const dot = 'digraph { ' + names.map(id => JSON.stringify(id)).join(" -> ") + ' }';
const graphml = '<graphml xmlns="http://graphml.graphdrawing.org/xmlns"><graph edgedefault="directed">' +
  names.map(id => '<node id="' + id + '"/>').join("") + '</graph></graphml>';

for (const [type,source] of [
  ["dot",dot],["graphml",graphml],
  ["dxf",readFileSync("test/corpus/dxf/blocks.dxf","utf8")],
  ["dxf",new Uint8Array(readFileSync("test/corpus/dxf-binary/r12.dxf"))]
] as const) {
  test("additional fit for " + type + " " + typeof source, async () => {
    const output = await render({type,source,format:"json"} as Parameters<typeof render>[0]);
    const original = JSON.parse(new TextDecoder().decode(output.bytes));
    const mapping = MAPPINGS[original.schema]!;
    const doc = mapping.to(original);
    doc.source.bytes = Buffer.byteLength(source);
    const checked = readModel(JSON.stringify(doc),undefined,VOCABS);
    const restored = mapping.from(checked.model as unknown as CoreDoc);
    if (type !== "dxf") expect(restored.nodes.map((n:{id:string}) => n.id)).toEqual(names);
    const walk = noCheating(original.schema, original, doc);
    expect(walk.problems).toEqual([]);
    expect(walk.counts.unaccounted, walk.missing.join(", ")).toBe(0);
    const projected = writeStructure(restored, testSettings().maxMemoryMb);
    expect(projected.bytes).toEqual(output.bytes);
  });
}

test("tests have no imports from the trial tree", () => {
  const root = resolve(import.meta.dir,"..");
  const files = readdirSync(root,{recursive:true,encoding:"utf8"});
  const imports = /\b(?:import|export|require)\s*(?:\(\s*|[^"'\n;]*?\bfrom\s*)?["'][^"'\n]*?\btrials\//;
  expect(files.filter(name => /\.[cm]?[jt]sx?$/.test(name) && imports.test(readFileSync(resolve(root,name),"utf8")))).toEqual([]);
});

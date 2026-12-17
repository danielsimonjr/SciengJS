import { join } from "node:path";
// Adds samples that use request options of the json pairs.
import { render } from "../../src/index.ts";
import { readFileSync, writeFileSync } from "node:fs";
const C = join(import.meta.dir, "../../test/corpus");
const F = import.meta.dir;
const list = JSON.parse(readFileSync(F + "/sample-list.json", "utf8"));
const runs: Array<[string, string, Record<string, unknown>]> = [
  ["sysml", "sysml/ibd-inherited.sysml", { view: "ibd", root: "RemoteStation" }],
  ["sysml", "sysml/ibd-vehicle.sysml", { view: "ibd", root: "Vehicle" }],
  ["sysml", "sysml/requirements-basic.sysml", { view: "requirements" }],
  ["sysml", "sysml/requirements-nested.sysml", { view: "requirements" }],
  ["modelica", "modelica/inheritance.mo", { view: "inheritance" }],
  ["modelica", "modelica/kinds.mo", { view: "package" }],
  ["dmn", "dmn/loan.dmn", { decision: "approval" }],
  ["dmn", "dmn/loan.dmn", { decision: "risk" }],
  ["geojson", "geojson/collection.geojson", { projection: "mercator" }],
  ["vcd", "vcd/vectors.vcd", { from: 10, to: 60, step: 5, signals: "data,state" }],
  ["vcd", "vcd/scopes.vcd", { from: 0, step: 1 }],
];
let i = 0;
for (const [type, path, options] of runs) {
  i++;
  try {
    const r = await render({ type: type as any, source: readFileSync(C + "/" + path, "utf8"), format: "json", options } as any);
    const name = `${type}--opt${i}--${path.split("/").pop()}.json`;
    writeFileSync(F + "/samples/" + name, new TextDecoder().decode(r.bytes));
    const obj = JSON.parse(new TextDecoder().decode(r.bytes));
    list.push({ type, input: `test/corpus/${path}`, options, schema: obj.schema, sample: name, warnings: r.warnings.length });
  } catch (e: any) { console.log("ERR", path, JSON.stringify(options), e.code, e.message); }
}
writeFileSync(F + "/sample-list.json", JSON.stringify(list, null, 1));
console.log(list.filter((s: any) => s.schema).length, "samples");

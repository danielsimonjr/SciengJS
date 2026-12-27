import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { readModel } from "../../../../src/model/reader.ts";
import { writeModelJson } from "../../../../src/model/json.ts";
import { drawBlocks, inspectDxf, registry } from "./blocks.ts";

const source = readFileSync(new URL("../../../corpus/dxf/blocks.dxf", import.meta.url), "utf8");

function verify(input: string) {
  const { coverage, model } = inspectDxf(input);
  const checked = readModel(writeModelJson(model), {}, registry);
  const bytes = Buffer.from(input);
  let offset = 0;
  const links = new Map<string, unknown>();
  for (const span of coverage) {
    expect(span.start).toBe(offset);
    expect(span.end).toBeGreaterThan(offset);
    offset = span.end;
    if (span.kind === "syntax") continue;
    const value = span.pointer.slice(1).split("/").reduce<unknown>(
      (node, key) => (node as Record<string, unknown>)[key], checked.model);
    expect(["string", "number", "boolean"]).toContain(typeof value);
    links.set(span.pointer, value);
  }
  expect(offset).toBe(bytes.length);
  expect(checked.warnings).toEqual([]);
  expect(checked.model.losses).toBeUndefined();
  return { links, checked };
}

test("the text DXF ledger covers the complete source with typed values and syntax", () => {
  const { links } = verify(source);
  expect(links.get("/root/props/layerCount")).toBe(3);
  expect(links.get("/root/children/1/props/lineType")).toBe("CONTINUOUS");
  expect(links.get("/root/children/3/basePoint/2")).toBe(0);
  expect(links.get("/root/children/5/children/0/props/vertices/shape/0")).toBe(3);
  expect(links.get("/root/children/5/children/0/props/vertices/values/5")).toBe(5);
  expect(links.get("/root/children/8/data/dxf:columns")).toBe(4);
  expect(links.get("/root/children/8/data/dxf:rows")).toBe(3);
  expect(links.get("/root/children/8/data/dxf:columnSpacing")).toBe(8);
  expect(links.get("/root/children/8/data/dxf:rowSpacing")).toBe(10);
});

test("named header fields and Unicode comments survive CRLF input", () => {
  const header = "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$INSUNITS\n70\n4\n999\nπ ⚙\n0\nENDSEC\n";
  const { links, checked } = verify((header + source).replaceAll("\n", "\r\n"));
  for (const name of ["$ACADVER", "AC1015", "$INSUNITS", "π ⚙"]) expect([...links.values()]).toContain(name);
  expect(checked.model.root.props!.units).toBe(4);
  expect(drawBlocks(checked).placements).toHaveLength(26);
});

test("reject extra attributes, records, nonplanar coordinates and bad vertex counts", () => {
  for (const other of [
    source.replace("CONTINUOUS", "CONTINUOUS\n1000\nhidden"),
    source.replace("CIRCLE", "UNKNOWN"),
    source.replace("30\n0", "30\n3"),
    source.replace("90\n3", "90\n4"),
    source + "0\nCIRCLE\n",
  ]) expect(() => inspectDxf(other)).toThrow();
});

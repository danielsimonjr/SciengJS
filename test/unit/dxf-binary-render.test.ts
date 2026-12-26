import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { check, render } from "../../src/index.ts";

const load = (name: string) => readFileSync(new URL(`../corpus/dxf-binary/${name}`, import.meta.url));
test("DXF drawings from text and bytes have the same SVG and JSON", async () => {
  const type = "dxf";
  for (const format of ["svg", "json"] as const) {
    const text = await render({ type, format, source: load("line.txt").toString() });
    for (const file of ["r12.dxf", "r2007.dxf"]) {
      const source = load(file);
      expect((await render({ type, format, source })).bytes).toEqual(text.bytes);
      expect((await check({ type, source })).diagnostics).toEqual([]);
    }
  }
}, 30000);
test("a check of binary DXF gives the byte offset and no line", async () => {
  const result = await check({ type: "dxf", source: load("bad-code.dxf") });
  expect(result.diagnostics[0]).toMatchObject({ code: "E_INPUT", byteOffset: 32 });
  expect(result.diagnostics[0].line).toBeUndefined();
  const source = load("r2007.dxf");
  source.write("ARC\0", source.indexOf("LINE"));
  const fault = (await check({ type: "dxf", source })).diagnostics[0];
  expect(fault.message).toContain("byte");
  expect(fault.line).toBeUndefined();
});

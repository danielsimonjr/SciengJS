import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { readCmmn } from "../../src/cmmn/model.ts";
import { renderCmmnSvg } from "../../src/cmmn/render.ts";
const source = readFileSync(new URL("../corpus/cmmndi/layout.cmmn", import.meta.url), "utf8");
test("the first diagram sets the page, shapes and line", async () => {
  const { svg, warnings } = await renderCmmnSvg(source);
  expect(warnings).toEqual([]);
  for (const part of ['viewBox="-18 -28 446 176"', 'x="24" y="40"', 'points="124,70 280,70"', "A &amp; B", "complete", "<ellipse"]) expect(svg).toContain(part);
});
test("partial positions give one warning and the original drawing", async () => {
  const partial = await renderCmmnSvg(source.replace(/<d:CMMNEdge.*CMMNEdge>/, ""));
  const absent = await renderCmmnSvg(source.replace(/<d:CMMNDI>.*<\/d:CMMNDI>/s, ""));
  expect(partial.svg).toBe(absent.svg);
  expect(partial.warnings).toHaveLength(1);
  expect(absent.warnings).toEqual([]);
});
for (const [from, to, code] of [
  ['Ref="on"', 'Ref="wrong"', "E_INPUT"], ['Ref="b"', 'Ref="a"', "E_INPUT"],
  ['width="430"', 'width="0"', "E_INPUT"], ['x="24"', 'x="NaN"', "E_INPUT"],
  ['x="124"', 'x="1000001"', "E_LIMIT"], ['x="24"', 'x="20001"', "E_LIMIT"],
  ['<i:waypoint x="124" y="70"/>', "", "E_INPUT"],
]) test(`reject ${from} changed to ${to}`, () => {
  expect(() => readCmmn(source.replace(from!, to!))).toThrow(expect.objectContaining({ code }));
});

test("the edge point limit includes the two end points", () => {
  const point = '<i:waypoint x="124" y="70"/>';
  expect(readCmmn(source.replace(point, point.repeat(999))).layout?.edges[0]?.length).toBe(1000);
  expect(() => readCmmn(source.replace(point, point.repeat(1000)))).toThrow(expect.objectContaining({ code: "E_LIMIT" }));
});

test("a compact diagram still checks absolute coordinates", () => {
  const shifted = source.replace(/ x="(-?\d+)"/g, (_, x) => ` x="${Number(x)+1000000}"`);
  expect(() => readCmmn(shifted)).toThrow(expect.objectContaining({ code: "E_LIMIT" }));
});

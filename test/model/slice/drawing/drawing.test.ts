import { beforeAll, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dotToSvg } from "../../../../src/graph/dot.ts";
import type { Model } from "../../../../src/model/reader.ts";
import { sanitizeSvg } from "../../../../src/svg/safe.ts";
import { compareSvg } from "../../../support/svg-compare.ts";
import { dotToModel } from "../dot/route.ts";
import { lowerDrawing, drawingSvg } from "./route.ts";

const source = readFileSync(new URL("../../../corpus/dot/basic.dot", import.meta.url), "utf8");
let model: Model;
let native: string;

beforeAll(async () => {
  model = await lowerDrawing(await dotToModel(source));
  native = (await dotToSvg(source)).svg;
});

test("Graphviz operations become an ordered drawing with fixed source links", () => {
  const picture = model.root.levels![0].node;
  expect(picture.from).toEqual([{ id: "#root" }]);
  expect(picture.id).toBe("core.level#0");
  const expected = [
    ["n0", "ellipse", "label"],
    ["n1", "ellipse", "label"],
    ["e0", "bezier", "polygon", "label"],
    ["n2", "polygon", "label"],
    ["e1", "bezier", "polygon"],
    ["e3", "bezier", "polygon", "label"],
    ["n3", "ellipse", "label"],
    ["e2", "bezier", "polygon", "label"],
    ["n4", "ellipse", "ellipse", "label"],
    ["e4", "bezier", "polygon"],
  ];
  expect(picture.children).toHaveLength(expected.length);
  for (const [i, [id, ...items]] of expected.entries()) {
    const group = picture.children![i];
    expect(group.from).toEqual([{ id }]);
    expect(group.children!.map(child => child.type)).toEqual(items.map(item => "ink:" + item));
    for (const item of group.children!) expect(item.from).toEqual([{ id }]);
  }
});

test("the checked drawing reproduces native SVG after the corpus normalization", () => {
  expect(JSON.stringify(model)).not.toContain("<svg");
  const svg = drawingSvg(model);
  expect(sanitizeSvg(svg).svg).toBe(svg);
  expect(compareSvg(svg, native)).toEqual({ equal: true });
});

test("an edited coordinate survives the model round trip and affects only its ellipse", () => {
  const changed = structuredClone(model);
  const circle = changed.root.levels![0].node.children![0].children![0];
  expect(circle.props!.cx).toBe(27.66);
  circle.props!.cx = 31.5;
  const svg = drawingSvg(changed);
  expect(svg).toContain('cx="31.5"');
  expect(compareSvg(svg, native.replace('cx="27.66"', 'cx="31.5"'))).toEqual({ equal: true });
  expect(compareSvg(svg, native).equal).toBe(false);
});

test("a stale drawing or a missing source link cannot silently pass", () => {
  const stale = structuredClone(model);
  stale.root.children![0].key = "renamed";
  expect(() => drawingSvg(stale)).toThrow();
  const broken = structuredClone(model);
  broken.root.levels![0].node.children![0].from = [{ id: "missing" }];
  expect(() => drawingSvg(broken)).toThrow();
});

test("a valid but unrelated source id cannot take credit for a group or primitive", () => {
  for (const scope of ["picture", "node", "edge", "primitive"]) {
    const changed = structuredClone(model);
    const picture = changed.root.levels![0].node;
    const group = picture.children![scope === "edge" ? 2 : 0];
    const item = scope === "picture" ? picture : scope === "primitive" ? group.children![0] : group;
    item.from = [{ id: scope === "edge" ? "e1" : "n1" }];
    expect(() => drawingSvg(changed)).toThrow("unsupported or stale graph drawing");
  }
});

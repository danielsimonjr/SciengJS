import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { expandDrawing } from "../../../../src/dxf/expand.ts";
import { readDxf } from "../../../../src/dxf/reader.ts";
import { renderDxfSvg } from "../../../../src/dxf/render.ts";
import { writeModelJson } from "../../../../src/model/json.ts";
import { readModel } from "../../../../src/model/reader.ts";
import { blocksModel, drawBlocks, drawPlaced, registry } from "./blocks.ts";

const fixture = (name: string) => readFileSync(new URL("../../../corpus/dxf/" + name + ".dxf", import.meta.url), "utf8");
const source = fixture("blocks");
const wire = () => writeModelJson(blocksModel(source));

test("the generic expander visits all 26 INSERTs in native DXF draw order", () => {
  const native = readDxf(source);
  const names: string[] = [];
  for (const block of native.blocks.values()) {
    // The DXF cycle check indexes the array. Each actual placement iterates over it once.
    const iterator = block.entities[Symbol.iterator].bind(block.entities);
    block.entities[Symbol.iterator] = () => {
      names.push(block.name);
      return iterator();
    };
  }
  const { shapes } = expandDrawing(native);
  expect(names).toHaveLength(26);
  expect(wire).not.toThrow();
  const text = wire();
  expect(text).not.toContain("SECTION");
  expect(text).toContain('"type":"core:use"');
  const checked = readModel(text, { maxExpansion: 26 }, registry);
  const result = drawBlocks(checked);
  expect(result.placements.map(p => p.definition.key)).toEqual(names);
  expect(new Set(result.placements.map(p => p.id)).size).toBe(26);
  expect(result.shapes).toHaveLength(shapes.length);
  expect(result.svg).toBe(renderDxfSvg(source, {}).svg);
  expect(() => readModel(text, { maxExpansion: 25 }, registry))
    .toThrow(expect.objectContaining({ code: "E_LIMIT", limit: "maxExpansion" }));
});

test("only the wire model supplies geometry and cell placements to the SVG writer", () => {
  const model = JSON.parse(wire());
  const baseline = renderDxfSvg(source, {}).svg;
  const bolt = model.root.children.find((node: { key?: string }) => node.key === "bolt");
  bolt.children[0].props.radius = 1;
  const changed = drawBlocks(readModel(writeModelJson(model), {}, registry));
  expect(changed.svg).not.toBe(baseline);
  expect(changed.placements).toHaveLength(26);
  model.root.children.pop();
  const fewer = drawBlocks(readModel(writeModelJson(model), {}, registry));
  expect(fewer.placements).toHaveLength(25);
  expect(fewer.svg).not.toBe(changed.svg);
});

test("reject a placement cycle and a grid bomb before drawing", () => {
  const model = JSON.parse(wire());
  const flange = model.root.children.find((node: { key?: string }) => node.key === "flange");
  flange.children[1].ends[0].ref = flange.id;
  expect(() => readModel(writeModelJson(model), {}, registry)).toThrow("cyclic use");
  expect(() => blocksModel(fixture("bad/grid-bomb"))).toThrow(expect.objectContaining({ code: "E_LIMIT" }));
});

test("the grid rotates its spacing while nested lines resolve their colour from the insert", () => {
  const { placements } = drawBlocks(readModel(wire(), {}, registry));
  const first = placements[10].matrix;
  const next = placements[11].matrix;
  const secondRow = placements[14].matrix;
  const angle = Math.PI / 12;
  expect(first.slice(12, 14)).toEqual([90, 5]);
  expect(next[12] - first[12]).toBeCloseTo(8 * Math.cos(angle), 10);
  expect(next[13] - first[13]).toBeCloseTo(8 * Math.sin(angle), 10);
  expect(secondRow[12] - first[12]).toBeCloseTo(-10 * Math.sin(angle), 10);
  expect(secondRow[13] - first[13]).toBeCloseTo(10 * Math.cos(angle), 10);
  expect(placements[3].definition.children![1].props!.color).toEqual({ byUse: true });
  expect(placements[3].copy.children![1].props!.color).toBe("3");
});

test("the DXF writer rejects invalid properties even if their wire types are valid", () => {
  for (const bad of ["layer", "radius", "vertices"]) {
    const model = JSON.parse(wire());
    const bolt = model.root.children.find((node: { key?: string }) => node.key === "bolt");
    const corner = model.root.children.find((node: { key?: string }) => node.key === "corner");
    if (bad === "layer") delete bolt.children[0].data;
    if (bad === "radius") bolt.children[0].props.radius = -1;
    if (bad === "vertices") corner.children[0].props.vertices.shape = [2, 3];
    const checked = readModel(writeModelJson(model), {}, registry);
    expect(() => drawBlocks(checked), bad).toThrow(expect.objectContaining({ code: "E_INPUT" }));
  }
});

test("the post-expansion writer consumes the supplied matrices without expanding again", () => {
  const checked = readModel(wire(), {}, registry);
  const { placements, svg } = drawBlocks(checked);
  expect(drawPlaced(checked, placements).svg).toBe(svg);
  placements[10].matrix[12] += 2;
  expect(drawPlaced(checked, placements).svg).not.toBe(svg);
});

test("the DXF writer requires a unique definition end for each supplied copy", () => {
  const checked = readModel(wire(), {}, registry);
  const { placements } = drawBlocks(checked);
  const use = checked.model.root.children!.find(n => n.type === "core:use")!;
  const end = use.ends![0];
  use.ends = [{ ...end, role: "other" }];
  expect(() => drawPlaced(checked, placements)).toThrow("definition end");
  use.ends = [end, end];
  expect(() => drawPlaced(checked, placements)).toThrow("definition end");
});

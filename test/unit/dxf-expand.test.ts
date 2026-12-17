import { describe, expect, test } from "bun:test";
import { colourOf, expandDrawing, MAX_DXF_DEPTH, MAX_DXF_EXPANSION, MAX_DXF_TEXT_BYTES, type DxfShape } from "../../src/dxf/expand.ts";
import { readDxf } from "../../src/dxf/reader.ts";
import { dxfFile, entities, groups, section } from "../support/dxf.ts";
import { rejection } from "../support/rejections.ts";

const K = (4 / 3) * Math.tan(Math.PI / 8);
const r = (value: number): number => Math.round(value * 1e6) / 1e6 + 0;

/** The shapes of a source, with each number rounded to six decimals. */
function shapes(source: string, layers?: string[]): unknown[] {
  return expandDrawing(readDxf(source), layers === undefined ? undefined : new Set(layers)).shapes.map(rounded);
}

function rounded(shape: DxfShape): unknown {
  if (shape.kind === "text") return { ...shape, x: r(shape.x), y: r(shape.y), height: r(shape.height), angle: r(shape.angle) };
  return { ...shape, start: shape.start.map(r), curves: shape.curves.map((curve) => curve.map(r)) };
}

const fault = (source: string): (string | number | undefined)[] => {
  const error = rejection(() => expandDrawing(readDxf(source)));
  return [error.code, error.message, error.line];
};

const BLACK = "#000000";
const LINE = [0, "LINE", 10, 0, 20, 0, 11, 1, 21, 0];
/** A block with one line from (0, 0) to (1, 0). */
const UNIT = [0, "BLOCK", 2, "unit", ...LINE, 0, "ENDBLK"];
const withBlocks = (blocks: (number | string)[], ...list: (number | string)[]): string => dxfFile(section("BLOCKS", ...blocks), section("ENTITIES", ...list));

describe("the colours of the index", () => {
  test("the first nine colours are exact, and each other index has no colour", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].map(colourOf)).toEqual(["#ff0000", "#ffff00", "#00ff00", "#00ffff", "#0000ff", "#ff00ff", "#000000", "#808080", "#c0c0c0"]);
    expect([0, 10, 255, 256, -1, 1.5].map(colourOf)).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
  });
});

describe("the shapes of the entities", () => {
  test("a LINE is a path with one straight part", () => {
    expect(shapes(entities(0, "LINE", 10, 1, 20, 2, 11, 3, 21, 4))).toEqual([{ kind: "path", colour: BLACK, start: [1, 2], curves: [[3, 4]], closed: false }]);
  });

  test("a CIRCLE is four cubic curves from its right point, closed", () => {
    expect(shapes(entities(0, "CIRCLE", 10, 1, 20, 2, 40, 1))).toEqual([
      {
        kind: "path",
        colour: BLACK,
        start: [2, 2],
        closed: true,
        curves: [
          [2, 2 + K, 1 + K, 3, 1, 3],
          [1 - K, 3, 0, 2 + K, 0, 2],
          [0, 2 - K, 1 - K, 1, 1, 1],
          [1 + K, 1, 2, 2 - K, 2, 2],
        ].map((curve) => curve.map(r)),
      },
    ]);
  });

  test("an ARC goes counter-clockwise from its start angle to its end angle", () => {
    expect(shapes(entities(0, "ARC", 10, 0, 20, 0, 40, 2, 50, 90, 51, 180))).toEqual([{ kind: "path", colour: BLACK, start: [0, 2], closed: false, curves: [[-2 * K, 2, -2, 2 * K, -2, 0].map(r)] }]);
    // The start of an arc about (3, 4) with the radius 2 at 30 degrees is (3 + 2 cos, 4 + 2 sin).
    const offset = shapes(entities(0, "ARC", 10, 3, 20, 4, 40, 2, 50, 30, 51, 60)) as { start: number[]; curves: number[][] }[];
    expect(offset[0]?.start).toEqual([r(3 + Math.sqrt(3)), 5]);
    expect(offset[0]?.curves.map((curve) => curve.slice(4))).toEqual([[4, r(4 + Math.sqrt(3))]]);
    const wrap = shapes(entities(0, "ARC", 10, 0, 20, 0, 40, 1, 50, 270, 51, 90)) as { start: number[]; curves: number[][] }[];
    expect(wrap[0]?.start).toEqual([0, -1]);
    expect(wrap[0]?.curves.map((curve) => curve.slice(4))).toEqual([[1, 0], [0, 1]]);
    const full = shapes(entities(0, "ARC", 10, 0, 20, 0, 40, 1, 50, 30, 51, 30)) as { closed: boolean; curves: number[][] }[];
    expect([full[0]?.closed, full[0]?.curves.length]).toEqual([false, 4]);
  });

  test("an ELLIPSE has its minor axis on the left of its major axis", () => {
    expect(shapes(entities(0, "ELLIPSE", 10, 10, 20, 20, 11, 0, 21, 2, 40, 0.5, 41, 0, 42, Math.PI / 2))).toEqual([
      { kind: "path", colour: BLACK, start: [10, 22], closed: false, curves: [[10 - K, 22, 9, 20 + 2 * K, 9, 20].map(r)] },
    ]);
  });

  test("an ELLIPSE with a turned major axis starts at the point of its start parameter", () => {
    // The centre (10, 20), the major axis (4, 2) and the ratio 0.5: the minor axis is (-1, 2). At t = pi/6 the
    // point is (10 + 4 cos - sin, 20 + 2 cos + 2 sin).
    const S = Math.sqrt(3) / 2;
    const part = shapes(entities(0, "ELLIPSE", 10, 10, 20, 20, 11, 4, 21, 2, 40, 0.5, 41, Math.PI / 6, 42, Math.PI / 2)) as { start: number[]; curves: number[][] }[];
    expect(part[0]?.start).toEqual([r(10 + 4 * S - 0.5), r(20 + 2 * S + 1)]);
    expect(part[0]?.curves.map((curve) => curve.slice(4))).toEqual([[9, 22]]);
  });

  test("a full ELLIPSE is closed, and a part of an ELLIPSE is not", () => {
    const full = shapes(entities(0, "ELLIPSE", 10, 0, 20, 0, 11, 2, 21, 0, 40, 0.5)) as { closed: boolean; start: number[]; curves: number[][] }[];
    expect([full[0]?.closed, full[0]?.start, full[0]?.curves.length]).toEqual([true, [2, 0], 4]);
    expect(full[0]?.curves.map((curve) => curve.slice(4))).toEqual([[0, 1], [-2, 0], [0, -1], [2, 0]]);
    const part = shapes(entities(0, "ELLIPSE", 10, 0, 20, 0, 11, 2, 21, 0, 40, 0.5, 41, 3, 42, 1)) as { closed: boolean; curves: number[][] }[];
    expect([part[0]?.closed, part[0]?.curves.length]).toEqual([false, 3]);
  });

  test("a polyline has a straight part for a bulge of 0 and an arc for another bulge", () => {
    expect(shapes(entities(0, "LWPOLYLINE", 10, 0, 20, 0, 10, 2, 20, 0, 42, Math.tan(Math.PI / 8), 10, 1, 20, 1))).toEqual([
      // The arc is a quarter of the circle about (1, 0) with the radius 1, from (2, 0) to (1, 1).
      { kind: "path", colour: BLACK, start: [0, 0], closed: false, curves: [[2, 0], [2, K, 1 + K, 1, 1, 1].map(r)] },
    ]);
  });

  test("a bulge of 1 is a half circle of two curves", () => {
    const half = shapes(entities(0, "LWPOLYLINE", 10, 0, 20, 0, 42, 1, 10, 2, 20, 0)) as { curves: number[][] }[];
    expect(half[0]?.curves.map((curve) => curve.slice(4))).toEqual([[1, -1], [2, 0]]);
    const other = shapes(entities(0, "LWPOLYLINE", 10, 0, 20, 0, 42, -1, 10, 2, 20, 0)) as { curves: number[][] }[];
    expect(other[0]?.curves.map((curve) => curve.slice(4))).toEqual([[1, 1], [2, 0]]);
  });

  test("a closed polyline has a part from its last vertex to its first vertex, with the bulge of the last vertex", () => {
    const closed = shapes(entities(0, "LWPOLYLINE", 70, 1, 10, 0, 20, 0, 10, 2, 20, 0, 42, 1, 10, 2, 20, 2, 42, 0, 10, 0, 20, 2, 42, 1)) as { closed: boolean; curves: number[][] }[];
    expect(closed[0]?.closed).toBe(true);
    expect(closed[0]?.curves.map((curve) => curve.slice(-2))).toEqual([[2, 0], [3, 1], [2, 2], [0, 2], [-1, 1], [0, 0]]);
    const open = shapes(entities(0, "LWPOLYLINE", 70, 0, 10, 0, 20, 0, 10, 2, 20, 0, 10, 2, 20, 2, 42, 1)) as { closed: boolean; curves: number[][] }[];
    expect([open[0]?.closed, open[0]?.curves]).toEqual([false, [[2, 0], [2, 2]]]);
  });

  test("a bulge between two vertices at the same point is a straight part", () => {
    expect(shapes(entities(0, "LWPOLYLINE", 10, 1, 20, 1, 42, 1, 10, 1, 20, 1, 10, 2, 20, 2))).toEqual([{ kind: "path", colour: BLACK, start: [1, 1], closed: false, curves: [[1, 1], [2, 2]] }]);
    const sameX = shapes(entities(0, "LWPOLYLINE", 10, 1, 20, 1, 42, 1, 10, 1, 20, 3)) as { curves: number[][] }[];
    expect(sameX[0]?.curves.length).toBe(2);
    const sameY = shapes(entities(0, "LWPOLYLINE", 10, 1, 20, 1, 42, 1, 10, 3, 20, 1)) as { curves: number[][] }[];
    expect(sameY[0]?.curves.length).toBe(2);
  });

  test("a POLYLINE draws as an LWPOLYLINE", () => {
    expect(shapes(entities(0, "POLYLINE", 70, 1, 0, "VERTEX", 10, 0, 20, 0, 0, "VERTEX", 10, 4, 20, 0, 0, "VERTEX", 10, 4, 20, 3, 0, "SEQEND"))).toEqual([
      { kind: "path", colour: BLACK, start: [0, 0], closed: true, curves: [[4, 0], [4, 3], [0, 0]] },
    ]);
  });

  test("a SPLINE is straight parts between its points", () => {
    expect(shapes(entities(0, "SPLINE", 70, 1, 11, 0, 21, 0, 11, 1, 21, 2, 11, 3, 21, 1))).toEqual([{ kind: "path", colour: BLACK, start: [0, 0], closed: true, curves: [[1, 2], [3, 1], [0, 0]] }]);
    expect(shapes(entities(0, "SPLINE", 10, 0, 20, 0, 10, 1, 20, 2))).toEqual([{ kind: "path", colour: BLACK, start: [0, 0], closed: false, curves: [[1, 2]] }]);
  });

  test("a TEXT is one text shape at its point, with its angle in radians", () => {
    expect(shapes(entities(0, "TEXT", 10, 1, 20, 2, 40, 2.5, 1, "abc", 50, 90, 62, 1))).toEqual([{ kind: "text", colour: "#ff0000", x: 1, y: 2, height: 2.5, angle: r(Math.PI / 2), text: "abc" }]);
    expect(shapes(entities(0, "TEXT", 10, 1, 20, 2, 40, 2.5, 1, ""))).toEqual([]);
  });

  test("an MTEXT is one text shape for each line that has text, below its point", () => {
    expect(shapes(entities(0, "MTEXT", 10, 10, 20, 20, 40, 3, 1, "one\\P\\Pthree"))).toEqual([
      { kind: "text", colour: BLACK, x: 10, y: 17, height: 3, angle: 0, text: "one" },
      { kind: "text", colour: BLACK, x: 10, y: 7, height: 3, angle: 0, text: "three" },
    ]);
    expect(shapes(entities(0, "MTEXT", 10, 10, 20, 20, 40, 3, 50, 90, 1, "a\\Pb"))).toEqual([
      { kind: "text", colour: BLACK, x: 13, y: 20, height: 3, angle: r(Math.PI / 2), text: "a" },
      { kind: "text", colour: BLACK, x: 18, y: 20, height: 3, angle: r(Math.PI / 2), text: "b" },
    ]);
  });
});

describe("the colour and the layer of a shape", () => {
  const TABLE = section("TABLES", 0, "TABLE", 2, "LAYER", 0, "LAYER", 2, "red", 62, 1, 0, "LAYER", 2, "off", 62, -5, 0, "LAYER", 2, "frozen", 62, 3, 70, 1, 0, "LAYER", 2, "odd", 62, 30, 0, "ENDTAB");
  const on = (layer: string, ...more: (number | string)[]): (number | string)[] => [0, "LINE", 8, layer, 10, 0, 20, 0, 11, 1, 21, 0, ...more];
  const colours = (list: (number | string)[], layers?: string[]): string[] => (shapes(dxfFile(TABLE, section("ENTITIES", ...list)), layers) as { colour: string }[]).map((shape) => shape.colour);

  test("the colour comes from the entity, or from its layer", () => {
    expect(colours([...on("red"), ...on("red", 62, 256), ...on("red", 62, 5), ...on("new"), ...on("0", 62, 8)])).toEqual(["#ff0000", "#ff0000", "#0000ff", BLACK, "#808080"]);
  });

  test("a colour of the insert at the top level is black, with no warning", () => {
    const result = expandDrawing(readDxf(dxfFile(TABLE, section("ENTITIES", ...on("red", 62, 0)))));
    expect(result.shapes.map((shape) => shape.colour)).toEqual([BLACK]);
    expect(result.warnings).toEqual([]);
  });

  test("an index outside 1 to 9 draws black, with one warning that has the number of the entities", () => {
    const result = expandDrawing(readDxf(dxfFile(TABLE, section("ENTITIES", ...on("odd"), ...on("red", 62, 10), ...on("red", 62, 255), ...on("red"), ...on("red", 62, -2)))));
    expect(result.shapes.map((shape) => shape.colour)).toEqual([BLACK, BLACK, BLACK, "#ff0000", BLACK]);
    expect(result.warnings).toEqual(["a colour index outside 1 to 9 draws black: 4 entities"]);
    expect(expandDrawing(readDxf(dxfFile(TABLE, section("ENTITIES", ...on("odd"))))).warnings).toEqual(["a colour index outside 1 to 9 draws black: 1 entities"]);
  });

  test("a layer that is off or frozen is not drawn", () => {
    expect(colours([...on("off"), ...on("frozen"), ...on("red")])).toEqual(["#ff0000"]);
    expect(expandDrawing(readDxf(dxfFile(TABLE, section("ENTITIES", ...on("off", 62, 30))))).warnings).toEqual([]);
  });

  test("the layer list selects the layers, also a layer that is off or frozen", () => {
    expect(colours([...on("off"), ...on("frozen"), ...on("red"), ...on("0")], ["off", "frozen"])).toEqual(["#0000ff", "#00ff00"]);
    expect(colours([...on("off"), ...on("red"), ...on("0")], [])).toEqual([]);
  });

  test("an entity on layer 0 of a block takes the layer of its insert, and another layer stays", () => {
    const blocks = section("BLOCKS", 0, "BLOCK", 2, "b", ...on("0"), ...on("red"), ...on("off"), ...on("0", 62, 4), 0, "ENDBLK", 0, "BLOCK", 2, "outer", 0, "INSERT", 2, "b", 10, 0, 20, 0, 0, "ENDBLK");
    const insert = (layer: string, block = "b"): string => dxfFile(TABLE, blocks, section("ENTITIES", 0, "INSERT", 8, layer, 2, block, 10, 0, 20, 0));
    expect((shapes(insert("frozen"), ["frozen", "red", "off", "0"]) as { colour: string }[]).map((shape) => shape.colour)).toEqual(["#00ff00", "#ff0000", "#0000ff", "#00ffff"]);
    expect((shapes(insert("frozen")) as { colour: string }[]).map((shape) => shape.colour)).toEqual(["#ff0000"]);
    expect((shapes(insert("red")) as { colour: string }[]).map((shape) => shape.colour)).toEqual(["#ff0000", "#ff0000", "#00ffff"]);
    expect((shapes(insert("0"), ["0"]) as { colour: string }[]).map((shape) => shape.colour)).toEqual([BLACK, "#00ffff"]);
    // The inner insert is on layer 0 of the block `outer`, so the layer goes down two levels.
    expect((shapes(insert("red", "outer")) as { colour: string }[]).map((shape) => shape.colour)).toEqual(["#ff0000", "#ff0000", "#00ffff"]);
  });

  test("an entity with the colour 0 takes the colour of its insert", () => {
    const blocks = section("BLOCKS", 0, "BLOCK", 2, "b", ...on("red", 62, 0), ...on("red"), 0, "ENDBLK", 0, "BLOCK", 2, "outer", 0, "INSERT", 2, "b", 10, 0, 20, 0, 62, 0, 0, "INSERT", 2, "b", 10, 0, 20, 0, 62, 6, 0, "INSERT", 8, "red", 2, "b", 10, 0, 20, 0, 0, "ENDBLK");
    const insert = (block: string, ...more: (number | string)[]): string => dxfFile(TABLE, blocks, section("ENTITIES", 0, "INSERT", 2, block, 10, 0, 20, 0, ...more));
    expect((shapes(insert("b", 62, 2)) as { colour: string }[]).map((shape) => shape.colour)).toEqual(["#ffff00", "#ff0000"]);
    expect((shapes(insert("b")) as { colour: string }[]).map((shape) => shape.colour)).toEqual([BLACK, "#ff0000"]);
    expect((shapes(insert("b", 8, "red")) as { colour: string }[]).map((shape) => shape.colour)).toEqual(["#ff0000", "#ff0000"]);
    expect((shapes(insert("outer", 62, 4)) as { colour: string }[]).map((shape) => shape.colour)).toEqual(["#00ffff", "#ff0000", "#ff00ff", "#ff0000", "#ff0000", "#ff0000"]);
  });
});

describe("the expansion of an insert", () => {
  test("an insert draws the entities of its block at its point, from the base point of the block", () => {
    const block = [0, "BLOCK", 2, "b", 10, 1, 20, 1, 0, "LINE", 10, 1, 20, 1, 11, 2, 21, 3, 0, "ENDBLK"];
    expect(shapes(withBlocks(block, 0, "INSERT", 2, "b", 10, 10, 20, 20))).toEqual([{ kind: "path", colour: BLACK, start: [10, 20], closed: false, curves: [[11, 22]] }]);
  });

  test("an insert has a scale and a rotation", () => {
    expect(shapes(withBlocks(UNIT, 0, "INSERT", 2, "unit", 10, 5, 20, 5, 41, 2, 42, 3, 50, 90))).toEqual([{ kind: "path", colour: BLACK, start: [5, 5], closed: false, curves: [[5, 7]] }]);
  });

  test("a circle of an insert with two scales is an ellipse", () => {
    const block = [0, "BLOCK", 2, "c", 0, "CIRCLE", 10, 0, 20, 0, 40, 1, 0, "ENDBLK"];
    const result = shapes(withBlocks(block, 0, "INSERT", 2, "c", 10, 10, 20, 0, 41, 3, 42, 2)) as { start: number[]; curves: number[][] }[];
    expect(result[0]?.start).toEqual([13, 0]);
    expect(result[0]?.curves[0]).toEqual([13, 2 * K, 10 + 3 * K, 2, 10, 2].map(r));
    expect(result[0]?.curves.map((curve) => curve.slice(4))).toEqual([[10, 2], [7, 0], [10, -2], [13, 0]]);
  });

  test("the grid of an insert gives a copy for each cell, row by row", () => {
    const result = shapes(withBlocks(UNIT, 0, "INSERT", 2, "unit", 10, 0, 20, 0, 70, 3, 71, 2, 44, 10, 45, 5)) as { start: number[] }[];
    expect(result.map((shape) => shape.start)).toEqual([[0, 0], [10, 0], [20, 0], [0, 5], [10, 5], [20, 5]]);
  });

  test("a block can hold an insert, and the two matrices multiply", () => {
    const blocks = [...UNIT, 0, "BLOCK", 2, "pair", 0, "INSERT", 2, "unit", 10, 0, 20, 0, 0, "INSERT", 2, "unit", 10, 0, 20, 1, 41, 2, 0, "ENDBLK"];
    expect(shapes(withBlocks(blocks, 0, "INSERT", 2, "pair", 10, 10, 20, 10, 50, 90))).toEqual([
      { kind: "path", colour: BLACK, start: [10, 10], closed: false, curves: [[10, 11]] },
      { kind: "path", colour: BLACK, start: [9, 10], closed: false, curves: [[9, 12]] },
    ]);
  });

  test("a text of an insert takes the scale and the rotation", () => {
    const block = [0, "BLOCK", 2, "t", 0, "TEXT", 10, 1, 20, 0, 40, 2, 1, "a", 50, 20, 0, "MTEXT", 10, 0, 20, 0, 40, 1, 1, "m", 0, "ENDBLK"];
    expect(shapes(withBlocks(block, 0, "INSERT", 2, "t", 10, 10, 20, 10, 41, 3, 42, 3, 50, 60))).toEqual([
      { kind: "text", colour: BLACK, x: 11.5, y: r(10 + 3 * Math.sin(Math.PI / 3)), height: 6, angle: r((80 * Math.PI) / 180), text: "a" },
      { kind: "text", colour: BLACK, x: r(10 + 3 * Math.sin(Math.PI / 3)), y: 8.5, height: 3, angle: r(Math.PI / 3), text: "m" },
    ]);
    // With two scales, the height follows the scale across the text line.
    const wide = shapes(withBlocks(block, 0, "INSERT", 2, "t", 10, 0, 20, 0, 41, 4, 42, 2)) as { height: number; angle: number }[];
    expect(wide[1]).toMatchObject({ height: 2, angle: 0 });
  });

  test("an insert of a block that the file does not hold draws nothing", () => {
    expect(shapes(withBlocks(UNIT, 0, "INSERT", 2, "none", 10, 0, 20, 0, ...LINE))).toEqual([{ kind: "path", colour: BLACK, start: [0, 0], closed: false, curves: [[1, 0]] }]);
  });

  test("a block that inserts itself rejects with the line of the insert, also when no entity inserts it", () => {
    expect(fault(dxfFile(section("BLOCKS", 0, "BLOCK", 2, "a", 0, "INSERT", 2, "a", 10, 0, 20, 0, 0, "ENDBLK")))).toEqual(["E_INPUT", "line 9: the block a inserts itself", 9]);
  });

  test("a block that inserts itself through other blocks rejects", () => {
    const insert = (name: string): (number | string)[] => [0, "INSERT", 2, name, 10, 0, 20, 0];
    const block = (name: string, ...inner: (number | string)[]): (number | string)[] => [0, "BLOCK", 2, name, ...inner, 0, "ENDBLK"];
    const loop = dxfFile(section("BLOCKS", ...block("a", ...LINE, ...insert("b")), ...block("b", ...insert("leaf"), ...insert("c")), ...block("c", ...insert("a")), ...block("leaf")));
    expect(fault(loop)).toEqual(["E_INPUT", "line 55: the block a inserts itself", 55]);
  });

  test("two inserts of the same block in one block are no loop", () => {
    const insert = (name: string): (number | string)[] => [0, "INSERT", 2, name, 10, 0, 20, 0];
    const blocks = [0, "BLOCK", 2, "top", ...insert("mid"), ...insert("mid"), ...insert("unit"), 0, "ENDBLK", 0, "BLOCK", 2, "mid", ...insert("unit"), 0, "ENDBLK", ...UNIT];
    expect(shapes(withBlocks(blocks, ...insert("top"))).length).toBe(3);
  });

  test("the depth limit of the inserts", () => {
    expect(MAX_DXF_DEPTH).toBe(16);
    const chain = (depth: number): string => {
      const blocks: (number | string)[] = [];
      for (let level = 1; level <= depth; level += 1) {
        blocks.push(0, "BLOCK", 2, `b${level}`, ...(level === depth ? LINE : [0, "INSERT", 2, `b${level + 1}`, 10, 1, 20, 0]), 0, "ENDBLK");
      }
      return withBlocks(blocks, 0, "INSERT", 2, "b1", 10, 0, 20, 0);
    };
    expect(shapes(chain(MAX_DXF_DEPTH))).toEqual([{ kind: "path", colour: BLACK, start: [15, 0], closed: false, curves: [[16, 0]] }]);
    // The insert of the block 17 is in the block 16. A block before it has 14 lines, and the section starts with 4 lines.
    expect(fault(chain(MAX_DXF_DEPTH + 1))).toEqual(["E_LIMIT", "the inserts nest deeper than 16 blocks", 4 + 15 * 14 + 5]);
  });

  test("the limit of the expansion counts each copy, each entity and each vertex", () => {
    expect(MAX_DXF_EXPANSION).toBe(500_000);
    // One copy counts 1, and the line of the block counts 1.
    const grid = (columns: number, rows: number): string => withBlocks(UNIT, 0, "INSERT", 2, "unit", 10, 0, 20, 0, 70, columns, 71, rows);
    expect(shapes(grid(500, 500)).length).toBe(250_000);
    expect(fault(grid(500, 501))).toEqual(["E_LIMIT", "the expansion of the drawing is over the limit of 500000", 27]);
    expect(fault(grid(30000, 30000))[0]).toBe("E_LIMIT");
  });

  test("a grid of a block with no entity stops at the limit", () => {
    const empty = [0, "BLOCK", 2, "empty", 0, "ENDBLK"];
    expect(shapes(withBlocks(empty, 0, "INSERT", 2, "empty", 10, 0, 20, 0, 70, 1000, 71, 500))).toEqual([]);
    const start = performance.now();
    expect(fault(withBlocks(empty, 0, "INSERT", 2, "empty", 10, 0, 20, 0, 70, 32767, 71, 32767))).toEqual(["E_LIMIT", "the expansion of the drawing is over the limit of 500000", 17]);
    expect(performance.now() - start).toBeLessThan(2000);
  });

  test("a small file of nested inserts stops at the limit", () => {
    // Each block inserts the next block ten times, so six levels give one million lines.
    const blocks: (number | string)[] = [];
    for (let level = 1; level <= 6; level += 1) {
      blocks.push(0, "BLOCK", 2, `b${level}`, 0, "INSERT", 2, level === 6 ? "unit" : `b${level + 1}`, 10, 0, 20, 0, 70, 10, 44, 1, 0, "ENDBLK");
    }
    const source = withBlocks([...blocks, ...UNIT], 0, "INSERT", 2, "b1", 10, 0, 20, 0);
    expect(source.length).toBeLessThan(1000);
    expect(fault(source)[0]).toBe("E_LIMIT");
    expect(shapes(withBlocks([...blocks, ...UNIT], 0, "INSERT", 2, "b3", 10, 0, 20, 0)).length).toBe(10_000);
  });

  test("each vertex of a polyline and each line of a text counts", () => {
    const vertices = Array.from({ length: 9999 }, (_, index) => [10, index, 20, 0]).flat();
    const block = [0, "BLOCK", 2, "p", 0, "LWPOLYLINE", ...vertices, 0, "ENDBLK"];
    // One copy counts 1 + 1 + 9999 = 10001, so 49 copies fit and 50 copies do not.
    expect(shapes(withBlocks(block, 0, "INSERT", 2, "p", 10, 0, 20, 0, 70, 49)).length).toBe(49);
    expect(fault(withBlocks(block, 0, "INSERT", 2, "p", 10, 0, 20, 0, 70, 50))[0]).toBe("E_LIMIT");
    const text = [0, "BLOCK", 2, "t", 0, "MTEXT", 10, 0, 20, 0, 40, 1, 1, "\\P".repeat(997), 0, "ENDBLK"];
    // One copy counts 1 + 1 + 998 lines = 1000, so 500 copies fit and 501 copies do not.
    expect(shapes(withBlocks(text, 0, "INSERT", 2, "t", 10, 0, 20, 0, 70, 500))).toEqual([]);
    expect(fault(withBlocks(text, 0, "INSERT", 2, "t", 10, 0, 20, 0, 70, 501))[0]).toBe("E_LIMIT");
    const spline = [0, "BLOCK", 2, "s", 0, "SPLINE", ...vertices, 0, "ENDBLK"];
    expect(shapes(withBlocks(spline, 0, "INSERT", 2, "s", 10, 0, 20, 0, 70, 49)).length).toBe(49);
    expect(fault(withBlocks(spline, 0, "INSERT", 2, "s", 10, 0, 20, 0, 70, 50))[0]).toBe("E_LIMIT");
  });

  test("the entities of the top level count also", () => {
    const lines = (count: number): string => dxfFile(groups(0, "SECTION", 2, "ENTITIES") + groups(...LINE).repeat(count) + groups(0, "ENDSEC"));
    expect(shapes(lines(50_000)).length).toBe(50_000);
  });

  test("the limit of the text counts the UTF-8 bytes of each text that the expansion places", () => {
    expect(MAX_DXF_TEXT_BYTES).toBe(10_485_760);
    // A text of 4096 bytes: 2560 copies give 10 485 760 bytes, and one more copy is over the limit.
    const block = (text: string): (number | string)[] => [0, "BLOCK", 2, "t", 0, "TEXT", 8, "words", 10, 0, 20, 0, 40, 1, 1, text, 0, "ENDBLK"];
    const grid = (text: string, columns: number, rows: number): string =>
      withBlocks(block(text), 0, "INSERT", 2, "t", 10, 0, 20, 0, 70, columns, 71, rows, 44, 10, 45, 10);
    for (const text of ["a".repeat(4096), "\u00fc".repeat(2048)]) {
      expect(shapes(grid(text, 2560, 1)).length).toBe(2560);
      // The error has the line of the TEXT in the block: the section starts with 4 lines, and the block with 4 lines.
      expect(fault(grid(text, 2561, 1))).toEqual(["E_LIMIT", "the text of the drawing is over the limit of 10485760 bytes", 9]);
    }
    // A text on a layer that does not draw is not placed, so it does not count.
    expect(expandDrawing(readDxf(grid("a".repeat(4096), 500, 332)), new Set(["other"])).shapes).toEqual([]);
  });

  test("a small file with many copies of a long text stops at the limit of the text, fast", () => {
    const block = [0, "BLOCK", 2, "t", 0, "TEXT", 10, 0, 20, 0, 40, 1, 1, "a".repeat(4096), 0, "ENDBLK"];
    const source = withBlocks(block, 0, "INSERT", 2, "t", 10, 0, 20, 0, 70, 500, 71, 332, 44, 10, 45, 10);
    expect(source.length).toBeLessThan(4500);
    const start = performance.now();
    expect(fault(source)[0]).toBe("E_LIMIT");
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

import { describe, expect, test } from "bun:test";
import { DXF_DEFAULT_WIDTH, DXF_MARGIN, DXF_MAX_SIDE, DXF_MIN_SIDE, drawDxf, shapesBox } from "../../src/dxf/draw.ts";
import type { DxfShape, PathShape, TextShape } from "../../src/dxf/expand.ts";
import { readDxfPage, renderDxfSvg } from "../../src/dxf/render.ts";
import { FORBIDDEN_CHAR_WARNING } from "../../src/svg/safe.ts";
import { dxfFile, entities, section } from "../support/dxf.ts";
import { rejection } from "../support/rejections.ts";

const BLACK = "#000000";
const line = (x1: number, y1: number, x2: number, y2: number, colour = BLACK): PathShape => ({ kind: "path", colour, start: [x1, y1], curves: [[x2, y2]], closed: false });
const text = (x: number, y: number, height: number, value: string, angle = 0, colour = BLACK): TextShape => ({ kind: "text", colour, x, y, height, angle, text: value });
const HEAD = (width: number, height: number): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n<rect width="${width}" height="${height}" fill="#fff"/>\n`;
const PATH = (d: string, colour = BLACK): string => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>\n`;
const svgOf = (shapes: DxfShape[], page: { width?: number; height?: number } = {}): string => drawDxf(shapes, page).svg;

describe("the box of the shapes", () => {
  test("no shape has no box", () => {
    expect(shapesBox([])).toBeUndefined();
  });

  test("the box holds the start and the end of each straight part", () => {
    expect(shapesBox([line(1, 2, 3, -4), line(-5, 0, 0, 6)])).toEqual({ minX: -5, minY: -4, maxX: 3, maxY: 6 });
    expect(shapesBox([line(1, 2, 1, 2)])).toEqual({ minX: 1, minY: 2, maxX: 1, maxY: 2 });
    expect(shapesBox([{ kind: "path", colour: BLACK, start: [0, 0], curves: [[1, 5], [-2, 1], [0, -3]], closed: true }])).toEqual({ minX: -2, minY: -3, maxX: 1, maxY: 5 });
  });

  test("the box holds the turning points of a cubic curve, not its control points", () => {
    // The curve goes from (0, 0) to (3, 0) with the control points (1, 4) and (2, 4). Its top is at y = 3.
    expect(shapesBox([{ kind: "path", colour: BLACK, start: [0, 0], curves: [[1, 4, 2, 4, 3, 0]], closed: false }])).toEqual({ minX: 0, minY: 0, maxX: 3, maxY: 3 });
    // The curve goes from (0, 0) to (0, 3) with the control points (-4, 1) and (-4, 2). Its left is at x = -3.
    expect(shapesBox([{ kind: "path", colour: BLACK, start: [0, 0], curves: [[-4, 1, -4, 2, 0, 3]], closed: false }])).toEqual({ minX: -3, minY: 0, maxX: 0, maxY: 3 });
    // The second curve starts at the end of the first curve.
    const two = shapesBox([{ kind: "path", colour: BLACK, start: [0, 0], curves: [[10, 0], [10, 4, 12, 4, 12, 0]], closed: false }]);
    expect(two).toEqual({ minX: 0, minY: 0, maxX: 12, maxY: 3 });
    const afterCurve = shapesBox([{ kind: "path", colour: BLACK, start: [0, 0], curves: [[0, 4, 2, 4, 2, 0], [2, -4, 4, -4, 4, 0]], closed: false }]);
    expect(afterCurve).toEqual({ minX: 0, minY: -3, maxX: 4, maxY: 3 });
  });

  test("the box of a text is an estimate: 0.6 of the height for each character", () => {
    expect(shapesBox([text(10, 20, 5, "abcd")])).toEqual({ minX: 10, minY: 20, maxX: 22, maxY: 25 });
    const turned = shapesBox([text(10, 20, 5, "abcd", Math.PI / 2)]) as { minX: number; minY: number; maxX: number; maxY: number };
    expect([turned.minX, turned.minY, turned.maxX, turned.maxY].map((value) => Math.round(value * 1e6) / 1e6)).toEqual([5, 20, 10, 32]);
    // At 30 degrees, each corner of the text box but one is the only corner at one side of the box.
    const S = Math.sqrt(3) / 2;
    const up = shapesBox([text(0, 0, 10, "ab", Math.PI / 6)]) as { minX: number; minY: number; maxX: number; maxY: number };
    expect([up.minX, up.minY, up.maxX, up.maxY].map((value) => Math.round(value * 1e6) / 1e6 + 0)).toEqual([-5, 0, 12 * S, 6 + 10 * S].map((value) => Math.round(value * 1e6) / 1e6));
    const down = shapesBox([text(0, 0, 10, "ab", -Math.PI / 6)]) as { minX: number; minY: number; maxX: number; maxY: number };
    expect([down.minX, down.minY, down.maxX, down.maxY].map((value) => Math.round(value * 1e6) / 1e6 + 0)).toEqual([0, -6, 12 * S + 5, 10 * S].map((value) => Math.round(value * 1e6) / 1e6));
    const half = shapesBox([text(0, 0, 10, "ab", Math.PI)]) as { minX: number; minY: number; maxX: number; maxY: number };
    expect([half.minX, half.minY, half.maxX, half.maxY].map((value) => Math.round(value * 1e6) / 1e6 + 0)).toEqual([-12, -10, 0, 0]);
  });
});

describe("the page of a DXF drawing", () => {
  test("the constants of the page", () => {
    expect([DXF_MARGIN, DXF_DEFAULT_WIDTH, DXF_MIN_SIDE, DXF_MAX_SIDE]).toEqual([16, 800, 64, 8192]);
  });

  test("the default page is 800 wide, and its height follows the shape of the drawing", () => {
    const drawing = drawDxf([line(0, 0, 100, 50)], {});
    expect([drawing.width, drawing.height]).toEqual([800, 416]);
    // The scale is 768 / 100. The Y axis is flipped: the point (0, 0) is at the bottom left.
    expect(drawing.svg).toBe(HEAD(800, 416) + PATH("M16 400L784 16") + "</svg>\n");
  });

  test("the height is a whole number, rounded up", () => {
    // 768 * 1 / 3 = 256, and 768 * 0.3334 = 256.05.
    expect(drawDxf([line(0, 0, 3, 1)], {}).height).toBe(288);
    expect(drawDxf([line(0, 0, 1, 0.3334)], {}).height).toBe(289);
  });

  test("the drawing moves to the page: the least corner of the box is not at the origin", () => {
    expect(svgOf([line(1000, -500, 1100, -450)])).toBe(HEAD(800, 416) + PATH("M16 400L784 16") + "</svg>\n");
  });

  test("with a width and a height, the drawing fits inside the margins and is in the middle", () => {
    // The scale is 168 / 100. The drawing is 84 high, so 58 are free above it.
    expect(svgOf([line(0, 0, 100, 50)], { width: 200, height: 200 })).toBe(HEAD(200, 200) + PATH("M16 142L184 58") + "</svg>\n");
    // The scale is 68 / 50. The drawing is 136 wide, so 132 are free on its left.
    expect(svgOf([line(0, 0, 100, 50)], { width: 400, height: 100 })).toBe(HEAD(400, 100) + PATH("M132 84L268 16") + "</svg>\n");
  });

  test("with a width only, the height follows the width", () => {
    expect(svgOf([line(0, 0, 100, 50)], { width: 232 })).toBe(HEAD(232, 132) + PATH("M16 116L216 16") + "</svg>\n");
  });

  test("with a height only, the width is the default", () => {
    expect(svgOf([line(0, 0, 100, 50)], { height: 232 })).toBe(HEAD(800, 232) + PATH("M200 216L600 16") + "</svg>\n");
  });

  test("a drawing with no width gets a square page", () => {
    expect(svgOf([line(0, 0, 0, 10)])).toBe(HEAD(800, 800) + PATH("M400 784L400 16") + "</svg>\n");
    expect(svgOf([line(0, 0, 0, 10)], { width: 100 })).toBe(HEAD(100, 100) + PATH("M50 84L50 16") + "</svg>\n");
  });

  test("a drawing of one point has the scale 1 and is in the middle", () => {
    expect(svgOf([line(5, 5, 5, 5)])).toBe(HEAD(800, 800) + PATH("M400 400L400 400") + "</svg>\n");
    expect(svgOf([line(5, 5, 5, 5)], { width: 100, height: 300 })).toBe(HEAD(100, 300) + PATH("M50 150L50 150") + "</svg>\n");
  });

  test("a drawing smaller than 1 on a side takes its scale from that side", () => {
    // 0.5 wide and 0.1 high: the scale is 768 / 0.5 = 1536, and the page is 154 + 32 high.
    expect(svgOf([line(0, 0, 0.5, 0.1)])).toBe(HEAD(800, 186) + PATH("M16 169.8L784 16.2") + "</svg>\n");
    // 0.5 wide and 0.5 high on a flat page: the scale is 168 / 0.5 = 336.
    expect(svgOf([line(0, 0, 0.5, 0.5)], { height: 200 })).toBe(HEAD(800, 200) + PATH("M316 184L484 16") + "</svg>\n");
  });

  test("a drawing with no height has the least page height", () => {
    expect(svgOf([line(0, 3, 10, 3)])).toBe(HEAD(800, 64) + PATH("M16 32L784 32") + "</svg>\n");
  });

  test("the height that follows the drawing stays inside the limits", () => {
    // A high drawing: the page is 8192 high, and the scale is 8160 / 100.
    expect(svgOf([line(0, 0, 1, 100)])).toBe(HEAD(800, 8192) + PATH("M359.2 8176L440.8 16") + "</svg>\n");
    // A flat drawing: the page is 64 high, and the scale is 768 / 1000.
    expect(svgOf([line(0, 0, 1000, 1)])).toBe(HEAD(800, 64) + PATH("M16 32.38L784 31.62") + "</svg>\n");
    // 768 * 8160 / 768 = 8160 is the last height with no clamp.
    expect(drawDxf([line(0, 0, 768, 8160)], {}).height).toBe(8192);
    expect(drawDxf([line(0, 0, 768, 8161)], {}).height).toBe(8192);
    expect(drawDxf([line(0, 0, 768, 32)], {}).height).toBe(64);
    expect(drawDxf([line(0, 0, 768, 33)], {}).height).toBe(65);
    expect(drawDxf([line(0, 0, 768, 31)], {}).height).toBe(64);
  });

  test("a coordinate that is not finite rejects with E_INPUT", () => {
    const error = rejection(() => drawDxf([line(0, 0, Infinity, 1)], {}));
    expect([error.code, error.message]).toEqual(["E_INPUT", "a coordinate of the drawing is not a finite number; the scale of an insert is too large"]);
    expect(rejection(() => drawDxf([line(0, Number.NaN, 1, 1)], {})).code).toBe("E_INPUT");
    expect(rejection(() => drawDxf([line(-1e308, 0, 1e308, 1)], {})).code).toBe("E_INPUT");
    expect(rejection(() => drawDxf([line(0, -1e308, 1, 1e308)], {})).code).toBe("E_INPUT");
  });

  test("no shape rejects with E_INPUT", () => {
    const error = rejection(() => drawDxf([], {}));
    expect([error.code, error.message]).toEqual(["E_INPUT", "the drawing has no entity to draw"]);
  });
});

describe("the SVG of a DXF drawing", () => {
  test("a cubic curve and a closed shape", () => {
    const shape: PathShape = { kind: "path", colour: "#ff0000", start: [0, 0], curves: [[100, 0], [100, 50, 50, 100, 0, 100]], closed: true };
    expect(svgOf([shape], { width: 232, height: 232 })).toBe(HEAD(232, 232) + PATH("M16 216L216 216C216 116 116 16 16 16Z", "#ff0000") + "</svg>\n");
  });

  test("shapes of one colour that follow each other are one path element", () => {
    const svg = svgOf([line(0, 0, 100, 0), line(0, 100, 100, 100), line(0, 0, 0, 100, "#ff0000"), line(100, 0, 100, 100)], { width: 232, height: 232 });
    expect(svg).toBe(HEAD(232, 232) + PATH("M16 216L216 216M16 16L216 16") + PATH("M16 216L16 16", "#ff0000") + PATH("M216 216L216 16") + "</svg>\n");
  });

  test("a number has two decimals at most", () => {
    expect(svgOf([line(0, 0, 3, 1), line(1, 1 / 3, 2, 2 / 3)], { width: 132, height: 100 })).toBe(HEAD(132, 100) + PATH("M16 66.67L116 33.33M49.33 55.56L82.67 44.44") + "</svg>\n");
  });

  test("a text has its point, its size from the scale and its colour", () => {
    // The box of the text is 24 wide and 10 high, so the scale is 32.
    expect(svgOf([text(0, 0, 10, "abcd", 0, "#0000ff")])).toBe(HEAD(800, 352) + '<text x="16" y="336" font-family="sans-serif" font-size="320" fill="#0000ff">abcd</text>\n</svg>\n');
  });

  test("a turned text has a rotation about its point, clockwise on the page for a negative angle", () => {
    const svg = svgOf([line(0, 0, 100, 100), text(50, 50, 10, "up", Math.PI / 2), text(20, 80, 5, "down", -Math.PI / 6)], { width: 232, height: 232 });
    expect(svg).toBe(
      HEAD(232, 232) +
        PATH("M16 216L216 16") +
        '<text x="116" y="116" font-family="sans-serif" font-size="20" fill="#000000" transform="rotate(-90 116 116)">up</text>\n' +
        '<text x="56" y="56" font-family="sans-serif" font-size="10" fill="#000000" transform="rotate(30 56 56)">down</text>\n' +
        "</svg>\n",
    );
  });

  test("a path after a text starts a new path element", () => {
    const svg = svgOf([line(0, 0, 100, 100), text(0, 0, 10, "a"), line(0, 100, 100, 0)], { width: 232, height: 232 });
    expect(svg.match(/<path /g)?.length).toBe(2);
    expect(svg.indexOf("<text")).toBeGreaterThan(svg.indexOf("<path"));
    expect(svg.lastIndexOf("<path")).toBeGreaterThan(svg.indexOf("<text"));
  });

  test("each text goes through the escape of XML", () => {
    const svg = svgOf([text(0, 0, 10, `<script>&"'</script>\u0001`)]);
    expect(svg).toContain(">&lt;script&gt;&amp;&quot;&apos;&lt;/script&gt;\ufffd</text>");
    expect(svg).not.toContain("<script");
  });
});

describe("the options of a DXF render", () => {
  test("no option gives an empty page", () => {
    expect(readDxfPage({})).toEqual({});
  });

  test("the width and the height are whole numbers from 64 to 8192", () => {
    expect(readDxfPage({ width: 64, height: 8192 })).toEqual({ width: 64, height: 8192 });
    for (const value of [63, 8193, 100.5, "100", Number.NaN, null, true]) {
      const error = rejection(() => readDxfPage({ width: value }));
      expect([error.code, error.message]).toEqual(["E_INPUT", "option width must be a whole number from 64 to 8192"]);
      expect(rejection(() => readDxfPage({ height: value })).message).toBe("option height must be a whole number from 64 to 8192");
    }
  });

  test("the layer list is a list of names with a comma between the names", () => {
    expect(readDxfPage({ layers: "walls, doors ,0" })).toEqual({ layers: ["walls", "doors", "0"] });
    expect(readDxfPage({ layers: "one" })).toEqual({ layers: ["one"] });
    for (const value of ["", " ", "a,,b", "a,", ",a", 5, ["a"]]) {
      const error = rejection(() => readDxfPage({ layers: value }));
      expect([error.code, error.message]).toEqual(["E_INPUT", "option layers must be a list of layer names with a comma between the names"]);
    }
  });
});

describe("the SVG render of a DXF source", () => {
  const TABLE = section("TABLES", 0, "TABLE", 2, "LAYER", 0, "LAYER", 2, "red", 62, 1, 0, "LAYER", 2, "off", 62, -5, 0, "ENDTAB");
  const SOURCE = dxfFile(TABLE, section("ENTITIES", 0, "LINE", 8, "red", 10, 0, 20, 0, 11, 100, 21, 50, 0, "LINE", 8, "off", 10, 0, 20, 50, 11, 100, 21, 0, 0, "HATCH", 0, "LINE", 62, 77, 10, 0, 20, 0, 11, 100, 21, 0));

  test("the render reads, expands, draws and gives the size and the warnings of each step", () => {
    const result = renderDxfSvg(SOURCE, {});
    expect([result.width, result.height]).toEqual([800, 416]);
    expect(result.svg).toBe(HEAD(800, 416) + PATH("M16 400L784 16", "#ff0000") + PATH("M16 400L784 400") + "</svg>\n");
    expect(result.warnings).toEqual(["the engine does not draw the entity kind HATCH: 1 skipped", "a colour index outside 1 to 9 draws black: 1 entities"]);
  });

  test("the option layers selects the layers, also a layer that is off", () => {
    const result = renderDxfSvg(SOURCE, { layers: ["off", "red"], width: 232, height: 132 });
    expect(result.svg).toBe(HEAD(232, 132) + PATH("M16 116L216 16", "#ff0000") + PATH("M16 16L216 116", "#0000ff") + "</svg>\n");
    expect(renderDxfSvg(SOURCE, { layers: ["0"] }).svg).toBe(HEAD(800, 64) + PATH("M16 32L784 32") + "</svg>\n");
  });

  test("a layer name that the drawing does not have rejects with E_INPUT", () => {
    const error = rejection(() => renderDxfSvg(SOURCE, { layers: ["red", "Red"] }));
    expect([error.code, error.message]).toEqual(["E_INPUT", "option layers names the layer Red, and the drawing has no such layer"]);
  });

  test("a drawing with no entity to draw rejects with E_INPUT", () => {
    expect(rejection(() => renderDxfSvg("0\nEOF\n", {})).message).toBe("the drawing has no entity to draw");
    const off = dxfFile(TABLE, section("ENTITIES", 0, "LINE", 8, "off", 10, 0, 20, 0, 11, 1, 21, 1));
    expect(rejection(() => renderDxfSvg(off, {})).message).toBe("the drawing has no entity to draw");
    expect(rejection(() => renderDxfSvg(SOURCE, { layers: ["none"] })).message).toBe("option layers names the layer none, and the drawing has no such layer");
  });

  test("the output went through the sanitiser, and a forbidden character gives one warning", () => {
    const result = renderDxfSvg(entities(0, "TEXT", 10, 0, 20, 0, 40, 10, 1, "a\u0001b\\U+0002"), {});
    expect(result.svg).toContain(">a\ufffdb\ufffd</text>");
    expect(result.warnings).toEqual([FORBIDDEN_CHAR_WARNING]);
    const withHatch = renderDxfSvg(entities(0, "TEXT", 10, 0, 20, 0, 40, 10, 1, "a\u0001b", 0, "HATCH"), {});
    expect(withHatch.warnings).toEqual(["the engine does not draw the entity kind HATCH: 1 skipped", FORBIDDEN_CHAR_WARNING]);
    expect(renderDxfSvg(entities(0, "TEXT", 10, 0, 20, 0, 40, 10, 1, "ab"), {}).warnings).toEqual([]);
  });

  test("the same source gives the same output", () => {
    expect(renderDxfSvg(SOURCE, {}).svg).toBe(renderDxfSvg(SOURCE, {}).svg);
  });
});

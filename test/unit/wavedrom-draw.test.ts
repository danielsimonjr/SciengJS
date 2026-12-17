import { describe, expect, test } from "bun:test";
import { drawWaveDiagram, type WaveDrawing } from "../../src/wavedrom/draw.ts";
import { readWaveJson } from "../../src/wavedrom/reader.ts";
import { renderWavedromSvg } from "../../src/wavedrom/render.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

/** Draws the rows of a signal list. A thrown error fails an assertion, so that the test names the message. */
function draw(...signal: unknown[]): WaveDrawing {
  let drawing: WaveDrawing | undefined;
  let message = "no error";
  try {
    drawing = drawWaveDiagram(readWaveJson(JSON.stringify({ signal })));
  } catch (error) {
    message = (error as Error).message;
  }
  expect(message).toBe("no error");
  return drawing as WaveDrawing;
}

/** The `d` values of the stroked paths of a drawing, without the grid. */
const strokes = (svg: string): string[] => [...svg.matchAll(/<path d="([^"]*)" fill="none" stroke="#000"/g)].map((m) => m[1] as string);

/** The `points` values of the polygons with a given fill. */
const polygons = (svg: string, fill: string): string[] =>
  [...svg.matchAll(/<polygon points="([^"]*)" fill="([^"]*)"/g)].filter((m) => m[2] === fill).map((m) => m[1] as string);

describe("drawWaveDiagram: the size", () => {
  test("a diagram with no name starts the waves at the margin", () => {
    const out = draw({ wave: "01" });
    expect({ width: out.width, height: out.height }).toEqual({ width: 100, height: 60 });
    expect(out.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="60" viewBox="0 0 100 60">')).toBe(true);
    expect(out.svg.endsWith("</svg>\n")).toBe(true);
  });

  test("the name column has the width of the longest name", () => {
    const out = draw({ name: "clk", wave: "p." }, { name: "a", wave: "0" });
    // 10 margin + 3 characters of 7.5 + 10 gap = 42.5, then 2 columns of 40 and the margin.
    expect({ width: out.width, height: out.height }).toEqual({ width: 132.5, height: 100 });
    expect(out.svg).toContain('<text x="32.5" y="34" text-anchor="end" font-family="sans-serif" font-size="13" fill="#000">clk</text>');
    expect(out.svg).toContain('<text x="32.5" y="74" text-anchor="end" font-family="sans-serif" font-size="13" fill="#000">a</text>');
  });

  test("a name in a group counts for the width, and each group level adds a gutter", () => {
    const out = draw({ name: "a", wave: "0" }, ["g", { name: "longer", wave: "0" }, ["h", { wave: "1" }]]);
    // 10 + 2 gutters of 22 + 6 characters of 7.5 + 10 = 109.
    expect(out.width).toBe(109 + 40 + 10);
    expect(out.height).toBe(140);
  });

  test("a diagram with no row has the height of one row", () => {
    const out = draw();
    expect({ width: out.width, height: out.height }).toEqual({ width: 60, height: 60 });
  });

  test("the drawing escapes the markup characters of each text, before the sanitiser", () => {
    const out = draw(["g<1>", { name: "a<b>&c", wave: "=", data: ["x<y"] }]).svg;
    expect(out).toContain(">a&lt;b&gt;&amp;c</text>");
    expect(out).toContain(">x&lt;y</text>");
    expect(out).toContain(">g&lt;1&gt;</text>");
  });

  test("a row with an empty name draws no name text", () => {
    expect(draw({ wave: "0" }).svg).not.toContain("<text");
  });

  test("the grid has one line at the start of each column and one at the end", () => {
    expect(draw({ wave: "01" }).svg).toContain('<path d="M10 10V50M50 10V50M90 10V50" fill="none" stroke="#ccc" stroke-dasharray="2 3"/>');
  });

  test("the waves are in a group that the wave area clips", () => {
    const out = draw({ name: "clk", wave: "p." }).svg;
    expect(out).toContain('<clipPath id="wd-clip"><rect x="42.5" y="0" width="80" height="60"/></clipPath>');
    expect(out).toContain('<g clip-path="url(#wd-clip)">');
  });
});

describe("drawWaveDiagram: levels", () => {
  test("0 then 1 changes with a slope of 3 on each side of the cell edge", () => {
    expect(strokes(draw({ wave: "01" }).svg)).toEqual(["M10 40L47 40", "M47 40L53 20L90 20"]);
  });

  test("1 then 0 goes down", () => {
    expect(strokes(draw({ wave: "10" }).svg)).toEqual(["M10 20L47 20", "M47 20L53 40L90 40"]);
  });

  test("l then h changes with a vertical edge", () => {
    expect(strokes(draw({ wave: "lh" }).svg)).toEqual(["M10 40L50 40", "M50 40L50 20L90 20"]);
    expect(strokes(draw({ wave: "0h" }).svg)).toEqual(["M10 40L50 40", "M50 40L50 20L90 20"]);
    expect(strokes(draw({ wave: "h0" }).svg)).toEqual(["M10 20L50 20", "M50 20L50 40L90 40"]);
    expect(strokes(draw({ wave: "1l" }).svg)).toEqual(["M10 20L50 20", "M50 20L50 40L90 40"]);
  });

  test("z is a line at mid height", () => {
    expect(strokes(draw({ wave: "z1" }).svg)).toEqual(["M10 30L47 30", "M47 30L53 20L90 20"]);
  });

  test("u and d are dashed lines at the high and the low level", () => {
    const out = draw({ wave: "ud" }).svg;
    expect(out).toContain('<path d="M10 20L47 20" fill="none" stroke="#000" stroke-width="1.5" stroke-dasharray="4 3"/>');
    expect(out).toContain('<path d="M47 20L53 40L90 40" fill="none" stroke="#000" stroke-width="1.5" stroke-dasharray="4 3"/>');
    expect(draw({ wave: "01" }).svg).not.toContain('stroke-dasharray="4 3"');
  });

  test("a run of several cells is one line", () => {
    expect(strokes(draw({ wave: "0..1" }).svg)).toEqual(["M10 40L127 40", "M127 40L133 20L170 20"]);
  });

  test("the second row is one row height lower", () => {
    expect(strokes(draw({ wave: "0" }, { wave: "1" }).svg)).toEqual(["M10 40L50 40", "M10 60L50 60"]);
  });

  test("the period scales the cell width, and a small period makes the slope smaller", () => {
    expect(strokes(draw({ wave: "01", period: 2 }).svg)).toEqual(["M10 40L87 40", "M87 40L93 20L170 20"]);
    // A cell of 8 wide has a slope of 2.
    expect(strokes(draw({ wave: "01", period: 0.2 }).svg)).toEqual(["M10 40L16 40", "M16 40L20 20L26 20"]);
  });

  test("a coordinate has at most 2 decimals, to the nearest value", () => {
    // A cell of 13.32 wide: the low level ends at 10 + 13.32 - 3 = 20.32.
    expect(strokes(draw({ wave: "01", period: 0.333 }).svg)).toEqual(["M10 40L20.32 40", "M20.32 40L26.32 20L36.64 20"]);
    // A cell of 1.332 wide has a slope of 0.333: the low level ends at 10.999, which is written as 11.
    expect(strokes(draw({ wave: "01", period: 0.0333 }).svg)[0]).toBe("M10 40L11 40");
  });

  test("a phase above 0 moves the wave to the left and a phase below 0 moves it to the right", () => {
    expect(strokes(draw({ wave: "01", phase: 0.5 }).svg)).toEqual(["M-10 40L27 40", "M27 40L33 20L70 20"]);
    expect(strokes(draw({ wave: "0", phase: -1 }).svg)).toEqual(["M50 40L90 40"]);
  });
});

describe("drawWaveDiagram: clocks", () => {
  test("p is high in the first half of each cell", () => {
    expect(strokes(draw({ wave: "p." }).svg)).toEqual(["M10 40L10 20L30 20L30 40L50 40L50 20L70 20L70 40L90 40"]);
  });

  test("n is low in the first half of each cell", () => {
    expect(strokes(draw({ wave: "n" }).svg)).toEqual(["M10 20L10 40L30 40L30 20L50 20"]);
  });

  test("a clock after a level starts with a vertical edge", () => {
    expect(strokes(draw({ wave: "0p" }).svg)).toEqual(["M10 40L50 40", "M50 40L50 20L70 20L70 40L90 40"]);
    expect(strokes(draw({ wave: "1n" }).svg)).toEqual(["M10 20L50 20", "M50 20L50 40L70 40L70 20L90 20"]);
  });

  test("P has an arrow up on each edge up, and N an arrow down on each edge down", () => {
    // The arrow on the left border of the waves comes last: the drawing writes it after the clip group.
    expect(polygons(draw({ wave: "P." }).svg, "#000")).toEqual(["46,33 54,33 50,25", "6,33 14,33 10,25"]);
    expect(polygons(draw({ wave: "N" }).svg, "#000")).toEqual(["6,27 14,27 10,35"]);
    expect(polygons(draw({ wave: "pn" }).svg, "#000")).toEqual([]);
  });

  test("the clock scales with the period", () => {
    expect(strokes(draw({ wave: "p", period: 2 }).svg)).toEqual(["M10 40L10 20L50 20L50 40L90 40"]);
    expect(strokes(draw({ wave: "p.", period: 2 }).svg)).toEqual(["M10 40L10 20L50 20L50 40L90 40L90 20L130 20L130 40L170 40"]);
  });

  test("a clock before a bus value ends at the point of the bus value", () => {
    expect(strokes(draw({ wave: "p=" }).svg)[0]).toBe("M10 40L10 20L30 20L30 40L47 40");
  });
});

describe("drawWaveDiagram: bus values and unknown values", () => {
  test("a bus value alone is a band with open ends and its label at the center", () => {
    const out = draw({ wave: "=", data: ["A1"] }).svg;
    expect(polygons(out, "#fff")).toEqual(["10,20 50,20 50,40 10,40"]);
    expect(strokes(out)).toEqual(["M10 20L50 20M10 40L50 40"]);
    expect(out).toContain('<text x="30" y="34" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#000">A1</text>');
  });

  test("the label of a long bus value is at the center of all its cells", () => {
    expect(draw({ wave: "=...", data: ["v"] }).svg).toContain('<text x="90" y="34" text-anchor="middle"');
  });

  test("a label that is wider than its bus value is shortened, with 6.5 for each character between the slopes", () => {
    const labels = (source: Record<string, unknown>): string[] => [...draw(source).svg.matchAll(/font-size="12" fill="#000">([^<]*)</g)].map((m) => m[1] as string);
    // A cell of 40 less the two slopes of 3 has room for 5 characters.
    expect(labels({ wave: "=", data: ["abcde"] })).toEqual(["abcde"]);
    expect(labels({ wave: "=", data: ["abcdef"] })).toEqual(["abcd\u2026"]);
    // Two cells have room for 11 characters.
    expect(labels({ wave: "=.", data: ["abcdefghijk"] })).toEqual(["abcdefghijk"]);
    expect(labels({ wave: "=.", data: ["abcdefghijkl"] })).toEqual(["abcdefghij\u2026"]);
    // A cell of 20 has room for 2 characters, and a cell of 16 has room for 1.
    expect(labels({ wave: "=", period: 0.5, data: ["ab"] })).toEqual(["ab"]);
    expect(labels({ wave: "=", period: 0.5, data: ["abc"] })).toEqual(["a\u2026"]);
    expect(labels({ wave: "=", period: 0.4, data: ["a"] })).toEqual(["a"]);
    expect(labels({ wave: "=", period: 0.4, data: ["ab"] })).toEqual([]);
    // A cell of 10 has a slope of 2.5 and no room.
    expect(labels({ wave: "=", period: 0.25, data: ["a"] })).toEqual([]);
    // The shortened label stays at the center of the bus value.
    expect(draw({ wave: "=", data: ["abcdef"] }).svg).toContain('<text x="30" y="34" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#000">abcd\u2026</text>');
  });

  test("a shortened label keeps whole characters outside the basic plane", () => {
    const wide = String.fromCodePoint(0x1f600);
    const svg = draw({ wave: "=", data: [wide.repeat(6)] }).svg;
    expect(svg).toContain(`>${wide.repeat(4)}\u2026</text>`);
  });

  test("a bus value with no label draws no text", () => {
    expect(draw({ wave: "=" }).svg).not.toContain("<text");
  });

  test("two bus values meet in a point at mid height", () => {
    const out = draw({ wave: "==" }).svg;
    expect(polygons(out, "#fff")).toEqual(["10,20 47,20 50,30 47,40 10,40", "50,30 53,20 90,20 90,40 53,40"]);
    expect(strokes(out)).toEqual(["M10 20L47 20L50 30M10 40L47 40L50 30", "M50 30L53 20L90 20M50 30L53 40L90 40"]);
  });

  test("a bus value between two levels opens from the level before it and closes to the level after it", () => {
    const out = draw({ wave: "0=1" }).svg;
    expect(strokes(out)).toEqual(["M10 40L47 40", "M47 40L53 20L87 20L93 20M47 40L53 40L87 40L93 20", "M93 20L130 20"]);
    expect(polygons(out, "#fff")).toEqual(["47,40 53,20 87,20 93,20 87,40 53,40"]);
  });

  test("a level with a vertical edge kind before a bus value ends at the point of the bus value", () => {
    expect(strokes(draw({ wave: "l=" }).svg)).toEqual(["M10 40L47 40", "M47 40L53 20L90 20M47 40L53 40L90 40"]);
  });

  test("a bus value after z opens from mid height", () => {
    expect(strokes(draw({ wave: "z=" }).svg)[1]).toBe("M47 30L53 20L90 20M47 30L53 40L90 40");
  });

  test("a level after a bus value with a vertical edge kind starts at the point of the bus value", () => {
    expect(strokes(draw({ wave: "=l" }).svg)).toEqual(["M10 20L47 20L53 40M10 40L47 40L53 40", "M53 40L90 40"]);
    expect(strokes(draw({ wave: "=p" }).svg)[1]).toBe("M53 40L53 20L70 20L70 40L90 40");
  });

  test("each fill number has its own color", () => {
    const fills = ["#fff", "#fff3b0", "#ffd6a5", "#bde0fe", "#c8f7c5", "#e0c3fc", "#ffc8dd", "#d9d9d9"];
    const out = draw({ wave: "23456789" }).svg;
    const seen = [...out.matchAll(/<polygon points="[^"]*" fill="([^"]*)"/g)].map((m) => m[1]);
    expect(seen).toEqual(fills);
    expect(new Set(fills).size).toBe(8);
  });

  test("an unknown value is a hatched band, and the pattern is in the drawing only when a wave uses it", () => {
    const out = draw({ wave: "x1" }).svg;
    expect(polygons(out, "url(#wd-hatch)")).toEqual(["10,20 47,20 53,20 47,40 10,40"]);
    expect(out).toContain('<pattern id="wd-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">');
    expect(draw({ wave: "01=" }).svg).not.toContain("wd-hatch");
    expect(draw(["g", { wave: "x" }]).svg).toContain('<pattern id="wd-hatch"');
  });
});

describe("drawWaveDiagram: gaps", () => {
  test("a gap draws a white mark with two lines at the center of its cell", () => {
    const out = draw({ wave: "0|" }).svg;
    expect(polygons(out, "#fff")).toEqual(["64,44 70,16 76,16 70,44"]);
    expect(strokes(out)).toEqual(["M10 40L90 40", "M64 44L70 16M70 44L76 16"]);
  });

  test("the gap follows the period and the phase", () => {
    expect(polygons(draw({ wave: "0|", period: 2, phase: 1 }).svg, "#fff")).toEqual(["84,44 90,16 96,16 90,44"]);
  });

  test("the gap mark is after the wave in the drawing, so it covers the wave", () => {
    const out = draw({ wave: "=|" }).svg;
    expect(out.indexOf("64,44 70,16")).toBeGreaterThan(out.indexOf("M10 20L90 20"));
  });
});

describe("drawWaveDiagram: groups", () => {
  test("a group draws a bracket along its rows and its name along the bracket", () => {
    const out = draw({ wave: "0" }, ["bus", { wave: "0" }, { wave: "1" }]).svg;
    // The rows of the group are rows 1 and 2: y from 50 to 130.
    expect(out).toContain('<path d="M31 55H26V125H31" fill="none" stroke="#000"/>');
    expect(out).toContain('<text transform="rotate(-90 22 90)" x="22" y="90" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#000">bus</text>');
  });

  test("a group in a group has its bracket one gutter to the right", () => {
    const out = draw(["a", ["b", { wave: "0" }], { wave: "1" }]).svg;
    expect(out).toContain('<path d="M31 15H26V85H31"');
    expect(out).toContain('<path d="M53 15H48V45H53"');
    expect(out).toContain('rotate(-90 44 30)');
  });

  test("a group with no signal draws nothing and takes no row", () => {
    const out = draw(["empty"], { wave: "0" });
    expect(out.height).toBe(60);
    expect(out.svg).not.toContain("empty");
    expect(out.svg).not.toContain("H26");
  });

  test("a group with no signal after a group with a signal leaves the first bracket", () => {
    const out = draw(["first", { wave: "0" }], ["empty"]).svg;
    expect(out).toContain(">first</text>");
    expect(out).not.toContain("empty");
    expect(out.split("H26V").length).toBe(2);
  });

  test("a group with an empty name draws the bracket and no text", () => {
    const out = draw(["", { wave: "0" }]).svg;
    expect(out).toContain("H26V45H31");
    expect(out).not.toContain("<text");
  });

  test("the rows after a group continue below it", () => {
    expect(strokes(draw(["g", { wave: "0" }, { wave: "0" }], { wave: "1" }).svg).at(-1)).toBe("M32 100L72 100");
  });
});

describe("renderWavedromSvg", () => {
  test("gives the svg, the size and the warnings of the reader", () => {
    const out = renderWavedromSvg('{"signal":[{"name":"a","wave":"01"}],"reg":{}}');
    expect(out.warnings).toEqual(["the diagram ignores the top-level key reg"]);
    expect({ width: out.width, height: out.height }).toEqual({ width: 117.5, height: 60 });
    expect(xmlErrors(out.svg)).toEqual([]);
  });

  test("the output is the same for the same source", () => {
    const source = JSON.stringify({ signal: [{ name: "d", wave: "x=.|3z", data: ["a", "b"] }, ["g", { name: "c", wave: "P.N." }]] });
    expect(renderWavedromSvg(source).svg).toBe(renderWavedromSvg(source).svg);
  });

  test("markup in a name, a label and a group name is text in the output", () => {
    const hostile = '<script>alert(1)</script>&"\'';
    const out = renderWavedromSvg(JSON.stringify({ signal: [[hostile, { name: hostile, wave: "=.....", data: [hostile] }]] }));
    expect(out.svg).not.toContain("<script");
    expect(out.svg.split("&lt;script&gt;alert(1)&lt;/script&gt;&amp;&quot;&apos;").length).toBe(4);
    expect(xmlErrors(out.svg)).toEqual([]);
  });

  test("a character that XML forbids becomes U+FFFD with a warning", () => {
    const out = renderWavedromSvg(JSON.stringify({ signal: [{ name: "a\u0001b", wave: "0" }] }));
    expect(out.svg).toContain("a�b");
    expect(out.warnings).toEqual(["each character outside the XML 1.0 range is shown as U+FFFD"]);
  });

  test("the sanitiser keeps the drawing as it is", () => {
    const diagram = readWaveJson(JSON.stringify({ signal: [["g", { name: "n", wave: "x=|P3ud", data: ["a"] }]] }));
    expect(renderWavedromSvg(JSON.stringify({ signal: [["g", { name: "n", wave: "x=|P3ud", data: ["a"] }]] })).svg).toBe(drawWaveDiagram(diagram).svg);
  });
});

import { describe, expect, test } from "bun:test";
import { drawWaveDiagram, type WaveDrawing } from "../../src/wavedrom/draw.ts";
import { readWaveJson } from "../../src/wavedrom/reader.ts";
import { renderWavedromSvg } from "../../src/wavedrom/render.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

/** Draws a source value. A thrown error fails an assertion, so that the test names the message. */
function draw(source: Record<string, unknown>): WaveDrawing {
  let drawing: WaveDrawing | undefined;
  let message = "no error";
  try {
    drawing = drawWaveDiagram(readWaveJson(JSON.stringify(source)));
  } catch (error) {
    message = (error as Error).message;
  }
  expect(message).toBe("no error");
  return drawing as WaveDrawing;
}

/**
 * Two rows with no name, so the waves start at x 10 and a column is 40 wide. The mid height of the rows is 30 and 70.
 * The node a is at 50,30. The node B is at 130,30. The node c is at 90,70.
 */
const TWO = [
  { wave: "01..", node: ".a.B" },
  { wave: "0.1.", node: "..c" },
];
const BLUE = "#0041c4";

/** The `d` values of the edge lines of a drawing. */
const edgePaths = (svg: string): string[] => [...svg.matchAll(/<path d="([^"]*)" fill="none" stroke="#0041c4"\/>/g)].map((m) => m[1] as string);
/** The `points` values of the arrowheads of the edges. */
const heads = (svg: string): string[] => [...svg.matchAll(/<polygon points="([^"]*)" fill="#0041c4"\/>/g)].map((m) => m[1] as string);
/** The texts of a font size, as `x,y,anchor,value`. */
const texts = (svg: string, size: number): string[] =>
  [...svg.matchAll(/<text x="([^"]*)" y="([^"]*)" text-anchor="([^"]*)" font-family="sans-serif" font-size="(\d+)" fill="#000">([^<]*)<\/text>/g)]
    .filter((m) => m[4] === String(size))
    .map((m) => `${m[1]},${m[2]},${m[3]},${m[5]}`);
/** The white boxes of the edge labels, as `x,y,width,height`. */
const boxes = (svg: string): string[] =>
  [...svg.matchAll(/<rect x="([^"]*)" y="([^"]*)" width="([^"]*)" height="([^"]*)" fill="#fff"\/>/g)].map((m) => `${m[1]},${m[2]},${m[3]},${m[4]}`);
const edge = (...edges: string[]): string => draw({ signal: TWO, edge: edges }).svg;

describe("drawWaveDiagram: a source with none of the new keys", () => {
  const plain = draw({ signal: [{ name: "a", wave: "01.x" }, { name: "b", wave: "p.=." }] }).svg;

  test("an empty head, foot, config and edge list change no byte", () => {
    const signal = [{ name: "a", wave: "01.x" }, { name: "b", wave: "p.=." }];
    expect(draw({ signal, head: {}, foot: {}, config: {}, edge: [] }).svg).toBe(plain);
    expect(draw({ signal, head: { text: "", every: 3 }, foot: { text: "" }, config: { hscale: 1 } }).svg).toBe(plain);
  });

  test("a hidden node with no edge changes no byte", () => {
    expect(draw({ signal: [{ name: "a", wave: "01.x", node: ".q" }, { name: "b", wave: "p.=." }] }).svg).toBe(plain);
  });
});

describe("drawWaveDiagram: the nodes", () => {
  test("a node with an upper-case letter or a digit has its label above the wave, on the right of the node", () => {
    const svg = draw({ signal: TWO }).svg;
    expect(texts(svg, 11)).toEqual(["134,19,start,B"]);
    expect(texts(draw({ signal: [{ wave: "0" }, { wave: "0..", node: "..7" }] }).svg, 11)).toEqual(["94,59,start,7"]);
  });

  test("the label of a node is after the waves and outside the clip group", () => {
    const svg = draw({ signal: TWO }).svg;
    expect(svg.indexOf(">B</text>")).toBeGreaterThan(svg.indexOf("</g>"));
  });

  test("a node follows the period, the phase and the scale of its row", () => {
    // Cell 2 of period 2 with phase 1 starts at column 3: x is 10 + 3 * 40.
    expect(texts(draw({ signal: [{ wave: "0.1", period: 2, phase: 1, node: "..A" }] }).svg, 11)).toEqual(["134,19,start,A"]);
    // With hscale 2, a column is 80 wide.
    expect(texts(draw({ signal: [{ wave: "0.1", node: ".A" }], config: { hscale: 2 } }).svg, 11)).toEqual(["94,19,start,A"]);
    expect(texts(draw({ signal: [{ wave: "0.1", period: 2, phase: 1, node: "..A" }], config: { hscale: 3 } }).svg, 11)).toEqual(["374,19,start,A"]);
  });

  test("a node of a row with a name and a group starts after the name column", () => {
    // 10 margin + 1 group level of 22 + 2 characters of 7.5 + 10 gap = 57, then 1 column of 40.
    expect(texts(draw({ signal: [["g", { name: "ab", wave: "0.", node: ".A" }]] }).svg, 11)).toEqual(["101,19,start,A"]);
  });
});

describe("drawWaveDiagram: the line of each edge shape", () => {
  test("a straight line", () => {
    expect(edgePaths(edge("a-c"))).toEqual(["M50 30L90 70"]);
    expect(edgePaths(edge("c-a"))).toEqual(["M90 70L50 30"]);
  });

  test("a curve leaves and arrives along the time axis", () => {
    expect(edgePaths(edge("a~c"))).toEqual(["M50 30C78 30 62 70 90 70"]);
    expect(edgePaths(edge("c~a"))).toEqual(["M90 70C62 70 78 30 50 30"]);
    expect(edgePaths(edge("a~B"))).toEqual(["M50 30C106 30 74 30 130 30"]);
  });

  test("a curve at one end only", () => {
    expect(edgePaths(edge("a-~c"))).toEqual(["M50 30C78 30 90 70 90 70"]);
    expect(edgePaths(edge("a~-c"))).toEqual(["M50 30C50 30 62 70 90 70"]);
  });

  test("the step lines", () => {
    expect(edgePaths(edge("a-|c"))).toEqual(["M50 30L90 30L90 70"]);
    expect(edgePaths(edge("a|-c"))).toEqual(["M50 30L50 70L90 70"]);
    expect(edgePaths(edge("a-|-c"))).toEqual(["M50 30L70 30L70 70L90 70"]);
    expect(edgePaths(edge("c-|-B"))).toEqual(["M90 70L110 70L110 30L130 30"]);
  });

  test("a step line between two nodes of one row is one straight line", () => {
    expect(edgePaths(edge("a-|B"))).toEqual(["M50 30L130 30"]);
    expect(edgePaths(edge("a|-B"))).toEqual(["M50 30L130 30"]);
    expect(edgePaths(edge("a-|-B"))).toEqual(["M50 30L90 30L130 30"]);
  });

  test("each shape with no arrowhead draws one line and no arrowhead", () => {
    for (const shape of ["-", "~", "-~", "~-", "-|", "|-", "-|-"]) {
      const svg = edge(`a${shape}c`);
      expect(edgePaths(svg).length).toBe(1);
      expect(heads(svg)).toEqual([]);
    }
  });

  test("the edges come in the sequence of the source, after the waves", () => {
    const svg = edge("a-c", "a-B", "c-B");
    expect(edgePaths(svg)).toEqual(["M50 30L90 70", "M50 30L130 30", "M90 70L130 30"]);
    expect(svg.indexOf(`stroke="${BLUE}"`)).toBeGreaterThan(svg.indexOf("</g>"));
  });
});

describe("drawWaveDiagram: the arrowheads", () => {
  test("an arrowhead at the end has its point on the second node and follows the line", () => {
    expect(heads(edge("a->B"))).toEqual(["130,30 122,33.5 122,26.5"]);
    expect(heads(edge("B->a"))).toEqual(["50,30 58,26.5 58,33.5"]);
    // The line goes 40 right and 40 down. The base is 8 back along the line, and 3.5 to each side.
    expect(heads(edge("a->c"))).toEqual(["90,70 81.87,66.82 86.82,61.87"]);
  });

  test("an arrowhead at the start has its point on the first node", () => {
    expect(heads(edge("a<-B"))).toEqual(["50,30 58,26.5 58,33.5"]);
    expect(heads(edge("a<-c"))).toEqual(["50,30 58.13,33.18 53.18,38.13"]);
  });

  test("a shape with two arrowheads draws the start, then the end", () => {
    expect(heads(edge("a<->B"))).toEqual(["50,30 58,26.5 58,33.5", "130,30 122,33.5 122,26.5"]);
    const svg = edge("a<->B");
    expect(svg.indexOf("<polygon points=\"50,30")).toBeGreaterThan(svg.indexOf(`<path d="M50 30L130 30" fill="none" stroke="${BLUE}"/>`));
  });

  test("the arrowhead of a curve follows the curve at its end", () => {
    expect(heads(edge("a~>c"))).toEqual(["90,70 82,73.5 82,66.5"]);
    expect(heads(edge("a<~c"))).toEqual(["50,30 58,26.5 58,33.5"]);
    // The curve arrives from its first control point, 78,30: 12 right and 40 down.
    expect(heads(edge("a-~>c"))).toEqual(["90,70 84.35,63.34 91.05,61.33"]);
    expect(heads(edge("a<-~c"))).toEqual(["50,30 58,26.5 58,33.5"]);
    expect(heads(edge("a~->c"))).toEqual(["90,70 82,73.5 82,66.5"]);
    // The curve leaves to its second control point, 62,70.
    expect(heads(edge("a<~-c"))).toEqual(["50,30 55.65,36.66 48.95,38.67"]);
  });

  test("the arrowhead of a step line follows its last part", () => {
    expect(heads(edge("a-|>c"))).toEqual(["90,70 86.5,62 93.5,62"]);
    expect(heads(edge("a<-|c"))).toEqual(["50,30 58,26.5 58,33.5"]);
    expect(heads(edge("a|->c"))).toEqual(["90,70 82,73.5 82,66.5"]);
    expect(heads(edge("a<|-c"))).toEqual(["50,30 53.5,38 46.5,38"]);
    expect(heads(edge("a-|->c"))).toEqual(["90,70 82,73.5 82,66.5"]);
    expect(heads(edge("a<-|-c"))).toEqual(["50,30 58,26.5 58,33.5"]);
    expect(heads(edge("a<-|->c"))).toEqual(["50,30 58,26.5 58,33.5", "90,70 82,73.5 82,66.5"]);
  });

  test("a curve between two nodes of one column is a vertical line with a vertical arrowhead", () => {
    const svg = draw({ signal: [{ wave: "0.", node: ".a" }, { wave: "0.", node: ".b" }], edge: ["a<~>b"] }).svg;
    expect(edgePaths(svg)).toEqual(["M50 30C50 30 50 70 50 70"]);
    expect(heads(svg)).toEqual(["50,30 53.5,38 46.5,38", "50,70 46.5,62 53.5,62"]);
  });
});

describe("drawWaveDiagram: the label of an edge", () => {
  test("the label is at the middle of a straight line, on a white box", () => {
    const svg = edge("a-B time");
    // 4 characters of 6.5 and 6 of space: the box is 32 wide and 15 high, around 90,30.
    expect(boxes(svg)).toEqual(["74,22.5,32,15"]);
    expect(texts(svg, 11)).toEqual(["134,19,start,B", "90,34,middle,time"]);
    expect(svg.indexOf('<rect x="74"')).toBeLessThan(svg.indexOf(">time</text>"));
    expect(svg.indexOf('<rect x="74"')).toBeGreaterThan(svg.indexOf(`stroke="${BLUE}"`));
  });

  test("an edge with no label draws no box", () => {
    expect(boxes(edge("a-B"))).toEqual([]);
    expect(boxes(edge("a-B "))).toEqual([]);
  });

  test("the label of a curve is at the middle of the curve", () => {
    expect(boxes(edge("a~c x"))).toEqual(["63.75,42.5,12.5,15"]);
    expect(boxes(edge("a-~c x"))).toEqual(["74.25,42.5,12.5,15"]);
    expect(boxes(edge("a~-c x"))).toEqual(["53.25,42.5,12.5,15"]);
  });

  test("the label of a step line is at the half of its length", () => {
    expect(boxes(edge("a-|c x"))).toEqual(["83.75,22.5,12.5,15"]);
    expect(boxes(edge("a|-c x"))).toEqual(["43.75,62.5,12.5,15"]);
    expect(boxes(edge("a-|-c x"))).toEqual(["63.75,42.5,12.5,15"]);
    // The line has the parts 20, 40 and 20. The half of its length is at the middle of the part of 40.
    expect(boxes(edge("c-|-B x"))).toEqual(["103.75,42.5,12.5,15"]);
    const far = draw({ signal: [{ wave: "0...", node: ".a" }, { wave: "0...", node: "...b" }], edge: ["a-|b x"] }).svg;
    // The parts are 80 and 40. The half, 60, is on the first part: x is 50 + 60.
    expect(boxes(far)).toEqual(["103.75,22.5,12.5,15"]);
  });

  test("each label goes through escapeXml, and the labels come after each line", () => {
    const svg = edge("a-B <b> & \"q\"", "a-c two");
    expect(svg).toContain(">&lt;b&gt; &amp; &quot;q&quot;</text>");
    expect(svg).not.toContain("<b>");
    expect(svg.indexOf("&lt;b&gt;")).toBeGreaterThan(svg.lastIndexOf(`stroke="${BLUE}"`));
    // The two white boxes come after the last line also.
    expect(svg.slice(svg.lastIndexOf(`stroke="${BLUE}"`)).split('fill="#fff"/>').length - 1).toBe(2);
    expect(xmlErrors(svg)).toEqual([]);
  });
});

describe("drawWaveDiagram: the head and the foot", () => {
  const ONE = [{ wave: "01" }];

  test("a head text is a centered title above the waves, and the rows move down by 24", () => {
    const out = draw({ signal: ONE, head: { text: "Title" } });
    expect({ width: out.width, height: out.height }).toEqual({ width: 100, height: 84 });
    expect(texts(out.svg, 14)).toEqual(["50,26,middle,Title"]);
    expect(out.svg).toContain('<path d="M10 34V74M50 34V74M90 34V74" fill="none" stroke="#ccc" stroke-dasharray="2 3"/>');
    expect(out.svg).toContain('<path d="M10 64L47 64" fill="none" stroke="#000" stroke-width="1.5"/>');
    expect(out.svg).toContain('<clipPath id="wd-clip"><rect x="10" y="0" width="80" height="84"/></clipPath>');
    expect(out.svg).toContain('<rect width="100" height="84" fill="#fff"/>');
  });

  test("a foot text is a centered caption below the waves", () => {
    const out = draw({ signal: ONE, foot: { text: "cap" } });
    expect({ width: out.width, height: out.height }).toEqual({ width: 100, height: 84 });
    expect(texts(out.svg, 14)).toEqual(["50,68,middle,cap"]);
    expect(out.svg).toContain('<path d="M10 10V50M50 10V50M90 10V50" fill="none" stroke="#ccc" stroke-dasharray="2 3"/>');
  });

  test("a diagram is as wide as its title or its caption needs", () => {
    // 10 characters of 8 and two margins of 10 are 100: the width stays.
    expect(draw({ signal: ONE, head: { text: "x".repeat(10) } }).width).toBe(100);
    const head = draw({ signal: ONE, head: { text: "x".repeat(12) } });
    expect(head.width).toBe(116);
    expect(texts(head.svg, 14)).toEqual([`58,26,middle,${"x".repeat(12)}`]);
    expect(head.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="116" height="84" viewBox="0 0 116 84">')).toBe(true);
    const foot = draw({ signal: ONE, foot: { text: "y".repeat(20) }, head: { text: "x".repeat(12) } });
    expect(foot.width).toBe(180);
    expect(texts(foot.svg, 14)).toEqual([`90,26,middle,${"x".repeat(12)}`, `90,92,middle,${"y".repeat(20)}`]);
    // The waves stay on the left.
    expect(foot.svg).toContain('<clipPath id="wd-clip"><rect x="10" y="0" width="80" height="108"/></clipPath>');
  });

  test("the title and the caption go through escapeXml", () => {
    const out = renderWavedromSvg(JSON.stringify({ signal: ONE, head: { text: "a<b" }, foot: { text: "c&d" } }));
    expect(out.svg).toContain(">a&lt;b</text>");
    expect(out.svg).toContain(">c&amp;d</text>");
    expect(xmlErrors(out.svg)).toEqual([]);
    expect(out.warnings).toEqual([]);
  });

  test("tick writes a number on each border of the columns, in a band of 16", () => {
    const out = draw({ signal: ONE, head: { tick: 0 } });
    expect(out.height).toBe(76);
    expect(texts(out.svg, 11)).toEqual(["10,21,middle,0", "50,21,middle,1", "90,21,middle,2"]);
    expect(out.svg).toContain('<path d="M10 26V66M50 26V66M90 26V66"');
    expect(texts(draw({ signal: ONE, head: { tick: -1 } }).svg, 11)).toEqual(["10,21,middle,-1", "50,21,middle,0", "90,21,middle,1"]);
  });

  test("tock writes a number at the middle of each column", () => {
    expect(texts(draw({ signal: ONE, head: { tock: 1 } }).svg, 11)).toEqual(["30,21,middle,1", "70,21,middle,2"]);
  });

  test("every keeps the numbers whose index is a multiple of it, and tick comes before tock", () => {
    const out = draw({ signal: [{ wave: "0..." }], head: { tick: 3, tock: 0, every: 2 } });
    expect(texts(out.svg, 11)).toEqual(["10,21,middle,3", "90,21,middle,5", "170,21,middle,7", "30,21,middle,0", "110,21,middle,2"]);
    expect(texts(draw({ signal: [{ wave: "0..." }], head: { tick: 0, every: 4 } }).svg, 11)).toEqual(["10,21,middle,0", "170,21,middle,4"]);
    expect(texts(draw({ signal: [{ wave: "0..." }], head: { tick: 0, every: 5 } }).svg, 11)).toEqual(["10,21,middle,0"]);
  });

  test("a head with a text and numbers has the title above the numbers", () => {
    const out = draw({ signal: ONE, head: { text: "Title", tick: 0 } });
    expect(out.height).toBe(100);
    expect(texts(out.svg, 14)).toEqual(["50,26,middle,Title"]);
    expect(texts(out.svg, 11)).toEqual(["10,45,middle,0", "50,45,middle,1", "90,45,middle,2"]);
    expect(out.svg).toContain('<path d="M10 50V90M50 50V90M90 50V90"');
  });

  test("the numbers of a foot are below the waves, and the caption is below the numbers", () => {
    const out = draw({ signal: ONE, foot: { text: "cap", tock: 5 } });
    expect(out.height).toBe(100);
    expect(texts(out.svg, 11)).toEqual(["30,62,middle,5", "70,62,middle,6"]);
    expect(texts(out.svg, 14)).toEqual(["50,84,middle,cap"]);
    const numbers = draw({ signal: ONE, foot: { tick: 0 } });
    expect(numbers.height).toBe(76);
    expect(texts(numbers.svg, 11)).toEqual(["10,62,middle,0", "50,62,middle,1", "90,62,middle,2"]);
  });

  test("a head and a foot together, with two rows", () => {
    const out = draw({ signal: [{ wave: "01" }, { wave: "10" }], head: { text: "T", tock: 0 }, foot: { text: "F", tick: 0 } });
    // 10 + 24 + 16 above, 2 rows of 40, then 16 + 24 + 10 below.
    expect(out.height).toBe(180);
    expect(texts(out.svg, 14)).toEqual(["50,26,middle,T", "50,164,middle,F"]);
    expect(texts(out.svg, 11)).toEqual(["30,45,middle,0", "70,45,middle,1", "10,142,middle,0", "50,142,middle,1", "90,142,middle,2"]);
  });

  test("a group bracket and a name move down with the rows", () => {
    const out = draw({ signal: [["g", { name: "a", wave: "0" }]], head: { text: "T" } });
    expect(out.svg).toContain('<path d="M31 39H26V69H31" fill="none" stroke="#000"/>');
    expect(texts(out.svg, 13)).toEqual(["39.5,58,end,a"]);
  });

  test("the numbers and the texts are outside the clip group", () => {
    const svg = draw({ signal: ONE, head: { text: "T", tick: 0 }, foot: { text: "F", tock: 0 } }).svg;
    const open = svg.indexOf('<g clip-path="url(#wd-clip)">');
    for (const mark of [">T</text>", ">F</text>", 'font-size="11"']) expect(svg.indexOf(mark)).toBeLessThan(open);
    expect(svg.lastIndexOf('font-size="11"')).toBeLessThan(open);
  });
});

describe("drawWaveDiagram: config.hscale", () => {
  test("hscale multiplies the width of a column", () => {
    const out = draw({ signal: [{ wave: "01" }], config: { hscale: 2 } });
    expect({ width: out.width, height: out.height }).toEqual({ width: 180, height: 60 });
    expect(out.svg).toContain('<path d="M10 10V50M90 10V50M170 10V50" fill="none" stroke="#ccc" stroke-dasharray="2 3"/>');
    expect(out.svg).toContain('<path d="M10 40L87 40" fill="none" stroke="#000" stroke-width="1.5"/>');
    expect(out.svg).toContain('<path d="M87 40L93 20L170 20" fill="none" stroke="#000" stroke-width="1.5"/>');
    expect(out.svg).toContain('<clipPath id="wd-clip"><rect x="10" y="0" width="160" height="60"/></clipPath>');
    expect(draw({ signal: [{ wave: "01" }], config: { hscale: 8 } }).width).toBe(660);
  });

  test("hscale moves the numbers, the phase and the gap mark with the columns", () => {
    const out = draw({ signal: [{ wave: "0|", phase: -1 }], config: { hscale: 2 }, head: { tick: 0, tock: 0 } });
    expect(texts(out.svg, 11)).toEqual(["10,21,middle,0", "90,21,middle,1", "170,21,middle,2", "250,21,middle,3", "50,21,middle,0", "130,21,middle,1", "210,21,middle,2"]);
    // The wave starts one column of 80 to the right. The gap mark is at the middle of cell 1: 10 + 2.5 * 80.
    expect(out.svg).toContain('<path d="M90 56L250 56" fill="none" stroke="#000" stroke-width="1.5"/>');
    expect(out.svg).toContain('<polygon points="204,60 210,32 216,32 210,60" fill="#fff"/>');
  });

  test("hscale keeps the slope of 3 and widens a clock cycle", () => {
    const out = draw({ signal: [{ wave: "p" }], config: { hscale: 2 } });
    expect(out.svg).toContain('<path d="M10 40L10 20L50 20L50 40L90 40" fill="none" stroke="#000" stroke-width="1.5"/>');
  });
});

describe("drawWaveDiagram: the arrow of a clock on the first column", () => {
  test("the arrow on the left border of the waves is after the clip group, so that it shows in full", () => {
    const svg = draw({ signal: [{ wave: "P." }] }).svg;
    const close = svg.indexOf("</g>");
    expect(svg.indexOf('<polygon points="6,33 14,33 10,25" fill="#000"/>')).toBeGreaterThan(close);
    const second = svg.indexOf('<polygon points="46,33 54,33 50,25" fill="#000"/>');
    expect(second).toBeGreaterThan(0);
    expect(second).toBeLessThan(close);
  });

  test("an arrow that the phase moves stays in the clip group", () => {
    const svg = draw({ signal: [{ wave: "P.", phase: 0.05 }] }).svg;
    const first = svg.indexOf('<polygon points="4,33 12,33 8,25" fill="#000"/>');
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(svg.indexOf("</g>"));
    const moved = draw({ signal: [{ wave: "N.", phase: -0.5 }] }).svg;
    expect(moved.indexOf('fill="#000"/>')).toBeLessThan(moved.indexOf("</g>"));
  });

  test("a cycle that the phase moves onto the left border has its arrow after the clip group", () => {
    const svg = draw({ signal: [{ wave: "N..", phase: 1 }] }).svg;
    expect(svg.indexOf('<polygon points="6,27 14,27 10,35" fill="#000"/>')).toBeGreaterThan(svg.indexOf("</g>"));
  });
});

describe("renderWavedromSvg: the new texts", () => {
  test("a forbidden character in an edge label, a title or a caption gives the warning of the sanitiser", () => {
    const bad = String.fromCharCode(1);
    const plain = renderWavedromSvg(JSON.stringify({ signal: TWO, edge: ["a-c ok"], head: { text: "t" }, foot: { text: "f" } }));
    expect(plain.warnings).toEqual([]);
    for (const extra of [{ edge: [`a-c x${bad}`] }, { head: { text: `t${bad}` } }, { foot: { text: `f${bad}` } }]) {
      const out = renderWavedromSvg(JSON.stringify({ signal: TWO, ...extra }));
      expect(out.warnings.length).toBe(1);
      expect(xmlErrors(out.svg)).toEqual([]);
    }
  });

  test("the output with each new key is well formed and is the same for the same source", () => {
    const source = JSON.stringify({ signal: TWO, edge: ["a~>c t", "a<-|->B"], head: { text: "H", tick: 0 }, foot: { text: "F", tock: 1, every: 2 }, config: { hscale: 2 } });
    const one = renderWavedromSvg(source);
    expect(xmlErrors(one.svg)).toEqual([]);
    expect(renderWavedromSvg(source).svg).toBe(one.svg);
    expect({ width: one.width, height: one.height }).toEqual({ width: 340, height: 180 });
  });
});

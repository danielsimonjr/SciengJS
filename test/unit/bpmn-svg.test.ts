// The SVG writer of the BPMN stage: the drawing of a file with complete positions, its geometry and its text escape.
import { describe, expect, test } from "bun:test";
import { readBpmn } from "../../src/bpmn/model.ts";
import { renderBpmnSvg } from "../../src/bpmn/render.ts";
import { arrowHead, drawBpmn, labelAnchor } from "../../src/bpmn/svg.ts";
import { sanitizeSvg } from "../../src/svg/safe.ts";

const NS = `xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI"`;
const file = (body: string): string => `<definitions ${NS}>${body}</definitions>`;
const plane = (shapes: string): string => `<bpmndi:BPMNDiagram><bpmndi:BPMNPlane>${shapes}</bpmndi:BPMNPlane></bpmndi:BPMNDiagram>`;
const shape = (id: string, x: number, y: number, width = 100, height = 80, more = "", attributes = ""): string =>
  `<bpmndi:BPMNShape bpmnElement="${id}"${attributes}><dc:Bounds x="${x}" y="${y}" width="${width}" height="${height}"/>${more}</bpmndi:BPMNShape>`;
const edge = (id: string, points: [number, number][], more = ""): string =>
  `<bpmndi:BPMNEdge bpmnElement="${id}">${points.map(([x, y]) => `<di:waypoint x="${x}" y="${y}"/>`).join("")}${more}</bpmndi:BPMNEdge>`;
const label = (x: number, y: number, width = 40, height = 14): string => `<bpmndi:BPMNLabel><dc:Bounds x="${x}" y="${y}" width="${width}" height="${height}"/></bpmndi:BPMNLabel>`;
/** The SVG of one process with the given elements and plane content. */
const draw = (elements: string, content: string, attributes = "") => drawBpmn(readBpmn(file(`<process id="p"${attributes}>${elements}</process>${plane(content)}`)));
/** The elements of an SVG, one for each entry. */
const parts = (svg: string): string[] => svg.replace(/></g, ">\n<").split("\n");

describe("arrowHead", () => {
  test("the head points along the last segment", () => {
    expect(arrowHead([{ x: 0, y: 0 }, { x: 100, y: 0 }])).toEqual([{ x: 100, y: 0 }, { x: 90, y: 4 }, { x: 90, y: -4 }]);
    expect(arrowHead([{ x: 5, y: 5 }, { x: 5, y: 105 }])).toEqual([{ x: 5, y: 105 }, { x: 1, y: 95 }, { x: 9, y: 95 }]);
    expect(arrowHead([{ x: 50, y: 0 }, { x: 20, y: 0 }])).toEqual([{ x: 20, y: 0 }, { x: 30, y: -4 }, { x: 30, y: 4 }]);
    const slanted = arrowHead([{ x: 9, y: 9 }, { x: 0, y: 0 }, { x: 30, y: 40 }])!.map((point) => [Number(point.x.toFixed(6)), Number(point.y.toFixed(6))]);
    expect(slanted).toEqual([[30, 40], [20.8, 34.4], [27.2, 29.6]]);
  });

  test("the head uses the last point that is not at the end", () => {
    expect(arrowHead([{ x: 0, y: 0 }, { x: 0, y: 50 }, { x: 100, y: 50 }, { x: 100, y: 50 }])).toEqual([{ x: 100, y: 50 }, { x: 90, y: 54 }, { x: 90, y: 46 }]);
  });

  test("a flow with no length has no head", () => {
    expect(arrowHead([{ x: 3, y: 4 }, { x: 3, y: 4 }, { x: 3, y: 4 }])).toBeUndefined();
  });
});

describe("labelAnchor", () => {
  test("the anchor is the middle of the middle segment", () => {
    expect(labelAnchor([{ x: 0, y: 0 }, { x: 100, y: 40 }])).toEqual({ x: 50, y: 20 });
    expect(labelAnchor([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 60 }])).toEqual({ x: 100, y: 30 });
    expect(labelAnchor([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 60 }, { x: 90, y: 60 }])).toEqual({ x: 10, y: 30 });
    expect(labelAnchor([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 60 }, { x: 90, y: 60 }, { x: 90, y: 0 }])).toEqual({ x: 50, y: 60 });
  });
});

describe("drawBpmn", () => {
  test("two tasks and one flow: the whole SVG", () => {
    const drawing = draw(`<task id="a" name="Check"/><callActivity id="b" name="Bill"/><sequenceFlow id="f" sourceRef="a" targetRef="b"/>`, shape("a", 0, 0) + shape("b", 200, 10) + edge("f", [[100, 40], [200, 50]]));
    expect({ width: drawing.width, height: drawing.height, cut: drawing.cut }).toEqual({ width: 340, height: 130, cut: 0 });
    expect(parts(drawing.svg)).toEqual([
      `<svg xmlns="http://www.w3.org/2000/svg" width="340" height="130" viewBox="0 0 340 130">`,
      `<rect width="340" height="130" fill="#fff"/>`,
      `<g transform="translate(20 20)" font-family="sans-serif" font-size="11" fill="#000">`,
      `<rect x="0" y="0" width="100" height="80" rx="10" fill="#fff" stroke="#000" stroke-width="1"/>`,
      `<text x="50" y="44" text-anchor="middle">Check</text>`,
      `<rect x="200" y="10" width="100" height="80" rx="10" fill="#fff" stroke="#000" stroke-width="3"/>`,
      `<text x="250" y="54" text-anchor="middle">Bill</text>`,
      `<path d="M100 40L200 50" fill="none" stroke="#000" stroke-width="1"/>`,
      `<polygon points="200,50 189.65,52.99 190.45,45.02" fill="#000" stroke="#000" stroke-width="1"/>`,
      `</g>`,
      `</svg>`,
    ]);
  });

  test("the origin follows the page, so negative positions are in the drawing", () => {
    const drawing = draw(`<task id="a"/>`, shape("a", -300, -200.5, 50, 40));
    expect(drawing.svg).toContain(`<svg xmlns="http://www.w3.org/2000/svg" width="90" height="80" viewBox="0 0 90 80">`);
    expect(drawing.svg).toContain(`<g transform="translate(320 220.5)"`);
    expect(drawing.svg).toContain(`<rect x="-300" y="-200.5" width="50" height="40" rx="10"`);
  });

  test("the name of the process is the title above the page", () => {
    const drawing = draw(`<task id="a"/>`, shape("a", 0, 0), ` name="Order &amp; &lt;pay&gt;"`);
    expect(drawing.height).toBe(144);
    expect(parts(drawing.svg).slice(2, 4)).toEqual([
      `<text x="20" y="34" font-family="sans-serif" font-size="14" fill="#000">Order &amp; &lt;pay&gt;</text>`,
      `<g transform="translate(20 44)" font-family="sans-serif" font-size="11" fill="#000">`,
    ]);
  });

  test("a title that is too long is cut", () => {
    const drawing = draw(`<task id="a"/>`, shape("a", 0, 0), ` name="${"m".repeat(121)}"`);
    expect(drawing.cut).toBe(1);
    expect(drawing.svg).toContain(`>${"m".repeat(117)}...</text>`);
    expect(draw(`<task id="a"/>`, shape("a", 0, 0), ` name="${"m".repeat(120)}"`).cut).toBe(0);
  });

  test("a long title makes the drawing wider", () => {
    expect(draw(`<task id="a"/>`, shape("a", 0, 0), ` name="${"m".repeat(30)}"`).width).toBe(280);
    expect(draw(`<task id="a"/>`, shape("a", 0, 0), ` name="${"m".repeat(12)}"`).width).toBe(140);
  });

  test("the name of a task is in lines that the box sets, and a long name is cut", () => {
    const drawing = draw(`<task id="a" name="Check the order of the client now"/>`, shape("a", 0, 0, 100, 54));
    expect(parts(drawing.svg).slice(4, 7)).toEqual([
      `<text x="50" y="17" text-anchor="middle">Check the</text>`,
      `<text x="50" y="31" text-anchor="middle">order of the</text>`,
      `<text x="50" y="45" text-anchor="middle">client now</text>`,
    ]);
    expect(drawing.cut).toBe(0);
    const small = draw(`<task id="a" name="Check the order of the client now"/><task id="b" name="Another long name here"/><task id="c" name="ok"/>`, shape("a", 0, 0, 100, 30) + shape("b", 0, 50, 4, 4) + shape("c", 0, 100, 50, 50));
    expect(small.cut).toBe(2);
    expect(small.svg).toContain(`<text x="50" y="19" text-anchor="middle">Check the...</text>`);
  });

  test("the events are circles: thin, thick and double", () => {
    const drawing = draw(
      `<startEvent id="s" name="Go"/><endEvent id="e"/><intermediateCatchEvent id="i"/><boundaryEvent id="b" attachedToRef="i"/>`,
      shape("s", 0, 0, 36, 36) + shape("e", 100, 0, 36, 30) + shape("i", 200, 0, 36, 36) + shape("b", 300, 0, 4, 4),
    );
    expect(parts(drawing.svg).slice(3, -2)).toEqual([
      `<circle cx="18" cy="18" r="18" fill="#fff" stroke="#000" stroke-width="1"/>`,
      `<circle cx="118" cy="15" r="15" fill="#fff" stroke="#000" stroke-width="3"/>`,
      `<circle cx="218" cy="18" r="18" fill="#fff" stroke="#000" stroke-width="1"/>`,
      `<circle cx="218" cy="18" r="15" fill="none" stroke="#000" stroke-width="1"/>`,
      `<circle cx="302" cy="2" r="2" fill="#fff" stroke="#000" stroke-width="1"/>`,
      `<text x="18" y="49" text-anchor="middle">Go</text>`,
    ]);
    expect(drawing.svg).not.toContain("stroke-dasharray");
  });

  test("a gateway is a diamond with its marker, and its name is in the bounds of its label", () => {
    const drawing = draw(`<exclusiveGateway id="g" name="Paid?"/><parallelGateway id="h" name="All"/>`, shape("g", 100, 100, 50, 50, label(200, 90, 40)) + shape("h", 300, 100, 50, 40));
    expect(parts(drawing.svg).slice(3, -2)).toEqual([
      `<polygon points="125,100 150,125 125,150 100,125" fill="#fff" stroke="#000" stroke-width="1"/>`,
      `<text x="125" y="130" text-anchor="middle" font-size="14">X</text>`,
      `<polygon points="325,100 350,120 325,140 300,120" fill="#fff" stroke="#000" stroke-width="1"/>`,
      `<text x="325" y="125" text-anchor="middle" font-size="14">+</text>`,
      `<text x="220" y="101" text-anchor="middle">Paid?</text>`,
      `<text x="325" y="153" text-anchor="middle">All</text>`,
    ]);
  });

  test("a closed sub-process is a box with the marker, and an open sub-process has its name at the top left", () => {
    const drawing = draw(
      `<subProcess id="s" name="Pack"><task id="t" name="In"/><sequenceFlow id="x" sourceRef="t" targetRef="t"/></subProcess><subProcess id="o" name="Open one"><task id="u" name="U"/></subProcess><transaction id="e" name="Empty"/>`,
      shape("s", 0, 0, 100, 80) + shape("o", 200, 0, 300, 200, "", ` isExpanded="true"`) + shape("u", 220, 40) + shape("e", 0, 100, 100, 80, "", ` isExpanded="true"`),
    );
    expect(parts(drawing.svg).slice(3, -2)).toEqual([
      `<rect x="0" y="0" width="100" height="80" rx="10" fill="#fff" stroke="#000" stroke-width="1"/>`,
      `<text x="50" y="44" text-anchor="middle">Pack</text>`,
      `<text x="50" y="75" text-anchor="middle">[+]</text>`,
      `<rect x="200" y="0" width="300" height="200" rx="10" fill="#fff" stroke="#000" stroke-width="1"/>`,
      `<text x="208" y="15">Open one</text>`,
      `<rect x="220" y="40" width="100" height="80" rx="10" fill="#fff" stroke="#000" stroke-width="1"/>`,
      `<text x="270" y="84" text-anchor="middle">U</text>`,
      `<rect x="0" y="100" width="100" height="80" rx="10" fill="#fff" stroke="#000" stroke-width="1"/>`,
      `<text x="8" y="115">Empty</text>`,
    ]);
    expect(drawing.svg).not.toContain(">In<");
  });

  test("the marker of a closed sub-process takes one line of the box", () => {
    const drawing = draw(`<subProcess id="s" name="Pack all the goods"/><task id="t" name="Pack all the goods"/>`, shape("s", 0, 0, 100, 40) + shape("t", 0, 100, 100, 40));
    expect(parts(drawing.svg).slice(3, -2)).toEqual([
      `<rect x="0" y="0" width="100" height="40" rx="10" fill="#fff" stroke="#000" stroke-width="1"/>`,
      `<text x="50" y="24" text-anchor="middle">Pack all th...</text>`,
      `<text x="50" y="35" text-anchor="middle">[+]</text>`,
      `<rect x="0" y="100" width="100" height="40" rx="10" fill="#fff" stroke="#000" stroke-width="1"/>`,
      `<text x="50" y="117" text-anchor="middle">Pack all the</text>`,
      `<text x="50" y="131" text-anchor="middle">goods</text>`,
    ]);
    expect(drawing.cut).toBe(1);
  });

  test("a pool and a lane are rectangles with the name on the left side, or at the top", () => {
    const source = file(
      `<collaboration name="Talk"><participant id="a" name="Shop" processRef="p"/><participant id="b" name="Bank"/><messageFlow id="m" name="Bill" sourceRef="t" targetRef="b"/></collaboration><process id="p"><task id="t" name="Sell"/><laneSet><lane id="l" name="Desk"><flowNodeRef>t</flowNodeRef></lane></laneSet></process>` +
        plane(shape("a", 0, 0, 600, 200) + shape("l", 30, 0, 570, 200) + shape("t", 100, 60) + shape("b", 0, 300, 600, 60, "", ` isHorizontal="false"`) + edge("m", [[150, 140], [150, 300]])),
    );
    const drawing = drawBpmn(readBpmn(source));
    expect(parts(drawing.svg).slice(2, -2)).toEqual([
      `<text x="20" y="34" font-family="sans-serif" font-size="14" fill="#000">Talk</text>`,
      `<g transform="translate(20 44)" font-family="sans-serif" font-size="11" fill="#000">`,
      `<rect x="0" y="0" width="600" height="200" fill="#fff" stroke="#000" stroke-width="1"/>`,
      `<text x="14" y="100" text-anchor="middle" transform="rotate(-90 14 100)">Shop</text>`,
      `<rect x="30" y="0" width="570" height="200" fill="none" stroke="#000" stroke-width="1"/>`,
      `<text x="44" y="100" text-anchor="middle" transform="rotate(-90 44 100)">Desk</text>`,
      `<rect x="0" y="300" width="600" height="60" fill="#fff" stroke="#000" stroke-width="1"/>`,
      `<text x="300" y="315" text-anchor="middle">Bank</text>`,
      `<rect x="100" y="60" width="100" height="80" rx="10" fill="#fff" stroke="#000" stroke-width="1"/>`,
      `<text x="150" y="104" text-anchor="middle">Sell</text>`,
      `<path d="M150 140L150 300" fill="none" stroke="#000" stroke-width="1" stroke-dasharray="6 4"/>`,
      `<circle cx="150" cy="140" r="3.5" fill="#fff" stroke="#000" stroke-width="1"/>`,
      `<polygon points="150,300 146,290 154,290" fill="#fff" stroke="#000" stroke-width="1"/>`,
      `<text x="150" y="216" text-anchor="middle">Bill</text>`,
    ]);
  });

  test("the name of a flow is in the bounds of its label, or at the middle segment", () => {
    const elements = `<task id="a"/><task id="b"/><sequenceFlow id="f" name="yes" sourceRef="a" targetRef="b"/><sequenceFlow id="g" name="no" sourceRef="b" targetRef="a"/><sequenceFlow id="h" sourceRef="a" targetRef="a"/>`;
    const drawing = draw(elements, shape("a", 0, 0) + shape("b", 200, 0) + edge("f", [[100, 40], [200, 40]], label(130, 10)) + edge("g", [[250, 80], [250, 120], [50, 120], [50, 80]]) + edge("h", [[0, 0], [0, 0]]));
    expect(parts(drawing.svg).slice(-5, -2)).toEqual([`<path d="M0 0L0 0" fill="none" stroke="#000" stroke-width="1"/>`, `<text x="150" y="21" text-anchor="middle">yes</text>`, `<text x="150" y="116" text-anchor="middle">no</text>`]);
  });

  test("a label above the page makes the drawing higher", () => {
    const drawing = draw(`<task id="a"/><sequenceFlow id="f" name="go" sourceRef="a" targetRef="a"/>`, shape("a", 0, 0) + edge("f", [[0, 2], [100, 2]]));
    expect(drawing.svg).toContain(`<text x="50" y="-2" text-anchor="middle">go</text>`);
    expect(drawing.height).toBe(133);
    expect(drawing.svg).toContain(`<g transform="translate(20 33)"`);
  });

  test("a label out of the page makes the drawing larger", () => {
    const drawing = draw(`<startEvent id="s" name="A long name of an event here"/>`, shape("s", 0, 0, 36, 36));
    expect(parts(drawing.svg).slice(4, 6)).toEqual([`<text x="18" y="49" text-anchor="middle">A long name of an event</text>`, `<text x="18" y="63" text-anchor="middle">here</text>`]);
    expect({ width: drawing.width, height: drawing.height }).toEqual({ width: 178, height: 106 });
    expect(drawing.svg).toContain(`<g transform="translate(71 20)"`);
  });

  test("each name goes through the escape", () => {
    const bad = `&lt;a&gt;&quot;x&quot;&apos;y&apos;&amp;&lt;/a&gt;`;
    const source = file(
      `<collaboration name="${bad}"><participant id="a" name="${bad}" processRef="p"/><participant id="b" name="${bad}"/><messageFlow id="m" name="${bad}" sourceRef="t" targetRef="b"/></collaboration><process id="p"><task id="t" name="${bad}"/><startEvent id="s" name="${bad}"/><subProcess id="o" name="${bad}"/><sequenceFlow id="f" name="${bad}" sourceRef="s" targetRef="t"/><laneSet><lane id="l" name="${bad}"/></laneSet></process>` +
        plane(shape("a", 0, 0, 900, 400) + shape("l", 30, 0, 870, 400) + shape("t", 100, 60, 400, 80) + shape("s", 40, 80, 36, 36) + shape("o", 100, 200, 600, 100, "", ` isExpanded="true"`) + shape("b", 0, 500, 900, 200) + edge("m", [[150, 140], [150, 500]]) + edge("f", [[76, 98], [100, 98]])),
    );
    const drawing = drawBpmn(readBpmn(source));
    expect(drawing.svg).not.toContain("<a>");
    expect(drawing.svg.split(bad).length - 1).toBe(9);
    expect(drawing.cut).toBe(0);
    const clean = sanitizeSvg(drawing.svg);
    expect(clean.svg).toBe(drawing.svg);
    expect(clean.warnings).toEqual([]);
  });

  test("each number of the SVG has two decimals at most", () => {
    const drawing = draw(`<task id="a"/><task id="b"/><sequenceFlow id="f" sourceRef="a" targetRef="b"/>`, shape("a", 0.123456, 1e-9, 33.3333333, 7.77777) + shape("b", 1e2, 2.5e1) + edge("f", [[1.005, 2.999], [77.12345, 91.98765]]));
    for (const match of drawing.svg.matchAll(/-?\d+\.\d+/g)) expect(match[0].split(".")[1]!.length).toBeLessThanOrEqual(2);
    expect(drawing.svg).not.toMatch(/NaN|Infinity|\de[-+]?\d/);
  });
});

describe("renderBpmnSvg with the positions of the file", () => {
  const elements = `<process id="p"><task id="a" name="Check"/><task id="b" name="${"long ".repeat(30)}"/><sequenceFlow id="f" sourceRef="a" targetRef="b"/></process>`;

  test("complete positions give the SVG of the writer, through the sanitiser", async () => {
    const source = file(elements + plane(shape("a", 0, 0) + shape("b", 200, 10) + edge("f", [[100, 40], [200, 50]])));
    const result = await renderBpmnSvg(source);
    expect(result.svg).toBe(sanitizeSvg(drawBpmn(readBpmn(source)).svg).svg);
    expect(result.svg).toContain(`<g transform="translate(20 20)"`);
    expect(result.warnings).toEqual(["the drawing cuts the name of 1 element; each cut name ends with ..."]);
    const two = await renderBpmnSvg(source.replace(`name="Check"`, `name="${"long ".repeat(30)}"`));
    expect(two.warnings).toEqual(["the drawing cuts the name of 2 elements; each cut name ends with ..."]);
    const none = await renderBpmnSvg(source.replace(/long /g, ""));
    expect(none.warnings).toEqual([]);
    const mapper = await renderBpmnSvg(source.replace("<sequenceFlow", "<dataObject/><sequenceFlow"));
    expect(mapper.warnings).toEqual(["line 1: the engine does not draw the element dataObject (1 in the process)", "the drawing cuts the name of 1 element; each cut name ends with ..."]);
  });

  test("positions that are not complete give the layout of the graph stage", async () => {
    const result = await renderBpmnSvg(file(elements + plane(shape("a", 0, 0))));
    expect(result.svg).toContain("<title>bpmn</title>");
    expect(result.warnings).toEqual(["the diagram of the file gives a position to 1 of 3 drawn elements; the graph stage sets the layout"]);
  });
});

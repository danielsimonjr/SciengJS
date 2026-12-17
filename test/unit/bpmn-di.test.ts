// The reader of the diagram positions of a BPMN file: the numbers, the references, the complete check and the limits.
import { describe, expect, test } from "bun:test";
import { MAX_BPMN_COORDINATE, MAX_BPMN_NUMBER, MAX_BPMN_PAGE, readDecimal } from "../../src/bpmn/di.ts";
import { readBpmn } from "../../src/bpmn/model.ts";

const NS = `xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI"`;
const file = (body: string): string => `<definitions ${NS}>${body}</definitions>`;
const plane = (shapes: string, attributes = ""): string => `<bpmndi:BPMNDiagram><bpmndi:BPMNPlane${attributes}>${shapes}</bpmndi:BPMNPlane></bpmndi:BPMNDiagram>`;
const shape = (id: string, x: number | string, y: number | string, width: number | string = 100, height: number | string = 80, more = "", attributes = ""): string =>
  `<bpmndi:BPMNShape bpmnElement="${id}"${attributes}><dc:Bounds x="${x}" y="${y}" width="${width}" height="${height}"/>${more}</bpmndi:BPMNShape>`;
const edge = (id: string, points: [number | string, number | string][], more = ""): string =>
  `<bpmndi:BPMNEdge bpmnElement="${id}">${points.map(([x, y]) => `<di:waypoint x="${x}" y="${y}"/>`).join("")}${more}</bpmndi:BPMNEdge>`;
/** One process with two tasks and one flow, and the given plane content. */
const two = (content: string, attributes = ""): string => file(`<process id="p"><task id="a"/><task id="b"/><sequenceFlow id="f" sourceRef="a" targetRef="b"/></process>${plane(content, attributes)}`);
const FULL = shape("a", 0, 0) + shape("b", 200, 10) + edge("f", [[100, 40], [200, 50]]);

interface Caught {
  code?: string;
  message?: string;
  line?: number;
  column?: number;
}

function caught(source: string): Caught {
  try {
    readBpmn(source);
  } catch (error) {
    const e = error as Caught;
    return { code: e.code, message: e.message, line: e.line, column: e.column };
  }
  return {};
}

describe("readDecimal", () => {
  test("a decimal number with a sign, a fraction and an exponent", () => {
    const good: [string, number][] = [["0", 0], ["12", 12], ["-12.5", -12.5], ["+3", 3], ["7.", 7], [".5", 0.5], ["-.25", -0.25], ["1e3", 1000], ["1.5E+2", 150], ["25e-1", 2.5], ["0012", 12], ["-0", -0]];
    for (const [text, value] of good) expect(readDecimal(text)).toBe(value);
  });

  test("each other text gives undefined", () => {
    for (const text of ["", " ", " 1", "1 ", "1\n", "\t1", "+", "-", ".", "e5", "1e", "1e+", "1.2.3", "1,5", "--1", "+-1", "0x10", "1f", "INF", "-INF", "Infinity", "NaN", "1e5.5", "١٢", "1_000", "12px"]) {
      expect(readDecimal(text)).toBeUndefined();
    }
  });

  test("a text that is longer than the limit gives undefined", () => {
    expect(MAX_BPMN_NUMBER).toBe(32);
    expect(readDecimal("1".repeat(32))).toBe(1.1111111111111112e31);
    expect(readDecimal("1".repeat(33))).toBeUndefined();
    expect(readDecimal(`0.${"0".repeat(31)}`)).toBeUndefined();
  });

  test("a number that is too large for a double gives undefined", () => {
    expect(readDecimal("1e308")).toBe(1e308);
    expect(readDecimal("1e309")).toBeUndefined();
    expect(readDecimal("-1e999")).toBeUndefined();
  });
});

describe("readBpmn: the positions of the file", () => {
  test("a file with no BPMNDiagram has no diagram and no warning", () => {
    const model = readBpmn(file(`<process><task/></process>`));
    expect("diagram" in model).toBe(false);
    expect(model.warnings).toEqual([]);
  });

  test("complete positions give the diagram", () => {
    const model = readBpmn(two(FULL));
    expect(model.warnings).toEqual([]);
    expect(model.diagram).toEqual({
      shapes: [
        { bounds: { x: 0, y: 0, width: 100, height: 80 }, expanded: false, horizontal: true },
        { bounds: { x: 200, y: 10, width: 100, height: 80 }, expanded: false, horizontal: true },
      ],
      flows: [{ points: [{ x: 100, y: 40 }, { x: 200, y: 50 }] }],
      messages: [],
      page: { x: 0, y: 0, width: 300, height: 90 },
      hidden: 0,
    });
  });

  test("the reader compares the namespace of each element of the diagram", () => {
    const want = ["the diagram of the file gives a position to 0 of 3 drawn elements; the graph stage sets the layout"];
    const other = (text: string): string => text.replace(/bpmndi:BPMN(Shape|Edge)/g, "x:BPMN$1");
    expect(readBpmn(two(`<x:g xmlns:x="urn:x">${other(FULL)}</x:g>`)).warnings).toEqual(want);
    expect(readBpmn(file(`<process id="p"><task id="a"/><task id="b"/><sequenceFlow id="f" sourceRef="a" targetRef="b"/></process><bpmndi:BPMNDiagram><x:BPMNPlane xmlns:x="urn:x">${FULL}</x:BPMNPlane></bpmndi:BPMNDiagram>`)).warnings).toEqual(want);
    expect(caught(two(FULL.replace("<dc:Bounds", `<Bounds`))).message).toBe("line 1: the BPMNShape has no Bounds");
    expect(caught(two(FULL.replace(/di:waypoint/g, "dc:waypoint"))).message).toBe("line 1: the BPMNEdge has fewer than 2 waypoints");
    expect(readBpmn(file(`<process><task/></process><BPMNDiagram><BPMNPlane/></BPMNDiagram>`)).warnings).toEqual([]);
  });

  test("positions that are not complete give one warning, and the model has no diagram", () => {
    const model = readBpmn(two(shape("a", 0, 0) + edge("f", [[1, 2], [3, 4]])));
    expect("diagram" in model).toBe(false);
    expect(model.warnings).toEqual(["the diagram of the file gives a position to 2 of 3 drawn elements; the graph stage sets the layout"]);
    expect(readBpmn(two(shape("a", 0, 0) + shape("b", 0, 0))).warnings).toEqual(["the diagram of the file gives a position to 2 of 3 drawn elements; the graph stage sets the layout"]);
    expect(readBpmn(two("")).warnings).toEqual(["the diagram of the file gives a position to 0 of 3 drawn elements; the graph stage sets the layout"]);
  });

  test("a diagram with no plane gives the same warning", () => {
    const model = readBpmn(file(`<process><task/></process><bpmndi:BPMNDiagram/>`));
    expect(model.warnings).toEqual(["the diagram of the file gives a position to 0 of 1 drawn elements; the graph stage sets the layout"]);
  });

  test("a flow with no id has no position", () => {
    const model = readBpmn(file(`<process id="p"><task id="a"/><sequenceFlow sourceRef="a" targetRef="a"/></process>${plane(shape("a", 0, 0))}`));
    expect(model.warnings).toEqual(["the diagram of the file gives a position to 1 of 2 drawn elements; the graph stage sets the layout"]);
    expect(caught(file(`<process id="p"><task id="a"/><sequenceFlow sourceRef="a" targetRef="a"/></process>${plane(shape("a", 0, 0) + edge("", [[0, 0], [1, 1]]))}`)).message).toBe(
      `line 1: the bpmnElement "" of the BPMNEdge names no element of the file`,
    );
  });

  test("the reader uses the first diagram and its first plane, with one warning for the others", () => {
    const source = file(`<process id="p"><task id="a"/></process>${plane(shape("a", 5, 6))}${plane(shape("nothing", "bad", 0))}`);
    const model = readBpmn(source);
    expect(model.diagram?.shapes[0]?.bounds.x).toBe(5);
    expect(model.warnings).toEqual(["the file holds 2 diagrams; the engine reads the first diagram only"]);
    const planes = file(`<process id="p"><task id="a"/></process><bpmndi:BPMNDiagram><bpmndi:BPMNPlane>${shape("a", 5, 6)}</bpmndi:BPMNPlane><bpmndi:BPMNPlane>${shape("a", 9, 9)}</bpmndi:BPMNPlane></bpmndi:BPMNDiagram>`);
    expect(readBpmn(planes).diagram?.shapes[0]?.bounds.x).toBe(5);
  });

  test("the label bounds, isExpanded and isHorizontal", () => {
    const label = `<bpmndi:BPMNLabel><dc:Bounds x="1" y="2" width="3" height="4"/></bpmndi:BPMNLabel>`;
    const source = file(
      `<collaboration id="c"><participant id="pool" processRef="p"/></collaboration><process id="p"><laneSet><lane id="lane"><flowNodeRef>s</flowNodeRef></lane></laneSet><subProcess id="s"><task id="t"/></subProcess><sequenceFlow id="f" sourceRef="s" targetRef="s"/></process>` +
        plane(
          shape("pool", 0, 0, 600, 300, "", ` isHorizontal="false"`) +
            shape("lane", 30, 0, 570, 300, "", ` isHorizontal="true"`) +
            shape("s", 100, 50, 300, 200, label, ` isExpanded="true"`) +
            shape("t", 150, 100, 100, 80, "<bpmndi:BPMNLabel/>") +
            edge("f", [[100, 60], [90, 60], [100, 70]], label),
          ` bpmnElement="c"`,
        ),
    );
    const diagram = readBpmn(source).diagram!;
    expect(diagram.shapes.map((item) => `${item?.expanded}:${item?.horizontal}:${item?.label?.x}`)).toEqual(["false:false:undefined", "true:true:1", "false:true:undefined", "false:true:undefined"]);
    expect(diagram.flows[0]?.label).toEqual({ x: 1, y: 2, width: 3, height: 4 });
    expect(diagram.page).toEqual({ x: 0, y: 0, width: 600, height: 300 });
  });

  test("each pool, each lane and each message flow needs a position", () => {
    const body = `<collaboration><participant id="pool" processRef="p"/><participant id="other"/><messageFlow id="m" sourceRef="t" targetRef="other"/></collaboration><process id="p"><laneSet><lane id="out"><childLaneSet><lane id="in"/></childLaneSet></lane></laneSet><task id="t"/></process>`;
    const all = [shape("pool", 0, 0, 600, 300), shape("other", 0, 400, 600, 60), shape("out", 30, 0, 570, 300), shape("in", 60, 0, 540, 300), shape("t", 100, 100), edge("m", [[150, 180], [150, 400]])];
    const model = readBpmn(file(body + plane(all.join(""))));
    expect(model.warnings).toEqual([]);
    expect(model.diagram?.messages).toEqual([{ points: [{ x: 150, y: 180 }, { x: 150, y: 400 }] }]);
    expect(model.diagram?.flows).toEqual([]);
    for (let index = 0; index < all.length; index++) {
      const rest = all.filter((_, at) => at !== index).join("");
      expect(readBpmn(file(body + plane(rest))).warnings).toEqual(["the diagram of the file gives a position to 5 of 6 drawn elements; the graph stage sets the layout"]);
    }
  });

  test("the page holds each shape, each label and each waypoint that the drawing uses", () => {
    const label = (x: number, y: number): string => `<bpmndi:BPMNLabel><dc:Bounds x="${x}" y="${y}" width="10" height="20"/></bpmndi:BPMNLabel>`;
    expect(readBpmn(two(shape("a", -50, -20) + shape("b", 200, 10, 100, 80, label(400, 5)) + edge("f", [[100, 40], [150, 500], [200, 50]]))).diagram?.page).toEqual({ x: -50, y: -20, width: 460, height: 520 });
    expect(readBpmn(two(shape("a", 0, 0) + shape("b", 200, 10, 100, 80, label(-30, 300)) + edge("f", [[-40, 40], [200, -7]], label(0, -60)))).diagram?.page).toEqual({ x: -40, y: -60, width: 340, height: 380 });
  });
});

describe("readBpmn: closed sub-processes in the positions", () => {
  const body = `<process id="p"><task id="a"/><subProcess id="s"><task id="t"/><subProcess id="s2"><task id="u"/></subProcess><sequenceFlow id="in" sourceRef="t" targetRef="s2"/></subProcess><sequenceFlow id="f" sourceRef="a" targetRef="s"/><sequenceFlow id="g" sourceRef="a" targetRef="t"/></process>`;
  const outer = shape("a", 0, 0) + edge("f", [[100, 40], [200, 40]]);

  test("the elements in a closed sub-process need no position", () => {
    const model = readBpmn(file(body + plane(outer + shape("s", 200, 0) + shape("t", 900, 900) + edge("g", [[0, 0], [5000, 5000]]))));
    expect(model.diagram?.shapes.map((item) => item !== undefined)).toEqual([true, true, false, false, false]);
    expect(model.diagram?.flows.map((item) => item !== undefined)).toEqual([false, true, false]);
    expect(model.diagram?.hidden).toBe(3);
    expect(model.diagram?.page).toEqual({ x: 0, y: 0, width: 300, height: 80 });
    expect(model.warnings).toEqual(["the diagram shows a sub-process closed; the engine does not draw the 3 elements in it"]);
  });

  test("isExpanded false is the same as no isExpanded", () => {
    const model = readBpmn(file(body + plane(outer + shape("s", 200, 0, 100, 80, "", ` isExpanded="false"`))));
    expect(model.diagram?.hidden).toBe(3);
  });

  test("an open sub-process needs the position of each element in it", () => {
    const open = shape("s", 200, 0, 400, 300, "", ` isExpanded="true"`);
    expect(readBpmn(file(body + plane(outer + open))).warnings).toEqual(["the diagram of the file gives a position to 3 of 8 drawn elements; the graph stage sets the layout"]);
    const inner = shape("t", 220, 20) + shape("s2", 400, 20) + edge("in", [[320, 60], [400, 60]]) + edge("g", [[50, 80], [270, 100]]);
    const model = readBpmn(file(body + plane(outer + open + inner)));
    expect(model.diagram?.hidden).toBe(1);
    expect(model.diagram?.shapes.map((item) => item !== undefined)).toEqual([true, true, true, true, false]);
    expect(model.diagram?.flows.map((item) => item !== undefined)).toEqual([true, true, true]);
    expect(model.warnings).toEqual(["the diagram shows a sub-process closed; the engine does not draw the 1 element in it"]);
  });

  test("a sub-process with no shape counts the elements in it", () => {
    expect(readBpmn(file(body + plane(outer))).warnings).toEqual(["the diagram of the file gives a position to 2 of 8 drawn elements; the graph stage sets the layout"]);
  });
});

describe("readBpmn: rejections of the positions", () => {
  test("a number that is not a decimal number", () => {
    expect(caught(two(`\n  ${shape("a", "1O", 0)}`))).toEqual({ code: "E_INPUT", message: `line 2: the x "1O" of the Bounds is not a decimal number`, line: 2, column: 37 });
    expect(caught(two(shape("a", 0, "NaN"))).message).toBe(`line 1: the y "NaN" of the Bounds is not a decimal number`);
    expect(caught(two(shape("a", 0, 0, "", 1))).message).toBe(`line 1: the width "" of the Bounds is not a decimal number`);
    expect(caught(two(shape("a", 0, 0, 1, "INF"))).message).toBe(`line 1: the height "INF" of the Bounds is not a decimal number`);
    expect(caught(two(FULL.replace(`x="200" y="50"`, `x="2 0" y="50"`))).message).toBe(`line 1: the x "2 0" of the waypoint is not a decimal number`);
    expect(caught(two(FULL.replace(`x="200" y="50"`, `x="200" y="0x5"`))).message).toBe(`line 1: the y "0x5" of the waypoint is not a decimal number`);
    expect(caught(two(shape("a", "9".repeat(60), 0))).message).toBe(`line 1: the x "${"9".repeat(40)}..." of the Bounds is not a decimal number`);
  });

  test("a number that the element does not have", () => {
    expect(caught(two(`<bpmndi:BPMNShape bpmnElement="a"><dc:Bounds x="1" y="2" width="3"/></bpmndi:BPMNShape>`)).message).toBe("line 1: the Bounds has no height");
    expect(caught(two(`<bpmndi:BPMNEdge bpmnElement="f"><di:waypoint y="2"/><di:waypoint x="1" y="2"/></bpmndi:BPMNEdge>`)).message).toBe("line 1: the waypoint has no x");
    expect(caught(two(`<bpmndi:BPMNShape bpmnElement="a"><dc:Bounds x="1" dc:y="2" width="3" height="4"/></bpmndi:BPMNShape>`)).message).toBe("line 1: the Bounds has no y");
  });

  test("a number outside the range", () => {
    expect(MAX_BPMN_COORDINATE).toBe(1000000);
    expect(caught(two(`\n${shape("a", 1000000.5, 0)}`))).toEqual({ code: "E_LIMIT", message: `line 2: the x of the Bounds is outside the range from -1000000 to 1000000`, line: 2, column: 35 });
    expect(caught(two(shape("a", 0, -1000001))).code).toBe("E_LIMIT");
    expect(caught(two(shape("a", 0, 0, 1e7, 5))).code).toBe("E_LIMIT");
    expect(caught(two(FULL.replace(`x="200" y="50"`, `x="200" y="1e300"`))).message).toBe("line 1: the y of the waypoint is outside the range from -1000000 to 1000000");
    expect(caught(two(shape("a", 1000000, -1000000, 1, 1) + shape("b", 1000000, -1000000, 1, 1) + edge("f", [[1000000, -1000000], [1000000, -1000000]]))).code).toBeUndefined();
  });

  test("a width or a height that is not larger than 0", () => {
    const zero = two(shape("a", 0, 0, 0, 5));
    expect(caught(zero)).toEqual({ code: "E_INPUT", message: "line 1: the width of the Bounds must be larger than 0", line: 1, column: zero.indexOf("<dc:Bounds") + 1 });
    expect(caught(two(shape("a", 0, 0, 5, -1))).message).toBe("line 1: the height of the Bounds must be larger than 0");
    expect(caught(two(shape("a", 0, 0, 5, "-0"))).message).toBe("line 1: the height of the Bounds must be larger than 0");
    expect(caught(two(shape("a", 0, 0, 0.001, 1e-9) + shape("b", 0, 0) + edge("f", [[0, 0], [0, 0]]))).code).toBeUndefined();
  });

  test("a page that is too large", () => {
    expect(MAX_BPMN_PAGE).toBe(20000);
    const wide = (x: number): string => two(shape("a", 0, 0, 100, 80) + shape("b", x, 0, 100, 80) + edge("f", [[0, 0], [1, 1]]));
    expect(caught(wide(19900)).code).toBeUndefined();
    expect(caught(wide(19901))).toEqual({ code: "E_LIMIT", message: "line 1: the page of the diagram is 20001 wide and 80 high; the limit is 20000", line: 1, column: wide(19901).indexOf("<bpmndi:BPMNPlane") + 1 });
    const high = two(shape("a", 0, -10000.5, 100, 80) + shape("b", 0, 9920, 100, 80) + edge("f", [[0, 0], [1, 1]]));
    expect(caught(high).message).toBe("line 1: the page of the diagram is 100 wide and 20000.5 high; the limit is 20000");
    expect(caught(two(shape("a", 0, -10000, 100, 80) + shape("b", 0, 9920, 100, 80) + edge("f", [[0, 0], [1, 1]]))).code).toBeUndefined();
    const point = two(shape("a", 0, 0) + shape("b", 0, 0) + edge("f", [[0, 0], [20001, 1]]));
    expect(caught(point).code).toBe("E_LIMIT");
  });

  test("a page that is too large in a shape that the drawing does not use does not reject", () => {
    const source = file(`<process id="p"><task id="a"/><dataObject id="d"/></process>${plane(shape("a", 0, 0) + shape("d", 500000, 0))}`);
    expect(readBpmn(source).diagram?.page.width).toBe(100);
  });

  test("a shape or an edge with a bad bpmnElement", () => {
    expect(caught(two(`\n<bpmndi:BPMNShape><dc:Bounds x="1" y="2" width="3" height="4"/></bpmndi:BPMNShape>`))).toEqual({ code: "E_INPUT", message: "line 2: the BPMNShape has no bpmnElement", line: 2, column: 1 });
    expect(caught(two(`<bpmndi:BPMNEdge/>`)).message).toBe("line 1: the BPMNEdge has no bpmnElement");
    expect(caught(two(shape("zz", 0, 0))).message).toBe(`line 1: the bpmnElement "zz" of the BPMNShape names no element of the file`);
    expect(caught(two(edge("zz", [[0, 0], [1, 1]]))).message).toBe(`line 1: the bpmnElement "zz" of the BPMNEdge names no element of the file`);
    expect(caught(two(shape("f", 0, 0))).message).toBe(`line 1: the BPMNShape names the flow "f"`);
    expect(caught(two(edge("a", [[0, 0], [1, 1]]))).message).toBe(`line 1: the BPMNEdge names the element "a", which is not a flow`);
    expect(caught(two(shape("a", 0, 0) + shape("a", 0, 0))).message).toBe(`line 1: two shapes of the plane name the element "a"`);
    expect(caught(two(FULL + edge("f", [[0, 0], [1, 1]]))).message).toBe(`line 1: two edges of the plane name the flow "f"`);
    expect(caught(two(FULL, ` bpmnElement="zz"`)).message).toBe(`line 1: the bpmnElement "zz" of the BPMNPlane names no element of the file`);
    expect(caught(two(FULL, ` bpmnElement="p"`)).code).toBeUndefined();
  });

  test("the id of an element of the diagram is not an element of the file", () => {
    expect(caught(two(`<bpmndi:BPMNShape id="sh" bpmnElement="a"><dc:Bounds x="1" y="2" width="3" height="4"/></bpmndi:BPMNShape>${shape("sh", 0, 0)}`)).message).toBe(
      `line 1: the bpmnElement "sh" of the BPMNShape names no element of the file`,
    );
  });

  test("a shape or an edge of an element that the engine does not draw has no effect, and gets the same checks", () => {
    const source = (extra: string): string => file(`<process id="p"><task id="a"/><dataObject id="d"/><association id="as"/><extensionElements><x:thing xmlns:x="urn:x" id="deep"/></extensionElements></process>${plane(shape("a", 0, 0) + extra)}`);
    expect(readBpmn(source(shape("d", 500, 500) + edge("as", [[0, 0], [900, 900]]) + shape("p", 1, 1) + shape("deep", 1, 1))).diagram?.page).toEqual({ x: 0, y: 0, width: 100, height: 80 });
    expect(caught(source(shape("d", "x", 0))).code).toBe("E_INPUT");
    expect(caught(source(edge("as", [[0, 0]]))).message).toBe("line 1: the BPMNEdge has fewer than 2 waypoints");
    expect(caught(source(edge("d", [[0, 0], [1, 1]]))).code).toBeUndefined();
    expect(caught(source(shape("d", 0, 0) + shape("d", 0, 0))).code).toBeUndefined();
  });

  test("a shape with no Bounds and an edge with fewer than 2 waypoints", () => {
    expect(caught(two(`<bpmndi:BPMNShape bpmnElement="a"/>`)).message).toBe("line 1: the BPMNShape has no Bounds");
    expect(caught(two(`<bpmndi:BPMNShape bpmnElement="a"><bpmndi:BPMNLabel><dc:Bounds x="1" y="2" width="3" height="4"/></bpmndi:BPMNLabel></bpmndi:BPMNShape>`)).message).toBe("line 1: the BPMNShape has no Bounds");
    expect(caught(two(edge("f", [[0, 0]]))).message).toBe("line 1: the BPMNEdge has fewer than 2 waypoints");
    expect(caught(two(edge("f", []))).message).toBe("line 1: the BPMNEdge has fewer than 2 waypoints");
  });

  test("the bounds of a label get the same checks", () => {
    const label = (x: string, width: string): string => `<bpmndi:BPMNLabel><dc:Bounds x="${x}" y="2" width="${width}" height="4"/></bpmndi:BPMNLabel>`;
    expect(caught(two(shape("a", 0, 0, 1, 1, label("q", "3")))).message).toBe(`line 1: the x "q" of the Bounds is not a decimal number`);
    expect(caught(two(edge("f", [[0, 0], [1, 1]], label("1", "0")))).message).toBe("line 1: the width of the Bounds must be larger than 0");
  });

  test("isExpanded and isHorizontal are true or false", () => {
    expect(caught(two(shape("a", 0, 0, 1, 1, "", ` isExpanded="yes"`))).message).toBe(`line 1: the isExpanded "yes" of the BPMNShape is not true or false`);
    expect(caught(two(shape("a", 0, 0, 1, 1, "", ` isHorizontal="1"`))).message).toBe(`line 1: the isHorizontal "1" of the BPMNShape is not true or false`);
    expect(caught(two(shape("a", 0, 0, 1, 1, "", ` isHorizontal="TRUE"`))).code).toBe("E_INPUT");
  });
});

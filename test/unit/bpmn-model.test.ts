// The BPMN mapper: the elements that it reads from the XML tree, its rejections and its warnings.
import { describe, expect, test } from "bun:test";
import { BPMN_NAMESPACE, readBpmn, type BpmnNode } from "../../src/bpmn/model.ts";

const MODEL = "http://www.omg.org/spec/BPMN/20100524/MODEL";
const DI = "http://www.omg.org/spec/BPMN/20100524/DI";

/** A file with the default namespace of BPMN and the given children of `definitions`. */
const file = (body: string, extra = ""): string => `<definitions xmlns="${MODEL}" xmlns:bpmndi="${DI}"${extra}>${body}</definitions>`;
/** A file with one process that holds the given elements. */
const process = (body: string): string => file(`<process id="p">${body}</process>`);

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

/** The nodes of a model as short texts, with the nodes of a sub-process in brackets. */
function shape(nodes: BpmnNode[]): string[] {
  return nodes.map((n) => `${n.key}:${n.kind}${n.marker === undefined ? "" : `(${n.marker})`}:${n.name}${n.nodes === undefined ? "" : `[${shape(n.nodes).join(" ")}]`}`);
}

describe("the BPMN mapper reads the subset", () => {
  test("the namespace of BPMN 2.0", () => {
    expect(BPMN_NAMESPACE).toBe(MODEL);
  });

  test("each task kind is a task with its name", () => {
    const kinds = ["task", "userTask", "serviceTask", "scriptTask", "manualTask", "businessRuleTask", "sendTask", "receiveTask"];
    const model = readBpmn(process(kinds.map((k, i) => `<${k} id="t${i}" name="N ${k}"/>`).join("")));
    expect(shape(model.nodes)).toEqual(kinds.map((k, i) => `${i}:task:N ${k}`));
    expect(model.warnings).toEqual([]);
  });

  test("a call activity is its own kind", () => {
    expect(shape(readBpmn(process(`<callActivity id="c" name="Bill"/>`)).nodes)).toEqual(["0:call:Bill"]);
  });

  test("the start, end and intermediate events", () => {
    const model = readBpmn(
      process(`<startEvent id="s" name="Begin"/><endEvent id="e" name="Done"/><intermediateCatchEvent id="c" name="Wait"/><intermediateThrowEvent id="t" name="Send"/>`),
    );
    expect(shape(model.nodes)).toEqual(["0:start:Begin", "1:end:Done", "2:intermediate:Wait", "3:intermediate:Send"]);
    expect(model.warnings).toEqual([]);
  });

  test("each gateway has its marker", () => {
    const model = readBpmn(
      process(`<exclusiveGateway id="a" name="Ok?"/><parallelGateway id="b"/><inclusiveGateway id="c"/><eventBasedGateway id="d"/><complexGateway id="e"/>`),
    );
    expect(shape(model.nodes)).toEqual(["0:gateway(X):Ok?", "1:gateway(+):", "2:gateway(O):", "3:gateway(E):", "4:gateway(*):"]);
    expect(model.warnings).toEqual([]);
  });

  test("an element with no name has the empty name, and an element needs no id", () => {
    expect(shape(readBpmn(process(`<task/><startEvent/>`)).nodes)).toEqual(["0:task:", "1:start:"]);
  });

  test("a sequence flow joins two elements by their ids, with its name", () => {
    const model = readBpmn(process(`<sequenceFlow id="f2" sourceRef="b" targetRef="a"/><task id="a"/><task id="b"/><sequenceFlow id="f1" name="then" sourceRef="a" targetRef="b"/>`));
    expect(model.flows).toEqual([
      { source: 1, target: 0, name: "" },
      { source: 0, target: 1, name: "then" },
    ]);
  });

  test("a sequence flow from an element to itself", () => {
    expect(readBpmn(process(`<task id="a"/><sequenceFlow sourceRef="a" targetRef="a"/>`)).flows).toEqual([{ source: 0, target: 0, name: "" }]);
  });

  test("a sub-process holds its elements, and a flow can name an element at each level", () => {
    const model = readBpmn(
      process(
        `<task id="a"/><subProcess id="s" name="Inner"><task id="b"/><subProcess id="s2"><task id="c"/></subProcess>` +
          `<sequenceFlow sourceRef="b" targetRef="s2"/></subProcess><task id="d"/>` +
          `<sequenceFlow sourceRef="a" targetRef="s"/><sequenceFlow sourceRef="s" targetRef="d"/><sequenceFlow sourceRef="c" targetRef="d"/>`,
      ),
    );
    expect(shape(model.nodes)).toEqual(["0:task:", "1:subprocess:Inner[2:task: 3:subprocess:[4:task:]]", "5:task:"]);
    expect(model.flows).toEqual([
      { source: 2, target: 3, name: "" },
      { source: 0, target: 1, name: "" },
      { source: 1, target: 5, name: "" },
      { source: 4, target: 5, name: "" },
    ]);
    expect(model.warnings).toEqual([]);
  });

  test("a transaction and an ad hoc sub-process are sub-processes", () => {
    const model = readBpmn(process(`<transaction id="t" name="Pay"><task/></transaction><adHocSubProcess id="h"/>`));
    expect(shape(model.nodes)).toEqual(["0:subprocess:Pay[1:task:]", "2:subprocess:[]"]);
  });

  test("a boundary event is an intermediate event that is attached to its element", () => {
    const model = readBpmn(process(`<boundaryEvent id="b" name="Late" attachedToRef="t"/><task id="t"/><task id="u"/><sequenceFlow sourceRef="b" targetRef="u"/>`));
    expect(shape(model.nodes)).toEqual(["0:intermediate:Late", "1:task:", "2:task:"]);
    expect(model.attachments).toEqual([{ event: 0, host: 1 }]);
    expect(model.flows).toEqual([{ source: 0, target: 2, name: "" }]);
  });

  test("the name of the process is the name of the model", () => {
    expect(readBpmn(file(`<process id="p" name="Order to cash"><task/></process>`)).name).toBe("Order to cash");
    expect(readBpmn(process("<task/>")).name).toBe("");
  });

  test("each prefix style gives the same model", () => {
    const body = (p: string): string => `<${p}process id="p" name="P"><${p}startEvent id="s"/><${p}task id="t" name="T"/><${p}sequenceFlow sourceRef="s" targetRef="t"/></${p}process>`;
    const plain = readBpmn(`<definitions xmlns="${MODEL}">${body("")}</definitions>`);
    expect(shape(plain.nodes)).toEqual(["0:start:", "1:task:T"]);
    for (const prefix of ["bpmn", "bpmn2", "semantic", "x"]) {
      const model = readBpmn(`<${prefix}:definitions xmlns:${prefix}="${MODEL}">${body(`${prefix}:`)}</${prefix}:definitions>`);
      expect(model).toEqual(plain);
    }
  });

  test("the mapper reads an attribute with no prefix only", () => {
    const model = readBpmn(file(`<process id="p" x:name="Other"><task x:name="Wrong" x:id="a"/><task id="a" name="Right"/></process>`, ` xmlns:x="urn:x"`));
    expect(model.name).toBe("");
    expect(shape(model.nodes)).toEqual(["0:task:", "1:task:Right"]);
  });

  test("a name keeps the text of the file, with a line end from a reference", () => {
    const model = readBpmn(process(`<task name="a &lt;b&gt; &amp; &quot;c&quot;&#10;d \\n"/>`));
    expect(model.nodes[0]!.name).toBe(`a <b> & "c"\nd \\n`);
  });
});

describe("the BPMN mapper ignores what it does not draw", () => {
  test("the elements with no shape give no warning", () => {
    const model = readBpmn(
      process(
        `<documentation>text</documentation><extensionElements><x:data xmlns:x="urn:x"><task id="t"/></x:data></extensionElements>` +
          `<ioSpecification/><property id="pr"/>` +
          `<startEvent id="s"><outgoing>f</outgoing><timerEventDefinition/><dataOutputAssociation/></startEvent>` +
          `<task id="t"><incoming>f</incoming><multiInstanceLoopCharacteristics/><standardLoopCharacteristics/><dataInputAssociation/></task>` +
          `<scriptTask id="sc"><script>1</script></scriptTask>` +
          `<sequenceFlow id="f" sourceRef="s" targetRef="t"><conditionExpression>x</conditionExpression></sequenceFlow>`,
      ),
    );
    expect(shape(model.nodes)).toEqual(["0:start:", "1:task:", "2:task:"]);
    expect(model.flows.length).toBe(1);
    expect(model.warnings).toEqual([]);
  });

  test("the elements with no shape in a sub-process give no warning", () => {
    const model = readBpmn(
      process(`<subProcess><incoming>f</incoming><outgoing>g</outgoing><multiInstanceLoopCharacteristics/><standardLoopCharacteristics/><dataInputAssociation/><dataOutputAssociation/><property/><ioSpecification/><documentation/><task/></subProcess>`),
    );
    expect(shape(model.nodes)).toEqual(["0:subprocess:[1:task:]"]);
    expect(model.warnings).toEqual([]);
  });

  test("the content of extensionElements is not read, so its ids are free", () => {
    const model = readBpmn(process(`<task id="a"><extensionElements><task id="a"/><sequenceFlow sourceRef="no" targetRef="no"/></extensionElements></task>`));
    expect(shape(model.nodes)).toEqual(["0:task:"]);
    expect(model.flows).toEqual([]);
  });

  test("the other children of definitions give no warning", () => {
    const model = readBpmn(file(`<import location="other.bpmn" namespace="urn:o" importType="x"/><message id="m"/><signal id="s"/><error id="e"/><itemDefinition id="i"/><process><task/></process><x:other xmlns:x="urn:x"/>`));
    expect(model.warnings).toEqual([]);
  });

  test("a collaboration gives one warning, and the first process of the file is drawn", () => {
    const model = readBpmn(
      file(`<collaboration id="c"><participant processRef="p2"/><participant processRef="p1"/><messageFlow sourceRef="a" targetRef="b"/></collaboration><collaboration/><process id="p1" name="First"><task id="a"/></process><process id="p2" name="Second"><task id="b"/><task id="b2"/></process>`),
    );
    expect(model.name).toBe("First");
    expect(shape(model.nodes)).toEqual(["0:task:"]);
    expect(model.warnings).toEqual([
      "the file holds a collaboration; the engine draws no pool, no lane and no message flow, and it draws the first process",
      "the file holds 2 processes; the engine draws the first process only",
    ]);
  });

  test("the elements of a second process are not read", () => {
    const model = readBpmn(file(`<process><task id="a"/></process><process><task id="a"/><dataObject/><sequenceFlow sourceRef="x" targetRef="y"/></process><process/>`));
    expect(model.warnings).toEqual(["the file holds 3 processes; the engine draws the first process only"]);
  });

  test("a BPMNDiagram gives one warning", () => {
    const model = readBpmn(file(`<process><task/></process><bpmndi:BPMNDiagram><bpmndi:BPMNPlane/></bpmndi:BPMNDiagram><bpmndi:BPMNDiagram/>`));
    expect(model.warnings).toEqual(["the engine does not use the diagram positions of the file; the graph stage sets the layout"]);
  });

  test("a BPMNDiagram of another namespace is not a diagram", () => {
    expect(readBpmn(file(`<process><task/></process><BPMNDiagram/>`)).warnings).toEqual([]);
    expect(readBpmn(file(`<process><task/></process><x:process xmlns:x="urn:x"/><x:collaboration xmlns:x="urn:x"/>`)).warnings).toEqual([]);
  });

  test("a lane set gives one warning, at each level", () => {
    const model = readBpmn(process(`<laneSet><lane><flowNodeRef>a</flowNodeRef></lane></laneSet><task id="a"/><subProcess><laneSet/><task/></subProcess>`));
    expect(model.warnings).toEqual(["the engine draws no lane"]);
  });

  test("each kind of element that the subset does not hold gives one warning with its count and its first line", () => {
    const model = readBpmn(
      process(`\n<dataObject/>\n<task/><textAnnotation/>\n<dataObject/><subProcess><dataObject/><association/><task/></subProcess>\n<x:thing xmlns:x="urn:x"/><x:thing xmlns:x="urn:y"/>`),
    );
    expect(model.warnings).toEqual([
      "line 2: the engine does not draw the element dataObject (3 in the process)",
      "line 3: the engine does not draw the element textAnnotation (1 in the process)",
      "line 4: the engine does not draw the element association (1 in the process)",
      "line 5: the engine does not draw the element thing (1 in the process)",
      "line 5: the engine does not draw the element thing (1 in the process)",
    ]);
  });

  test("an element of the subset in another namespace is not drawn", () => {
    const model = readBpmn(process(`<x:task xmlns:x="urn:x" id="a"/><task id="a"/><x:sequenceFlow xmlns:x="urn:x"/><x:laneSet xmlns:x="urn:x"/><x:documentation xmlns:x="urn:x"/>`));
    expect(shape(model.nodes)).toEqual(["0:task:"]);
    expect(model.warnings).toEqual(["task", "sequenceFlow", "laneSet", "documentation"].map((kind) => `line 1: the engine does not draw the element ${kind} (1 in the process)`));
  });

  test("a kind with a name of Object.prototype is an unknown kind", () => {
    const model = readBpmn(process(`<task/><constructor/><toString/>`));
    expect(shape(model.nodes)).toEqual(["0:task:"]);
    expect(model.warnings.length).toBe(2);
  });

  test("a long element name is short in the warning", () => {
    const name = "e".repeat(200);
    expect(readBpmn(process(`<task/><${name}/>`)).warnings).toEqual([`line 1: the engine does not draw the element ${"e".repeat(40)}... (1 in the process)`]);
  });

  test("the warnings of the XML reader come first", () => {
    const model = readBpmn(`<?xml version="1.0" encoding="latin1"?>\n${process("<task/><group/>")}`);
    expect(model.warnings).toEqual([
      "line 1: the XML declaration names the encoding latin1; the reader does not decode the source and reads it as text",
      "line 2: the engine does not draw the element group (1 in the process)",
    ]);
  });
});

describe("the BPMN mapper rejects with E_INPUT, the line and the column of the element", () => {
  test("an XML error keeps its code and its position", () => {
    expect(caught(`<!DOCTYPE definitions>`).code).toBe("E_INPUT");
    expect(caught(process("<task>")).message).toBe("line 1: the end tag process does not agree with the start tag task of line 1");
  });

  test("a root that is not definitions of BPMN 2.0", () => {
    const message = "line 1: the root element must be definitions in the namespace http://www.omg.org/spec/BPMN/20100524/MODEL";
    expect(caught(`<definitions><process><task/></process></definitions>`)).toEqual({ code: "E_INPUT", message, line: 1, column: 1 });
    expect(caught(`<bpmn:definitions xmlns:bpmn="urn:other"><bpmn:process/></bpmn:definitions>`).message).toBe(message);
    expect(caught(`\n <process xmlns="${MODEL}"><task/></process>`)).toEqual({ code: "E_INPUT", message: message.replace("line 1", "line 2"), line: 2, column: 2 });
    expect(caught(`<svg xmlns="http://www.w3.org/2000/svg"/>`).message).toBe(message);
  });

  test("a file with no process", () => {
    const want = { code: "E_INPUT", message: "line 1: the file holds no process", line: 1, column: 1 };
    expect(caught(file(""))).toEqual(want);
    expect(caught(file(`<collaboration/><x:process xmlns:x="urn:x"/>`))).toEqual(want);
    expect(caught(file(`<collaboration><process><task/></process></collaboration>`))).toEqual(want);
  });

  test("a process with no element to draw", () => {
    const source = file(`\n  <process id="p"><documentation/><dataObject/></process>`);
    expect(caught(source)).toEqual({ code: "E_INPUT", message: "line 2: the process holds no element that the engine draws", line: 2, column: 3 });
    expect(caught(file(`<process/><process><task/></process>`)).message).toBe("line 1: the process holds no element that the engine draws");
    expect(caught(process(`<extensionElements><task/></extensionElements>`)).code).toBe("E_INPUT");
  });

  test("a sequence flow with no sourceRef or no targetRef", () => {
    expect(caught(process(`<task id="a"/>\n<sequenceFlow targetRef="a"/>`))).toEqual({ code: "E_INPUT", message: "line 2: the sequenceFlow has no sourceRef", line: 2, column: 1 });
    expect(caught(process(`<task id="a"/>\n  <sequenceFlow sourceRef="a"/>`))).toEqual({ code: "E_INPUT", message: "line 2: the sequenceFlow has no targetRef", line: 2, column: 3 });
    expect(caught(process(`<task id="a"/><sequenceFlow x:sourceRef="a" targetRef="a" xmlns:x="urn:x"/>`)).message).toBe("line 1: the sequenceFlow has no sourceRef");
  });

  test("a sequence flow whose reference names no drawn element", () => {
    expect(caught(process(`<task id="a"/>\n<sequenceFlow sourceRef="b" targetRef="a"/>`))).toEqual({
      code: "E_INPUT",
      message: `line 2: the sourceRef "b" of the sequenceFlow names no drawn element of the process`,
      line: 2,
      column: 1,
    });
    expect(caught(process(`<task id="a"/><sequenceFlow sourceRef="a" targetRef="A"/>`)).message).toBe(`line 1: the targetRef "A" of the sequenceFlow names no drawn element of the process`);
    expect(caught(process(`<task id="a"/><sequenceFlow sourceRef="a" targetRef=""/>`)).message).toBe(`line 1: the targetRef "" of the sequenceFlow names no drawn element of the process`);
  });

  test("a reference to an element that the engine does not draw, to a flow or to the process", () => {
    for (const target of ["d", "f", "p", "x", "constructor", "__proto__"]) {
      const source = process(`<task id="a"/><dataObject id="d"/><sequenceFlow id="f" sourceRef="a" targetRef="${target}"/><task><extensionElements><task id="x"/></extensionElements></task>`);
      expect(caught(source).message).toBe(`line 1: the targetRef "${target}" of the sequenceFlow names no drawn element of the process`);
    }
  });

  test("a reference to an element of a second process", () => {
    const source = file(`<process><task id="a"/><sequenceFlow sourceRef="a" targetRef="b"/></process><process><task id="b"/></process>`);
    expect(caught(source).message).toBe(`line 1: the targetRef "b" of the sequenceFlow names no drawn element of the process`);
  });

  test("a long reference is short in the message", () => {
    const id = "r".repeat(300);
    expect(caught(process(`<task id="a"/><sequenceFlow sourceRef="${id}" targetRef="a"/>`)).message).toBe(
      `line 1: the sourceRef "${"r".repeat(40)}..." of the sequenceFlow names no drawn element of the process`,
    );
  });

  test("a boundary event with no attachedToRef, or with a reference that names no drawn element", () => {
    expect(caught(process(`<task id="t"/>\n <boundaryEvent id="b"/>`))).toEqual({ code: "E_INPUT", message: "line 2: the boundaryEvent has no attachedToRef", line: 2, column: 2 });
    expect(caught(process(`<task id="t"/><boundaryEvent id="b" attachedToRef="u"/>`)).message).toBe(`line 1: the attachedToRef "u" of the boundaryEvent names no drawn element of the process`);
  });

  test("an id that two drawn elements share", () => {
    expect(caught(process(`<task id="a"/>\n<startEvent id="a"/>`))).toEqual({ code: "E_INPUT", message: `line 2: the id "a" is on two elements of the process`, line: 2, column: 1 });
    expect(caught(process(`<task id="a"/><subProcess><task id="a"/></subProcess>`)).code).toBe("E_INPUT");
    expect(caught(process(`<subProcess id="s"><subProcess id="s"/></subProcess>`)).code).toBe("E_INPUT");
    expect(caught(process(`<task id="${"i".repeat(300)}"/><task id="${"i".repeat(300)}"/>`)).message).toBe(`line 1: the id "${"i".repeat(40)}..." is on two elements of the process`);
  });

  test("two elements with no id, and an id that an element shares with a flow or an element that is not drawn", () => {
    expect(readBpmn(process(`<task/><task/><task id="a"/><sequenceFlow id="a" sourceRef="a" targetRef="a"/><dataObject id="a"/>`)).nodes.length).toBe(3);
  });
});

// The pools, the lanes and the message flows of the BPMN stage: the model of the mapper, its rejections and the DOT text.
import { describe, expect, test } from "bun:test";
import { bpmnToDot } from "../../src/bpmn/dot.ts";
import { readBpmn, type BpmnFrame } from "../../src/bpmn/model.ts";
import { renderBpmnSvg } from "../../src/bpmn/render.ts";

const MODEL = "http://www.omg.org/spec/BPMN/20100524/MODEL";
const file = (body: string): string => `<definitions xmlns="${MODEL}">${body}</definitions>`;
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

/** The frames of a model as short texts: the key, the kind, the name, the keys of the elements and the frames in it. */
const frames = (list: BpmnFrame[] | undefined): string[] =>
  (list ?? []).map((frame) => `${frame.key}:${frame.kind}:${frame.name}:${frame.nodes.join(",")}${frame.frames.length > 0 ? `[${frames(frame.frames).join(" ")}]` : ""}`);

const TWO = `<collaboration id="c" name="Talk"><participant id="a" name="Shop" processRef="p1"/><participant id="b" name="Bank"/><participant id="d" name="Client" processRef="p2"/><messageFlow id="m" name="Bill" sourceRef="t1" targetRef="t2"/><messageFlow sourceRef="b" targetRef="d"/></collaboration><process id="p2"><task id="t2" name="Pay"/></process><process id="p1"><startEvent id="s"/><task id="t1" name="Sell"/><sequenceFlow sourceRef="s" targetRef="t1"/></process>`;

describe("readBpmn: pools", () => {
  test("each participant is a pool, in the order of the file, with the elements of its process", () => {
    const model = readBpmn(file(TWO));
    expect(model.name).toBe("Talk");
    expect(frames(model.frames)).toEqual(["0:pool:Shop:1,2", "3:pool:Bank:", "4:pool:Client:5"]);
    expect(model.nodes.map((node) => `${node.key}:${node.kind}:${node.name}`)).toEqual(["1:start:", "2:task:Sell", "5:task:Pay"]);
    expect(model.flows).toEqual([{ source: 1, target: 2, name: "" }]);
    expect(model.messages).toEqual([
      { source: 2, target: 5, name: "Bill" },
      { source: 3, target: 4, name: "" },
    ]);
    expect(model.warnings).toEqual([]);
  });

  test("a file with no collaboration has no frames and no messages", () => {
    const model = readBpmn(process(`<task/>`));
    expect("frames" in model).toBe(false);
    expect("messages" in model).toBe(false);
  });

  test("a collaboration with no name gives no title", () => {
    expect(readBpmn(file(`<collaboration><participant processRef="p"/></collaboration><process id="p" name="Inner"><task/></process>`)).name).toBe("");
  });

  test("a process that no participant names is not drawn, with one warning", () => {
    const one = readBpmn(file(`<collaboration><participant processRef="p"/></collaboration><process id="q"><task id="x"/></process><process id="p"><task/></process>`));
    expect(one.nodes.length).toBe(1);
    expect(one.warnings).toEqual(["no participant names 1 process of the file; the engine does not draw it"]);
    const two = readBpmn(file(`<collaboration><participant/></collaboration><process id="q"><task/></process><process><task/></process>`));
    expect(two.nodes.length).toBe(0);
    expect(two.warnings).toEqual(["no participant names 2 processes of the file; the engine does not draw them"]);
  });

  test("a second collaboration gives one warning", () => {
    const model = readBpmn(file(`<collaboration><participant processRef="p"/></collaboration><collaboration><participant name="No"/></collaboration><collaboration/><process id="p"><task/></process>`));
    expect(frames(model.frames)).toEqual(["0:pool::1"]);
    expect(model.warnings).toEqual(["the file holds 3 collaborations; the engine draws the first collaboration only"]);
  });

  test("a collaboration with no participant draws the first process, with one warning", () => {
    const model = readBpmn(file(`<collaboration name="Talk"><messageFlow sourceRef="x" targetRef="y"/></collaboration><process name="First"><task/></process><process><task/></process>`));
    expect(model.name).toBe("First");
    expect("frames" in model).toBe(false);
    expect(model.warnings).toEqual(["the collaboration holds no participant; the engine draws the first process", "the file holds 2 processes; the engine draws the first process only"]);
  });

  test("a collaboration of another namespace is not a collaboration", () => {
    const model = readBpmn(file(`<x:collaboration xmlns:x="urn:x"><x:participant/></x:collaboration><collaboration><x:participant xmlns:x="urn:x"/></collaboration><process><task/></process>`));
    expect("frames" in model).toBe(false);
    expect(model.warnings).toEqual(["the collaboration holds no participant; the engine draws the first process"]);
  });

  test("a messageFlow of another namespace is not a message flow", () => {
    const model = readBpmn(file(`<collaboration><participant id="a" processRef="p"/><participant id="b"/><x:messageFlow xmlns:x="urn:x" sourceRef="a" targetRef="a"/></collaboration><process id="p"><task/></process>`));
    expect(model.messages).toEqual([]);
    expect(model.warnings).toEqual(["line 1: the engine does not draw the element messageFlow (1 in the collaboration)"]);
  });

  test("the process of a pool can be empty", () => {
    const model = readBpmn(file(`<collaboration><participant name="A" processRef="p"/></collaboration><process id="p"><documentation/></process>`));
    expect(frames(model.frames)).toEqual(["0:pool:A:"]);
    expect(model.nodes).toEqual([]);
  });

  test("each kind of other element in the collaboration gives one warning with its count and its first line", () => {
    const model = readBpmn(
      file(`<collaboration><documentation/><extensionElements/><x:documentation xmlns:x="urn:x"/><participant processRef="p"/>\n<textAnnotation/><group/>\n<textAnnotation/><x:participant xmlns:x="urn:x"/></collaboration><process id="p"><task/>\n<dataObject/></process>`),
    );
    expect(model.warnings).toEqual([
      "line 1: the engine does not draw the element documentation (1 in the collaboration)",
      "line 2: the engine does not draw the element textAnnotation (2 in the collaboration)",
      "line 2: the engine does not draw the element group (1 in the collaboration)",
      "line 3: the engine does not draw the element participant (1 in the collaboration)",
      "line 4: the engine does not draw the element dataObject (1 in the process)",
      "the reader ignores documentation (1 in the file)",
      "the reader ignores extensionElements (1 in the file)",
    ]);
  });

  test("the warnings of the kinds are in the order of the file when the process comes first", () => {
    const model = readBpmn(file(`<process id="p"><task/><dataObject/></process>\n<collaboration><participant processRef="p"/><group/></collaboration>`));
    expect(model.warnings).toEqual([
      "line 1: the engine does not draw the element dataObject (1 in the process)",
      "line 2: the engine does not draw the element group (1 in the collaboration)",
    ]);
  });

  test("one kind in the process and in the collaboration gives two warnings", () => {
    const model = readBpmn(file(`<collaboration><participant processRef="p"/><group/></collaboration><process id="p"><task/><group/><group/></process>`));
    expect(model.warnings).toEqual([
      "line 1: the engine does not draw the element group (1 in the collaboration)",
      "line 1: the engine does not draw the element group (2 in the process)",
    ]);
  });
});

describe("readBpmn: pool rejections", () => {
  test("a processRef that names no process", () => {
    expect(caught(file(`<process id="p"><task/></process>\n <collaboration><participant processRef="q"/></collaboration>`))).toEqual({
      code: "E_INPUT",
      message: `line 2: the processRef "q" of the participant names no process of the file`,
      line: 2,
      column: 17,
    });
    expect(caught(file(`<collaboration><participant processRef="t"/></collaboration><process id="p"><task id="t"/></process>`)).code).toBe("E_INPUT");
    expect(caught(file(`<collaboration><participant processRef="x:p"/></collaboration><process id="p"><task/></process>`)).code).toBe("E_INPUT");
  });

  test("two participants that name one process", () => {
    expect(caught(file(`<collaboration><participant processRef="p"/><participant processRef="p"/></collaboration><process id="p"><task/></process>`)).message).toBe(
      `line 1: two participants name the process "p"`,
    );
  });

  test("two participants with one id", () => {
    expect(caught(file(`<collaboration><participant id="a"/><participant id="a"/></collaboration><process id="p"><task/></process>`)).message).toBe(
      `line 1: the id "a" is on two participants`,
    );
    expect(caught(file(`<collaboration><participant/><participant/></collaboration><process id="p"><task/></process>`))).toEqual({});
  });

  test("an id on elements of two pools", () => {
    expect(caught(file(`<collaboration><participant processRef="p"/><participant processRef="q"/></collaboration><process id="p"><task id="t"/></process><process id="q"><task id="t"/></process>`)).message).toBe(
      `line 1: the id "t" is on two elements of the process`,
    );
  });

  test("a sequence flow between two processes", () => {
    const source = file(`<collaboration><participant processRef="p"/><participant processRef="q"/></collaboration><process id="p"><task id="a"/>\n<sequenceFlow sourceRef="a" targetRef="b"/></process><process id="q"><task id="b"/></process>`);
    expect(caught(source)).toEqual({ code: "E_INPUT", message: "line 2: the two ends of the sequenceFlow are in two processes", line: 2, column: 1 });
  });

  test("a sequence flow does not end at a participant", () => {
    const source = file(`<collaboration><participant id="a" processRef="p"/></collaboration><process id="p"><task id="t"/><sequenceFlow sourceRef="t" targetRef="a"/></process>`);
    expect(caught(source).message).toBe(`line 1: the targetRef "a" of the sequenceFlow names no drawn element of the process`);
  });

  test("a message flow with no end, or with an end that names nothing", () => {
    const body = (flow: string): string => file(`<collaboration><participant id="a" processRef="p"/><participant id="b"/>\n${flow}</collaboration><process id="p"><task id="t"/></process><process id="q"><task id="u"/></process>`);
    expect(caught(body(`<messageFlow targetRef="b"/>`))).toEqual({ code: "E_INPUT", message: "line 2: the messageFlow has no sourceRef", line: 2, column: 1 });
    expect(caught(body(`<messageFlow sourceRef="t"/>`)).message).toBe("line 2: the messageFlow has no targetRef");
    expect(caught(body(`<messageFlow sourceRef="t" targetRef="u"/>`)).message).toBe(`line 2: the targetRef "u" of the messageFlow names no drawn element of a pool and no participant`);
    expect(caught(body(`<messageFlow sourceRef="p" targetRef="b"/>`)).message).toBe(`line 2: the sourceRef "p" of the messageFlow names no drawn element of a pool and no participant`);
    expect(caught(body(`<messageFlow sourceRef="t" targetRef="b"/>`))).toEqual({});
  });

  test("a message flow in one pool", () => {
    const body = (flow: string): string => file(`<collaboration><participant id="a" processRef="p"/><participant id="b"/>${flow}</collaboration><process id="p"><task id="t"/><subProcess id="s"><task id="u"/></subProcess></process>`);
    const want = "line 1: the two ends of the messageFlow are in one pool";
    expect(caught(body(`<messageFlow sourceRef="t" targetRef="u"/>`)).message).toBe(want);
    expect(caught(body(`<messageFlow sourceRef="a" targetRef="u"/>`)).message).toBe(want);
    expect(caught(body(`<messageFlow sourceRef="t" targetRef="a"/>`)).message).toBe(want);
    expect(caught(body(`<messageFlow sourceRef="b" targetRef="b"/>`)).message).toBe(want);
    expect(caught(body(`<messageFlow sourceRef="b" targetRef="u"/>`))).toEqual({});
  });
});

describe("readBpmn: lanes", () => {
  test("each lane is a frame with the elements that it names", () => {
    const model = readBpmn(process(`<laneSet><lane id="l1" name="Desk"><flowNodeRef>a</flowNodeRef><flowNodeRef> c\n</flowNodeRef></lane><lane name="Store"><flowNodeRef>b</flowNodeRef></lane></laneSet><task id="a"/><task id="b"/><task id="c"/><task id="d"/>`));
    expect(frames(model.frames)).toEqual(["4:lane:Desk:0,2", "5:lane:Store:1"]);
    expect(model.nodes.length).toBe(4);
    expect(model.warnings).toEqual([]);
  });

  test("the lanes of a pool are frames in the pool, and the pool keeps the other elements", () => {
    const model = readBpmn(file(`<collaboration><participant name="P" processRef="p"/></collaboration><process id="p"><task id="a"/><task id="b"/><laneSet><lane name="L"><flowNodeRef>b</flowNodeRef></lane></laneSet><laneSet><lane name="M"/></laneSet></process>`));
    expect(frames(model.frames)).toEqual(["0:pool:P:1[3:lane:L:2 4:lane:M:]"]);
  });

  test("a child lane set gives frames in the frame of its lane", () => {
    const model = readBpmn(
      process(`<task id="a"/><task id="b"/><task id="c"/><laneSet><lane name="Out"><flowNodeRef>a</flowNodeRef><flowNodeRef>b</flowNodeRef><flowNodeRef>b</flowNodeRef><childLaneSet><lane name="In"><flowNodeRef>a</flowNodeRef><childLaneSet><lane name="Deep"><flowNodeRef>c</flowNodeRef></lane></childLaneSet></lane></childLaneSet><flowNodeRef>c</flowNodeRef></lane></laneSet>`),
    );
    expect(frames(model.frames)).toEqual(["3:lane:Out:1[4:lane:In:0[5:lane:Deep:2]]"]);
  });

  test("an element that two lanes name", () => {
    const source = process(`<task id="a"/><laneSet><lane><flowNodeRef>a</flowNodeRef></lane>\n<lane>\n  <flowNodeRef>a</flowNodeRef></lane></laneSet>`);
    expect(caught(source)).toEqual({ code: "E_INPUT", message: `line 3: two lanes hold the element "a"`, line: 3, column: 3 });
    const cousins = process(`<task id="a"/><laneSet><lane><childLaneSet><lane><flowNodeRef>a</flowNodeRef></lane></childLaneSet></lane><lane><childLaneSet><lane><flowNodeRef>a</flowNodeRef></lane></childLaneSet></lane></laneSet>`);
    expect(caught(cousins).message).toBe(`line 1: two lanes hold the element "a"`);
    const second = process(`<task id="a"/><laneSet><lane><flowNodeRef>a</flowNodeRef></lane></laneSet><laneSet><lane><flowNodeRef>a</flowNodeRef></lane></laneSet>`);
    expect(caught(second).message).toBe(`line 1: two lanes hold the element "a"`);
  });

  test("a flowNodeRef that names no drawn element at the top level of its process", () => {
    const want = (id: string): string => `line 1: the flowNodeRef "${id}" names no drawn element at the top level of its process`;
    expect(caught(process(`<task id="a"/><laneSet><lane><flowNodeRef>x</flowNodeRef></lane></laneSet>`)).message).toBe(want("x"));
    expect(caught(process(`<subProcess id="s"><task id="a"/></subProcess><laneSet><lane><flowNodeRef>a</flowNodeRef></lane></laneSet>`)).message).toBe(want("a"));
    expect(caught(process(`<task id="a"/><dataObject id="d"/><laneSet><lane><flowNodeRef>d</flowNodeRef></lane></laneSet>`)).message).toBe(want("d"));
    expect(caught(process(`<task id="a"/><laneSet><lane><flowNodeRef/></lane></laneSet>`)).message).toBe(want(""));
    expect(caught(process(`<task id="a"/><laneSet><lane><flowNodeRef>${"n".repeat(60)}</flowNodeRef></lane></laneSet>`)).message).toBe(want(`${"n".repeat(40)}...`));
    const other = file(`<collaboration><participant processRef="p"/><participant processRef="q"/></collaboration><process id="p"><task id="a"/></process><process id="q"><task id="b"/><laneSet><lane><flowNodeRef>a</flowNodeRef></lane></laneSet></process>`);
    expect(caught(other).message).toBe(want("a"));
  });

  test("a lane set of a sub-process gives one warning", () => {
    const model = readBpmn(process(`<task id="a"/><subProcess><laneSet><lane><flowNodeRef>zz</flowNodeRef></lane></laneSet><task/><subProcess><laneSet/><task/></subProcess></subProcess>`));
    expect("frames" in model).toBe(false);
    expect(model.warnings).toEqual(["the engine draws no lane of a sub-process"]);
  });

  test("a lane set with no lane gives no frame", () => {
    expect("frames" in readBpmn(process(`<task/><laneSet/><laneSet><x:lane xmlns:x="urn:x"/></laneSet>`))).toBe(false);
  });

  test("the lanes of a process that is not drawn are not read", () => {
    expect(caught(file(`<process><task/></process><process><laneSet><lane><flowNodeRef>zz</flowNodeRef></lane></laneSet></process>`))).toEqual({});
  });
});

const HEAD = ["digraph bpmn {", "  rankdir=LR;", "  compound=true;", "  node [fontsize=11];", "  edge [fontsize=10, arrowsize=0.8];"];

describe("bpmnToDot: frames", () => {
  test("a pool is a cluster, a pool with no element is a box, and a message flow is a dashed arrow", () => {
    expect(bpmnToDot(readBpmn(file(TWO))).split("\n")).toEqual([
      ...HEAD,
      `  label="Talk";`,
      "  labelloc=t;",
      "  subgraph cluster_0 {",
      "    fontsize=12;",
      "    labeljust=l;",
      `    label="Shop";`,
      `    n1 [shape=circle, fixedsize=true, width=0.4, label=""];`,
      `    n2 [shape=box, style=rounded, label="Sell"];`,
      "  }",
      `  n3 [shape=box, width=2, label="Bank"];`,
      "  subgraph cluster_4 {",
      "    fontsize=12;",
      "    labeljust=l;",
      `    label="Client";`,
      `    n5 [shape=box, style=rounded, label="Pay"];`,
      "  }",
      "  n1 -> n2;",
      `  n2 -> n5 [style=dashed, dir=both, arrowhead=empty, arrowtail=odot, constraint=false, label="Bill"];`,
      "  n3 -> n5 [style=dashed, dir=both, arrowhead=empty, arrowtail=odot, constraint=false, lhead=cluster_4];",
      "}",
      "",
    ]);
  });

  test("a lane is a cluster in its pool, and a lane with no element holds one node with no drawing", () => {
    const source = file(`<collaboration><participant id="a" name="P" processRef="p"/><participant id="b" name="B &quot;x&quot;"/><messageFlow sourceRef="a" targetRef="b"/></collaboration><process id="p"><task id="t" name="T"/><task id="u" name="U"/><laneSet><lane name="L &amp; &quot;M&quot;"><flowNodeRef>u</flowNodeRef><childLaneSet><lane name="In"/></childLaneSet></lane></laneSet></process>`);
    expect(bpmnToDot(readBpmn(source)).split("\n").slice(5)).toEqual([
      "  subgraph cluster_0 {",
      "    fontsize=12;",
      "    labeljust=l;",
      `    label="P";`,
      "    subgraph cluster_3 {",
      "      fontsize=11;",
      "      labeljust=l;",
      `      label="L &amp; \\"M\\"";`,
      "      subgraph cluster_4 {",
      "        fontsize=11;",
      "        labeljust=l;",
      `        label="In";`,
      `        n4 [shape=point, style=invis];`,
      "      }",
      `      n2 [shape=box, style=rounded, label="U"];`,
      "    }",
      `    n1 [shape=box, style=rounded, label="T"];`,
      "  }",
      `  n5 [shape=box, width=2, label="B \\"x\\""];`,
      "  n4 -> n5 [style=dashed, dir=both, arrowhead=empty, arrowtail=odot, constraint=false, ltail=cluster_0];",
      "}",
      "",
    ]);
  });

  test("a pool that holds only a lane is a cluster", () => {
    const source = file(`<collaboration><participant name="P" processRef="p"/></collaboration><process id="p"><laneSet><lane name="L"/></laneSet></process>`);
    expect(bpmnToDot(readBpmn(source)).split("\n").slice(5)).toEqual([
      "  subgraph cluster_0 {",
      "    fontsize=12;",
      "    labeljust=l;",
      `    label="P";`,
      "    subgraph cluster_1 {",
      "      fontsize=11;",
      "      labeljust=l;",
      `      label="L";`,
      "      n1 [shape=point, style=invis];",
      "    }",
      "  }",
      "}",
      "",
    ]);
  });

  test("the lanes of a file with no pool are clusters of the drawing, before the elements in no lane", () => {
    const lines = bpmnToDot(readBpmn(process(`<task id="a"/><task id="b"/><laneSet><lane name="L"><flowNodeRef>b</flowNodeRef></lane></laneSet><sequenceFlow sourceRef="a" targetRef="b"/>`))).split("\n");
    expect(lines.slice(5)).toEqual([
      "  subgraph cluster_2 {",
      "    fontsize=11;",
      "    labeljust=l;",
      `    label="L";`,
      `    n1 [shape=box, style=rounded, label=""];`,
      "  }",
      `  n0 [shape=box, style=rounded, label=""];`,
      "  n0 -> n1;",
      "}",
      "",
    ]);
  });

  test("a sub-process in a lane is a cluster in the cluster of the lane", () => {
    const lines = bpmnToDot(readBpmn(process(`<subProcess id="s" name="S"><task id="a"/></subProcess><task id="b"/><laneSet><lane><flowNodeRef>s</flowNodeRef></lane></laneSet><sequenceFlow sourceRef="s" targetRef="b"/>`))).split("\n");
    expect(lines.slice(5)).toEqual([
      "  subgraph cluster_3 {",
      "    fontsize=11;",
      "    labeljust=l;",
      `    label="";`,
      "    subgraph cluster_0 {",
      "      style=rounded;",
      "      fontsize=12;",
      `      label="S";`,
      `      n1 [shape=box, style=rounded, label=""];`,
      "    }",
      "  }",
      `  n2 [shape=box, style=rounded, label=""];`,
      "  n1 -> n2 [ltail=cluster_0];",
      "}",
      "",
    ]);
  });

  test("the graph stage draws pools, lanes and message flows with no warning", async () => {
    const result = await renderBpmnSvg(file(TWO));
    expect(result.warnings).toEqual([]);
    for (const name of ["Talk", "Shop", "Bank", "Client", "Sell", "Pay", "Bill"]) expect(result.svg).toContain(`>${name}</text>`);
    expect(result.svg).toContain("stroke-dasharray");
  });
});

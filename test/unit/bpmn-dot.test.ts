// The DOT writer of the BPMN stage: the shape of each element, the clusters, the edges and the escape of each name.
import { describe, expect, test } from "bun:test";
import { bpmnToDot } from "../../src/bpmn/dot.ts";
import { readBpmn, type BpmnModel } from "../../src/bpmn/model.ts";
import { renderBpmnSvg } from "../../src/bpmn/render.ts";

const process = (body: string, attributes = ""): string =>
  `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"><process${attributes}>${body}</process></definitions>`;
const dot = (body: string, attributes = ""): string[] => bpmnToDot(readBpmn(process(body, attributes))).split("\n");
const HEAD = ["digraph bpmn {", "  rankdir=LR;", "  compound=true;", "  node [fontsize=11];", "  edge [fontsize=10, arrowsize=0.8];"];

describe("bpmnToDot", () => {
  test("a task is a box with round corners and its name", () => {
    expect(dot(`<task name="Check"/>`)).toEqual([...HEAD, `  n0 [shape=box, style=rounded, label="Check"];`, "}", ""]);
  });

  test("the source ends with one line end", () => {
    expect(bpmnToDot(readBpmn(process("<task/>"))).endsWith("];\n}\n")).toBe(true);
  });

  test("the name of the process is the title at the top", () => {
    expect(dot("<task/>", ` name="Order"`).slice(5, 8)).toEqual([`  label="Order";`, "  labelloc=t;", `  n0 [shape=box, style=rounded, label=""];`]);
  });

  test("a call activity has a thick border", () => {
    expect(dot(`<callActivity name="Bill"/>`)[5]).toBe(`  n0 [shape=box, style=rounded, penwidth=3, label="Bill"];`);
  });

  test("the events are circles: thin, thick and double", () => {
    expect(dot(`<startEvent name="Go"/><endEvent name="Stop"/><intermediateCatchEvent name="Wait"/><intermediateThrowEvent/><boundaryEvent attachedToRef="e" name="B"/><endEvent id="e"/><startEvent/>`).slice(5, 12)).toEqual([
      `  n0 [shape=circle, fixedsize=true, width=0.4, label="", xlabel="Go"];`,
      `  n1 [shape=circle, fixedsize=true, width=0.4, penwidth=3, label="", xlabel="Stop"];`,
      `  n2 [shape=doublecircle, fixedsize=true, width=0.34, label="", xlabel="Wait"];`,
      `  n3 [shape=doublecircle, fixedsize=true, width=0.34, label=""];`,
      `  n4 [shape=doublecircle, fixedsize=true, width=0.34, label="", xlabel="B"];`,
      `  n5 [shape=circle, fixedsize=true, width=0.4, penwidth=3, label=""];`,
      `  n6 [shape=circle, fixedsize=true, width=0.4, label=""];`,
    ]);
  });

  test("a gateway is a diamond with its marker, and its name is next to it", () => {
    expect(dot(`<exclusiveGateway name="Ok?"/><parallelGateway/><inclusiveGateway/><eventBasedGateway/><complexGateway/>`).slice(5, 10)).toEqual([
      `  n0 [shape=diamond, fixedsize=true, width=0.6, height=0.6, fontsize=14, label="X", xlabel="Ok?"];`,
      `  n1 [shape=diamond, fixedsize=true, width=0.6, height=0.6, fontsize=14, label="+"];`,
      `  n2 [shape=diamond, fixedsize=true, width=0.6, height=0.6, fontsize=14, label="O"];`,
      `  n3 [shape=diamond, fixedsize=true, width=0.6, height=0.6, fontsize=14, label="E"];`,
      `  n4 [shape=diamond, fixedsize=true, width=0.6, height=0.6, fontsize=14, label="*"];`,
    ]);
  });

  test("a sequence flow is an edge, with its name as the label", () => {
    expect(dot(`<task id="a"/><task id="b"/><sequenceFlow sourceRef="a" targetRef="b"/><sequenceFlow name="back" sourceRef="b" targetRef="a"/>`).slice(7, 9)).toEqual([
      "  n0 -> n1;",
      `  n1 -> n0 [label="back"];`,
    ]);
  });

  test("a sub-process is a cluster, and a sub-process with no element is a box with the marker [+]", () => {
    const lines = dot(
      `<subProcess id="s" name="Outer"><task id="a" name="A"/><subProcess id="i" name="Inner"><task id="b"/></subProcess><subProcess name="Empty"/><subProcess/></subProcess>`,
    );
    expect(lines.slice(5)).toEqual([
      "  subgraph cluster_0 {",
      "    style=rounded;",
      "    fontsize=12;",
      `    label="Outer";`,
      `    n1 [shape=box, style=rounded, label="A"];`,
      "    subgraph cluster_2 {",
      "      style=rounded;",
      "      fontsize=12;",
      `      label="Inner";`,
      `      n3 [shape=box, style=rounded, label=""];`,
      "    }",
      `    n4 [shape=box, style=rounded, label="Empty\\n[+]"];`,
      `    n5 [shape=box, style=rounded, label="[+]"];`,
      "  }",
      "}",
      "",
    ]);
  });

  test("a flow at a cluster ends at the first element of the cluster and names the cluster", () => {
    const lines = dot(
      `<task id="a"/><subProcess id="s"><subProcess id="i"><task id="x"/><task id="y"/></subProcess><task id="z"/></subProcess><subProcess id="e"/>` +
        `<sequenceFlow sourceRef="a" targetRef="s"/><sequenceFlow sourceRef="s" targetRef="a" name="n"/><sequenceFlow sourceRef="i" targetRef="z"/>` +
        `<sequenceFlow sourceRef="s" targetRef="i"/><sequenceFlow sourceRef="e" targetRef="y"/><sequenceFlow sourceRef="z" targetRef="e"/>`,
    );
    expect(lines.slice(-8, -2)).toEqual([
      "  n0 -> n3 [lhead=cluster_1];",
      `  n3 -> n0 [label="n", ltail=cluster_1];`,
      "  n3 -> n5 [ltail=cluster_2];",
      "  n3 -> n3 [ltail=cluster_1, lhead=cluster_2];",
      "  n6 -> n4;",
      "  n5 -> n6;",
    ]);
  });

  test("a boundary event has a dotted line with no arrow from its element, after the flows", () => {
    const lines = dot(`<task id="t"/><boundaryEvent id="b" attachedToRef="t"/><subProcess id="s"><task/></subProcess><boundaryEvent attachedToRef="s"/><sequenceFlow sourceRef="b" targetRef="t"/>`);
    expect(lines.slice(-5, -2)).toEqual(["  n1 -> n0;", "  n0 -> n1 [style=dotted, arrowhead=none];", "  n3 -> n4 [style=dotted, arrowhead=none, ltail=cluster_2];"]);
  });

  test("each name goes through the DOT escape", () => {
    const name = `a"b\\c\\"d\\n`;
    const model: BpmnModel = {
      name,
      nodes: [
        { key: 0, kind: "task", name },
        { key: 1, kind: "start", name },
        { key: 2, kind: "gateway", marker: "X", name },
        { key: 3, kind: "subprocess", name, nodes: [{ key: 4, kind: "call", name }] },
        { key: 5, kind: "subprocess", name, nodes: [] },
      ],
      flows: [{ source: 0, target: 1, name }],
      attachments: [],
      warnings: [],
    };
    const escaped = `a\\"b\\\\c\\\\\\"d\\\\n`;
    const text = bpmnToDot(model);
    expect(text.split(`"${escaped}"`).length - 1).toBe(7);
    expect(text).toContain(`label="${escaped}\\n[+]"`);
    // Without the escaped names, no quote of a name is left in the text.
    expect(text.split(escaped).join("")).not.toMatch(/[a-d]"|\\c/);
  });

  test("a line end in a name is a line end of the label, and a tab is a space", () => {
    expect(dot(`<task name="a&#10;b&#13;&#10;c&#13;d&#9;e"/>`)[5]).toBe(`  n0 [shape=box, style=rounded, label="a\\nb\\nc\\nd e"];`);
  });

  test("a name cannot add an attribute or a statement to the DOT source", async () => {
    const payload = `x", color=red, URL="http://example.invalid/", image="/etc/passwd"]; evil [label="`;
    const value = payload.replace(/"/g, "&quot;");
    const source = process(`<startEvent id="s" name="${value}"/><task id="t" name="${value}"/><sequenceFlow name="${value}" sourceRef="s" targetRef="t"/>`, ` name="${value}"`);
    const result = await renderBpmnSvg(source);
    expect(result.warnings).toEqual([]);
    expect(result.svg).not.toContain("<a");
    expect(result.svg).not.toContain('stroke="red"');
    expect(result.svg.match(/class="node"/g)?.length).toBe(2);
    expect(result.svg.match(/class="edge"/g)?.length).toBe(1);
    expect(result.svg).toContain("x&quot;, color=red, URL=&quot;http://example.invalid/&quot;");
  });

  test("an ampersand of a name is the reference &amp; in the DOT source, so Graphviz reads no entity of the name", async () => {
    expect(dot(`<task name="R&amp;D &amp;lt; &amp;#65; &amp;amp;"/>`)[5]).toBe(`  n0 [shape=box, style=rounded, label="R&amp;D &amp;lt; &amp;#65; &amp;amp;"];`);
    const result = await renderBpmnSvg(process(`<task name="R&amp;D &amp;lt; &amp;#65; &amp;nbsp;"/>`));
    expect(result.svg).toContain(">R&amp;D &amp;lt; &amp;#65; &amp;nbsp;</text>");
    expect(result.warnings).toEqual([]);
  });

  test("a name with characters outside ASCII is text of the SVG", async () => {
    const result = await renderBpmnSvg(process(`<task name="Pr\u00fcfen &#x394;T \u{1F600}"/>`));
    expect(result.svg).toContain(">Pr\u00fcfen \u0394T \u{1F600}</text>");
  });

  test("markup in a name is text in the SVG", async () => {
    const result = await renderBpmnSvg(process(`<task name="&lt;script&gt;alert(1)&lt;/script&gt; &amp;amp; &lt;b&gt;"/>`));
    expect(result.svg).not.toContain("<script");
    expect(result.svg).toContain("&lt;script&gt;alert(1)&lt;/script&gt; &amp;amp; &lt;b&gt;");
    expect(result.warnings).toEqual([]);
  });
});

// The DOT writer of the SCXML stage: the shape of each state, the clusters, the initial dots and the arrows.
import { describe, expect, test } from "bun:test";
import { dotToSvg } from "../../src/graph/dot.ts";
import { scxmlToDot } from "../../src/scxml/dot.ts";
import { readScxml, SCXML_NAMESPACE } from "../../src/scxml/model.ts";
import { renderScxmlSvg } from "../../src/scxml/render.ts";

const chart = (body: string, attributes = ""): string => `<scxml xmlns="${SCXML_NAMESPACE}"${attributes}>\n${body}\n</scxml>`;
/** The DOT text of a chart. A writer that throws gives the text of its error, so the assertion of the test fails. */
const dotOf = (body: string, attributes = ""): string => {
  try {
    return scxmlToDot(readScxml(chart(body, attributes)));
  } catch (error) {
    return `the writer threw: ${String(error)}`;
  }
};
/** The statements of the DOT text after the five lines of the header, with no indent. */
const statements = (dot: string): string[] => dot.split("\n").slice(5, -2).map((line) => line.trim());

const DOT = 'shape=circle, style=filled, fillcolor=black, width=0.25, label=""';

describe("the DOT writer of the SCXML stage", () => {
  test("a flat chart gives the header, the initial dot, one box for each state and one arrow for each transition", () => {
    expect(dotOf(`<state id="a"><transition event="go" target="b"/></state><state id="b"/>`)).toBe(
      [
        "digraph scxml {",
        "  rankdir=TB;",
        "  compound=true;",
        "  node [shape=box, style=rounded, fontsize=11];",
        "  edge [fontsize=10, arrowsize=0.8];",
        `  i [${DOT}];`,
        '  n0 [label="a"];',
        '  n1 [label="b"];',
        "  i -> n0;",
        '  n0 -> n1 [label="go"];',
        "}",
        "",
      ].join("\n"),
    );
  });

  test("the name of the chart is the title, and a chart with no name has no title", () => {
    expect(statements(dotOf(`<state id="a"/>`, ` name="Door &quot;A&quot;"`)).slice(0, 2)).toEqual(['label="Door \\"A\\"";', "labelloc=t;"]);
    expect(dotOf(`<state id="a"/>`)).not.toContain("labelloc");
  });

  test("a final state is a filled double circle with its id next to it", () => {
    expect(statements(dotOf(`<final id="done"/><final/>`))).toEqual([
      `i [${DOT}];`,
      'n0 [shape=doublecircle, style=filled, fillcolor=black, width=0.2, label="", xlabel="done"];',
      'n1 [shape=doublecircle, style=filled, fillcolor=black, width=0.2, label=""];',
      "i -> n0;",
    ]);
  });

  test("a history state is a circle with H, and with H* for the type deep", () => {
    const lines = statements(dotOf(`<state id="a"><history id="h"/><history id="d" type="deep"/></state>`));
    expect(lines).toContain('n1 [shape=circle, style=solid, fixedsize=true, width=0.35, fontsize=10, label="H"];');
    expect(lines).toContain('n2 [shape=circle, style=solid, fixedsize=true, width=0.35, fontsize=10, label="H*"];');
  });

  test("a compound state is a cluster with round corners, its id and its initial dot", () => {
    expect(statements(dotOf(`<state id="a"><state id="b"/><state id="c"/></state>`))).toEqual([
      `i [${DOT}];`,
      "subgraph cluster_0 {",
      "style=rounded;",
      "fontsize=12;",
      'label="a";',
      `i0 [${DOT}];`,
      'a0 [shape=point, style=invis, width=0, label=""];',
      'n1 [label="b"];',
      'n2 [label="c"];',
      "}",
      "i -> a0 [lhead=cluster_0];",
      "i0 -> n1;",
    ]);
  });

  test("the indent of a statement grows with the depth of its cluster", () => {
    const dot = dotOf(`<state id="a"><state id="b"><state id="c"/></state></state>`);
    expect(dot).toContain('\n  subgraph cluster_0 {\n    style=rounded;\n    fontsize=12;\n    label="a";\n');
    expect(dot).toContain('\n    subgraph cluster_1 {\n      style=rounded;\n');
    expect(dot).toContain('\n      n2 [label="c"];\n    }\n  }\n');
  });

  test("a parallel is a cluster with a dashed border and no initial dot", () => {
    expect(statements(dotOf(`<parallel id="p"><state id="r1"/><state id="r2"/></parallel>`))).toEqual([
      `i [${DOT}];`,
      "subgraph cluster_0 {",
      'style="rounded,dashed";',
      "fontsize=12;",
      'label="p";',
      "a0 [shape=point, style=invis, width=0, label=\"\"];",
      'n1 [label="r1"];',
      'n2 [label="r2"];',
      "}",
      "i -> a0 [lhead=cluster_0];",
    ]);
  });

  test("a parallel with no child state is a box with a dashed border", () => {
    expect(statements(dotOf(`<parallel id="p"/>`))[1]).toBe('n0 [style="rounded,dashed", label="p"];');
  });

  test("a state with history children only is a cluster with no initial dot", () => {
    const lines = statements(dotOf(`<state id="a"><history id="h"/></state>`));
    expect(lines).toContain("subgraph cluster_0 {");
    expect(lines.filter((line) => line.startsWith("i0 "))).toEqual([]);
  });

  test("the initial dot has one arrow for each initial state, and an initial compound state gets the arrow at its border", () => {
    const lines = statements(dotOf(`<state id="a" initial="c e"><state id="b"/><state id="c"/><state id="d"><state id="e"/></state></state>`, ` initial="a"`));
    expect(lines.filter((line) => line.includes("->"))).toEqual(["i -> a0 [lhead=cluster_0];", "i0 -> n2;", "i0 -> n4;", "i3 -> n4;"]);
  });

  test("the entry and exit markers are fixed rows below the id, on a box, on a cluster and on a final state", () => {
    const lines = statements(dotOf(`<state id="a"><onentry><script>secret()</script></onentry><onexit/></state><state id="b"><onexit><log expr="secret"/></onexit><state id="c"><onentry/></state></state><final id="f"><onentry/></final><state><onentry/></state>`));
    expect(lines).toContain('n0 [label="a\\nentry / ...\\nexit / ..."];');
    expect(lines).toContain('label="b\\nexit / ...";');
    expect(lines).toContain('n2 [label="c\\nentry / ..."];');
    expect(lines).toContain('n3 [shape=doublecircle, style=filled, fillcolor=black, width=0.2, label="", xlabel="f\\nentry / ..."];');
    expect(lines).toContain('n4 [label="entry / ..."];');
    expect(lines.join("\n")).not.toContain("secret");
  });

  test("the label of a transition is the event, then the condition in square brackets", () => {
    const lines = statements(dotOf(`<state id="a"><transition event="go" cond="x > 1" target="a"/><transition cond="ready" target="a"/><transition event="e1 e2.*" target="a"/><transition target="a"/></state>`));
    expect(lines.slice(2)).toEqual(["i -> n0;", 'n0 -> n0 [label="go [x > 1]"];', 'n0 -> n0 [label="[ready]"];', 'n0 -> n0 [label="e1 e2.*"];', "n0 -> n0;"]);
  });

  test("a transition with two targets has one arrow for each target, with the same label", () => {
    const lines = statements(dotOf(`<state id="a"><transition event="go" target="c b"/></state><state id="b"/><state id="c"/>`));
    expect(lines.slice(-2)).toEqual(['n0 -> n2 [label="go"];', 'n0 -> n1 [label="go"];']);
  });

  test("a transition with no target is a loop at its state", () => {
    const lines = statements(dotOf(`<state id="a"><transition event="tick" cond="n &lt; 3"/></state>`));
    expect(lines.slice(-1)).toEqual(['n0 -> n0 [label="tick [n < 3]"];']);
  });

  test("the default transition of a history state is an arrow from its circle", () => {
    const lines = statements(dotOf(`<state id="a"><history id="h"><transition target="b"/></history><state id="b"/></state>`));
    expect(lines.slice(-1)).toEqual(["n1 -> n2;"]);
  });

  test("an arrow at a compound state uses an invisible anchor in the cluster and stops at the border", () => {
    const lines = statements(dotOf(`<state id="a"><transition event="in" target="c"/></state><state id="c"><state id="d"/><transition event="out" target="a"/><transition event="next" target="p"/></state><parallel id="p"><state id="r"/></parallel>`));
    expect(lines).toContain('a1 [shape=point, style=invis, width=0, label=""];');
    expect(lines).toContain('a3 [shape=point, style=invis, width=0, label=""];');
    expect(lines.filter((line) => line.includes("->"))).toEqual([
      "i -> n0;",
      "i1 -> n2;",
      'n0 -> a1 [label="in", lhead=cluster_1];',
      'a1 -> n0 [label="out", ltail=cluster_1];',
      'a1 -> a3 [label="next", ltail=cluster_1, lhead=cluster_3];',
    ]);
  });

  test("a cluster with no arrow at its border has no anchor", () => {
    expect(dotOf(`<state id="a"><state id="b"/></state>`, ` initial="b"`)).not.toContain("a0 ");
  });

  test("an arrow between a cluster and a state inside it ends at a visible point, with no border clip on that side", () => {
    const lines = statements(dotOf(`<state id="a"><state id="b"><transition event="up" target="a"/></state><transition event="down" target="b"/></state>`));
    expect(lines).toContain('a0 [shape=point, width=0.06, label=""];');
    expect(lines.slice(-2)).toEqual(['n1 -> a0 [label="up"];', 'a0 -> n1 [label="down"];']);
  });

  test("the point of a cluster stays visible when a later arrow of the cluster clips at the border", () => {
    const fromTail = statements(dotOf(`<state id="a"><state id="b"/><transition event="down" target="b"/><transition event="out" target="c"/></state><state id="c"/>`, ` initial="b"`));
    expect(fromTail).toContain('a0 [shape=point, width=0.06, label=""];');
    expect(fromTail.slice(-2)).toEqual(['a0 -> n1 [label="down"];', 'a0 -> n2 [label="out", ltail=cluster_0];']);
    const toHead = statements(dotOf(`<state id="a"><state id="b"><transition event="up" target="a"/></state></state><state id="c"><transition event="in" target="a"/></state>`, ` initial="b"`));
    expect(toHead).toContain('a0 [shape=point, width=0.06, label=""];');
    expect(toHead.slice(-2)).toEqual(['n1 -> a0 [label="up"];', 'n2 -> a0 [label="in", lhead=cluster_0];']);
  });

  test("each initial state of the chart has its arrow from the dot of the chart", () => {
    const lines = statements(dotOf(`<state id="a"/><state id="b"/><state id="c"/>`, ` initial="c a"`));
    expect(lines.slice(-2)).toEqual(["i -> n2;", "i -> n0;"]);
  });

  test("an arrow between a cluster and a cluster inside it clips at the inner border only", () => {
    const lines = statements(dotOf(`<state id="a"><state id="b"><state id="c"/><transition event="up" target="a"/></state><transition event="down" target="b"/></state>`));
    expect(lines).toContain('a0 [shape=point, width=0.06, label=""];');
    expect(lines).toContain('a1 [shape=point, style=invis, width=0, label=""];');
    expect(lines.slice(-2)).toEqual(['a1 -> a0 [label="up", ltail=cluster_1];', 'a0 -> a1 [label="down", lhead=cluster_1];']);
  });

  test("the loop of a compound state is at a visible point inside its cluster", () => {
    const lines = statements(dotOf(`<state id="a"><state id="b"/><transition event="tick"/><transition event="again" target="a"/></state>`));
    expect(lines).toContain('a0 [shape=point, width=0.06, label=""];');
    expect(lines.slice(-2)).toEqual(['a0 -> a0 [label="tick"];', 'a0 -> a0 [label="again"];']);
  });

  test("an arrow from the last state inside a cluster to the next state outside clips nothing, and the range check has no off-by-one", () => {
    const lines = statements(dotOf(`<state id="a"><state id="b"/></state><state id="c"><transition target="a"/></state><state id="d"><state id="e"/><transition target="c"/></state>`));
    expect(lines.slice(-2)).toEqual(["n2 -> a0 [lhead=cluster_0];", "a3 -> n2 [ltail=cluster_3];"]);
    expect(lines).toContain('a0 [shape=point, style=invis, width=0, label=""];');
  });

  test("each text of the file is escaped in its quoted DOT string", () => {
    const dot = dotOf(`<state id='a"];evil[label="x'><transition event='e"\\N' cond='a &amp;amp; b\\' target='a"];evil[label="x'/></state>`, ` name="t&#10;u&#9;v"`);
    expect(dot).toContain('label="t\\nu v";');
    expect(dot).toContain('n0 [label="a\\"];evil[label=\\"x"];');
    expect(dot).toContain('n0 -> n0 [label="e\\"\\\\N [a &amp;amp; b\\\\]"];');
  });
});

describe("the SCXML drawing", () => {
  test("the DOT text of a chart with each construct gives no warning of Graphviz", async () => {
    const body = `<state id="a"><state id="b"><transition event="up" target="a"/></state><history id="h" type="deep"><transition target="b"/></history><transition event="t"/><transition event="p" target="p"/></state><parallel id="p"><state id="r1"><state id="x"/></state><state id="r2"><state id="y"/></state><transition target="f a"/></parallel><final id="f"/>`;
    const result = await dotToSvg(dotOf(body, ` name="All"`));
    expect(result.warnings).toEqual([]);
  });

  test("the SVG holds each id, each label and the history marker", async () => {
    const result = await renderScxmlSvg(chart(`<state id="idle"><transition event="go" cond="x &lt; 2 &amp;&amp; y" target="run"/></state><state id="run"><state id="fast"/><history id="h" type="deep"/></state>`));
    expect(result.warnings).toEqual([]);
    for (const text of [">idle</text>", ">run</text>", ">fast</text>", ">go [x &lt; 2 &amp;&amp; y]</text>", ">H*</text>"]) expect(result.svg).toContain(text);
  });

  test("the regions of a parallel are side by side, and its border is dashed", async () => {
    const result = await renderScxmlSvg(chart(`<parallel id="p"><state id="left"><state id="l1"/><state id="l2"><transition target="l1"/></state></state><state id="right"><state id="r1"/></state></parallel>`));
    /** The smallest and the largest x and y of the border of a cluster. */
    const box = (title: string): { x0: number; x1: number; y0: number; y1: number } => {
      const group = new RegExp(`<title>${title}</title>\\s*<path[^>]* d="([^"]+)"`).exec(result.svg)![1]!;
      const numbers = group.match(/-?\d+(\.\d+)?/g)!.map(Number);
      const xs = numbers.filter((_, index) => index % 2 === 0);
      const ys = numbers.filter((_, index) => index % 2 === 1);
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    };
    const left = box("cluster_1");
    const right = box("cluster_4");
    expect(left.x1 < right.x0 || right.x1 < left.x0).toBe(true);
    expect(left.y0 < right.y1 && right.y0 < left.y1).toBe(true);
    expect(new RegExp(`<title>cluster_0</title>\\s*<path[^>]*stroke-dasharray`).test(result.svg)).toBe(true);
    expect(new RegExp(`<title>cluster_1</title>\\s*<path[^>]*stroke-dasharray`).test(result.svg)).toBe(false);
  });

  test("the text of a script, of an expression and of a condition changes the label only: nothing runs", async () => {
    const withText = (cond: string, script: string): string =>
      chart(`<datamodel><data id="d" expr="${script}"/></datamodel><state id="a"><onentry><script>${script}</script><send event="${script}"/></onentry><invoke src="${script}"><content>${script}</content></invoke><transition event="go" cond="${cond}" target="b"/></state><state id="b"/>`);
    const marker = "globalThis.scxmlRan = true";
    const plain = await renderScxmlSvg(withText("c", "s"));
    const hostile = await renderScxmlSvg(withText(marker, `${marker}; process.exit(7)`));
    expect((globalThis as { scxmlRan?: boolean }).scxmlRan).toBeUndefined();
    expect(hostile.svg).toContain(`>go [${marker}]</text>`);
    expect(hostile.svg).not.toContain("process.exit");
    expect(hostile.svg.split(marker)).toHaveLength(2);
    expect(hostile.warnings).toEqual(plain.warnings);
    expect(hostile.svg.match(/<g id="[a-z]+\d+" class="(node|edge|cluster)"/g)).toEqual(plain.svg.match(/<g id="[a-z]+\d+" class="(node|edge|cluster)"/g));
  });

  test("markup in an id is text of the SVG, not an element", async () => {
    const result = await renderScxmlSvg(chart(`<state id="&lt;script&gt;alert(1)&lt;/script&gt;"/>`));
    expect(result.svg).not.toContain("<script");
    expect(result.svg).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });
});

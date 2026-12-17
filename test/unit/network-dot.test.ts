// The label selection, the options, the limits of a layout engine and the DOT writer of the network stage.
import { describe, expect, test } from "bun:test";
import { lineWidths, networkToDot, weightOf } from "../../src/network/dot.ts";
import { readGexf } from "../../src/network/gexf.ts";
import { readGraphml } from "../../src/network/graphml.ts";
import { edgeLabel, nodeLabel, selectLabel } from "../../src/network/labels.ts";
import { MAX_NETWORK_LABEL } from "../../src/network/model.ts";
import { checkLayoutLimits, LABEL_OPTION_MAX, LAYOUT_LIMITS, NETWORK_LAYOUTS, RANK_DIRECTIONS, readNetworkOptions, type NetworkLayout } from "../../src/network/options.ts";
import { caught, gexf, graphml } from "../support/network-fixture.ts";

const LABEL = `<key id="l" for="node" attr.name="label"/>`;
const NAME = `<key id="n" for="node" attr.name="name"/>`;
const EDGE_KEYS = `<key id="el" for="edge" attr.name="label"/><key id="w" for="edge" attr.name="weight"/>`;

/** The DOT text of a source with the default label, and the warnings of the writer. */
const dotOf = (source: string, layout: NetworkLayout = "dot", option?: string, rankdir?: "TB" | "LR" | "BT" | "RL") => {
  const graph = source.includes("<gexf") ? readGexf(source) : readGraphml(source);
  return networkToDot(graph, { layout, labelAttribute: selectLabel(graph, option), rankdir });
};
/** The statements of a DOT text, without the header lines that each text has. */
const body = (dot: string): string[] =>
  dot
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !/^(node|edge) \[font/.test(line));

describe("the label selection", () => {
  test("without the option: label when declared, else name when declared, else the id", () => {
    expect(selectLabel(readGraphml(graphml(`<node id="a"/>`, NAME + LABEL)))).toBe("label");
    expect(selectLabel(readGraphml(graphml(`<node id="a"/>`, NAME)))).toBe("name");
    expect(selectLabel(readGraphml(graphml(`<node id="a"/>`, `<key id="c" for="node" attr.name="color"/>`)))).toBeUndefined();
    expect(selectLabel(readGraphml(graphml(`<node id="a"/>`, `<key id="l" for="edge" attr.name="label"/>`)))).toBeUndefined();
    expect(selectLabel(readGexf(gexf(`<node id="a"/>`)))).toBe("label");
  });

  test("the option names a declared node attribute", () => {
    const graph = readGraphml(graphml(`<node id="a"/>`, NAME + LABEL + `<key id="c" for="node" attr.name="color"/>`));
    expect(selectLabel(graph, "color")).toBe("color");
    expect(selectLabel(graph, "name")).toBe("name");
  });

  test("the option id selects the id, when the file declares no attribute with that name", () => {
    expect(selectLabel(readGraphml(graphml(`<node id="a"/>`, LABEL)), "id")).toBeUndefined();
    expect(selectLabel(readGraphml(graphml(`<node id="a"/>`, LABEL + `<key id="i" for="node" attr.name="id"/>`)), "id")).toBe("id");
  });

  test("a name that the file does not declare rejects with E_INPUT and the declared names", () => {
    const error = caught(() => selectLabel(readGraphml(graphml(`<node id="a"/>`, NAME + LABEL)), "title"));
    expect(error).toEqual({ code: "E_INPUT", message: 'the option label names no node attribute of the file: "title"; the file declares "name", "label"', line: undefined, column: undefined });
    expect(caught(() => selectLabel(readGraphml(graphml(`<node id="a"/>`)), "x")).message).toBe('the option label names no node attribute of the file: "x"; the file declares no node attribute');
    const many = Array.from({ length: 9 }, (_, i) => `<key id="k${i}" for="node"/>`).join("");
    expect(caught(() => selectLabel(readGraphml(graphml(`<node id="a"/>`, many)), "x")).message).toBe(
      'the option label names no node attribute of the file: "x"; the file declares "k0", "k1", "k2", "k3", "k4", "k5", "k6", "k7" and more',
    );
    const eight = Array.from({ length: 8 }, (_, i) => `<key id="k${i}" for="node"/>`).join("");
    expect(caught(() => selectLabel(readGraphml(graphml(`<node id="a"/>`, eight)), "x")).message).toEndWith('"k7"');
    expect(caught(() => selectLabel(readGraphml(graphml(`<node id="a"/>`)), "o".repeat(50))).message).toContain(`"${"o".repeat(40)}..."`);
    const long = `<key id="k" for="node" attr.name="${"d".repeat(50)}"/>`;
    expect(caught(() => selectLabel(readGraphml(graphml(`<node id="a"/>`, long)), "x")).message).toEndWith(`the file declares "${"d".repeat(40)}..."`);
  });

  test("the label of a node is the value of the attribute, and absent for no value or an empty value", () => {
    const graph = readGexf(gexf(`<node id="a" label="A"/><node id="b" label=""/><node id="c"/>`));
    expect(graph.nodes.map((node) => nodeLabel(node, "label"))).toEqual(["A", undefined, undefined]);
    expect(nodeLabel(graph.nodes[0]!, undefined)).toBeUndefined();
    expect(nodeLabel(graph.nodes[0]!, "other")).toBeUndefined();
  });

  test("the label of an edge is its attribute label", () => {
    const graph = readGexf(gexf(`<node id="a"/>`, `<edge source="a" target="a" label="x" weight="1"/><edge source="a" target="a" label=""/><edge source="a" target="a" weight="2"/>`));
    expect(graph.edges.map(edgeLabel)).toEqual(["x", undefined, undefined]);
  });

  test("a label of 256 characters is permitted, and one of 257 rejects with E_LIMIT and the line", () => {
    expect(MAX_NETWORK_LABEL).toBe(256);
    const node = (length: number): string => gexf(`<node id="a"/>\n<node id="b"><nodes>\n<node id="c" label="${"x".repeat(length)}"/></nodes></node>`);
    expect(selectLabel(readGexf(node(256)))).toBe("label");
    expect(caught(() => selectLabel(readGexf(node(257))))).toEqual({ code: "E_LIMIT", message: "line 3: the label of the node is longer than 256 characters", line: 3, column: undefined });
    const id = (length: number): string => graphml(`<node id="a"/>\n<node id="${"i".repeat(length)}"/>`);
    expect(selectLabel(readGraphml(id(256)))).toBeUndefined();
    expect(caught(() => selectLabel(readGraphml(id(257))))).toMatchObject({ code: "E_LIMIT", line: 2 });
    const edge = (length: number): string => gexf(`<node id="a"/>`, `<edge source="a" target="a"/>\n<edge source="a" target="a" label="${"x".repeat(length)}"/>`);
    expect(selectLabel(readGexf(edge(256)))).toBe("label");
    expect(caught(() => selectLabel(readGexf(edge(257))))).toEqual({ code: "E_LIMIT", message: "line 2: the label of the edge is longer than 256 characters", line: 2, column: undefined });
  });

  test("the limit applies to the text that the node shows: a long value of another attribute is permitted", () => {
    const source = graphml(`<node id="a"><data key="n">${"x".repeat(300)}</data><data key="l">short</data></node>`, NAME + LABEL);
    expect(selectLabel(readGraphml(source))).toBe("label");
    expect(caught(() => selectLabel(readGraphml(source), "name")).code).toBe("E_LIMIT");
    expect(selectLabel(readGraphml(source), "id")).toBeUndefined();
  });
});

describe("the options of the network stage", () => {
  test("the layouts are the five engines that draw a network, and dot is the default", () => {
    expect([...NETWORK_LAYOUTS]).toEqual(["dot", "neato", "fdp", "circo", "twopi"]);
    expect([...RANK_DIRECTIONS]).toEqual(["TB", "LR", "BT", "RL"]);
    expect(readNetworkOptions({})).toEqual({ layout: "dot" });
    expect(readNetworkOptions({ layout: undefined, label: undefined, rankdir: undefined })).toEqual({ layout: "dot" });
  });

  test("each option is read", () => {
    expect(readNetworkOptions({ layout: "neato", label: "name" })).toEqual({ layout: "neato", label: "name" });
    expect(readNetworkOptions({ rankdir: "LR" })).toEqual({ layout: "dot", rankdir: "LR" });
    expect(readNetworkOptions({ layout: "dot", rankdir: "BT" })).toEqual({ layout: "dot", rankdir: "BT" });
    for (const layout of NETWORK_LAYOUTS) expect(readNetworkOptions({ layout }).layout).toBe(layout);
  });

  test("a bad value and an unknown name reject with E_INPUT", () => {
    expect(caught(() => readNetworkOptions({ layout: "sfdp" }))).toMatchObject({ code: "E_INPUT", message: "option layout must be one of dot, neato, fdp, circo, twopi" });
    expect(caught(() => readNetworkOptions({ rankdir: "UP" }))).toMatchObject({ code: "E_INPUT", message: "option rankdir must be one of TB, LR, BT, RL" });
    expect(caught(() => readNetworkOptions({ label: "" }))).toMatchObject({ code: "E_INPUT", message: "option label must be a string of 1 to 256 characters" });
    expect(caught(() => readNetworkOptions({ label: 5 })).code).toBe("E_INPUT");
    expect(caught(() => readNetworkOptions({ label: "x".repeat(LABEL_OPTION_MAX + 1) })).code).toBe("E_INPUT");
    expect(readNetworkOptions({ label: "x".repeat(LABEL_OPTION_MAX) }).label).toHaveLength(256);
    expect(caught(() => readNetworkOptions({ scale: 2 }))).toMatchObject({ code: "E_INPUT", message: "this output takes no option scale" });
  });

  test("rankdir is permitted only with the layout dot", () => {
    for (const layout of NETWORK_LAYOUTS.filter((one) => one !== "dot")) {
      expect(caught(() => readNetworkOptions({ layout, rankdir: "LR" }))).toMatchObject({ code: "E_INPUT", message: "the option rankdir is only for the layout dot" });
      expect(caught(() => readNetworkOptions({ rankdir: "LR", layout })).code).toBe("E_INPUT");
    }
  });

  test("the json output takes the option label only", () => {
    expect(readNetworkOptions({ label: "name" }, false)).toEqual({ layout: "dot", label: "name" });
    expect(caught(() => readNetworkOptions({ layout: "dot" }, false))).toMatchObject({ code: "E_INPUT", message: "this output takes no option layout" });
    expect(caught(() => readNetworkOptions({ rankdir: "LR" }, false))).toMatchObject({ code: "E_INPUT", message: "this output takes no option rankdir" });
  });
});

describe("the limits of each layout engine", () => {
  test("the table is the one of the design file", () => {
    expect(LAYOUT_LIMITS).toEqual({
      dot: { nodes: 300, edges: 400 },
      neato: { nodes: 1000, edges: 2000 },
      fdp: { nodes: 250, edges: 1000 },
      circo: { nodes: 150, edges: 300 },
      twopi: { nodes: 2000, edges: 5000 },
    });
  });

  test("a graph at the limits is permitted, and one node or one edge more rejects with E_LIMIT", () => {
    for (const layout of NETWORK_LAYOUTS) {
      const { nodes, edges } = LAYOUT_LIMITS[layout];
      expect(() => checkLayoutLimits(nodes, edges, layout)).not.toThrow();
      expect(() => checkLayoutLimits(0, 0, layout)).not.toThrow();
      expect(caught(() => checkLayoutLimits(nodes + 1, edges, layout)).code).toBe("E_LIMIT");
      expect(caught(() => checkLayoutLimits(nodes, edges + 1, layout)).code).toBe("E_LIMIT");
      expect(caught(() => checkLayoutLimits(nodes + 1, 0, layout)).code).toBe("E_LIMIT");
      expect(caught(() => checkLayoutLimits(0, edges + 1, layout)).code).toBe("E_LIMIT");
    }
  });

  test("the message names the sizes, the limits and the layouts that take the graph", () => {
    expect(caught(() => checkLayoutLimits(301, 10, "dot"))).toEqual({
      code: "E_LIMIT",
      message: "the graph has 301 nodes and 10 edges; the layout dot takes 300 nodes and 400 edges; the layouts that take this graph: neato, twopi",
      line: undefined,
      column: undefined,
    });
    expect(caught(() => checkLayoutLimits(10, 401, "dot")).message).toEndWith("the layouts that take this graph: neato, fdp, twopi");
    expect(caught(() => checkLayoutLimits(151, 300, "circo")).message).toEndWith("the layouts that take this graph: dot, neato, fdp, twopi");
    expect(caught(() => checkLayoutLimits(150, 301, "circo")).message).toEndWith("the layouts that take this graph: dot, neato, fdp, twopi");
    expect(caught(() => checkLayoutLimits(300, 301, "circo")).message).toEndWith("the layouts that take this graph: dot, neato, twopi");
    expect(caught(() => checkLayoutLimits(151, 400, "circo")).message).toEndWith("the layouts that take this graph: dot, neato, fdp, twopi");
    expect(caught(() => checkLayoutLimits(151, 401, "circo")).message).toEndWith("the layouts that take this graph: neato, fdp, twopi");
    expect(caught(() => checkLayoutLimits(1000, 2001, "neato")).message).toEndWith("the layouts that take this graph: twopi");
    expect(caught(() => checkLayoutLimits(2001, 1, "twopi")).message).toBe("the graph has 2001 nodes and 1 edges; the layout twopi takes 2000 nodes and 5000 edges; no layout takes a graph of this size");
    expect(caught(() => checkLayoutLimits(1, 5001, "twopi")).message).toEndWith("no layout takes a graph of this size");
  });
});

describe("the weight of an edge", () => {
  test("a finite decimal number is a weight", () => {
    expect(["1", "2.5", "-3", "+4", ".5", "5.", "1e3", "1E-2", "0", "-0.0", "1.5e+2"].map(weightOf)).toEqual([1, 2.5, -3, 4, 0.5, 5, 1000, 0.01, 0, -0, 150]);
  });

  test("each other text is not a weight", () => {
    for (const text of ["", " ", "1 ", " 1", "heavy", "0x10", "1,5", "Infinity", "-Infinity", "NaN", "1e999", "1e", "e1", ".", "+", "1.2.3", "1e1.5", "--1", "1_000", "0b1", "１"]) {
      expect([text, weightOf(text)]).toEqual([text, undefined]);
    }
  });

  test("the width goes from 1 for the smallest weight to 4 for the largest weight, in a straight line", () => {
    expect(lineWidths([1, 2, 3, 4])).toEqual([1, 2, 3, 4]);
    expect(lineWidths([10, 40, 25])).toEqual([1, 4, 2.5]);
    expect(lineWidths([-2, 0, 2, 1])).toEqual([1, 2.5, 4, 3.25]);
    expect(lineWidths([0, 3, 1])).toEqual([1, 4, 2]);
    expect(lineWidths([3, 0, 1, 2])).toEqual([4, 1, 2, 3]);
  });

  test("a width has two decimal places", () => {
    expect(lineWidths([0, 1, 3])).toEqual([1, 2, 4]);
    expect(lineWidths([0, 1, 7])).toEqual([1, 1.43, 4]);
    expect(lineWidths([0, 2, 7])).toEqual([1, 1.86, 4]);
  });

  test("an absent weight has no width, and takes no part in the range", () => {
    expect(lineWidths([undefined, 1, 3, undefined, 2])).toEqual([undefined, 1, 4, undefined, 2.5]);
  });

  test("when each weight is the same, or no edge has a weight, no edge has a width", () => {
    expect(lineWidths([2, 2, 2])).toEqual([undefined, undefined, undefined]);
    expect(lineWidths([5])).toEqual([undefined]);
    expect(lineWidths([undefined, undefined])).toEqual([undefined, undefined]);
    expect(lineWidths([])).toEqual([]);
    expect(lineWidths([undefined, 7])).toEqual([undefined, undefined]);
  });

  test("the range of the largest numbers stays finite, and a range below the smallest number gives no width", () => {
    expect(lineWidths([-1.7e308, 1.7e308, 0])).toEqual([1, 4, 2.5]);
    expect(lineWidths([0, 5e-324])).toEqual([undefined, undefined]);
    expect(lineWidths([1e-300, 2e-300, 3e-300])).toEqual([1, 2.5, 4]);
  });
});

describe("the DOT writer: the graph and the nodes", () => {
  test("a directed graph is a digraph with one statement for each node and each edge", () => {
    const { dot, warnings } = dotOf(graphml(`<node id="a"/><node id="b"/><edge source="a" target="b"/>`));
    expect(dot).toBe('digraph network {\n  compound=true;\n  node [fontsize=11];\n  edge [fontsize=10, arrowsize=0.8];\n  n0 [label="a"];\n  n1 [label="b"];\n  n0 -> n1;\n}\n');
    expect(warnings).toEqual([]);
  });

  test("a graph with no directed edge is a graph", () => {
    const { dot } = dotOf(gexf(`<node id="a" label="A"/><node id="b"/>`, `<edge source="a" target="b"/>`));
    expect(body(dot)).toEqual(["graph network {", "compound=true;", 'n0 [label="A"];', 'n1 [label="b"];', "n0 -- n1;", "}"]);
  });

  test("one edge with a direction makes a digraph, and each edge with no direction has no arrow", () => {
    const { dot } = dotOf(gexf(`<node id="a"/>`, `<edge source="a" target="a"/><edge source="a" target="a" type="directed"/><edge source="a" target="a" type="mutual"/>`));
    expect(body(dot).slice(3)).toEqual(["n0 -> n0 [dir=none];", "n0 -> n0;", "n0 -> n0 [dir=both];", "}"]);
    expect(dot.startsWith("digraph network {")).toBe(true);
    const mutual = dotOf(gexf(`<node id="a"/>`, `<edge source="a" target="a" type="mutual"/><edge source="a" target="a"/>`)).dot;
    expect(body(mutual).slice(3)).toEqual(["n0 -> n0 [dir=both];", "n0 -> n0 [dir=none];", "}"]);
  });

  test("a graph with no edge takes the default direction of the file", () => {
    expect(dotOf(graphml(`<node id="a"/>`)).dot.startsWith("digraph network {")).toBe(true);
    expect(dotOf(gexf(`<node id="a"/>`)).dot.startsWith("graph network {")).toBe(true);
    expect(dotOf(gexf(`<node id="a"/>`, "", "", ` defaultedgetype="mutual"`)).dot.startsWith("digraph network {")).toBe(true);
    expect(dotOf(graphml(`<node id="a"/><edge source="a" target="a" directed="false"/>`)).dot.startsWith("graph network {")).toBe(true);
  });

  test("a file with no node gives a graph with no statement", () => {
    expect(body(dotOf(graphml("")).dot)).toEqual(["digraph network {", "compound=true;", "}"]);
  });

  test("each node shows the selected attribute, else its id", () => {
    const source = graphml(`<node id="a"><data key="l">Pump</data><data key="n">P-1</data></node><node id="b"><data key="n">T-2</data></node><node id="c"><data key="l"></data></node>`, LABEL + NAME);
    expect(body(dotOf(source).dot).slice(2, 5)).toEqual(['n0 [label="Pump"];', 'n1 [label="b"];', 'n2 [label="c"];']);
    expect(body(dotOf(source, "dot", "name").dot).slice(2, 5)).toEqual(['n0 [label="P-1"];', 'n1 [label="T-2"];', 'n2 [label="c"];']);
    expect(body(dotOf(source, "dot", "id").dot).slice(2, 5)).toEqual(['n0 [label="a"];', 'n1 [label="b"];', 'n2 [label="c"];']);
  });

  test("a label goes into a quoted string: no label ends its string or adds an attribute", () => {
    const hostile = `"]; evil [shape=box]; x [label="`;
    const source = gexf(`<node id="a" label="${hostile.replace(/"/g, "&quot;")}"/><node id="b" label="back\\slash \\N &amp; &lt;b&gt; {x|y}"/><node id="c" label="one&#10;two&#13;&#10;three&#13;four&#9;tab"/>`);
    expect(body(dotOf(source).dot).slice(2, 5)).toEqual([
      'n0 [label="\\"]; evil [shape=box]; x [label=\\""];',
      'n1 [label="back\\\\slash \\\\N &amp; <b> {x|y}"];',
      'n2 [label="one\\ntwo\\nthree\\nfour tab"];',
    ]);
  });

  test("the id of a file is never a DOT identifier", () => {
    const { dot } = dotOf(graphml(`<node id="subgraph"/><node id="n0 -> n1"/><edge source="n0 -> n1" target="subgraph"/>`));
    expect(body(dot).slice(2)).toEqual(['n0 [label="subgraph"];', 'n1 [label="n0 -> n1"];', "n1 -> n0;", "}"]);
  });
});

describe("the DOT writer: the edges", () => {
  test("an edge has its label, and an empty label is no label", () => {
    const { dot } = dotOf(graphml(`<node id="a"/><edge source="a" target="a"><data key="el">likes "x"</data></edge><edge source="a" target="a"><data key="el"> </data></edge>`, EDGE_KEYS));
    expect(body(dot).slice(3)).toEqual(['n0 -> n0 [label="likes \\"x\\""];', "n0 -> n0;", "}"]);
  });

  test("the weight sets the line width, and the attributes have a fixed order", () => {
    const { dot, warnings } = dotOf(gexf(`<node id="a"/>`, `<edge source="a" target="a" weight="1" label="low"/><edge source="a" target="a" weight="5" type="mutual"/><edge source="a" target="a" weight="3" type="directed"/><edge source="a" target="a"/>`));
    expect(body(dot).slice(3)).toEqual(['n0 -> n0 [label="low", penwidth=1, dir=none];', "n0 -> n0 [penwidth=4, dir=both];", "n0 -> n0 [penwidth=2.5];", "n0 -> n0 [dir=none];", "}"]);
    expect(warnings).toEqual([]);
  });

  test("when each weight is the same, no edge has a width", () => {
    const { dot } = dotOf(gexf(`<node id="a"/>`, `<edge source="a" target="a" weight="1.0"/><edge source="a" target="a" weight="1"/>`));
    expect(body(dot).slice(3)).toEqual(["n0 -- n0;", "n0 -- n0;", "}"]);
  });

  test("a weight that is not a number has no width, and gives one warning with the count and the first line", () => {
    const { dot, warnings } = dotOf(gexf(`<node id="a"/>`, `<edge source="a" target="a" weight="1"/>\n<edge source="a" target="a" weight="heavy"/>\n<edge source="a" target="a" weight=""/>\n<edge source="a" target="a" weight="2"/>`));
    expect(body(dot).slice(3)).toEqual(["n0 -- n0 [penwidth=1];", "n0 -- n0;", "n0 -- n0;", "n0 -- n0 [penwidth=4];", "}"]);
    expect(warnings).toEqual(["line 2: the weight of an edge is not a finite decimal number (2 in the file); the line has the width 1"]);
    const one = dotOf(gexf(`<node id="a"/>`, `<edge source="a" target="a" weight="1"/>\n\n<edge source="a" target="a" weight="1e999"/>`));
    expect(one.warnings).toEqual(["line 3: the weight of an edge is not a finite decimal number (1 in the file); the line has the width 1"]);
  });
});

describe("the DOT writer: nested graphs and layouts", () => {
  const NESTED = graphml(
    `<node id="top"/><node id="g"><data key="l">Group</data><graph><node id="a"/><node id="h"><graph><node id="b"/><node id="c"/></graph></node></graph></node><node id="e"><graph/></node>` +
      `<edge source="top" target="g"/><edge source="g" target="top"/><edge source="h" target="a"/><edge source="b" target="c"/><edge source="g" target="h"/><edge source="e" target="g"/>`,
    LABEL,
  );

  test("dot: a node with a nested graph is a cluster, and an edge to it stops at the border of the cluster", () => {
    const { dot, warnings } = dotOf(NESTED);
    expect(dot.split("\n").slice(4)).toEqual([
      '  n0 [label="top"];',
      "  subgraph cluster_1 {",
      "    fontsize=12;",
      '    label="Group";',
      '    n2 [label="a"];',
      "    subgraph cluster_3 {",
      "      fontsize=12;",
      '      label="h";',
      '      n4 [label="b"];',
      '      n5 [label="c"];',
      "    }",
      "  }",
      '  n6 [label="e"];',
      "  n0 -> n2 [lhead=cluster_1];",
      "  n2 -> n0 [ltail=cluster_1];",
      "  n4 -> n2 [ltail=cluster_3];",
      "  n4 -> n5;",
      "  n2 -> n4 [ltail=cluster_1, lhead=cluster_3];",
      "  n6 -> n2 [lhead=cluster_1];",
      "}",
      "",
    ]);
    expect(warnings).toEqual([]);
  });

  test("a cluster whose first node is a cluster ends its edges at the first node of the inner cluster", () => {
    const { dot } = dotOf(graphml(`<node id="g"><graph><node id="h"><graph><node id="x"/><node id="y"/></graph></node><node id="z"/></graph></node><edge source="g" target="z"/><edge source="z" target="h"/>`));
    expect(body(dot).slice(-3)).toEqual(["n2 -> n4 [ltail=cluster_0];", "n4 -> n2 [lhead=cluster_1];", "}"]);
  });

  test("fdp: the clusters are drawn, and no edge names a cluster", () => {
    const { dot, warnings } = dotOf(NESTED, "fdp");
    expect(dot).toContain("subgraph cluster_1 {");
    expect(dot).toContain("subgraph cluster_3 {");
    expect(dot).not.toContain("lhead");
    expect(dot).not.toContain("ltail");
    expect(dot).not.toContain("compound");
    expect(body(dot).slice(-7, -1)).toEqual(["n0 -> n2;", "n2 -> n0;", "n4 -> n2;", "n4 -> n5;", "n2 -> n4;", "n6 -> n2;"]);
    expect(warnings).toEqual([]);
  });

  test("neato, circo and twopi: the DOT text holds no cluster, and the writer gives one warning", () => {
    for (const layout of ["neato", "circo", "twopi"] as const) {
      const { dot, warnings } = dotOf(NESTED, layout);
      expect(dot).not.toContain("subgraph");
      expect(dot).not.toContain("lhead");
      expect(dot).not.toContain("compound");
      expect(body(dot).filter((line) => line.includes("[label="))).toEqual(['n0 [label="top"];', 'n2 [label="a"];', 'n4 [label="b"];', 'n5 [label="c"];', 'n6 [label="e"];']);
      expect(body(dot).slice(-7, -1)).toEqual(["n0 -> n2;", "n2 -> n0;", "n4 -> n2;", "n4 -> n5;", "n2 -> n4;", "n6 -> n2;"]);
      expect(warnings).toEqual([`the layout ${layout} draws no cluster; 2 nested graphs have no border`]);
    }
    const flat = dotOf(graphml(`<node id="g"><graph><node id="a"/><node id="h"><graph><node id="b"/></graph></node></graph></node><edge source="g" target="h"/>`), "circo");
    expect(flat.dot).toBe('digraph network {\n  node [fontsize=11];\n  edge [fontsize=10, arrowsize=0.8];\n  n1 [label="a"];\n  n3 [label="b"];\n  n1 -> n3;\n}\n');
    const one = dotOf(graphml(`<node id="g"><graph><node id="a"/></graph></node>`), "neato");
    expect(one.warnings).toEqual(["the layout neato draws no cluster; 1 nested graph has no border"]);
    expect(dotOf(graphml(`<node id="g"><graph/></node>`), "neato").warnings).toEqual([]);
  });

  test("each engine has its overlap attribute, and only dot has compound", () => {
    const head = (layout: NetworkLayout): string[] => body(dotOf(graphml(`<node id="a"/>`), layout).dot).slice(1, -2);
    expect(head("dot")).toEqual(["compound=true;"]);
    expect(head("neato")).toEqual(["overlap=scale;"]);
    expect(head("twopi")).toEqual(["overlap=scale;"]);
    expect(head("fdp")).toEqual(['overlap="9:scale";']);
    expect(head("circo")).toEqual([]);
  });

  test("rankdir goes into the DOT text", () => {
    for (const rankdir of RANK_DIRECTIONS) {
      expect(body(dotOf(graphml(`<node id="a"/>`), "dot", undefined, rankdir).dot).slice(1, 3)).toEqual(["compound=true;", `rankdir=${rankdir};`]);
    }
    expect(dotOf(graphml(`<node id="a"/>`)).dot).not.toContain("rankdir");
  });
});

// The GraphML reader: the elements that it reads from the XML tree, its rejections, its limits and its warnings.
import { describe, expect, test } from "bun:test";
import { GRAPHML_NAMESPACE, readGraphml } from "../../src/network/graphml.ts";
import { MAX_NETWORK_ATTRIBUTES, MAX_NETWORK_EDGES, MAX_NETWORK_NODES } from "../../src/network/model.ts";
import { caught, edges, GRAPHML, graphml, graphmlFile, shape } from "../support/network-fixture.ts";

const KEYS = `<key id="d0" for="node" attr.name="label"/><key id="d1" for="edge" attr.name="weight"/>`;

describe("the GraphML reader: the root and the graph", () => {
  test("the namespace is the one of the GraphML standard", () => {
    expect(GRAPHML_NAMESPACE).toBe("http://graphml.graphdrawing.org/xmlns");
  });

  test("each prefix style reads the same", () => {
    const plain = readGraphml(graphml(`<node id="a"/><node id="b"/><edge source="a" target="b"/>`));
    const prefixed = readGraphml(`<g:graphml xmlns:g="${GRAPHML}"><g:graph edgedefault="directed"><g:node id="a"/><g:node id="b"/><g:edge source="a" target="b"/></g:graph></g:graphml>`);
    expect(prefixed).toEqual(plain);
    expect(plain).toMatchObject({ format: "graphml", direction: "directed", nodeCount: 2, nodeAttributes: [], edgeAttributes: [], warnings: [] });
    expect(shape(plain.nodes)).toBe("0:a 1:b");
    expect(edges(plain)).toEqual(["0>1 directed"]);
  });

  test("a root that is not graphml in the namespace rejects at the root", () => {
    for (const source of [`<graph xmlns="${GRAPHML}" edgedefault="directed"/>`, `<graphml xmlns="http://example.com/x"><graph edgedefault="directed"/></graphml>`, `<graphml><graph edgedefault="directed"/></graphml>`]) {
      const error = caught(() => readGraphml(source));
      expect([error.code, error.line, error.column]).toEqual(["E_INPUT", 1, 1]);
      expect(error.message).toBe(`line 1: the root element must be graphml in the namespace ${GRAPHML}`);
    }
  });

  test("a file with no graph rejects, and a graph of another namespace is not a graph", () => {
    expect(caught(() => readGraphml(graphmlFile(""))).message).toBe("line 1: the file holds no graph");
    const error = caught(() => readGraphml(`\n ${graphmlFile(`\n<x:graph xmlns:x="http://example.com/x" edgedefault="directed"/>`)}`));
    expect(error).toEqual({ code: "E_INPUT", message: "line 2: the file holds no graph", line: 2, column: 2 });
  });

  test("the engine reads the first graph, and each other graph gives one warning", () => {
    const model = readGraphml(graphmlFile(`<graph edgedefault="undirected"><node id="a"/></graph><graph edgedefault="directed"><node id="a"/><node id="z"/></graph><graph edgedefault="directed"/>`));
    expect(shape(model.nodes)).toBe("0:a");
    expect(model.direction).toBe("undirected");
    expect(model.warnings).toEqual(["the file holds 3 graphs; the engine draws the first graph only"]);
    const two = readGraphml(graphmlFile(`<graph edgedefault="directed"><node id="a"/></graph><graph edgedefault="directed"/>`));
    expect(two.warnings).toEqual(["the file holds 2 graphs; the engine draws the first graph only"]);
    expect(readGraphml(graphml(`<node id="a"/>`)).warnings).toEqual([]);
  });

  test("edgedefault is directed or undirected, and the top graph must have it", () => {
    expect(readGraphml(graphmlFile(`<graph edgedefault="undirected"><node id="a"/><edge source="a" target="a"/></graph>`)).edges[0]!.direction).toBe("undirected");
    expect(caught(() => readGraphml(graphmlFile(`\n <graph><node id="a"/></graph>`)))).toEqual({ code: "E_INPUT", message: "line 2: the graph has no edgedefault", line: 2, column: 2 });
    const error = caught(() => readGraphml(graphmlFile(`<graph edgedefault="mutual"/>`)));
    expect(error.message).toBe('line 1: the edgedefault "mutual" of the graph must be directed or undirected');
  });

  test("a warning of the XML reader stays in the model", () => {
    const model = readGraphml(`<?xml version="1.0" encoding="latin1"?>${graphml(`<node id="a"/>`)}`);
    expect(model.warnings).toHaveLength(1);
    expect(model.warnings[0]).toContain("latin1");
  });
});

describe("the GraphML reader: nodes and edges", () => {
  test("an edge names a node before or after it, and at each nesting level", () => {
    const model = readGraphml(graphml(`<edge source="in" target="a"/><node id="a"/><node id="g"><graph><node id="in"/><edge source="a" target="g"/></graph></node>`));
    expect(shape(model.nodes)).toBe("0:a 1:g[2:in]");
    expect(edges(model)).toEqual(["2>0 directed", "0>1 directed"]);
    expect(model.nodeCount).toBe(3);
  });

  test("the attribute directed of an edge wins over the default of its graph", () => {
    const body = `<node id="a"/><edge source="a" target="a"/><edge source="a" target="a" directed="false"/><edge source="a" target="a" directed="true"/>`;
    expect(edges(readGraphml(graphml(body)))).toEqual(["0>0 directed", "0>0 undirected", "0>0 directed"]);
    expect(edges(readGraphml(graphmlFile(`<graph edgedefault="undirected">${body}</graph>`)))).toEqual(["0>0 undirected", "0>0 undirected", "0>0 directed"]);
    const error = caught(() => readGraphml(graphml(`<node id="a"/>\n<edge source="a" target="a" directed="1"/>`)));
    expect(error).toEqual({ code: "E_INPUT", message: 'line 2: the attribute directed "1" of the edge must be true or false', line: 2, column: 1 });
  });

  test("a nested graph takes its own edgedefault, else the direction around it", () => {
    const inner = (attribute: string): string => graphmlFile(`<graph edgedefault="undirected"><node id="g"><graph${attribute}><node id="a"/><edge source="a" target="a"/><node id="h"><graph><edge source="a" target="a"/></graph></node></graph></node><edge source="a" target="g"/></graph>`);
    expect(edges(readGraphml(inner("")))).toEqual(["1>1 undirected", "1>1 undirected", "1>0 undirected"]);
    expect(edges(readGraphml(inner(` edgedefault="directed"`)))).toEqual(["1>1 directed", "1>1 directed", "1>0 undirected"]);
    expect(caught(() => readGraphml(inner(` edgedefault="x"`))).message).toBe('line 1: the edgedefault "x" of the graph must be directed or undirected');
  });

  test("a node with an empty nested graph holds an empty list", () => {
    const model = readGraphml(graphml(`<node id="g"><graph/></node>`));
    expect(model.nodes[0]!.nodes).toEqual([]);
    expect(readGraphml(graphml(`<node id="g"/>`)).nodes[0]!.nodes).toBeUndefined();
  });

  test("each node and each edge has the line of its element", () => {
    const model = readGraphml(graphml(`\n<node id="a"/>\n<node id="g">\n<graph>\n<node id="b"/><edge source="a" target="b"/>\n</graph></node>\n\n<edge source="b" target="a"/>`));
    expect(model.nodes.map((node) => node.line)).toEqual([2, 3]);
    expect(model.nodes[1]!.nodes![0]!.line).toBe(5);
    expect(model.edges.map((edge) => edge.line)).toEqual([5, 8]);
  });

  test("the rejections of a node", () => {
    expect(caught(() => readGraphml(graphml(`\n  <node/>`)))).toEqual({ code: "E_INPUT", message: "line 2: the node has no id", line: 2, column: 3 });
    expect(caught(() => readGraphml(graphml(`<node id="a"/>\n<node id="b"><graph>\n <node id="a"/></graph></node>`)))).toEqual({ code: "E_INPUT", message: 'line 3: the id "a" is on two nodes', line: 3, column: 2 });
    expect(caught(() => readGraphml(graphml(`<node id="a"><graph/>\n<graph/></node>`)))).toEqual({ code: "E_INPUT", message: "line 2: the node holds two graphs", line: 2, column: 1 });
    expect(caught(() => readGraphml(graphml(`<node id="${"i".repeat(50)}"/><node id="${"i".repeat(50)}"/>`))).message).toBe(`line 1: the id "${"i".repeat(40)}..." is on two nodes`);
  });

  test("the rejections of an edge give the line and the column of the edge", () => {
    const at = (edge: string): unknown => caught(() => readGraphml(graphml(`<node id="a"/>\n  ${edge}`)));
    expect(at(`<edge target="a"/>`)).toEqual({ code: "E_INPUT", message: "line 2: the edge has no source", line: 2, column: 3 });
    expect(at(`<edge source="a"/>`)).toEqual({ code: "E_INPUT", message: "line 2: the edge has no target", line: 2, column: 3 });
    expect(at(`<edge source="b" target="a"/>`)).toEqual({ code: "E_INPUT", message: 'line 2: the source "b" of the edge names no node', line: 2, column: 3 });
    expect(at(`<edge source="a" target="c"/>`)).toEqual({ code: "E_INPUT", message: 'line 2: the target "c" of the edge names no node', line: 2, column: 3 });
    expect(at(`<edge source="a" target="a"/>\n<edge source="a" target="a"/>\n <edge source="a" target="zz"/>`)).toMatchObject({ line: 4, column: 2 });
  });

  test("the first edge with a bad end rejects, in the order of the file", () => {
    const error = caught(() => readGraphml(graphml(`<node id="a"/>\n<edge source="a" target="x"/>\n<edge source="y" target="a"/>`)));
    expect(error.message).toBe('line 2: the target "x" of the edge names no node');
  });
});

describe("the GraphML reader: keys and data", () => {
  test("a data element gives the value of its key, by the name of the attribute", () => {
    const model = readGraphml(graphml(`<node id="a"><data key="d0">  Pump\n</data></node><edge source="a" target="a"><data key="d1">2.5</data></edge>`, KEYS));
    expect(shape(model.nodes)).toBe("0:a{label=Pump}");
    expect(edges(model)).toEqual(["0>0 directed {weight=2.5}"]);
    expect([model.nodeAttributes, model.edgeAttributes]).toEqual([["label"], ["weight"]]);
  });

  test("a key with no attr.name has the name of its id, and a key with no for is for all", () => {
    const model = readGraphml(graphml(`<node id="a"><data key="k">1</data></node><edge source="a" target="a"><data key="k">2</data></edge>`, `<key id="k"/>`));
    expect(shape(model.nodes)).toBe("0:a{k=1}");
    expect(edges(model)).toEqual(["0>0 directed {k=2}"]);
    expect([model.nodeAttributes, model.edgeAttributes]).toEqual([["k"], ["k"]]);
  });

  test("a key for all is an attribute of the nodes and of the edges", () => {
    const model = readGraphml(graphml(`<node id="a"><data key="k">n</data></node><edge source="a" target="a"><data key="k">e</data></edge>`, `<key id="k" for="all" attr.name="note"/>`));
    expect([model.nodeAttributes, model.edgeAttributes]).toEqual([["note"], ["note"]]);
    expect(shape(model.nodes)).toBe("0:a{note=n}");
    expect(edges(model)).toEqual(["0>0 directed {note=e}"]);
  });

  test("the default of a key is the value of each element with no data, in the order of the keys", () => {
    const keys = `<key id="x" for="node" attr.name="color"><default> yellow </default></key><key id="y" for="node" attr.name="size"/><key id="z" for="edge" attr.name="kind"><default>link</default></key>`;
    const model = readGraphml(graphml(`<node id="a"/><node id="b"><data key="y">3</data><data key="x">red</data></node><edge source="a" target="b"/>`, keys));
    expect(shape(model.nodes)).toBe("0:a{color=yellow} 1:b{color=red,size=3}");
    expect(edges(model)).toEqual(["0>1 directed {kind=link}"]);
  });

  test("an empty data element gives no value, also when the key has a default", () => {
    const model = readGraphml(graphml(`<node id="a"><data key="x"> </data></node>`, `<key id="x" for="node" attr.name="color"><default>yellow</default></key>`));
    expect(shape(model.nodes)).toBe("0:a");
  });

  test("a key that comes after the graph is read", () => {
    const model = readGraphml(graphmlFile(`<graph edgedefault="directed"><node id="a"><data key="x">1</data></node></graph><key id="x" for="node"/>`));
    expect(shape(model.nodes)).toBe("0:a{x=1}");
  });

  test("a key for another target is not an attribute, and its data is ignored", () => {
    for (const target of ["graph", "port", "hyperedge", "endpoint", "graphml", "other"]) {
      const model = readGraphml(graphml(`<data key="g">t</data><node id="a"><data key="g">x</data></node><edge source="a" target="a"><data key="g">y</data></edge>`, `<key id="g" for="${target}" attr.name="title"/>`));
      expect([shape(model.nodes), edges(model), model.nodeAttributes, model.edgeAttributes, model.warnings]).toEqual(["0:a", ["0>0 directed"], [], [], ["line 1: the engine ignores the element data (3 in the file)"]]);
    }
  });

  test("the rejections of a key", () => {
    expect(caught(() => readGraphml(graphml("", `\n<key for="node"/>`)))).toEqual({ code: "E_INPUT", message: "line 2: the key has no id", line: 2, column: 1 });
    expect(caught(() => readGraphml(graphml("", `<key id="k" for="node"/>\n <key id="k" for="edge"/>`)))).toEqual({ code: "E_INPUT", message: 'line 2: the id "k" is on two keys', line: 2, column: 2 });
    expect(caught(() => readGraphml(graphml("", `<key id="k" for="port"/><key id="k" for="port"/>`))).message).toBe('line 1: the id "k" is on two keys');
    expect(caught(() => readGraphml(graphml("", `<key id="k" for="node" attr.name="x"/>\n<key id="l" for="all" attr.name="x"/>`))).message).toBe('line 2: the name "x" is on two node attributes');
    expect(caught(() => readGraphml(graphml("", `<key id="k" for="edge" attr.name="x"/>\n<key id="l" for="all" attr.name="x"/>`))).message).toBe('line 2: the name "x" is on two edge attributes');
    expect(caught(() => readGraphml(graphml("", `<key id="x" for="node"/><key id="l" for="node" attr.name="x"/>`))).message).toBe('line 1: the name "x" is on two node attributes');
  });

  test("the same name on a node key and on an edge key is permitted", () => {
    const model = readGraphml(graphml(`<node id="a"/>`, `<key id="k" for="node" attr.name="label"/><key id="l" for="edge" attr.name="label"/>`));
    expect([model.nodeAttributes, model.edgeAttributes]).toEqual([["label"], ["label"]]);
  });

  test("the rejections of a data element", () => {
    const node = (data: string): unknown => caught(() => readGraphml(graphml(`<node id="a">\n ${data}</node>`, KEYS)));
    expect(node(`<data>x</data>`)).toEqual({ code: "E_INPUT", message: "line 2: the data element has no key", line: 2, column: 2 });
    expect(node(`<data key="zz">x</data>`)).toEqual({ code: "E_INPUT", message: 'line 2: the key "zz" of the data element names no key element', line: 2, column: 2 });
    expect(node(`<data key="d1">x</data>`)).toEqual({ code: "E_INPUT", message: 'line 2: the key "d1" is not for a node', line: 2, column: 2 });
    expect(node(`<data key="d0">x</data><data key="d0">y</data>`)).toMatchObject({ message: 'line 2: the node has two data elements with the key "d0"', column: 25 });
    const edge = caught(() => readGraphml(graphml(`<node id="a"/><edge source="a" target="a"><data key="d0">x</data></edge>`, KEYS)));
    expect(edge.message).toBe('line 1: the key "d0" is not for an edge');
    expect(caught(() => readGraphml(graphml(`<node id="a"/><edge source="a" target="a"><data key="d1">1</data><data key="d1">2</data></edge>`, KEYS))).message).toBe('line 1: the edge has two data elements with the key "d1"');
  });

  test("a data element of another namespace is not data", () => {
    const model = readGraphml(graphml(`<node id="a"><v:data xmlns:v="http://example.com/v" key="d0">x</v:data></node>`, KEYS));
    expect(shape(model.nodes)).toBe("0:a");
    expect(model.warnings).toEqual(["line 1: the engine ignores each element of another namespace (1 in the file)"]);
  });
});

describe("the GraphML reader: the limits", () => {
  const nodes = (count: number): string => Array.from({ length: count }, (_, i) => `<node id="n${i}"/>\n`).join("");

  test("the limits are 2000 nodes, 5000 edges and 64 attributes", () => {
    expect([MAX_NETWORK_NODES, MAX_NETWORK_EDGES, MAX_NETWORK_ATTRIBUTES]).toEqual([2000, 5000, 64]);
  });

  test("2000 nodes read, and the node 2001 rejects with E_LIMIT and its line", () => {
    expect(readGraphml(graphml(nodes(2000))).nodeCount).toBe(2000);
    expect(caught(() => readGraphml(graphml(nodes(2001))))).toEqual({ code: "E_LIMIT", message: "line 2001: the file holds more than 2000 nodes", line: 2001, column: 1 });
  });

  test("the node limit counts the nodes of each nested graph", () => {
    const source = graphml(`<node id="g"><graph>${nodes(1999)}</graph></node><node id="last"/>`);
    expect(caught(() => readGraphml(source))).toMatchObject({ code: "E_LIMIT", line: 2000 });
  });

  test("5000 edges read, and the edge 5001 rejects with E_LIMIT and its line", () => {
    const edgesOf = (count: number): string => `<node id="a"/>${'\n<edge source="a" target="a"/>'.repeat(count)}`;
    expect(readGraphml(graphml(edgesOf(5000))).edges).toHaveLength(5000);
    expect(caught(() => readGraphml(graphml(edgesOf(5001))))).toEqual({ code: "E_LIMIT", message: "line 5002: the file holds more than 5000 edges", line: 5002, column: 1 });
  });

  test("64 node attributes read, and the key 65 rejects; the edges have their own count", () => {
    const keys = (count: number, target: string): string => Array.from({ length: count }, (_, i) => `<key id="${target}${i}" for="${target}"/>\n`).join("");
    expect(readGraphml(graphml(`<node id="a"/>`, keys(64, "node") + keys(64, "edge"))).nodeAttributes).toHaveLength(64);
    expect(caught(() => readGraphml(graphml("", keys(65, "node"))))).toEqual({ code: "E_LIMIT", message: "line 65: the file declares more than 64 node attributes", line: 65, column: 1 });
    expect(caught(() => readGraphml(graphml("", keys(65, "edge")))).message).toBe("line 65: the file declares more than 64 edge attributes");
    expect(caught(() => readGraphml(graphml("", keys(64, "node") + `<key id="all" for="all"/>`))).code).toBe("E_LIMIT");
  });

  test("a key for another target does not count", () => {
    const keys = Array.from({ length: 100 }, (_, i) => `<key id="p${i}" for="port"/>`).join("");
    expect(readGraphml(graphml(`<node id="a"/>`, keys)).nodeAttributes).toEqual([]);
  });
});

describe("the GraphML reader: the ignored kinds", () => {
  test("each kind gives one warning with its count and its first line, in the order of the file", () => {
    const body = [
      `<node id="a"><port name="p"/><y:Shape xmlns:y="http://example.com/y"/></node>`,
      `<node id="b"><port name="q"><port name="r"/></port></node>`,
      `<hyperedge><endpoint node="a"/></hyperedge>`,
      `<edge source="a" target="b" sourceport="p"/>`,
      `<edge source="a" target="b" targetport="q"/>`,
      `<hyperedge/>`,
      `<locator/>`,
      `<y:extra xmlns:y="http://example.com/y"><y:deep/></y:extra>`,
    ].join("\n");
    const model = readGraphml(graphml(body));
    expect(model.warnings).toEqual([
      "line 1: the engine ignores each port (4 in the file)",
      "line 1: the engine ignores each element of another namespace (2 in the file)",
      "line 3: the engine ignores each hyperedge (2 in the file)",
      "line 7: the engine ignores the element locator (1 in the file)",
    ]);
    expect(shape(model.nodes)).toBe("0:a 1:b");
    expect(model.edges).toHaveLength(2);
  });

  test("a data element with child elements has no value: the shapes of a graph editor", () => {
    const keys = `<key id="d6" for="node" yfiles.type="nodegraphics"/><key id="d7" for="node" attr.name="name"><default>none</default></key>`;
    const body = `<node id="a">\n<data key="d6"><y:ShapeNode xmlns:y="http://www.yworks.com/xml/graphml"><y:NodeLabel>text</y:NodeLabel></y:ShapeNode>text</data><data key="d7">Pump</data></node>`;
    const model = readGraphml(graphml(body, keys));
    expect(shape(model.nodes)).toBe("0:a{name=Pump}");
    expect(model.nodeAttributes).toEqual(["d6", "name"]);
    expect(model.warnings).toEqual(["line 2: the engine ignores each element of another namespace (1 in the file)"]);
  });

  test("a data element with child elements gives no value, also when its key has a default, and it counts as the data of its key", () => {
    const keys = `<key id="d6" for="node" attr.name="shape"><default>box</default></key>`;
    const vendor = `<data key="d6"><y:Shape xmlns:y="http://example.com/y"/></data>`;
    expect(shape(readGraphml(graphml(`<node id="a">${vendor}</node><node id="b"/>`, keys)).nodes)).toBe("0:a 1:b{shape=box}");
    expect(caught(() => readGraphml(graphml(`<node id="a">${vendor}${vendor}</node>`, keys))).message).toBe('line 1: the node has two data elements with the key "d6"');
  });

  test("the reader counts descriptions and ignored data but keeps the node default", () => {
    const model = readGraphml(graphmlFile(`<desc>file</desc><key id="k" for="node"><desc>key</desc><default>1</default></key><data key="k">x</data><graph edgedefault="directed"><desc>graph</desc><data key="k">x</data><node id="a"><desc>node</desc></node><edge source="a" target="a"><desc>edge</desc></edge></graph>`));
    expect(model.warnings).toEqual(["line 1: the engine ignores the element desc (5 in the file)", "line 1: the engine ignores the element data (2 in the file)"]);
  });

  test("an element of GraphML at a place where the reader does not read it gives a warning with its name", () => {
    const model = readGraphml(graphmlFile(`<node id="top"/><graph edgedefault="directed"><key id="late"/><graph edgedefault="directed"/><node id="a"><node id="in"/><edge source="a" target="a"/></node><edge source="a" target="a"><graph/></edge></graph>`));
    expect(shape(model.nodes)).toBe("0:a");
    expect(model.edges).toHaveLength(1);
    expect(model.warnings).toEqual([
      "line 1: the engine ignores the element node (2 in the file)",
      "line 1: the engine ignores the element key (1 in the file)",
      "line 1: the engine ignores the element graph (2 in the file)",
      "line 1: the engine ignores the element edge (1 in the file)",
    ]);
  });

  test("a kind in a key that comes after the graph has its own line, and the kinds are in the order of the file", () => {
    const model = readGraphml(graphmlFile(`<graph edgedefault="directed">\n<node id="a"/><hyperedge/>\n</graph>\n<key id="k"><locator/></key>`));
    expect(model.warnings).toEqual(["line 2: the engine ignores each hyperedge (1 in the file)", "line 4: the engine ignores the element locator (1 in the file)"]);
    const first = readGraphml(graphmlFile(`<key id="k">\n<locator/></key><graph edgedefault="directed"><node id="a"/>\n\n<hyperedge/></graph>`));
    expect(first.warnings).toEqual(["line 2: the engine ignores the element locator (1 in the file)", "line 4: the engine ignores each hyperedge (1 in the file)"]);
  });

  test("a long name in a warning is cut", () => {
    const name = "e".repeat(60);
    expect(readGraphml(graphml(`<node id="a"/><${name}/>`)).warnings).toEqual([`line 1: the engine ignores the element ${"e".repeat(40)}... (1 in the file)`]);
  });
});

describe("the GraphML reader: hostile XML", () => {
  test("a DOCTYPE, an entity and a processing instruction reject in the XML reader", () => {
    expect(caught(() => readGraphml(`<!DOCTYPE graphml [<!ENTITY x SYSTEM "file:///etc/passwd">]>${graphml(`<node id="&x;"/>`)}`))).toMatchObject({ code: "E_INPUT", line: 1, column: 1 });
    expect(caught(() => readGraphml(graphml(`<node id="&x;"/>`))).code).toBe("E_INPUT");
    expect(caught(() => readGraphml(`<?xml-stylesheet href="x"?>${graphml("")}`)).code).toBe("E_INPUT");
  });

  test("a name of the prototype is an attribute name like each other name", () => {
    const model = readGraphml(graphml(`<node id="__proto__"><data key="k">v</data><data key="c">w</data></node>`, `<key id="k" for="node" attr.name="__proto__"/><key id="c" for="node" attr.name="constructor"/>`));
    expect(shape(model.nodes)).toBe("0:__proto__{__proto__=v,constructor=w}");
  });
});

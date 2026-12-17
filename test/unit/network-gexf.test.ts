// The GEXF reader: the elements that it reads from the XML tree, its rejections, its limits and its warnings.
import { describe, expect, test } from "bun:test";
import { GEXF_NAMESPACES, readGexf } from "../../src/network/gexf.ts";
import { caught, edges, gexf, gexfFile, shape } from "../support/network-fixture.ts";

const NODE_ATTRIBUTES = `<attributes class="node"><attribute id="0" title="url" type="string"/><attribute id="1" title="rank" type="float"><default> 1.5 </default></attribute></attributes>`;
const EDGE_ATTRIBUTES = `<attributes class="edge"><attribute id="0" title="since" type="integer"/></attributes>`;

describe("the GEXF reader: the root and the graph", () => {
  test("the three namespaces are those of GEXF 1.3, of the 1.2 draft and of GEXF 1.2", () => {
    expect([...GEXF_NAMESPACES]).toEqual(["http://gexf.net/1.3", "http://www.gexf.net/1.2draft", "http://gexf.net/1.2"]);
  });

  test("each namespace and each prefix style reads the same", () => {
    const plain = readGexf(gexf(`<node id="a" label="A"/><node id="b"/>`, `<edge source="a" target="b"/>`));
    expect(plain).toMatchObject({ format: "gexf", direction: "undirected", nodeCount: 2, nodeAttributes: ["label"], edgeAttributes: ["label", "weight"], warnings: [] });
    expect(shape(plain.nodes)).toBe("0:a{label=A} 1:b");
    expect(edges(plain)).toEqual(["0>1 undirected"]);
    for (const namespace of GEXF_NAMESPACES) {
      const source = `<x:gexf xmlns:x="${namespace}" version="1.2"><x:graph><x:nodes><x:node id="a" label="A"/><x:node id="b"/></x:nodes><x:edges><x:edge source="a" target="b"/></x:edges></x:graph></x:gexf>`;
      expect(readGexf(source)).toEqual(plain);
    }
  });

  test("a root that is not gexf in one of the namespaces rejects at the root", () => {
    for (const source of [`<graph xmlns="http://gexf.net/1.3"/>`, `<gexf xmlns="http://gexf.net/1.1draft"><graph/></gexf>`, `<gexf><graph/></gexf>`, `<gexf xmlns="http://graphml.graphdrawing.org/xmlns"><graph/></gexf>`]) {
      const error = caught(() => readGexf(source));
      expect([error.code, error.line, error.column]).toEqual(["E_INPUT", 1, 1]);
      expect(error.message).toBe("line 1: the root element must be gexf in one of the namespaces http://gexf.net/1.3, http://www.gexf.net/1.2draft, http://gexf.net/1.2");
    }
  });

  test("an element of another GEXF namespace than the root is not an element of the file", () => {
    const model = readGexf(`<gexf xmlns="http://gexf.net/1.3" xmlns:o="http://gexf.net/1.2"><graph><nodes><node id="a"/><o:node id="b"/></nodes></graph></gexf>`);
    expect(shape(model.nodes)).toBe("0:a");
    expect(model.warnings).toEqual(["line 1: the engine ignores each element of another namespace (1 in the file)"]);
  });

  test("a file with no graph rejects; the engine reads the first graph, and each other graph gives one warning", () => {
    expect(caught(() => readGexf(gexfFile(`<meta><creator>x</creator></meta>`)))).toEqual({ code: "E_INPUT", message: "line 1: the file holds no graph", line: 1, column: 1 });
    const model = readGexf(gexfFile(`<graph><nodes><node id="a"/></nodes></graph><graph defaultedgetype="directed"><nodes><node id="z"/></nodes></graph>`));
    expect(shape(model.nodes)).toBe("0:a");
    expect(model.direction).toBe("undirected");
    expect(model.warnings).toEqual(["the file holds 2 graphs; the engine draws the first graph only"]);
  });

  test("meta and its content give no warning", () => {
    expect(readGexf(gexfFile(`<meta lastmodifieddate="2026-01-01"><creator>a</creator><keywords>b</keywords><unknown/></meta><graph><nodes><node id="a"/></nodes></graph>`)).warnings).toEqual([]);
  });

  test("defaultedgetype is directed, undirected or mutual, and undirected when absent", () => {
    for (const type of ["directed", "undirected", "mutual"]) {
      const model = readGexf(gexf(`<node id="a"/>`, `<edge source="a" target="a"/>`, "", ` defaultedgetype="${type}"`));
      expect([model.direction as string, model.edges[0]!.direction as string]).toEqual([type, type]);
    }
    expect(caught(() => readGexf(gexfFile(`\n <graph defaultedgetype="both"/>`)))).toEqual({ code: "E_INPUT", message: 'line 2: the defaultedgetype "both" must be directed, undirected or mutual', line: 2, column: 2 });
  });

  test("a graph with no nodes element is an empty model", () => {
    const model = readGexf(gexfFile(`<graph/>`));
    expect([model.nodes, model.edges, model.nodeCount]).toEqual([[], [], 0]);
  });
});

describe("the GEXF reader: nodes and edges", () => {
  test("the type of an edge wins over the default of the graph", () => {
    const list = `<edge source="a" target="a"/><edge source="a" target="a" type="directed"/><edge source="a" target="a" type="undirected"/><edge source="a" target="a" type="mutual"/>`;
    expect(edges(readGexf(gexf(`<node id="a"/>`, list, "", ` defaultedgetype="directed"`)))).toEqual(["0>0 directed", "0>0 directed", "0>0 undirected", "0>0 mutual"]);
    expect(caught(() => readGexf(gexf(`<node id="a"/>`, `\n <edge source="a" target="a" type="true"/>`)))).toEqual({ code: "E_INPUT", message: 'line 2: the type "true" must be directed, undirected or mutual', line: 2, column: 2 });
  });

  test("the fixed attributes of an edge are label and weight, in that order", () => {
    const model = readGexf(gexf(`<node id="a"/>`, `<edge id="7" source="a" target="a" weight="2.5" label="likes" kind="x"/>`));
    expect(edges(model)).toEqual(["0>0 undirected {label=likes,weight=2.5}"]);
  });

  test("nested nodes make a cluster, and a nested edges element holds edges", () => {
    const model = readGexf(gexf(`<node id="g" label="G"><nodes><node id="in"/><node id="h"><nodes><node id="deep"/></nodes><edges><edge source="deep" target="top"/></edges></node></nodes><edges><edge source="in" target="g"/></edges></node><node id="top"/>`, `<edge source="top" target="in"/>`));
    expect(shape(model.nodes)).toBe("0:g{label=G}[1:in 2:h[3:deep]] 4:top");
    expect(edges(model)).toEqual(["3>4 undirected", "1>0 undirected", "4>1 undirected"]);
    expect(model.nodeCount).toBe(5);
  });

  test("two nodes elements in one node make one list, and an empty one makes an empty list", () => {
    const model = readGexf(gexf(`<node id="g"><nodes><node id="a"/></nodes><nodes><node id="b"/></nodes></node><node id="e"><nodes/></node><node id="p"/>`));
    expect(shape(model.nodes)).toBe("0:g[1:a 2:b] 3:e[] 4:p");
  });

  test("two nodes elements and two edges elements of the graph are read", () => {
    const model = readGexf(gexfFile(`<graph><edges><edge source="a" target="b"/></edges><nodes><node id="a"/></nodes><nodes><node id="b"/></nodes><edges><edge source="b" target="a"/></edges></graph>`));
    expect(shape(model.nodes)).toBe("0:a 1:b");
    expect(edges(model)).toEqual(["0>1 undirected", "1>0 undirected"]);
  });

  test("each node and each edge has the line of its element", () => {
    const model = readGexf(gexf(`\n<node id="a"/>\n<node id="g">\n<nodes><node id="b"/></nodes><edges>\n<edge source="a" target="b"/></edges></node>`, `\n\n<edge source="b" target="a"/>`));
    expect(model.nodes.map((node) => node.line)).toEqual([2, 3]);
    expect(model.nodes[1]!.nodes![0]!.line).toBe(4);
    expect(model.edges.map((edge) => edge.line)).toEqual([5, 7]);
  });

  test("the rejections of a node and of an edge give the position of the element", () => {
    expect(caught(() => readGexf(gexf(`\n  <node label="x"/>`)))).toEqual({ code: "E_INPUT", message: "line 2: the node has no id", line: 2, column: 3 });
    expect(caught(() => readGexf(gexf(`<node id="a"/><node id="b"><nodes>\n<node id="a"/></nodes></node>`)))).toEqual({ code: "E_INPUT", message: 'line 2: the id "a" is on two nodes', line: 2, column: 1 });
    const at = (edge: string): unknown => caught(() => readGexf(gexf(`<node id="a"/>`, `\n ${edge}`)));
    expect(at(`<edge target="a"/>`)).toEqual({ code: "E_INPUT", message: "line 2: the edge has no source", line: 2, column: 2 });
    expect(at(`<edge source="a"/>`)).toEqual({ code: "E_INPUT", message: "line 2: the edge has no target", line: 2, column: 2 });
    expect(at(`<edge source="b" target="a"/>`)).toEqual({ code: "E_INPUT", message: 'line 2: the source "b" of the edge names no node', line: 2, column: 2 });
    expect(at(`<edge source="a" target="c"/>`)).toEqual({ code: "E_INPUT", message: 'line 2: the target "c" of the edge names no node', line: 2, column: 2 });
  });
});

describe("the GEXF reader: the declared attributes", () => {
  test("an attvalue gives the value of its attribute by the title, after the fixed attributes", () => {
    const model = readGexf(gexf(`<node id="a" label="A"><attvalues><attvalue for="1" value="3"/><attvalue for="0" value="http://example.com/"/></attvalues></node><node id="b"/>`, `<edge source="a" target="b" weight="2"><attvalues><attvalue for="0" value="2019"/></attvalues></edge>`, NODE_ATTRIBUTES + EDGE_ATTRIBUTES));
    expect(shape(model.nodes)).toBe("0:a{label=A,url=http://example.com/,rank=3} 1:b{rank=1.5}");
    expect(edges(model)).toEqual(["0>1 undirected {weight=2,since=2019}"]);
    expect([model.nodeAttributes, model.edgeAttributes]).toEqual([["label", "url", "rank"], ["label", "weight", "since"]]);
  });

  test("an attribute with no title has the name of its id; options and default give no warning", () => {
    const model = readGexf(gexf(`<node id="a"><attvalues><attvalue for="kind" value="x"/></attvalues></node>`, "", `<attributes class="node" mode="static"><attribute id="kind" type="liststring"><default>y</default><options>x|y</options></attribute></attributes>`));
    expect(shape(model.nodes)).toBe("0:a{kind=x}");
    expect(model.warnings).toEqual([]);
    const fallback = readGexf(gexf(`<node id="a"/>`, "", `<attributes class="node"><attribute id="kind"><default>y</default><options>x|y</options></attribute></attributes>`));
    expect(shape(fallback.nodes)).toBe("0:a{kind=y}");
  });

  test("a declared attribute with the title label or weight replaces the XML attribute, and is listed one time", () => {
    const declarations = `<attributes class="node"><attribute id="0" title="label"/></attributes><attributes class="edge"><attribute id="0" title="weight"><default>9</default></attribute></attributes>`;
    const model = readGexf(gexf(`<node id="a" label="old"><attvalues><attvalue for="0" value="new"/></attvalues></node><node id="b" label="kept"/>`, `<edge source="a" target="b" weight="1"/>`, declarations));
    expect(shape(model.nodes)).toBe("0:a{label=new} 1:b{label=kept}");
    expect(edges(model)).toEqual(["0>1 undirected {weight=9}"]);
    expect([model.nodeAttributes, model.edgeAttributes]).toEqual([["label"], ["label", "weight"]]);
  });

  test("the declarations are read first, also when they come after the nodes", () => {
    const model = readGexf(gexfFile(`<graph><nodes><node id="a"><attvalues><attvalue for="0" value="u"/></attvalues></node></nodes>${NODE_ATTRIBUTES}</graph>`));
    expect(shape(model.nodes)).toBe("0:a{url=u,rank=1.5}");
  });

  test("the rejections of a declaration", () => {
    const at = (declarations: string): unknown => caught(() => readGexf(gexf(`<node id="a"/>`, "", `\n${declarations}`)));
    expect(at(`<attributes class="graph"/>`)).toEqual({ code: "E_INPUT", message: "line 2: the class of the attributes element must be node or edge", line: 2, column: 1 });
    expect(at(`<attributes/>`)).toMatchObject({ message: "line 2: the class of the attributes element must be node or edge" });
    expect(at(`<attributes class="node">\n <attribute title="x"/></attributes>`)).toEqual({ code: "E_INPUT", message: "line 3: the attribute has no id", line: 3, column: 2 });
    expect(at(`<attributes class="node"><attribute id="0"/><attribute id="0" title="y"/></attributes>`)).toMatchObject({ message: 'line 2: the id "0" is on two node attributes' });
    expect(at(`<attributes class="edge"><attribute id="0" title="x"/><attribute id="1" title="x"/></attributes>`)).toMatchObject({ message: 'line 2: the name "x" is on two edge attributes' });
    expect(at(`<attributes class="node"><attribute id="0"/></attributes><attributes class="node"><attribute id="0"/></attributes>`)).toMatchObject({ message: 'line 2: the id "0" is on two node attributes' });
  });

  test("the same id in the node class and in the edge class is permitted", () => {
    expect(readGexf(gexf(`<node id="a"/>`, "", NODE_ATTRIBUTES + EDGE_ATTRIBUTES)).warnings).toEqual([]);
  });

  test("the rejections of an attvalue", () => {
    const node = (values: string): unknown => caught(() => readGexf(gexf(`<node id="a"><attvalues>\n ${values}</attvalues></node>`, "", NODE_ATTRIBUTES + `<attributes class="edge"><attribute id="e"/></attributes>`)));
    expect(node(`<attvalue value="1"/>`)).toEqual({ code: "E_INPUT", message: "line 2: the attvalue has no for", line: 2, column: 2 });
    expect(node(`<attvalue id="0" value="1"/>`)).toMatchObject({ message: "line 2: the attvalue has no for" });
    expect(node(`<attvalue for="0"/>`)).toEqual({ code: "E_INPUT", message: "line 2: the attvalue has no value", line: 2, column: 2 });
    expect(node(`<attvalue for="9" value="1"/>`)).toEqual({ code: "E_INPUT", message: 'line 2: the for "9" of the attvalue names no declared node attribute', line: 2, column: 2 });
    expect(node(`<attvalue for="e" value="1"/>`)).toMatchObject({ message: 'line 2: the for "e" of the attvalue names no declared node attribute' });
    expect(node(`<attvalue for="0" value="1"/><attvalue for="0" value="2"/>`)).toMatchObject({ message: 'line 2: the node has two attvalue elements with the for "0"', column: 31 });
    const edge = caught(() => readGexf(gexf(`<node id="a"/>`, `<edge source="a" target="a"><attvalues><attvalue for="1" value="1"/></attvalues></edge>`, NODE_ATTRIBUTES + EDGE_ATTRIBUTES)));
    expect(edge.message).toBe('line 1: the for "1" of the attvalue names no declared edge attribute');
  });

  test("65 attributes of one class reject with E_LIMIT, and 64 read", () => {
    const list = (count: number): string => `<attributes class="node">${Array.from({ length: count }, (_, i) => `\n<attribute id="${i}"/>`).join("")}</attributes>`;
    expect(readGexf(gexf(`<node id="a"/>`, "", list(64))).nodeAttributes).toHaveLength(65);
    expect(caught(() => readGexf(gexf(`<node id="a"/>`, "", list(65))))).toEqual({ code: "E_LIMIT", message: "line 66: the file declares more than 64 node attributes", line: 66, column: 1 });
  });
});

describe("the GEXF reader: the limits and the ignored kinds", () => {
  test("the node 2001 and the edge 5001 reject with E_LIMIT and the line", () => {
    const nodes = (count: number): string => Array.from({ length: count }, (_, i) => `\n<node id="n${i}"/>`).join("");
    expect(readGexf(gexf(nodes(2000))).nodeCount).toBe(2000);
    expect(caught(() => readGexf(gexf(nodes(2001))))).toEqual({ code: "E_LIMIT", message: "line 2002: the file holds more than 2000 nodes", line: 2002, column: 1 });
    const list = (count: number): string => '\n<edge source="a" target="a"/>'.repeat(count);
    expect(readGexf(gexf(`<node id="a"/>`, list(5000))).edges).toHaveLength(5000);
    expect(caught(() => readGexf(gexf(`<node id="a"/>`, list(5001))))).toEqual({ code: "E_LIMIT", message: "line 5002: the file holds more than 5000 edges", line: 5002, column: 1 });
  });

  test("each kind gives one warning with its count and its first line", () => {
    const source = `<gexf xmlns="http://gexf.net/1.3" xmlns:viz="http://gexf.net/1.3/viz"><graph mode="dynamic">
<nodes><node id="a"><viz:color r="1" g="2" b="3"/><spells><spell start="1"/></spells></node>
<node id="b" pid="a"><viz:size value="2"/></node>
<node id="c"><parents><parent for="a"/></parents></node></nodes>
<edges><edge source="a" target="b"><viz:thickness value="1"/><spells/></edge><other/></edges>
<extra/></graph></gexf>`;
    const model = readGexf(source);
    expect(model.warnings).toEqual([
      "line 1: the engine ignores the time of a dynamic graph (1 in the file)",
      "line 2: the engine ignores each element of another namespace (3 in the file)",
      "line 2: the engine ignores the element spells (2 in the file)",
      "line 3: the engine ignores each parent reference (pid or parents); only nested nodes give a cluster (2 in the file)",
      "line 5: the engine ignores the element other (1 in the file)",
      "line 6: the engine ignores the element extra (1 in the file)",
    ]);
    expect(shape(model.nodes)).toBe("0:a 1:b 2:c");
  });

  test("an attvalues element of another namespace is not read, and an attribute element in attvalues is not an attvalue", () => {
    const declarations = `<attributes class="node"><attribute id="0" title="url"/></attributes>`;
    const other = readGexf(`<gexf xmlns="http://gexf.net/1.3" xmlns:o="http://example.com/o"><graph>${declarations}<nodes><node id="a"><o:attvalues><attvalue for="0" value="u"/></o:attvalues></node></nodes></graph></gexf>`);
    expect(shape(other.nodes)).toBe("0:a");
    expect(other.warnings).toEqual(["line 1: the engine ignores each element of another namespace (1 in the file)"]);
    const wrong = readGexf(gexf(`<node id="a"><attvalues><attribute id="0"/><attvalue for="0" value="u"/></attvalues></node>`, "", declarations));
    expect(shape(wrong.nodes)).toBe("0:a{url=u}");
    expect(wrong.warnings).toEqual(["line 1: the engine ignores the element attribute (1 in the file)"]);
  });

  test("a static graph gives no warning for its mode", () => {
    expect(readGexf(gexf(`<node id="a"/>`, "", "", ` mode="static"`)).warnings).toEqual([]);
  });

  test("an element at a place where the reader does not read it gives a warning with its name", () => {
    const model = readGexf(gexfFile(`<nodes/><graph><node id="x"/><nodes><edge source="a" target="a"/><node id="a"><attvalue for="0" value="1"/></node></nodes><edges><node id="y"/></edges><attributes class="node"><attvalue/><attribute id="0"><attribute id="1"/></attribute></attributes></graph>`));
    expect(shape(model.nodes)).toBe("0:a");
    expect(model.edges).toEqual([]);
    expect(model.warnings).toEqual([
      "line 1: the engine ignores the element nodes (1 in the file)",
      "line 1: the engine ignores the element node (2 in the file)",
      "line 1: the engine ignores the element edge (1 in the file)",
      "line 1: the engine ignores the element attvalue (2 in the file)",
      "line 1: the engine ignores the element attribute (1 in the file)",
    ]);
  });

  test("a DOCTYPE and an entity reject in the XML reader", () => {
    expect(caught(() => readGexf(`<!DOCTYPE gexf SYSTEM "http://example.com/x.dtd">${gexf(`<node id="a"/>`)}`))).toMatchObject({ code: "E_INPUT", line: 1, column: 1 });
    expect(caught(() => readGexf(gexf(`<node id="a" label="&ent;"/>`))).code).toBe("E_INPUT");
  });
});

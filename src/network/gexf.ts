/**
 * The GEXF reader. It reads the tree of the XML reader and gives the model of the first graph: the nodes, the edges,
 * the declared attributes and the nested nodes. The reader compares the namespace URI and the local name of an
 * element, never its prefix.
 */
import { readXml, shownName, xmlAttribute, type XmlElement } from "../xml/strict.ts";
import { VENDOR_KIND } from "./graphml.ts";
import { attributeClass, EDGE_DIRECTIONS, networkBuilder, type AttributeClass, type EdgeDirection, type NetworkGraph, type NetworkNode } from "./model.ts";

/** The namespaces of GEXF 1.3, of the 1.2 draft and of GEXF 1.2. */
export const GEXF_NAMESPACES: readonly string[] = ["http://gexf.net/1.3", "http://www.gexf.net/1.2draft", "http://gexf.net/1.2"];

/** The warning kind of a hierarchy that the file gives with parent references. */
const PARENT_KIND = "each parent reference (pid or parents); only nested nodes give a cluster";

/** Reads one GEXF source into the model of its first graph. */
export function readGexf(source: string): NetworkGraph {
  const document = readXml(source);
  const builder = networkBuilder("gexf", source, [...document.warnings]);
  const { fail } = builder;

  const root = document.root;
  const namespace = root.namespace;
  if (root.local !== "gexf" || !GEXF_NAMESPACES.includes(namespace)) {
    fail(root, `the root element must be gexf in one of the namespaces ${GEXF_NAMESPACES.join(", ")}`);
  }

  const nodeClass = attributeClass("node");
  const edgeClass = attributeClass("edge");

  /** Counts a child that the reader does not read. Returns false when the child is an element that the caller reads. */
  const skip = (child: XmlElement, read: ReadonlySet<string>): boolean => {
    if (child.namespace !== namespace) builder.ignore(VENDOR_KIND, child);
    else if (read.has(child.local)) return false;
    else if (child.local === "parents") builder.ignore(PARENT_KIND, child);
    else builder.ignore(`the element ${shownName(child.local)}`, child);
    return true;
  };

  const DECLARATION_CHILDREN: ReadonlySet<string> = new Set(["attribute"]);
  const ATTRIBUTE_CHILDREN: ReadonlySet<string> = new Set(["default", "options"]);
  const readDeclarations = (list: XmlElement): void => {
    const name = xmlAttribute(list, "class");
    const target = name === "node" ? nodeClass : name === "edge" ? edgeClass : fail(list, "the class of the attributes element must be node or edge");
    for (const child of list.children) {
      if (skip(child, DECLARATION_CHILDREN)) continue;
      let fallback: string | undefined;
      for (const inner of child.children) if (!skip(inner, ATTRIBUTE_CHILDREN) && inner.local === "default") fallback = inner.text.trim();
      builder.declare(target, child, xmlAttribute(child, "id"), xmlAttribute(child, "title"), fallback);
    }
  };

  const VALUE_CHILDREN: ReadonlySet<string> = new Set(["attvalue"]);
  /** The attributes of one node or edge: the XML attributes with a fixed name, then the declared attributes. */
  const readValues = (owner: XmlElement, target: AttributeClass, fixed: readonly string[]): Map<string, string> => {
    const given = new Map<string, string>();
    for (const list of owner.children) {
      if (list.namespace !== namespace || list.local !== "attvalues") continue;
      for (const child of list.children) {
        if (skip(child, VALUE_CHILDREN)) continue;
        const id = xmlAttribute(child, "for");
        if (id === undefined) return fail(child, "the attvalue has no for");
        const value = xmlAttribute(child, "value");
        if (value === undefined) return fail(child, "the attvalue has no value");
        const declaration = target.byId.get(id);
        if (declaration === undefined) return fail(child, `the for "${shownName(id)}" of the attvalue names no declared ${target.what} attribute`);
        if (given.has(declaration.name)) fail(child, `the ${target.what} has two attvalue elements with the for "${shownName(id)}"`);
        given.set(declaration.name, value);
      }
    }
    const out = new Map<string, string>();
    for (const name of fixed) {
      const value = xmlAttribute(owner, name);
      if (value !== undefined) out.set(name, value);
    }
    for (const [name, value] of builder.values(target, given)) out.set(name, value);
    return out;
  };

  const directionOf = (owner: XmlElement, attribute: string, fallback: EdgeDirection): EdgeDirection => {
    const value = xmlAttribute(owner, attribute);
    if (value === undefined) return fallback;
    const direction = EDGE_DIRECTIONS.find((one) => one === value);
    return direction ?? fail(owner, `the ${attribute} "${shownName(value)}" must be directed, undirected or mutual`);
  };

  let direction: EdgeDirection = "undirected";
  const EDGE_LIST: ReadonlySet<string> = new Set(["edge"]);
  const EDGE_CHILDREN: ReadonlySet<string> = new Set(["attvalues"]);
  const readEdges = (list: XmlElement): void => {
    for (const child of list.children) {
      if (skip(child, EDGE_LIST)) continue;
      for (const inner of child.children) skip(inner, EDGE_CHILDREN);
      const own = directionOf(child, "type", direction);
      builder.edge(child, xmlAttribute(child, "source"), xmlAttribute(child, "target"), own, readValues(child, edgeClass, ["label", "weight"]));
    }
  };

  const NODE_LIST: ReadonlySet<string> = new Set(["node"]);
  const NODE_CHILDREN: ReadonlySet<string> = new Set(["attvalues", "nodes", "edges"]);
  /** Reads the nodes of a `nodes` element into the list. The XML reader bounds the depth of this walk. */
  const readNodes = (list: XmlElement, nodes: NetworkNode[]): void => {
    for (const child of list.children) {
      if (skip(child, NODE_LIST)) continue;
      const node = builder.node(child, xmlAttribute(child, "id"));
      node.attributes = readValues(child, nodeClass, ["label"]);
      nodes.push(node);
      if (xmlAttribute(child, "pid") !== undefined) builder.ignore(PARENT_KIND, child);
      for (const inner of child.children) {
        if (skip(inner, NODE_CHILDREN)) continue;
        if (inner.local === "nodes") readNodes(inner, (node.nodes ??= []));
        else if (inner.local === "edges") readEdges(inner);
      }
    }
  };

  const TOP: ReadonlySet<string> = new Set(["graph", "meta"]);
  const graphs: XmlElement[] = [];
  for (const child of root.children) if (!skip(child, TOP) && child.local === "graph") graphs.push(child);
  const graph = graphs[0];
  if (graph === undefined) return fail(root, "the file holds no graph");
  direction = directionOf(graph, "defaultedgetype", "undirected");
  if (xmlAttribute(graph, "mode") === "dynamic") builder.ignore("the time of a dynamic graph", graph);

  const GRAPH_CHILDREN: ReadonlySet<string> = new Set(["attributes", "nodes", "edges"]);
  const lists = graph.children.filter((child) => !skip(child, GRAPH_CHILDREN));
  for (const list of lists) if (list.local === "attributes") readDeclarations(list);
  const nodes: NetworkNode[] = [];
  for (const list of lists) {
    if (list.local === "nodes") readNodes(list, nodes);
    else if (list.local === "edges") readEdges(list);
  }
  const names = (fixed: string[], target: AttributeClass): string[] => [...new Set([...fixed, ...target.names])];
  const model = builder.finish(direction, nodes, names(["label"], nodeClass), names(["label", "weight"], edgeClass));
  if (graphs.length > 1) model.warnings.push(`the file holds ${graphs.length} graphs; the engine draws the first graph only`);
  return model;
}

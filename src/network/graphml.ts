/**
 * The GraphML reader. It reads the tree of the XML reader and gives the model of the first graph: the nodes, the
 * edges, the declared attributes and the nested graphs. The reader compares the namespace URI and the local name of
 * an element, never its prefix.
 */
import { readXml, shownName, xmlAttribute, type XmlElement } from "../xml/strict.ts";
import { attributeClass, networkBuilder, type AttributeClass, type EdgeDirection, type NetworkGraph, type NetworkNode } from "./model.ts";

/** The namespace of GraphML. */
export const GRAPHML_NAMESPACE = "http://graphml.graphdrawing.org/xmlns";

/** The warning kind of an element of another namespace. */
export const VENDOR_KIND = "each element of another namespace";

/** These children of nodes and edges go to the attribute reader. */
const DATA: ReadonlySet<string> = new Set(["data"]);

const isGraphml = (element: XmlElement, local: string): boolean => element.namespace === GRAPHML_NAMESPACE && element.local === local;

/** Reads one GraphML source into the model of its first graph. */
export function readGraphml(source: string): NetworkGraph {
  const document = readXml(source);
  const builder = networkBuilder("graphml", source, [...document.warnings]);
  const { fail } = builder;

  const root = document.root;
  if (!isGraphml(root, "graphml")) fail(root, `the root element must be graphml in the namespace ${GRAPHML_NAMESPACE}`);

  const nodeClass = attributeClass("node");
  const edgeClass = attributeClass("edge");
  /** The classes of each key, by the id of the key. A key that is not for a node or an edge has no class. */
  const keys = new Map<string, AttributeClass[]>();

  /** Counts a child that the reader does not read. Returns false when the child is an element that the caller reads. */
  const skip = (child: XmlElement, read: ReadonlySet<string>): boolean => {
    if (child.namespace !== GRAPHML_NAMESPACE) builder.ignore(VENDOR_KIND, child);
    else if (read.has(child.local)) return false;
    else if (child.local === "hyperedge") builder.ignore("each hyperedge", child);
    else if (child.local === "port") builder.ignore("each port", child);
    else builder.ignore(`the element ${shownName(child.local)}`, child);
    return true;
  };

  const NONE: ReadonlySet<string> = new Set();
  const readKey = (key: XmlElement): void => {
    const id = xmlAttribute(key, "id");
    if (id === undefined) return fail(key, "the key has no id");
    if (keys.has(id)) fail(key, `the id "${shownName(id)}" is on two keys`);
    const target = xmlAttribute(key, "for") ?? "all";
    const classes = target === "all" ? [nodeClass, edgeClass] : target === "node" ? [nodeClass] : target === "edge" ? [edgeClass] : [];
    const value = key.children.find((child) => isGraphml(child, "default"));
    for (const child of key.children) {
      if (child !== value || classes.length === 0) skip(child, NONE);
    }
    const fallback = value?.text.trim();
    for (const one of classes) builder.declare(one, key, id, xmlAttribute(key, "attr.name"), fallback);
    keys.set(id, classes);
  };

  /** The values that the `data` children of a node or an edge give, by the names of the attributes. */
  const readData = (owner: XmlElement, target: AttributeClass): Map<string, string> => {
    const given = new Map<string, string>();
    for (const data of owner.children) {
      if (!isGraphml(data, "data")) continue;
      const key = xmlAttribute(data, "key");
      if (key === undefined) return fail(data, "the data element has no key");
      const classes = keys.get(key);
      if (classes === undefined) return fail(data, `the key "${shownName(key)}" of the data element names no key element`);
      if (classes.length === 0) {
        skip(data, NONE);
        continue;
      }
      if (!classes.includes(target)) fail(data, `the key "${shownName(key)}" is not for ${target.what === "node" ? "a node" : "an edge"}`);
      const name = target.byId.get(key)!.name;
      if (given.has(name)) fail(data, `the ${target.what} has two data elements with the key "${shownName(key)}"`);
      if (data.children.length > 0) {
        // The data of a vendor is elements, for example the shape of yEd. The element has no value.
        for (const child of data.children) skip(child, NONE);
        given.set(name, "");
        continue;
      }
      given.set(name, data.text.trim());
    }
    const values = builder.values(target, given);
    for (const [name, value] of given) if (value === "") values.delete(name);
    return values;
  };

  const GRAPH_CHILDREN: ReadonlySet<string> = new Set(["node", "edge"]);
  const NODE_CHILDREN: ReadonlySet<string> = new Set(["graph", "data"]);

  /** The direction of the edges of a graph. A nested graph with no `edgedefault` takes the direction around it. */
  const directionOf = (graph: XmlElement, around: EdgeDirection | undefined): EdgeDirection => {
    const value = xmlAttribute(graph, "edgedefault");
    if (value === "directed" || value === "undirected") return value;
    if (value !== undefined) return fail(graph, `the edgedefault "${shownName(value)}" of the graph must be directed or undirected`);
    return around ?? fail(graph, "the graph has no edgedefault");
  };

  /** Reads the nodes and the edges of a graph. The XML reader bounds the depth of this walk. */
  const readGraph = (graph: XmlElement, direction: EdgeDirection): NetworkNode[] => {
    const nodes: NetworkNode[] = [];
    for (const child of graph.children) {
      if (skip(child, GRAPH_CHILDREN)) continue;
      if (child.local === "node") {
        const node = builder.node(child, xmlAttribute(child, "id"));
        node.attributes = readData(child, nodeClass);
        nodes.push(node);
        let nested = false;
        for (const inner of child.children) {
          if (skip(inner, NODE_CHILDREN) || inner.local === "data") continue;
          if (nested) fail(inner, "the node holds two graphs");
          nested = true;
          node.nodes = readGraph(inner, directionOf(inner, direction));
        }
        continue;
      }
      const directed = xmlAttribute(child, "directed");
      if (directed !== undefined && directed !== "true" && directed !== "false") {
        fail(child, `the attribute directed "${shownName(directed)}" of the edge must be true or false`);
      }
      if (xmlAttribute(child, "sourceport") !== undefined || xmlAttribute(child, "targetport") !== undefined) builder.ignore("each port", child);
      for (const inner of child.children) skip(inner, DATA);
      const own: EdgeDirection = directed === undefined ? direction : directed === "true" ? "directed" : "undirected";
      builder.edge(child, xmlAttribute(child, "source"), xmlAttribute(child, "target"), own, readData(child, edgeClass));
    }
    return nodes;
  };

  const TOP: ReadonlySet<string> = new Set(["key", "graph"]);
  const graphs: XmlElement[] = [];
  for (const child of root.children) {
    if (skip(child, TOP)) continue;
    if (child.local === "key") readKey(child);
    else graphs.push(child);
  }
  const first = graphs[0];
  if (first === undefined) return fail(root, "the file holds no graph");
  const direction = directionOf(first, undefined);
  const nodes = readGraph(first, direction);
  const model = builder.finish(direction, nodes, [...nodeClass.names], [...edgeClass.names]);
  if (graphs.length > 1) model.warnings.push(`the file holds ${graphs.length} graphs; the engine draws the first graph only`);
  return model;
}

/**
 * The graph model of the network stage: the nodes, the edges and the declared attributes of one GraphML or GEXF file.
 * The two readers build the model with the builder of this file, so the limits, the rejections and the warnings of the
 * two formats are the same.
 */
import { WarningKinds } from "../diagnostics.ts";
import { stageError, type ErrorLimit } from "../errors.ts";
import { shownName, xmlLines, xmlPosition, type XmlElement } from "../xml/strict.ts";

/** The most nodes of one file, with the nodes of each nested graph. */
export const MAX_NETWORK_NODES = 2000;
/** The most edges of one file. */
export const MAX_NETWORK_EDGES = 5000;
/** The most declared attributes of the nodes, and of the edges. */
export const MAX_NETWORK_ATTRIBUTES = 64;
/** The most characters in the label of a node or an edge. */
export const MAX_NETWORK_LABEL = 256;

/** The two formats of the network stage. */
export type NetworkFormat = "graphml" | "gexf";

/** The direction of an edge. A mutual edge has an arrow at each end. */
export type EdgeDirection = "directed" | "undirected" | "mutual";

/** The three directions, for the check of a value of the file. */
export const EDGE_DIRECTIONS: readonly EdgeDirection[] = ["directed", "undirected", "mutual"];

/** One node of the file. */
export interface NetworkNode {
  /** The number of the node in the order of the file, from 0. The DOT writer builds its identifiers from it. */
  key: number;
  /** The id of the file. */
  id: string;
  /** The values of the declared attributes, by the names of the attributes. */
  attributes: Map<string, string>;
  /** The one-based line of the element. */
  line: number;
  /** The nodes of the nested graph of this node. */
  nodes?: NetworkNode[];
}

/** One edge, between two nodes by their keys. */
export interface NetworkEdge {
  source: number;
  target: number;
  direction: EdgeDirection;
  attributes: Map<string, string>;
  line: number;
}

/** The model of the first graph of a file. */
export interface NetworkGraph {
  format: NetworkFormat;
  /** The direction of an edge that sets none. */
  direction: EdgeDirection;
  /** The nodes of the top level. A node holds the nodes of its nested graph. */
  nodes: NetworkNode[];
  /** The count of the nodes of each level. */
  nodeCount: number;
  edges: NetworkEdge[];
  /** The names of the declared attributes of the nodes, in the order of the file. */
  nodeAttributes: string[];
  /** The names of the declared attributes of the edges, in the order of the file. */
  edgeAttributes: string[];
  warnings: string[];
}

/** The declaration of one attribute: its name and its default value. */
export interface AttributeDeclaration {
  name: string;
  default?: string;
}

/** The declared attributes of the nodes or of the edges, by the id of each declaration. */
export interface AttributeClass {
  /** `node` or `edge`, for a message. */
  what: string;
  byId: Map<string, AttributeDeclaration>;
  names: Set<string>;
}

/** An empty attribute class. */
export function attributeClass(what: string): AttributeClass {
  return { what, byId: new Map(), names: new Set() };
}

/** The tools that a reader builds the model with. */
export interface NetworkBuilder {
  /** Rejects with E_INPUT at the element. */
  fail(element: XmlElement, message: string): never;
  /** Adds one declaration to a class. A second use of the id or of the name rejects, and so does a declaration above the limit. */
  declare(target: AttributeClass, element: XmlElement, id: string | undefined, name: string | undefined, fallback: string | undefined): void;
  /** Adds one node. A node with no id, a second use of an id and a node above the limit reject. */
  node(element: XmlElement, id: string | undefined): NetworkNode;
  /** Adds one edge. The builder finds its two nodes when the reader ends, so an edge can come before its nodes. */
  edge(element: XmlElement, source: string | undefined, target: string | undefined, direction: EdgeDirection, attributes: Map<string, string>): void;
  /** Counts one ignored thing of a kind. Each kind gives one warning with its count and its first line. */
  ignore(kind: string, element: XmlElement): void;
  /** The values of one node or edge in the order of the declarations: the given value, else the default of the declaration. */
  values(target: AttributeClass, given: ReadonlyMap<string, string>): Map<string, string>;
  /** Ends the read: finds the nodes of each edge, sets each line and writes the warnings. */
  finish(direction: EdgeDirection, nodes: NetworkNode[], nodeAttributes: string[], edgeAttributes: string[]): NetworkGraph;
}

interface PendingEdge {
  element: XmlElement;
  source: string;
  target: string;
  edge: NetworkEdge;
}

/** Makes the builder of one read. `source` is the text of the file, for the positions. */
export function networkBuilder(format: NetworkFormat, source: string, warnings: string[]): NetworkBuilder {
  const keys = new Map<string, number>();
  const placed: { element: XmlElement; item: { line: number } }[] = [];
  const pending: PendingEdge[] = [];
  const ignored = new WarningKinds<{ element: XmlElement; count: number }>();

  const reject = (code: "E_INPUT" | ErrorLimit, element: XmlElement, message: string): never => {
    const position = xmlPosition(source, element.offset);
    throw stageError(code, `line ${position.line}: ${message}`, position);
  };
  const fail = (element: XmlElement, message: string): never => reject("E_INPUT", element, message);

  return {
    fail,
    declare(target, element, id, name, fallback) {
      if (id === undefined) return fail(element, `the ${element.local} has no id`);
      if (target.byId.has(id)) fail(element, `the id "${shownName(id)}" is on two ${target.what} attributes`);
      const title = name ?? id;
      if (target.names.has(title)) fail(element, `the name "${shownName(title)}" is on two ${target.what} attributes`);
      if (target.byId.size >= MAX_NETWORK_ATTRIBUTES) {
        reject("unregistered", element, `the file declares more than ${MAX_NETWORK_ATTRIBUTES} ${target.what} attributes`);
      }
      target.names.add(title);
      target.byId.set(id, fallback === undefined ? { name: title } : { name: title, default: fallback });
    },
    node(element, id) {
      if (id === undefined) return fail(element, "the node has no id");
      if (keys.has(id)) fail(element, `the id "${shownName(id)}" is on two nodes`);
      if (keys.size >= MAX_NETWORK_NODES) reject("unregistered", element, `the file holds more than ${MAX_NETWORK_NODES} nodes`);
      const node: NetworkNode = { key: keys.size, id, attributes: new Map(), line: 0 };
      keys.set(id, node.key);
      placed.push({ element, item: node });
      return node;
    },
    edge(element, source, target, direction, attributes) {
      if (source === undefined) return fail(element, "the edge has no source");
      if (target === undefined) return fail(element, "the edge has no target");
      if (pending.length >= MAX_NETWORK_EDGES) reject("unregistered", element, `the file holds more than ${MAX_NETWORK_EDGES} edges`);
      const edge: NetworkEdge = { source: 0, target: 0, direction, attributes, line: 0 };
      pending.push({ element, source, target, edge });
      placed.push({ element, item: edge });
    },
    ignore(kind, element) {
      const entry = ignored.kept.get(kind);
      if (entry === undefined) ignored.add(kind, { element, count: 1 });
      else entry.count += 1;
    },
    values(target, given) {
      const out = new Map<string, string>();
      for (const declaration of target.byId.values()) {
        const value = given.get(declaration.name) ?? declaration.default;
        if (value !== undefined) out.set(declaration.name, value);
      }
      return out;
    },
    finish(direction, nodes, nodeAttributes, edgeAttributes) {
      for (const { element, source: from, target: to, edge } of pending) {
        const tail = keys.get(from);
        if (tail === undefined) return fail(element, `the source "${shownName(from)}" of the edge names no node`);
        const head = keys.get(to);
        if (head === undefined) return fail(element, `the target "${shownName(to)}" of the edge names no node`);
        edge.source = tail;
        edge.target = head;
      }
      // A reader adds each node and each edge in the order of the file, so one pass of the source gives each line.
      const lines = xmlLines(source, placed.map((entry) => entry.element.offset));
      placed.forEach((entry, index) => {
        entry.item.line = lines[index]!;
      });
      // A reader can find a kind in a declaration that comes after the graph, so the kinds are put in the order of the file.
      const kinds = [...ignored.kept.entries()].sort((a, b) => a[1].element.offset - b[1].element.offset);
      const kindLines = xmlLines(source, kinds.map(([, entry]) => entry.element.offset));
      kinds.forEach(([kind, entry], index) => {
        warnings.push(`line ${kindLines[index]}: the engine ignores ${kind} (${entry.count} in the file)`);
      });
      const summary = ignored.summary();
      if (summary !== undefined) warnings.push(summary);
      return { format, direction, nodes, nodeCount: keys.size, edges: pending.map((entry) => entry.edge), nodeAttributes, edgeAttributes, warnings };
    },
  };
}

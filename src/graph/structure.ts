import { RenderError } from "../errors.ts";
import { STRUCTURE_VERSION, type GraphEdge, type GraphGroup, type GraphNode, type GraphStructure } from "../structure/types.ts";

type Json = Record<string, unknown>;

/**
 * The attributes of Graphviz that hold a position or a size. The structure output gives no layout, so these names are
 * absent, also when the source sets one.
 */
const LAYOUT_ATTRIBUTES: ReadonlySet<string> = new Set(["pos", "bb", "width", "height", "lp", "lwidth", "lheight", "rects", "xlp", "head_lp", "tail_lp"]);

/** The keys of a Graphviz object that the schema gives as a field, or that are the lists of the JSON format. */
const OWN_KEYS: ReadonlySet<string> = new Set(["name", "label", "nodes", "edges", "subgraphs", "tail", "head", "tailport", "headport"]);

/** The label of a node that Graphviz draws as the name of the node. */
const DEFAULT_NODE_LABEL = "\\N";

/** The name that Graphviz gives to a root graph with no name. */
const ANONYMOUS_GRAPH = /^%\d+$/;

function isRecord(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The error of a Graphviz JSON text that does not have the expected form. That is a defect, not a bad source. */
function malformed(what: string): RenderError {
  return new RenderError("E_INTERNAL", `the graph stage gave a JSON text with ${what}`);
}

/** The string attributes of a Graphviz object, without the fields of the schema, the layout names and the internal names. */
function attributesOf(object: Json): Record<string, string> | undefined {
  let out: Record<string, string> | undefined;
  for (const key in object) {
    if (key.charCodeAt(0) === 95 /* _ */ || OWN_KEYS.has(key) || LAYOUT_ATTRIBUTES.has(key)) continue;
    const value = object[key];
    if (typeof value === "string") {
      if (out === undefined) out = {};
      out[key] = value;
    }
  }
  return out;
}

/** A text attribute of a Graphviz object, or undefined when it is absent or empty. */
function textOf(object: Json, key: string): string | undefined {
  const value = object[key];
  return typeof value === "string" && value !== "" ? value : undefined;
}

/** The name of the object at an index of the object list. An index with no object is a defect of the JSON text. */
function nameAt(objects: readonly Json[], index: unknown): string {
  const object = typeof index === "number" ? objects[index] : undefined;
  if (object === undefined || typeof object.name !== "string") throw malformed(`a reference to no object: ${String(index)}`);
  return object.name;
}

/**
 * Maps the `dot_json` text of Graphviz to the graph schema. In that text, the list `objects` holds each subgraph first,
 * then each node, and an edge names its two nodes by their index in the list. Each subgraph becomes one group. The
 * result holds no layout attribute and no internal name of Graphviz. The text never passes through unchanged.
 */
export function graphOfDotJson(text: string): GraphStructure {
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    throw malformed("a syntax error");
  }
  if (!isRecord(root)) throw malformed("no object at the top");
  const rawObjects = Array.isArray(root.objects) ? (root.objects as unknown[]) : [];
  const rawEdges = Array.isArray(root.edges) ? (root.edges as unknown[]) : [];
  for (let i = 0; i < rawObjects.length; i++) {
    if (!isRecord(rawObjects[i])) throw malformed("an item that is not an object");
  }
  for (let i = 0; i < rawEdges.length; i++) {
    if (!isRecord(rawEdges[i])) throw malformed("an item that is not an object");
  }
  const objects = rawObjects as Json[];
  const edgeRecords = rawEdges as Json[];
  const subgraphCount = typeof root._subgraph_cnt === "number" ? root._subgraph_cnt : 0;

  const nodes: GraphNode[] = [];
  const groups: GraphGroup[] = [];
  const parents = new Map<number, string>();
  const subLimit = Math.min(subgraphCount, objects.length);
  for (let index = 0; index < subLimit; index++) {
    const object = objects[index]!;
    const inner = Array.isArray(object.subgraphs) ? (object.subgraphs as unknown[]) : undefined;
    if (inner !== undefined && inner.length > 0) {
      const parentName = nameAt(objects, index);
      for (let j = 0; j < inner.length; j++) {
        const child = inner[j];
        if (typeof child === "number") parents.set(child, parentName);
      }
    }
  }

  for (let index = 0; index < objects.length; index++) {
    const object = objects[index]!;
    const id = nameAt(objects, index);
    const label = textOf(object, "label");
    const attributes = attributesOf(object);
    if (index >= subgraphCount) {
      const node: GraphNode = { id };
      if (label !== undefined && label !== DEFAULT_NODE_LABEL) node.label = label;
      if (attributes !== undefined) node.attributes = attributes;
      nodes.push(node);
      continue;
    }
    const parent = parents.get(index);
    const members = Array.isArray(object.nodes) ? (object.nodes as unknown[]) : [];
    const memberNames = new Array<string>(members.length);
    for (let j = 0; j < members.length; j++) {
      memberNames[j] = nameAt(objects, members[j]);
    }
    const group: GraphGroup = { id, nodes: memberNames };
    if (label !== undefined) group.label = label;
    if (parent !== undefined) group.parent = parent;
    if (attributes !== undefined) group.attributes = attributes;
    // Preserve exact field order: id, label?, parent?, nodes, attributes?
    groups.push(
      label !== undefined || parent !== undefined
        ? {
            id,
            ...(label === undefined ? {} : { label }),
            ...(parent === undefined ? {} : { parent }),
            nodes: memberNames,
            ...(attributes === undefined ? {} : { attributes }),
          }
        : group,
    );
  }

  const edges = new Array<GraphEdge>(edgeRecords.length);
  for (let i = 0; i < edgeRecords.length; i++) {
    const edge = edgeRecords[i]!;
    const label = textOf(edge, "label");
    const fromPort = textOf(edge, "tailport");
    const toPort = textOf(edge, "headport");
    const attributes = attributesOf(edge);
    const out: GraphEdge = {
      from: nameAt(objects, edge.tail),
      to: nameAt(objects, edge.head),
    };
    if (label !== undefined) out.label = label;
    if (fromPort !== undefined) out.fromPort = fromPort;
    if (toPort !== undefined) out.toPort = toPort;
    if (attributes !== undefined) out.attributes = attributes;
    edges[i] = out;
  }

  const name = textOf(root, "name");
  const result: GraphStructure = {
    schema: "graph",
    version: STRUCTURE_VERSION,
    source: "dot",
    ...(name === undefined || ANONYMOUS_GRAPH.test(name) ? {} : { name }),
    directed: root.directed === true,
    nodes,
    edges,
    groups,
  };
  return result;
}

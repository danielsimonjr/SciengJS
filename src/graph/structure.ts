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
  const entries = Object.entries(object).filter(
    ([key, value]) => typeof value === "string" && !OWN_KEYS.has(key) && !LAYOUT_ATTRIBUTES.has(key) && !key.startsWith("_"),
  ) as [string, string][];
  return entries.length === 0 ? undefined : Object.fromEntries(entries);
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
  const objects = Array.isArray(root.objects) ? (root.objects as unknown[]) : [];
  const rawEdges = Array.isArray(root.edges) ? (root.edges as unknown[]) : [];
  if (!objects.every(isRecord) || !rawEdges.every(isRecord)) throw malformed("an item that is not an object");
  const subgraphCount = typeof root._subgraph_cnt === "number" ? root._subgraph_cnt : 0;

  const nodes: GraphNode[] = [];
  const groups: GraphGroup[] = [];
  const parents = new Map<number, string>();
  objects.slice(0, subgraphCount).forEach((object, index) => {
    const inner = Array.isArray(object.subgraphs) ? (object.subgraphs as unknown[]) : [];
    for (const child of inner) if (typeof child === "number") parents.set(child, nameAt(objects, index));
  });
  objects.forEach((object, index) => {
    const id = nameAt(objects, index);
    const label = textOf(object, "label");
    const attributes = attributesOf(object);
    if (index >= subgraphCount) {
      nodes.push({ id, ...(label === undefined || label === DEFAULT_NODE_LABEL ? {} : { label }), ...(attributes === undefined ? {} : { attributes }) });
      return;
    }
    const parent = parents.get(index);
    const members = Array.isArray(object.nodes) ? (object.nodes as unknown[]) : [];
    groups.push({
      id,
      ...(label === undefined ? {} : { label }),
      ...(parent === undefined ? {} : { parent }),
      nodes: members.map((member) => nameAt(objects, member)),
      ...(attributes === undefined ? {} : { attributes }),
    });
  });

  const edges: GraphEdge[] = rawEdges.map((edge) => {
    const label = textOf(edge, "label");
    const fromPort = textOf(edge, "tailport");
    const toPort = textOf(edge, "headport");
    const attributes = attributesOf(edge);
    return {
      from: nameAt(objects, edge.tail),
      to: nameAt(objects, edge.head),
      ...(label === undefined ? {} : { label }),
      ...(fromPort === undefined ? {} : { fromPort }),
      ...(toPort === undefined ? {} : { toPort }),
      ...(attributes === undefined ? {} : { attributes }),
    };
  });

  const name = textOf(root, "name");
  return {
    schema: "graph",
    version: STRUCTURE_VERSION,
    source: "dot",
    ...(name === undefined || ANONYMOUS_GRAPH.test(name) ? {} : { name }),
    directed: root.directed === true,
    nodes,
    edges,
    groups,
  };
}

/** The structure output of the network stage: the model of a GraphML or GEXF file in the graph schema. */
import { STRUCTURE_VERSION, type GraphEdge, type GraphGroup, type GraphNode, type GraphStructure } from "../structure/types.ts";
import { edgeLabel, nodeLabel } from "./labels.ts";
import type { NetworkGraph, NetworkNode } from "./model.ts";

/** The attributes of a node or an edge as an object, or nothing when the map is empty. A name of the file is an own property. */
function attributesOf(attributes: ReadonlyMap<string, string>): { attributes?: Record<string, string> } {
  return attributes.size === 0 ? {} : { attributes: Object.fromEntries(attributes) as Record<string, string> };
}

/**
 * Maps a network model to the graph schema. `labelAttribute` is the result of `selectLabel`. A node with a nested
 * graph is one node of the kind `group` and one group with the same id. The group lists each node inside it.
 */
export function networkToGraph(graph: NetworkGraph, labelAttribute: string | undefined): GraphStructure {
  const nodes: GraphNode[] = [];
  const groups: GraphGroup[] = [];
  const ids: string[] = [];

  /** Writes the nodes of one level, and adds the id of each node to each open group. The XML reader bounds the depth. */
  const write = (list: NetworkNode[], open: GraphGroup[]): void => {
    for (const node of list) {
      ids[node.key] = node.id;
      const label = nodeLabel(node, labelAttribute);
      const inner = node.nodes;
      const group = inner !== undefined && inner.length > 0;
      nodes.push({ id: node.id, ...(label === undefined ? {} : { label }), ...(group ? { kind: "group" } : {}), ...attributesOf(node.attributes), line: node.line });
      for (const around of open) around.nodes.push(node.id);
      if (!group) continue;
      const parent = open[open.length - 1];
      const entry: GraphGroup = { id: node.id, ...(label === undefined ? {} : { label }), ...(parent === undefined ? {} : { parent: parent.id }), nodes: [] };
      groups.push(entry);
      write(inner!, [...open, entry]);
    }
  };
  write(graph.nodes, []);

  const edges: GraphEdge[] = graph.edges.map((edge) => {
    const label = edgeLabel(edge);
    return {
      from: ids[edge.source]!,
      to: ids[edge.target]!,
      ...(label === undefined ? {} : { label }),
      ...(edge.direction === graph.direction ? {} : { kind: edge.direction }),
      ...attributesOf(edge.attributes),
      line: edge.line,
    };
  });

  return { schema: "graph", version: STRUCTURE_VERSION, source: graph.format, directed: graph.direction !== "undirected", nodes, edges, groups };
}

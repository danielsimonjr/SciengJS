/**
 * The DOT writer of the Modelica stage. Each identifier of the DOT text is a number that the engine makes. Each text
 * of the source goes into a quoted DOT string through `escapeDot` or `escapeRecord`, so no text can end its string or
 * add an attribute. Graphviz reads an entity reference in a label, so each `&` goes in as `&amp;`.
 */
import { escapeDot, escapeRecord } from "../graph/text.ts";
import type { LayoutEngine } from "../graph/dot.ts";
import type { GraphNode, GraphStructure } from "../structure/types.ts";
import { placementFactor, type PlacedBox } from "./layout.ts";

/** The DOT text of one view, the layout engine that draws it and the warnings of the writer. */
export interface ModelicaDot {
  dot: string;
  engine: LayoutEngine;
  warnings: string[];
}

/** The warning of a placement layout that cannot separate each two components. */
export const OVERLAP_WARNING = "the placement layout shows components one on the other, because their positions are equal or too near";

/** The estimated width of one character of a label, in points. */
const CHAR_WIDTH = 8;
/** The estimated space around the text of a node, in points. */
const NODE_PAD = 48;
/** The estimated height of a node, in points, with the space to the next node. */
const NODE_HEIGHT = 60;
/** The points of one inch. Graphviz reads a fixed position in inches. */
const POINTS_PER_INCH = 72;

const quoted = (text: string): string => `"${escapeDot(text).replace(/&/g, "&amp;")}"`;
const field = (text: string): string => escapeRecord(text).replace(/&/g, "&amp;");
const dashed = (node: GraphNode): string => (node.kind === "undeclared" || node.kind === "external" ? ", style=dashed" : "");

/** The record label of a node of the connection view: the label, then one field for each port when `withPorts` is true. */
function recordLabel(node: GraphNode, withPorts: boolean): string {
  const ports = withPorts ? (node.members ?? []).map((port, index) => `<p${index}> ${field(port)}`) : [];
  return ports.length === 0 ? `"{${field(node.label!)}}"` : `"{${field(node.label!)}|{${ports.join("|")}}}"`;
}

/** The estimated box of a node of the placement layout at its centre of the source. The node shows its label only. */
function estimatedBox(node: GraphNode): PlacedBox {
  return { x: Number(node.attributes!.x), y: Number(node.attributes!.y), width: NODE_PAD + CHAR_WIDTH * node.label!.length, height: NODE_HEIGHT };
}

/** A position in inches with not more than four decimals. */
const inches = (points: number): string => String(Number((points / POINTS_PER_INCH).toFixed(4)));

/**
 * The connection view. Without `placement`, the class is a cluster and the layout engine `dot` sets each position. A
 * node has one field for each port, and a line ends at that field. With `placement`, each node has the fixed position
 * of its centre times the factor, and `neato` draws the nodes there. A line then ends at the border of the node, and
 * the two ports are labels at the ends of the line, because `neato` does not cut a line at a field.
 */
function connections(graph: GraphStructure, placement: boolean, out: string[], warnings: string[]): void {
  const index = new Map(graph.nodes.map((node, i) => [node.id, i]));
  const pad = placement ? "  " : "    ";
  out.push("  node [shape=record];");
  let scale = 1;
  if (placement) {
    const result = placementFactor(graph.nodes.map(estimatedBox));
    scale = result.factor;
    if (result.overlap) warnings.push(OVERLAP_WARNING);
    out.push(`  label=${quoted(graph.name!)};`, "  labelloc=t;", "  overlap=true;", "  edge [fontsize=10];");
  } else {
    out.push("  subgraph cluster_0 {", `    label=${quoted(graph.name!)};`);
  }
  for (const [i, node] of graph.nodes.entries()) {
    const pos = placement ? `, pos="${inches(Number(node.attributes!.x) * scale)},${inches(Number(node.attributes!.y) * scale)}!"` : "";
    out.push(`${pad}n${i} [label=${recordLabel(node, !placement)}${dashed(node)}${pos}];`);
  }
  if (!placement) out.push("  }");
  const end = (id: string, port: string | undefined): string => {
    const node = graph.nodes[index.get(id)!]!;
    return placement || port === undefined ? `n${index.get(id)}` : `n${index.get(id)}:p${node.members!.indexOf(port)}`;
  };
  for (const edge of graph.edges) {
    const attributes: string[] = [];
    if (placement && edge.fromPort !== undefined) attributes.push(`taillabel=${quoted(edge.fromPort)}`);
    if (placement && edge.toPort !== undefined) attributes.push(`headlabel=${quoted(edge.toPort)}`);
    if (edge.attributes?.conditional === "true") attributes.push("style=dashed");
    out.push(`  ${end(edge.from, edge.fromPort)} -- ${end(edge.to, edge.toPort)}${attributes.length === 0 ? "" : ` [${attributes.join(", ")}]`};`);
  }
}

/** The inheritance view and the package view: each node is a box with its kind and its label. */
function boxes(graph: GraphStructure, rankdir: string, arrow: string, out: string[]): void {
  const index = new Map(graph.nodes.map((node, i) => [node.id, i]));
  out.push(`  rankdir=${rankdir};`, "  node [shape=box];");
  for (const [i, node] of graph.nodes.entries()) {
    out.push(`  n${i} [label="${node.kind}\\n${quoted(node.label!).slice(1)}${dashed(node)}];`);
  }
  for (const edge of graph.edges) out.push(`  n${index.get(edge.from)} -> n${index.get(edge.to)} [${arrow}];`);
}

/**
 * Builds the DOT text of one view from its graph. `placement` selects the placement layout of the connection view:
 * then each node must have the attributes `x` and `y`.
 */
export function modelicaToDot(graph: GraphStructure, placement: boolean): ModelicaDot {
  const warnings: string[] = [];
  const out: string[] = [];
  if (graph.diagram === "connections") connections(graph, placement, out, warnings);
  else if (graph.diagram === "inheritance") boxes(graph, "BT", "arrowhead=empty", out);
  else boxes(graph, "LR", "dir=both, arrowtail=diamond, arrowhead=none", out);
  const head = graph.diagram === "connections" ? "graph modelica {" : "digraph modelica {";
  return { dot: [head, ...out, "}", ""].join("\n"), engine: placement ? "neato" : "dot", warnings };
}

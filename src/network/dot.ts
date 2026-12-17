/**
 * The DOT writer of the network stage. Each identifier of the DOT text is a number of the engine. Each label of the
 * file goes into a quoted DOT string through `escapeDot`, so no label can end its string or add an attribute.
 */
import { escapeDot } from "../graph/text.ts";
import { edgeLabel, nodeLabel } from "./labels.ts";
import type { NetworkGraph, NetworkNode } from "./model.ts";
import type { NetworkLayout, RankDirection } from "./options.ts";

/** What the DOT writer needs beside the model. */
export interface NetworkDotOptions {
  layout: NetworkLayout;
  /** The node attribute to show, from `selectLabel`. */
  labelAttribute?: string | undefined;
  rankdir?: RankDirection | undefined;
}

/** The DOT text of a model, and the warnings of the writer. */
export interface NetworkDot {
  dot: string;
  warnings: string[];
}

/** The engines that draw each cluster of a DOT text. */
const CLUSTER_LAYOUTS: ReadonlySet<NetworkLayout> = new Set(["dot", "fdp"]);

/**
 * The `overlap` attribute of each engine that puts nodes on top of each other by default, or whose default names a
 * method that the Graphviz build does not have.
 */
const OVERLAP: Partial<Record<NetworkLayout, string>> = { neato: "scale", twopi: "scale", fdp: '"9:scale"' };

/** The line width of the smallest weight and of the largest weight. */
const MIN_WIDTH = 1;
const MAX_WIDTH = 4;

/** A finite decimal number, as a weight of a file writes it. */
const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/**
 * A quoted DOT string of a label of the file. A line end of the label is a line end of the drawing, and a tab is a
 * space. Graphviz reads an entity reference in a label, so each `&` goes in as `&amp;`.
 */
function quoted(text: string): string {
  return `"${escapeDot(text).replace(/&/g, "&amp;").replace(/\r\n?|\n/g, "\\n").replace(/\t/g, " ")}"`;
}

/** The weight of a text, or undefined when the text is not a finite decimal number. */
export function weightOf(text: string): number | undefined {
  const value = DECIMAL.test(text) ? Number(text) : Number.NaN;
  return Number.isFinite(value) ? value : undefined;
}

/**
 * The line width of each weight: from MIN_WIDTH for the smallest weight to MAX_WIDTH for the largest weight, in a
 * straight line, with two decimal places. An absent weight has no width. When each weight is the same, no weight has a width.
 */
export function lineWidths(weights: readonly (number | undefined)[]): (number | undefined)[] {
  let low = Infinity;
  let high = -Infinity;
  for (const weight of weights) {
    if (weight === undefined) continue;
    if (weight < low) low = weight;
    if (weight > high) high = weight;
  }
  // The halves keep the span finite when the two weights are near the largest number, with opposite signs. The
  // division comes before the multiplication for the same reason.
  const span = high / 2 - low / 2;
  if (!(span > 0)) return weights.map(() => undefined);
  return weights.map((weight) => (weight === undefined ? undefined : Math.round((MIN_WIDTH + (MAX_WIDTH - MIN_WIDTH) * ((weight / 2 - low / 2) / span)) * 100) / 100));
}

/** Builds the DOT source of a network model. */
export function networkToDot(graph: NetworkGraph, options: NetworkDotOptions): NetworkDot {
  const warnings: string[] = [];
  const { layout } = options;
  // A DOT graph has one edge operator. One edge with a direction makes it a digraph, and each other edge gets no arrow.
  const directed = graph.edges.length === 0 ? graph.direction !== "undirected" : graph.edges.some((edge) => edge.direction !== "undirected");
  const out = [`${directed ? "digraph" : "graph"} network {`];
  if (layout === "dot") out.push("  compound=true;");
  if (options.rankdir !== undefined) out.push(`  rankdir=${options.rankdir};`);
  const overlap = OVERLAP[layout];
  if (overlap !== undefined) out.push(`  overlap=${overlap};`);
  out.push("  node [fontsize=11];", "  edge [fontsize=10, arrowsize=0.8];");

  const clusters = CLUSTER_LAYOUTS.has(layout);
  let flat = 0;
  /** The end of an edge at a node: the node, or the first node of its nested graph with the name of the cluster. */
  const ends = new Map<number, { node: string; cluster?: string }>();
  const label = (node: NetworkNode): string => quoted(nodeLabel(node, options.labelAttribute) ?? node.id);
  /** Writes the nodes of one level and returns the DOT name of its first node. The XML reader bounds the depth of this walk. */
  const write = (nodes: NetworkNode[], indent: string): string => {
    for (const node of nodes) {
      const inner = node.nodes;
      if (inner === undefined || inner.length === 0) {
        out.push(`${indent}n${node.key} [label=${label(node)}];`);
        ends.set(node.key, { node: `n${node.key}` });
      } else if (clusters) {
        out.push(`${indent}subgraph cluster_${node.key} {`, `${indent}  fontsize=12;`, `${indent}  label=${label(node)};`);
        const first = write(inner, `${indent}  `);
        ends.set(node.key, layout === "dot" ? { node: first, cluster: `cluster_${node.key}` } : { node: first });
        out.push(`${indent}}`);
      } else {
        flat += 1;
        ends.set(node.key, { node: write(inner, indent) });
      }
    }
    return ends.get(nodes[0]!.key)!.node;
  };
  if (graph.nodes.length > 0) write(graph.nodes, "  ");
  if (flat > 0) warnings.push(`the layout ${layout} draws no cluster; ${flat} nested graph${flat === 1 ? " has" : "s have"} no border`);

  const texts = graph.edges.map((edge) => edge.attributes.get("weight"));
  const weights = texts.map((text) => (text === undefined ? undefined : weightOf(text)));
  const bad = texts.flatMap((text, index) => (text !== undefined && weights[index] === undefined ? [graph.edges[index]!.line] : []));
  if (bad.length > 0) warnings.push(`line ${bad[0]}: the weight of an edge is not a finite decimal number (${bad.length} in the file); the line has the width 1`);
  const widths = lineWidths(weights);

  const operator = directed ? "->" : "--";
  graph.edges.forEach((edge, index) => {
    const tail = ends.get(edge.source)!;
    const head = ends.get(edge.target)!;
    const attributes: string[] = [];
    const text = edgeLabel(edge);
    if (text !== undefined) attributes.push(`label=${quoted(text)}`);
    const width = widths[index];
    if (width !== undefined) attributes.push(`penwidth=${width}`);
    if (directed && edge.direction === "undirected") attributes.push("dir=none");
    if (edge.direction === "mutual") attributes.push("dir=both");
    if (tail.cluster !== undefined) attributes.push(`ltail=${tail.cluster}`);
    if (head.cluster !== undefined) attributes.push(`lhead=${head.cluster}`);
    out.push(`  ${tail.node} ${operator} ${head.node}${attributes.length === 0 ? "" : ` [${attributes.join(", ")}]`};`);
  });
  out.push("}");
  return { dot: `${out.join("\n")}\n`, warnings };
}

/**
 * The DOT writer of the BPMN stage. Each identifier of the DOT text is a number of the engine. Each name of the file
 * goes into a quoted DOT string through `escapeDot`, so no name can end its string or add an attribute.
 */
import { escapeDot } from "../graph/text.ts";
import type { BpmnModel, BpmnNode } from "./model.ts";

/**
 * A quoted DOT string of a name of the file. A line end of the name is a line end of the label, and a tab is a space.
 * Graphviz reads an entity reference in a label, so each `&` of a name goes in as `&amp;` and the label shows the name
 * as the file has it.
 */
function quoted(text: string): string {
  return `"${escapeDot(text).replace(/&/g, "&amp;").replace(/\r\n?|\n/g, "\\n").replace(/\t/g, " ")}"`;
}

/** The attribute of the label next to an event or a gateway. An element with no name has no label. */
function sideLabel(name: string): string {
  return name === "" ? "" : `, xlabel=${quoted(name)}`;
}

/** Whether the node is a cluster: a sub-process that holds a drawn element. */
function isCluster(node: BpmnNode): boolean {
  return node.nodes !== undefined && node.nodes.length > 0;
}

/** The DOT statement of one element that is not a cluster. */
function nodeLine(node: BpmnNode): string {
  const id = `n${node.key}`;
  switch (node.kind) {
    case "task":
      return `${id} [shape=box, style=rounded, label=${quoted(node.name)}];`;
    case "call":
      return `${id} [shape=box, style=rounded, penwidth=3, label=${quoted(node.name)}];`;
    case "subprocess":
      return `${id} [shape=box, style=rounded, label=${quoted(node.name === "" ? "[+]" : `${node.name}\n[+]`)}];`;
    case "start":
      return `${id} [shape=circle, fixedsize=true, width=0.4, label=""${sideLabel(node.name)}];`;
    case "end":
      return `${id} [shape=circle, fixedsize=true, width=0.4, penwidth=3, label=""${sideLabel(node.name)}];`;
    case "intermediate":
      return `${id} [shape=doublecircle, fixedsize=true, width=0.34, label=""${sideLabel(node.name)}];`;
    case "gateway":
      return `${id} [shape=diamond, fixedsize=true, width=0.6, height=0.6, fontsize=14, label="${node.marker}"${sideLabel(node.name)}];`;
  }
}

/** Builds the DOT source of a BPMN model. The drawing goes from left to right. */
export function bpmnToDot(model: BpmnModel): string {
  const out = ["digraph bpmn {", "  rankdir=LR;", "  compound=true;", "  node [fontsize=11];", "  edge [fontsize=10, arrowsize=0.8];"];
  if (model.name !== "") out.push(`  label=${quoted(model.name)};`, "  labelloc=t;");

  /** The end of an edge at a node: the node, or an element in its cluster with the name of the cluster. */
  const ends = new Map<number, { node: string; cluster?: string }>();
  const write = (nodes: BpmnNode[], indent: string): string => {
    for (const node of nodes) {
      if (!isCluster(node)) {
        out.push(`${indent}${nodeLine(node)}`);
        ends.set(node.key, { node: `n${node.key}` });
        continue;
      }
      out.push(`${indent}subgraph cluster_${node.key} {`, `${indent}  style=rounded;`, `${indent}  fontsize=12;`, `${indent}  label=${quoted(node.name)};`);
      ends.set(node.key, { node: write(node.nodes!, `${indent}  `), cluster: `cluster_${node.key}` });
      out.push(`${indent}}`);
    }
    return ends.get(nodes[0]!.key)!.node;
  };
  write(model.nodes, "  ");

  const edge = (from: number, to: number, attributes: string[]): void => {
    const tail = ends.get(from)!;
    const head = ends.get(to)!;
    if (tail.cluster !== undefined) attributes.push(`ltail=${tail.cluster}`);
    if (head.cluster !== undefined) attributes.push(`lhead=${head.cluster}`);
    out.push(`  ${tail.node} -> ${head.node}${attributes.length === 0 ? "" : ` [${attributes.join(", ")}]`};`);
  };
  for (const flow of model.flows) edge(flow.source, flow.target, flow.name === "" ? [] : [`label=${quoted(flow.name)}`]);
  for (const attachment of model.attachments) edge(attachment.host, attachment.event, ["style=dotted", "arrowhead=none"]);
  out.push("}");
  return `${out.join("\n")}\n`;
}

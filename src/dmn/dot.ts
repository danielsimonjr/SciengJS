/**
 * The DOT writer of the DMN requirements diagram. Each identifier of the DOT text is a number of the engine. Each name
 * of the file goes into a quoted DOT string through `escapeDot`, so no name can end its string or add an attribute.
 */
import { escapeDot } from "../graph/text.ts";
import type { DmnModel, DmnNodeKind, DmnRequirementKind } from "./model.ts";

/** The Graphviz shape of each node kind. An octagon is a box with four cut corners, and a note is a sheet with a folded corner. */
const SHAPES: Readonly<Record<DmnNodeKind, string>> = {
  decision: "box",
  input: "oval",
  knowledge: "octagon",
  source: "note",
};

/** The edge attributes of each requirement kind. An information requirement has the default line and arrowhead. */
const LINES: Readonly<Record<DmnRequirementKind, string>> = {
  information: "",
  knowledge: " [style=dashed, arrowhead=open]",
  authority: " [style=dashed, arrowhead=dot]",
};

/**
 * A quoted DOT string of a name of the file. A line end of the name is a line end of the label, and a tab is a space.
 * Graphviz reads an entity reference in a label, so each `&` of a name goes in as `&amp;` and the label shows the name
 * as the file has it.
 */
function quoted(text: string): string {
  return `"${escapeDot(text).replace(/&/g, "&amp;").replace(/\r\n?|\n/g, "\\n").replace(/\t/g, " ")}"`;
}

/**
 * Builds the DOT source of the requirements diagram of a DMN model. An edge goes from the node that is necessary to the
 * node that needs it. The drawing goes from the bottom to the top, so a decision is above what it needs.
 */
export function dmnToDot(model: DmnModel): string {
  const out = ["digraph dmn {", "  rankdir=BT;", "  node [fontsize=11];", "  edge [arrowsize=0.8];"];
  if (model.name !== "") out.push(`  label=${quoted(model.name)};`, "  labelloc=t;");
  for (const node of model.nodes) out.push(`  n${node.key} [shape=${SHAPES[node.kind]}, label=${quoted(node.name)}];`);
  for (const requirement of model.requirements) out.push(`  n${requirement.from} -> n${requirement.to}${LINES[requirement.kind]};`);
  out.push("}");
  return `${out.join("\n")}\n`;
}

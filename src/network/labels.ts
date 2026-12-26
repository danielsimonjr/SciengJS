/** The label selection of the network stage: the attribute that each node shows, and the length limit of a label. */
import { RenderError } from "../errors.ts";
import { shownName } from "../xml/strict.ts";
import { MAX_NETWORK_LABEL, type NetworkEdge, type NetworkGraph, type NetworkNode } from "./model.ts";

/** The attribute names that a node shows when the option `label` is absent, in the order of the search. */
const DEFAULT_LABELS = ["label", "name"];

/** The value of the option `label` that selects the id of each node. */
const ID = "id";

/** The value of the label attribute of a node, or undefined when the node has no value or an empty value. */
export function nodeLabel(node: NetworkNode, attribute: string | undefined): string | undefined {
  const value = attribute === undefined ? undefined : node.attributes.get(attribute);
  return value === undefined || value === "" ? undefined : value;
}

/** The label of an edge: its attribute `label`, or undefined when the edge has no value or an empty value. */
export function edgeLabel(edge: NetworkEdge): string | undefined {
  const value = edge.attributes.get("label");
  return value === undefined || value === "" ? undefined : value;
}

/** Rejects with E_LIMIT when a label is longer than the limit. */
function checkLength(what: string, text: string, line: number): void {
  if (text.length > MAX_NETWORK_LABEL) {
    throw new RenderError("E_LIMIT", `line ${line}: the label of the ${what} is longer than ${MAX_NETWORK_LABEL} characters`, { limit: "unregistered", line });
  }
}

/**
 * Selects the node attribute that the drawing shows, and checks the length of each label. The result is the name of
 * the attribute, or undefined when each node shows its id. `option` is the option `label` of the request.
 */
export function selectLabel(graph: NetworkGraph, option?: string): string | undefined {
  const declared = graph.nodeAttributes;
  let attribute: string | undefined;
  if (option === undefined) attribute = DEFAULT_LABELS.find((name) => declared.includes(name));
  else if (declared.includes(option)) attribute = option;
  else if (option !== ID) {
    const names = declared.slice(0, 8).map((name) => `"${shownName(name)}"`);
    const list = declared.length === 0 ? "the file declares no node attribute" : `the file declares ${names.join(", ")}${declared.length > names.length ? " and more" : ""}`;
    throw new RenderError("E_INPUT", `the option label names no node attribute of the file: "${shownName(option)}"; ${list}`);
  }

  // The stack holds lists, not nodes, so its depth is the depth of the nesting.
  const stack: NetworkNode[][] = [graph.nodes];
  for (let list = stack.pop(); list !== undefined; list = stack.pop()) {
    for (const node of list) {
      checkLength("node", nodeLabel(node, attribute) ?? node.id, node.line);
      if (node.nodes !== undefined) stack.push(node.nodes);
    }
  }
  for (const edge of graph.edges) checkLength("edge", edgeLabel(edge) ?? "", edge.line);
  return attribute;
}

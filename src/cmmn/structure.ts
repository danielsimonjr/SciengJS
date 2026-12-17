import { STRUCTURE_VERSION, type GraphEdge, type GraphGroup, type GraphNode, type GraphStructure } from "../structure/types.ts";
import { arrowLabel } from "./dot.ts";
import type { CmmnItem, CmmnModel } from "./model.ts";

/** The id of an item in the structure: the id of the file, or an id with the number of the item in the order of the drawing. */
function nodeId(item: CmmnItem): string {
  return item.id === "" ? `[item ${item.key + 1}]` : item.id;
}

/**
 * The graph of a case plan model. The case plan model, each plan item and each case file item is a node. The case plan
 * model and each stage with a plan item is also a group with the same id. Each arrow is an edge of the kind `entry` or
 * `exit`. A criterion of a sentry with no on part is an edge from its element to the same element.
 */
export function cmmnToGraph(model: CmmnModel): GraphStructure {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const groups: GraphGroup[] = [];
  const ids: string[] = [];

  /** Adds the node of the item and of each item inside it, and returns the ids of the items inside. */
  const walk = (item: CmmnItem, parent: string | undefined): string[] => {
    const id = nodeId(item);
    ids[item.key] = id;
    const attributes: Record<string, string> = {};
    if (item.required) attributes.required = "true";
    if (item.repetition) attributes.repetition = "true";
    if (item.manualActivation) attributes.manualActivation = "true";
    if (item.autoComplete) attributes.autoComplete = "true";
    if (item.definition !== "") attributes.definition = item.definition;
    nodes.push({ id, ...(item.name === "" ? {} : { label: item.name }), kind: item.kind, ...(Object.keys(attributes).length === 0 ? {} : { attributes }), line: item.line });
    if (item.children.length === 0) return [];
    const group: GraphGroup = { id, ...(parent === undefined ? {} : { parent }), nodes: [] };
    groups.push(group);
    for (const child of item.children) group.nodes.push(nodeId(child), ...walk(child, id));
    return group.nodes;
  };
  walk(model.plan, undefined);

  for (const arrow of model.arrows) {
    const label = arrowLabel(arrow.event, arrow.condition);
    const attributes: Record<string, string> = {};
    if (arrow.event !== "") attributes.event = arrow.event;
    if (arrow.condition !== "") attributes.condition = arrow.condition;
    attributes.sentry = arrow.sentry;
    if (arrow.source === undefined) attributes.onPart = "none";
    edges.push({
      from: ids[arrow.source ?? arrow.target]!,
      to: ids[arrow.target]!,
      ...(label === "" ? {} : { label }),
      kind: arrow.exit ? "exit" : "entry",
      attributes,
      line: arrow.line,
    });
  }
  return { schema: "graph", version: STRUCTURE_VERSION, source: "cmmn", ...(model.plan.name === "" ? {} : { name: model.plan.name }), diagram: "case", direction: "TB", directed: true, nodes, edges, groups };
}

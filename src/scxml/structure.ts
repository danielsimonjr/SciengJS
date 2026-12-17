import { STRUCTURE_VERSION, type GraphEdge, type GraphGroup, type GraphNode, type GraphStructure } from "../structure/types.ts";
import { transitionLabel } from "./dot.ts";
import type { ScxmlModel, ScxmlState } from "./model.ts";

/** The id of the initial node of the chart. An id of the file holds no blank, so no state has this id. */
export const CHART_INITIAL = "[chart initial]";

/** The id of a state in the structure: the id of the file, or an id with the number of the state in document order. */
function nodeId(state: ScxmlState): string {
  return state.id === "" ? `[state ${state.key + 1}]` : state.id;
}

/** The id of the initial node of a compound state. */
function initialId(state: ScxmlState): string {
  return `[initial] ${nodeId(state)}`;
}

/**
 * The graph of a state chart. Each state is a node, and each initial dot is a node of the kind `initial`. Each state
 * with a child state is also a group with the same id. Each arrow is an edge of the kind `transition` or `initial`.
 * A transition with no target is an edge from its state to the same state, with the attribute `targetless`.
 */
export function scxmlToGraph(model: ScxmlModel): GraphStructure {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const groups: GraphGroup[] = [];
  const byKey: ScxmlState[] = [];
  const index = (states: ScxmlState[]): void => {
    for (const state of states) {
      byKey[state.key] = state;
      index(state.children);
    }
  };
  index(model.states);
  const idOf = (key: number): string => nodeId(byKey[key]!);

  if (model.initial.length > 0) nodes.push({ id: CHART_INITIAL, kind: "initial" });
  for (const to of model.initial) edges.push({ from: CHART_INITIAL, to: idOf(to), kind: "initial" });

  /** Adds the nodes of the states and returns the id of each added node. A group holds the ids of each node inside it. */
  const walk = (states: ScxmlState[], parent: string | undefined): string[] => {
    const added: string[] = [];
    for (const state of states) {
      const id = nodeId(state);
      const attributes: Record<string, string> = {};
      if (state.kind === "history") attributes.type = state.deep ? "deep" : "shallow";
      if (state.entry) attributes.entry = "true";
      if (state.exit) attributes.exit = "true";
      nodes.push({ id, ...(state.id === "" ? {} : { label: state.id }), kind: state.kind, ...(Object.keys(attributes).length === 0 ? {} : { attributes }), line: state.line });
      added.push(id);
      if (state.children.length === 0) continue;
      const group: GraphGroup = { id, ...(parent === undefined ? {} : { parent }), nodes: [], attributes: { kind: state.kind } };
      groups.push(group);
      if (state.initial.length > 0) {
        nodes.push({ id: initialId(state), kind: "initial" });
        group.nodes.push(initialId(state));
        for (const to of state.initial) edges.push({ from: initialId(state), to: idOf(to), kind: "initial", line: state.line });
      }
      group.nodes.push(...walk(state.children, id));
      added.push(...group.nodes);
    }
    return added;
  };
  walk(model.states, undefined);

  for (const transition of model.transitions) {
    const label = transitionLabel(transition.event, transition.cond);
    const attributes: Record<string, string> = {};
    if (transition.event !== "") attributes.event = transition.event;
    if (transition.cond !== "") attributes.cond = transition.cond;
    if (transition.type !== undefined) attributes.type = transition.type;
    const targetless = transition.targets.length === 0;
    if (targetless) attributes.targetless = "true";
    for (const to of targetless ? [transition.source] : transition.targets) {
      edges.push({
        from: idOf(transition.source),
        to: idOf(to),
        ...(label === "" ? {} : { label }),
        kind: "transition",
        ...(Object.keys(attributes).length === 0 ? {} : { attributes: { ...attributes } }),
        line: transition.line,
      });
    }
  }
  return { schema: "graph", version: STRUCTURE_VERSION, source: "scxml", ...(model.name === "" ? {} : { name: model.name }), diagram: "state", direction: "TB", directed: true, nodes, edges, groups };
}

import { RenderError } from "../errors.ts";
import {
  STRUCTURE_VERSION,
  type GraphEdge,
  type GraphNode,
  type GraphStructure,
  type SequenceMessage,
  type SequenceNote,
  type SequenceStructure,
} from "../structure/types.ts";
import { parseClassDiagram, type ClassModel } from "./class.ts";
import { prepare } from "./common.ts";
import { parseSequenceDiagram, type SeqEvent, type SequenceModel } from "./sequence.ts";
import { parseStateDiagram, type StateModel } from "./state.ts";

/** The id of the start node of a state diagram. The text `[*]` is not a state id of the grammar, so no state has this id. */
export const STATE_START = "[*]start";
/** The id of the end node of a state diagram. */
export const STATE_END = "[*]end";

/** The graph of a parsed class diagram: each class is a node with its member rows, and each relation is an edge. */
export function classToGraph(model: ClassModel): GraphStructure {
  const nodes: GraphNode[] = model.classes.map((cls) => ({
    id: cls.name,
    ...(cls.members.length === 0 ? {} : { members: [...cls.members] }),
    ...(cls.generic === undefined ? {} : { attributes: { generic: cls.generic } }),
    line: cls.line,
  }));
  const edges: GraphEdge[] = model.relations.map((rel) => ({
    from: rel.from,
    to: rel.to,
    ...(rel.label === undefined ? {} : { label: rel.label }),
    kind: rel.token,
    ...(rel.fromCardinality === undefined ? {} : { fromLabel: rel.fromCardinality }),
    ...(rel.toCardinality === undefined ? {} : { toLabel: rel.toCardinality }),
    attributes: { tail: rel.arrow.tail, head: rel.arrow.head, stroke: rel.arrow.dashed ? "dashed" : "solid" },
    line: rel.line,
  }));
  return { schema: "graph", version: STRUCTURE_VERSION, source: "mermaid", diagram: "class", direction: model.direction, directed: true, nodes, edges, groups: [] };
}

/**
 * The graph of a parsed state diagram: each state is a node and each transition is an edge. A transition from `[*]`
 * starts at the start node, and a transition to `[*]` ends at the end node. A diagram has each of these two nodes
 * only when a transition uses it.
 */
export function stateToGraph(model: StateModel): GraphStructure {
  const nodes: GraphNode[] = [];
  if (model.transitions.some((transition) => transition.from === "[*]")) nodes.push({ id: STATE_START, kind: "start" });
  if (model.transitions.some((transition) => transition.to === "[*]")) nodes.push({ id: STATE_END, kind: "end" });
  for (const state of model.states) nodes.push({ id: state.id, label: state.label, line: state.line });
  const edges: GraphEdge[] = model.transitions.map((transition) => ({
    from: transition.from === "[*]" ? STATE_START : transition.from,
    to: transition.to === "[*]" ? STATE_END : transition.to,
    ...(transition.label === undefined ? {} : { label: transition.label }),
    line: transition.line,
  }));
  return { schema: "graph", version: STRUCTURE_VERSION, source: "mermaid", diagram: "state", direction: model.direction, directed: true, nodes, edges, groups: [] };
}

/**
 * The structure of a parsed sequence diagram. The messages and the notes are in the order of the source. A message
 * inside a block names each block around it, the outer block first. An activation is not part of the output.
 */
export function sequenceToStructure(model: SequenceModel): SequenceStructure {
  const messages: SequenceMessage[] = [];
  const notes: SequenceNote[] = [];
  const walk = (events: readonly SeqEvent[], blocks: NonNullable<SequenceMessage["blocks"]>): void => {
    for (const event of events) {
      if (event.kind === "message") {
        messages.push({
          from: event.from,
          to: event.to,
          text: event.text,
          token: event.token,
          dashed: event.dashed,
          arrowhead: event.arrowhead,
          line: event.line,
          ...(blocks.length === 0 ? {} : { blocks: blocks.map((block) => ({ ...block })) }),
        });
      } else if (event.kind === "note") {
        notes.push({ position: event.position, actors: [...event.ids], text: event.text, line: event.line });
      } else if (event.kind === "block") {
        for (const branch of event.branches) walk(branch.events, [...blocks, { type: event.type, label: branch.label }]);
      }
    }
  };
  walk(model.events, []);
  return {
    schema: "sequence",
    version: STRUCTURE_VERSION,
    source: "mermaid",
    actors: model.participants.map((participant) => ({ id: participant.id, label: participant.label, line: participant.line })),
    messages,
    notes,
  };
}

/** The structure and the warnings of one Mermaid source. */
export interface MermaidStructure {
  structure: GraphStructure | SequenceStructure;
  warnings: string[];
}

/**
 * Reads one Mermaid source as a structure, with the readers of the native layouts. A class diagram and a state
 * diagram give the graph schema, and a sequence diagram gives the sequence schema. A Mermaid type of the browser
 * stage rejects with E_UNSUPPORTED, because that stage gives no model. The only option is lenient.
 */
export function mermaidStructure(source: string, options: Record<string, unknown>): MermaidStructure {
  let src: ReturnType<typeof prepare>;
  try {
    src = prepare(source, options);
  } catch (error) {
    // The reader names the browser stage for such a type. The json output has no route to that stage.
    if (error instanceof RenderError && error.code === "E_UNSUPPORTED") {
      const message = error.message.replace(/ need the browser stage; .*$/, " have no json output; the json output reads classDiagram, stateDiagram-v2 and sequenceDiagram");
      throw new RenderError("E_UNSUPPORTED", message, error.line === undefined ? {} : error.column === undefined ? { line: error.line } : { line: error.line, column: error.column });
    }
    throw error;
  }
  const structure =
    src.kind === "class" ? classToGraph(parseClassDiagram(src)) : src.kind === "state" ? stateToGraph(parseStateDiagram(src)) : sequenceToStructure(parseSequenceDiagram(src));
  return { structure, warnings: src.warnings };
}

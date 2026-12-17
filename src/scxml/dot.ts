/**
 * The DOT writer of the SCXML stage. Each identifier of the DOT text is a number of the engine. Each id and each label
 * of the file goes into a quoted DOT string through `escapeDot`, so no text can end its string or add an attribute.
 */
import { escapeDot } from "../graph/text.ts";
import type { ScxmlModel, ScxmlState } from "./model.ts";

/** The fixed row of a state with entry content. It shows no text of the file. */
export const ENTRY_ROW = "entry / ...";
/** The fixed row of a state with exit content. It shows no text of the file. */
export const EXIT_ROW = "exit / ...";

/** The attributes of an initial dot, as the Mermaid state diagram draws its start marker. */
const INITIAL_DOT = 'shape=circle, style=filled, fillcolor=black, width=0.25, label=""';
/** The attributes of a final state, as the Mermaid state diagram draws its end marker. */
const FINAL_CIRCLE = 'shape=doublecircle, style=filled, fillcolor=black, width=0.2, label=""';

/**
 * The content of a quoted DOT string for a text of the file. A line end of the text is a line end of the label, and a
 * tab is a space. Graphviz reads an entity reference in a label, so each `&` goes in as `&amp;`.
 */
function escaped(text: string): string {
  return escapeDot(text).replace(/&/g, "&amp;").replace(/\r\n?|\n/g, "\\n").replace(/\t/g, " ");
}

/** The quoted label of a state: its id, then the fixed rows of its entry and exit content. */
function stateLabel(state: ScxmlState): string {
  const rows = [escaped(state.id), state.entry ? ENTRY_ROW : "", state.exit ? EXIT_ROW : ""];
  return `"${rows.filter((row) => row !== "").join("\\n")}"`;
}

/** The label of a transition: the event, then the condition in square brackets. The condition is text only. */
export function transitionLabel(event: string, cond: string): string {
  return [event, cond === "" ? "" : `[${cond}]`].filter((part) => part !== "").join(" ");
}

/** The DOT statement of a state that is not a cluster. */
function nodeLine(state: ScxmlState): string {
  const id = `n${state.key}`;
  const label = stateLabel(state);
  switch (state.kind) {
    case "state":
      return `${id} [label=${label}];`;
    case "parallel":
      return `${id} [style="rounded,dashed", label=${label}];`;
    case "final":
      return `${id} [${FINAL_CIRCLE}${label === '""' ? "" : `, xlabel=${label}`}];`;
    case "history":
      return `${id} [shape=circle, style=solid, fixedsize=true, width=0.35, fontsize=10, label="${state.deep ? "H*" : "H"}"];`;
  }
}

/** One arrow of the drawing, before the DOT text. */
interface Arrow {
  /** The DOT node of the tail when the tail is an initial dot. */
  dot?: string;
  /** The key of the state at the tail, when the tail is a state. */
  from?: number;
  /** The key of the state at the head. */
  to: number;
  label: string;
}

/** Builds the DOT source of a state chart. The drawing goes from the top to the bottom. */
export function scxmlToDot(model: ScxmlModel): string {
  const out = ["digraph scxml {", "  rankdir=TB;", "  compound=true;", "  node [shape=box, style=rounded, fontsize=11];", "  edge [fontsize=10, arrowsize=0.8];"];
  if (model.name !== "") out.push(`  label="${escaped(model.name)}";`, "  labelloc=t;");

  const byKey: ScxmlState[] = [];
  const arrows: Arrow[] = model.initial.map((to) => ({ dot: "i", to, label: "" }));
  const collect = (states: ScxmlState[]): void => {
    for (const state of states) {
      byKey[state.key] = state;
      for (const to of state.initial) arrows.push({ dot: `i${state.key}`, to, label: "" });
      collect(state.children);
    }
  };
  collect(model.states);
  for (const transition of model.transitions) {
    const label = transitionLabel(transition.event, transition.cond);
    // A transition with no target stays in its state: the arrow is a loop.
    for (const to of transition.targets.length === 0 ? [transition.source] : transition.targets) arrows.push({ from: transition.source, to, label });
  }

  const isCluster = (state: ScxmlState): boolean => state.children.length > 0;
  /** Whether the state `inner` is the state `outer` or is inside it. */
  const within = (inner: ScxmlState, outer: ScxmlState): boolean => inner.key >= outer.key && inner.key <= outer.last;

  /** The clusters that need an anchor: false for an invisible anchor, true for a visible point. */
  const anchors = new Map<number, boolean>();
  const lines: string[] = [];
  for (const arrow of arrows) {
    const head = byKey[arrow.to]!;
    const tail = arrow.from === undefined ? undefined : byKey[arrow.from]!;
    const attributes = arrow.label === "" ? [] : [`label="${escaped(arrow.label)}"`];
    let tailNode = arrow.dot ?? `n${arrow.from}`;
    let headNode = `n${head.key}`;
    if (tail !== undefined && isCluster(tail)) {
      // Graphviz cannot clip an arrow at the border of a cluster that holds the other end.
      const clip = !within(head, tail);
      tailNode = `a${tail.key}`;
      anchors.set(tail.key, anchors.get(tail.key) === true || !clip);
      if (clip) attributes.push(`ltail=cluster_${tail.key}`);
    }
    if (isCluster(head)) {
      // The initial dot of a state is inside the cluster of that state, and its targets are inside also.
      const clip = tail === undefined || !within(tail, head);
      headNode = `a${head.key}`;
      anchors.set(head.key, anchors.get(head.key) === true || !clip);
      if (clip) attributes.push(`lhead=cluster_${head.key}`);
    }
    lines.push(`  ${tailNode} -> ${headNode}${attributes.length === 0 ? "" : ` [${attributes.join(", ")}]`};`);
  }

  if (model.initial.length > 0) out.push(`  i [${INITIAL_DOT}];`);
  const write = (states: ScxmlState[], indent: string): void => {
    for (const state of states) {
      if (!isCluster(state)) {
        out.push(`${indent}${nodeLine(state)}`);
        continue;
      }
      out.push(`${indent}subgraph cluster_${state.key} {`, `${indent}  style=${state.kind === "parallel" ? '"rounded,dashed"' : "rounded"};`, `${indent}  fontsize=12;`, `${indent}  label=${stateLabel(state)};`);
      if (state.initial.length > 0) out.push(`${indent}  i${state.key} [${INITIAL_DOT}];`);
      const anchor = anchors.get(state.key);
      if (anchor !== undefined) out.push(`${indent}  a${state.key} [shape=point, ${anchor ? "width=0.06" : "style=invis, width=0"}, label=""];`);
      write(state.children, `${indent}  `);
      out.push(`${indent}}`);
    }
  };
  write(model.states, "  ");
  out.push(...lines, "}");
  return `${out.join("\n")}\n`;
}

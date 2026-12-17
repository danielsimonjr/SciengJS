/**
 * The DOT writer of the CMMN stage. Each identifier of the DOT text is a number of the engine. Each name and each
 * label of the file goes into a quoted DOT string through `escapeDot`, so no text can end its string or add an attribute.
 */
import { escapeDot } from "../graph/text.ts";
import type { CmmnItem, CmmnKind, CmmnModel } from "./model.ts";

/** The fixed row above the name of a task with a kind. */
const KIND_ROWS: Partial<Record<CmmnKind, string>> = { humanTask: "<<human>>", processTask: "<<process>>", caseTask: "<<case>>", decisionTask: "<<decision>>" };

/** The attributes of a node that is not the default box of a task. */
const SHAPES: Partial<Record<CmmnKind, string>> = { stage: "shape=octagon, style=solid, ", milestone: "shape=oval, style=solid, ", caseFileItem: "shape=note, style=solid, " };

/** The letter in the double circle of a listener. */
const LISTENERS: Partial<Record<CmmnKind, string>> = { eventListener: "", timerEventListener: "T", userEventListener: "U" };

/**
 * The content of a quoted DOT string for a text of the file. A line end of the text is a line end of the label, and a
 * tab is a space. Graphviz reads an entity reference in a label, so each `&` goes in as `&amp;`. The line end `\l`
 * puts the line at the left of a cluster label.
 */
function escaped(text: string, lineEnd = "\\n"): string {
  return escapeDot(text).replace(/&/g, "&amp;").replace(/\r\n?|\n/g, lineEnd).replace(/\t/g, " ");
}

/** The ASCII markers of an item: required, repetition, manual activation and auto complete. */
export function markerRow(item: CmmnItem): string {
  return [item.required ? "!" : "", item.repetition ? "#" : "", item.manualActivation ? "|>" : "", item.autoComplete ? "[]" : ""].filter((marker) => marker !== "").join(" ");
}

/** The quoted label of an item: the row of its kind, its name, then the row of its markers. */
function itemLabel(item: CmmnItem, kindRow = ""): string {
  return `"${[kindRow, escaped(item.name), markerRow(item)].filter((row) => row !== "").join("\\n")}"`;
}

/** The quoted label of a cluster: its name, then the row of its markers. Each row is at the left. */
function clusterLabel(item: CmmnItem): string {
  return `"${[escaped(item.name, "\\l"), markerRow(item)].filter((row) => row !== "").map((row) => `${row}\\l`).join("")}"`;
}

/** The label of an arrow: the event, then the condition in square brackets. The condition is text only. */
export function arrowLabel(event: string, condition: string): string {
  return [event, condition === "" ? "" : `[${condition}]`].filter((part) => part !== "").join(" ");
}

/** The DOT statement of an item that is not a cluster. */
function nodeLine(item: CmmnItem): string {
  const letter = LISTENERS[item.kind];
  if (letter === undefined) return `n${item.key} [${SHAPES[item.kind] ?? ""}label=${itemLabel(item, KIND_ROWS[item.kind])}];`;
  const label = itemLabel(item);
  return `n${item.key} [shape=doublecircle, style=solid, fixedsize=true, width=0.4, label="${letter}"${label === '""' ? "" : `, xlabel=${label}`}];`;
}

/** Builds the DOT source of a case plan model. The drawing goes from the top to the bottom. */
export function cmmnToDot(model: CmmnModel): string {
  const out = ["digraph cmmn {", "  rankdir=TB;", "  compound=true;", "  labeljust=l;", "  node [shape=box, style=rounded, fontsize=11];", "  edge [fontsize=10, arrowsize=0.8, style=dashed];"];

  const byKey: CmmnItem[] = [];
  /** The key of the cluster that holds each item. The case plan model holds itself. */
  const holder: number[] = [0];
  const collect = (item: CmmnItem): void => {
    byKey[item.key] = item;
    for (const child of item.children) {
      holder[child.key] = item.key;
      collect(child);
    }
  };
  collect(model.plan);

  const isCluster = (item: CmmnItem): boolean => item.children.length > 0;
  /** Whether the item `inner` is the item `outer` or is inside it. */
  const within = (inner: CmmnItem, outer: CmmnItem): boolean => inner.key >= outer.key && inner.key <= outer.last;

  /** The clusters that need an anchor: false for an invisible anchor, true for a visible point. */
  const anchors = new Map<number, boolean>();
  /** The points of the criteria with no on part, by the key of the cluster that holds each point. */
  const points = new Map<number, string[]>();
  const lines: string[] = [];
  model.arrows.forEach((arrow, index) => {
    const head = byKey[arrow.target]!;
    const label = arrowLabel(arrow.event, arrow.condition);
    const attributes = label === "" ? [] : [`label="${escaped(label)}"`];
    let tailNode = `p${index}`;
    let headNode = `n${head.key}`;
    /** The cluster of the tail, or the cluster that holds the point of an arrow with no source. */
    let tail: CmmnItem;
    if (arrow.source === undefined) {
      tail = byKey[holder[head.key]!]!;
      points.set(tail.key, [...(points.get(tail.key) ?? []), tailNode]);
    } else {
      tail = byKey[arrow.source]!;
      tailNode = `n${tail.key}`;
      if (isCluster(tail)) {
        // Graphviz cannot clip an arrow at the border of a cluster that holds the other end.
        const clip = !within(head, tail);
        tailNode = `a${tail.key}`;
        anchors.set(tail.key, anchors.get(tail.key) === true || !clip);
        if (clip) attributes.push(`ltail=cluster_${tail.key}`);
      }
    }
    if (isCluster(head)) {
      const clip = !within(tail, head);
      headNode = `a${head.key}`;
      anchors.set(head.key, anchors.get(head.key) === true || !clip);
      if (clip) attributes.push(`lhead=cluster_${head.key}`);
    }
    attributes.push(`arrowhead=${arrow.exit ? "diamond" : "odiamond"}`);
    lines.push(`  ${tailNode} -> ${headNode} [${attributes.join(", ")}];`);
  });

  const write = (item: CmmnItem, indent: string): void => {
    if (!isCluster(item)) {
      out.push(`${indent}${nodeLine(item)}`);
      return;
    }
    out.push(`${indent}subgraph cluster_${item.key} {`, `${indent}  fontsize=12;`, `${indent}  label=${clusterLabel(item)};`);
    for (const point of points.get(item.key) ?? []) out.push(`${indent}  ${point} [shape=point, width=0.06, label=""];`);
    const anchor = anchors.get(item.key);
    if (anchor !== undefined) out.push(`${indent}  a${item.key} [shape=point, ${anchor ? "width=0.06" : "style=invis, width=0"}, label=""];`);
    for (const child of item.children) write(child, `${indent}  `);
    out.push(`${indent}}`);
  };
  write(model.plan, "  ");
  out.push(...lines, "}");
  return `${out.join("\n")}\n`;
}

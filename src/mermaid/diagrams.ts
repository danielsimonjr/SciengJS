/** The three Mermaid diagram kinds that the native layouts draw. */
export type DiagramKind = "class" | "state" | "sequence";

/**
 * The header words that the native layouts draw, with the kind of each. This table and `BROWSER_HEADERS` are the one
 * source of the route of a Mermaid diagram: the router in `common.ts` and the capability answer both read them.
 */
export const NATIVE_HEADERS: ReadonlyMap<string, DiagramKind> = new Map([
  ["classDiagram", "class"],
  ["classDiagram-v2", "class"],
  ["stateDiagram-v2", "state"],
  ["sequenceDiagram", "sequence"],
]);

/** The header words that the native layouts do not draw. They route to the browser stage. */
export const BROWSER_HEADERS: readonly string[] = [
  "flowchart", "graph", "stateDiagram", "erDiagram", "gantt", "pie", "journey", "gitGraph", "mindmap",
  "timeline", "quadrantChart", "requirementDiagram", "C4Context", "C4Container", "C4Component",
  "C4Dynamic", "C4Deployment", "sankey-beta", "xychart-beta", "block-beta", "packet-beta", "kanban",
  "architecture-beta", "zenuml",
];

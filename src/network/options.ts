/** The options of the network stage and the limits of each layout engine. */
import { RenderError } from "../errors.ts";
import type { LayoutEngine } from "../graph/dot.ts";

/** The layout engines of the option `layout`. Each one is an engine of the Graphviz build that draws a network. */
export const NETWORK_LAYOUTS = ["dot", "neato", "fdp", "circo", "twopi"] as const satisfies readonly LayoutEngine[];

/** One layout engine of the option `layout`. */
export type NetworkLayout = (typeof NETWORK_LAYOUTS)[number];

/** The rank directions of the option `rankdir`. */
export const RANK_DIRECTIONS = ["TB", "LR", "BT", "RL"] as const;

/** One rank direction. */
export type RankDirection = (typeof RANK_DIRECTIONS)[number];

/** The longest value of the option `label`, in characters. */
export const LABEL_OPTION_MAX = 256;

/**
 * The most nodes and edges that each engine draws. The time of a layout grows fast with the size, and each engine
 * grows in its own way. The design file holds the measure of each limit.
 */
export const LAYOUT_LIMITS: Readonly<Record<NetworkLayout, { readonly nodes: number; readonly edges: number }>> = {
  dot: { nodes: 300, edges: 400 },
  neato: { nodes: 1000, edges: 2000 },
  fdp: { nodes: 250, edges: 1000 },
  circo: { nodes: 150, edges: 300 },
  twopi: { nodes: 2000, edges: 5000 },
};

/** The options of one render of the network stage. */
export interface NetworkOptions {
  layout: NetworkLayout;
  /** The name of the node attribute to show. */
  label?: string;
  rankdir?: RankDirection;
}

/**
 * Reads the options of a network render. `drawing` is false for the json output, which takes the option label only.
 * The option rankdir is permitted only with the layout dot.
 */
export function readNetworkOptions(options: Record<string, unknown>, drawing = true): NetworkOptions {
  const out: NetworkOptions = { layout: "dot" };
  for (const [key, value] of Object.entries(options)) {
    if (value === undefined) continue;
    if (key === "label") {
      if (typeof value !== "string" || value.length < 1 || value.length > LABEL_OPTION_MAX) {
        throw new RenderError("E_INPUT", `option label must be a string of 1 to ${LABEL_OPTION_MAX} characters`);
      }
      out.label = value;
    } else if (drawing && key === "layout") {
      const layout = NETWORK_LAYOUTS.find((one) => one === value);
      if (layout === undefined) throw new RenderError("E_INPUT", `option layout must be one of ${NETWORK_LAYOUTS.join(", ")}`);
      out.layout = layout;
    } else if (drawing && key === "rankdir") {
      const rankdir = RANK_DIRECTIONS.find((one) => one === value);
      if (rankdir === undefined) throw new RenderError("E_INPUT", `option rankdir must be one of ${RANK_DIRECTIONS.join(", ")}`);
      out.rankdir = rankdir;
    } else {
      throw new RenderError("E_INPUT", `this output takes no option ${key}`);
    }
  }
  if (out.rankdir !== undefined && out.layout !== "dot") throw new RenderError("E_INPUT", "the option rankdir is only for the layout dot");
  return out;
}

/**
 * Rejects with E_LIMIT when the graph has more nodes or edges than the engine draws. The message names the engines
 * that take the graph, when one does.
 */
export function checkLayoutLimits(nodes: number, edges: number, layout: NetworkLayout): void {
  const limit = LAYOUT_LIMITS[layout];
  if (nodes <= limit.nodes && edges <= limit.edges) return;
  const others = NETWORK_LAYOUTS.filter((one) => nodes <= LAYOUT_LIMITS[one].nodes && edges <= LAYOUT_LIMITS[one].edges);
  const hint = others.length === 0 ? "no layout takes a graph of this size" : `the layouts that take this graph: ${others.join(", ")}`;
  throw new RenderError(
    "E_LIMIT",
    `the graph has ${nodes} nodes and ${edges} edges; the layout ${layout} takes ${limit.nodes} nodes and ${limit.edges} edges; ${hint}`,
    { limit: "unregistered" },
  );
}

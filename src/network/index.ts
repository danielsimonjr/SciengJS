/**
 * The public surface of the network stage. The surface holds the GraphML reader, the GEXF reader, the graph model, the
 * label selection, the DOT writer, the structure output and the SVG render.
 */
export { readGraphml, GRAPHML_NAMESPACE } from "./graphml.ts";
export { readGexf, GEXF_NAMESPACES } from "./gexf.ts";
export {
  MAX_NETWORK_ATTRIBUTES,
  MAX_NETWORK_EDGES,
  MAX_NETWORK_LABEL,
  MAX_NETWORK_NODES,
  type EdgeDirection,
  type NetworkEdge,
  type NetworkFormat,
  type NetworkGraph,
  type NetworkNode,
} from "./model.ts";
export { selectLabel } from "./labels.ts";
export { checkLayoutLimits, LAYOUT_LIMITS, NETWORK_LAYOUTS, RANK_DIRECTIONS, type NetworkLayout, type NetworkOptions, type RankDirection } from "./options.ts";
export { networkToDot, type NetworkDot, type NetworkDotOptions } from "./dot.ts";
export { networkToGraph } from "./structure.ts";
export { readNetwork, renderNetworkSvg, type NetworkSvg } from "./render.ts";

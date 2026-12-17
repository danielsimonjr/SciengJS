import { dotToSvg } from "../graph/dot.ts";
import { networkToDot } from "./dot.ts";
import { readGexf } from "./gexf.ts";
import { readGraphml } from "./graphml.ts";
import { selectLabel } from "./labels.ts";
import type { NetworkFormat, NetworkGraph } from "./model.ts";
import { checkLayoutLimits, readNetworkOptions } from "./options.ts";

/** The SVG text and the warnings of one network render. */
export interface NetworkSvg {
  svg: string;
  warnings: string[];
}

/** Reads one source of the given format into the network model. */
export function readNetwork(format: NetworkFormat, source: string): NetworkGraph {
  return format === "graphml" ? readGraphml(source) : readGexf(source);
}

/** The format of a request type of the network stage. The registry gives only the two types to the backends of the stage. */
export function networkFormat(type: string): NetworkFormat {
  return type === "gexf" ? "gexf" : "graphml";
}

/**
 * Renders one GraphML or GEXF source to SVG: the options, the reader, the label selection and the limits of the
 * layout engine, then the DOT writer and the graph stage with its sanitiser. Each limit rejects before the graph stage.
 */
export async function renderNetworkSvg(format: NetworkFormat, source: string, options: Record<string, unknown> = {}): Promise<NetworkSvg> {
  const settings = readNetworkOptions(options);
  const graph = readNetwork(format, source);
  const labelAttribute = selectLabel(graph, settings.label);
  checkLayoutLimits(graph.nodeCount, graph.edges.length, settings.layout);
  const written = networkToDot(graph, { layout: settings.layout, labelAttribute, rankdir: settings.rankdir });
  const drawn = await dotToSvg(written.dot, undefined, settings.layout);
  return { svg: drawn.svg, warnings: [...graph.warnings, ...written.warnings, ...drawn.warnings] };
}

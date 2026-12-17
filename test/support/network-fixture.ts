// The helpers of the tests of the network stage: short GraphML and GEXF sources, and the model as short texts.
import type { NetworkGraph, NetworkNode } from "../../src/network/model.ts";

export const GRAPHML = "http://graphml.graphdrawing.org/xmlns";
export const GEXF = "http://gexf.net/1.3";

/** A GraphML file with the given children of the root element. */
export const graphmlFile = (body: string, extra = ""): string => `<graphml xmlns="${GRAPHML}"${extra}>${body}</graphml>`;
/** A GraphML file with the given keys and one directed graph that holds the given elements. */
export const graphml = (body: string, keys = ""): string => graphmlFile(`${keys}<graph edgedefault="directed">${body}</graph>`);

/** A GEXF file with the given children of the root element. */
export const gexfFile = (body: string, extra = ""): string => `<gexf xmlns="${GEXF}"${extra}>${body}</gexf>`;
/** A GEXF file with one graph that holds the given nodes, edges and declarations. */
export const gexf = (nodes: string, edges = "", declarations = "", attributes = ""): string =>
  gexfFile(`<graph${attributes}>${declarations}<nodes>${nodes}</nodes><edges>${edges}</edges></graph>`);

export interface Caught {
  code?: string;
  message?: string;
  line?: number;
  column?: number;
}

/** The error that the function throws, or an empty object. */
export function caught(run: () => unknown): Caught {
  try {
    run();
  } catch (error) {
    const e = error as Caught;
    return { code: e.code, message: e.message, line: e.line, column: e.column };
  }
  return {};
}

const pairs = (attributes: ReadonlyMap<string, string>): string => [...attributes].map(([name, value]) => `${name}=${value}`).join(",");

/** The nodes of a model as short texts: the key, the id, the attributes and the nested nodes in brackets. */
export function shape(nodes: NetworkNode[]): string {
  return nodes
    .map((node) => `${node.key}:${node.id}${node.attributes.size === 0 ? "" : `{${pairs(node.attributes)}}`}${node.nodes === undefined ? "" : `[${shape(node.nodes)}]`}`)
    .join(" ");
}

/** The edges of a model as short texts: the two keys, the direction and the attributes. */
export function edges(graph: NetworkGraph): string[] {
  return graph.edges.map((edge) => `${edge.source}>${edge.target} ${edge.direction}${edge.attributes.size === 0 ? "" : ` {${pairs(edge.attributes)}}`}`);
}

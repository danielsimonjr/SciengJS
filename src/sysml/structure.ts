import { RenderError } from "../errors.ts";
import { STRUCTURE_VERSION, type GraphEdge, type GraphGroup, type GraphNode, type GraphStructure } from "../structure/types.ts";
import type { Attribute, PlainDef, Requirement, RequirementDef, SysmlModel } from "./parse.ts";
import { attributeText, chain, inheritedAttributes, type SysmlOptions } from "./views.ts";

/** The parts of a graph that one view fills. */
interface Parts {
  nodes: GraphNode[];
  edges: GraphEdge[];
  groups: GraphGroup[];
}

/** The member rows of a node, or no field when the list is empty. */
function members(rows: string[]): { members?: string[] } {
  return rows.length === 0 ? {} : { members: rows };
}

const rowsOf = (attributes: readonly Attribute[]): string[] => attributes.map(attributeText);

/**
 * The bdd view: each part def, port def and interface def is a node. The rows of a part def are its attributes, its
 * inherited attributes and its ports, as in the drawing. A part usage is a `part` edge to its type, and a base is a
 * `specializes` edge.
 */
function bdd(model: SysmlModel, out: Parts): void {
  for (const def of model.partDefs) {
    const inherited = inheritedAttributes(model, def).map((item) => `${attributeText(item.attribute)} (from ${item.from})`);
    const ports = def.ports.map((port) => `port ${port.name} : ${port.type}`);
    out.nodes.push({ id: def.name, kind: "part def", ...members([...rowsOf(def.attributes), ...inherited, ...ports]), line: def.line });
  }
  const plain = (kind: string, def: PlainDef): void => {
    out.nodes.push({ id: def.name, kind, ...members(rowsOf(def.attributes)), line: def.line });
  };
  for (const def of model.portDefs) plain("port def", def);
  for (const def of model.interfaceDefs) plain("interface def", def);
  for (const def of model.partDefs) {
    for (const part of def.parts) {
      out.edges.push({ from: def.name, to: part.type, label: part.name, kind: "part", ...(part.multiplicity === undefined ? {} : { toLabel: part.multiplicity }), line: part.line });
    }
    if (def.base !== undefined) out.edges.push({ from: def.name, to: def.base, kind: "specializes", line: def.line });
  }
}

/**
 * The ibd view of one part def: the root is one group. Each part usage of the root and of its bases is a node with
 * the ports of its type as rows. Each port of the root is a node. Each connection is a `connect` edge with its ports.
 */
function ibd(model: SysmlModel, rootName: string, out: Parts): void {
  const root = model.partDefs.find((def) => def.name === rootName);
  if (root === undefined) throw new RenderError("E_INPUT", `the option root: ${rootName} names no part def`);
  const defs = chain(model, root);
  for (const part of defs.flatMap((def) => def.parts)) {
    const type = model.partDefs.find((def) => def.name === part.type)!;
    const ports = chain(model, type).flatMap((def) => def.ports).map((port) => `port ${port.name} : ${port.type}`);
    const label = `${part.name} : ${part.type}${part.multiplicity === undefined ? "" : ` [${part.multiplicity}]`}`;
    out.nodes.push({ id: `part:${part.name}`, label, kind: "part", ...members(ports), line: part.line });
  }
  for (const port of defs.flatMap((def) => def.ports)) {
    out.nodes.push({ id: `port:${port.name}`, label: `${port.name} : ${port.type}`, kind: "port", line: port.line });
  }
  out.groups.push({ id: root.name, label: root.name, nodes: out.nodes.map((node) => node.id) });
  for (const connection of defs.flatMap((def) => def.connections)) {
    const { from, to } = connection;
    out.edges.push({
      from: from.part === undefined ? `port:${from.port}` : `part:${from.part}`,
      to: to.part === undefined ? `port:${to.port}` : `part:${to.part}`,
      ...(connection.name === undefined ? {} : { label: `${connection.name} : ${connection.def}` }),
      kind: "connect",
      ...(from.part === undefined ? {} : { fromPort: from.port }),
      ...(to.part === undefined ? {} : { toPort: to.port }),
      line: connection.line,
    });
  }
}

/**
 * The requirements view: each requirement def and each requirement is a node. The id of a requirement is `req:` and
 * its address. The edges are `specializes`, `defined by`, `contains` and `satisfy`. Each satisfied element is a node
 * with the id `elem:` and its path.
 */
function requirements(model: SysmlModel, out: Parts): void {
  const id = (address: string): string => `req:${address}`;
  const usage = (r: Requirement, owner: string | undefined): void => {
    out.nodes.push({ id: id(r.address), label: r.def === undefined ? r.name : `${r.name} : ${r.def}`, kind: "requirement", ...members(rowsOf(r.attributes)), line: r.line });
    if (owner !== undefined) out.edges.push({ from: id(owner), to: id(r.address), kind: "contains", line: r.line });
    if (r.def !== undefined) out.edges.push({ from: id(r.address), to: id(r.def), kind: "defined by", line: r.line });
    for (const child of r.children) usage(child, r.address);
  };
  const def = (d: RequirementDef): void => {
    out.nodes.push({ id: id(d.name), label: d.name, kind: "requirement def", ...members(rowsOf(d.attributes)), line: d.line });
    if (d.base !== undefined) out.edges.push({ from: id(d.name), to: id(d.base), kind: "specializes", line: d.line });
    for (const child of d.children) usage(child, d.name);
  };
  model.requirementDefs.forEach(def);
  model.requirements.forEach((r) => usage(r, undefined));
  const seen = new Set<string>();
  for (const s of model.satisfies) {
    const element = `elem:${s.path}`;
    if (!seen.has(s.path)) {
      seen.add(s.path);
      const [defName, partName] = s.path.split(".");
      if (partName === undefined) {
        out.nodes.push({ id: element, label: defName!, kind: "part def" });
      } else {
        const owner = model.partDefs.find((d) => d.name === defName)!;
        const part = chain(model, owner).flatMap((d) => d.parts).find((p) => p.name === partName)!;
        out.nodes.push({ id: element, label: `${part.name} : ${part.type}`, kind: "part" });
      }
    }
    out.edges.push({ from: element, to: id(s.requirement), kind: "satisfy", line: s.line });
  }
}

/**
 * The graph of one view of a parsed model, with the nodes and the edges that the drawing of that view shows. The ibd
 * view has no direction. The option `root` of the ibd view must name a part def, or the function rejects with E_INPUT. The
 * output of the ibd view keeps the option as the field `root`.
 */
export function sysmlToGraph(model: SysmlModel, options: SysmlOptions): GraphStructure {
  const parts: Parts = { nodes: [], edges: [], groups: [] };
  if (options.view === "bdd") bdd(model, parts);
  else if (options.view === "ibd") ibd(model, options.root!, parts);
  else requirements(model, parts);
  const root = options.view === "ibd" ? { root: options.root! } : {};
  return { schema: "graph", version: STRUCTURE_VERSION, source: "sysml", diagram: options.view, ...root, directed: options.view !== "ibd", ...parts };
}

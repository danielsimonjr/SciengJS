/**
 * The views of the Modelica stage. Each view is a graph of the `graph` schema. The DOT writer draws that graph, and the
 * `json` output is that graph, so the drawing and the data agree.
 */
import { RenderError, inputError } from "../errors.ts";
import { MODELICA_CLASS_MAX, MODELICA_LAYOUTS, MODELICA_VIEWS } from "../options.ts";
import { STRUCTURE_VERSION, type GraphEdge, type GraphNode, type GraphStructure } from "../structure/types.ts";
import type { ModelicaClass, ModelicaComponent, ModelicaModel, ModelicaReference } from "./parse.ts";

/** The views of the design: the connections of one class, the `extends` relations and the classes in each other. */
export type ModelicaView = (typeof MODELICA_VIEWS)[number];
/** The layouts of the connection view. */
export type ModelicaLayout = (typeof MODELICA_LAYOUTS)[number];

/** The options of a Modelica render after the check. */
export interface ModelicaOptions {
  className: string | undefined;
  view: ModelicaView;
  layout: ModelicaLayout;
}

/** The most nodes of one view. */
export const MAX_MODELICA_NODES = 500;
/** The most edges of one view. */
export const MAX_MODELICA_EDGES = 1000;

/** The graph of one view and the warnings of the view. */
export interface ModelicaGraph {
  graph: GraphStructure;
  warnings: string[];
}

/**
 * Reads the options `class`, `view` and `layout`. Another key and a bad value reject with E_INPUT. So does `class` or
 * the layout `placement` with a view that is not `connections`. An undefined value counts as an absent key.
 */
export function readModelicaOptions(options: Record<string, unknown>): ModelicaOptions {
  const out: ModelicaOptions = { className: undefined, view: "connections", layout: "auto" };
  for (const [key, value] of Object.entries(options)) {
    if (value === undefined) continue;
    if (key === "class") {
      if (typeof value !== "string" || value.length < 1 || value.length > MODELICA_CLASS_MAX) {
        throw new RenderError("E_INPUT", `option class must be a string of 1 to ${MODELICA_CLASS_MAX} characters`);
      }
      out.className = value;
    } else if (key === "view") {
      if (!(MODELICA_VIEWS as readonly unknown[]).includes(value)) throw new RenderError("E_INPUT", "option view must be connections, inheritance or package");
      out.view = value as ModelicaView;
    } else if (key === "layout") {
      if (!(MODELICA_LAYOUTS as readonly unknown[]).includes(value)) throw new RenderError("E_INPUT", "option layout must be auto or placement");
      out.layout = value as ModelicaLayout;
    } else {
      throw new RenderError("E_INPUT", `modelica takes no option ${key}`);
    }
  }
  if (out.view !== "connections" && out.className !== undefined) throw new RenderError("E_INPUT", "the option class is only for the view connections");
  if (out.view !== "connections" && out.layout === "placement") throw new RenderError("E_INPUT", "the option layout: placement is only for the view connections");
  return out;
}

/** One class of a source with the class that holds it. */
interface Entry {
  cls: ModelicaClass;
  parent: Entry | undefined;
}

/** Each class of a source in source order, a class before the classes in it. The walk has a stack and no recursion. */
function entries(model: ModelicaModel): Entry[] {
  const out: Entry[] = [];
  const stack: Entry[] = model.classes.map((cls) => ({ cls, parent: undefined })).reverse();
  for (let entry = stack.pop(); entry !== undefined; entry = stack.pop()) {
    out.push(entry);
    for (let i = entry.cls.classes.length - 1; i >= 0; i -= 1) stack.push({ cls: entry.cls.classes[i]!, parent: entry });
  }
  return out;
}

/** The class that the connection view draws: the class of the option, or the default class of the design. */
function selectClass(model: ModelicaModel, className: string | undefined): ModelicaClass {
  const classes = entries(model).map((entry) => entry.cls);
  if (className !== undefined) {
    const named = classes.find((cls) => cls.qualified === className);
    if (named === undefined) throw new RenderError("E_INPUT", `the option class: ${className} names no class of the source`);
    return named;
  }
  const found = classes.find((cls) => cls.connects.length > 0) ?? classes.find((cls) => cls.components.length > 0);
  if (found === undefined) throw new RenderError("E_INPUT", "the source holds no class with a component");
  return found;
}

/** The attributes of the node of a component: the type, then each text that the source gives. */
function componentAttributes(c: ModelicaComponent): Record<string, string> {
  const out: Record<string, string> = { type: c.type };
  if (c.prefixes.length > 0) out.prefixes = c.prefixes.join(" ");
  if (c.subscripts !== undefined) out.subscripts = c.subscripts;
  if (c.modification !== undefined) out.modification = c.modification;
  if (c.condition !== undefined) out.condition = c.condition;
  if (c.description !== undefined) out.description = c.description;
  if (c.protected) out.protected = "true";
  if (c.placement !== undefined) {
    out.x = String(c.placement.x);
    out.y = String(c.placement.y);
    out.width = String(c.placement.width);
    out.height = String(c.placement.height);
  }
  return out;
}

/** The connection view of one class. The placement layout keeps only the components with a readable placement. */
function connections(cls: ModelicaClass, layout: ModelicaLayout, warnings: string[]): Pick<GraphStructure, "name" | "nodes" | "edges" | "groups"> {
  const placed = layout === "placement";
  const ends: ModelicaReference[] = cls.connects.flatMap((connect) => [connect.from, connect.to]);
  const ports = new Map<string, string[]>();
  for (const end of ends) {
    const list = ports.get(end.component) ?? [];
    if (end.port !== "" && !list.includes(end.port)) list.push(end.port);
    ports.set(end.component, list);
  }
  const members = (id: string): { members?: string[] } => {
    const list = ports.get(id);
    return list === undefined || list.length === 0 ? {} : { members: list };
  };
  const nodes: GraphNode[] = [];
  let hidden = 0;
  for (const c of cls.components) {
    if (placed && c.placement === undefined) {
      if (ports.has(c.name)) {
        throw inputError(c.line, `the placement layout needs a readable placement of the component ${c.name}, because a connect names it`, c.column);
      }
      hidden += 1;
      continue;
    }
    nodes.push({ id: c.name, label: `${c.name}${c.subscripts ?? ""} : ${c.type}`, kind: "component", ...members(c.name), attributes: componentAttributes(c), line: c.line });
  }
  const undeclared = new Set<string>();
  for (const end of ends) {
    if (end.declared || undeclared.has(end.component)) continue;
    if (placed) {
      throw inputError(end.line, `the placement layout has no position for ${end.component}, because the class ${cls.name} does not declare it`, end.column);
    }
    undeclared.add(end.component);
    nodes.push({ id: end.component, label: end.component, kind: "undeclared", ...members(end.component), line: end.line });
  }
  if (nodes.length === 0) {
    throw new RenderError("E_INPUT", placed ? `the class ${cls.name} has no component with a readable placement` : `the class ${cls.qualified} has no component to draw`);
  }
  if (hidden > 0) warnings.push(`the placement layout does not draw each component with no readable placement (${hidden} in the class)`);
  const edges: GraphEdge[] = cls.connects.map((connect) => ({
    from: connect.from.component,
    to: connect.to.component,
    kind: "connect",
    ...(connect.from.port === "" ? {} : { fromPort: connect.from.port }),
    ...(connect.to.port === "" ? {} : { toPort: connect.to.port }),
    ...(connect.conditional ? { attributes: { conditional: "true" } } : {}),
    line: connect.line,
  }));
  return { name: cls.qualified, nodes, edges, groups: [{ id: cls.qualified, label: cls.qualified, nodes: nodes.map((node) => node.id) }] };
}

/** The inheritance view: each class with an `extends` clause, each base, and one edge for each clause. */
function inheritance(model: ModelicaModel): Pick<GraphStructure, "nodes" | "edges" | "groups"> {
  const all = entries(model);
  const byName = new Map(all.map((entry) => [entry.cls.qualified, entry.cls]));
  const nodes = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];
  const classNode = (cls: ModelicaClass): string => {
    if (!nodes.has(cls.qualified)) nodes.set(cls.qualified, { id: cls.qualified, label: cls.qualified, kind: cls.kind, line: cls.line });
    return cls.qualified;
  };
  /** The class of a base name: in the class, then in each class around it, then at the top of the source. */
  const resolve = (name: string, from: Entry): ModelicaClass | undefined => {
    if (name.startsWith(".")) return byName.get(name.slice(1));
    for (let scope: Entry | undefined = from; scope !== undefined; scope = scope.parent) {
      const found = byName.get(`${scope.cls.qualified}.${name}`);
      if (found !== undefined) return found;
    }
    return byName.get(name);
  };
  for (const entry of all) {
    for (const base of entry.cls.bases) {
      const from = classNode(entry.cls);
      const target = resolve(base.name, entry);
      let to = `external:${base.name}`;
      if (target !== undefined) to = classNode(target);
      else if (!nodes.has(to)) nodes.set(to, { id: to, label: base.name, kind: "external" });
      edges.push({ from, to, kind: "extends", line: base.line });
    }
  }
  if (edges.length === 0) throw new RenderError("E_INPUT", "the source holds no extends clause");
  return { nodes: [...nodes.values()], edges, groups: [] };
}

/** The package view: each class is a node, and each class in a class is an edge from the class that holds it. */
function packages(model: ModelicaModel): Pick<GraphStructure, "nodes" | "edges" | "groups"> {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  for (const { cls, parent } of entries(model)) {
    nodes.push({ id: cls.qualified, label: cls.name, kind: cls.kind, ...(cls.definition === undefined ? {} : { attributes: { definition: cls.definition } }), line: cls.line });
    if (parent !== undefined) edges.push({ from: parent.cls.qualified, to: cls.qualified, kind: "contains", line: cls.line });
  }
  return { nodes, edges, groups: [] };
}

/**
 * The graph of one view of a parsed source. A fault of an option rejects with E_INPUT: a `class` that names no class,
 * a view with nothing to draw, and a placement layout with a connected component that has no placement. A view with
 * more nodes or more edges than the limits rejects with E_LIMIT.
 */
export function modelicaToGraph(model: ModelicaModel, options: ModelicaOptions): ModelicaGraph {
  const warnings: string[] = [];
  const parts =
    options.view === "connections"
      ? connections(selectClass(model, options.className), options.layout, warnings)
      : options.view === "inheritance"
        ? inheritance(model)
        : packages(model);
  if (parts.nodes.length > MAX_MODELICA_NODES) throw new RenderError("E_LIMIT", `the view has more than ${MAX_MODELICA_NODES} nodes`, { limit: "unregistered" });
  if (parts.edges.length > MAX_MODELICA_EDGES) throw new RenderError("E_LIMIT", `the view has more than ${MAX_MODELICA_EDGES} edges`, { limit: "unregistered" });
  const graph: GraphStructure = { schema: "graph", version: STRUCTURE_VERSION, source: "modelica", diagram: options.view, directed: options.view !== "connections", ...parts };
  return { graph, warnings };
}

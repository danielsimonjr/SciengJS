// The vocabularies of the fit check, as data. `base: true` marks the shared base vocabularies of the decision record.
import type { VocabDef } from "./core.ts";

const LEN = "quantity:mm|array:float64";
const CSG_STYLE = { name: "text", color: "array:float64" };
const SOLID_KINDS = ["geom:cube", "geom:cylinder", "geom:sphere", "geom:polyhedron", "geom:rectangle", "geom:circle", "geom:polygon", "geom:extrude", "geom:revolve", "geom:union", "geom:difference", "geom:intersection", "geom:translate", "geom:rotate", "geom:scale", "geom:mirror"];
const PROFILES = ["geom:rectangle", "geom:circle", "geom:polygon"];

export const VOCABS: Record<string, VocabDef> = {
  data: {
    name: "data", version: 1, base: true,
    kinds: {
      axis: { props: { name: "text", length: "int", symbol: "text", coordinates: "array", start: "number", step: "number", unit: "text", epoch: "text", calendar: "text" } },
      table: { props: { rowAxis: "text" }, children: ["data:axis", "data:column"] },
      column: { props: { name: "text", label: "text", role: "text", unit: "text", expression: "opaque", values: "array" } },
      field: { props: { name: "text", value: "text|number|bool", comment: "text" } },
      records: { props: {}, children: ["data:record"] },
      record: { props: { number: "int", name: "text" }, children: ["data:field"] },
      attribute: { props: { name: "text", value: "text|array" }, children: ["data:value"] },
      value: { props: { index: "int", value: "text|array" } },
      variable: { props: { name: "text" }, children: ["data:axis", "data:attribute"] },
    },
  },
  graph: {
    name: "graph", version: 1, base: true,
    kinds: {
      graph: { props: { name: "text", directed: "bool", diagram: "text" }, children: ["graph:node", "graph:edge", "graph:group", "graph:membership"] },
      node: { props: { key: "text", label: "text", kind: "text", members: "array:string", name: "text", length: "number" }, children: ["graph:node", "data:table"] },
      edge: { props: { label: "text", kind: "text", tailLabel: "text", headLabel: "text" }, relation: { roles: ["tail", "head"] } },
      group: { props: { key: "text", label: "text" } },
      membership: { props: {}, relation: { roles: ["group", "parent", "member"] } },
      tree: { props: {}, children: ["graph:node"] },
    },
  },
  geom: {
    name: "geom", version: 1, base: true,
    request: { projection: "text" },
    kinds: {
      solid: { props: { bounds: "array:float64", volume: "quantity:mm3", area: "quantity:mm2" }, children: SOLID_KINDS },
      geography: { props: { bounds: "array:float64", features: "int", positions: "int", geometryCounts: "array:int32" }, children: ["data:axis"] },
      cube: { props: { ...CSG_STYLE, size: LEN, center: "bool" } },
      cylinder: { props: { ...CSG_STYLE, height: "quantity:mm", radius: "quantity:mm", radius1: "quantity:mm", radius2: "quantity:mm", center: "bool", segments: "int" } },
      sphere: { props: { ...CSG_STYLE, radius: "quantity:mm", segments: "int" } },
      polyhedron: { props: { ...CSG_STYLE, points: "int", faces: "int" } },
      rectangle: { props: { ...CSG_STYLE, size: LEN, center: "bool" } },
      circle: { props: { ...CSG_STYLE, radius: "quantity:mm", segments: "int" } },
      polygon: { props: { ...CSG_STYLE, points: "int" } },
      extrude: { props: { ...CSG_STYLE, height: "quantity:mm", twist: "quantity:deg", scale: "number|array:float64", divisions: "int", center: "bool" }, children: PROFILES },
      revolve: { props: { ...CSG_STYLE, degrees: "quantity:deg", segments: "int" }, children: PROFILES },
      union: { props: CSG_STYLE, children: SOLID_KINDS },
      difference: { props: CSG_STYLE, children: SOLID_KINDS },
      intersection: { props: CSG_STYLE, children: SOLID_KINDS },
      translate: { props: { ...CSG_STYLE, offset: "array:float64" }, children: SOLID_KINDS },
      rotate: { props: { ...CSG_STYLE, angles: "array:float64" }, children: SOLID_KINDS },
      scale: { props: { ...CSG_STYLE, factor: "number|array:float64" }, children: SOLID_KINDS },
      mirror: { props: { ...CSG_STYLE, normal: "array:float64" }, children: SOLID_KINDS },
    },
  },
  draw: {
    name: "draw", version: 1, base: true,
    data: { direction: "text" },
    kinds: {
      drawing: { props: { unit: "text", extents: "array:float64", bounds: "array:float64", entityCounts: "array:int32", skippedCounts: "array:int32" }, children: ["data:axis", "draw:layer", "draw:block"] },
      layer: { props: { name: "text", visible: "bool", entityCount: "int" } },
      block: { props: { name: "text", entityCount: "int" } },
    },
  },
  // ---- type-specific vocabularies: only words that no base vocabulary has ----
  seq: {
    name: "seq", version: 1, base: false,
    kinds: {
      diagram: { props: {}, children: ["graph:node", "seq:message", "seq:block", "seq:note"] },
      message: { props: { text: "text", token: "text", dashed: "bool", arrowhead: "bool" }, relation: { roles: ["sender", "receiver"] } },
      block: { props: { kind: "text", label: "text" }, children: ["seq:message", "seq:block"] },
      note: { props: { placement: "text", text: "text" }, relation: { roles: ["about"] } },
    },
  },
  chart: {
    name: "chart", version: 1, base: false,
    kinds: {
      figure: { props: { title: "text" }, children: ["chart:axis", "chart:trace", "data:field"] },
      axis: { props: { scale: "text", title: "text", range: "array:float64" } },
      trace: { props: { kind: "text", name: "text", mode: "text", points: "int" }, relation: { roles: ["x", "y"] } },
    },
  },
  wave: {
    name: "wave", version: 1, base: false,
    request: { from: "number", to: "number", step: "number", signals: "array:string" },
    kinds: {
      dump: { props: { timescale: "quantity", start: "number", end: "number" }, children: ["wave:scope", "wave:variable", "wave:signal", "data:axis"] },
      scope: { props: { name: "text", kind: "text" }, children: ["wave:scope", "wave:variable"] },
      variable: { props: { name: "text", vtype: "text", size: "int", code: "text", range: "text", path: "text" } },
      signal: { props: { name: "text", path: "text", size: "int", wave: "array:string", data: "array:string" } },
    },
  },
  chem: {
    name: "chem", version: 1, base: false,
    data: { atoms: "int", bonds: "int" },
    kinds: {
      molecule: { props: { title: "text", atomCount: "int", bondCount: "int", explicitBondCount: "int", elementCounts: "array:int32" }, children: ["data:axis", "chem:atom", "chem:bond", "chem:cell"] },
      atom: { props: { element: "text", position: "array:float64", label: "text", residue: "text" } },
      bond: { props: {}, relation: { roles: ["atom"] } },
      cell: { props: { a: "quantity:angstrom", b: "quantity:angstrom", c: "quantity:angstrom", alpha: "quantity:deg", beta: "quantity:deg", gamma: "quantity:deg", vectors: "array:float64" } },
    },
  },
  fits: {
    name: "fits", version: 1, base: false,
    data: { format: "text" },
    kinds: {
      file: { props: {}, children: ["fits:hdu"] },
      hdu: { props: { index: "int", kind: "text", name: "text", bitpix: "int", dataBytes: "int" }, children: ["data:axis", "data:table", "data:field"] },
    },
  },
  cdf: {
    name: "cdf", version: 1, base: false,
    data: { type: "text", kind: "text", number: "int", elements: "int", compression: "text", sparse: "bool", varies: "bool" },
    kinds: {
      file: { props: { version: "int", release: "int", increment: "int", encoding: "text", majority: "text" }, children: ["data:attribute", "data:variable"] },
    },
  },
  dmn: { name: "dmn", version: 1, base: false, request: { decision: "text" }, data: { hitPolicy: "text", aggregation: "text", typeRef: "text" }, kinds: {} },
  newick: { name: "newick", version: 1, base: false, data: { support: "number" }, kinds: {} },
  dxf: { name: "dxf", version: 1, base: false, data: { insunits: "int", colour: "int", frozen: "bool" }, kinds: {} },
  csv: { name: "csv", version: 1, base: false, request: { x: "text", y: "text", header: "bool", type: "text" }, kinds: {} },
  tsv: { name: "tsv", version: 1, base: false, request: { x: "text", y: "text", header: "bool", type: "text" }, kinds: {} },
  touchstone: { name: "touchstone", version: 1, base: false, request: { ports: "int", view: "text", params: "text" }, kinds: {} },
  plot: { name: "plot", version: 1, base: false, request: { lenient: "bool" }, kinds: {} },
  sysml: { name: "sysml", version: 1, base: false, request: { view: "text", root: "text", lenient: "bool" }, open: "text", kinds: {} },
  modelica: { name: "modelica", version: 1, base: false, request: { view: "text" }, open: "text", kinds: {} },
  // open slots for the free attributes of a graph source (the schema holds them as a string map)
  dot: { name: "dot", version: 1, base: false, open: "text", kinds: {} },
  mermaid: { name: "mermaid", version: 1, base: false, request: { lenient: "bool" }, open: "text", kinds: {} },
  graphml: { name: "graphml", version: 1, base: false, request: { label: "text" }, open: "text", kinds: {} },
  gexf: { name: "gexf", version: 1, base: false, request: { label: "text" }, open: "text", kinds: {} },
  scxml: { name: "scxml", version: 1, base: false, open: "text", kinds: {} },
  cmmn: { name: "cmmn", version: 1, base: false, open: "text", kinds: {} },
};

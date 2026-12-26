import { BASE, type Vocabulary } from "../../src/model/vocabulary.ts";

// Domain words remain in the fit fixtures until their own phases.
export const VOCABS: Record<string,Vocabulary> = {
  ...BASE,
  seq: {
    name: "seq",
    kinds: {
      diagram: { props: {}, children: ["graph:node", "seq:message", "seq:block", "seq:note"] },
      message: { props: { text: "text", token: "text", dashed: "bool", arrowhead: "bool" }, relation: { roles: ["sender", "receiver"] } },
      block: { props: { kind: "text", label: "text" }, children: ["seq:message", "seq:block"] },
      note: { props: { placement: "text", text: "text" }, relation: { roles: ["about"] } },
    },
  },
  wave: {
    name: "wave",
    request: { from: "number", to: "number", step: "number", signals: "array:string" },
    kinds: {
      dump: { props: { timescale: "quantity", start: "number", end: "number" }, children: ["wave:scope", "wave:variable", "wave:signal", "data:axis"] },
      scope: { props: { name: "text", kind: "text" }, children: ["wave:scope", "wave:variable"] },
      variable: { props: { name: "text", vtype: "text", size: "int", code: "text", range: "text", path: "text" } },
      signal: { props: { name: "text", path: "text", size: "int", wave: "array:string", data: "array:string" } },
    },
  },
  chem: {
    name: "chem",
    data: { atoms: "int", bonds: "int" },
    kinds: {
      molecule: { props: { title: "text", atomCount: "int", bondCount: "int", explicitBondCount: "int", elementCounts: "array:int32" }, children: ["data:axis", "chem:atom", "chem:bond", "chem:cell"] },
      atom: { props: { element: "text", position: "array:float64", label: "text", residue: "text" } },
      bond: { props: {}, relation: { roles: ["atom"] } },
      cell: { props: { a: "quantity:angstrom", b: "quantity:angstrom", c: "quantity:angstrom", alpha: "quantity:deg", beta: "quantity:deg", gamma: "quantity:deg", vectors: "array:float64" } },
    },
  },
  fits: {
    name: "fits",
    data: { format: "text" },
    kinds: {
      file: { props: {}, children: ["fits:hdu"] },
      hdu: { props: { index: "int", kind: "text", name: "text", bitpix: "int", dataBytes: "int" }, children: ["data:axis", "data:table", "data:field"] },
    },
  },
  cdf: {
    name: "cdf",
    data: { type: "text", kind: "text", number: "int", elements: "int", compression: "text", sparse: "bool", varies: "bool" },
    kinds: {
      file: { props: { version: "int", release: "int", increment: "int", encoding: "text", majority: "text" }, children: ["data:attribute", "data:variable"] },
    },
  },
  dmn: { name: "dmn", request: { decision: "text" }, data: { hitPolicy: "text", aggregation: "text", typeRef: "text" }, kinds: {} },
  newick: { name: "newick", data: { support: "number" }, kinds: {} },
  dxf: { name: "dxf", data: { insunits: "int", colour: "int", frozen: "bool" }, kinds: {} },
  csv: { name: "csv", request: { x: "text", y: "text", header: "bool", type: "text" }, kinds: {} },
  tsv: { name: "tsv", request: { x: "text", y: "text", header: "bool", type: "text" }, kinds: {} },
  touchstone: { name: "touchstone", request: { ports: "int", view: "text", params: "text" }, kinds: {} },
  plot: { name: "plot", request: { lenient: "bool" }, kinds: {} },
  sysml: { name: "sysml", request: { view: "text", root: "text", lenient: "bool" }, open: "text", kinds: {} },
  modelica: { name: "modelica", request: { view: "text" }, open: "text", kinds: {} },
  // open slots for the free attributes of a graph source (the schema holds them as a string map)
  dot: { name: "dot", open: "text", kinds: {} },
  mermaid: { name: "mermaid", request: { lenient: "bool" }, open: "text", kinds: {} },
  graphml: { name: "graphml", request: { label: "text" }, open: "text", kinds: {} },
  gexf: { name: "gexf", request: { label: "text" }, open: "text", kinds: {} },
  scxml: { name: "scxml", open: "text", kinds: {} },
  cmmn: { name: "cmmn", open: "text", kinds: {} },
};

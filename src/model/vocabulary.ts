/** One kind in a bundled vocabulary. A missing child list permits no children. */
export interface Kind {
  props: Record<string, string>;
  relation?: { roles: string[] };
  children?: string[];
  definition?: boolean;
  portNames?: boolean;
  byUse?: string[];
  sourceLevels?: string[];
}

/** Bundled, declarative kind and slot definitions. No document can install a definition. */
export interface Vocabulary {
  version?: string;
  units?: ReadonlySet<string>;
  name: string;
  kinds: Record<string, Kind>;
  request?: Record<string, string>;
  open?: string;
  data?: Record<string, string>;
}

/** The unit codes of the initial core. Units never load a remote definition. */
export const UNITS = new Set(["1","m","cm","mm","km","um","nm","mm2","mm3","angstrom","rad","deg","s","ms","us","ns","ps","fs","Hz","kHz","MHz","GHz","dB","V","A","K","px","pt","in","ft","kg","g","mol","%"]);

const LEN = "quantity:mm|array:float64";
const CSG_STYLE = { name: "text", color: "array:float64" };
const SOLID_KINDS = ["geom:cube", "geom:cylinder", "geom:sphere", "geom:polyhedron", "geom:rectangle", "geom:circle", "geom:polygon", "geom:extrude", "geom:revolve", "geom:union", "geom:difference", "geom:intersection", "geom:translate", "geom:rotate", "geom:scale", "geom:mirror"];
const PROFILES = ["geom:rectangle", "geom:circle", "geom:polygon"];

/** Initial shared vocabulary definitions, keyed by project id. */
export const BASE: Record<string, Vocabulary> = {
  data: {
    name: "data",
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
    name: "graph",
    kinds: {
      graph: { props: { name: "text", directed: "bool", diagram: "text" }, children: ["graph:node", "graph:edge", "graph:group", "graph:membership"] },
      node: { portNames:true, props: { key: "text", label: "text", kind: "text", members: "array:string", name: "text", length: "number" }, children: ["graph:node", "data:table"] },
      edge: { props: { label: "text", kind: "text", tailLabel: "text", headLabel: "text" }, relation: { roles: ["tail", "head"] } },
      group: { props: { key: "text", label: "text" } },
      membership: { props: {}, relation: { roles: ["group", "parent", "member"] } },
      tree: { props: {}, children: ["graph:node"] },
    },
  },
  geom: {
    name: "geom",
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
    name: "draw",
    data: { direction: "text" },
    kinds: {
      drawing: { props: { unit: "text", extents: "array:float64", bounds: "array:float64", entityCounts: "array:int32", skippedCounts: "array:int32" }, children: ["data:axis", "draw:layer", "draw:block", "draw:group", "draw:line", "core:use"] },
      layer: { props: { name: "text", visible: "bool", entityCount: "int" } },
      block: { props: { name: "text", entityCount: "int" }, definition: true, children: ["draw:line","draw:block","draw:group","core:use"] },
      group: { props: {}, definition: true, children: ["draw:line","draw:group","core:use"] },
      line: { byUse:["color"], props: { x1:"number",y1:"number",x2:"number",y2:"number",color:"text" } },
    },
  },
  chart: {
    name: "chart",
    kinds: {
      figure: { props: { title: "text" }, children: ["chart:axis", "chart:trace", "data:field"] },
      axis: { props: { scale: "text", title: "text", range: "array:float64" } },
      trace: { props: { kind: "text", name: "text", mode: "text", points: "int" }, relation: { roles: ["x", "y"] } },
    },
  },
  doc: {
    name:"doc", kinds:{
      document:{props:{title:"text"},children:["doc:paragraph","doc:heading","doc:code","core:embed","core:error"]},
      paragraph:{props:{text:"text"},children:["doc:text","core:embed"]},
      text:{props:{text:"text"}}, heading:{props:{depth:"int",text:"text"}}, code:{props:{text:"text",language:"text"}},
    },
  },
  unit: {name:"unit", kinds:{frame:{props:{length:"text",angle:"text",time:"text"}}}},
};

/** Core kinds have no user-supplied binding. */
export const CORE: Vocabulary = {
  name:"core",
  kinds:{
    comment:{props:{text:"text"}},
    axis: {props:{name:"text",length:"int|text",symbol:"text",coordinates:"array",start:"number",step:"number",unit:"text",epoch:"text",calendar:"text",tick:"tick",units:"texts",scale:"text",timescale:"text"}},
    table:{props:{rowAxis:"text"},children:["core:axis","data:column"]},
    embed:{props:{}}, error:{props:{code:"text",message:"text"}}, unlowered:{props:{}},
    view:{props:{name:"text",target:"ref"}},
    opaque:{props:{mediaType:"text",inputType:"text",text:"text",chunk:"chunk"}},
    use:{props:{color:"text"},relation:{roles:["definition"]}},
  },
};

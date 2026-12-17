import { BROWSER_HEADERS, NATIVE_HEADERS } from "./mermaid/diagrams.ts";
import type { InputType, OutputFormat } from "./types.ts";

/**
 * One route of a pair: the part of its inputs that one stage draws. The inputs of a route are the Mermaid header words
 * in `diagrams`, or the requests that set `option`.
 */
export interface RouteSpec {
  /** `native` is the engine own layout. `browser` is a drawing of the browser stage. */
  route: "native" | "browser";
  /** The stage that the route needs. */
  stage: string;
  /** The Mermaid header words that take the route. */
  diagrams?: readonly string[];
  /** The option of the request, with the value that starts the route. */
  option?: { name: string; value: boolean };
}

/** One (input, output) pair of the design, with the stage that renders it. */
export interface PairSpec {
  type: InputType;
  format: OutputFormat;
  stage: string;
  /** A note on the pair that its stage alone does not tell. */
  note?: string;
  /** The routes of the pair, when its inputs do not all need the same stage. The capability answer reads this list. */
  routes?: readonly RouteSpec[];
}

/** The note of the Mermaid svg and png pairs, whose stage depends on the diagram type. */
const MERMAID_NOTE = "types other than class, state and sequence need the browser stage";

/** The note of the Mermaid json pair, which has no route to the browser stage. */
const MERMAID_JSON_NOTE = "class, state and sequence diagrams only; each other type rejects with E_UNSUPPORTED";

/** The note of the TikZ pairs: the TeX bundles are a need of every TikZ render, and the download has a policy. */
const TEX_NOTE = "the TeX bundles load on first use from texBundleUrl or cacheDir; a download needs allowNetwork tex-bundles";

/**
 * The routes of a Mermaid pair. A native diagram needs `nativeStage`: the graph stage for svg and png, and the browser
 * stage for pdf, webp and jpeg, where the browser prints or captures the native drawing. Any other diagram is drawn by the browser stage.
 */
function mermaidRoutes(nativeStage: string): readonly RouteSpec[] {
  return [
    { route: "native", stage: nativeStage, diagrams: [...NATIVE_HEADERS.keys()] },
    { route: "browser", stage: "browser", diagrams: BROWSER_HEADERS },
  ];
}

/** The pairs of the design section "Scope". A pair missing here is unsupported. */
export const PAIRS: readonly PairSpec[] = [
  { type: "dot", format: "svg", stage: "graph" },
  { type: "dot", format: "png", stage: "graph" },
  { type: "dot", format: "webp", stage: "browser" },
  { type: "dot", format: "jpeg", stage: "browser" },
  { type: "dot", format: "pdf", stage: "browser" },
  { type: "dot", format: "json", stage: "graph" },
  { type: "mermaid", format: "svg", stage: "graph", note: MERMAID_NOTE, routes: mermaidRoutes("graph") },
  { type: "mermaid", format: "png", stage: "graph", note: MERMAID_NOTE, routes: mermaidRoutes("graph") },
  { type: "mermaid", format: "webp", stage: "browser", routes: mermaidRoutes("browser") },
  { type: "mermaid", format: "jpeg", stage: "browser", routes: mermaidRoutes("browser") },
  { type: "mermaid", format: "pdf", stage: "browser", routes: mermaidRoutes("browser") },
  { type: "mermaid", format: "json", stage: "graph", note: MERMAID_JSON_NOTE },
  { type: "math", format: "svg", stage: "math" },
  { type: "math", format: "png", stage: "math" },
  { type: "math", format: "webp", stage: "browser" },
  { type: "math", format: "jpeg", stage: "browser" },
  { type: "math", format: "pdf", stage: "browser" },
  { type: "math", format: "mathml", stage: "math" },
  { type: "tikz", format: "svg", stage: "tex", note: TEX_NOTE },
  { type: "tikz", format: "png", stage: "tex", note: TEX_NOTE },
  { type: "tikz", format: "webp", stage: "browser", note: TEX_NOTE },
  { type: "tikz", format: "jpeg", stage: "browser", note: TEX_NOTE },
  { type: "tikz", format: "pdf", stage: "browser", note: TEX_NOTE },
  { type: "plot", format: "svg", stage: "plot" },
  { type: "plot", format: "png", stage: "plot" },
  { type: "plot", format: "webp", stage: "browser" },
  { type: "plot", format: "jpeg", stage: "browser" },
  { type: "plot", format: "pdf", stage: "browser" },
  { type: "plot", format: "html", stage: "plot" },
  { type: "plot", format: "json", stage: "plot" },
  { type: "csv", format: "svg", stage: "plot" },
  { type: "csv", format: "png", stage: "plot" },
  { type: "csv", format: "webp", stage: "browser" },
  { type: "csv", format: "jpeg", stage: "browser" },
  { type: "csv", format: "pdf", stage: "browser" },
  { type: "csv", format: "html", stage: "plot" },
  { type: "csv", format: "json", stage: "plot" },
  { type: "tsv", format: "svg", stage: "plot" },
  { type: "tsv", format: "png", stage: "plot" },
  { type: "tsv", format: "webp", stage: "browser" },
  { type: "tsv", format: "jpeg", stage: "browser" },
  { type: "tsv", format: "pdf", stage: "browser" },
  { type: "tsv", format: "html", stage: "plot" },
  { type: "tsv", format: "json", stage: "plot" },
  { type: "jcamp", format: "svg", stage: "plot" },
  { type: "jcamp", format: "png", stage: "plot" },
  { type: "jcamp", format: "webp", stage: "browser" },
  { type: "jcamp", format: "jpeg", stage: "browser" },
  { type: "jcamp", format: "pdf", stage: "browser" },
  { type: "jcamp", format: "html", stage: "plot" },
  { type: "jcamp", format: "json", stage: "plot" },
  { type: "smiles", format: "svg", stage: "chem" },
  { type: "smiles", format: "png", stage: "chem" },
  { type: "smiles", format: "webp", stage: "browser" },
  { type: "smiles", format: "jpeg", stage: "browser" },
  { type: "smiles", format: "pdf", stage: "browser" },
  { type: "mol", format: "svg", stage: "chem" },
  { type: "mol", format: "png", stage: "chem" },
  { type: "mol", format: "webp", stage: "browser" },
  { type: "mol", format: "jpeg", stage: "browser" },
  { type: "mol", format: "pdf", stage: "browser" },
  { type: "sdf", format: "svg", stage: "chem" },
  { type: "sdf", format: "png", stage: "chem" },
  { type: "sdf", format: "webp", stage: "browser" },
  { type: "sdf", format: "jpeg", stage: "browser" },
  { type: "sdf", format: "pdf", stage: "browser" },
  { type: "sdf", format: "json", stage: "chem" },
  { type: "sysml", format: "svg", stage: "graph" },
  { type: "sysml", format: "png", stage: "graph" },
  { type: "sysml", format: "webp", stage: "browser" },
  { type: "sysml", format: "jpeg", stage: "browser" },
  { type: "sysml", format: "pdf", stage: "browser" },
  { type: "sysml", format: "json", stage: "graph" },
  { type: "wavedrom", format: "svg", stage: "wavedrom" },
  { type: "wavedrom", format: "png", stage: "wavedrom" },
  { type: "wavedrom", format: "webp", stage: "browser" },
  { type: "wavedrom", format: "jpeg", stage: "browser" },
  { type: "wavedrom", format: "pdf", stage: "browser" },
  { type: "vcd", format: "svg", stage: "wavedrom" },
  { type: "vcd", format: "png", stage: "wavedrom" },
  { type: "vcd", format: "webp", stage: "browser" },
  { type: "vcd", format: "jpeg", stage: "browser" },
  { type: "vcd", format: "pdf", stage: "browser" },
  { type: "vcd", format: "json", stage: "wavedrom" },
  { type: "bpmn", format: "svg", stage: "graph" },
  { type: "bpmn", format: "png", stage: "graph" },
  { type: "bpmn", format: "webp", stage: "browser" },
  { type: "bpmn", format: "jpeg", stage: "browser" },
  { type: "bpmn", format: "pdf", stage: "browser" },
  { type: "scxml", format: "svg", stage: "graph" },
  { type: "scxml", format: "png", stage: "graph" },
  { type: "scxml", format: "webp", stage: "browser" },
  { type: "scxml", format: "jpeg", stage: "browser" },
  { type: "scxml", format: "pdf", stage: "browser" },
  { type: "scxml", format: "json", stage: "graph" },
  { type: "touchstone", format: "svg", stage: "plot" },
  { type: "touchstone", format: "png", stage: "plot" },
  { type: "touchstone", format: "webp", stage: "browser" },
  { type: "touchstone", format: "jpeg", stage: "browser" },
  { type: "touchstone", format: "pdf", stage: "browser" },
  { type: "touchstone", format: "html", stage: "plot" },
  { type: "touchstone", format: "json", stage: "plot" },
  { type: "newick", format: "svg", stage: "newick" },
  { type: "newick", format: "png", stage: "newick" },
  { type: "newick", format: "webp", stage: "browser" },
  { type: "newick", format: "jpeg", stage: "browser" },
  { type: "newick", format: "pdf", stage: "browser" },
  { type: "newick", format: "json", stage: "newick" },
  { type: "dmn", format: "svg", stage: "graph" },
  { type: "dmn", format: "png", stage: "graph" },
  { type: "dmn", format: "webp", stage: "browser" },
  { type: "dmn", format: "jpeg", stage: "browser" },
  { type: "dmn", format: "pdf", stage: "browser" },
  { type: "dmn", format: "json", stage: "dmn" },
  { type: "dmn", format: "md", stage: "dmn" },
  { type: "mathml", format: "svg", stage: "math" },
  { type: "mathml", format: "png", stage: "math" },
  { type: "mathml", format: "webp", stage: "browser" },
  { type: "mathml", format: "jpeg", stage: "browser" },
  { type: "mathml", format: "pdf", stage: "browser" },
  { type: "graphml", format: "svg", stage: "graph" },
  { type: "graphml", format: "png", stage: "graph" },
  { type: "graphml", format: "webp", stage: "browser" },
  { type: "graphml", format: "jpeg", stage: "browser" },
  { type: "graphml", format: "pdf", stage: "browser" },
  { type: "graphml", format: "json", stage: "graph" },
  { type: "gexf", format: "svg", stage: "graph" },
  { type: "gexf", format: "png", stage: "graph" },
  { type: "gexf", format: "webp", stage: "browser" },
  { type: "gexf", format: "jpeg", stage: "browser" },
  { type: "gexf", format: "pdf", stage: "browser" },
  { type: "gexf", format: "json", stage: "graph" },
  { type: "geojson", format: "svg", stage: "geojson" },
  { type: "geojson", format: "png", stage: "geojson" },
  { type: "geojson", format: "webp", stage: "browser" },
  { type: "geojson", format: "jpeg", stage: "browser" },
  { type: "geojson", format: "pdf", stage: "browser" },
  { type: "geojson", format: "json", stage: "geojson" },
  { type: "step", format: "html", stage: "mesh" },
  { type: "step", format: "png", stage: "browser" },
  { type: "step", format: "webp", stage: "browser" },
  { type: "step", format: "jpeg", stage: "browser" },
  { type: "step", format: "glb", stage: "mesh" },
  { type: "step", format: "usda", stage: "mesh" },
  { type: "step", format: "usdz", stage: "mesh" },
  { type: "step", format: "dxf", stage: "mesh" },
  { type: "step", format: "svg", stage: "mesh" },
  { type: "step", format: "pdf", stage: "browser" },
  { type: "iges", format: "html", stage: "mesh" },
  { type: "iges", format: "png", stage: "browser" },
  { type: "iges", format: "webp", stage: "browser" },
  { type: "iges", format: "jpeg", stage: "browser" },
  { type: "iges", format: "glb", stage: "mesh" },
  { type: "iges", format: "usda", stage: "mesh" },
  { type: "iges", format: "usdz", stage: "mesh" },
  { type: "iges", format: "dxf", stage: "mesh" },
  { type: "iges", format: "svg", stage: "mesh" },
  { type: "iges", format: "pdf", stage: "browser" },
  { type: "brep", format: "html", stage: "mesh" },
  { type: "brep", format: "png", stage: "browser" },
  { type: "brep", format: "webp", stage: "browser" },
  { type: "brep", format: "jpeg", stage: "browser" },
  { type: "brep", format: "glb", stage: "mesh" },
  { type: "brep", format: "usda", stage: "mesh" },
  { type: "brep", format: "usdz", stage: "mesh" },
  { type: "brep", format: "dxf", stage: "mesh" },
  { type: "brep", format: "svg", stage: "mesh" },
  { type: "brep", format: "pdf", stage: "browser" },
  { type: "stl", format: "html", stage: "mesh" },
  { type: "stl", format: "png", stage: "browser" },
  { type: "stl", format: "webp", stage: "browser" },
  { type: "stl", format: "jpeg", stage: "browser" },
  { type: "stl", format: "glb", stage: "mesh" },
  { type: "stl", format: "usda", stage: "mesh" },
  { type: "stl", format: "usdz", stage: "mesh" },
  { type: "stl", format: "dxf", stage: "mesh" },
  { type: "glb", format: "html", stage: "mesh" },
  { type: "glb", format: "png", stage: "browser" },
  { type: "glb", format: "webp", stage: "browser" },
  { type: "glb", format: "jpeg", stage: "browser" },
  { type: "glb", format: "stl", stage: "mesh" },
  { type: "glb", format: "usda", stage: "mesh" },
  { type: "glb", format: "usdz", stage: "mesh" },
  { type: "glb", format: "dxf", stage: "mesh" },
  { type: "stl", format: "svg", stage: "mesh" },
  { type: "stl", format: "pdf", stage: "browser" },
  { type: "glb", format: "svg", stage: "mesh" },
  { type: "glb", format: "pdf", stage: "browser" },
  { type: "fits", format: "png", stage: "fits" },
  { type: "fits", format: "webp", stage: "browser" },
  { type: "fits", format: "jpeg", stage: "browser" },
  { type: "fits", format: "json", stage: "fits" },
  { type: "fits", format: "svg", stage: "plot" },
  { type: "fits", format: "pdf", stage: "browser" },
  { type: "fits", format: "html", stage: "plot" },
  { type: "cad", format: "html", stage: "mesh" },
  { type: "cad", format: "png", stage: "browser" },
  { type: "cad", format: "webp", stage: "browser" },
  { type: "cad", format: "jpeg", stage: "browser" },
  { type: "cad", format: "glb", stage: "mesh" },
  { type: "cad", format: "stl", stage: "mesh" },
  { type: "cad", format: "3mf", stage: "mesh" },
  { type: "cad", format: "usda", stage: "mesh" },
  { type: "cad", format: "usdz", stage: "mesh" },
  { type: "cad", format: "dxf", stage: "mesh" },
  { type: "cad", format: "md", stage: "mesh" },
  { type: "cad", format: "svg", stage: "mesh" },
  { type: "cad", format: "pdf", stage: "browser" },
  { type: "cad", format: "json", stage: "mesh" },
  { type: "xyz", format: "html", stage: "mesh" },
  { type: "xyz", format: "png", stage: "browser" },
  { type: "xyz", format: "webp", stage: "browser" },
  { type: "xyz", format: "jpeg", stage: "browser" },
  { type: "xyz", format: "glb", stage: "mesh" },
  { type: "html", format: "png", stage: "browser" },
  { type: "html", format: "webp", stage: "browser" },
  { type: "html", format: "jpeg", stage: "browser" },
  { type: "html", format: "pdf", stage: "browser" },
  {
    type: "html",
    format: "md",
    stage: "html",
    routes: [
      { route: "native", stage: "html" },
      { route: "browser", stage: "browser", option: { name: "browser", value: true } },
    ],
  },
  { type: "markdown", format: "html", stage: "markdown" },
  { type: "markdown", format: "pdf", stage: "browser" },
  { type: "ipynb", format: "html", stage: "markdown" },
  { type: "ipynb", format: "pdf", stage: "browser" },
  { type: "ipynb", format: "md", stage: "markdown" },
];

/** Returns the pair of the table, or undefined when the design does not list it. */
export function findPair(type: InputType, format: OutputFormat): PairSpec | undefined {
  return PAIRS.find((p) => p.type === type && p.format === format);
}

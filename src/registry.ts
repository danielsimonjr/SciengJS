import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import { serveBundles, texCoreFiles, type BundleService, type BundleSettings } from "./tex/bundles.ts";

/** One backend: the module that the worker loads for a (type, format) pair. */
export interface BackendEntry {
  /** The backend name that a result reports, for example "graph/viz". */
  backend: string;
  /** An absolute file URL of a module that exports `render`. */
  moduleUrl: string;
  /**
   * Loads data in the parent process before the worker starts. The worker gets the result as `settings.texCore`.
   * A preload that returns undefined or rejects leaves the worker to load the data itself.
   */
  preload?: (settings: BundleSettings, source: string | Uint8Array) => Promise<ReadonlyMap<string, Uint8Array> | undefined>;
  /**
   * Opens a service of the parent process for the worker of one render. The worker gets its port as `settings.texBundles`.
   * The parent ends the service when the render is over, whatever its result.
   */
  serve?: (settings: BundleSettings) => BundleService;
}

/** Maps "type:format" to a backend. A key is missing when no backend is built in. */
export type Registry = Record<string, BackendEntry>;

/** The URL of a backend module of this package. The extension follows the build: .ts from src, .js from dist. */
function backendUrl(name: string): string {
  const extension = extname(fileURLToPath(import.meta.url));
  return new URL(`./${name}${extension}`, import.meta.url).href;
}

/**
 * The preload of the tikz entries. It does not read the source: the package scan runs in the worker, under the time
 * limit of the render. Every tikz render needs the core bundle, so the preload loads it for each text source. When the
 * load fails, the worker reports the error after its package scan, so a package error comes first, as without a preload.
 */
async function texPreload(settings: BundleSettings, source: string | Uint8Array): Promise<ReadonlyMap<string, Uint8Array> | undefined> {
  if (typeof source !== "string") return undefined;
  return texCoreFiles(settings);
}

/** The service of the tikz entries: the parent loads each extra bundle once for all workers. */
const texServe = (settings: BundleSettings): BundleService => serveBundles(settings);

/** The module of the call `check`. The worker calls its export `check`. */
export const CHECK_MODULE_URL: string = backendUrl("check/backend");

/** The backends of this build. */
export const DEFAULT_REGISTRY: Registry = {
  "dot:svg": { backend: "graph/viz", moduleUrl: backendUrl("graph/backend-svg") },
  "dot:png": { backend: "graph/viz+raster/resvg", moduleUrl: backendUrl("graph/backend-png") },
  "math:svg": { backend: "math/mathjax", moduleUrl: backendUrl("math/backend-svg") },
  "math:png": { backend: "math/mathjax+raster/resvg", moduleUrl: backendUrl("math/backend-png") },
  "math:pdf": { backend: "math/mathjax+browser/chromium", moduleUrl: backendUrl("math/backend-pdf") },
  "plot:svg": { backend: "plot/svg", moduleUrl: backendUrl("plot/backend-svg") },
  "plot:png": { backend: "plot/svg+raster/resvg", moduleUrl: backendUrl("plot/backend-png") },
  "plot:pdf": { backend: "plot/svg+browser/chromium", moduleUrl: backendUrl("plot/backend-pdf") },
  "plot:html": { backend: "plot/plotly", moduleUrl: backendUrl("plot/backend-html") },
  "csv:svg": { backend: "plot/svg", moduleUrl: backendUrl("plot/backend-svg") },
  "csv:png": { backend: "plot/svg+raster/resvg", moduleUrl: backendUrl("plot/backend-png") },
  "csv:pdf": { backend: "plot/svg+browser/chromium", moduleUrl: backendUrl("plot/backend-pdf") },
  "csv:html": { backend: "plot/plotly", moduleUrl: backendUrl("plot/backend-html") },
  "tsv:svg": { backend: "plot/svg", moduleUrl: backendUrl("plot/backend-svg") },
  "tsv:png": { backend: "plot/svg+raster/resvg", moduleUrl: backendUrl("plot/backend-png") },
  "tsv:pdf": { backend: "plot/svg+browser/chromium", moduleUrl: backendUrl("plot/backend-pdf") },
  "tsv:html": { backend: "plot/plotly", moduleUrl: backendUrl("plot/backend-html") },
  "jcamp:svg": { backend: "plot/svg", moduleUrl: backendUrl("plot/backend-svg") },
  "jcamp:png": { backend: "plot/svg+raster/resvg", moduleUrl: backendUrl("plot/backend-png") },
  "jcamp:pdf": { backend: "plot/svg+browser/chromium", moduleUrl: backendUrl("plot/backend-pdf") },
  "jcamp:html": { backend: "plot/plotly", moduleUrl: backendUrl("plot/backend-html") },
  "smiles:svg": { backend: "chem/openchemlib", moduleUrl: backendUrl("chem/backend-svg") },
  "smiles:png": { backend: "chem/openchemlib+raster/resvg", moduleUrl: backendUrl("chem/backend-png") },
  "smiles:pdf": { backend: "chem/openchemlib+browser/chromium", moduleUrl: backendUrl("chem/backend-pdf") },
  "mol:svg": { backend: "chem/openchemlib", moduleUrl: backendUrl("chem/backend-svg") },
  "mol:png": { backend: "chem/openchemlib+raster/resvg", moduleUrl: backendUrl("chem/backend-png") },
  "mol:pdf": { backend: "chem/openchemlib+browser/chromium", moduleUrl: backendUrl("chem/backend-pdf") },
  "sdf:svg": { backend: "chem/openchemlib", moduleUrl: backendUrl("chem/backend-svg") },
  "sdf:png": { backend: "chem/openchemlib+raster/resvg", moduleUrl: backendUrl("chem/backend-png") },
  "sdf:pdf": { backend: "chem/openchemlib+browser/chromium", moduleUrl: backendUrl("chem/backend-pdf") },
  "mermaid:svg": { backend: "mermaid/native", moduleUrl: backendUrl("mermaid/backend-svg") },
  "mermaid:png": { backend: "mermaid/native+raster/resvg", moduleUrl: backendUrl("mermaid/backend-png") },
  "dot:pdf": { backend: "graph/viz+browser/chromium", moduleUrl: backendUrl("graph/backend-pdf") },
  "mermaid:pdf": { backend: "mermaid/browser/chromium", moduleUrl: backendUrl("mermaid/backend-pdf") },
  "html:png": { backend: "browser/chromium", moduleUrl: backendUrl("browser/backend-png") },
  "html:pdf": { backend: "browser/chromium", moduleUrl: backendUrl("browser/backend-pdf") },
  "html:md": { backend: "html/md", moduleUrl: backendUrl("html/backend-md") },
  "step:glb": { backend: "mesh/occt+glb", moduleUrl: backendUrl("mesh/backend-glb") },
  "iges:glb": { backend: "mesh/occt+glb", moduleUrl: backendUrl("mesh/backend-glb") },
  "brep:glb": { backend: "mesh/occt+glb", moduleUrl: backendUrl("mesh/backend-glb") },
  "step:html": { backend: "mesh/occt+viewer", moduleUrl: backendUrl("mesh/backend-html") },
  "iges:html": { backend: "mesh/occt+viewer", moduleUrl: backendUrl("mesh/backend-html") },
  "brep:html": { backend: "mesh/occt+viewer", moduleUrl: backendUrl("mesh/backend-html") },
  "step:usda": { backend: "mesh/occt+usda", moduleUrl: backendUrl("mesh/backend-usda") },
  "step:usdz": { backend: "mesh/occt+usdz", moduleUrl: backendUrl("mesh/backend-usdz") },
  "step:dxf": { backend: "mesh/occt+manifold+dxf", moduleUrl: backendUrl("mesh/backend-dxf") },
  "iges:usda": { backend: "mesh/occt+usda", moduleUrl: backendUrl("mesh/backend-usda") },
  "iges:usdz": { backend: "mesh/occt+usdz", moduleUrl: backendUrl("mesh/backend-usdz") },
  "iges:dxf": { backend: "mesh/occt+manifold+dxf", moduleUrl: backendUrl("mesh/backend-dxf") },
  "brep:usda": { backend: "mesh/occt+usda", moduleUrl: backendUrl("mesh/backend-usda") },
  "brep:usdz": { backend: "mesh/occt+usdz", moduleUrl: backendUrl("mesh/backend-usdz") },
  "brep:dxf": { backend: "mesh/occt+manifold+dxf", moduleUrl: backendUrl("mesh/backend-dxf") },
  "step:png": { backend: "mesh/occt+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "iges:png": { backend: "mesh/occt+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "brep:png": { backend: "mesh/occt+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "step:svg": { backend: "mesh/occt+manifold+drawing", moduleUrl: backendUrl("mesh/backend-svg") },
  "iges:svg": { backend: "mesh/occt+manifold+drawing", moduleUrl: backendUrl("mesh/backend-svg") },
  "brep:svg": { backend: "mesh/occt+manifold+drawing", moduleUrl: backendUrl("mesh/backend-svg") },
  "step:pdf": { backend: "mesh/occt+manifold+drawing+browser/chromium", moduleUrl: backendUrl("mesh/backend-pdf") },
  "iges:pdf": { backend: "mesh/occt+manifold+drawing+browser/chromium", moduleUrl: backendUrl("mesh/backend-pdf") },
  "brep:pdf": { backend: "mesh/occt+manifold+drawing+browser/chromium", moduleUrl: backendUrl("mesh/backend-pdf") },
  "stl:glb": { backend: "mesh/stl+glb", moduleUrl: backendUrl("mesh/backend-glb") },
  "stl:html": { backend: "mesh/stl+viewer", moduleUrl: backendUrl("mesh/backend-html") },
  "stl:usda": { backend: "mesh/stl+usda", moduleUrl: backendUrl("mesh/backend-usda") },
  "stl:usdz": { backend: "mesh/stl+usdz", moduleUrl: backendUrl("mesh/backend-usdz") },
  "stl:dxf": { backend: "mesh/stl+manifold+dxf", moduleUrl: backendUrl("mesh/backend-dxf") },
  "stl:png": { backend: "mesh/stl+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "glb:stl": { backend: "mesh/gltf+stl", moduleUrl: backendUrl("mesh/backend-stl") },
  "glb:html": { backend: "mesh/gltf+viewer", moduleUrl: backendUrl("mesh/backend-html") },
  "glb:usda": { backend: "mesh/gltf+usda", moduleUrl: backendUrl("mesh/backend-usda") },
  "glb:usdz": { backend: "mesh/gltf+usdz", moduleUrl: backendUrl("mesh/backend-usdz") },
  "glb:dxf": { backend: "mesh/gltf+manifold+dxf", moduleUrl: backendUrl("mesh/backend-dxf") },
  "glb:png": { backend: "mesh/gltf+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "stl:svg": { backend: "mesh/stl+manifold+drawing", moduleUrl: backendUrl("mesh/backend-svg") },
  "stl:pdf": { backend: "mesh/stl+manifold+drawing+browser/chromium", moduleUrl: backendUrl("mesh/backend-pdf") },
  "glb:svg": { backend: "mesh/gltf+manifold+drawing", moduleUrl: backendUrl("mesh/backend-svg") },
  "glb:pdf": { backend: "mesh/gltf+manifold+drawing+browser/chromium", moduleUrl: backendUrl("mesh/backend-pdf") },
  "cad:glb": { backend: "mesh/manifold+glb", moduleUrl: backendUrl("mesh/backend-glb") },
  "cad:stl": { backend: "mesh/manifold+stl", moduleUrl: backendUrl("mesh/backend-stl") },
  "cad:3mf": { backend: "mesh/manifold+3mf", moduleUrl: backendUrl("mesh/backend-3mf") },
  "cad:usda": { backend: "mesh/manifold+usda", moduleUrl: backendUrl("mesh/backend-usda") },
  "cad:usdz": { backend: "mesh/manifold+usdz", moduleUrl: backendUrl("mesh/backend-usdz") },
  "cad:dxf": { backend: "mesh/manifold+dxf", moduleUrl: backendUrl("mesh/backend-dxf") },
  "cad:md": { backend: "mesh/manifold+dfm", moduleUrl: backendUrl("mesh/backend-dfm") },
  "cad:html": { backend: "mesh/manifold+viewer", moduleUrl: backendUrl("mesh/backend-html") },
  "cad:png": { backend: "mesh/manifold+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "cad:svg": { backend: "mesh/manifold+drawing", moduleUrl: backendUrl("mesh/backend-svg") },
  "cad:pdf": { backend: "mesh/manifold+drawing+browser/chromium", moduleUrl: backendUrl("mesh/backend-pdf") },
  "tikz:svg": { backend: "tex/etex", moduleUrl: backendUrl("tex/backend-svg"), preload: texPreload, serve: texServe },
  "tikz:png": { backend: "tex/etex+raster/resvg", moduleUrl: backendUrl("tex/backend-png"), preload: texPreload, serve: texServe },
  "tikz:pdf": { backend: "tex/etex+browser/chromium", moduleUrl: backendUrl("tex/backend-pdf"), preload: texPreload, serve: texServe },
  "sysml:svg": { backend: "sysml/graph", moduleUrl: backendUrl("sysml/backend-svg") },
  "sysml:png": { backend: "sysml/graph+raster/resvg", moduleUrl: backendUrl("sysml/backend-png") },
  "sysml:pdf": { backend: "sysml/graph+browser/chromium", moduleUrl: backendUrl("sysml/backend-pdf") },
  "dot:json": { backend: "graph/viz+structure", moduleUrl: backendUrl("graph/backend-json") },
  "mermaid:json": { backend: "mermaid/native+structure", moduleUrl: backendUrl("mermaid/backend-json") },
  "sysml:json": { backend: "sysml/structure", moduleUrl: backendUrl("sysml/backend-json") },
  "plot:json": { backend: "plot/structure", moduleUrl: backendUrl("plot/backend-json") },
  "csv:json": { backend: "plot/structure", moduleUrl: backendUrl("plot/backend-json") },
  "tsv:json": { backend: "plot/structure", moduleUrl: backendUrl("plot/backend-json") },
  "sdf:json": { backend: "chem/structure", moduleUrl: backendUrl("chem/backend-json") },
  "jcamp:json": { backend: "plot/structure", moduleUrl: backendUrl("plot/backend-json") },
  "cad:json": { backend: "mesh/manifold+structure", moduleUrl: backendUrl("mesh/backend-json") },
  "wavedrom:svg": { backend: "wavedrom/svg", moduleUrl: backendUrl("wavedrom/backend-svg") },
  "wavedrom:png": { backend: "wavedrom/svg+raster/resvg", moduleUrl: backendUrl("wavedrom/backend-png") },
  "wavedrom:pdf": { backend: "wavedrom/svg+browser/chromium", moduleUrl: backendUrl("wavedrom/backend-pdf") },
  "vcd:svg": { backend: "wavedrom/vcd", moduleUrl: backendUrl("vcd/backend-svg") },
  "vcd:png": { backend: "wavedrom/vcd+raster/resvg", moduleUrl: backendUrl("vcd/backend-png") },
  "vcd:pdf": { backend: "wavedrom/vcd+browser/chromium", moduleUrl: backendUrl("vcd/backend-pdf") },
  "vcd:json": { backend: "wavedrom/vcd+structure", moduleUrl: backendUrl("vcd/backend-json") },
  "vcd:webp": { backend: "wavedrom/vcd+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "vcd:jpeg": { backend: "wavedrom/vcd+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "markdown:html": { backend: "markdown/document", moduleUrl: backendUrl("markdown/backend-html") },
  "markdown:pdf": { backend: "markdown/document+browser/chromium", moduleUrl: backendUrl("markdown/backend-pdf") },
  "ipynb:html": { backend: "markdown/notebook", moduleUrl: backendUrl("ipynb/backend-html") },
  "ipynb:pdf": { backend: "markdown/notebook+browser/chromium", moduleUrl: backendUrl("ipynb/backend-pdf") },
  "ipynb:md": { backend: "markdown/notebook", moduleUrl: backendUrl("ipynb/backend-md") },
  // The webp and jpeg pairs. The backend reads the format of the request.
  "dot:webp": { backend: "graph/viz+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "math:webp": { backend: "math/mathjax+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "plot:webp": { backend: "plot/svg+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "csv:webp": { backend: "plot/svg+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "tsv:webp": { backend: "plot/svg+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "jcamp:webp": { backend: "plot/svg+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "sysml:webp": { backend: "sysml/graph+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "wavedrom:webp": { backend: "wavedrom/svg+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "smiles:webp": { backend: "chem/openchemlib+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "mol:webp": { backend: "chem/openchemlib+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "sdf:webp": { backend: "chem/openchemlib+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "mermaid:webp": { backend: "mermaid/browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "tikz:webp": { backend: "tex/etex+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image"), preload: texPreload, serve: texServe },
  "html:webp": { backend: "browser/chromium", moduleUrl: backendUrl("browser/backend-png") },
  "step:webp": { backend: "mesh/occt+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "iges:webp": { backend: "mesh/occt+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "brep:webp": { backend: "mesh/occt+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "stl:webp": { backend: "mesh/stl+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "glb:webp": { backend: "mesh/gltf+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "cad:webp": { backend: "mesh/manifold+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "dot:jpeg": { backend: "graph/viz+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "math:jpeg": { backend: "math/mathjax+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "plot:jpeg": { backend: "plot/svg+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "csv:jpeg": { backend: "plot/svg+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "tsv:jpeg": { backend: "plot/svg+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "jcamp:jpeg": { backend: "plot/svg+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "sysml:jpeg": { backend: "sysml/graph+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "wavedrom:jpeg": { backend: "wavedrom/svg+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "smiles:jpeg": { backend: "chem/openchemlib+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "mol:jpeg": { backend: "chem/openchemlib+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "sdf:jpeg": { backend: "chem/openchemlib+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "mermaid:jpeg": { backend: "mermaid/browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "tikz:jpeg": { backend: "tex/etex+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image"), preload: texPreload, serve: texServe },
  "html:jpeg": { backend: "browser/chromium", moduleUrl: backendUrl("browser/backend-png") },
  "step:jpeg": { backend: "mesh/occt+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "iges:jpeg": { backend: "mesh/occt+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "brep:jpeg": { backend: "mesh/occt+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "stl:jpeg": { backend: "mesh/stl+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "glb:jpeg": { backend: "mesh/gltf+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "cad:jpeg": { backend: "mesh/manifold+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "xyz:html": { backend: "mesh/molecule+viewer", moduleUrl: backendUrl("mesh/backend-html") },
  "xyz:png": { backend: "mesh/molecule+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "xyz:webp": { backend: "mesh/molecule+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "xyz:jpeg": { backend: "mesh/molecule+viewer+browser/chromium", moduleUrl: backendUrl("mesh/backend-png") },
  "xyz:glb": { backend: "mesh/molecule+glb", moduleUrl: backendUrl("mesh/backend-glb") },
  "bpmn:svg": { backend: "bpmn/graph", moduleUrl: backendUrl("bpmn/backend-svg") },
  "bpmn:png": { backend: "bpmn/graph+raster/resvg", moduleUrl: backendUrl("bpmn/backend-png") },
  "bpmn:pdf": { backend: "bpmn/graph+browser/chromium", moduleUrl: backendUrl("bpmn/backend-pdf") },
  "bpmn:webp": { backend: "bpmn/graph+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "bpmn:jpeg": { backend: "bpmn/graph+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "scxml:svg": { backend: "scxml/graph", moduleUrl: backendUrl("scxml/backend-svg") },
  "scxml:png": { backend: "scxml/graph+raster/resvg", moduleUrl: backendUrl("scxml/backend-png") },
  "scxml:pdf": { backend: "scxml/graph+browser/chromium", moduleUrl: backendUrl("scxml/backend-pdf") },
  "scxml:json": { backend: "scxml/structure", moduleUrl: backendUrl("scxml/backend-json") },
  "scxml:webp": { backend: "scxml/graph+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "scxml:jpeg": { backend: "scxml/graph+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "touchstone:svg": { backend: "plot/svg", moduleUrl: backendUrl("plot/backend-svg") },
  "touchstone:png": { backend: "plot/svg+raster/resvg", moduleUrl: backendUrl("plot/backend-png") },
  "touchstone:webp": { backend: "plot/svg+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "touchstone:jpeg": { backend: "plot/svg+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "touchstone:pdf": { backend: "plot/svg+browser/chromium", moduleUrl: backendUrl("plot/backend-pdf") },
  "touchstone:html": { backend: "plot/plotly", moduleUrl: backendUrl("plot/backend-html") },
  "touchstone:json": { backend: "plot/structure", moduleUrl: backendUrl("plot/backend-json") },
  "newick:svg": { backend: "newick/svg", moduleUrl: backendUrl("newick/backend-svg") },
  "newick:png": { backend: "newick/svg+raster/resvg", moduleUrl: backendUrl("newick/backend-png") },
  "newick:pdf": { backend: "newick/svg+browser/chromium", moduleUrl: backendUrl("newick/backend-pdf") },
  "newick:webp": { backend: "newick/svg+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "newick:jpeg": { backend: "newick/svg+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "newick:json": { backend: "newick/structure", moduleUrl: backendUrl("newick/backend-json") },
  "dmn:svg": { backend: "dmn/graph", moduleUrl: backendUrl("dmn/backend-svg") },
  "dmn:png": { backend: "dmn/graph+raster/resvg", moduleUrl: backendUrl("dmn/backend-png") },
  "dmn:pdf": { backend: "dmn/graph+browser/chromium", moduleUrl: backendUrl("dmn/backend-pdf") },
  "dmn:webp": { backend: "dmn/graph+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "dmn:jpeg": { backend: "dmn/graph+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "dmn:json": { backend: "dmn/structure", moduleUrl: backendUrl("dmn/backend-json") },
  "dmn:md": { backend: "dmn/md", moduleUrl: backendUrl("dmn/backend-md") },
  "math:mathml": { backend: "math/mathjax", moduleUrl: backendUrl("math/backend-mathml") },
  "mathml:svg": { backend: "math/mathjax", moduleUrl: backendUrl("math/backend-mathml-svg") },
  "mathml:png": { backend: "math/mathjax+raster/resvg", moduleUrl: backendUrl("math/backend-mathml-png") },
  "mathml:pdf": { backend: "math/mathjax+browser/chromium", moduleUrl: backendUrl("math/backend-mathml-pdf") },
  "mathml:webp": { backend: "math/mathjax+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "mathml:jpeg": { backend: "math/mathjax+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "fits:json": { backend: "fits/structure", moduleUrl: backendUrl("fits/backend-json") },
  "fits:png": { backend: "fits/png", moduleUrl: backendUrl("fits/backend-png") },
  "fits:webp": { backend: "fits/png+browser/chromium", moduleUrl: backendUrl("fits/backend-image") },
  "fits:jpeg": { backend: "fits/png+browser/chromium", moduleUrl: backendUrl("fits/backend-image") },
  "fits:svg": { backend: "fits/table+plot/svg", moduleUrl: backendUrl("fits/backend-plot") },
  "fits:pdf": { backend: "fits/table+plot/svg+browser/chromium", moduleUrl: backendUrl("fits/backend-plot") },
  "fits:html": { backend: "fits/table+plot/plotly", moduleUrl: backendUrl("fits/backend-plot") },
  "graphml:svg": { backend: "network/graph", moduleUrl: backendUrl("network/backend-svg") },
  "graphml:png": { backend: "network/graph+raster/resvg", moduleUrl: backendUrl("network/backend-png") },
  "graphml:pdf": { backend: "network/graph+browser/chromium", moduleUrl: backendUrl("network/backend-pdf") },
  "graphml:webp": { backend: "network/graph+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "graphml:jpeg": { backend: "network/graph+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "graphml:json": { backend: "network/structure", moduleUrl: backendUrl("network/backend-json") },
  "gexf:svg": { backend: "network/graph", moduleUrl: backendUrl("network/backend-svg") },
  "gexf:png": { backend: "network/graph+raster/resvg", moduleUrl: backendUrl("network/backend-png") },
  "gexf:pdf": { backend: "network/graph+browser/chromium", moduleUrl: backendUrl("network/backend-pdf") },
  "gexf:webp": { backend: "network/graph+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "gexf:jpeg": { backend: "network/graph+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "gexf:json": { backend: "network/structure", moduleUrl: backendUrl("network/backend-json") },
  "geojson:svg": { backend: "geojson/svg", moduleUrl: backendUrl("geojson/backend-svg") },
  "geojson:png": { backend: "geojson/svg+raster/resvg", moduleUrl: backendUrl("geojson/backend-png") },
  "geojson:pdf": { backend: "geojson/svg+browser/chromium", moduleUrl: backendUrl("geojson/backend-pdf") },
  "geojson:webp": { backend: "geojson/svg+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "geojson:jpeg": { backend: "geojson/svg+browser/chromium", moduleUrl: backendUrl("browser/backend-svg-image") },
  "geojson:json": { backend: "geojson/structure", moduleUrl: backendUrl("geojson/backend-json") },
};

/** Builds the registry key of a pair. */
export function registryKey(type: string, format: string): string {
  return `${type}:${format}`;
}

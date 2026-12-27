import { readCappedScale } from "../graph/backend-png.ts";
import { sourceText } from "../graph/text.ts";
import { RenderError } from "../errors.ts";
import { drawMermaidInBrowser, drawSvgToImage, MERMAID_NATIVE_PDF_BACKEND } from "../mermaid/browser.ts";
import { readLenient, routesToBrowser } from "../mermaid/common.ts";
import type { InputType } from "../types.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { browserPathOf, isImageFormat, readQuality } from "./input.ts";

/** A module that draws one input type to SVG. */
interface SvgBackend {
  render: (request: WorkerJob["request"]) => Promise<BackendOutput>;
}

/** The SVG backend of each input type whose png comes from the raster stage. A render loads only the module of its type. */
export const SVG_BACKENDS: Partial<Record<InputType, () => Promise<SvgBackend>>> = {
  dot: () => import("../graph/backend-svg.ts"),
  mermaid: () => import("../mermaid/backend-svg.ts"),
  math: () => import("../math/backend-svg.ts"),
  tikz: () => import("../tex/backend-svg.ts"),
  plot: () => import("../plot/backend-svg.ts"),
  csv: () => import("../plot/backend-svg.ts"),
  tsv: () => import("../plot/backend-svg.ts"),
  jcamp: () => import("../plot/backend-svg.ts"),
  smiles: () => import("../chem/backend-svg.ts"),
  mol: () => import("../chem/backend-svg.ts"),
  sdf: () => import("../chem/backend-svg.ts"),
  sysml: () => import("../sysml/backend-svg.ts"),
  wavedrom: () => import("../wavedrom/backend-svg.ts"),
  vcd: () => import("../vcd/backend-svg.ts"),
  bpmn: () => import("../bpmn/backend-svg.ts"),
  scxml: () => import("../scxml/backend-svg.ts"),
  cmmn: () => import("../cmmn/backend-svg.ts"),
  modelica: () => import("../modelica/backend-svg.ts"),
  touchstone: () => import("../plot/backend-svg.ts"),
  cdf: () => import("../plot/backend-svg.ts"),
  newick: () => import("../newick/backend-svg.ts"),
  dmn: () => import("../dmn/backend-svg.ts"),
  mathml: () => import("../math/backend-mathml-svg.ts"),
  lean: () => import("../outline/backend.ts"),
  yaml: () => import("../outline/backend.ts"),
  graphml: () => import("../network/backend-svg.ts"),
  gexf: () => import("../network/backend-svg.ts"),
  geojson: () => import("../geojson/backend-svg.ts"),
  wkt: () => import("../geojson/backend-svg.ts"),
  gpx: () => import("../geojson/backend-svg.ts"),
  dxf: () => import("../dxf/backend-svg.ts"),
};

/**
 * Renders a source of an SVG stage to webp or jpeg. The SVG backend of the input type draws the SVG with each option
 * but scale and quality. The browser then shows that SVG on an engine page and captures the box of the diagram. A
 * Mermaid type of the browser is drawn and captured on one page. The checks of the options and of the browser path run
 * before the SVG is drawn, because they cost nothing. The worker calls this function.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const format = request.format;
  if (!isImageFormat(format)) throw new RenderError("E_INTERNAL", `this backend writes webp and jpeg, not ${format}`);
  const load = SVG_BACKENDS[request.type];
  if (load === undefined) throw new RenderError("E_INTERNAL", `no SVG backend draws ${request.type} for a ${format}`);
  const { scale: _scale, quality: _quality, ...rest } = request.options;
  const scale = readCappedScale(request.options);
  const quality = readQuality(request.options);
  browserPathOf(request.settings.browser);
  if (request.type === "mermaid" && routesToBrowser(sourceText(request.source))) {
    readLenient(rest, []);
    const out = await drawMermaidInBrowser(sourceText(request.source), format, request.settings, scale, quality);
    return { bytes: out.bytes, warnings: out.warnings, backend: out.backend };
  }
  const drawn = await (await load()).render({ ...request, format: "svg", options: rest });
  const image = await drawSvgToImage(new TextDecoder().decode(drawn.bytes), { format, quality, scale }, request.settings);
  return {
    bytes: image.bytes,
    warnings: [...(drawn.warnings ?? []), ...image.warnings],
    ...(request.type === "mermaid" ? { backend: MERMAID_NATIVE_PDF_BACKEND } : {}),
  };
}

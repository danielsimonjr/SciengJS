import { readCappedScale, renderSvgStageToPng } from "../graph/backend-png.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { sourceText } from "../graph/text.ts";
import { readLenient, routesToBrowser } from "./common.ts";
import { drawMermaidInBrowser } from "./browser.ts";
import { renderMermaidSvg } from "./render.ts";

/**
 * Renders one Mermaid source to PNG. A native diagram is drawn to SVG and then to PNG by the raster stage.
 * Any other Mermaid type is drawn by a browser screenshot. Both routes take the options lenient and scale. The scale
 * multiplies the pixel size of the diagram. The worker calls this function for the mermaid:png pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const source = sourceText(request.source);
  if (routesToBrowser(source)) {
    const { scale: _scale, ...rest } = request.options;
    const scale = readCappedScale(request.options);
    readLenient(rest, []);
    const out = await drawMermaidInBrowser(source, "png", request.settings, scale);
    return { bytes: out.bytes, warnings: out.warnings, backend: out.backend };
  }
  return renderSvgStageToPng(request, (rest) => renderMermaidSvg(source, rest));
}

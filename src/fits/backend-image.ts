import { Buffer } from "node:buffer";
import { browserPathOf, isImageFormat, readQuality } from "../browser/input.ts";
import { RenderError } from "../errors.ts";
import { MAX_IMAGE_BYTES, MAX_IMAGE_PIXELS, MAX_IMAGE_SIDE } from "../ipynb/image.ts";
import { drawSvgToImage } from "../mermaid/browser.ts";
import { sanitizeSvg } from "../svg/safe.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readContent, renderTable } from "./content.ts";
import { renderFitsPng } from "./render.ts";
import { fitsBytes } from "./source.ts";

/** The SVG that shows one PNG at its pixel size. The PNG is a `data:` image, so the page loads no resource. */
export function pngInSvg(png: Uint8Array, width: number, height: number): string {
  if (png.byteLength > MAX_IMAGE_BYTES || width > MAX_IMAGE_SIDE || height > MAX_IMAGE_SIDE || width * height > MAX_IMAGE_PIXELS) {
    throw new RenderError("E_LIMIT", "the PNG exceeds the SVG image limits for a browser capture", { limit: "unregistered" });
  }
  const data = Buffer.from(png.buffer, png.byteOffset, png.byteLength).toString("base64");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<image width="${width}" height="${height}" href="data:image/png;base64,${data}"/></svg>`
  );
}

/**
 * Renders one image of a FITS file to webp or jpeg. The stage writes the PNG of the image first. The browser then
 * shows an SVG that holds that PNG on an engine page and captures it at the scale 1. The checks of the options and of the browser
 * path run before the PNG is made. A table unit draws as a figure through the plot stage and the browser stage. The
 * worker calls this function for the fits:webp and fits:jpeg pairs.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const format = request.format;
  if (!isImageFormat(format)) throw new RenderError("E_INTERNAL", `this backend writes webp and jpeg, not ${format}`);
  const { quality: _quality, ...rest } = request.options;
  const quality = readQuality(request.options);
  browserPathOf(request.settings.browser);
  const { file, content } = readContent(request);
  if (content.kind === "table") return renderTable(request, file, content.unit);
  const drawn = renderFitsPng(fitsBytes(request.source), rest, request.settings.maxMemoryMb);
  const clean = sanitizeSvg(pngInSvg(drawn.png, drawn.width, drawn.height));
  const image = await drawSvgToImage(clean.svg, { format, quality, scale: 1 }, request.settings);
  return { bytes: image.bytes, warnings: [...drawn.warnings, ...clean.warnings, ...image.warnings] };
}

import { browserPathOf, isImageFormat, readQuality } from "../browser/input.ts";
import { RenderError } from "../errors.ts";
import { pngInSvg } from "../fits/backend-image.ts";
import { writeGreyPng, writeRgbPng } from "../fits/png.ts";
import { drawSvgToImage } from "../mermaid/browser.ts";
import { writeStructure } from "../structure/write.ts";
import { sanitizeSvg } from "../svg/safe.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readDicom, imagePixels } from "./reader.ts";

/** Renders only the permitted header fields or a single frame. The browser receives a PNG with no metadata. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const { format, options, settings } = request;
  const allowed = format === "json" ? [] : ["windowCenter", "windowWidth", "frame"];
  if (isImageFormat(format)) {
    allowed.push("quality");
    browserPathOf(settings.browser);
  }
  if (Object.keys(options).some(key => !allowed.includes(key))) throw new RenderError("E_INPUT", "invalid DICOM option");
  const image = readDicom(request.source);
  if (format === "json") return writeStructure(image.header, settings.maxMemoryMb);
  const { rows, columns, samplesPerPixel } = image.header;
  const pixels = imagePixels(image, options, settings.maxMemoryMb);
  const writer = samplesPerPixel === 1 ? writeGreyPng : writeRgbPng;
  const png = writer(columns, rows, pixels);
  if (format === "png") return { bytes: png };
  if (!isImageFormat(format)) throw new RenderError("E_UNSUPPORTED", "unsupported DICOM output");
  const clean = sanitizeSvg(pngInSvg(png, columns, rows));
  const out = await drawSvgToImage(clean.svg, { format, quality: readQuality(options), scale: 1 }, settings);
  return { bytes: out.bytes, warnings: [...clean.warnings, ...out.warnings] };
}

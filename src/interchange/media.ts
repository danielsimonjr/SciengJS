import { browserPathOf, checkImageSize, DEFAULT_QUALITY } from "../browser/input.ts";
import { scriptJson, svgPageHtml } from "../browser/page.ts";
import { renderHtmlPage } from "../browser/render.ts";
import { limitError, RenderError } from "../errors.ts";
import { svgDocumentToPng } from "../graph/backend-png.ts";
import { checkImage, MAX_IMAGE_BYTES, type ImageMime, type PixelSize } from "../ipynb/image.ts";
import { drawSvgToImage, drawSvgToPdf } from "../mermaid/browser.ts";
import { sanitizeSvg } from "../svg/safe.ts";
import type { BackendOutput, WorkerInputType, WorkerJob } from "../worker/protocol.ts";
import { webpSize } from "./media-webp.ts";

type Request = WorkerJob<WorkerInputType>["request"];

function prefix({ width, height }: PixelSize): string {
  const size = `width="${width}" height="${height}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ${size}><image ${size} xlink:href="`;
}

function checkBytes(bytes: Uint8Array): void {
  if (bytes.length > MAX_IMAGE_BYTES) throw limitError("maxEmbeddedImageBytes", `an embedded image exceeds ${MAX_IMAGE_BYTES} bytes`);
}

function rasterSvg(mime: ImageMime, bytes: Uint8Array): string {
  checkBytes(bytes);
  const image = checkImage(mime, Buffer.from(bytes).toString("base64"));
  return `${prefix(image)}data:${mime};base64,${image.base64}"/></svg>`;
}

/** Embed a PNG with its checked intrinsic size and no external reference. */
export function pngSvg(bytes: Uint8Array): string {
  return rasterSvg("image/png", bytes);
}

/**
 * The SVG sanitizer accepts PNG and JPEG images. Decode WebP into a transparent PNG in a private
 * browser page. Only base64, bounded integers and engine markup enter the script. The PNG is checked
 * again as part of the SVG before any writer sees the page result.
 */
async function decodeWebp(bytes: Uint8Array, size: PixelSize, request: Request): Promise<BackendOutput> {
  const { settings, format } = request;
  const { width, height } = size;
  checkImageSize("png", width, height, settings.maxMemoryMb);
  const head = prefix(size);
  const tail = '"/></svg>';
  const html = `<!DOCTYPE html><canvas width="${width}" height="${height}"></canvas><script>
    const image = new Image();
    image.src = "data:image/webp;base64,${Buffer.from(bytes).toString("base64")}";
    image.decode().then(() => {
      const canvas = document.querySelector("canvas");
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      window.__sciengDone = { ok: true, svg: ${scriptJson(head)} + canvas.toDataURL("image/png") + ${scriptJson(tail)} };
    }).catch(() => { window.__sciengDone = { ok: false, message: "could not decode the WebP image" }; });
  </script>`;
  const out = await renderHtmlPage({
    browser: browserPathOf(settings.browser),
    html,
    policy: "default-src 'none'; img-src data:; script-src 'unsafe-inline'",
    format: "svg",
    awaitDone: true,
    timeoutMs: settings.timeoutMs,
    profileRemoveMs: settings.profileRemoveMs,
  });
  const svg = new TextDecoder().decode(out.bytes);
  const start = head + "data:image/png;base64,";
  if (!svg.startsWith(start) || !svg.endsWith(tail)) throw new RenderError("E_INPUT", "could not encode the WebP pixels as PNG");
  const png = checkImage("image/png", svg.slice(start.length, -tail.length));
  return format === "png" ? { bytes: Buffer.from(png.base64, "base64") } : fromSvg(svg, request);
}

/** Render a sanitised SVG through the same exporters as the native diagram stages. */
export async function fromSvg(source: string, request: Request): Promise<BackendOutput> {
  const { svg, warnings } = sanitizeSvg(source, { allowLinks: false });
  const { format, settings } = request;
  let out: BackendOutput;
  switch (format) {
    case "svg":
    case "html":
      return { bytes: new TextEncoder().encode(format === "svg" ? svg : svgPageHtml(svg)), warnings };
    case "png":
      out = await svgDocumentToPng(svg, request);
      break;
    case "pdf":
      out = await drawSvgToPdf(svg, settings);
      break;
    case "jpeg":
    case "webp":
      out = await drawSvgToImage(svg, { format, scale: 1, quality: DEFAULT_QUALITY }, settings);
      break;
    default:
      throw new RenderError("E_UNSUPPORTED", `cannot export an image to ${format}`);
  }
  return { ...out, warnings: [...warnings, ...(out.warnings ?? [])] };
}

/** Convert a model image. Preserve the checked bytes for a same-format raster export. */
export async function renderMedia(type: "svg" | "png" | "jpeg" | "webp", request: Request): Promise<BackendOutput> {
  const { source, format } = request;
  if (type === "svg") {
    if (typeof source !== "string") throw new RenderError("E_INPUT", "expected SVG text");
    return fromSvg(source, request);
  }
  if (typeof source === "string") throw new RenderError("E_INPUT", `expected ${type} bytes`);
  if (type === "webp") {
    checkBytes(source);
    const size = webpSize(source);
    if (format === type) return { bytes: source };
    return decodeWebp(source, size, request);
  }
  const svg = rasterSvg(type === "png" ? "image/png" : "image/jpeg", source);
  return format === type ? { bytes: source } : fromSvg(svg, request);
}

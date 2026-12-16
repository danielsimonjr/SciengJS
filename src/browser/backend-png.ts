import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { blockedWarnings, browserPathOf, htmlSource, parseImageOptions, rasterFormatOf } from "./input.ts";
import { renderHtmlPage } from "./render.ts";

/**
 * Renders html to png, webp or jpeg: a screenshot of the page in the headless browser, or of one element when the option
 * selector is set. The format of the request gives the format of the screenshot. The worker calls this function.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const format = rasterFormatOf(request.format);
  const options = parseImageOptions(request.options, format, request.settings.maxMemoryMb);
  const browser = browserPathOf(request.settings.browser);
  const out = await renderHtmlPage({
    html: htmlSource(request.source),
    format,
    width: options.width,
    height: options.height,
    scale: options.scale,
    selector: options.selector,
    quality: options.quality,
    maxMemoryMb: request.settings.maxMemoryMb,
    browser,
    timeoutMs: request.settings.timeoutMs,
    profileRemoveMs: request.settings.profileRemoveMs,
  });
  return { bytes: out.bytes, warnings: [...(out.warnings ?? []), ...blockedWarnings(out.blocked, out.blockedCount)] };
}

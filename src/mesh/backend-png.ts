import { blockedWarnings, browserPathOf, parseImageOptions, rasterFormatOf } from "../browser/input.ts";
import { renderHtmlPage } from "../browser/render.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { render as renderGlb, type GlbDeps } from "./backend-glb.ts";
import { pinnedFourJS } from "./pinned-fourjs.ts";
import { viewerPageHtml } from "./viewer.ts";

/** The options that the screenshot reads itself. The glb render reads the others. */
const PNG_KEYS = ["width", "height", "scale", "quality"] as const;

/**
 * Renders a CAD document, a CAD file or a mesh file to png, webp or jpeg: the viewer page in the headless browser.
 * The format of the request gives the format of the screenshot. The client fulfils the pinned
 * fourJS Math URLs from the assets folder, so no request leaves the process. The worker calls this function. The checks
 * of the configuration (the browser path and the pinned assets) run before the solid is built, because they cost
 * nothing and a failure needs no model. The deps give the readers of the model; a test gives fake readers.
 */
export async function render(request: WorkerJob["request"], deps: Partial<GlbDeps> = {}): Promise<BackendOutput> {
  const pngOptions: Record<string, unknown> = {};
  const meshOptions: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(request.options)) {
    (PNG_KEYS.includes(key as (typeof PNG_KEYS)[number]) ? pngOptions : meshOptions)[key] = value;
  }
  const format = rasterFormatOf(request.format);
  const size = parseImageOptions(pngOptions, format, request.settings.maxMemoryMb);
  const browser = browserPathOf(request.settings.browser);
  const pinned = pinnedFourJS(request.settings.assetsUrl);
  const glb = await renderGlb({ ...request, options: meshOptions }, deps);
  const out = await renderHtmlPage({
    html: viewerPageHtml(glb.bytes, { title: `${request.type} model`, controls: false }),
    format,
    width: size.width,
    height: size.height,
    scale: size.scale,
    quality: size.quality,
    maxMemoryMb: request.settings.maxMemoryMb,
    browser,
    timeoutMs: request.settings.timeoutMs,
    profileRemoveMs: request.settings.profileRemoveMs,
    pinned,
    awaitReady: true,
  });
  return { bytes: out.bytes, warnings: [...(glb.warnings ?? []), ...blockedWarnings(out.blocked, out.blockedCount)] };
}

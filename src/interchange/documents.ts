import { blockedWarnings, browserPathOf, DEFAULT_HEIGHT, DEFAULT_SCALE, DEFAULT_WIDTH, rasterFormatOf, readQuality } from "../browser/input.ts";
import { SVG_PAGE_POLICY, svgPageHtml } from "../browser/page.ts";
import { renderHtmlPage } from "../browser/render.ts";
import { withAddedWarnings } from "../diagnostics.ts";
import { sourceText } from "../graph/text.ts";
import { buildNotebook } from "../ipynb/document.ts";
import { readNotebookOptions } from "../ipynb/plan.ts";
import { buildDocument, type DocumentPage } from "../markdown/document.ts";
import type { BackendSettings, BackendOutput, WorkerInputType, WorkerJob } from "../worker/protocol.ts";
import { pngSvg } from "./media.ts";

type DocumentType = "html" | "markdown" | "ipynb";

async function documentPage(type: DocumentType, source: string, settings: BackendSettings): Promise<DocumentPage> {
  if (type === "markdown") return buildDocument(source, false, settings);
  if (type === "ipynb") return buildNotebook(source, readNotebookOptions({}, "html"), settings);
  return { html: source, warnings: ["Scripts and external resources were disabled for the HTML capture."] };
}

/**
 * Use the HTML and PDF page builders for a restored document. Capture the entire scrollable area, including content
 * beyond the viewport. The browser stage checks its size before capture and rejects oversized pages.
 */
export async function renderDocument(type: DocumentType, request: WorkerJob<WorkerInputType>["request"]): Promise<BackendOutput> {
  const { settings } = request;
  const page = await documentPage(type, sourceText(request.source), { ...settings, allowNetwork: "none" });
  return captureDocument(page, request);
}

/** Capture a static page under a sandbox policy. Only the browser pixels enter the SVG wrapper. */
export async function captureDocument(page: DocumentPage, request: WorkerJob<WorkerInputType>["request"]): Promise<BackendOutput> {
  const { settings, format } = request;
  const browser = browserPathOf(settings.browser);
  const wrap = format === "svg" || format === "html";
  const out = await renderHtmlPage({
    html: page.html,
    policy: SVG_PAGE_POLICY + "; sandbox",
    format: wrap ? "png" : rasterFormatOf(format),
    ...(format === "jpeg" || format === "webp" ? { quality: readQuality(request.options) } : {}),
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
    scale: DEFAULT_SCALE,
    fullPage: true,
    maxMemoryMb: settings.maxMemoryMb,
    browser,
    timeoutMs: settings.timeoutMs,
    profileRemoveMs: settings.profileRemoveMs,
  });
  const warnings = withAddedWarnings(page.warnings, [
    ...(wrap ? [`The ${format.toUpperCase()} embeds a static PNG of the document.`] : []),
    "The capture excludes hidden overflow and content outside the visible part of nested scroll areas.",
    ...(out.warnings ?? []),
    ...blockedWarnings(out.blocked, out.blockedCount),
  ]);
  if (!wrap) return { bytes: out.bytes, warnings };
  // Only checked browser pixels enter the output. No element, URL or script from the source is copied.
  const svg = pngSvg(out.bytes);
  return { bytes: new TextEncoder().encode(format === "html" ? svgPageHtml(svg) : svg), warnings };
}

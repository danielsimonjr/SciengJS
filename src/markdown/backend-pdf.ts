import { blockedWarnings, browserPathOf } from "../browser/input.ts";
import { SVG_PAGE_POLICY } from "../browser/page.ts";
import { renderHtmlPage } from "../browser/render.ts";
import { sourceText } from "../graph/text.ts";
import { withAddedWarnings } from "../diagnostics.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { buildDocument, readStrict } from "./document.ts";

/**
 * Renders a Markdown document to pdf: the page of the document, then the print of that page in the browser stage. The
 * client sends the policy of the page as a response header also. The worker calls this function for the markdown:pdf pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const strict = readStrict(request.options, "pdf");
  const browser = browserPathOf(request.settings.browser);
  const page = await buildDocument(sourceText(request.source), strict, request.settings);
  const out = await renderHtmlPage({
    html: page.html,
    policy: SVG_PAGE_POLICY,
    format: "pdf",
    browser,
    timeoutMs: request.settings.timeoutMs,
    profileRemoveMs: request.settings.profileRemoveMs,
  });
  return { bytes: out.bytes, warnings: withAddedWarnings(page.warnings, blockedWarnings(out.blocked, out.blockedCount)) };
}

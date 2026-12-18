import { blockedWarnings, browserPathOf } from "../browser/input.ts";
import { SVG_PAGE_POLICY } from "../browser/page.ts";
import { renderHtmlPage } from "../browser/render.ts";
import { sourceText } from "../graph/text.ts";
import { withAddedWarnings } from "../diagnostics.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { buildNotebook } from "./document.ts";
import { readNotebookOptions } from "./plan.ts";

/**
 * Renders a Jupyter notebook to pdf: the page of the notebook, then the print of that page in the browser stage. The
 * client sends the policy of the page as a response header also. The worker calls this function for the ipynb:pdf pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const options = readNotebookOptions(request.options, "pdf");
  const browser = browserPathOf(request.settings.browser);
  const page = await buildNotebook(sourceText(request.source), options, request.settings);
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

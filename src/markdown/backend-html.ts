import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { buildDocument, readStrict } from "./document.ts";

/** Renders a Markdown document to one self-contained HTML page. The worker calls this function for the markdown:html pair. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const strict = readStrict(request.options, "html");
  const page = await buildDocument(sourceText(request.source), strict, request.settings);
  return { bytes: new TextEncoder().encode(page.html), warnings: page.warnings };
}

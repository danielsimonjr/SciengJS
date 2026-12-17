import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { buildNotebook } from "./document.ts";
import { readNotebookOptions } from "./plan.ts";

/** Renders a Jupyter notebook to one self-contained HTML page. The worker calls this function for the ipynb:html pair. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const options = readNotebookOptions(request.options, "html");
  const page = await buildNotebook(sourceText(request.source), options, request.settings);
  return { bytes: new TextEncoder().encode(page.html), warnings: page.warnings };
}

import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { notebookMarkdown } from "./markdown.ts";
import { readNotebookOptions } from "./plan.ts";

/** Renders a Jupyter notebook to a Markdown text. The worker calls this function for the ipynb:md pair. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const options = readNotebookOptions(request.options, "md");
  const out = notebookMarkdown(sourceText(request.source), options);
  return { bytes: new TextEncoder().encode(out.markdown), warnings: out.warnings };
}

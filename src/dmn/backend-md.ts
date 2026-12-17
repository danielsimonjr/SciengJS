import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { dmnMarkdownOutput, writeDmnMarkdown } from "./md.ts";
import { readDmn } from "./model.ts";
import { readDmnDataOptions, selectDmnDecision } from "./render.ts";

/**
 * Renders one DMN source to a Markdown document: each decision table as a pipe table, and the list of the
 * requirements. The option `decision` limits the document to one decision. The worker calls this function for the
 * dmn:md pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const options = readDmnDataOptions(request.options, "md");
  const model = readDmn(sourceText(request.source));
  const decision = options.decision === undefined ? undefined : selectDmnDecision(model, options);
  return dmnMarkdownOutput(writeDmnMarkdown(model, decision), model.warnings, request.settings.maxMemoryMb);
}

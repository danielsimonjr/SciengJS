import { RenderError } from "../errors.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { checkMathChars } from "./source.ts";

/**
 * Renders math to MathML text. The backend takes no options, so any option is an input error. The length check runs
 * first, and MathJax loads only after the check passes.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const names = Object.keys(request.options);
  if (names.length > 0) {
    throw new RenderError("E_INPUT", "math to mathml takes no options; got " + names.join(", "));
  }
  const source = String(request.source);
  checkMathChars(source, request.settings.maxMathChars);
  const { mathToMathml } = await import("./mathml-write.ts");
  const out = await mathToMathml(source, { display: true, maxChemChars: request.settings.maxChemChars });
  return { bytes: new TextEncoder().encode(out.mathml), warnings: out.warnings };
}

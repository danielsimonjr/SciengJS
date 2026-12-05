import { RenderError } from "../errors.ts";
import type { WorkerJob } from "../worker/protocol.ts";

/**
 * Rejects with E_LIMIT a math source that holds more than `maxMathChars` characters (UTF-16 code units). MathJax pays a
 * cost that grows with the square of the operator count of one row, so the length of the source bounds the cost. The
 * check reads the length only, not the characters, and this module imports no MathJax module.
 */
export function checkMathChars(source: string, maxMathChars: number): void {
  if (source.length > maxMathChars) {
    throw new RenderError("E_LIMIT", `the math source holds ${source.length} characters; the limit is ${maxMathChars} (maxMathChars)`);
  }
}

/**
 * Renders the source of a math request to a standalone SVG. The length check runs first. MathJax loads only after the
 * check passes, so a source over the limit costs no MathJax load and no scan.
 */
export async function requestToSvg(request: WorkerJob["request"]): Promise<string> {
  const source = String(request.source);
  checkMathChars(source, request.settings.maxMathChars);
  const { mathToSvg } = await import("./tex.ts");
  return mathToSvg(source, { display: true, maxChemChars: request.settings.maxChemChars });
}

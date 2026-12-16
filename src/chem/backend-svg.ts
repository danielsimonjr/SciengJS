import { RenderError } from "../errors.ts";
import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { chemToSvg, type ChemSvg, type ChemType } from "./draw.ts";

/**
 * Draws the structure of a `smiles` or `mol` request. Each option name outside `allowed` rejects with E_INPUT, so a
 * direct call of a backend takes the same options as `render`.
 */
export function drawRequest(request: WorkerJob["request"], allowed: readonly string[] = []): Promise<ChemSvg> {
  for (const key of Object.keys(request.options)) {
    if (!allowed.includes(key)) throw new RenderError("E_INPUT", `${request.type} takes no option ${key}`);
  }
  return chemToSvg(request.type as ChemType, sourceText(request.source));
}

/** Renders smiles or mol to svg. The pair takes no option. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const drawing = await drawRequest(request);
  return { bytes: new TextEncoder().encode(drawing.svg), warnings: drawing.warnings };
}

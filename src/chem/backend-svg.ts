import { RenderError } from "../errors.ts";
import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { chemToSvg, type ChemSvg, type ChemType } from "./draw.ts";
import { readSdfOptions, sdfToSvg } from "./sdf-draw.ts";

/** The options that each image output of an `sdf` request takes. */
const SDF_OPTIONS: readonly string[] = ["record", "columns", "label"];

/**
 * Draws the structure of a `smiles` or `mol` request, or the record or the grid of an `sdf` request. Each option name
 * outside `allowed` rejects with E_INPUT, so a direct call of a backend takes the same options as `render`. An `sdf`
 * request also takes `record`, `columns` and `label`.
 */
export function drawRequest(request: WorkerJob["request"], allowed: readonly string[] = []): Promise<ChemSvg> {
  const names = request.type === "sdf" ? [...allowed, ...SDF_OPTIONS] : allowed;
  for (const key of Object.keys(request.options)) {
    if (!names.includes(key)) throw new RenderError("E_INPUT", `${request.type} takes no option ${key}`);
  }
  if (request.type === "sdf") return sdfToSvg(sourceText(request.source), readSdfOptions(request.options));
  return chemToSvg(request.type as ChemType, sourceText(request.source));
}

/** Renders smiles, mol or sdf to svg. Only sdf takes options: record, columns and label. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const drawing = await drawRequest(request);
  return { bytes: new TextEncoder().encode(drawing.svg), warnings: drawing.warnings };
}

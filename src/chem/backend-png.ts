import { readScale, svgDocumentToPng } from "../graph/backend-png.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { drawRequest } from "./backend-svg.ts";

/**
 * Renders smiles, mol or sdf to png: the SVG of the structure, then the PNG of that SVG at the option scale. The raster
 * stage draws each atom label in its one font.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const scale = readScale(request.options);
  const drawing = await drawRequest(request, ["scale"]);
  const png = await svgDocumentToPng(drawing.svg, request, scale);
  return { bytes: png.bytes, warnings: [...drawing.warnings, ...(png.warnings ?? [])] };
}

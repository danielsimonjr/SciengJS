import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readContent, renderTable } from "./content.ts";
import { renderFitsPng } from "./render.ts";
import { fitsBytes } from "./source.ts";

/**
 * Renders one image of a FITS file to a grey PNG. The PNG writer of the stage writes the file, so the render needs no
 * raster stage and no browser. A table unit draws as a figure through the plot stage and the raster stage. The worker
 * calls this function for the fits:png pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const { file, content } = readContent(request);
  if (content.kind === "table") return renderTable(request, file, content.unit);
  const out = renderFitsPng(fitsBytes(request.source), request.options, request.settings.maxMemoryMb);
  return { bytes: out.png, warnings: out.warnings };
}

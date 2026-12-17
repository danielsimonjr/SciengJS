import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { renderFitsPng } from "./render.ts";
import { fitsBytes } from "./source.ts";

/**
 * Renders one image of a FITS file to a grey PNG. The PNG writer of the stage writes the file, so the render needs no
 * raster stage and no browser. The worker calls this function for the fits:png pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const out = renderFitsPng(fitsBytes(request.source), request.options, request.settings.maxMemoryMb);
  return { bytes: out.png, warnings: out.warnings };
}

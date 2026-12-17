import { RenderError } from "../errors.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readContent, renderTable } from "./content.ts";

/**
 * Renders one table of a FITS file to svg, pdf or html, through the plot stage. The unit is the unit of the option
 * hdu, or the first table of the file. An image unit rejects with E_INPUT. The worker calls this function for the
 * fits:svg, fits:pdf and fits:html pairs.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const { file, content } = readContent(request);
  if (content.kind !== "table") throw new RenderError("E_INTERNAL", `the content of a fits render to ${request.format} is not a table`);
  return renderTable(request, file, content.unit);
}

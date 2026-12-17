import { RenderError } from "../errors.ts";
import { readScale, svgDocumentToPng } from "../graph/backend-png.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { mathmlRequestToSvg } from "./source.ts";

/** Renders MathML to png: the SVG of the formula, then the PNG of that SVG at the option scale. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  for (const key of Object.keys(request.options)) {
    if (key !== "scale") {
      throw new RenderError("E_INPUT", "mathml to png takes no option " + key);
    }
  }
  const scale = readScale(request.options);
  const out = await mathmlRequestToSvg(request);
  const png = await svgDocumentToPng(out.svg, request, scale);
  return { bytes: png.bytes, warnings: [...out.warnings, ...(png.warnings ?? [])] };
}

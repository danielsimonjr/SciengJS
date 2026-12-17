import { sourceText } from "../graph/text.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readMapOptions, renderGeoJsonSvg } from "./render.ts";

/** Renders one GeoJSON source to SVG, with the options of the map. The worker calls this function for the geojson:svg pair. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const result = renderGeoJsonSvg(sourceText(request.source), readMapOptions(request.options), request.type);
  return { bytes: new TextEncoder().encode(result.svg), warnings: result.warnings };
}

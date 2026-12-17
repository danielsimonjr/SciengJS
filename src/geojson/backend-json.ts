import { sourceText } from "../graph/text.ts";
import { STRUCTURE_VERSION, type MapStructure } from "../structure/types.ts";
import { joinWarnings, writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import type { Projection } from "./project.ts";
import type { GeoData } from "./reader.ts";
import { readProjection } from "./render.ts";
import { mapSourceName, readMapSource, type MapSourceType } from "./source.ts";

/** The map schema of one source: the projection, the bounds and the counts. The output holds no coordinate. */
export function geoJsonToMap(data: GeoData, projection: Projection, source: MapSourceType = "geojson"): MapStructure {
  return {
    schema: "map",
    version: STRUCTURE_VERSION,
    source,
    projection,
    ...(data.bounds === undefined ? {} : { bounds: { ...data.bounds } }),
    features: data.features.length,
    positions: data.positions,
    geometries: { ...data.geometries },
  };
}

/**
 * Renders one source of the map stage to json: the map schema of the structure output. The output runs no projection, so it
 * gives the warnings of the reader only. The worker calls this function for the json pair of geojson, of wkt and of gpx.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const projection = readProjection(request.options);
  const data = readMapSource(request.type, sourceText(request.source));
  const out = writeStructure(geoJsonToMap(data, projection, mapSourceName(request.type)), request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: joinWarnings(data.warnings, out.warnings) };
}

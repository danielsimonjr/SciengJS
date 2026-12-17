/**
 * The readers of the map stage, by input type. The types `wkt` and `gpx` share the stage of `geojson`: each reader
 * gives the same model, and the stage draws that model.
 */
import { readGpx } from "./gpx.ts";
import { readGeoJson, type GeoData } from "./reader.ts";
import { readWkt } from "./wkt.ts";

/** The input types of the map stage. */
export const MAP_SOURCE_TYPES = ["geojson", "wkt", "gpx"] as const;
/** One input type of the map stage. */
export type MapSourceType = (typeof MAP_SOURCE_TYPES)[number];

/** Reads one source of the map stage with the reader of its type. Each type but `wkt` and `gpx` is a GeoJSON text. */
export function readMapSource(type: string, source: string): GeoData {
  if (type === "wkt") return readWkt(source);
  if (type === "gpx") return readGpx(source);
  return readGeoJson(source);
}

/** The name of a type in the member `source` of the `map` schema. */
export function mapSourceName(type: string): MapSourceType {
  return type === "wkt" || type === "gpx" ? type : "geojson";
}

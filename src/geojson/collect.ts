/**
 * The counts and the bounds that the WKT reader and the GPX mapper collect, and the end of a read. The two readers
 * give the model of the GeoJSON reader, with the same warnings for a source with no position and for a wide shape.
 */
import type { GeoData, GeoFeature, GeometryType } from "./reader.ts";

/** The counts and the bounds of one read. */
export interface MapCounts {
  geometries: Record<GeometryType, number>;
  positions: number;
  west: number;
  south: number;
  east: number;
  north: number;
  /** The number of the lines and the polygons with a longitude span over 180 degrees. */
  wide: number;
}

/** The counts of a read that has no position yet. */
export function newCounts(): MapCounts {
  return {
    geometries: { Point: 0, MultiPoint: 0, LineString: 0, MultiLineString: 0, Polygon: 0, MultiPolygon: 0, GeometryCollection: 0 },
    positions: 0,
    west: Infinity,
    south: Infinity,
    east: -Infinity,
    north: -Infinity,
    wide: 0,
  };
}

/** The message for a longitude or a latitude outside its range, or undefined for a position inside the two ranges. */
export function rangeMessage(lon: number, lat: number): string | undefined {
  if (!(lon >= -180 && lon <= 180)) return `the longitude ${lon} is outside the range from -180 to 180`;
  if (!(lat >= -90 && lat <= 90)) return `the latitude ${lat} is outside the range from -90 to 90`;
  return undefined;
}

/** Adds one position to a flat list and widens the bounds. The caller has checked the ranges and the limits. */
export function addPosition(counts: MapCounts, lon: number, lat: number, out: number[]): void {
  if (lon < counts.west) counts.west = lon;
  if (lon > counts.east) counts.east = lon;
  if (lat < counts.south) counts.south = lat;
  if (lat > counts.north) counts.north = lat;
  out.push(lon, lat);
}

/** Counts a line or a ring whose longitudes span more than 180 degrees. */
export function addSpan(counts: MapCounts, flat: readonly number[]): void {
  let low = Infinity;
  let high = -Infinity;
  for (let index = 0; index < flat.length; index += 2) {
    const lon = flat[index] as number;
    if (lon < low) low = lon;
    if (lon > high) high = lon;
  }
  if (high - low > 180) counts.wide += 1;
}

/** Ends a read: the model of the features, with the warnings of the GeoJSON reader first and then `more`. */
export function finishMap(features: GeoFeature[], counts: MapCounts, more: readonly string[]): GeoData {
  const warnings: string[] = [];
  if (counts.positions === 0) warnings.push("the source has no position; the map is empty");
  if (counts.wide > 0) {
    warnings.push(
      `lines and polygons with a longitude span over 180 degrees: ${counts.wide}; such a shape can cross the antimeridian and then draws as a band across the page`,
    );
  }
  warnings.push(...more);
  const data: GeoData = { features, geometries: counts.geometries, positions: counts.positions, warnings };
  if (counts.positions > 0) data.bounds = { west: counts.west, south: counts.south, east: counts.east, north: counts.north };
  return data;
}

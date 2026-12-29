/**
 * The numeric routines of a map of the design section "GeoJSON": the two projections, the bounds, the fit to the page,
 * the graticule, the scale bar, the centroid of a ring and the middle of a line. Each routine is a pure function.
 */
import type { GEOJSON_PROJECTIONS } from "../options.ts";
import type { GeoBounds } from "./reader.ts";

export { MAX_MAP_SIDE, MIN_MAP_SIDE } from "../option-limits.ts";

/** One projection of a map. */
export type Projection = (typeof GEOJSON_PROJECTIONS)[number];

/** The latitude at which the Mercator projection of the world is a square. A latitude beyond it is cut to it. */
export const MERCATOR_MAX_LAT = 85.05113;
/** The mean radius of the Earth, in km. */
export const EARTH_RADIUS_KM = 6371.0088;
/** The length on the ground of one unit of the equirectangular projection: one degree of a great circle, in km. */
export const KM_PER_UNIT = (Math.PI * EARTH_RADIUS_KM) / 180;

const RAD = Math.PI / 180;

/** The Mercator y of a latitude, in degrees: ln(tan(pi/4 + lat/2)). A latitude beyond MERCATOR_MAX_LAT is cut. */
export function mercatorY(lat: number): number {
  const cut = Math.max(-MERCATOR_MAX_LAT, Math.min(MERCATOR_MAX_LAT, lat));
  return Math.log(Math.tan(Math.PI / 4 + (cut * RAD) / 2)) / RAD;
}

/** The x of a longitude. `equirectangular` multiplies by the cosine of the middle latitude of the data. */
export function projectX(projection: Projection, lon: number, midLat: number): number {
  return projection === "mercator" ? lon : lon * Math.cos(midLat * RAD);
}

/** The y of a latitude. A larger y is farther north. */
export function projectY(projection: Projection, lat: number): number {
  return projection === "mercator" ? mercatorY(lat) : lat;
}

/**
 * The bounds that a map shows. `mercator` cuts the latitudes at MERCATOR_MAX_LAT, and `cut` then is true. A direction
 * with no extent takes the extent of the other direction, or 1 degree when the two have none. No latitude goes beyond
 * the limit of the projection.
 */
export function mapBounds(data: GeoBounds, projection: Projection): { bounds: GeoBounds; cut: boolean } {
  const limit = projection === "mercator" ? MERCATOR_MAX_LAT : 90;
  const clamp = (lat: number): number => Math.max(-limit, Math.min(limit, lat));
  const cut = data.north > limit || data.south < -limit;
  let { west, east } = data;
  let south = clamp(data.south);
  let north = clamp(data.north);
  const width = east - west;
  const height = north - south;
  if (width === 0) {
    const pad = (height === 0 ? 1 : height) / 2;
    west -= pad;
    east += pad;
  }
  if (height === 0) {
    const pad = (width === 0 ? 1 : width) / 2;
    south = clamp(south - pad);
    north = clamp(north + pad);
  }
  return { bounds: { west, south, east, north }, cut };
}

/** A box of the page, in CSS pixels. */
export interface PageBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The fit of the bounds to a box of the page. */
export interface MapFit {
  /** The pixels of one unit of the projection. */
  scale: number;
  /** The pixel positions of the west, north, east and south limits of the bounds. */
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** The pixel position of a longitude. */
  x: (lon: number) => number;
  /** The pixel position of a latitude. North is up. */
  y: (lat: number) => number;
}

/**
 * Fits the bounds into a box with one scale for the two directions: the largest scale that keeps the bounds in the
 * box. The bounds are at the middle of the box. A direction with no extent does not limit the scale. Bounds with no
 * extent at all have the scale 1.
 */
export function fitMap(bounds: GeoBounds, projection: Projection, midLat: number, box: PageBox): MapFit {
  const isMercator = projection === "mercator";
  const cosLat = isMercator ? 1 : Math.cos(midLat * RAD);
  const x0 = isMercator ? bounds.west : bounds.west * cosLat;
  const y0 = isMercator ? mercatorY(bounds.north) : bounds.north;
  const spanX = (isMercator ? bounds.east : bounds.east * cosLat) - x0;
  const spanY = y0 - (isMercator ? mercatorY(bounds.south) : bounds.south);
  // A span of 0 gives an infinite quotient, so that direction does not limit the scale.
  const least = Math.min(box.width / spanX, box.height / spanY);
  const scale = Number.isFinite(least) ? least : 1;
  const left = box.left + (box.width - spanX * scale) / 2;
  const top = box.top + (box.height - spanY * scale) / 2;
  return {
    scale,
    left,
    top,
    right: left + spanX * scale,
    bottom: top + spanY * scale,
    x: isMercator
      ? (lon) => left + (lon - x0) * scale
      : (lon) => left + (lon * cosLat - x0) * scale,
    y: isMercator
      ? (lat) => top + (y0 - mercatorY(lat)) * scale
      : (lat) => top + (y0 - lat) * scale,
  };
}

/** The steps of a graticule, in degrees. */
const GRATICULE_STEPS = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 45];
/** The most steps of a graticule across the larger extent of the bounds. */
const GRATICULE_MOST = 8;
/** A tolerance for the noise of a binary fraction in a quotient of two decimals. */
const NOISE = 1e-9;

/** The step of the graticule of an extent in degrees: the smallest step that gives no more than 8 steps across it. */
export function graticuleStep(extent: number): number {
  for (const step of GRATICULE_STEPS) {
    if (extent / step <= GRATICULE_MOST + NOISE) return step;
  }
  return 45;
}

/** The multiples of a step from `low` to `high`, with the two limits. Each value has no more than 3 decimals. */
export function graticuleLines(low: number, high: number, step: number): number[] {
  const out: number[] = [];
  const last = Math.floor(high / step + NOISE);
  for (let index = Math.ceil(low / step - NOISE); index <= last; index += 1) {
    // The sum with 0 changes a negative zero to zero.
    out.push(Math.round(index * step * 1000) / 1000 + 0);
  }
  return out;
}

/** The label of a meridian (`lon`) or of a parallel (`lat`): the degrees and a letter for the side. Zero has no letter. */
export function degreeLabel(value: number, axis: "lon" | "lat"): string {
  if (value === 0) return "0°";
  const letter = axis === "lon" ? (value > 0 ? "E" : "W") : value > 0 ? "N" : "S";
  return `${Math.abs(value)}°${letter}`;
}

/** The largest of 1, 2 and 5 times a power of 10 that is not more than the target. A target not above 0 gives 0. */
export function roundLength(target: number): number {
  if (!(target > 0)) return 0;
  // The exponent form gives the power of 10 as exact text. A logarithm can be wrong by one unit at a power of 10.
  const [lead, power] = target.toExponential().split("e") as [string, string];
  const first = Number(lead);
  const digit = first >= 5 ? 5 : first >= 2 ? 2 : 1;
  return Number(`${digit}e${power}`);
}

/**
 * The scale bar of an equirectangular map: a round length in km that is not longer than `maxPixels` on the page.
 * One pixel is KM_PER_UNIT / scale km on the ground, along the middle parallel and near it.
 */
export function scaleBar(scale: number, maxPixels: number): { km: number; pixels: number } {
  const kmPerPixel = KM_PER_UNIT / scale;
  const km = roundLength(maxPixels * kmPerPixel);
  return { km, pixels: km / kmPerPixel };
}

/**
 * The centroid of a closed ring, with the weight of its area. The list is flat, and its last position repeats its
 * first position. A ring with no area gives the mean of its positions, without the closing position.
 */
export function ringCentroid(flat: number[]): [number, number] {
  const count = flat.length / 2 - 1;
  const x0 = flat[0] as number;
  const y0 = flat[1] as number;
  let area = 0;
  let cx = 0;
  let cy = 0;
  let sumX = 0;
  let sumY = 0;
  for (let index = 0; index < count; index += 1) {
    // The positions are relative to the first position, so a ring far from the origin keeps its accuracy.
    const x1 = (flat[2 * index] as number) - x0;
    const y1 = (flat[2 * index + 1] as number) - y0;
    const x2 = (flat[2 * index + 2] as number) - x0;
    const y2 = (flat[2 * index + 3] as number) - y0;
    const cross = x1 * y2 - x2 * y1;
    area += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
    sumX += x1;
    sumY += y1;
  }
  if (area === 0) return [x0 + sumX / count, y0 + sumY / count];
  return [x0 + cx / (3 * area), y0 + cy / (3 * area)];
}

/** The point at half of the length of a line. The list is flat. A line with no length gives its first position. */
export function lineMiddle(flat: number[]): [number, number] {
  const segments = flat.length / 2 - 1;
  let total = 0;
  for (let index = 0; index < segments; index += 1) {
    total += Math.hypot((flat[2 * index + 2] as number) - (flat[2 * index] as number), (flat[2 * index + 3] as number) - (flat[2 * index + 1] as number));
  }
  const half = total / 2;
  let walked = 0;
  for (let index = 0; index < segments; index += 1) {
    const x1 = flat[2 * index] as number;
    const y1 = flat[2 * index + 1] as number;
    const x2 = flat[2 * index + 2] as number;
    const y2 = flat[2 * index + 3] as number;
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length > 0 && walked + length >= half) {
      const part = (half - walked) / length;
      return [x1 + (x2 - x1) * part, y1 + (y2 - y1) * part];
    }
    walked += length;
  }
  return [flat[0] as number, flat[1] as number];
}

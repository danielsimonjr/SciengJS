/**
 * The reader of a GeoJSON text (RFC 7946) of the design section "GeoJSON". A linear scan checks the nesting of the
 * text before JSON.parse reads it. The walk of the parsed value checks each limit and each position before a
 * projection runs. A fault of a member has the path of the member in its message.
 */
import { RenderError, stageError, type ErrorLimit } from "../errors.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";

/** The most features of a source. */
export const MAX_FEATURES = 5000;
/** The most positions of a source, in total. */
export const MAX_POSITIONS = 100000;
/** The most positions of one ring or of one line. */
export const MAX_LINE_POSITIONS = 20000;
/** The deepest nesting of GeometryCollection objects, in levels. */
export const MAX_COLLECTION_NESTING = 8;
/** The most characters of one property name of a feature, in UTF-16 code units. */
export const MAX_PROPERTY_NAME_CHARS = 256;

/** The seven geometry types of RFC 7946. */
export const GEOMETRY_TYPES = ["Point", "MultiPoint", "LineString", "MultiLineString", "Polygon", "MultiPolygon", "GeometryCollection"] as const;
/** One geometry type of RFC 7946. */
export type GeometryType = (typeof GEOMETRY_TYPES)[number];

/**
 * One shape to draw. Each list of `rings` is flat: a longitude, then a latitude, for each position. A point has one
 * list of one position. A line has one list. A polygon has its outside ring first, then each hole.
 */
export interface GeoShape {
  kind: "point" | "line" | "polygon";
  rings: number[][];
}

/** One feature: its properties and its shapes, in the sequence of the source. A null geometry gives no shape. */
export interface GeoFeature {
  properties: Record<string, unknown> | null;
  shapes: GeoShape[];
}

/** The smallest and the largest longitude and latitude of a source, in degrees. */
export interface GeoBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

/** One source that the reader accepted. */
export interface GeoData {
  features: GeoFeature[];
  /** The number of the geometry objects of each type. A part of a Multi type is not a count of its single type. */
  geometries: Record<GeometryType, number>;
  /** The number of the positions of the source. */
  positions: number;
  /** The bounds of the positions. A source with no position has none. */
  bounds?: GeoBounds;
  warnings: string[];
}

/** The state of one read. */
interface ReadState {
  geometries: Record<GeometryType, number>;
  positions: number;
  west: number;
  south: number;
  east: number;
  north: number;
  /** The number of the lines and the polygons with a longitude span over 180 degrees. */
  wide: number;
}

/** A fault of the source. The message starts with the path of the member, when the fault has one. */
function fault(code: "E_INPUT" | "E_UNSUPPORTED" | ErrorLimit, path: string, message: string): RenderError {
  return stageError(code, path === "" ? message : `${path}: ${message}`);
}

/** The path of a member of the object at a path. */
function member(path: string, name: string): string {
  return path === "" ? name : `${path}.${name}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Checks the nesting of a JSON text in one linear scan, before JSON.parse reads the text. Each `[` and each `{`
 * outside a string adds a level. A text that nests deeper than MAX_NESTING rejects with E_LIMIT.
 */
function checkNesting(text: string): void {
  let depth = 0;
  let inString = false;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (inString) {
      if (code === 92) index += 1;
      else if (code === 34) inString = false;
    } else if (code === 34) {
      inString = true;
    } else if (code === 91 || code === 123) {
      depth += 1;
      if (depth > MAX_NESTING) throw nestingError("GeoJSON source");
    } else if (code === 93 || code === 125) {
      depth -= 1;
    }
  }
}

/** Rejects an object that has the member `crs`. */
function refuseCrs(value: Record<string, unknown>, path: string): void {
  if (value.crs !== undefined) {
    throw fault("E_UNSUPPORTED", member(path, "crs"), "a coordinate reference system is not supported, because RFC 7946 has WGS 84 only");
  }
}

/** Reads a list at a path. A value that is not a list rejects. */
function list(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw fault("E_INPUT", path, "the member must be a list");
  return value;
}

/** Adds the positions of one list to the count of the source, before the reader walks the list. */
function countPositions(count: number, path: string, state: ReadState): void {
  state.positions += count;
  if (state.positions > MAX_POSITIONS) throw fault("unregistered", path, `the source has more than ${MAX_POSITIONS} positions`);
}

/** Reads one position into a flat list and widens the bounds of the source. */
function readPosition(value: unknown, path: string, out: number[], state: ReadState): void {
  if (!Array.isArray(value) || value.length < 2 || value.length > 3 || !value.every((item) => Number.isFinite(item))) {
    throw fault("E_INPUT", path, "a position must be a list of two or three finite numbers");
  }
  const lon = value[0] as number;
  const lat = value[1] as number;
  if (lon < -180 || lon > 180) throw fault("E_INPUT", path, `the longitude ${lon} is outside the range from -180 to 180`);
  if (lat < -90 || lat > 90) throw fault("E_INPUT", path, `the latitude ${lat} is outside the range from -90 to 90`);
  if (lon < state.west) state.west = lon;
  if (lon > state.east) state.east = lon;
  if (lat < state.south) state.south = lat;
  if (lat > state.north) state.north = lat;
  out.push(lon, lat);
}

/** Reads the positions of one line or of one ring into a flat list. The list has `least` or more positions. */
function readLine(value: unknown, path: string, least: number, what: string, state: ReadState): number[] {
  const items = list(value, path);
  if (items.length > MAX_LINE_POSITIONS) {
    throw fault("unregistered", path, `a ring or a line has ${items.length} positions; the limit is ${MAX_LINE_POSITIONS}`);
  }
  if (items.length < least) throw fault("E_INPUT", path, what);
  countPositions(items.length, path, state);
  const out: number[] = [];
  for (let index = 0; index < items.length; index += 1) readPosition(items[index], `${path}[${index}]`, out, state);
  return out;
}

/** Counts a line or a ring whose longitudes span more than 180 degrees. */
function checkSpan(flat: number[], state: ReadState): void {
  let low = Infinity;
  let high = -Infinity;
  for (let index = 0; index < flat.length; index += 2) {
    const lon = flat[index] as number;
    if (lon < low) low = lon;
    if (lon > high) high = lon;
  }
  if (high - low > 180) state.wide += 1;
}

/** Reads one line into a shape. */
function readLineShape(value: unknown, path: string, state: ReadState): GeoShape {
  const flat = readLine(value, path, 2, "a line needs two or more positions", state);
  checkSpan(flat, state);
  return { kind: "line", rings: [flat] };
}

/** Reads the rings of one polygon into a shape. A polygon with no ring gives no shape. */
function readPolygonShape(value: unknown, path: string, state: ReadState, shapes: GeoShape[]): void {
  const rings: number[][] = [];
  list(value, path).forEach((item, index) => {
    const at = `${path}[${index}]`;
    const flat = readLine(item, at, 4, "a ring needs four or more positions", state);
    const last = flat.length - 2;
    if (flat[0] !== flat[last] || flat[1] !== flat[last + 1]) throw fault("E_INPUT", at, "the first position of a ring must be equal to its last position");
    rings.push(flat);
  });
  if (rings.length === 0) return;
  checkSpan(rings[0] as number[], state);
  shapes.push({ kind: "polygon", rings });
}

/** Reads one geometry object and adds its shapes. `level` is the number of the GeometryCollection objects around it. */
function readGeometry(value: unknown, path: string, level: number, state: ReadState, shapes: GeoShape[]): void {
  if (!isRecord(value)) throw fault("E_INPUT", path, "a geometry must be an object");
  const type = value.type;
  if (typeof type !== "string" || !(GEOMETRY_TYPES as readonly string[]).includes(type)) {
    throw fault("E_INPUT", member(path, "type"), "the type must be a geometry type of RFC 7946");
  }
  refuseCrs(value, path);
  if (type === "GeometryCollection") {
    if (level >= MAX_COLLECTION_NESTING) throw fault("unregistered", path, `the GeometryCollection objects nest deeper than ${MAX_COLLECTION_NESTING} levels`);
    const at = member(path, "geometries");
    if (!Array.isArray(value.geometries)) throw fault("E_INPUT", at, "the member must be a list of geometry objects");
    state.geometries.GeometryCollection += 1;
    value.geometries.forEach((item, index) => readGeometry(item, `${at}[${index}]`, level + 1, state, shapes));
    return;
  }
  const at = member(path, "coordinates");
  const coordinates = value.coordinates;
  state.geometries[type as GeometryType] += 1;
  if (type === "Point") {
    countPositions(1, at, state);
    const flat: number[] = [];
    readPosition(coordinates, at, flat, state);
    shapes.push({ kind: "point", rings: [flat] });
  } else if (type === "MultiPoint") {
    const items = list(coordinates, at);
    countPositions(items.length, at, state);
    items.forEach((item, index) => {
      const flat: number[] = [];
      readPosition(item, `${at}[${index}]`, flat, state);
      shapes.push({ kind: "point", rings: [flat] });
    });
  } else if (type === "LineString") {
    shapes.push(readLineShape(coordinates, at, state));
  } else if (type === "MultiLineString") {
    list(coordinates, at).forEach((item, index) => shapes.push(readLineShape(item, `${at}[${index}]`, state)));
  } else if (type === "Polygon") {
    readPolygonShape(coordinates, at, state, shapes);
  } else {
    list(coordinates, at).forEach((item, index) => readPolygonShape(item, `${at}[${index}]`, state, shapes));
  }
}

/** Reads one Feature object that the caller found at a path. */
function readFeature(value: Record<string, unknown>, path: string, state: ReadState): GeoFeature {
  refuseCrs(value, path);
  const properties = value.properties ?? null;
  if (properties !== null && !isRecord(properties)) throw fault("E_INPUT", member(path, "properties"), "the member must be an object or null");
  if (properties !== null && Object.keys(properties).some((name) => name.length > MAX_PROPERTY_NAME_CHARS)) {
    throw fault("unregistered", member(path, "properties"), `a property name is longer than ${MAX_PROPERTY_NAME_CHARS} characters`);
  }
  const geometry = value.geometry;
  const shapes: GeoShape[] = [];
  if (geometry !== null) {
    if (!isRecord(geometry)) throw fault("E_INPUT", member(path, "geometry"), "a Feature needs the member geometry, an object or null");
    readGeometry(geometry, member(path, "geometry"), 0, state, shapes);
  }
  return { properties, shapes };
}

/**
 * Reads one GeoJSON text. A fault of the source rejects with E_INPUT and the path of its member, a member `crs` and a
 * TopoJSON source with E_UNSUPPORTED, and a limit with E_LIMIT. An error has no line, because JSON.parse keeps none.
 */
export function readGeoJson(source: string): GeoData {
  checkNesting(source);
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    throw fault("E_INPUT", "", "the geojson source is not a JSON text");
  }
  if (!isRecord(parsed)) throw fault("E_INPUT", "", "the geojson source must be a JSON object with the member type");
  const state: ReadState = {
    geometries: { Point: 0, MultiPoint: 0, LineString: 0, MultiLineString: 0, Polygon: 0, MultiPolygon: 0, GeometryCollection: 0 },
    positions: 0,
    west: Infinity,
    south: Infinity,
    east: -Infinity,
    north: -Infinity,
    wide: 0,
  };
  const features: GeoFeature[] = [];
  const type = parsed.type;
  if (type === "Topology") throw fault("E_UNSUPPORTED", "type", "the source is TopoJSON, and TopoJSON is not GeoJSON");
  if (type === "FeatureCollection") {
    refuseCrs(parsed, "");
    const items = parsed.features;
    if (!Array.isArray(items)) throw fault("E_INPUT", "features", "the member must be a list of Feature objects");
    if (items.length > MAX_FEATURES) throw fault("unregistered", "features", `the source has ${items.length} features; the limit is ${MAX_FEATURES}`);
    items.forEach((item, index) => {
      const at = `features[${index}]`;
      if (!isRecord(item) || item.type !== "Feature") throw fault("E_INPUT", at, "a member of features must be an object of the type Feature");
      features.push(readFeature(item, at, state));
    });
  } else if (type === "Feature") {
    features.push(readFeature(parsed, "", state));
  } else if (typeof type === "string" && (GEOMETRY_TYPES as readonly string[]).includes(type)) {
    const shapes: GeoShape[] = [];
    readGeometry(parsed, "", 0, state, shapes);
    features.push({ properties: null, shapes });
  } else {
    throw fault("E_INPUT", "type", "the type must be FeatureCollection, Feature or a geometry type of RFC 7946");
  }

  const warnings: string[] = [];
  if (state.positions === 0) warnings.push("the source has no position; the map is empty");
  if (state.wide > 0) {
    warnings.push(
      `lines and polygons with a longitude span over 180 degrees: ${state.wide}; such a shape can cross the antimeridian and then draws as a band across the page`,
    );
  }
  const data: GeoData = { features, geometries: state.geometries, positions: state.positions, warnings };
  if (state.positions > 0) data.bounds = { west: state.west, south: state.south, east: state.east, north: state.north };
  return data;
}

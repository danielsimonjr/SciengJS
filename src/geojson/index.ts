/**
 * The public surface of the GeoJSON stage. The surface holds the reader of a GeoJSON text, the projections and the
 * fit of a map, the drawing of a map, and the SVG render.
 */
export {
  readGeoJson,
  GEOMETRY_TYPES,
  MAX_COLLECTION_NESTING,
  MAX_FEATURES,
  MAX_LINE_POSITIONS,
  MAX_POSITIONS,
  MAX_PROPERTY_NAME_CHARS,
  type GeoBounds,
  type GeoData,
  type GeoFeature,
  type GeoShape,
  type GeometryType,
} from "./reader.ts";
export {
  fitMap,
  graticuleLines,
  graticuleStep,
  lineMiddle,
  mapBounds,
  mercatorY,
  projectX,
  projectY,
  ringCentroid,
  scaleBar,
  EARTH_RADIUS_KM,
  KM_PER_UNIT,
  MAX_MAP_SIDE,
  MERCATOR_MAX_LAT,
  MIN_MAP_SIDE,
  type MapFit,
  type PageBox,
  type Projection,
} from "./project.ts";
export { drawMap, featureStyle, labelText, MAX_LABEL_CHARS, type MapDrawing, type MapOptions, type MapStyle } from "./draw.ts";
export { readMapOptions, readProjection, renderGeoJsonSvg, type GeoJsonSvg } from "./render.ts";
export { GEOJSON_PROJECTIONS } from "../options.ts";
export { geoJsonToMap } from "./backend-json.ts";
export { readWkt, MAX_WKT_NUMBER_CHARS } from "./wkt.ts";
export { readGpx, GPX_NAMESPACE, MAX_GPX_ELEMENTS } from "./gpx.ts";
export { mapSourceName, readMapSource, MAP_SOURCE_TYPES, type MapSourceType } from "./source.ts";

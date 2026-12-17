import { RenderError } from "../errors.ts";
import { GEOJSON_PROJECTIONS } from "../options.ts";
import { FORBIDDEN_CHAR_WARNING, holdsForbiddenChar, sanitizeSvg } from "../svg/safe.ts";
import { drawMap, type MapOptions } from "./draw.ts";
import { MAX_MAP_SIDE, MIN_MAP_SIDE, type Projection } from "./project.ts";
import { MAX_PROPERTY_NAME_CHARS } from "./reader.ts";
import { readMapSource } from "./source.ts";

/** The SVG text, the size in CSS pixels and the warnings of one GeoJSON render. */
export interface GeoJsonSvg {
  svg: string;
  width: number;
  height: number;
  warnings: string[];
}

/** Reads the option `projection` of a request. The default is `equirectangular`. Another value rejects with E_INPUT. */
export function readProjection(options: Record<string, unknown>): Projection {
  const value = options.projection;
  if (value === undefined) return "equirectangular";
  if (!(GEOJSON_PROJECTIONS as readonly unknown[]).includes(value)) throw new RenderError("E_INPUT", "option projection must be equirectangular or mercator");
  return value as Projection;
}

/** Reads one side of the page: an integer from MIN_MAP_SIDE to MAX_MAP_SIDE. */
function readSide(options: Record<string, unknown>, name: "width" | "height", fallback: number): number {
  const value = options[name];
  if (value === undefined) return fallback;
  if (typeof value === "number" && Number.isInteger(value) && value >= MIN_MAP_SIDE && value <= MAX_MAP_SIDE) return value;
  throw new RenderError("E_INPUT", `option ${name} must be a whole number from ${MIN_MAP_SIDE} to ${MAX_MAP_SIDE}`);
}

/** Reads one boolean option. The default is false. */
function readFlag(options: Record<string, unknown>, name: "graticule" | "scaleBar"): boolean {
  const value = options[name];
  if (value === undefined) return false;
  if (typeof value !== "boolean") throw new RenderError("E_INPUT", `option ${name} must be true or false`);
  return value;
}

/**
 * Reads the options of a map drawing: `projection`, `width`, `height`, `label`, `graticule` and `scaleBar`. A bad
 * value rejects with E_INPUT. The defaults are `equirectangular`, 800 by 600, no label, no graticule and no scale bar.
 */
export function readMapOptions(options: Record<string, unknown>): MapOptions {
  const out: MapOptions = {
    projection: readProjection(options),
    width: readSide(options, "width", 800),
    height: readSide(options, "height", 600),
    graticule: readFlag(options, "graticule"),
    scaleBar: readFlag(options, "scaleBar"),
  };
  const label = options.label;
  if (label !== undefined) {
    if (typeof label !== "string" || label.length < 1 || label.length > MAX_PROPERTY_NAME_CHARS) {
      throw new RenderError("E_INPUT", `option label must be a string of 1 to ${MAX_PROPERTY_NAME_CHARS} characters`);
    }
    out.label = label;
  }
  return out;
}

/**
 * Renders one GeoJSON source to SVG: the reader, the drawing, then the sanitiser of the SVG output. The warnings of
 * the reader and of the drawing come first. A label with a character that XML forbids gives one more warning. `type`
 * selects the reader: `wkt` and `gpx` have their own reader, and each other value reads a GeoJSON text.
 */
export function renderGeoJsonSvg(source: string, options: MapOptions, type: string = "geojson"): GeoJsonSvg {
  const drawing = drawMap(readMapSource(type, source), options);
  const clean = sanitizeSvg(drawing.svg);
  const warnings = [...drawing.warnings, ...clean.warnings];
  if (holdsForbiddenChar(drawing.labels) && !warnings.includes(FORBIDDEN_CHAR_WARNING)) warnings.push(FORBIDDEN_CHAR_WARNING);
  return { svg: clean.svg, width: drawing.width, height: drawing.height, warnings };
}

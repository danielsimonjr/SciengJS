/**
 * The SVG writer of a map of the design section "GeoJSON": the style of each feature, the labels, the graticule and
 * the scale bar. A style value goes into an attribute only after its pattern check. Each text goes through
 * `escapeXml`. The work is linear in the positions of the source.
 */
import { escapeXml } from "../svg/safe.ts";
import { degreeLabel, fitMap, graticuleLines, graticuleStep, lineMiddle, mapBounds, ringCentroid, scaleBar, type MapFit, type Projection } from "./project.ts";
import type { GeoData, GeoFeature } from "./reader.ts";

/** The most characters of a label. A longer label is cut. */
export const MAX_LABEL_CHARS = 64;

/** The space around the map. */
const MARGIN = 20;
/** The space around a map with a graticule: the degree labels are in it. */
const GRATICULE_MARGIN = 40;
/** The height that the scale bar adds below the map. */
const BAR_SPACE = 40;
/** The distance from the bottom margin up to the scale bar. */
const BAR_RISE = 10;
/** The half height of an end mark of the scale bar. */
const BAR_TICK = 4;
/** The distance from the scale bar to the baseline of its text. */
const BAR_TEXT_DROP = 16;
/** The part of the page width that the scale bar can have. */
const BAR_PART = 4;
/** The radius of the circle of a point. */
const POINT_RADIUS = 4;
const LABEL_SIZE = 11;
/** The distance from the middle of a point to the start of its label. */
const POINT_LABEL_SHIFT = 7;
/** The distance from the anchor of a label down to its baseline, so that the text is at the middle of the anchor. */
const LABEL_BASELINE = 4;
/** The distance from the middle of a line up to the baseline of its label. */
const LINE_LABEL_RISE = 6;
const DEGREE_SIZE = 10;
/** The distance from the frame down to the baseline of a meridian label. */
const MERIDIAN_LABEL_DROP = 14;
/** The distance from the frame to the end of a parallel label, to the left. */
const PARALLEL_LABEL_GAP = 5;
/** The distance from a parallel down to the baseline of its label. */
const PARALLEL_LABEL_BASELINE = 3.5;
const INK = "#000";
const DEGREE_INK = "#555";
const GRID_INK = "#ccc";
const FRAME_INK = "#999";

/** A colour of a style property: `#rgb` or `#rrggbb` with hexadecimal digits, and nothing else. */
const COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** The options of a map drawing, after the check of their values. */
export interface MapOptions {
  projection: Projection;
  width: number;
  height: number;
  /** The name of the property whose value is the label of a feature. */
  label?: string;
  graticule: boolean;
  scaleBar: boolean;
}

/** The style of one feature. Each value passed its pattern, or is a default. */
export interface MapStyle {
  stroke: string;
  strokeWidth: number;
  strokeOpacity: number;
  fill: string;
  fillOpacity: number;
  markerColor: string;
}

/** The SVG of one map with its size in CSS pixels, the warnings and the label texts that the map shows. */
export interface MapDrawing {
  svg: string;
  width: number;
  height: number;
  warnings: string[];
  labels: string[];
}

/** The style properties in the sequence of their warnings. */
const STYLE_NAMES = ["stroke", "stroke-width", "stroke-opacity", "fill", "fill-opacity", "marker-color"] as const;

/**
 * Reads the style of one feature from its properties, with the names of the simplestyle specification. A value that
 * fails its pattern is ignored: the default applies, and the count of its property name in `bad` grows by one.
 */
export function featureStyle(properties: Record<string, unknown> | null, bad: Map<string, number>): MapStyle {
  // Each name of a style property is constant, and no such name is a member of the prototype of an object.
  const own = (name: string): unknown => properties?.[name];
  const fail = (name: string): void => {
    bad.set(name, (bad.get(name) ?? 0) + 1);
  };
  const color = (name: string, fallback: string): string => {
    const value = own(name);
    if (value === undefined) return fallback;
    if (typeof value === "string" && COLOR.test(value)) return value;
    fail(name);
    return fallback;
  };
  const number = (name: string, most: number, fallback: number): number => {
    const value = own(name);
    if (value === undefined) return fallback;
    if (typeof value === "number" && value >= 0 && value <= most) return value;
    fail(name);
    return fallback;
  };
  return {
    stroke: color("stroke", "#555555"),
    strokeWidth: number("stroke-width", 20, 2),
    strokeOpacity: number("stroke-opacity", 1, 1),
    fill: color("fill", "#555555"),
    fillOpacity: number("fill-opacity", 1, 0.6),
    markerColor: color("marker-color", "#7e7e7e"),
  };
}

/**
 * The label of one feature: the value of the property `name`, when the value is a string with text or a finite
 * number. A label over MAX_LABEL_CHARS characters is cut, and the mark `…` follows. The cut does not split a character.
 */
export function labelText(properties: Record<string, unknown> | null, name: string | undefined): string | undefined {
  if (properties === null || name === undefined) return undefined;
  // A member of the prototype of an object is a function or an object, so it gives no label.
  const value = properties[name];
  if (typeof value === "number") return String(value);
  if (typeof value !== "string" || value === "") return undefined;
  // Two code units can make one character, so the slice keeps enough units for one character more than the limit.
  const chars = Array.from(value.slice(0, 2 * MAX_LABEL_CHARS + 2));
  return chars.length > MAX_LABEL_CHARS ? `${chars.slice(0, MAX_LABEL_CHARS).join("")}…` : value;
}

/** Writes a number with at most 2 decimals. */
function fmt(value: number): string {
  return String(Math.round(value * 100) / 100);
}

const text = (x: number, y: number, anchor: string, size: number, ink: string, value: string): string =>
  `<text x="${fmt(x)}" y="${fmt(y)}" text-anchor="${anchor}" font-family="sans-serif" font-size="${size}" fill="${ink}">${escapeXml(value)}</text>`;

/** The pixel positions of one flat list of longitudes and latitudes. */
function toPixels(flat: number[], fit: MapFit): number[] {
  const out = new Array<number>(flat.length);
  for (let index = 0; index < flat.length; index += 2) {
    out[index] = fit.x(flat[index] as number);
    out[index + 1] = fit.y(flat[index + 1] as number);
  }
  return out;
}

/** The path data of one list of pixel positions: a move to the first position, then a line to each other position. */
function pathData(pixels: number[]): string {
  let out = `M${fmt(pixels[0] as number)} ${fmt(pixels[1] as number)}L`;
  for (let index = 2; index < pixels.length; index += 2) {
    out += `${index > 2 ? " " : ""}${fmt(pixels[index] as number)} ${fmt(pixels[index + 1] as number)}`;
  }
  return out;
}

/** Draws the shapes of one feature into `shapes`, and its label into `labels`. */
function drawFeature(feature: GeoFeature, style: MapStyle, label: string | undefined, fit: MapFit, shapes: string[], labels: string[]): void {
  const line = `stroke="${style.stroke}" stroke-width="${style.strokeWidth}" stroke-opacity="${style.strokeOpacity}" stroke-linejoin="round"`;
  feature.shapes.forEach((shape, index) => {
    const rings = shape.rings.map((ring) => toPixels(ring, fit));
    const first = rings[0] as number[];
    const wanted = index === 0 && label !== undefined;
    if (shape.kind === "point") {
      const [x, y] = first as [number, number];
      shapes.push(`<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${POINT_RADIUS}" fill="${style.markerColor}" stroke="#fff" stroke-width="1"/>`);
      if (wanted) labels.push(text(x + POINT_LABEL_SHIFT, y + LABEL_BASELINE, "start", LABEL_SIZE, INK, label));
    } else if (shape.kind === "line") {
      shapes.push(`<path d="${pathData(first)}" fill="none" ${line} stroke-linecap="round"/>`);
      if (wanted) {
        const [x, y] = lineMiddle(first);
        labels.push(text(x, y - LINE_LABEL_RISE, "middle", LABEL_SIZE, INK, label));
      }
    } else {
      const d = rings.map((ring) => `${pathData(ring)}Z`).join("");
      shapes.push(`<path d="${d}" fill-rule="evenodd" fill="${style.fill}" fill-opacity="${style.fillOpacity}" ${line}/>`);
      if (wanted) {
        const [x, y] = ringCentroid(first);
        labels.push(text(x, y + LABEL_BASELINE, "middle", LABEL_SIZE, INK, label));
      }
    }
  });
}

/** The lines, the frame and the degree labels of the graticule of the bounds of a fit. */
function drawGraticule(bounds: { west: number; south: number; east: number; north: number }, fit: MapFit, out: string[]): void {
  const step = graticuleStep(Math.max(bounds.east - bounds.west, bounds.north - bounds.south));
  const meridians = graticuleLines(bounds.west, bounds.east, step);
  const parallels = graticuleLines(bounds.south, bounds.north, step);
  let d = "";
  for (const lon of meridians) d += `M${fmt(fit.x(lon))} ${fmt(fit.top)}V${fmt(fit.bottom)}`;
  for (const lat of parallels) d += `M${fmt(fit.left)} ${fmt(fit.y(lat))}H${fmt(fit.right)}`;
  if (d !== "") out.push(`<path d="${d}" fill="none" stroke="${GRID_INK}" stroke-width="0.5"/>`);
  out.push(
    `<rect x="${fmt(fit.left)}" y="${fmt(fit.top)}" width="${fmt(fit.right - fit.left)}" height="${fmt(fit.bottom - fit.top)}" fill="none" stroke="${FRAME_INK}" stroke-width="1"/>`,
  );
  for (const lon of meridians) out.push(text(fit.x(lon), fit.bottom + MERIDIAN_LABEL_DROP, "middle", DEGREE_SIZE, DEGREE_INK, degreeLabel(lon, "lon")));
  for (const lat of parallels) {
    out.push(text(fit.left - PARALLEL_LABEL_GAP, fit.y(lat) + PARALLEL_LABEL_BASELINE, "end", DEGREE_SIZE, DEGREE_INK, degreeLabel(lat, "lat")));
  }
}

/** Draws one source that the reader accepted. The same source and options give the same SVG text. */
export function drawMap(data: GeoData, options: MapOptions): MapDrawing {
  const { width, height } = options;
  const warnings = [...data.warnings];
  const out: string[] = [];
  const labels: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`);
  out.push(`<rect width="${width}" height="${height}" fill="#fff"/>`);
  const withBar = options.scaleBar && options.projection === "equirectangular";

  if (data.bounds !== undefined) {
    const margin = options.graticule ? GRATICULE_MARGIN : MARGIN;
    const shown = mapBounds(data.bounds, options.projection);
    if (shown.cut) warnings.push("the mercator projection has no value near a pole; each latitude beyond 85.05113 degrees is cut to that value");
    const midLat = (data.bounds.south + data.bounds.north) / 2;
    const box = { left: margin, top: margin, width: width - 2 * margin, height: height - 2 * margin - (withBar ? BAR_SPACE : 0) };
    const fit = fitMap(shown.bounds, options.projection, midLat, box);
    if (options.graticule) drawGraticule(shown.bounds, fit, out);

    const bad = new Map<string, number>();
    const texts: string[] = [];
    for (const feature of data.features) {
      const style = featureStyle(feature.properties, bad);
      const label = feature.shapes.length > 0 ? labelText(feature.properties, options.label) : undefined;
      if (label !== undefined) labels.push(label);
      drawFeature(feature, style, label, fit, out, texts);
    }
    out.push(...texts);
    for (const name of STYLE_NAMES) {
      const count = bad.get(name);
      if (count !== undefined) warnings.push(`features with a value of the style property ${name} outside its pattern: ${count}; the default applies`);
    }

    if (withBar) {
      const bar = scaleBar(fit.scale, width / BAR_PART);
      const y = height - margin - BAR_RISE;
      const x1 = margin + bar.pixels;
      const ticks = `V${fmt(y + BAR_TICK)}`;
      out.push(
        `<path d="M${margin} ${fmt(y)}H${fmt(x1)}M${margin} ${fmt(y - BAR_TICK)}${ticks}M${fmt(x1)} ${fmt(y - BAR_TICK)}${ticks}" fill="none" stroke="${INK}" stroke-width="1.5"/>`,
      );
      out.push(text((margin + x1) / 2, y + BAR_TEXT_DROP, "middle", DEGREE_SIZE, INK, `${bar.km} km`));
    }
  }
  if (options.scaleBar && !withBar) warnings.push("the scale bar needs the projection equirectangular; the map has no scale bar");
  out.push("</svg>");
  return { svg: out.join("\n") + "\n", width, height, warnings, labels };
}

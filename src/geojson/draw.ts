/**
 * The SVG writer of a map of the design section "GeoJSON": the style of each feature, the labels, the graticule and
 * the scale bar. A style value goes into an attribute only after its pattern check. Each text goes through
 * `escapeXml`. The work is linear in the positions of the source.
 */
import { escapeXml } from "../svg/safe.ts";
import { degreeLabel, fitMap, graticuleLines, graticuleStep, lineMiddle, mapBounds, mercatorY, ringCentroid, scaleBar, type MapFit, type Projection } from "./project.ts";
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
  if (properties === null) {
    return {
      stroke: "#555555",
      strokeWidth: 2,
      strokeOpacity: 1,
      fill: "#555555",
      fillOpacity: 0.6,
      markerColor: "#7e7e7e",
    };
  }
  // Each name of a style property is constant, and no such name is a member of the prototype of an object.
  let stroke = "#555555";
  const rawStroke = properties.stroke;
  if (rawStroke !== undefined) {
    if (typeof rawStroke === "string" && COLOR.test(rawStroke)) stroke = rawStroke;
    else bad.set("stroke", (bad.get("stroke") ?? 0) + 1);
  }
  let strokeWidth = 2;
  const rawWidth = properties["stroke-width"];
  if (rawWidth !== undefined) {
    if (typeof rawWidth === "number" && rawWidth >= 0 && rawWidth <= 20) strokeWidth = rawWidth;
    else bad.set("stroke-width", (bad.get("stroke-width") ?? 0) + 1);
  }
  let strokeOpacity = 1;
  const rawStrokeOpacity = properties["stroke-opacity"];
  if (rawStrokeOpacity !== undefined) {
    if (typeof rawStrokeOpacity === "number" && rawStrokeOpacity >= 0 && rawStrokeOpacity <= 1) strokeOpacity = rawStrokeOpacity;
    else bad.set("stroke-opacity", (bad.get("stroke-opacity") ?? 0) + 1);
  }
  let fill = "#555555";
  const rawFill = properties.fill;
  if (rawFill !== undefined) {
    if (typeof rawFill === "string" && COLOR.test(rawFill)) fill = rawFill;
    else bad.set("fill", (bad.get("fill") ?? 0) + 1);
  }
  let fillOpacity = 0.6;
  const rawFillOpacity = properties["fill-opacity"];
  if (rawFillOpacity !== undefined) {
    if (typeof rawFillOpacity === "number" && rawFillOpacity >= 0 && rawFillOpacity <= 1) fillOpacity = rawFillOpacity;
    else bad.set("fill-opacity", (bad.get("fill-opacity") ?? 0) + 1);
  }
  let markerColor = "#7e7e7e";
  const rawMarker = properties["marker-color"];
  if (rawMarker !== undefined) {
    if (typeof rawMarker === "string" && COLOR.test(rawMarker)) markerColor = rawMarker;
    else bad.set("marker-color", (bad.get("marker-color") ?? 0) + 1);
  }
  return { stroke, strokeWidth, strokeOpacity, fill, fillOpacity, markerColor };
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
  if (value.length <= MAX_LABEL_CHARS) return value;
  // Two code units can make one character, so the slice keeps enough units for one character more than the limit.
  const chars = Array.from(value.slice(0, 2 * MAX_LABEL_CHARS + 2));
  return chars.length > MAX_LABEL_CHARS ? `${chars.slice(0, MAX_LABEL_CHARS).join("")}…` : value;
}

const RAD = Math.PI / 180;

/** Writes `String(Math.round(value * 100) / 100)` as ASCII bytes into `buf` at `pos`, returning the new offset. */
function writeFmt(buf: Uint8Array, pos: number, value: number): number {
  const rounded = Math.round(value * 100);
  if (rounded === 0) {
    buf[pos] = 48;
    return pos + 1;
  }
  if (rounded > -2_000_000_000 && rounded < 2_000_000_000) {
    let abs = rounded;
    if (abs < 0) {
      buf[pos++] = 45;
      abs = -abs;
    }
    const frac = abs % 100;
    let whole = (abs - frac) / 100;
    if (whole < 10) {
      buf[pos++] = 48 + whole;
    } else if (whole < 100) {
      const t = (whole / 10) | 0;
      buf[pos++] = 48 + t;
      buf[pos++] = 48 + (whole - t * 10);
    } else if (whole < 1000) {
      const h = (whole / 100) | 0;
      const r = whole - h * 100;
      const t = (r / 10) | 0;
      buf[pos++] = 48 + h;
      buf[pos++] = 48 + t;
      buf[pos++] = 48 + (r - t * 10);
    } else if (whole < 10000) {
      const th = (whole / 1000) | 0;
      let r = whole - th * 1000;
      const h = (r / 100) | 0;
      r -= h * 100;
      const t = (r / 10) | 0;
      buf[pos++] = 48 + th;
      buf[pos++] = 48 + h;
      buf[pos++] = 48 + t;
      buf[pos++] = 48 + (r - t * 10);
    } else {
      const start = pos;
      while (whole > 0) {
        const next = (whole / 10) | 0;
        buf[pos++] = 48 + (whole - next * 10);
        whole = next;
      }
      for (let l = start, r = pos - 1; l < r; l++, r--) {
        const tmp = buf[l]!;
        buf[l] = buf[r]!;
        buf[r] = tmp;
      }
    }
    if (frac !== 0) {
      buf[pos++] = 46;
      const d1 = (frac / 10) | 0;
      const d2 = frac - d1 * 10;
      buf[pos++] = 48 + d1;
      if (d2 !== 0) buf[pos++] = 48 + d2;
    }
    return pos;
  }
  const s = String(rounded / 100);
  for (let i = 0; i < s.length; i++) buf[pos++] = s.charCodeAt(i);
  return pos;
}

/** Writes a number with at most 2 decimals, bit-identical to `String(Math.round(value * 100) / 100)`. */
function fmt(value: number): string {
  const rounded = Math.round(value * 100);
  if (rounded === 0) return "0";
  if (rounded > -2_000_000_000 && rounded < 2_000_000_000) {
    const neg = rounded < 0;
    const abs = neg ? -rounded : rounded;
    const frac = abs % 100;
    const whole = (abs - frac) / 100;
    if (frac === 0) return (neg ? "-" : "") + whole;
    if (frac % 10 === 0) return (neg ? "-" : "") + whole + "." + frac / 10;
    return (neg ? "-" : "") + whole + (frac < 10 ? ".0" : ".") + frac;
  }
  return String(rounded / 100);
}

const text = (x: number, y: number, anchor: string, size: number, ink: string, value: string): string =>
  `<text x="${fmt(x)}" y="${fmt(y)}" text-anchor="${anchor}" font-family="sans-serif" font-size="${size}" fill="${ink}">${escapeXml(value)}</text>`;

/** Precomputed inline projection parameters matching `fitMap` bit-for-bit, plus a reusable ASCII path buffer. */
interface FastProject {
  isMercator: boolean;
  cosLat: number;
  x0: number;
  y0: number;
  scale: number;
  left: number;
  top: number;
  buf: Buffer;
}

/** Projects a flat ring directly into `proj.buf` as ASCII path bytes, returning the new offset. */
function writeRingPath(proj: FastProject, pos: number, flat: number[], close: boolean, pixelsOut?: number[]): number {
  const len = flat.length;
  const need = pos + len * 36 + 8;
  if (need > proj.buf.length) {
    let nextLen = proj.buf.length * 2;
    while (nextLen < need) nextLen *= 2;
    const grown = Buffer.allocUnsafe(nextLen);
    if (pos > 0) proj.buf.copy(grown, 0, 0, pos);
    proj.buf = grown;
  }
  const buf = proj.buf;
  const { isMercator, cosLat, x0, y0, scale, left, top } = proj;
  const lon0 = flat[0]!;
  const lat0 = flat[1]!;
  const px0 = isMercator ? left + (lon0 - x0) * scale : left + (lon0 * cosLat - x0) * scale;
  const py0 = isMercator ? top + (y0 - mercatorY(lat0)) * scale : top + (y0 - lat0) * scale;
  if (pixelsOut !== undefined) {
    pixelsOut[0] = px0;
    pixelsOut[1] = py0;
  }
  buf[pos++] = 77; // 'M'
  pos = writeFmt(buf, pos, px0);
  buf[pos++] = 32; // ' '
  pos = writeFmt(buf, pos, py0);
  buf[pos++] = 76; // 'L'
  if (isMercator) {
    if (pixelsOut !== undefined) {
      for (let index = 2; index < len; index += 2) {
        if (index > 2) buf[pos++] = 32;
        const px = left + (flat[index]! - x0) * scale;
        const py = top + (y0 - mercatorY(flat[index + 1]!)) * scale;
        pixelsOut[index] = px;
        pixelsOut[index + 1] = py;
        pos = writeFmt(buf, pos, px);
        buf[pos++] = 32;
        pos = writeFmt(buf, pos, py);
      }
    } else {
      for (let index = 2; index < len; index += 2) {
        if (index > 2) buf[pos++] = 32;
        pos = writeFmt(buf, pos, left + (flat[index]! - x0) * scale);
        buf[pos++] = 32;
        pos = writeFmt(buf, pos, top + (y0 - mercatorY(flat[index + 1]!)) * scale);
      }
    }
  } else {
    if (pixelsOut !== undefined) {
      for (let index = 2; index < len; index += 2) {
        if (index > 2) buf[pos++] = 32;
        const px = left + (flat[index]! * cosLat - x0) * scale;
        const py = top + (y0 - flat[index + 1]!) * scale;
        pixelsOut[index] = px;
        pixelsOut[index + 1] = py;
        pos = writeFmt(buf, pos, px);
        buf[pos++] = 32;
        pos = writeFmt(buf, pos, py);
      }
    } else {
      for (let index = 2; index < len; index += 2) {
        if (index > 2) buf[pos++] = 32;
        pos = writeFmt(buf, pos, left + (flat[index]! * cosLat - x0) * scale);
        buf[pos++] = 32;
        pos = writeFmt(buf, pos, top + (y0 - flat[index + 1]!) * scale);
      }
    }
  }
  if (close) buf[pos++] = 90; // 'Z'
  return pos;
}

/** Draws the shapes of one feature into `shapes`, and its label into `labels`. */
function drawFeature(feature: GeoFeature, style: MapStyle, label: string | undefined, proj: FastProject, shapes: string[], labels: string[]): void {
  const line = `stroke="${style.stroke}" stroke-width="${style.strokeWidth}" stroke-opacity="${style.strokeOpacity}" stroke-linejoin="round"`;
  const featureShapes = feature.shapes;
  for (let index = 0; index < featureShapes.length; index++) {
    const shape = featureShapes[index]!;
    const wanted = index === 0 && label !== undefined;
    if (shape.kind === "point") {
      const ring = shape.rings[0]!;
      const lon = ring[0]!;
      const lat = ring[1]!;
      const x = proj.isMercator ? proj.left + (lon - proj.x0) * proj.scale : proj.left + (lon * proj.cosLat - proj.x0) * proj.scale;
      const y = proj.isMercator ? proj.top + (proj.y0 - mercatorY(lat)) * proj.scale : proj.top + (proj.y0 - lat) * proj.scale;
      shapes.push(`<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${POINT_RADIUS}" fill="${style.markerColor}" stroke="#fff" stroke-width="1"/>`);
      if (wanted) labels.push(text(x + POINT_LABEL_SHIFT, y + LABEL_BASELINE, "start", LABEL_SIZE, INK, label));
    } else if (shape.kind === "line") {
      const ring = shape.rings[0]!;
      const first = wanted ? new Array<number>(ring.length) : undefined;
      const end = writeRingPath(proj, 0, ring, false, first);
      const d = proj.buf.toString("latin1", 0, end);
      shapes.push(`<path d="${d}" fill="none" ${line} stroke-linecap="round"/>`);
      if (first !== undefined) {
        const [x, y] = lineMiddle(first);
        labels.push(text(x, y - LINE_LABEL_RISE, "middle", LABEL_SIZE, INK, label!));
      }
    } else {
      const rings = shape.rings;
      const firstRing = rings[0]!;
      const first = wanted ? new Array<number>(firstRing.length) : undefined;
      let end = writeRingPath(proj, 0, firstRing, true, first);
      for (let r = 1; r < rings.length; r++) end = writeRingPath(proj, end, rings[r]!, true);
      const d = proj.buf.toString("latin1", 0, end);
      shapes.push(`<path d="${d}" fill-rule="evenodd" fill="${style.fill}" fill-opacity="${style.fillOpacity}" ${line}/>`);
      if (first !== undefined) {
        const [x, y] = ringCentroid(first);
        labels.push(text(x, y + LABEL_BASELINE, "middle", LABEL_SIZE, INK, label!));
      }
    }
  }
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

    const isMercator = options.projection === "mercator";
    const cosLat = isMercator ? 1 : Math.cos(midLat * RAD);
    const proj: FastProject = {
      isMercator,
      cosLat,
      x0: isMercator ? shown.bounds.west : shown.bounds.west * cosLat,
      y0: isMercator ? mercatorY(shown.bounds.north) : shown.bounds.north,
      scale: fit.scale,
      left: fit.left,
      top: fit.top,
      buf: Buffer.allocUnsafe(4096),
    };
    const bad = new Map<string, number>();
    const texts: string[] = [];
    for (let i = 0; i < data.features.length; i++) {
      const feature = data.features[i]!;
      const style = featureStyle(feature.properties, bad);
      const label = feature.shapes.length > 0 ? labelText(feature.properties, options.label) : undefined;
      if (label !== undefined) labels.push(label);
      drawFeature(feature, style, label, proj, out, texts);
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

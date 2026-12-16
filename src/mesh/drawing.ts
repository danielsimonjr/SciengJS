/**
 * The third-angle drawing of a CAD model on one A4 landscape sheet, written as SVG in sheet millimetres. The
 * browser stage prints the SVG to pdf. The writer holds no state: the same views give the same SVG.
 */
import { assertFinite } from "./finite.ts";
import type { CadViews } from "./cad-build.ts";
import type { Hole } from "./holes.ts";
import { escapeXml } from "../svg/safe.ts";

/** The sheet in millimetres, and the parts of the sheet. The drawing area is the sheet inside the margins, above the title block. */
export const SHEET = { width: 297, height: 210, margin: 10, gap: 15, title: { width: 90, height: 24 } } as const;

/** The scales of the drawing, the largest first. A scale of 10 draws each millimetre as 10 millimetres on the sheet. */
export const SCALES = [10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01] as const;

/** The options of the drawing: the title that the title block shows, and the output format that an error message names. */
export interface DrawingOptions {
  title: string;
  /** The output format in the message of a number that is not finite. The default is pdf. */
  format?: "svg" | "pdf";
}

/** The area of the views on the sheet: the sheet inside the margins, above the title block. */
const DRAWING_AREA = {
  width: SHEET.width - 2 * SHEET.margin,
  height: SHEET.height - 2 * SHEET.margin - SHEET.title.height,
};

/** The offset of a dimension line from the view it measures, in millimetres. */
const DIMENSION_OFFSET = 6;

/**
 * The room of the dimensions in the drawing area, in millimetres. The width dimension is below the front view: the
 * offset, the number and its descent. The height dimension is right of the right view: the offset, the number and
 * half the width of a number of 8 characters. The depth dimension is right of the top view, above the right view.
 */
const DIMENSION_ROOM = { below: 12, right: 20 } as const;

/** The line width of the drawing, in millimetres, and the height of the dimension numbers. */
const STROKE = 0.35;
const TEXT_SIZE = 3.5;

/**
 * The largest scale at which the three views and their dimensions fit the drawing area. The width is the front and
 * the right view, the gap between them and the room of the height dimension. The height is the top and the front
 * view, the gap between them and the room of the width dimension. When no scale fits, the result is the smallest
 * scale with fits false.
 */
export function chooseScale(width: number, depth: number, height: number): { scale: number; fits: boolean } {
  for (const scale of SCALES) {
    const fitsWidth = (width + depth) * scale + SHEET.gap + DIMENSION_ROOM.right <= DRAWING_AREA.width;
    const fitsHeight = (height + depth) * scale + SHEET.gap + DIMENSION_ROOM.below <= DRAWING_AREA.height;
    if (fitsWidth && fitsHeight) return { scale, fits: true };
  }
  return { scale: SCALES[SCALES.length - 1], fits: false };
}

/** The placement of the views on the sheet. A point of a view maps to a sheet point by these origins and the scale. */
export interface DrawingLayout {
  scale: number;
  fits: boolean;
  /** The sheet x of the left edge of the front view, the top view and the bottom edge of the front view. */
  frontLeft: number;
  frontBottom: number;
  /** The sheet x of the left edge of the right view, and the sheet y of the bottom edge of the top view. */
  rightLeft: number;
  topBottom: number;
  min: number[];
  size: number[];
}

/**
 * Places the three views of the drawing: the front at the bottom left, the top above it and the right to its right.
 * The views and the room of the height dimension are centred across the drawing area. The room of the width
 * dimension is at the bottom of the drawing area.
 */
export function layoutViews(views: CadViews): DrawingLayout {
  const size = [views.max[0]! - views.min[0]!, views.max[1]! - views.min[1]!, views.max[2]! - views.min[2]!];
  const [width, depth, height] = size as [number, number, number];
  const { scale, fits } = chooseScale(width, depth, height);
  const frontLeft = SHEET.margin + (DRAWING_AREA.width - ((width + depth) * scale + SHEET.gap + DIMENSION_ROOM.right)) / 2;
  const frontBottom = SHEET.margin + DRAWING_AREA.height - DIMENSION_ROOM.below;
  const frontTop = frontBottom - height * scale;
  const frontRight = frontLeft + width * scale;
  return {
    scale,
    fits,
    frontLeft,
    frontBottom,
    rightLeft: frontRight + SHEET.gap,
    topBottom: frontTop - SHEET.gap,
    min: [views.min[0]!, views.min[1]!, views.min[2]!],
    size,
  };
}

/** The number of bytes that one point of a view can take at most: two signed coordinates of up to 11 characters, and the markup. */
const BYTES_PER_POINT = 32;

/** The number of bytes that one contour can take at most: the path tag and the indentation. */
const BYTES_PER_CONTOUR = 64;

/** The bytes of the fixed parts of the drawing: the root, the dimensions and the title block, with a title of 80 characters. */
const FIXED_BYTES = 4096;

/** The bytes of one hole callout at most: the leader, the text with a diameter and a depth of 11 characters each, and the markup. */
const BYTES_PER_HOLE = 400;

/** The bytes of the six groups of the edges, without their paths. */
const EDGE_GROUP_BYTES = 6 * 96;

/** The dash pattern and the stroke width in millimetres of a hidden edge. */
const HIDDEN_DASH = "1.5 0.75";
const HIDDEN_STROKE = 0.25;

/**
 * An upper bound of the bytes of the SVG drawing of the views, computed before the writer starts. The bound counts
 * each point and each contour at its largest, plus the fixed parts.
 */
export function drawingByteLength(views: CadViews): number {
  let points = 0;
  let contours = 0;
  for (const group of [views.top, views.front, views.right]) {
    for (const contour of group) {
      contours++;
      points += contour.length;
    }
  }
  for (const view of [views.edges.top, views.edges.front, views.edges.right]) {
    const segments = view.visible.length + view.hidden.length;
    contours += segments;
    points += 2 * segments;
  }
  return points * BYTES_PER_POINT + contours * BYTES_PER_CONTOUR + FIXED_BYTES + EDGE_GROUP_BYTES + views.holes.length * BYTES_PER_HOLE;
}

/** A number of the drawing in millimetres, with three decimals at most and no exponent. */
const coordinate = (value: number): string => value.toFixed(3);

/** The number of a dimension: the value in millimetres, with two decimals at most, as a plain number. */
const dimensionText = (value: number): string => String(Number(value.toFixed(2)));

/** The path of one closed contour: its points mapped to sheet millimetres by the map function. */
function contourPath(contour: number[][], map: (point: number[]) => [number, number]): string {
  const parts = contour.map((point, i) => {
    const [x, y] = map(point);
    return `${i === 0 ? "M" : "L"} ${coordinate(x)} ${coordinate(y)}`;
  });
  return `<path d="${parts.join(" ")} Z"/>`;
}

/** The SVG group of one view: each contour is one closed path. A hole is a path of its own. */
function viewGroup(id: string, contours: number[][][], map: (point: number[]) => [number, number]): string {
  const paths = contours.map((contour) => `  ${contourPath(contour, map)}`);
  return `<g id="${id}">\n${paths.join("\n")}\n</g>`;
}

/** The SVG group of the visible edges or the hidden edges of one view. Each segment is one open path. */
function edgeGroup(id: string, segments: number[][][], map: (point: number[]) => [number, number], hidden: boolean): string {
  const paths = segments.map((s) => {
    const [x1, y1] = map(s[0]!);
    const [x2, y2] = map(s[1]!);
    return `  <path d="M ${coordinate(x1)} ${coordinate(y1)} L ${coordinate(x2)} ${coordinate(y2)}"/>`;
  });
  const style = hidden ? ` stroke-dasharray="${HIDDEN_DASH}" stroke-width="${HIDDEN_STROKE}"` : "";
  return `<g id="${id}"${style}>\n${paths.join("\n")}\n</g>`;
}

/** A dimension line with its number. The line runs from the start point to the end point. The number has no stroke. */
function dimensionGroup(id: string, from: [number, number], to: [number, number], text: string, label: [number, number]): string {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const line = `<path d="M ${coordinate(x1)} ${coordinate(y1)} L ${coordinate(x2)} ${coordinate(y2)}"/>`;
  const number = `<text x="${coordinate(label[0])}" y="${coordinate(label[1])}" font-size="${TEXT_SIZE}" font-family="sans-serif" text-anchor="middle" fill="#000" stroke="none">${text}</text>`;
  return `<g id="${id}">\n  ${line}\n  ${number}\n</g>`;
}

/** The leader of a hole callout: its length along each sheet axis in millimetres, at 45 degrees up and to the right. */
const LEADER = 6;

/** The text of a hole callout: the diameter, then THRU for a through hole or the depth for a blind hole. A count above 1 comes first. */
function holeText(hole: Hole, count: number): string {
  const size = `Ø${dimensionText(hole.diameter)}`;
  const text = hole.through ? `${size} THRU` : `${size} x ${dimensionText(hole.depth)}`;
  return count > 1 ? `${count}X ${text}` : text;
}

/**
 * The callouts of the round holes. Each callout is in the view where its hole is a circle: the top view for a hole along
 * Z, the front view for a hole along Y and the right view for a hole along X. Holes with the same axis, diameter, depth
 * and through flag share the callout of the first of them, with their count. The leader starts on the circle.
 */
function holeCallouts(holes: Hole[], maps: Array<(p: number[]) => [number, number]>, scale: number): string {
  const groups = new Map<string, { hole: Hole; count: number }>();
  for (const hole of holes) {
    const key = `${hole.axis}|${hole.diameter}|${hole.through}|${hole.through ? 0 : hole.depth}`;
    const group = groups.get(key);
    if (group) group.count++;
    else groups.set(key, { hole, count: 1 });
  }
  if (groups.size === 0) return "";
  const entries = [...groups.values()].map(({ hole, count }) => {
    const [x, y] = maps[hole.axis]!(hole.centre);
    const reach = (hole.diameter / 2) * scale * Math.SQRT1_2;
    const [x1, y1] = [x + reach, y - reach];
    const [x2, y2] = [x1 + LEADER, y1 - LEADER];
    const line = `<path d="M ${coordinate(x1)} ${coordinate(y1)} L ${coordinate(x2)} ${coordinate(y2)}"/>`;
    const label = `<text x="${coordinate(x2 + 1)}" y="${coordinate(y2)}" font-size="${TEXT_SIZE}" font-family="sans-serif" fill="#000" stroke="none">${escapeXml(holeText(hole, count))}</text>`;
    return `  ${line}\n  ${label}`;
  });
  return `<g id="hole-callouts">\n${entries.join("\n")}\n</g>`;
}

/** The text of the scale: 5:1 for an enlargement, 1:2 for a reduction. */
function scaleText(scale: number): string {
  return scale >= 1 ? `scale ${scale}:1` : `scale 1:${Math.round(1 / scale)}`;
}

/** The height of the title text in millimetres, and the inset of the text in the title block. */
const TITLE_SIZE = 4.5;
const TITLE_INSET = 3;

/**
 * The advance of a glyph of the sans-serif font as a fraction of the text height. The value is larger than the
 * advance of most glyphs, so the estimated width of a text is not smaller than its true width.
 */
const GLYPH_ADVANCE = 0.75;

/**
 * The text height of the title. A title that fits the title block at 4.5 mm keeps 4.5 mm. A longer title gets the
 * height at which its estimated width is the width of the block: 1.4 mm for the longest title of 80 characters.
 */
export function titleSize(title: string): number {
  const room = SHEET.title.width - 2 * TITLE_INSET;
  const width = Array.from(title).length * GLYPH_ADVANCE * TITLE_SIZE;
  if (width <= room) return TITLE_SIZE;
  return (TITLE_SIZE * room) / width;
}

/**
 * The title block at the bottom right: the title, the scale, the unit and the projection. A title with a height
 * below 4.5 mm also gets a text length of the width of the block, so the browser fits its glyphs into the block.
 */
function titleBlock(title: string, scale: number): string {
  const left = SHEET.width - SHEET.margin - SHEET.title.width;
  const top = SHEET.height - SHEET.margin - SHEET.title.height;
  const room = SHEET.title.width - 2 * TITLE_INSET;
  const lines = [title, scaleText(scale), "units mm", "third angle"];
  const texts = lines.map((line, i) => {
    const size = i === 0 ? titleSize(line) : TEXT_SIZE;
    const fit = i === 0 && size < TITLE_SIZE ? ` textLength="${room}" lengthAdjust="spacingAndGlyphs"` : "";
    return `  <text x="${coordinate(left + TITLE_INSET)}" y="${coordinate(top + 7 + i * 5.5)}" font-size="${Number(size.toFixed(3))}"${fit} font-family="sans-serif" fill="#000" stroke="none">${escapeXml(line)}</text>`;
  });
  const frame = `<rect x="${coordinate(left)}" y="${coordinate(top)}" width="${SHEET.title.width}" height="${SHEET.title.height}"/>`;
  return `<g id="title-block">\n  ${frame}\n${texts.join("\n")}\n</g>`;
}

/** Rejects a number of the views that is not finite with E_INPUT. The message names the output format and the position. */
function assertViewsFinite(views: CadViews, format: string): void {
  assertFinite(format, "the bounding box minimum", views.min);
  assertFinite(format, "the bounding box maximum", views.max);
  for (const [view, contours] of [["top", views.top], ["front", views.front], ["right", views.right]] as const) {
    contours.forEach((contour, c) => contour.forEach((point, p) => assertFinite(format, `${view} contour ${c} point ${p}`, point)));
  }
  for (const [view, edges] of [["top", views.edges.top], ["front", views.edges.front], ["right", views.edges.right]] as const) {
    for (const [kind, segments] of [["visible", edges.visible], ["hidden", edges.hidden]] as const) {
      segments.forEach((segment, s) => segment.forEach((point, p) => assertFinite(format, `${view} ${kind} edge ${s} point ${p}`, point)));
    }
  }
  views.holes.forEach((hole, h) => assertFinite(format, `hole ${h}`, [...hole.centre, hole.diameter, hole.depth]));
}

/**
 * Writes the drawing of the three views as one SVG document in sheet millimetres. The front view is drawn with Z up
 * and X to the right. The top view is above the front view, and the right view is to the right of the front view.
 * The Y axis of the model goes up in the top view and to the right in the right view, so no coordinate is swapped.
 */
export function writeCadDrawingSvg(views: CadViews, options: DrawingOptions): string {
  assertViewsFinite(views, options.format ?? "pdf");
  const layout = layoutViews(views);
  const { scale, frontLeft, frontBottom, rightLeft, topBottom, min, size } = layout;
  const [width, depth, height] = size as [number, number, number];
  const frontRight = frontLeft + width * scale;
  const frontTop = frontBottom - height * scale;
  const rightRight = rightLeft + depth * scale;

  // Front view: (x, z) with Z up. The sheet y falls as the model z rises.
  const front = (p: number[]): [number, number] => [frontLeft + (p[0]! - min[0]!) * scale, frontBottom - (p[1]! - min[2]!) * scale];
  // Top view: (x, y) with Y up. The sheet y falls as the model y rises.
  const top = (p: number[]): [number, number] => [frontLeft + (p[0]! - min[0]!) * scale, topBottom - (p[1]! - min[1]!) * scale];
  // Right view: (y, z) with Y to the right and Z up.
  const right = (p: number[]): [number, number] => [rightLeft + (p[0]! - min[1]!) * scale, frontBottom - (p[1]! - min[2]!) * scale];

  const dimWidth = dimensionGroup(
    "dim-width",
    [frontLeft, frontBottom + DIMENSION_OFFSET],
    [frontRight, frontBottom + DIMENSION_OFFSET],
    dimensionText(width),
    [(frontLeft + frontRight) / 2, frontBottom + DIMENSION_OFFSET + 4],
  );
  const topTop = topBottom - depth * scale;
  const dimDepth = dimensionGroup(
    "dim-depth",
    [frontRight + DIMENSION_OFFSET, topBottom],
    [frontRight + DIMENSION_OFFSET, topTop],
    dimensionText(depth),
    [frontRight + DIMENSION_OFFSET + 3, (topBottom + topTop) / 2],
  );
  const dimHeight = dimensionGroup(
    "dim-height",
    [rightRight + DIMENSION_OFFSET, frontBottom],
    [rightRight + DIMENSION_OFFSET, frontTop],
    dimensionText(height),
    [rightRight + DIMENSION_OFFSET + 3, (frontBottom + frontTop) / 2],
  );

  const body = [
    viewGroup("view-top", views.top, top),
    viewGroup("view-front", views.front, front),
    viewGroup("view-right", views.right, right),
    edgeGroup("view-top-edges", views.edges.top.visible, top, false),
    edgeGroup("view-top-hidden", views.edges.top.hidden, top, true),
    edgeGroup("view-front-edges", views.edges.front.visible, front, false),
    edgeGroup("view-front-hidden", views.edges.front.hidden, front, true),
    edgeGroup("view-right-edges", views.edges.right.visible, right, false),
    edgeGroup("view-right-hidden", views.edges.right.hidden, right, true),
    dimWidth,
    dimDepth,
    dimHeight,
    titleBlock(options.title, scale),
    // The hole of axis 0 shows in the right view, of axis 1 in the front view and of axis 2 in the top view.
    holeCallouts(views.holes, [right, front, top], scale),
  ].filter((part) => part !== "").join("\n");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET.width}mm" height="${SHEET.height}mm" viewBox="0 0 ${SHEET.width} ${SHEET.height}">`,
    `<g fill="none" stroke="#000" stroke-width="${STROKE}">`,
    body,
    "</g>",
    "</svg>",
    "",
  ].join("\n");
}

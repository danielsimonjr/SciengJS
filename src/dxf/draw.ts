/**
 * The page and the SVG writer of the DXF stage. The writer puts each coordinate on the page itself, so the stroke
 * width does not change with the scale of the drawing. Each text goes through `escapeXml`.
 */
import { RenderError } from "../errors.ts";
import { escapeXml } from "../svg/safe.ts";
import type { DxfShape } from "./expand.ts";
import { cubicRange } from "./geometry.ts";

/** The space around the drawing, in CSS pixels. */
export const DXF_MARGIN = 16;
/** The width of the page when the request gives none. */
export const DXF_DEFAULT_WIDTH = 800;
/** The least width and the least height of the page. */
export const DXF_MIN_SIDE = 64;
/** The greatest width and the greatest height of the page. */
export const DXF_MAX_SIDE = 8192;
/** The width of one character of a text, as a factor of its height. The box of a text is an estimate. */
const CHAR_WIDTH = 0.6;

/** A box in the coordinates of the drawing. */
export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** The size of the page that a request gives. */
export interface DxfPage {
  width?: number;
  height?: number;
}

/** The SVG text and the size of the page in CSS pixels. */
export interface DxfSvgDrawing {
  svg: string;
  width: number;
  height: number;
}

/** The box of the shapes: each end, each turning point of a cubic curve, and the estimate of each text. No shape gives undefined. */
export function shapesBox(shapes: readonly DxfShape[]): Box | undefined {
  if (shapes.length === 0) return undefined;
  const box: Box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const add = (x: number, y: number): void => {
    box.minX = Math.min(box.minX, x);
    box.maxX = Math.max(box.maxX, x);
    box.minY = Math.min(box.minY, y);
    box.maxY = Math.max(box.maxY, y);
  };
  for (const shape of shapes) {
    if (shape.kind === "text") {
      const along = CHAR_WIDTH * shape.height * shape.text.length;
      const cos = Math.cos(shape.angle);
      const sin = Math.sin(shape.angle);
      add(shape.x, shape.y);
      add(shape.x + cos * along, shape.y + sin * along);
      add(shape.x - sin * shape.height, shape.y + cos * shape.height);
      add(shape.x + cos * along - sin * shape.height, shape.y + sin * along + cos * shape.height);
      continue;
    }
    let [x, y] = shape.start;
    add(x, y);
    for (const curve of shape.curves) {
      if (curve.length === 6) {
        const [x1, y1, x2, y2, x3, y3] = curve as [number, number, number, number, number, number];
        const xs = cubicRange(x, x1, x2, x3);
        const ys = cubicRange(y, y1, y2, y3);
        add(xs[0], ys[0]);
        add(xs[1], ys[1]);
      }
      x = curve[curve.length - 2] as number;
      y = curve[curve.length - 1] as number;
      add(x, y);
    }
  }
  return box;
}

/** The box of the shapes, as `shapesBox` gives it. A box with a side that is not a finite number rejects with E_INPUT. */
export function finiteBox(shapes: readonly DxfShape[]): Box | undefined {
  const box = shapesBox(shapes);
  if (box !== undefined && !(Number.isFinite(box.maxX - box.minX) && Number.isFinite(box.maxY - box.minY))) {
    throw new RenderError("E_INPUT", "a coordinate of the drawing is not a finite number; the scale of an insert is too large");
  }
  return box;
}

/** A number of the SVG text, with two decimals at most. */
const fmt = (value: number): string => String(Math.round(value * 100) / 100);

/**
 * Draws the shapes on a page. The drawing has the largest scale that fits inside the margins, and the Y axis is
 * flipped. Without `height`, the height follows the shape of the drawing. No shape, and a coordinate that is not
 * finite, reject with E_INPUT.
 */
export function drawDxf(shapes: readonly DxfShape[], page: DxfPage): DxfSvgDrawing {
  const box = finiteBox(shapes);
  if (box === undefined) throw new RenderError("E_INPUT", "the drawing has no entity to draw");
  const wide = box.maxX - box.minX;
  const high = box.maxY - box.minY;
  const width = page.width ?? DXF_DEFAULT_WIDTH;
  const innerWidth = width - 2 * DXF_MARGIN;
  let height = page.height;
  if (height === undefined) {
    height = wide > 0 ? Math.min(DXF_MAX_SIDE, Math.max(DXF_MIN_SIDE, Math.ceil((high / wide) * innerWidth) + 2 * DXF_MARGIN)) : width;
  }
  const innerHeight = height - 2 * DXF_MARGIN;
  let scale = Math.min(wide > 0 ? innerWidth / wide : Infinity, high > 0 ? innerHeight / high : Infinity);
  if (!Number.isFinite(scale)) scale = 1;
  const left = (width - wide * scale) / 2;
  const top = (height - high * scale) / 2;
  const at = (x: number, y: number): string => `${fmt(left + (x - box.minX) * scale)} ${fmt(top + (box.maxY - y) * scale)}`;

  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`);
  out.push(`<rect width="${width}" height="${height}" fill="#fff"/>`);
  let d = "";
  let stroke = "";
  const flush = (): void => {
    if (d !== "") out.push(`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>`);
    d = "";
  };
  for (const shape of shapes) {
    if (shape.kind === "text") {
      flush();
      const point = at(shape.x, shape.y);
      const turn = shape.angle === 0 ? "" : ` transform="rotate(${fmt((-shape.angle * 180) / Math.PI)} ${point})"`;
      const [x, y] = point.split(" ");
      out.push(`<text x="${x}" y="${y}" font-family="sans-serif" font-size="${fmt(shape.height * scale)}" fill="${shape.colour}"${turn}>${escapeXml(shape.text)}</text>`);
      continue;
    }
    if (shape.colour !== stroke) flush();
    stroke = shape.colour;
    d += `M${at(...shape.start)}`;
    for (const curve of shape.curves) {
      if (curve.length === 6) d += `C${at(curve[0] as number, curve[1] as number)} ${at(curve[2] as number, curve[3] as number)} ${at(curve[4] as number, curve[5] as number)}`;
      else d += `L${at(curve[0] as number, curve[1] as number)}`;
    }
    if (shape.closed) d += "Z";
  }
  flush();
  out.push("</svg>");
  return { svg: out.join("\n") + "\n", width, height };
}

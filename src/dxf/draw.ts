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
  const len = shapes.length;
  if (len === 0) return undefined;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < len; i += 1) {
    const shape = shapes[i]!;
    if (shape.kind === "text") {
      const along = CHAR_WIDTH * shape.height * shape.text.length;
      const cos = Math.cos(shape.angle);
      const sin = Math.sin(shape.angle);
      const x0 = shape.x;
      const y0 = shape.y;
      const dx1 = cos * along;
      const dy1 = sin * along;
      const dx2 = -sin * shape.height;
      const dy2 = cos * shape.height;
      const x1 = x0 + dx1;
      const y1 = y0 + dy1;
      const x2 = x0 + dx2;
      const y2 = y0 + dy2;
      const x3 = x1 + dx2;
      const y3 = y1 + dy2;
      minX = Math.min(minX, x0, x1, x2, x3);
      maxX = Math.max(maxX, x0, x1, x2, x3);
      minY = Math.min(minY, y0, y1, y2, y3);
      maxY = Math.max(maxY, y0, y1, y2, y3);
      continue;
    }
    let x = shape.start[0];
    let y = shape.start[1];
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    const curves = shape.curves;
    for (let c = 0; c < curves.length; c += 1) {
      const curve = curves[c]!;
      if (curve.length === 6) {
        const xs = cubicRange(x, curve[0]!, curve[2]!, curve[4]!);
        const ys = cubicRange(y, curve[1]!, curve[3]!, curve[5]!);
        minX = Math.min(minX, xs[0]);
        maxX = Math.max(maxX, xs[1]);
        minY = Math.min(minY, ys[0]);
        maxY = Math.max(maxY, ys[1]);
        x = curve[4]!;
        y = curve[5]!;
      } else {
        x = curve[0]!;
        y = curve[1]!;
      }
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  return { minX, minY, maxX, maxY };
}

/** The box of the shapes, as `shapesBox` gives it. A box with a side that is not a finite number rejects with E_INPUT. */
export function finiteBox(shapes: readonly DxfShape[]): Box | undefined {
  const box = shapesBox(shapes);
  if (box !== undefined && !(Number.isFinite(box.maxX - box.minX) && Number.isFinite(box.maxY - box.minY))) {
    throw new RenderError("E_INPUT", "a coordinate of the drawing is not a finite number; the scale of an insert is too large");
  }
  return box;
}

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

/** A number of the SVG text, with two decimals at most, bit-identical to `String(Math.round(value * 100) / 100)`. */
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

/**
 * Draws the shapes on a page. The drawing has the largest scale that fits inside the margins, and the Y axis is
 * flipped. Without `height`, the height follows the shape of the drawing. No shape, and a coordinate that is not
 * finite, reject with E_INPUT.
 */
export function drawDxf(shapes: readonly DxfShape[], page: DxfPage): DxfSvgDrawing {
  const box = finiteBox(shapes);
  if (box === undefined) throw new RenderError("E_INPUT", "the drawing has no entity to draw");
  const minX = box.minX;
  const maxY = box.maxY;
  const wide = box.maxX - minX;
  const high = maxY - box.minY;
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

  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`);
  out.push(`<rect width="${width}" height="${height}" fill="#fff"/>`);
  let dBuf = Buffer.allocUnsafe(Math.min(262144, Math.max(4096, shapes.length * 40)));
  let dPos = 0;
  const ensure = (extra: number): void => {
    if (dPos + extra <= dBuf.length) return;
    let nextLen = dBuf.length * 2;
    while (nextLen < dPos + extra) nextLen *= 2;
    const grown = Buffer.allocUnsafe(nextLen);
    dBuf.copy(grown, 0, 0, dPos);
    dBuf = grown;
  };
  let stroke = "";
  const flush = (): void => {
    if (dPos > 0) {
      out.push(`<path d="${dBuf.toString("latin1", 0, dPos)}" fill="none" stroke="${stroke}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>`);
      dPos = 0;
    }
  };
  for (let i = 0; i < shapes.length; i += 1) {
    const shape = shapes[i]!;
    if (shape.kind === "text") {
      flush();
      const sx = fmt(left + (shape.x - minX) * scale);
      const sy = fmt(top + (maxY - shape.y) * scale);
      const turn = shape.angle === 0 ? "" : ` transform="rotate(${fmt((-shape.angle * 180) / Math.PI)} ${sx} ${sy})"`;
      out.push(`<text x="${sx}" y="${sy}" font-family="sans-serif" font-size="${fmt(shape.height * scale)}" fill="${shape.colour}"${turn}>${escapeXml(shape.text)}</text>`);
      continue;
    }
    if (shape.colour !== stroke) flush();
    stroke = shape.colour;
    const curves = shape.curves;
    const clen = curves.length;
    ensure(80 + clen * 200);
    dBuf[dPos++] = 77; // 'M'
    dPos = writeFmt(dBuf, dPos, left + (shape.start[0] - minX) * scale);
    dBuf[dPos++] = 32; // ' '
    dPos = writeFmt(dBuf, dPos, top + (maxY - shape.start[1]) * scale);
    for (let c = 0; c < clen; c += 1) {
      const curve = curves[c]!;
      if (curve.length === 6) {
        dBuf[dPos++] = 67; // 'C'
        dPos = writeFmt(dBuf, dPos, left + (curve[0]! - minX) * scale);
        dBuf[dPos++] = 32;
        dPos = writeFmt(dBuf, dPos, top + (maxY - curve[1]!) * scale);
        dBuf[dPos++] = 32;
        dPos = writeFmt(dBuf, dPos, left + (curve[2]! - minX) * scale);
        dBuf[dPos++] = 32;
        dPos = writeFmt(dBuf, dPos, top + (maxY - curve[3]!) * scale);
        dBuf[dPos++] = 32;
        dPos = writeFmt(dBuf, dPos, left + (curve[4]! - minX) * scale);
        dBuf[dPos++] = 32;
        dPos = writeFmt(dBuf, dPos, top + (maxY - curve[5]!) * scale);
      } else {
        dBuf[dPos++] = 76; // 'L'
        dPos = writeFmt(dBuf, dPos, left + (curve[0]! - minX) * scale);
        dBuf[dPos++] = 32;
        dPos = writeFmt(dBuf, dPos, top + (maxY - curve[1]!) * scale);
      }
    }
    if (shape.closed) dBuf[dPos++] = 90; // 'Z'
  }
  flush();
  out.push("</svg>");
  return { svg: out.join("\n") + "\n", width, height };
}

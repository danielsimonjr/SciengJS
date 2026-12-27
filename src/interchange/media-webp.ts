import { limitError, RenderError } from "../errors.ts";
import { MAX_IMAGE_PIXELS, MAX_IMAGE_SIDE, type PixelSize } from "../ipynb/image.ts";

function invalid(): never {
  throw new RenderError("E_INPUT", "invalid or incomplete WebP image header");
}

function checked(width: number, height: number): PixelSize {
  if (width === 0 || height === 0) invalid();
  if (width > MAX_IMAGE_SIDE || height > MAX_IMAGE_SIDE) throw limitError("maxImageSide", `a WebP side exceeds ${MAX_IMAGE_SIDE} pixels`);
  if (width * height > MAX_IMAGE_PIXELS) throw limitError("maxImagePixels", `the WebP exceeds ${MAX_IMAGE_PIXELS} pixels`);
  return { width, height };
}

/**
 * Bound the dimensions before Chromium decodes a still WebP. Skip padded metadata chunks. An extended
 * canvas must match the one coded frame. For VP8 the top two bits of each coordinate are scale flags.
 */
export function webpSize(bytes: Uint8Array): PixelSize {
  const data = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (data.length < 12 || data.toString("latin1", 0, 4) !== "RIFF" || data.toString("latin1", 8, 12) !== "WEBP") invalid();
  if (data.readUInt32LE(4) !== data.length - 8) invalid();
  let canvas: PixelSize | undefined;
  let frame: PixelSize | undefined;
  let at = 12;
  while (at < data.length) {
    if (at + 8 > data.length) invalid();
    const tag = data.toString("latin1", at, at + 4);
    const length = data.readUInt32LE(at + 4);
    const start = at + 8;
    at = start + length + length % 2;
    if (at > data.length) invalid();
    if (tag === "ANIM" || tag === "ANMF" || (tag === "VP8X" && (data[start] & 2) !== 0)) {
      throw new RenderError("E_UNSUPPORTED", "a still WebP is required for image conversion");
    }
    if (tag === "VP8X") {
      if (start !== 20 || length !== 10) invalid();
      canvas = checked(data.readUIntLE(start + 4, 3) + 1, data.readUIntLE(start + 7, 3) + 1);
    } else if (tag === "VP8 ") {
      if (frame || length < 10 || data.readUIntBE(start + 3, 3) !== 0x9d012a) invalid();
      frame = checked(data.readUInt16LE(start + 6) & 0x3fff, data.readUInt16LE(start + 8) & 0x3fff);
    } else if (tag === "VP8L") {
      if (frame || length < 5 || data[start] !== 0x2f) invalid();
      const bits = data.readUInt32LE(start + 1);
      frame = checked((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
    }
  }
  if (!frame || (canvas && (canvas.width !== frame.width || canvas.height !== frame.height))) invalid();
  return frame;
}

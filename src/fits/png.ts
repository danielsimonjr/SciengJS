import { deflateSync } from "node:zlib";
import { RenderError } from "../errors.ts";

/** The eight bytes at the start of each PNG file. */
const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** The bytes of a chunk around its data: the length, the type and the CRC-32. */
const CHUNK_OVERHEAD = 12;
/** The bytes of the data of the IHDR chunk. */
const IHDR_BYTES = 13;

/** The table of the CRC-32 of PNG: the polynomial 0xEDB88320, one entry for each byte value. */
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}

/** The CRC-32 of the bytes, as PNG and zlib define it. The result is an unsigned integer of 32 bits. */
export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.byteLength; i++) crc = CRC_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Writes one chunk at the offset: the length of the data, the type, the data and the CRC-32 of the type and the data. It returns the offset after the chunk. */
function writeChunk(out: Uint8Array, offset: number, type: string, data: Uint8Array): number {
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  view.setUint32(offset, data.byteLength);
  for (let i = 0; i < 4; i++) out[offset + 4 + i] = type.charCodeAt(i);
  out.set(data, offset + 8);
  const end = offset + 8 + data.byteLength;
  view.setUint32(end, crc32(out.subarray(offset + 4, end)));
  return end + 4;
}

/**
 * Writes a grey image of 8 bits as a PNG file. The pixels are one byte each, the top row first. The file has the
 * signature and the chunks IHDR, IDAT and IEND. The image has the colour type 0 and no interlace, and each row has
 * the filter type 0. The IDAT data is the zlib stream of `deflateSync`. A size that is not a positive integer, and a
 * pixel count that is not the width times the height, reject with E_INTERNAL.
 */
export function writeGreyPng(width: number, height: number, pixels: Uint8Array): Uint8Array {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || pixels.byteLength !== width * height) {
    throw new RenderError("E_INTERNAL", `the PNG writer got ${pixels.byteLength} pixels for an image of ${width} by ${height}`);
  }
  const rows = new Uint8Array(height * (width + 1));
  for (let y = 0; y < height; y++) rows.set(pixels.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  return encodeRows(width, height, rows, 0);
}

/** Writes an RGB PNG. The input is three bytes per pixel in row order with the first row at the top. */
export function writeRgbPng(width: number, height: number, pixels: Uint8Array): Uint8Array {
  const stride = width * 3;
  if (pixels.length !== stride * height) throw new RenderError("E_INTERNAL", "the RGB pixel count does not match the image size");
  const rows = new Uint8Array(height * (stride + 1));
  for (let y = 0; y < height; y++) rows.set(pixels.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  return encodeRows(width, height, rows, 2);
}

/** Encodes the rows with a filter byte before each row. Colour type 0 is grey and 2 is RGB. */
function encodeRows(width: number, height: number, rows: Uint8Array, colour: 0 | 2): Uint8Array {
  const data = deflateSync(rows);
  const header = new Uint8Array(IHDR_BYTES);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header[8] = 8;
  header[9] = colour;
  const out = new Uint8Array(SIGNATURE.length + IHDR_BYTES + data.byteLength + 3 * CHUNK_OVERHEAD);
  out.set(SIGNATURE);
  let at = writeChunk(out, SIGNATURE.length, "IHDR", header);
  at = writeChunk(out, at, "IDAT", data);
  writeChunk(out, at, "IEND", new Uint8Array(0));
  return out;
}

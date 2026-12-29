import { deflateSync } from "node:zlib";
import { RenderError } from "../errors.ts";
import { crc32 as computeCrc32 } from "../mesh/zip.ts";

/** The eight bytes at the start of each PNG file. */
const SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** The fixed twelve bytes of the IEND chunk. */
const IEND_CHUNK = new Uint8Array([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
/** The bytes of a chunk around its data: the length, the type and the CRC-32. */
const CHUNK_OVERHEAD = 12;
/** The bytes of the data of the IHDR chunk. */
const IHDR_BYTES = 13;

/** The CRC-32 of the bytes, as PNG and zlib define it. The result is an unsigned integer of 32 bits. */
export function crc32(bytes: Uint8Array): number {
  return computeCrc32(bytes);
}

/** Writes an unsigned 32-bit big-endian integer into `out` at `offset`. */
function writeUint32BE(out: Uint8Array, offset: number, value: number): void {
  out[offset] = (value >>> 24) & 0xff;
  out[offset + 1] = (value >>> 16) & 0xff;
  out[offset + 2] = (value >>> 8) & 0xff;
  out[offset + 3] = value & 0xff;
}

/** Writes one chunk at the offset: the length of the data, the type, the data and the CRC-32 of the type and the data. It returns the offset after the chunk. */
function writeChunk(out: Uint8Array, offset: number, type: string, data: Uint8Array): number {
  writeUint32BE(out, offset, data.byteLength);
  for (let i = 0; i < 4; i++) out[offset + 4 + i] = type.charCodeAt(i);
  out.set(data, offset + 8);
  const end = offset + 8 + data.byteLength;
  writeUint32BE(out, end, computeCrc32(out.subarray(offset + 4, end)));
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
  const src = Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength);
  const rowStride = width + 1;
  for (let y = 0, srcAt = 0, dstAt = 1; y < height; y++, srcAt += width, dstAt += rowStride) {
    src.copy(rows, dstAt, srcAt, srcAt + width);
  }
  return pngRows(width, height, rows, 0);
}

/** Writes RGB rows, with eight bits per sample. The output contains no metadata chunks. */
export function writeRgbPng(width: number, height: number, pixels: Uint8Array): Uint8Array {
  const stride = width * 3;
  if (pixels.length !== stride * height) throw new RenderError("E_INTERNAL", "wrong RGB image size");
  const rows = new Uint8Array(height * (stride + 1));
  const src = Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength);
  const rowStride = stride + 1;
  for (let y = 0, srcAt = 0, dstAt = 1; y < height; y++, srcAt += stride, dstAt += rowStride) {
    src.copy(rows, dstAt, srcAt, srcAt + stride);
  }
  return pngRows(width, height, rows, 2);
}

/** Encode filtered rows with their leading PNG filter bytes. Colour type 0 is grey and 2 is RGB. */
export function pngRows(width: number, height: number, rows: Uint8Array, colorType: 0 | 2): Uint8Array {
  const data = deflateSync(rows);
  const header = new Uint8Array(IHDR_BYTES);
  writeUint32BE(header, 0, width);
  writeUint32BE(header, 4, height);
  header[8] = 8;
  header[9] = colorType;
  const out = new Uint8Array(SIGNATURE.length + IHDR_BYTES + data.byteLength + 3 * CHUNK_OVERHEAD);
  out.set(SIGNATURE);
  let at = writeChunk(out, SIGNATURE.length, "IHDR", header);
  at = writeChunk(out, at, "IDAT", data);
  out.set(IEND_CHUNK, at);
  return out;
}

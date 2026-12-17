/**
 * A reader of a grey PNG for the tests. It is a second reader of the bytes that the PNG writer of the FITS stage
 * writes: it checks the signature, the CRC-32 of each chunk with `crc32` of `node:zlib`, the fields of IHDR and the
 * filter byte of each row, and it inflates the image data with `inflateSync`. Test support only.
 */
import { crc32, inflateSync } from "node:zlib";

/** A decoded grey image: one byte for each pixel, the top row first. */
export interface GreyPng {
  width: number;
  height: number;
  pixels: Uint8Array;
  /** The type of each chunk, in the order of the file. */
  chunks: string[];
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Decodes a PNG of colour type 0 with 8 bits for each pixel. Each fault throws an Error. */
export function decodeGreyPng(bytes: Uint8Array): GreyPng {
  SIGNATURE.forEach((byte, i) => {
    if (bytes[i] !== byte) throw new Error(`byte ${i} of the signature is ${bytes[i]}`);
  });
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks: string[] = [];
  const idat: Uint8Array[] = [];
  let width = 0;
  let height = 0;
  let at = 8;
  while (at < bytes.byteLength) {
    const length = view.getUint32(at);
    const body = bytes.subarray(at + 4, at + 8 + length);
    const type = String.fromCharCode(...body.subarray(0, 4));
    if (crc32(body) !== view.getUint32(at + 8 + length)) throw new Error(`the CRC of the chunk ${type} differs`);
    const data = body.subarray(4);
    if (type === "IHDR") {
      if (length !== 13) throw new Error(`IHDR has ${length} bytes`);
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
      const rest = [...data.subarray(8)].join(",");
      if (rest !== "8,0,0,0,0") throw new Error(`IHDR has depth, colour type, compression, filter and interlace ${rest}`);
    } else if (type === "IDAT") idat.push(data);
    chunks.push(type);
    at += 12 + length;
  }
  if (at !== bytes.byteLength) throw new Error("the last chunk is cut");
  const raw = inflateSync(Buffer.concat(idat));
  if (raw.byteLength !== height * (width + 1)) throw new Error(`the image data has ${raw.byteLength} bytes`);
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    if (raw[y * (width + 1)] !== 0) throw new Error(`row ${y} has the filter ${raw[y * (width + 1)]}`);
    pixels.set(raw.subarray(y * (width + 1) + 1, (y + 1) * (width + 1)), y * width);
  }
  return { width, height, pixels, chunks };
}

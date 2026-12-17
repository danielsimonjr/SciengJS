// Small images for the notebook tests. Each one is made here from its bytes: the tests download nothing.
import { crc32, deflateSync } from "node:zlib";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function u32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

/** One PNG chunk: the length, the type, the data and the CRC of the type and the data. */
function chunk(type: string, data: readonly number[]): number[] {
  const body = [...Buffer.from(type, "latin1"), ...data];
  return [...u32(data.length), ...body, ...u32(crc32(Uint8Array.from(body)))];
}

/** The 13 bytes of an IHDR chunk: 8 bits for each sample, RGB, no interlace. */
function ihdr(width: number, height: number): number[] {
  return [...u32(width), ...u32(height), 8, 2, 0, 0, 0];
}

/** The signature and the IHDR chunk of a PNG with this size. The file has no pixel data. */
export function pngHeader(width: number, height: number): Uint8Array {
  return Uint8Array.from([...PNG_SIGNATURE, ...chunk("IHDR", ihdr(width, height))]);
}

/** A complete PNG of one colour, that a browser decodes. The default is 1 by 1 pixel, red. */
export function tinyPng(width = 1, height = 1, rgb: readonly [number, number, number] = [255, 0, 0]): Uint8Array {
  const row = [0, ...new Array<readonly number[]>(width).fill(rgb).flat()];
  const raw = Uint8Array.from(new Array<number[]>(height).fill(row).flat());
  return Uint8Array.from([...PNG_SIGNATURE, ...chunk("IHDR", ihdr(width, height)), ...chunk("IDAT", [...deflateSync(raw)]), ...chunk("IEND", [])]);
}

/**
 * The start of a JPEG up to its frame header: SOI, a JFIF segment, the bytes of `before`, then a frame header with the
 * marker `marker` and the segment length `frameLength`. The file has no image data. The JFIF segment ends at offset 20.
 */
export function jpegHeader(width: number, height: number, extra: { marker?: number; before?: readonly number[]; frameLength?: number } = {}): Uint8Array {
  const jfif = [0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00];
  const length = extra.frameLength ?? 17;
  const frame = [0xff, extra.marker ?? 0xc0, length >> 8, length & 0xff, 8, height >> 8, height & 0xff, width >> 8, width & 0xff, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  const end = [0xff, 0xda, 0x00, 0x02, 0xff, 0xd9];
  return Uint8Array.from([0xff, 0xd8, ...jfif, ...(extra.before ?? []), ...frame.slice(0, length + 2), ...end]);
}

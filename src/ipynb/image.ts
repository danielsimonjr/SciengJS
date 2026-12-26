import { RenderError } from "../errors.ts";
import { count } from "../scan-work.ts";

/** The largest image of a notebook, in decoded bytes (4 MiB). */
export const MAX_IMAGE_BYTES = 4194304;

/** The longest side of an image of a notebook, in pixels. */
export const MAX_IMAGE_SIDE = 8192;

/** The most pixels of an image of a notebook (4096 by 4096). */
export const MAX_IMAGE_PIXELS = 16777216;

/** The MIME types of the images that a page of a notebook can hold as a `data:` address. */
export type ImageMime = "image/png" | "image/jpeg";

/** The pixel size that the header of an image gives. */
export interface PixelSize {
  width: number;
  height: number;
}

/** An image that passed each check. `base64` has no line break. `bytes` is the decoded size. */
export interface CheckedImage extends PixelSize {
  mime: ImageMime;
  base64: string;
  bytes: number;
}

/** A base64 text that passed the strict check, with its bytes. */
export interface DecodedBase64 {
  base64: string;
  bytes: Uint8Array;
}

const fault = (message: string): RenderError => new RenderError("E_INPUT", message);

/** The 6 bits of a base64 character, or -1 for a character outside the alphabet. */
function sextet(code: number): number {
  if (code >= 65 && code <= 90) return code - 65;
  if (code >= 97 && code <= 122) return code - 71;
  if (code >= 48 && code <= 57) return code + 4;
  if (code === 43) return 62;
  if (code === 47) return 63;
  return -1;
}

/**
 * Checks a base64 text with the strict alphabet and decodes it. Line feeds and carriage returns between the characters
 * are permitted, as Jupyter writes them. The padding is at the end only, the length is a multiple of 4, and the unused
 * bits of the last character are zero. One forward scan finds the decoded size, so a text over `maxBytes` rejects with
 * E_LIMIT and is not decoded. `limitName` is the name of the limit in the message.
 */
export function readBase64(text: string, maxBytes: number, limitName?: string): DecodedBase64 {
  const limit = `the limit is ${maxBytes}${limitName === undefined ? "" : ` (${limitName})`}`;
  const mostCharacters = Math.ceil(maxBytes / 3) * 4 + 4;
  let characters = 0;
  let padding = 0;
  let last = 0;
  let breaks = false;
  for (let at = 0; at < text.length; at += 1) {
    const code = text.charCodeAt(at);
    if (code === 10 || code === 13) {
      breaks = true;
    } else if (code === 61) {
      padding += 1;
    } else {
      const bits = sextet(code);
      if (bits < 0) throw fault(`the character U+${code.toString(16).toUpperCase().padStart(4, "0")} at offset ${at} is not base64`);
      if (padding > 0) throw fault(`a base64 character follows the padding at offset ${at}`);
      characters += 1;
      last = bits;
      if (characters > mostCharacters) {
        count(at);
        throw new RenderError("E_LIMIT", `the image has more than ${maxBytes} bytes; ${limit}`, { limit: "unregistered" });
      }
    }
  }
  count(text.length);
  if (characters === 0 && padding === 0) throw fault("the base64 text is empty");
  if (padding > 2 || (characters + padding) % 4 !== 0) throw fault("the base64 text has more than 2 padding characters or a bad length");
  if ((padding === 1 && (last & 3) !== 0) || (padding === 2 && (last & 15) !== 0)) throw fault("the last base64 character has bits that are not zero");
  const size = ((characters + padding) / 4) * 3 - padding;
  if (size > maxBytes) throw new RenderError("E_LIMIT", `the image has ${size} bytes; ${limit}`, { limit: "unregistered" });
  const base64 = breaks ? text.replace(/[\r\n]/g, "") : text;
  return { base64, bytes: Buffer.from(base64, "base64") };
}

const PNG_SIGNATURE: readonly number[] = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** The length (13) and the type (`IHDR`) of the first chunk of a PNG. */
const PNG_FIRST_CHUNK: readonly number[] = [0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52];

/** Tells if `bytes` holds the values of `expected` from the offset `from`. */
function holds(bytes: Uint8Array, from: number, expected: readonly number[]): boolean {
  return expected.every((value, index) => bytes[from + index] === value);
}

function u32(bytes: Uint8Array, at: number): number {
  return (bytes[at] as number) * 0x1000000 + (bytes[at + 1] as number) * 0x10000 + (bytes[at + 2] as number) * 0x100 + (bytes[at + 3] as number);
}

/** Reads the pixel size of a PNG from its IHDR chunk. The bytes must start with the PNG signature, and the first chunk must be IHDR. */
export function pngSize(bytes: Uint8Array): PixelSize {
  if (!holds(bytes, 0, PNG_SIGNATURE)) throw fault("the bytes do not start with the PNG signature");
  if (bytes.length < 24) throw fault("the PNG ends before the end of its header");
  if (!holds(bytes, 8, PNG_FIRST_CHUNK)) throw fault("the first chunk of the PNG is not an IHDR chunk of 13 bytes");
  return { width: u32(bytes, 16), height: u32(bytes, 20) };
}

/** Tells if a JPEG marker starts a frame header (SOF). The markers C4 (DHT), C8 (JPG) and CC (DAC) of that range do not. */
function isFrameMarker(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

/**
 * Reads the pixel size of a JPEG from its first frame header. The reader goes from marker to marker by the length of
 * each segment, forward only. Image data, the end of the image or the end of the bytes before a frame header rejects.
 */
export function jpegSize(bytes: Uint8Array): PixelSize {
  if (!holds(bytes, 0, [0xff, 0xd8, 0xff])) throw fault("the bytes do not start with the JPEG signature");
  let at = 2;
  for (;;) {
    count(1);
    if (at >= bytes.length) throw fault("the JPEG ends before a frame header");
    const start = at;
    if (bytes[at] !== 0xff) throw fault(`the JPEG has no marker at offset ${start}`);
    while (bytes[at + 1] === 0xff) at += 1;
    count(at - start);
    const marker = bytes[at + 1];
    if (marker === undefined) throw fault("the JPEG ends before a frame header");
    if (marker === 0x00) throw fault(`the JPEG has no marker at offset ${start}`);
    at += 2;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (marker === 0xd8 || marker === 0xd9 || marker === 0xda) throw fault("the JPEG has no frame header before its image data");
    if (at + 2 > bytes.length) throw fault("the JPEG ends inside a segment");
    const length = (bytes[at] as number) * 0x100 + (bytes[at + 1] as number);
    if (length < 2) throw fault("the JPEG has a segment with a length under 2");
    if (at + length > bytes.length) throw fault("the JPEG ends inside a segment");
    if (isFrameMarker(marker)) {
      if (length < 7) throw fault("the frame header of the JPEG is too short");
      return { height: (bytes[at + 3] as number) * 0x100 + (bytes[at + 4] as number), width: (bytes[at + 5] as number) * 0x100 + (bytes[at + 6] as number) };
    }
    at += length;
  }
}

/**
 * Checks one image of a notebook before a page holds it: strict base64, the byte limit, the signature of the MIME type,
 * and the pixel size from the header against the limits. The pixels are not decoded. A fault rejects with E_INPUT, and
 * an image over a limit rejects with E_LIMIT.
 */
export function checkImage(mime: ImageMime, text: string): CheckedImage {
  const decoded = readBase64(text, MAX_IMAGE_BYTES, "MAX_IMAGE_BYTES");
  const { width, height } = mime === "image/png" ? pngSize(decoded.bytes) : jpegSize(decoded.bytes);
  const size = `the image has a size of ${width} by ${height} pixels`;
  if (width < 1 || height < 1) throw fault(size);
  if (width > MAX_IMAGE_SIDE || height > MAX_IMAGE_SIDE) throw new RenderError("E_LIMIT", `${size}; the limit of a side is ${MAX_IMAGE_SIDE} (MAX_IMAGE_SIDE)`, { limit: "maxImageSide" });
  if (width * height > MAX_IMAGE_PIXELS) throw new RenderError("E_LIMIT", `the image has ${width * height} pixels; the limit is ${MAX_IMAGE_PIXELS} (MAX_IMAGE_PIXELS)`, { limit: "maxImagePixels" });
  return { mime, base64: decoded.base64, bytes: decoded.bytes.length, width, height };
}

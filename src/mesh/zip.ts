/**
 * The ZIP writer of the mesh stage (design sections "CAD" and "USD output"). The archive holds stored entries only:
 * no compression and no encryption. Each entry has a fixed date and its CRC-32, so the same entries always give the
 * same bytes. The 3MF, MDZ and usdz writers use this module.
 */
import * as zlib from "node:zlib";

/** The DOS date 1980-01-01 of every ZIP entry. The DOS time is 0. */
const DOS_DATE = 0x0021;
/** The ZIP version that a reader needs for a stored entry. */
const ZIP_VERSION = 20;
/** The bytes of a local header, of a central header and of the end record, without the name and the extra field. */
const LOCAL_BYTES = 30;
const CENTRAL_BYTES = 46;
const END_BYTES = 22;
/** The header ID of the extra field that holds the padding of an aligned entry. The usdz writers of USD use this ID. */
const PADDING_ID = 0x1986;
/** The bytes of the header of an extra field: the ID and the length. */
const EXTRA_HEADER_BYTES = 4;

const TEXT_ENCODER = new TextEncoder();

/** Native zlib CRC-32 when provided by the runtime (Node 22.2+ and Bun). */
const NATIVE_CRC32: ((data: Uint8Array) => number) | null = typeof zlib.crc32 === "function" ? zlib.crc32 : null;

/** Slicing-by-4 lookup tables, initialized lazily only if native zlib CRC-32 is unavailable. */
let crcTables: [Uint32Array, Uint32Array, Uint32Array, Uint32Array] | null = null;

function getCrcTables(): [Uint32Array, Uint32Array, Uint32Array, Uint32Array] {
  if (crcTables !== null) return crcTables;
  const t0 = new Uint32Array(256);
  const t1 = new Uint32Array(256);
  const t2 = new Uint32Array(256);
  const t3 = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t0[n] = c >>> 0;
  }
  for (let n = 0; n < 256; n++) {
    let c = t0[n]!;
    c = t0[c & 0xff]! ^ (c >>> 8);
    t1[n] = c >>> 0;
    c = t0[c & 0xff]! ^ (c >>> 8);
    t2[n] = c >>> 0;
    c = t0[c & 0xff]! ^ (c >>> 8);
    t3[n] = c >>> 0;
  }
  crcTables = [t0, t1, t2, t3];
  return crcTables;
}

/** The CRC-32 of the ZIP format. */
export function crc32(data: Uint8Array): number {
  if (NATIVE_CRC32 !== null) return NATIVE_CRC32(data) >>> 0;
  return crc32Fallback(data);
}

/** Computes CRC-32 on runtimes without a native zlib implementation. */
export function crc32Fallback(data: Uint8Array): number {
  const [t0, t1, t2, t3] = getCrcTables();
  let crc = 0xffffffff;
  const len = data.length;
  const limit = len & ~3;
  let i = 0;
  for (; i < limit; i += 4) {
    crc ^= data[i]! | (data[i + 1]! << 8) | (data[i + 2]! << 16) | (data[i + 3]! << 24);
    crc = t3[crc & 0xff]! ^ t2[(crc >>> 8) & 0xff]! ^ t1[(crc >>> 16) & 0xff]! ^ t0[crc >>> 24]!;
  }
  for (; i < len; i++) crc = t0[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** One entry of an archive: the path in the archive and the data. */
export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

/**
 * The length of the extra field of a local header at the offset `at`, so that the data starts at a multiple of `align`
 * bytes. A field holds its four header bytes at least, so a smaller gap grows by `align` bytes.
 */
function paddingLength(at: number, nameLength: number, align: number): number {
  const gap = (align - ((at + LOCAL_BYTES + nameLength) % align)) % align;
  return gap === 0 || gap >= EXTRA_HEADER_BYTES ? gap : gap + align;
}

/**
 * Writes the entries as one ZIP archive, in the given order. Each entry is stored. With `align` larger than 1, the
 * data of each entry starts at a multiple of `align` bytes from the start of the archive: the extra field of the local
 * header holds the padding, as zero bytes. The central header has no extra field.
 */
export function writeStoredZip(entries: readonly ZipEntry[], align = 1): Uint8Array {
  const count = entries.length;
  const plan: { name: Uint8Array; data: Uint8Array; offset: number; extra: number; utf8: boolean; crc: number }[] = new Array(count);
  let localSize = 0;
  let centralSize = 0;
  for (let i = 0; i < count; i++) {
    const entry = entries[i]!;
    const name = TEXT_ENCODER.encode(entry.name);
    const extra = paddingLength(localSize, name.length, align);
    plan[i] = { name, data: entry.data, offset: localSize, extra, utf8: name.length !== entry.name.length, crc: 0 };
    localSize += LOCAL_BYTES + name.length + extra + entry.data.length;
    centralSize += CENTRAL_BYTES + name.length;
  }
  const bytes = new Uint8Array(localSize + centralSize + END_BYTES);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < count; i++) {
    const item = plan[i]!;
    const { name, data, offset: at, extra, utf8 } = item;
    const crc = crc32(data);
    item.crc = crc;
    view.setUint32(at, 0x04034b50, true);
    view.setUint16(at + 4, ZIP_VERSION, true);
    if (utf8) view.setUint16(at + 6, 0x0800, true); // UTF-8 name
    view.setUint16(at + 12, DOS_DATE, true);
    view.setUint32(at + 14, crc, true);
    view.setUint32(at + 18, data.length, true);
    view.setUint32(at + 22, data.length, true);
    view.setUint16(at + 26, name.length, true);
    view.setUint16(at + 28, extra, true);
    bytes.set(name, at + LOCAL_BYTES);
    if (extra > 0) {
      view.setUint16(at + LOCAL_BYTES + name.length, PADDING_ID, true);
      view.setUint16(at + LOCAL_BYTES + name.length + 2, extra - EXTRA_HEADER_BYTES, true);
    }
    bytes.set(data, at + LOCAL_BYTES + name.length + extra);
  }
  let at = localSize;
  for (let i = 0; i < count; i++) {
    const { name, data, offset, utf8, crc } = plan[i]!;
    view.setUint32(at, 0x02014b50, true);
    view.setUint16(at + 4, ZIP_VERSION, true);
    view.setUint16(at + 6, ZIP_VERSION, true);
    if (utf8) view.setUint16(at + 8, 0x0800, true);
    view.setUint16(at + 14, DOS_DATE, true);
    view.setUint32(at + 16, crc, true);
    view.setUint32(at + 20, data.length, true);
    view.setUint32(at + 24, data.length, true);
    view.setUint16(at + 28, name.length, true);
    view.setUint32(at + 42, offset, true);
    bytes.set(name, at + CENTRAL_BYTES);
    at += CENTRAL_BYTES + name.length;
  }
  view.setUint32(at, 0x06054b50, true);
  view.setUint16(at + 8, count, true);
  view.setUint16(at + 10, count, true);
  view.setUint32(at + 12, centralSize, true);
  view.setUint32(at + 16, localSize, true);
  return bytes;
}

/**
 * The ZIP writer of the mesh stage (design sections "CAD" and "USD output"). The archive holds stored entries only:
 * no compression and no encryption. Each entry has a fixed date and its CRC-32, so the same entries always give the
 * same bytes. The 3MF, MDZ and usdz writers use this module.
 */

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

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** The CRC-32 of the ZIP format. */
export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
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
  const encoder = new TextEncoder();
  const plan: { name: Uint8Array; data: Uint8Array; offset: number; extra: number }[] = [];
  let localSize = 0;
  let centralSize = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const extra = paddingLength(localSize, name.length, align);
    plan.push({ name, data: entry.data, offset: localSize, extra });
    localSize += LOCAL_BYTES + name.length + extra + entry.data.length;
    centralSize += CENTRAL_BYTES + name.length;
  }
  const bytes = new Uint8Array(localSize + centralSize + END_BYTES);
  const view = new DataView(bytes.buffer);
  const crcs: number[] = [];
  for (const { name, data, offset: at, extra } of plan) {
    const crc = crc32(data);
    crcs.push(crc);
    view.setUint32(at, 0x04034b50, true);
    view.setUint16(at + 4, ZIP_VERSION, true);
    if (name.some((byte) => byte >= 128)) view.setUint16(at + 6, 0x0800, true); // UTF-8 name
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
  for (const [n, { name, data, offset }] of plan.entries()) {
    view.setUint32(at, 0x02014b50, true);
    view.setUint16(at + 4, ZIP_VERSION, true);
    view.setUint16(at + 6, ZIP_VERSION, true);
    if (name.some((byte) => byte >= 128)) view.setUint16(at + 8, 0x0800, true);
    view.setUint16(at + 14, DOS_DATE, true);
    view.setUint32(at + 16, crcs[n]!, true);
    view.setUint32(at + 20, data.length, true);
    view.setUint32(at + 24, data.length, true);
    view.setUint16(at + 28, name.length, true);
    view.setUint32(at + 42, offset, true);
    bytes.set(name, at + CENTRAL_BYTES);
    at += CENTRAL_BYTES + name.length;
  }
  view.setUint32(at, 0x06054b50, true);
  view.setUint16(at + 8, plan.length, true);
  view.setUint16(at + 10, plan.length, true);
  view.setUint32(at + 12, centralSize, true);
  view.setUint32(at + 16, localSize, true);
  return bytes;
}

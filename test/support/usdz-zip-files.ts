// A builder of ZIP archives for the tests and the corpus of the USD package reader, in the sequence of a USD package.
// It writes each byte itself and uses no writer of src/. Each option puts one fault in the file. The builder of the
// tests of the ZIP reader is zip-files.ts.

/** One entry of a test archive. Each option past `data` replaces one field of the headers. */
export interface ZipFileEntry {
  name: string | Uint8Array;
  data: Uint8Array;
  /** The compression method in both headers. The default is 0, stored. */
  method?: number;
  /** The flags in both headers. The default is 0. */
  flags?: number;
  /** The CRC-32 in both headers. The default is the CRC-32 of the data. */
  crc?: number;
  /** The packed size and the size in the directory header. The defaults are the length of the data. */
  packedSize?: number;
  size?: number;
  /** The offset of the local header in the directory header. The default is the real offset. */
  localOffset?: number;
  /** The length of the extra field of the local header, as zero bytes. With `align`, the default makes the data start at a multiple of 64 bytes. */
  localExtra?: number;
  /** The length of the extra field and of the comment of the directory header, as zero bytes. */
  directoryExtra?: number;
  directoryComment?: number;
  /** Changes of the local header only: the name, the flags, the method, the CRC-32 and the two sizes. */
  local?: { name?: string; flags?: number; method?: number; crc?: number; packedSize?: number; size?: number; signature?: number };
  /** The signature of the directory header. */
  signature?: number;
}

/** The options of a test archive. Each option replaces one field of the end record or adds bytes. */
export interface ZipFileOptions {
  /** Whether the data of each entry starts at a multiple of 64 bytes, as in a USD package. */
  align?: boolean;
  comment?: Uint8Array;
  /** The comment length in the end record. The default is the length of the comment. */
  commentLength?: number;
  disk?: number;
  directoryDisk?: number;
  diskCount?: number;
  count?: number;
  directorySize?: number;
  directoryOffset?: number;
  /** A ZIP64 locator of 20 bytes before the end record. */
  zip64Locator?: boolean;
  /** Bytes between the last entry and the directory. */
  gap?: number;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

/** The CRC-32 of the ZIP format, with its own table. */
export function testCrc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const nameBytes = (name: string | Uint8Array): Uint8Array => (typeof name === "string" ? new TextEncoder().encode(name) : name);

/** A ZIP archive of the entries, in the given sequence, with the faults of the options. */
export function zipFile(entries: ZipFileEntry[], options: ZipFileOptions = {}): Uint8Array {
  const out: number[] = [];
  const u16 = (v: number): void => void out.push(v & 0xff, (v >>> 8) & 0xff);
  const u32 = (v: number): void => void out.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
  const offsets: number[] = [];
  for (const entry of entries) {
    const name = nameBytes(entry.local?.name ?? entry.name);
    const crc = entry.crc ?? testCrc32(entry.data);
    const at = out.length;
    offsets.push(at);
    const gap = (64 - ((at + 30 + name.length) % 64)) % 64;
    const extra = entry.localExtra ?? (options.align ? (gap === 0 || gap >= 4 ? gap : gap + 64) : 0);
    u32(entry.local?.signature ?? 0x04034b50);
    u16(20);
    u16(entry.local?.flags ?? entry.flags ?? 0);
    u16(entry.local?.method ?? entry.method ?? 0);
    u16(0);
    u16(0x0021);
    u32(entry.local?.crc ?? crc);
    u32(entry.local?.packedSize ?? entry.data.length);
    u32(entry.local?.size ?? entry.data.length);
    u16(name.length);
    u16(extra);
    out.push(...name);
    if (extra >= 4) {
      u16(0x1986);
      u16(extra - 4);
      for (let i = 4; i < extra; i++) out.push(0);
    } else for (let i = 0; i < extra; i++) out.push(0);
    out.push(...entry.data);
  }
  for (let i = 0; i < (options.gap ?? 0); i++) out.push(0);
  const directoryAt = out.length;
  for (const [n, entry] of entries.entries()) {
    const name = nameBytes(entry.name);
    u32(entry.signature ?? 0x02014b50);
    u16(20);
    u16(20);
    u16(entry.flags ?? 0);
    u16(entry.method ?? 0);
    u16(0);
    u16(0x0021);
    u32(entry.crc ?? testCrc32(entry.data));
    u32(entry.packedSize ?? entry.data.length);
    u32(entry.size ?? entry.data.length);
    u16(name.length);
    u16(entry.directoryExtra ?? 0);
    u16(entry.directoryComment ?? 0);
    u16(0);
    u16(0);
    u32(0);
    u32(entry.localOffset ?? offsets[n]!);
    out.push(...name);
    for (let i = 0; i < (entry.directoryExtra ?? 0) + (entry.directoryComment ?? 0); i++) out.push(0);
  }
  const directorySize = out.length - directoryAt;
  if (options.zip64Locator) {
    u32(0x07064b50);
    for (let i = 0; i < 16; i++) out.push(0);
  }
  const comment = options.comment ?? new Uint8Array(0);
  u32(0x06054b50);
  u16(options.disk ?? 0);
  u16(options.directoryDisk ?? 0);
  u16(options.diskCount ?? options.count ?? entries.length);
  u16(options.count ?? entries.length);
  u32(options.directorySize ?? directorySize);
  u32(options.directoryOffset ?? directoryAt);
  u16(options.commentLength ?? comment.length);
  out.push(...comment);
  return Uint8Array.from(out);
}

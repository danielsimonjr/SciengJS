// A builder of ZIP archives for the tests and the corpus of the ZIP reader. It writes each byte itself and uses no code
// of src/, so a test of the reader does not trust the writer. Each field of a header can get a wrong value.
import { deflateRawSync } from "node:zlib";

/** The CRC-32 of the ZIP format, bit by bit. */
export function zipCrc(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** The three values that a header or a data descriptor holds for the data of a part. */
export interface ZipNumbers {
  crc: number;
  compressedSize: number;
  size: number;
}

/** One part of an archive. Each optional field replaces a value that the builder computes. */
export interface ZipPart {
  name: string;
  data: Uint8Array;
  /** 0 stores the data, 8 deflates it. Any other number is written as the method, and the data is stored. */
  method?: number;
  /** The bytes of the part in the archive, in the place of the stored or deflated data. */
  payload?: Uint8Array;
  flags?: number;
  /** Values of the central header. */
  central?: Partial<ZipNumbers> & { method?: number; flags?: number; disk?: number; offset?: number; extra?: Uint8Array; comment?: Uint8Array; signature?: number; name?: Uint8Array };
  /** Values of the local header. */
  local?: Partial<ZipNumbers> & { method?: number; flags?: number; extra?: Uint8Array; signature?: number; name?: Uint8Array };
  /** A data descriptor after the data. The flag bit 3 is set, and the local header holds zeros unless `local` gives values. */
  descriptor?: Partial<ZipNumbers> & { signature?: boolean };
}

/** Values of the end record, and bytes around the parts. */
export interface ZipFileOptions {
  comment?: Uint8Array;
  /** The comment length that the record gives, in the place of the length of the comment. */
  commentLength?: number;
  disk?: number;
  directoryDisk?: number;
  entriesHere?: number;
  entries?: number;
  directorySize?: number;
  directoryOffset?: number;
  /** Bytes between the last part and the central directory. */
  gap?: Uint8Array;
  /** Bytes between the central directory and the end record. */
  beforeEnd?: Uint8Array;
  /** Bytes after the end record. */
  after?: Uint8Array;
}

const u16 = (value: number): number[] => [value & 0xff, (value >>> 8) & 0xff];
const u32 = (value: number): number[] => [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff];

/** Writes the parts as one ZIP archive. */
export function zipFile(parts: readonly ZipPart[], options: ZipFileOptions = {}): Uint8Array {
  const encoder = new TextEncoder();
  const out: number[] = [];
  const centrals: number[][] = [];
  for (const part of parts) {
    const method = part.method ?? 0;
    const payload = part.payload ?? (method === 8 ? new Uint8Array(deflateRawSync(part.data)) : part.data);
    const real: ZipNumbers = { crc: zipCrc(part.data), compressedSize: payload.length, size: part.data.length };
    const name = encoder.encode(part.name);
    const flags = part.flags ?? (part.descriptor === undefined ? 0 : 8);
    const offset = out.length;
    const local = { ...(part.descriptor === undefined ? real : { crc: 0, compressedSize: 0, size: 0 }), ...part.local };
    const localName = part.local?.name ?? name;
    const localExtra = part.local?.extra ?? new Uint8Array(0);
    out.push(...u32(part.local?.signature ?? 0x04034b50), ...u16(20), ...u16(part.local?.flags ?? flags), ...u16(part.local?.method ?? method), ...u16(0), ...u16(0x0021));
    out.push(...u32(local.crc), ...u32(local.compressedSize), ...u32(local.size), ...u16(localName.length), ...u16(localExtra.length), ...localName, ...localExtra);
    for (const byte of payload) out.push(byte);
    if (part.descriptor !== undefined) {
      const d = { ...real, ...part.descriptor };
      if (part.descriptor.signature !== false) out.push(...u32(0x08074b50));
      out.push(...u32(d.crc), ...u32(d.compressedSize), ...u32(d.size));
    }
    const c = { ...real, ...part.central };
    const centralName = part.central?.name ?? name;
    const extra = part.central?.extra ?? new Uint8Array(0);
    const comment = part.central?.comment ?? new Uint8Array(0);
    centrals.push([
      ...u32(part.central?.signature ?? 0x02014b50), ...u16(20), ...u16(20), ...u16(part.central?.flags ?? flags), ...u16(part.central?.method ?? method), ...u16(0), ...u16(0x0021),
      ...u32(c.crc), ...u32(c.compressedSize), ...u32(c.size), ...u16(centralName.length), ...u16(extra.length), ...u16(comment.length), ...u16(part.central?.disk ?? 0), ...u16(0), ...u32(0),
      ...u32(part.central?.offset ?? offset), ...centralName, ...extra, ...comment,
    ]);
  }
  out.push(...(options.gap ?? []));
  const directoryOffset = out.length;
  for (const central of centrals) for (const byte of central) out.push(byte);
  const directorySize = out.length - directoryOffset;
  out.push(...(options.beforeEnd ?? []));
  const comment = options.comment ?? new Uint8Array(0);
  out.push(
    ...u32(0x06054b50), ...u16(options.disk ?? 0), ...u16(options.directoryDisk ?? 0), ...u16(options.entriesHere ?? options.entries ?? parts.length), ...u16(options.entries ?? parts.length),
    ...u32(options.directorySize ?? directorySize), ...u32(options.directoryOffset ?? directoryOffset), ...u16(options.commentLength ?? comment.length), ...comment, ...(options.after ?? []),
  );
  return Uint8Array.from(out);
}

/** One extra field: the header ID, the length and the data. */
export function extraField(id: number, data: number[] = []): Uint8Array {
  return Uint8Array.from([...u16(id), ...u16(data.length), ...data]);
}

/**
 * Deflates data with the fixed Huffman codes of the format and no match, in one block. The output is real deflate
 * data, and it has the same bytes on each platform: the corpus does not depend on the zlib build of the host.
 */
export function fixedDeflate(data: Uint8Array): Uint8Array {
  const out: number[] = [];
  let open = 0;
  let filled = 0;
  const bit = (value: number): void => {
    open |= value << filled;
    filled += 1;
    if (filled === 8) {
      out.push(open);
      open = 0;
      filled = 0;
    }
  };
  /** A Huffman code goes in from its highest bit. */
  const code = (value: number, length: number): void => {
    for (let k = length - 1; k >= 0; k--) bit((value >>> k) & 1);
  };
  // The last block (1), with the fixed codes (the two bits 1, 0 from the lowest bit).
  bit(1);
  bit(1);
  bit(0);
  for (const byte of data) {
    if (byte < 144) code(0x30 + byte, 8);
    else code(0x190 + byte - 144, 9);
  }
  code(0, 7);
  if (filled > 0) out.push(open);
  return Uint8Array.from(out);
}

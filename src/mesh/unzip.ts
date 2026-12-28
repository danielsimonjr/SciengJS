/**
 * The ZIP reader of the mesh stage (design section "OBJ and 3MF"). The 3MF reader and the USD package reader use it.
 * The reader checks each offset and each size against the byte length before it reads the bytes. It reads the central
 * directory and checks the local header of each entry first, and it inflates an entry only when the caller asks for
 * that entry. It writes no file: an entry name is a key of a table and never a path on the disk. The ZIP writer is
 * `zip.ts`.
 */
import { inflateRawSync } from "node:zlib";
import { RenderError } from "../errors.ts";
import type { LimitId } from "../limits.ts";
import { crc32 } from "./zip.ts";

/** The limits of one archive. */
export interface ZipLimits {
  /** The largest number of entries. */
  maxEntries: number;
  /** The longest entry name, in bytes. */
  maxNameBytes: number;
  /** The largest sum of the declared sizes of all entries, in bytes. */
  maxTotalBytes: number;
  /** Registered limit ids of the calling stage, if available. */
  ids?: { entries: LimitId; nameBytes: LimitId; totalBytes: LimitId };
  /** Read entries in local-header order even if the central directory uses another order. */
  localOrder?: boolean;
  /** Preserve every scalar of a UTF-8 path and reject Unix links and special files. */
  regularFilesOnly?: boolean;
}

/** The limits of an archive, when the caller gives none. */
export const ZIP_LIMITS: ZipLimits = { maxEntries: 1024, maxNameBytes: 512, maxTotalBytes: 1073741824 };

/** One entry of the central directory. */
export interface ZipDirectoryEntry {
  name: string;
  /** 0 for a stored entry, 8 for a deflated entry. */
  method: 0 | 8;
  /** The general purpose flags, which the local header repeats. */
  flags: number;
  crc: number;
  compressedSize: number;
  /** The declared size of the data after it is inflated. */
  size: number;
  /** The offset of the local header. */
  offset: number;
  /** The offset of the data, after the local header. */
  dataOffset: number;
}

/** Entries in central directory order (or local order on request), and the offset where the data ends. */
export interface ZipDirectory {
  entries: Map<string, ZipDirectoryEntry>;
  directoryOffset: number;
}

const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const END_SIGNATURE = 0x06054b50;
const ZIP64_LOCATOR_SIGNATURE = 0x07064b50;
const DESCRIPTOR_SIGNATURE = 0x08074b50;
const LOCAL_BYTES = 30;
const CENTRAL_BYTES = 46;
const END_BYTES = 22;
const ZIP64_LOCATOR_BYTES = 20;
/** The longest comment of the end record: its length is a 16-bit number. */
const MAX_COMMENT_BYTES = 0xffff;
/** The bytes of a data descriptor with no signature: the CRC-32 and the two sizes. */
const DESCRIPTOR_BYTES = 12;
/** The value of a 16-bit or a 32-bit field whose real value is in a ZIP64 record. */
const MARK16 = 0xffff;
const MARK32 = 0xffffffff;
/** The flag bits of an entry that is encrypted: bit 0, bit 6 (strong encryption) and bit 13 (a masked directory). */
const ENCRYPTED_FLAGS = 0x2041;
/** The flag bit of an entry with a data descriptor after its data. */
export const DESCRIPTOR_FLAG = 0x0008;
/** The header ID of the ZIP64 extra field. */
const ZIP64_EXTRA_ID = 0x0001;
/** The bytes of the header of an extra field: the ID and the length. */
const EXTRA_HEADER_BYTES = 4;
/** The longest part of an entry name that a message shows. */
const MAX_SHOWN = 64;

/** A name of the archive for a message, as JSON text, so a control character cannot enter the message. */
export function shown(name: string): string {
  return JSON.stringify(name.length > MAX_SHOWN ? `${name.slice(0, MAX_SHOWN)}...` : name);
}

const input = (message: string): RenderError => new RenderError("E_INPUT", message);
const zip64 = (): RenderError => new RenderError("E_UNSUPPORTED", "the ZIP archive uses ZIP64; the reader reads no ZIP64 archive");
const encrypted = (name: string): RenderError =>
  new RenderError("E_UNSUPPORTED", `the entry ${shown(name)} of the ZIP archive is encrypted; the reader reads no encrypted entry`);

/** The reason why an entry name is not permitted, or undefined. The reader writes no file, so the rule only keeps a bad name out of the table. */
function nameFault(name: string): string | undefined {
  if (/[\u0000-\u001f\u007f]/.test(name)) return "has a control character";
  if (name.includes("\\")) return "has a backslash";
  if (name.startsWith("/")) return "starts with a slash";
  if (/^[A-Za-z]:/.test(name)) return "starts with a drive letter";
  if (name.split("/").includes("..")) return "has a .. segment";
  return undefined;
}

/** The offset of the end record: the last record whose comment ends at the end of the file. The search reads the last 65557 bytes only. */
function findEndRecord(view: DataView): number {
  const length = view.byteLength;
  const lowest = Math.max(0, length - END_BYTES - MAX_COMMENT_BYTES);
  for (let at = length - END_BYTES; at >= lowest; at--) {
    if (view.getUint32(at, true) === END_SIGNATURE && at + END_BYTES + view.getUint16(at + 20, true) === length) return at;
  }
  throw input(`the ZIP archive has no end record in its last ${END_BYTES + MAX_COMMENT_BYTES} bytes`);
}

/** Whether the extra fields from `from` to `to` hold a ZIP64 field. A field that is cut ends the scan. */
function hasZip64Field(view: DataView, from: number, to: number): boolean {
  let at = from;
  while (at + EXTRA_HEADER_BYTES <= to) {
    if (view.getUint16(at, true) === ZIP64_EXTRA_ID) return true;
    at += EXTRA_HEADER_BYTES + view.getUint16(at + 2, true);
  }
  return false;
}

/** Whether the bytes from `at` are the given name. */
function sameBytes(bytes: Uint8Array, at: number, name: Uint8Array): boolean {
  for (let k = 0; k < name.length; k++) if (bytes[at + k] !== name[k]) return false;
  return true;
}

/**
 * Checks the local header of an entry and, for an entry with a data descriptor, the descriptor. The local header must
 * agree with the central header. Returns the offset after the data and its descriptor. The header and the data must be
 * before the central directory.
 */
function checkLocal(bytes: Uint8Array, view: DataView, entry: ZipDirectoryEntry, nameBytes: Uint8Array, directoryOffset: number): number {
  const { name, offset: at } = entry;
  const label = `the entry ${shown(name)} of the ZIP archive`;
  if (at + LOCAL_BYTES > directoryOffset || view.getUint32(at, true) !== LOCAL_SIGNATURE) throw input(`${label} has no local header at the offset ${at}`);
  const flags = view.getUint16(at + 6, true);
  const method = view.getUint16(at + 8, true);
  const crc = view.getUint32(at + 14, true);
  const compressedSize = view.getUint32(at + 18, true);
  const size = view.getUint32(at + 22, true);
  const nameLength = view.getUint16(at + 26, true);
  const extraLength = view.getUint16(at + 28, true);
  if (nameLength !== nameBytes.length || !sameBytes(bytes, at + LOCAL_BYTES, nameBytes)) throw input(`the local header of ${label} has another name`);
  const descriptor = (entry.flags & DESCRIPTOR_FLAG) !== 0;
  const agrees = (local: number, central: number): boolean => local === central || (descriptor && local === 0);
  if (flags !== entry.flags || method !== entry.method || !agrees(crc, entry.crc) || !agrees(compressedSize, entry.compressedSize) || !agrees(size, entry.size)) {
    throw input(`the local header of ${label} does not agree with the central directory`);
  }
  const start = at + LOCAL_BYTES + nameLength + extraLength;
  const stop = start + entry.compressedSize;
  if (stop > directoryOffset) throw input(`the data of ${label} is outside the data of the archive`);
  entry.dataOffset = start;
  if (!descriptor) return stop;
  if (stop + DESCRIPTOR_BYTES > directoryOffset) throw input(`the data descriptor of ${label} is outside the data of the archive`);
  const holds = (from: number): boolean =>
    from + DESCRIPTOR_BYTES <= directoryOffset &&
    view.getUint32(from, true) === entry.crc &&
    view.getUint32(from + 4, true) === entry.compressedSize &&
    view.getUint32(from + 8, true) === entry.size;
  if (view.getUint32(stop, true) === DESCRIPTOR_SIGNATURE && holds(stop + 4)) return stop + 4 + DESCRIPTOR_BYTES;
  if (holds(stop)) return stop + DESCRIPTOR_BYTES;
  throw input(`the data descriptor of ${label} does not agree with the central directory`);
}

/**
 * Reads the central directory of a ZIP archive and checks the local header of each entry. The function inflates no
 * entry. A structure fault rejects with E_INPUT: for example an archive with no entry, a directory that does not end
 * at the end record, a local header that does not agree with the directory, and an entry that starts before the end
 * of the entry before it. A ZIP64 archive, an encrypted entry, an archive of more than one disk and a method that is
 * not 0 (stored) or 8 (deflated) reject with E_UNSUPPORTED. An entry count, a name length or a sum of the declared
 * sizes over its limit rejects with E_LIMIT.
 */
export function readZipDirectory(bytes: Uint8Array, limits: ZipLimits = ZIP_LIMITS): ZipDirectory {
  const length = bytes.byteLength;
  if (length < END_BYTES) throw input(`the ZIP archive has ${length} bytes; an archive has ${END_BYTES} bytes or more`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, length);
  const end = findEndRecord(view);
  if (end >= ZIP64_LOCATOR_BYTES && view.getUint32(end - ZIP64_LOCATOR_BYTES, true) === ZIP64_LOCATOR_SIGNATURE) throw zip64();
  const disk = view.getUint16(end + 4, true);
  const directoryDisk = view.getUint16(end + 6, true);
  const here = view.getUint16(end + 8, true);
  const count = view.getUint16(end + 10, true);
  const directorySize = view.getUint32(end + 12, true);
  const directoryOffset = view.getUint32(end + 16, true);
  if (disk === MARK16 || directoryDisk === MARK16 || here === MARK16 || count === MARK16 || directorySize === MARK32 || directoryOffset === MARK32) throw zip64();
  const disks = (): RenderError => new RenderError("E_UNSUPPORTED", "the ZIP archive has more than one disk; the reader reads one file only");
  if (disk !== 0 || directoryDisk !== 0 || here !== count) throw disks();
  if (count > limits.maxEntries) throw new RenderError("E_LIMIT", `the ZIP archive has ${count} entries; the limit is ${limits.maxEntries}`, { limit: limits.ids?.entries ?? "unregistered" });
  if (count === 0) throw input("the ZIP archive has no entry");
  const directoryEnd = directoryOffset + directorySize;
  if (directoryEnd !== end) {
    throw input(`the central directory of the ZIP archive (${directorySize} bytes at the offset ${directoryOffset}) does not end at the end record at the offset ${end}`);
  }

  const decoder = limits.regularFilesOnly
    ? new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
    : new TextDecoder("utf-8", { fatal: true });
  const entries = new Map<string, ZipDirectoryEntry>();
  const spans: { entry: ZipDirectoryEntry; end: number }[] | undefined = limits.localOrder ? [] : undefined;
  let total = 0;
  let freeFrom = 0;
  let at = directoryOffset;
  for (let n = 1; n <= count; n++) {
    if (at + CENTRAL_BYTES > directoryEnd) throw input(`the central directory of the ZIP archive ends before its entry ${n}`);
    if (view.getUint32(at, true) !== CENTRAL_SIGNATURE) throw input(`the entry ${n} of the central directory of the ZIP archive has no central header`);
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    const crc = view.getUint32(at + 16, true);
    const compressedSize = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const entryDisk = view.getUint16(at + 34, true);
    const fileType = view.getUint16(at + 40, true) & 0xf000;
    if (limits.regularFilesOnly && fileType !== 0 && fileType !== 0x8000 && fileType !== 0x4000) {
      throw input(`the entry ${n} of the ZIP archive is a link or a special file`);
    }
    const offset = view.getUint32(at + 42, true);
    if (nameLength === 0) throw input(`the entry ${n} of the ZIP archive has no name`);
    if (nameLength > limits.maxNameBytes) {
      throw new RenderError("E_LIMIT", `the name of the entry ${n} of the ZIP archive has ${nameLength} bytes; the limit is ${limits.maxNameBytes}`, { limit: limits.ids?.nameBytes ?? "unregistered" });
    }
    const nameStart = at + CENTRAL_BYTES;
    const next = nameStart + nameLength + extraLength + commentLength;
    if (next > directoryEnd) throw input(`the central directory of the ZIP archive ends before the name of its entry ${n}`);
    const nameBytes = bytes.subarray(nameStart, nameStart + nameLength);
    let name: string;
    try {
      name = decoder.decode(nameBytes);
    } catch {
      throw input(`the name of the entry ${n} of the ZIP archive is not UTF-8 text`);
    }
    const fault = nameFault(name);
    if (fault !== undefined) throw input(`the entry name ${shown(name)} of the ZIP archive ${fault}`);
    if ((flags & ENCRYPTED_FLAGS) !== 0) throw encrypted(name);
    if (compressedSize === MARK32 || size === MARK32 || offset === MARK32 || entryDisk === MARK16) throw zip64();
    if (hasZip64Field(view, nameStart + nameLength, nameStart + nameLength + extraLength)) throw zip64();
    if (entryDisk !== 0) throw disks();
    if (method !== 0 && method !== 8) {
      throw new RenderError("E_UNSUPPORTED", `the entry ${shown(name)} of the ZIP archive has the compression method ${method}; the reader reads stored and deflated entries only`);
    }
    if (method === 0 && compressedSize !== size) {
      throw input(`the stored entry ${shown(name)} of the ZIP archive has ${compressedSize} bytes of data and the declared size ${size}`);
    }
    if (entries.has(name)) throw input(`the ZIP archive has two entries with the name ${shown(name)}`);
    if (offset < freeFrom) throw input(`the entry ${shown(name)} of the ZIP archive starts at the offset ${offset}, before the end of the entry before it at the offset ${freeFrom}`);
    total += size;
    if (total > limits.maxTotalBytes) {
      throw new RenderError("E_LIMIT", `the entries of the ZIP archive expand to more than ${limits.maxTotalBytes} bytes; the limit is ${limits.maxTotalBytes}`, { limit: limits.ids?.totalBytes ?? "unregistered" });
    }
    const entry: ZipDirectoryEntry = { name, method, flags, crc, compressedSize, size, offset, dataOffset: 0 };
    freeFrom = checkLocal(bytes, view, entry, nameBytes, directoryOffset);
    // When the directory may be shuffled, postpone the overlap check until local offsets are sorted.
    if (spans) {
      spans.push({ entry, end: freeFrom });
      freeFrom = 0;
    }
    entries.set(name, entry);
    at = next;
  }
  if (at !== directoryEnd) throw input(`the central directory of the ZIP archive has ${directoryEnd - at} bytes after its last entry`);
  if (spans) {
    entries.clear();
    for (const span of spans.sort((a, b) => a.entry.offset - b.entry.offset)) {
      if (span.entry.offset < freeFrom) throw input(`overlapping ZIP entry ${shown(span.entry.name)}`);
      entries.set(span.entry.name, span.entry);
      freeFrom = span.end;
    }
  }
  return { entries, directoryOffset };
}

/**
 * Reads the data of one entry of an archive. `readZipDirectory` has checked the headers of the entry. A declared size
 * over maxBytes rejects with E_LIMIT before the reader inflates a byte. The reader inflates up to the declared size
 * and not more. Data with another size or another CRC-32 rejects with E_INPUT. The data of a stored entry is a view of
 * the file, not a copy.
 */
export function readZipEntry(bytes: Uint8Array, directory: ZipDirectory, name: string, maxBytes: number): Uint8Array {
  const entry = directory.entries.get(name);
  if (entry === undefined) throw input(`the ZIP archive has no entry ${shown(name)}`);
  const label = `the entry ${shown(name)} of the ZIP archive`;
  if (entry.size > maxBytes) throw new RenderError("E_LIMIT", `${label} expands to ${entry.size} bytes; the limit is ${maxBytes}`, { limit: "unregistered" });
  const data = bytes.subarray(entry.dataOffset, entry.dataOffset + entry.compressedSize);
  let out = data;
  if (entry.method === 8) {
    try {
      // maxOutputLength must be 1 or more. An entry of the declared size 0 that gives one byte fails the size check below.
      out = inflateRawSync(data, { maxOutputLength: Math.max(1, entry.size) });
    } catch (error) {
      if ((error as { code?: unknown }).code === "ERR_BUFFER_TOO_LARGE") {
        throw input(`the deflated entry ${shown(name)} of the ZIP archive expands to more than its declared size of ${entry.size} bytes`);
      }
      throw input(`the deflate data of ${label} is damaged`);
    }
  }
  if (out.length !== entry.size) throw input(`${label} has ${out.length} bytes; the central directory gives ${entry.size}`);
  const found = crc32(out);
  if (found !== entry.crc) {
    const hex = (value: number): string => value.toString(16).padStart(8, "0");
    throw input(`the data of ${label} has the CRC-32 ${hex(found)}; the central directory gives ${hex(entry.crc)}`);
  }
  return out;
}

import { RenderError } from "../errors.ts";
import { expandCdf } from "./compression.ts";

/** The largest converted file in memory, with 64-bit offsets and 256-byte names. */
const MAX_CONVERTED = 128 * 1024 * 1024;

const bad = (): RenderError => new RenderError("E_INPUT", "the CDF version 2 record layout is invalid");

/** Expands the CCR of a compressed file. Its payload starts after the two sizes, the CPR pointer and two 32-bit fields. */
export function expandFile(bytes: Uint8Array, classic: boolean): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const width = classic ? 4 : 8;
  const header = 3 * width + 8;
  const fault = () => new RenderError("E_INPUT", "the compressed CDF file has an invalid CCR or CPR");
  if (bytes.length < 8 + header) throw fault();
  const word = (at: number) => classic ? view.getUint32(at) : Number(view.getBigUint64(at));
  const size = word(8);
  const cpr = word(12 + width);
  const expanded = word(12 + 2 * width);
  if (view.getInt32(8 + width) !== 10 || size <= header || cpr < 8 + size || cpr + width + 8 > bytes.length) throw fault();
  const length = word(cpr);
  if (view.getInt32(cpr + width) !== 11 || length < width + 8 || cpr + length > bytes.length) throw fault();
  const code = view.getInt32(cpr + width + 4);
  const method = ["none", "rle", "huffman", "adaptive-huffman", "unknown", "gzip"][code] ?? "unknown";
  const payload = expandCdf(bytes.subarray(8 + header, 8 + size), method, expanded);
  const out = new Uint8Array(8 + payload.length);
  out.set(bytes.subarray(0, 4));
  new DataView(out.buffer).setUint32(4, 0x0000ffff);
  out.set(payload, 8);
  return out;
}

/** The minimum size of each record and the extra space for the larger fields in version 3. */
const LAYOUT: Readonly<Record<number, [number, number]>> = {
  1: [48, 8], 2: [60, 24], 3: [128, 212], 4: [116, 208], 5: [48, 8], 6: [20, 8], 7: [8, 4],
  8: [132, 212], 9: [48, 8], 11: [12, 4], 12: [8, 4], 13: [16, 8], [-1]: [8, 4],
};

/**
 * Widens the records of a version 2 file to the version 3 layout. The first pass bounds each span and assigns
 * offsets. The second pass widens pointers only to known record starts. Then the common reader checks the links,
 * the lists, the dimensions, the index and the attributes. The bytes of the variable values do not change.
 */
export function widenFile(bytes: Uint8Array, maxRecords: number): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 56 || view.getInt32(12) !== 1 || view.getInt32(20) !== 2) throw bad();
  const extra = view.getInt32(24) < 5 ? 128 : 0;
  const records = new Map<number, { offset: number; size: number; kind: number; length: number }>();
  let total = 8;
  let end = bytes.length;
  for (let at = 8; at < end;) {
    if (at + 8 > end) throw bad();
    const size = view.getInt32(at);
    const kind = view.getInt32(at + 4);
    const layout = LAYOUT[kind];
    const gap = kind === 3 || kind === 8 ? extra : 0;
    if (!layout || size < layout[0] + gap || at + size > end) throw bad();
    if (kind === 2 && at === view.getUint32(16)) {
      const eof = view.getUint32(at + 20);
      if (eof < at + size || eof > end) throw bad();
      end = eof;
    }
    let length = size + layout[1] - gap;
    if (kind === 6) {
      const entries = view.getInt32(at + 12);
      if (entries < 0 || 20 + 12 * entries > size) throw bad();
      length += 4 * entries;
    }
    if (records.size >= maxRecords || total + length > MAX_CONVERTED) throw new RenderError("E_LIMIT", "the converted CDF file exceeds its record or byte limit", { limit: "unregistered" });
    records.set(at, { offset: total, size, kind, length });
    total += length;
    at += size;
  }
  const out = new Uint8Array(total);
  const dest = new DataView(out.buffer);
  dest.setUint32(0, 0xcdf30001);
  dest.setUint32(4, 0x0000ffff);
  for (const [at, { offset, size, kind, length }] of records) {
    dest.setBigInt64(offset, BigInt(length));
    dest.setInt32(offset + 8, kind);
    const copy = (from: number, to: number, count = size - from) => out.set(bytes.subarray(at + from, at + from + count), offset + to);
    const link = (from: number, to: number) => {
      const old = view.getInt32(at + from);
      if (old === 0) return;
      const target = records.get(old);
      if (!target) throw bad();
      dest.setBigInt64(offset + to, BigInt(target.offset));
    };
    switch (kind) {
      case 1:
        link(8, 12);
        copy(12, 20);
        dest.setInt32(offset + 20, 3);
        break;
      case 2:
        link(8, 12);
        link(12, 20);
        link(16, 28);
        dest.setBigInt64(offset + 36, BigInt(total));
        copy(24, 44, 20);
        copy(60, 84);
        break;
      case 3:
      case 8:
        link(8, 12);
        copy(12, 20, 8);
        link(20, 28);
        copy(28, 44, 8);
        copy(48 + extra, 64, 8);
        if (view.getInt32(at + 56 + extra) > 0) link(56 + extra, 72);
        copy(64 + extra, 84, 64);
        copy(128 + extra, 340);
        break;
      case 4:
        link(8, 12);
        link(12, 20);
        copy(16, 28, 20);
        link(36, 48);
        copy(52, 68, 64);
        break;
      case 5:
      case 9:
        link(8, 12);
        copy(12, 20);
        break;
      case 6: {
        link(8, 12);
        const entries = view.getInt32(at + 12);
        const used = view.getInt32(at + 16);
        if (used < 0 || used > entries) throw bad();
        copy(12, 20, 8 + 8 * entries);
        for (let i = 0; i < used; i++) link(20 + 8 * entries + i * 4, 28 + 8 * entries + i * 8);
        break;
      }
      case 13:
        dest.setBigInt64(offset + 16, BigInt(view.getInt32(at + 12)));
        copy(16, 24);
        break;
      default:
        copy(8, 12);
    }
  }
  return out;
}

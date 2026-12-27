import { RenderError } from "../errors.ts";

/** A malformed crate. */
export function invalid(reason: string): never {
  throw new RenderError("E_INPUT", "usdc: " + reason);
}

/** An encoding or feature outside the supported subset. */
export function unsupported(reason: string): never {
  throw new RenderError("E_UNSUPPORTED", "usdc: unsupported " + reason);
}

/** Applies a limit before a copy or a loop. */
export function cap(n: number, max: number, label: string): number {
  if (!Number.isSafeInteger(n) || n < 0 || n > max) throw new RenderError("E_LIMIT", `usdc: ${label} exceeds the limit of ${max}`, { limit: "unregistered" });
  return n;
}

/** Reads one LZ4 block. A match can overlap its own output. */
export function decodeLz4(input: Uint8Array, maximum: number): Uint8Array {
  const out = new Uint8Array(cap(maximum, 64 * 1048576, "block size"));
  let p = 0;
  let used = 0;
  const length = (base: number): number => {
    if (base < 15) return base;
    let byte: number;
    do {
      if (p >= input.length) invalid("short LZ4 length");
      byte = input[p++];
      base += byte;
    } while (byte === 255);
    return base;
  };
  while (p < input.length) {
    const token = input[p++];
    const literals = length(token >> 4);
    if (p + literals > input.length || used + literals > maximum) invalid("invalid LZ4 literal length");
    out.set(input.subarray(p, p + literals), used);
    p += literals;
    used += literals;
    if (p === input.length) break;
    if (p + 2 > input.length) invalid("short LZ4 match");
    const back = input[p] + 256 * input[p + 1];
    p += 2;
    if (back === 0 || back > used) invalid("invalid LZ4 distance");
    const size = length(token & 15) + 4;
    if (used + size > maximum) invalid("invalid LZ4 match length");
    for (let i = 0; i < size; i++, used++) out[used] = out[used - back];
  }
  return out.subarray(0, used);
}

/** A little-endian cursor that cannot read past its section. */
export class CrateCursor {
  private readonly data: Uint8Array;
  private readonly view: DataView;
  private p = 0;

  constructor(bytes: Uint8Array) {
    this.data = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  /** Advances the cursor after a range check. */
  take(n: number): number {
    const start = this.p;
    if (!Number.isSafeInteger(n) || n < 0 || n > this.data.length - start) invalid("short record");
    this.p += n;
    return start;
  }

  /** The next bytes without a copy. */
  bytes(n: number): Uint8Array {
    const p = this.take(n);
    return this.data.subarray(p, p + n);
  }

  /** An unsigned eight-byte count or offset within the safe integer range. */
  size(): number {
    const value = Number(this.bits());
    if (!Number.isSafeInteger(value)) invalid("invalid size");
    return value;
  }

  /** A raw 64-bit representation. */
  bits(): bigint {
    return this.view.getBigUint64(this.take(8), true);
  }

  /** A 32-bit index. */
  index(): number {
    return this.view.getUint32(this.take(4), true);
  }

  /** A floating-point value. */
  float(double: boolean): number {
    const value = double ? this.view.getFloat64(this.take(8), true) : this.view.getFloat32(this.take(4), true);
    if (!Number.isFinite(value)) invalid("non-finite value");
    return value;
  }

  /** Rejects a section with unused bytes. */
  end(): void {
    if (this.p !== this.data.length) invalid("unexpected section length");
  }
}

/** Decodes a stream of 32-bit signed differences with two-bit codes. */
export function differences(bytes: Uint8Array, count: number): Int32Array {
  const source = new CrateCursor(bytes);
  const common = source.index() | 0;
  const codes = source.bytes(Math.ceil(count / 4));
  const values = new Int32Array(cap(count, 6000000, "integer count"));
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let last = 0;
  for (let i = 0; i < count; i++) {
    const code = (codes[i >> 2] >> (2 * (i % 4))) & 3;
    const diff = code === 0 ? common : code === 1 ? data.getInt8(source.take(1))
      : code === 2 ? data.getInt16(source.take(2), true) : data.getInt32(source.take(4), true);
    last = (last + diff) | 0;
    values[i] = last;
  }
  source.end();
  return values;
}

/** The fields and parent of one path in the layer. */
export interface CratePath {
  name: string;
  parent?: CratePath;
  attribute: boolean;
  kind: number;
  fields: Map<string, bigint>;
}

/** Validates the table before a section can start a decompression. */
function directory(bytes: Uint8Array) {
  const file = new CrateCursor(bytes);
  const decoder = new TextDecoder();
  if (decoder.decode(file.bytes(8)) !== "PXR-USDC") invalid("invalid signature");
  const version = file.bytes(8);
  if (version[0] || ![7, 8].includes(version[1])) unsupported("crate version");
  const toc = file.size();
  if (toc < 88 || toc > bytes.length - 8) invalid("invalid table address");
  const table = new CrateCursor(bytes.subarray(toc));
  const count = cap(table.size(), 64, "sections");
  const sections = new Map<string, CrateCursor>();
  const ranges: [number, number][] = [];
  let first = toc;
  for (let i = 0; i < count; i++) {
    const name = decoder.decode(table.bytes(16)).split("\0")[0];
    const offset = table.size();
    const size = table.size();
    if (offset < 88 || offset > toc - size || sections.has(name)) invalid("invalid section");
    if (ranges.some(([a, b]) => a < offset + size && b > offset)) invalid("overlapping sections");
    ranges.push([offset, offset + size]);
    first = Math.min(first, offset);
    sections.set(name, new CrateCursor(bytes.subarray(offset, offset + size)));
  }
  table.end();
  const get = (name: string) => sections.get(name) ?? invalid("missing section " + name);
  for (const name of ["TOKENS", "STRINGS", "FIELDS", "FIELDSETS", "PATHS", "SPECS"]) get(name);
  return { get, data: bytes.subarray(0, first) };
}

/** Reads the crate tables and reconstructs the parent tree in path order. */
export function crateTables(bytes: Uint8Array) {
  const { get, data } = directory(bytes);
  let decoded = 0;
  const charge = (size: number) => cap(decoded += size, 128 * 1048576, "decoded bytes");
  const count = (cursor: CrateCursor) => cap(cursor.size(), 262144, "table entries");
  const block = (cursor: CrateCursor, max: number) => {
    const input = cursor.bytes(cursor.size());
    if (input[0] !== 0) unsupported("multi-block LZ4");
    charge(max);
    return decodeLz4(input.subarray(1), max);
  };
  const integers = (cursor: CrateCursor, n: number) => differences(block(cursor, 4 + Math.ceil(n / 4) + n * 4), n);
  const names = get("TOKENS");
  const size = count(names);
  const length = cap(names.size(), 8 * 1048576, "token bytes");
  const raw = block(names, length);
  if (raw.length !== length) invalid("incorrect token length");
  const tokens: string[] = [];
  const decoder = new TextDecoder("utf8", { fatal: true });
  let start = 0;
  for (let i = 0; i < size; i++) {
    const end = raw.indexOf(0, start);
    if (end < 0) invalid("unterminated token");
    try {
      tokens.push(decoder.decode(raw.subarray(start, end)));
    } catch {
      invalid("invalid UTF-8 token");
    }
    start = end + 1;
  }
  if (start !== raw.length) invalid("extra tokens");
  names.end();
  const token = (i: number) => tokens[i] ?? invalid("invalid token index");
  const text = get("STRINGS");
  const strings = Array.from({ length: count(text) }, () => token(text.index()));
  text.end();
  const fields = get("FIELDS");
  const n = count(fields);
  const keys = integers(fields, n);
  const reps = new CrateCursor(block(fields, n * 8));
  const values = Array.from(keys, key => ({ name: token(key), bits: reps.bits() }));
  reps.end();
  fields.end();
  const groups = get("FIELDSETS");
  const indexes = integers(groups, count(groups));
  groups.end();
  const sets = new Map<number, Map<string, bigint>>();
  let group = new Map<string, bigint>();
  for (let i = 0, at = 0; i < indexes.length; i++) {
    const index = indexes[i];
    if (index === -1) {
      sets.set(at, group);
      group = new Map();
      at = i + 1;
    } else {
      const value = values[index];
      if (!value || group.has(value.name)) invalid("invalid field index or duplicate key");
      group.set(value.name, value.bits);
    }
  }
  if (group.size) invalid("short field set");
  const paths = get("PATHS");
  const pathCount = count(paths);
  const items = count(paths);
  const ids = integers(paths, items);
  const elements = integers(paths, items);
  const jumps = integers(paths, items);
  paths.end();
  const byId = new Map<number, CratePath>();
  const ordered: CratePath[] = [];
  const visit = (from: number, end: number, depth: number, parent?: CratePath) => {
    cap(depth, 128, "path depth");
    for (let i = from; i < end;) {
      const id = ids[i];
      if (id < 0 || id >= pathCount || byId.has(id)) invalid("invalid path index");
      const path: CratePath = { name: token(Math.abs(elements[i])), attribute: elements[i] < 0, parent, fields: new Map(), kind: 0 };
      ordered.push(path);
      byId.set(id, path);
      const jump = jumps[i];
      const next = jump > 0 ? i + jump : jump === -1 ? end : i + 1;
      if (jump < -2 || next > end || (jump >= 0 && next >= end) || (jump === -2 && next !== end)) invalid("invalid path jump");
      if (jump > 0 || jump === -1) {
        if (next <= i + 1) invalid("empty path subtree");
        visit(i + 1, next, depth + 1, path);
      }
      i = next;
    }
  };
  visit(0, items, 0);
  const specs = get("SPECS");
  const entries = count(specs);
  const refs = integers(specs, entries);
  const starts = integers(specs, entries);
  const types = integers(specs, entries);
  specs.end();
  for (let i = 0; i < entries; i++) {
    const path = byId.get(refs[i]);
    const fields = sets.get(starts[i]);
    if (!path || path.kind || !fields || types[i] <= 0) invalid("invalid spec");
    path.kind = types[i];
    path.fields = fields;
  }
  if (ordered[0]?.kind !== 7) invalid("missing root");
  return { ordered, data, integers, token, strings, charge };
}

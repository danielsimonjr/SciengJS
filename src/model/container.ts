import { createHash } from "node:crypto";
import { inflateSync } from "node:zlib";
import { limitError, RenderError } from "../errors.ts";
import type { ModelLimits } from "../limits.ts";
import { writeModelJson } from "./json.ts";
import { count as integer, object as fields, type Fields } from "./fields.ts";

const magic = [137, 83, 67, 78, 71, 13, 10, 26];
const align = (n: number) => Math.ceil(n / 64) * 64;
const checksum = (bytes: Uint8Array) => "sha256:" + createHash("sha256").update(bytes).digest("hex");
const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const widths = new Map(Object.entries({
  bool: 1, int8: 1, uint8: 1, int16: 2, uint16: 2, int32: 4, uint32: 4, float32: 4, int64: 8, uint64: 8, float64: 8,
}));

function check(valid: unknown, message: string): asserts valid {
  if (!valid) throw new RenderError("E_INPUT", "SCNG: " + message);
}

function memory(): never {
  throw limitError("maxArrayBytes", "SCNG exceeds maxArrayBytes");
}

function reference(value: unknown): value is Fields {
  return fields(value) && ["offset", "length", "decodedLength"].every(key => Object.hasOwn(value, key));
}

// The model scanner has already excluded cycles. Keep deep unknown fields off the call stack.
function walk(model: unknown, visit: (node: Fields) => boolean) {
  const stack = [model];
  while (stack.length) {
    const node = stack.pop();
    if (Array.isArray(node)) {
      for (const item of node) if (item && typeof item === "object") stack.push(item);
    } else if (fields(node) && visit(node)) {
      for (const key of Object.keys(node)) {
        const item = node[key];
        if (item && typeof item === "object") stack.push(item);
      }
    }
  }
}

interface Field {
  offset: number;
  width: number;
  bool: boolean;
}

/** The size and interpretation of one known reference, before allocation. */
export interface ChunkUse {
  length: number;
  width: number;
  bool?: boolean;
  maskBits?: number;
  strings?: number;
  bytes?: object;
  record?: { stride: number; fields: Field[] };
}

function count(shape: unknown, limits: ModelLimits): number {
  check(Array.isArray(shape), "missing shape");
  if (shape.length > 32) throw limitError("maxArrayRank", "SCNG rank exceeds 32");
  let product = 1n;
  for (const dim of shape) {
    if (integer(dim) > limits.maxArrayDim) throw limitError("maxArrayDim", "SCNG dimension exceeds maxArrayDim");
    product *= BigInt(dim);
  }
  if (product > BigInt(limits.maxArrayElements)) throw limitError("maxArrayElements", "SCNG exceeds maxArrayElements");
  check(product > 0n, "empty arrays use inline values");
  return Number(product);
}

function single(value: unknown): unknown {
  check(Array.isArray(value) && value.length === 1, "expected a single run");
  return value[0];
}

/** Collect known payloads. The model scanner can mark subtrees that only need physical checks. */
export function collectChunkUses(model: unknown, limits: ModelLimits, skip?: (value: object) => boolean): Map<object, ChunkUse> {
  const uses = new Map<object, ChunkUse>();
  const columns = new Set<object>();
  const dropped = new Set<object>();
  function add(ref: unknown, use: ChunkUse) {
    check(reference(ref) && !uses.has(ref), "invalid or repeated reference");
    if (uses.size >= limits.maxChunks) throw limitError("maxChunks", "SCNG exceeds maxChunks");
    uses.set(ref, use);
  }
  walk(model, node => {
    if (dropped.has(node) || skip?.(node)) return false;
    if (node.type === "core:opaque" && fields(node.props) && Object.hasOwn(node.props, "chunk")) {
      const chunk = node.props.chunk;
      check(reference(chunk), "invalid opaque chunk reference");
      add(chunk, { length: integer(chunk.decodedLength, 1), width: 1 });
    }
    if (node.type === "core:embed" && fields(node.source) && fields(node.root) &&
        (Object.hasOwn(node.source, "text") || Object.hasOwn(node.source, "range"))) {
      // Check a dropped root exactly once, even if it contains nested embeds.
      dropped.add(node.root);
      walk(node.root, child => {
        check(!reference(child), "chunk in a source-backed embed");
        return true;
      });
    }
    if (Object.hasOwn(node, "recordChunks")) {
      const entries = node.type === "core:table" ? node.children : node.columns;
      check(Array.isArray(node.recordChunks) && Array.isArray(entries), "invalid record table");
      const records = new Map<number, ChunkUse>();
      for (const item of entries) {
        const col = fields(item) && item.type === "data:column" && fields(item.props) ? item.props.values : item;
        if (!fields(col) || !fields(col.chunks) || !Object.hasOwn(col.chunks, "record")) continue;
        const index = integer(col.chunks.record);
        const stride = integer(col.chunks.byteStride, 1);
        const offset = integer(col.chunks.byteOffset);
        const width = typeof col.dtype === "string" && widths.get(col.dtype);
        check(width && offset <= stride - width && index < node.recordChunks.length, "invalid record field");
        const length = count(col.shape, limits) * stride;
        let use = records.get(index);
        if (!use) {
          use = { length, width: 1, record: { stride, fields: [] } };
          records.set(index, use);
          add(node.recordChunks[index], use);
        }
        check(use.record?.stride === stride && use.length === length, "inconsistent record layout");
        use.width = Math.max(use.width, width);
        use.record.fields.push({ offset, width, bool: col.dtype === "bool" });
        columns.add(col);
      }
      check(records.size === node.recordChunks.length, "unused record");
      for (const use of records.values()) {
        let end = 0;
        for (const field of use.record!.fields.sort((a, b) => a.offset - b.offset)) {
          check(field.offset >= end, "overlapping record fields");
          end = field.offset + field.width;
        }
      }
    }
    if (!Object.hasOwn(node, "dtype") || !Object.hasOwn(node, "shape")) return true;
    if (Object.hasOwn(node, "grid")) throw new RenderError("E_UNSUPPORTED", "SCNG grid");
    if (fields(node.mask)) {
      const n = count(node.shape, limits);
      add(single(node.mask.chunks), { width: 1, length: Math.ceil(n / 8), maskBits: n });
    }
    if (!Object.hasOwn(node, "chunks")) return true;
    check(!Object.hasOwn(node, "values"), "both chunks and values");
    if (columns.has(node)) return true;
    const n = count(node.shape, limits);
    if (node.dtype === "string") {
      check(fields(node.chunks), "invalid string layout");
      const { offsets, bytes } = node.chunks;
      const use: ChunkUse = { length: (n + 1) * 4, width: 4, strings: n };
      if (bytes !== undefined) {
        check(reference(bytes), "invalid string bytes");
        const length = integer(bytes.decodedLength, 1);
        if (length > 0xffffffff) memory();
        add(bytes, { length, width: 1 });
        use.bytes = bytes;
      }
      add(offsets, use);
    } else {
      const width = typeof node.dtype === "string" && widths.get(node.dtype);
      if (!width) throw new RenderError("E_UNSUPPORTED", "SCNG array type");
      add(single(node.chunks), { width, length: n * width, bool: node.dtype === "bool" });
    }
    return true;
  });
  return uses;
}

function decodeText(bytes: Uint8Array): string {
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  try {
    return decoder.decode(bytes);
  } catch {
    // Locate the first bad sequence only on the error path.
    const probe = new TextDecoder("utf-8", { fatal: true });
    let i = 0;
    try {
      // Process complete blocks first, then inspect the failed block byte by byte.
      const block = 16384;
      for (; i + block <= bytes.length; i += block) {
        try {
          probe.decode(bytes.subarray(i, i + block), { stream: true });
        } catch {
          i = Math.max(0, i - 4);
          while (i && (bytes[i] & 192) === 128) i--;
          break;
        }
      }
      for (; i < bytes.length; i++) probe.decode(bytes.subarray(i, i + 1), { stream: true });
      probe.decode();
    } catch {
      // i points at the invalid byte or the end of a truncated sequence.
    }
    throw new RenderError("E_INPUT", "SCNG invalid UTF-8 at offset " + (64 + i));
  }
}

function header(input: Uint8Array, limits: ModelLimits) {
  if (input.length > limits.maxArrayBytes) memory();
  check(input.length >= 64 && magic.every((b, i) => input[i] === b), "bad signature or short header");
  const h = view(input);
  if (h.getUint16(8, true) !== 0 || h.getUint16(10, true) !== 1) {
    const version = h.getUint16(8, true) + "." + h.getUint16(10, true);
    throw Object.assign(new RenderError("E_UNSUPPORTED", "SCNG container version " + version + ", expected 0.1"), { rule: "version" });
  }
  check(h.getUint32(12, true) === 0, "unexpected flag");
  const u64 = (i: number) => h.getBigUint64(i, true);
  const start = u64(32);
  check(u64(16) === 64n && 64n + u64(24) === start && start % 64n === 0n, "invalid JSON region");
  check(start + u64(40) === BigInt(input.length) && !u64(48) && !u64(56), "invalid binary or trailer region");
  if (u64(24) > BigInt(limits.maxModelBytes)) throw limitError("maxModelBytes", "SCNG exceeds maxModelBytes");
  let end = Number(start);
  while (end > 64 && input[end - 1] === 32) end--;
  check(Number(start) - end < 64 && end > 64 && input[end - 1] === 125, "bad JSON padding");
  const text = decodeText(input.subarray(64, end));
  check(!text.startsWith("\uFEFF"), "unexpected BOM");
  return { start: Number(start), text };
}

interface Segment {
  ref: Fields;
  offset: number;
  length: number;
  use?: ChunkUse;
  compressed?: boolean;
  copy?: boolean;
}

function encoding(input: Uint8Array, part: Segment, use: ChunkUse) {
  const { ref, length, offset } = part;
  check(ref.decodedLength === use.length, "decoded length disagrees with array");
  check(ref.endian === undefined || ref.endian === "big" || ref.endian === "little", "invalid endian");
  check(typeof ref.checksum === "string" && /^sha256:[0-9a-f]{64}$/.test(ref.checksum), "invalid checksum");
  check(Array.isArray(ref.codecs), "missing codecs");
  if (ref.codecs.length) {
    const codec = ref.codecs[0];
    if (ref.codecs.length !== 1 || !fields(codec) || codec.name !== "deflate" || Object.keys(codec).length !== 1) {
      throw new RenderError("E_UNSUPPORTED", "SCNG codec");
    }
    part.compressed = true;
  } else {
    check(length === use.length, "uncompressed length mismatch");
    part.copy = use.width > 1 && (ref.endian === "big" || (input.byteOffset + offset) % use.width !== 0);
  }
}

function segments(model: unknown, input: Uint8Array, start: number, uses: Map<object, ChunkUse>, limits: ModelLimits) {
  const parts: Segment[] = [];
  walk(model, ref => {
    if (!reference(ref)) return true;
    if (parts.length >= limits.maxChunks) throw limitError("maxChunks", "SCNG exceeds maxChunks");
    if (Object.hasOwn(ref, "grid")) throw new RenderError("E_UNSUPPORTED", "SCNG grid");
    const offset = integer(ref.offset);
    const length = integer(ref.length, 1);
    integer(ref.decodedLength, 1);
    check(offset % 64 === 0 && offset <= input.length - length, "chunk outside region or unaligned");
    parts.push({ ref, offset, length, use: uses.get(ref) });
    return true;
  });
  let end = start;
  let chargedBytes = input.length;
  let known = 0;
  for (const part of parts.sort((a, b) => a.offset - b.offset)) {
    const { offset, length, use } = part;
    check(offset === end, "gap or overlap at offset " + end);
    end = align(offset + length);
    for (let i = offset + length; i < end; i++) check(input[i] === 0, "invalid padding at offset " + i);
    if (!use) continue;
    known++;
    encoding(input,part,use);
    if (part.compressed || part.copy) chargedBytes += use.length;
    chargedBytes += (use.strings ?? 0) * 96;
    if (chargedBytes > limits.maxArrayBytes) memory();
  }
  check(end === input.length && known === uses.size, "incomplete chunk coverage");
  return { parts, chargedBytes };
}

function inflate(stored: Uint8Array, length: number): Uint8Array {
  try {
    // The type declarations omit the result variant for info: true.
    const result = inflateSync(stored, { info: true, maxOutputLength: length }) as unknown as {
      buffer: Uint8Array; engine: { bytesWritten: number };
    };
    check(result.engine.bytesWritten === stored.length && result.buffer.length === length, "deflate length mismatch");
    return result.buffer;
  } catch (error) {
    if (error instanceof RangeError) memory();
    throw new RenderError("E_INPUT", "SCNG invalid deflate stream");
  }
}

function swap(data: Uint8Array, offset: number, width: number) {
  for (let i = offset, j = offset + width - 1; i < j; i++, j--) {
    const byte = data[i];
    data[i] = data[j];
    data[j] = byte;
  }
}

function decode(input: Uint8Array, part: Segment, use: ChunkUse) {
  const stored = input.subarray(part.offset, part.offset + part.length);
  let bytes = part.compressed ? inflate(stored, use.length) : stored;
  check(part.ref.checksum === checksum(bytes), "checksum mismatch");
  const big = part.ref.endian === "big";
  if (part.copy) bytes = new Uint8Array(bytes);
  if (use.record) {
    for (let i = 0; i < bytes.length; i += use.record.stride) {
      for (const field of use.record.fields) {
        if (field.bool) check(bytes[i + field.offset] <= 1, "invalid record boolean");
        if (big && field.width > 1) swap(bytes, i + field.offset, field.width);
      }
    }
  } else if (big && use.width > 1) {
    for (let i = 0; i < bytes.length; i += use.width) swap(bytes, i, use.width);
  }
  if (use.bool) check(bytes.every(v => v <= 1), "invalid boolean");
  if (use.maskBits && use.maskBits % 8) check(bytes[bytes.length - 1] < 2 ** (use.maskBits % 8), "invalid mask tail");
  return bytes;
}

function checkStrings(bytes: Uint8Array, data: Uint8Array) {
  const offsets = view(bytes);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let start = 0;
  check(offsets.getUint32(0, true) === 0, "string offsets must start at zero");
  for (let i = 4; i < bytes.length; i += 4) {
    const end = offsets.getUint32(i, true);
    check(start <= end && end <= data.length, "invalid string offset");
    try {
      decoder.decode(data.subarray(start, end));
    } catch {
      throw new RenderError("E_INPUT", "SCNG invalid string bytes");
    }
    start = end;
  }
  check(start === data.length, "unused string bytes");
}

type Scan<T> = (text: string) => { model: T; uses: Map<object, ChunkUse> };

/** Check the complete byte layout and memory cost before decoding any known chunk. */
export function readContainer<T>(input: Uint8Array, limits: ModelLimits, scan: Scan<T>) {
  const { start, text } = header(input, limits);
  const { model, uses } = scan(text);
  check(fields(model), "expected a JSON object");
  const { parts, chargedBytes } = segments(model, input, start, uses, limits);
  const chunks = new Map<object, Uint8Array>();
  try {
    for (const part of parts) {
      if (part.use) chunks.set(part.ref, decode(input, part, part.use));
    }
    for (const [ref, use] of uses) {
      if (use.strings) checkStrings(chunks.get(ref)!, use.bytes ? chunks.get(use.bytes)! : new Uint8Array());
    }
  } catch (error) {
    if (error instanceof RangeError) memory();
    throw error;
  }
  // Record only the physical extents here. A future codec must never stop
  // the reader. The digest can request a known encoding later (R9-07).
  const deferred = new Map<object, Segment>();
  for (const part of parts) if (!part.use) deferred.set(part.ref,part);
  function digestChunk(ref: object, width: number, length: number) {
    const extent = deferred.get(ref);
    if (!extent || ![1,2,4,8].includes(width) || length > limits.maxArrayBytes - chargedBytes ||
        length % width !== 0) return undefined;
    const part = { ...extent };
    const use = { length, width };
    encoding(input,part,use);
    return decode(input,part,use);
  }
  return { model, chunks, chargedBytes, digestChunk, binaryBytes: input.length - start };
}

/** Fill the references of a private tree in map order. The output passes the reader before return. */
export function writeContainer<T>(model: T, chunks: ReadonlyMap<object, Uint8Array>, limits: ModelLimits, scan: Scan<T>): Uint8Array {
  if (chunks.size > limits.maxChunks) throw limitError("maxChunks", "SCNG exceeds maxChunks");
  let size = 0;
  for (const [ref, bytes] of chunks) {
    check(fields(ref) && bytes.length > 0, "empty chunk");
    size += align(bytes.length);
    if (size > limits.maxArrayBytes) memory();
    ref.offset = 0;
    ref.length = ref.decodedLength = bytes.length;
    ref.codecs = [];
    ref.checksum = checksum(bytes);
  }
  let start = 0;
  let text: string;
  for (;;) {
    text = writeModelJson(model);
    const padded = align(Buffer.byteLength(text));
    if (padded > limits.maxModelBytes) throw limitError("maxModelBytes", "SCNG exceeds maxModelBytes");
    if (64 + padded === start) break;
    start = 64 + padded;
    if (start + size > limits.maxArrayBytes) memory();
    let offset = start;
    for (const [ref, bytes] of chunks) {
      (ref as Fields).offset = offset;
      offset += align(bytes.length);
    }
  }
  let output: Uint8Array;
  try {
    output = new Uint8Array(start + size);
  } catch (error) {
    if (error instanceof RangeError) memory();
    throw error;
  }
  output.set(magic);
  const h = view(output);
  h.setUint16(10, 1, true);
  h.setBigUint64(16, 64n, true);
  h.setBigUint64(24, BigInt(start - 64), true);
  h.setBigUint64(32, BigInt(start), true);
  h.setBigUint64(40, BigInt(size), true);
  output.fill(32, 64, start);
  new TextEncoder().encodeInto(text, output.subarray(64, start));
  for (const [ref, bytes] of chunks) output.set(bytes, (ref as Fields).offset as number);
  readContainer(output, limits, scan);
  return output;
}

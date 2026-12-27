import { Buffer } from "node:buffer";
import { limitError } from "../../../src/errors.ts";
import { modelLimits } from "../../../src/limits.ts";
import { collectChunkUses, writeContainer } from "../../../src/model/container.ts";
import { invalid, object, type Fields } from "../../../src/model/fields.ts";
import { streamModelJson, writeModelJson } from "../../../src/model/json.ts";
import { readNumber, type NumericType } from "../../../src/model/numbers.ts";
import { readModel, readModelContainer } from "../../../src/model/reader.ts";
import type { Vocabulary } from "../../../src/model/vocabulary.ts";

const limits = modelLimits();
type Chunks = Map<object, Uint8Array>;
const width = new Map(Object.entries({
  bool: 1, uint8: 1, int8: 1, uint16: 2, int16: 2, uint32: 4, int32: 4, float32: 4, float64: 8,
}));

function jsonBytes(value: unknown) {
  let bytes = 0;
  streamModelJson(value, part => { bytes += Buffer.byteLength(part); });
  return bytes;
}

// The binary reader checks the layout. Check the original values before conversion can truncate them.
function numbers(dtype: string, values: unknown[], size: number) {
  const bytes = Buffer.alloc(size);
  for (let i = 0; i < values.length; i++) {
    const value = values[i];
    if (dtype === "bool") {
      if (typeof value !== "boolean") invalid("expected boolean");
      bytes[i] = Number(value);
      continue;
    }
    const n = Number(readNumber(dtype as NumericType, value));
    switch (dtype) {
      case "int8": bytes.writeInt8(n, i); break;
      case "uint8": bytes.writeUInt8(n, i); break;
      case "int16": bytes.writeInt16LE(n, 2 * i); break;
      case "uint16": bytes.writeUInt16LE(n, 2 * i); break;
      case "int32": bytes.writeInt32LE(n, 4 * i); break;
      case "uint32": bytes.writeUInt32LE(n, 4 * i); break;
      case "float32": bytes.writeFloatLE(n, 4 * i); break;
      case "float64": bytes.writeDoubleLE(n, 8 * i); break;
    }
  }
  return bytes;
}

function pack(array: Fields, chunks: Chunks): Fields {
  const { values, ...binary } = array;
  if (!Array.isArray(values) || !values.length) return array;
  if (array.chunks !== undefined) invalid("mixed array storage");
  const inline = jsonBytes(array);
  if (inline <= 128) return array;
  const dtype = String(array.dtype);
  const step = width.get(dtype);
  if (!step && dtype !== "string") invalid("unsupported probe array type");
  const size = step ? values.length * step : (values.length + 1) * 4;
  if (inline <= limits.maxInlineBytes && inline <= size + 128) return array;
  if (size > limits.maxArrayBytes) throw limitError("maxArrayBytes", "probe too large");

  const parts: Chunks = new Map();
  let payload = 0;
  function chunk(bytes: Uint8Array) {
    // A conservative offset length keeps a marginal vector inline. The writer sets the real fields.
    const ref = { offset: limits.maxArrayBytes, length: bytes.length, decodedLength: bytes.length,
      codecs: [], checksum: "sha256:" + "0".repeat(64) };
    parts.set(ref, bytes);
    payload += bytes.length;
    return ref;
  }

  if (dtype === "string") {
    const offsets = Buffer.alloc(size);
    let end = 0;
    for (const [i, s] of values.entries()) {
      if (typeof s !== "string") invalid("expected string");
      end += Buffer.byteLength(s);
      if (end + size > limits.maxArrayBytes) throw limitError("maxArrayBytes", "probe too large");
      offsets.writeUInt32LE(end, (i + 1) * 4);
    }
    const offsetsRef = chunk(offsets);
    binary.chunks = end ? { offsets: offsetsRef, bytes: chunk(Buffer.from(values.join(""))) } : { offsets: offsetsRef };
  } else {
    binary.chunks = [chunk(numbers(dtype, values, size))];
  }
  if (array.mask !== undefined) {
    if (!Array.isArray(array.mask) || array.mask.length !== values.length) invalid("invalid mask length");
    const mask = Buffer.alloc(Math.ceil(values.length / 8));
    for (const [i, bit] of array.mask.entries()) {
      if (typeof bit !== "boolean") invalid("invalid mask bit");
      if (bit) mask[i >> 3] |= 1 << (i % 8);
    }
    binary.mask = { chunks: [chunk(mask)] };
  }
  if (inline <= limits.maxInlineBytes && inline <= jsonBytes(binary) + payload) return array;
  for (const [ref, bytes] of parts) chunks.set(ref, bytes);
  return binary;
}

export function measure(doc: any, registry: Record<string, Vocabulary>): { json: number; arrays: number } {
  const chunks: Chunks = new Map();
  // Only copy the path to a changed prop. The SCNG writer edits its chunk descriptors in place.
  function element(node: any): any {
    let out = node;
    for (const [key, value] of Object.entries(node.props ?? {})) {
      if (!object(value) || !Object.hasOwn(value, "dtype")) continue;
      const packed = pack(value, chunks);
      if (packed !== value) {
        if (out === node) out = { ...node, props: { ...node.props } };
        out.props[key] = packed;
      }
    }
    if (node.children) out = { ...out, children: node.children.map(element) };
    if (node.levels) out = { ...out, levels: node.levels.map((l: any) => ({ ...l, node: element(l.node) })) };
    if (node.root) out = { ...out, root: element(node.root) };
    return out;
  }
  const model = { ...doc, root: element(doc.root) };
  if (!chunks.size) {
    const text = writeModelJson(model);
    readModel(text, {}, registry);
    return { json: Buffer.byteLength(text), arrays: 0 };
  }
  const wire = writeContainer(model, chunks, limits, () => ({ model, uses: collectChunkUses(model, limits) }));
  const result = readModelContainer(wire, {}, registry);
  if (result.chunks.size !== chunks.size) invalid("unread probe chunk");
  // The size gate counts canonical text and payloads, excluding the file header and alignment.
  let arrays = 0;
  for (const data of result.chunks.values()) arrays += data.byteLength;
  return { json: jsonBytes(result.model), arrays };
}

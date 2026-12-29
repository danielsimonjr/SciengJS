import { createHash } from "node:crypto";
import { isRenderError } from "../errors.ts";
import { object, own, type Fields } from "./fields.ts";
import { streamModelJson } from "./json.ts";
import { readNumber, numberValue, type NumericType } from "./numbers.ts";
import type { Checked, Element, Model } from "./reader.ts";
import { BASE, CORE } from "./vocabulary.ts";

type Input = Checked & {
  chunks?: ReadonlyMap<object, Uint8Array>;
  chargedBytes?: number;
  records?: WeakMap<object, object>;
  digestChunk?: (ref: object, width: number, length: number) => Uint8Array | undefined;
};
type Scope = { doc: Model; ids: Set<string>; parent?: Scope };
const unavailable = Symbol("unchecked array");
const widths = new Map(Object.entries({
  int8: 1, uint8: 1, bool: 1, int16: 2, uint16: 2, int32: 4, uint32: 4,
  int64: 8, uint64: 8, float32: 4, float64: 8, string: 4,
}));

function bytes(input: Input, ref: unknown, width = 1): Uint8Array {
  if (!object(ref)) throw unavailable;
  const known = input.chunks?.get(ref);
  if (known) return known;
  const length = ref.decodedLength;
  if (typeof length !== "number" || !Number.isSafeInteger(length) || length <= 0) throw unavailable;
  const charge = (input.chargedBytes ?? 0) + length;
  if (charge > input.limits.maxArrayBytes) throw unavailable;
  input.chargedBytes = charge;
  const result = input.digestChunk?.(ref,width,length);
  if (!result) throw unavailable;
  return result;
}

function digest(data: Uint8Array): string {
  return "sha256:" + createHash("sha256").update(data).digest("hex");
}

function view(data: Uint8Array): DataView {
  return new DataView(data.buffer, data.byteOffset, data.byteLength);
}

function put(out: DataView, at: number, dtype: string, value: unknown): void {
  if (dtype === "bool") {
    if (typeof value !== "boolean") throw unavailable;
    out.setUint8(at, Number(value));
    return;
  }
  const n = readNumber(dtype as NumericType, value);
  switch (dtype) {
    case "int8": case "uint8": out.setUint8(at, Number(n)); break;
    case "int16": case "uint16": out.setUint16(at, Number(n), true); break;
    case "int32": case "uint32": out.setUint32(at, Number(n), true); break;
    case "int64": case "uint64": out.setBigUint64(at, BigInt(n), true); break;
    case "float32": out.setFloat32(at, Number(n), true); break;
    case "float64": out.setFloat64(at, Number(n), true); break;
  }
}

// Each pass uses bounded storage, independent of the number of values.
function strings(input: Input, a: Fields, n: number, valid: (i: number) => boolean): string {
  const chunks = object(a.chunks) ? a.chunks : undefined;
  const offsets = chunks && view(bytes(input, chunks.offsets,4));
  const data = chunks?.bytes ? bytes(input, chunks.bytes) : new Uint8Array();
  if (offsets && (offsets.byteLength !== (n + 1) * 4 || offsets.getUint32(0,true) !== 0 ||
      offsets.getUint32(n * 4,true) !== data.length)) throw unavailable;
  function item(i: number): string | Uint8Array {
    if (!valid(i)) return "";
    if (offsets) return data.subarray(offsets.getUint32(i * 4, true), offsets.getUint32(i * 4 + 4, true));
    const value = (a.values as unknown[])[i];
    if (typeof value !== "string") throw unavailable;
    return value;
  }
  const hash = createHash("sha256");
  const buffer = Buffer.alloc(16384);
  let size = 0;
  for (let i = 0; i <= n; i++) {
    const at = (i * 4) % buffer.length;
    buffer.writeUInt32LE(size, at);
    if (at + 4 === buffer.length || i === n) hash.update(buffer.subarray(0, at + 4));
    if (i < n) size += Buffer.byteLength(item(i));
    if (size > 0xffffffff || size > input.limits.maxArrayBytes) throw unavailable;
  }
  for (let i = 0; i < n; i++) hash.update(item(i));
  return "sha256:" + hash.digest("hex");
}

function arrayInput(a: Fields, input: Input): Fields {
  const type = a.dtype;
  const width = typeof type === "string" && widths.get(type);
  if (!width || (a.layout !== undefined && a.layout !== "dense") || !Array.isArray(a.shape)) throw unavailable;
  const out: Fields = Object.assign(Object.create(null), a);
  delete out.chunks;
  out.layout = "dense";
  out.unit ??= null;
  out.fill ??= null;
  out.mask ??= null;
  if (type !== "bool" && type !== "string") {
    out.scale ??= 1;
    out.offset ??= type === "int64" || type === "uint64" ? "0" : 0;
  }
  if (type === "float32" && a.fill !== undefined) out.fill = numberValue(type, readNumber(type,a.fill));
  let n = 1;
  for (const dim of a.shape) {
    if (!Number.isSafeInteger(dim) || dim < 0) throw unavailable;
    n *= dim;
  }
  if (!Number.isSafeInteger(n)) throw unavailable;
  let mask: Uint8Array | undefined;
  if (Array.isArray(a.mask)) {
    if (a.mask.length !== n) throw unavailable;
    mask = new Uint8Array(Math.ceil(n / 8));
    for (let i = 0; i < n; i++) if (a.mask[i]) mask[i >> 3] |= 1 << (i & 7);
  } else if (object(a.mask) && Array.isArray(a.mask.chunks)) mask = bytes(input,a.mask.chunks[0]);
  if (mask && mask.length !== Math.ceil(n / 8)) throw unavailable;
  if (mask) out.mask = digest(mask);
  if (a.values === undefined && a.chunks === undefined) return out;
  if (n * width > input.limits.maxArrayBytes || (a.values !== undefined && (!Array.isArray(a.values) || a.values.length !== n))) throw unavailable;
  const valid = (i: number) => !mask || (mask[i >> 3] & (1 << (i & 7))) !== 0;
  if (type === "string") {
    if (!Array.isArray(a.values) && !object(a.chunks)) throw unavailable;
    out.values = strings(input,a,n,valid);
    return out;
  }
  const values = Array.isArray(a.values) ? a.values : undefined;
  const record = input.records?.get(a);
  const stride = record ? Number((a.chunks as Fields).byteStride) : width;
  const offset = record ? Number((a.chunks as Fields).byteOffset) : 0;
  const data = record ? bytes(input,record) : Array.isArray(a.chunks) ? bytes(input,a.chunks[0],width) : undefined;
  if (!values && data?.length !== n * stride) throw unavailable;
  if (data && !mask && !record) {
    // Feed unchanged spans directly to the hash. Only NaNs need new bytes.
    if (type !== "float32" && type !== "float64") out.values = digest(data);
    else {
      const hash = createHash("sha256");
      const raw = view(data);
      const block = new Uint8Array(65536);
      const target = view(block);
      for (let start = 0; start < data.length; start += block.length) {
        const part = data.subarray(start,start + block.length);
        let copied = false;
        for (let i = 0; i < part.length; i += width) {
          const v = width === 4 ? raw.getFloat32(start + i,true) : raw.getFloat64(start + i,true);
          if (!Number.isNaN(v)) continue;
          if (!copied) block.set(part);
          copied = true;
          if (width === 4) target.setUint32(i,0x7fc00000,true);
          else target.setBigUint64(i,0x7ff8000000000000n,true);
        }
        hash.update(copied ? block.subarray(0,part.length) : part);
      }
      out.values = "sha256:" + hash.digest("hex");
    }
    return out;
  }
  const hash = createHash("sha256");
  const buffer = new Uint8Array(Math.min(16384, n * width));
  const target = view(buffer);
  for (let i = 0; i < n; i++) {
    const at = i * width % buffer.length;
    if (!valid(i)) {
      if (a.fill === undefined) buffer.fill(0, at, at + width);
      else put(target, at, type, a.fill);
    } else if (values) put(target, at, type, values[i]);
    else for (let j = 0; j < width; j++) buffer[at + j] = data![i * stride + offset + j];
    if (type === "float32" && Number.isNaN(target.getFloat32(at,true))) target.setUint32(at,0x7fc00000,true);
    if (type === "float64" && Number.isNaN(target.getFloat64(at,true))) target.setBigUint64(at,0x7ff8000000000000n,true);
    if (at + width === buffer.length || i + 1 === n) hash.update(buffer.subarray(0,at + width));
  }
  out.values = "sha256:" + hash.digest("hex");
  return out;
}

function pair(scope: Scope, name: string): [string,string] {
  const colon = name.indexOf(":");
  const prefix = name.slice(0,colon);
  const id = own(scope.doc.vocabularies,prefix)?.id ?? prefix;
  return [String(id),name.slice(colon + 1)];
}

function reference(scope: Scope, ref: unknown): void {
  if (typeof ref === "string") scope.ids.add(ref);
  if (object(ref) && typeof ref.id === "string") {
    let target: Scope | undefined = scope;
    for (let n = Number(ref.up); n > 0 && target; n--) target = target.parent;
    target?.ids.add(ref.id);
  }
}

const REF_PROPS_CACHE = new WeakMap<object, readonly string[]>();

function refPropsOf(definition: { props?: Record<string, unknown> } | undefined): readonly string[] {
  const props = definition?.props;
  if (!props) return [];
  let cached = REF_PROPS_CACHE.get(props);
  if (cached === undefined) {
    const refs: string[] = [];
    for (const key in props) {
      if (props[key] === "ref") refs.push(key);
    }
    cached = refs;
    REF_PROPS_CACHE.set(props, cached);
  }
  return cached;
}

// Only references in the meaning tree and its source levels decide which ids enter.
// Do this pass before the writer so that backward and forward links have one rule.
function scopes(input: Input, root: Element): WeakMap<object, Scope> {
  const known = new WeakMap<object, Scope>();
  const first: Scope = { doc: input.model, ids: new Set() };
  const stack = [{ node: root, scope: first }];
  while (stack.length) {
    const { node, scope } = stack.pop()!;
    const nodeType = node.type;
    const colon = nodeType.indexOf(":");
    const prefix = nodeType.slice(0, colon);
    const kind = nodeType.slice(colon + 1);
    const vocabEntry = own(scope.doc.vocabularies, prefix);
    const id = String(vocabEntry?.id ?? prefix);
    if (id !== "core" && vocabEntry?.required !== true) continue;
    known.set(node, scope);
    if (nodeType === "core:table" && Array.isArray(node.recordChunks)) {
      const children = node.children;
      if (children !== undefined) {
        for (let i = 0; i < children.length; i++) {
          const column = children[i]!.props?.values;
          if (object(column) && object(column.chunks) && typeof column.chunks.record === "number") {
            input.records?.set(column, node.recordChunks[column.chunks.record]);
          }
        }
      }
    }
    const vocab = id === "core" ? CORE : (own(BASE, id) ?? own(input.registry, id));
    const definition = own(vocab?.kinds, kind);
    const refs = refPropsOf(definition);
    if (refs.length > 0 && node.props !== undefined) {
      for (let i = 0; i < refs.length; i++) reference(scope, own(node.props, refs[i]!));
    }
    if (nodeType === "core:comment") reference(scope, node.at);
    const ends = node.ends;
    if (ends !== undefined) {
      for (let i = 0; i < ends.length; i++) {
        const end = ends[i]!;
        reference(scope, end.ref);
        if (Array.isArray(end.path)) {
          for (let j = 0; j < end.path.length; j++) reference(scope, end.path[j]);
        }
      }
    }
    const levels = node.levels;
    if (levels !== undefined) {
      for (let i = 0; i < levels.length; i++) {
        const level = levels[i]!;
        if (level.origin === "source") {
          reference(scope, (level as Fields).view);
          stack.push({ node: level.node, scope });
        }
      }
    }
    const children = node.children;
    if (children !== undefined) {
      for (let i = 0; i < children.length; i++) {
        const child = children[i]!;
        if (child.derived !== true) stack.push({ node: child, scope });
      }
    }
    if (nodeType === "core:embed" && object(node.source) && node.source.text === undefined) {
      const doc = node as unknown as Model;
      stack.push({ node: doc.root, scope: { doc, parent: scope, ids: new Set() } });
    }
  }
  return known;
}

function hasAnyKey(obj: Fields): boolean {
  for (const _ in obj) return true;
  return false;
}

function element(node: Element, scope: Scope, input: Input): Fields {
  const out: Fields = Object.create(null);
  const isEmbed = node.type === "core:embed";
  const embedHasSource = isEmbed && object(node.source) && node.source.text !== undefined;
  const isOpaque = node.type === "core:opaque";
  for (const key in node) {
    if (!Object.hasOwn(node, key)) continue;
    if (key === "recordChunks" || key === "position" || key === "derived" || key === "from") continue;
    const value = (node as unknown as Fields)[key];
    if (key === "id" && !scope.ids.has(String(value))) continue;
    if (isEmbed) {
      if (
        key === "scieng" ||
        key === "vocabularies" ||
        key === "losses" ||
        key === "request" ||
        key === "positionEncoding" ||
        (embedHasSource && key === "root") ||
        (!embedHasSource && key === "source")
      ) {
        continue;
      }
    }
    if (key === "type") {
      out.type = pair(scope, node.type);
    } else if (key === "data" && object(value)) {
      const data: Fields = Object.create(null);
      let count = 0;
      for (const name in value) {
        if (!Object.hasOwn(value, name)) continue;
        data[JSON.stringify(pair(scope, name))] = value[name];
        count++;
      }
      if (count > 0) out.data = data;
    } else if (key === "props" && object(value)) {
      const derived = Array.isArray(node.derived) && node.derived.length > 0 ? node.derived : undefined;
      if (derived === undefined && !isOpaque) {
        if (hasAnyKey(value)) out.props = value;
      } else {
        const skip = derived !== undefined ? new Set(derived) : undefined;
        const props: Fields = Object.create(null);
        let count = 0;
        for (const name in value) {
          if (!Object.hasOwn(value, name) || (skip !== undefined && skip.has(name))) continue;
          props[name] = isOpaque && name === "chunk" ? digest(bytes(input, value[name])) : value[name];
          count++;
        }
        if (count > 0) out.props = props;
      }
    } else if (key === "levels" || key === "children") {
      const arr = value as Fields[];
      let kept: Fields[] | undefined;
      for (let i = 0; i < arr.length; i++) {
        const item = arr[i]!;
        const keep = key === "levels" ? item.origin === "source" : item.derived !== true;
        if (!keep) {
          if (kept === undefined) kept = arr.slice(0, i);
        } else if (kept !== undefined) {
          kept.push(item);
        }
      }
      const finalList = kept ?? arr;
      if (finalList.length > 0) out[key] = finalList;
    } else {
      out[key] = value;
    }
  }
  return out;
}

/** Hash a checked meaning tree or the prior lowering that supplies a level.
 * An unknown array encoding in opaque data leaves the cached level unchecked.
 * Only readModelAndDigest supplies an index. Discard it before any edit of the model.
 */
export function modelDigest(input: Input, inputLevel?: Fields, index?: WeakMap<object,string[]>): string | undefined {
  input = { ...input, records: new WeakMap() }; // Each invocation has its own budget for deferred data.
  const root = inputLevel ? inputLevel.node as Element : input.model.root;
  const known = scopes(input,root);
  const hash = createHash("sha256");
  let pending = "";
  try {
    streamModelJson(inputLevel ?? root, part => {
      pending += part;
      if (pending.length >= 16384) {
        hash.update(pending);
        pending = "";
      }
    }, false, value => {
      const scope = known.get(value);
      if (scope) return element(value as Element,scope,input);
      if (object(value) && Object.hasOwn(value,"dtype") && Object.hasOwn(value,"shape")) return arrayInput(value,input);
      return value;
    }, index);
  } catch (error) {
    if (error === unavailable || isRenderError(error)) return undefined;
    throw error;
  }
  return "sha256:" + hash.update(pending).digest("hex");
}

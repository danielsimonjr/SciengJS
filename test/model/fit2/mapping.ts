import { object, type Fields } from "../../../src/model/fields.ts";
import { readNumber, type NumericType } from "../../../src/model/numbers.ts";
import type { Element, Model } from "../../../src/model/reader.ts";
import type { Vocabulary } from "../../../src/model/vocabulary.ts";
import { slots } from "./slots.ts";

const version = { version: "0.1", minVersion: "0.1" };
const vectors = { uint8: Uint8Array, uint32: Uint32Array, float32: Float32Array, float64: Float64Array };

function vocabulary(type: string): Vocabulary {
  const name = "fit" + type;
  const props: Record<string, string> = Object.create(null);
  const columns: Record<string, string> = Object.create(null);
  const types = ["text", "number", "bool"];
  slots[type].forEach((group, i) => {
    for (const field of group.split(" ").filter(Boolean)) {
      props[field] = props[field] ? props[field] + "|" + types[i] : types[i];
      columns[field] = "array";
    }
  });
  if (type === "csv" || type === "tsv") columns.fields = "array:string";
  const children: string[] = [];
  const kinds: Vocabulary["kinds"] = {
    record: { props, children }, list: { props: {}, children }, map: { props: {}, children },
    set: { props: {}, children }, columns: { props: columns },
    scalar: { props: { value: "text|number|bool" } },
    null: { props: {} }, absent: { props: {} }, numeric: { props: { value: "array" } },
    vector: { props: { values: "array" } }, typed: { props: { values: "array" } },
  };
  if (type === "dot") {
    kinds.node = { props, children };
    kinds.edge = { props: { ...props, from: "ref", to: "ref" }, children };
  }
  children.push(...Object.keys(kinds).map(k => name + ":" + k));
  return { name, kinds };
}

function direct(v: unknown) {
  return typeof v === "string" || typeof v === "boolean" || (Number.isFinite(v) && !Object.is(v, -0));
}

function dense(dtype: string, values: unknown[], shape = [values.length]) {
  if (dtype.startsWith("float")) {
    for (let i = 0; i < values.length; i++) {
      const v = values[i];
      if (Object.is(v, -0)) values[i] = "-0";
      else if (!Number.isFinite(v)) values[i] = String(v);
    }
  }
  return { dtype, values, shape, dims: shape.map((_,i) => "_d" + i) };
}

// A rectangular native list can share a dimension without dropping row boundaries.
function vector(items: unknown[]) {
  if (!items.length) return;
  const first = items[0];
  if (Array.isArray(first) && first.length && items.every(x => Array.isArray(x) && x.length === first.length)) {
    const flat = items.flat();
    const dtype = scalarType(flat);
    if (dtype) return dense(dtype, flat, [items.length, first.length]);
  }
  const dtype = scalarType(items);
  return dtype ? dense(dtype, items.slice()) : undefined;
}

function scalarType(items: unknown[]) {
  const kind = typeof items[0];
  if (!items.every(v => typeof v === kind)) return;
  return kind === "string" ? "string" : kind === "boolean" ? "bool" : kind === "number" ? "float64" : undefined;
}

function columns(rows: unknown[], declared: Fields): Fields | undefined {
  if (rows.length < 8 || !rows.every((x): x is Fields => object(x) && x.constructor === Object)) return;
  const first = rows[0];
  const names = Object.keys(first);
  if (!names.length || names.some(k => !Object.hasOwn(declared, k)) || !rows.every(row => Object.keys(row).length === names.length &&
      names.every(key => Object.hasOwn(row, key)))) return;
  const result: Fields = Object.create(null);
  for (const key of names) {
    const column = vector(rows.map(row => row[key]));
    if (!column) return;
    result[key] = column;
  }
  return result;
}

/** Map a native result without passing any of the source bytes to the encoder. */
export function encode(type: string, bytes: number, native: unknown) {
  const vocab = vocabulary(type);
  const prefix = vocab.name + ":";
  function visit(value: unknown, key?: string, role?: string): Element {
    const node: Element = { type: prefix + "record" };
    if (key !== undefined) node.key = key;
    if (value === null || value === undefined) node.type = prefix + (value === null ? "null" : "absent");
    else if (ArrayBuffer.isView(value)) {
      const dtype = value.constructor.name.replace(/Array$/, "").toLowerCase();
      if (!Object.hasOwn(vectors, dtype)) throw Error("unexpected native array " + dtype);
      node.type = prefix + "typed";
      node.props = { values: dense(dtype, Array.from(value as unknown as ArrayLike<number>)) };
    } else if (value instanceof Map || value instanceof Set) {
      node.type = prefix + (value instanceof Map ? "map" : "set");
      node.children = Array.from(value instanceof Map ? value.entries() : value.values(),
        item => visit(item));
    } else if (Array.isArray(value)) {
      const links = type === "dot" && (key === "nodes" || key === "edges");
      const data = vector(value);
      const table = !data && !links && columns(value, vocab.kinds.columns.props);
      if (data) {
        node.type = prefix + "vector";
        node.props = { values: data };
      } else if (table) {
        node.type = prefix + "columns";
        node.props = table;
      } else {
        node.type = prefix + "list";
        if (value.length) node.children = value.map(x => visit(x, undefined, key));
      }
    } else if (object(value)) {
      if (type === "dot" && role === "nodes") {
        node.type = prefix + "node";
        node.id = String(value.id);
      }
      if (type === "dot" && role === "edges") node.type = prefix + "edge";
      for (const [field,v] of Object.entries(value)) {
        if (field === "id" && node.id) continue;
        // YAML keys come from the document. Only named vocabulary fields can be properties.
        if (type !== "yaml" && direct(v)) (node.props ??= Object.create(null))[field] = v;
        else (node.children ??= []).push(visit(v, field));
      }
    } else if (direct(value)) {
      node.type = prefix + "scalar";
      node.props = { value };
    } else if (typeof value === "number" || typeof value === "bigint") {
      node.type = prefix + "numeric";
      node.props = { value: typeof value === "bigint"
        ? dense(value < 0n ? "int64" : "uint64", [String(value)]) : dense("float64", [value]) };
    } else throw Error("unexpected native value " + typeof value);
    return node;
  }
  const root = visit(native);
  root.id = "#root";
  const doc: Model = { scieng: version, vocabularies: {
    [vocab.name]: { ...version, id: vocab.name, required: true },
  }, source: { type, bytes }, root };
  return { doc, registry: { [vocab.name]: vocab } };
}

function unpack(raw: unknown, typed = false) {
  const { values, dtype, shape } = raw as { values: unknown[]; dtype: string; shape: number[] };
  const data = dtype === "string" || dtype === "bool" ? values : values.map(n => readNumber(dtype as NumericType, n));
  if (typed) return new vectors[dtype as keyof typeof vectors](data as number[]);
  if (shape.length === 1) return data;
  return Array.from({ length: shape[0] }, (_,i) => data.slice(i * shape[1], (i+1) * shape[1]));
}

/** Reconstruct only from the checked wire tree, without the reader result or a source lookup. */
export function decode(node: Element): unknown {
  const kind = node.type.split(":")[1];
  const props = node.props ?? {};
  const children = node.children ?? [];
  switch (kind) {
    case "null": return null;
    case "absent": return undefined;
    case "scalar": return props.value;
    case "numeric": return unpack(props.value)[0];
    case "vector": return unpack(props.values);
    case "typed": return unpack(props.values, true);
    case "columns": {
      const cols = Object.entries(props).map(([k,v]) => [k, unpack(v)] as const);
      return Array.from({ length: cols[0][1].length }, (_,i) => Object.fromEntries(cols.map(([k,v]) => [k, v[i]])));
    }
    case "list": return children.map(decode);
    case "set": return new Set(children.map(decode));
    case "map": return new Map(children.map(child => decode(child) as [unknown, unknown]));
    case "node": case "edge": case "record": {
      const record = { ...props, ...Object.fromEntries(children.map(child => [child.key, decode(child)])) };
      if (kind === "node") record.id = node.id;
      return record;
    }
    default: throw Error("no decoder for " + kind);
  }
}

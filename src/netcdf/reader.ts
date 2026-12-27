import type { DatasetVariable } from "../dataset/render.ts";
import { RenderError } from "../errors.ts";
import type { DatasetAttribute, DatasetStructure } from "../structure/types.ts";

/** A checked classic netCDF header and the numeric arrays that it describes. */
export interface NetcdfFile {
  header: DatasetStructure;
  variables: DatasetVariable[];
}

/** A primitive type of a classic file, with the fill value of the netCDF specification. */
interface Primitive {
  name: string;
  size: number;
  fill: number | bigint;
  get: (view: DataView, at: number) => number | bigint;
}

/** The type code is the array index plus one. Types above six need CDF-5. */
const TYPES: Primitive[] = [
  { name: "byte", size: 1, fill: -127, get: (v, i) => v.getInt8(i) },
  { name: "char", size: 1, fill: 0, get: (v, i) => v.getUint8(i) },
  { name: "short", size: 2, fill: -32767, get: (v, i) => v.getInt16(i) },
  { name: "int", size: 4, fill: -2147483647, get: (v, i) => v.getInt32(i) },
  { name: "float", size: 4, fill: 9.969209968386869e36, get: (v, i) => v.getFloat32(i) },
  { name: "double", size: 8, fill: 9.969209968386869e36, get: (v, i) => v.getFloat64(i) },
  { name: "ubyte", size: 1, fill: 255, get: (v, i) => v.getUint8(i) },
  { name: "ushort", size: 2, fill: 65535, get: (v, i) => v.getUint16(i) },
  { name: "uint", size: 4, fill: 4294967295, get: (v, i) => v.getUint32(i) },
  { name: "int64", size: 8, fill: -9223372036854775806n, get: (v, i) => v.getBigInt64(i) },
  { name: "uint64", size: 8, fill: 18446744073709551614n, get: (v, i) => v.getBigUint64(i) },
];

const invalid = (message: string): RenderError => new RenderError("E_INPUT", "netcdf: " + message);
const limit = (message: string): RenderError => new RenderError("E_LIMIT", "netcdf: " + message, { limit: "unregistered" });
const padded = (size: number): number => Math.ceil(size / 4) * 4;

/** An attribute number in a JSON header, without a loss of precision for large integers. */
function numeric(value: number | bigint): string | number {
  if (typeof value === "bigint") return Number.isSafeInteger(Number(value)) ? Number(value) : String(value);
  return Number.isFinite(value) ? value : String(value);
}

/** The data span of a variable. The slab is one record of the variable, or its whole data for a fixed variable. */
interface Span {
  header: DatasetStructure["variables"][number];
  type: Primitive;
  offset: number;
  slab: number;
  record: boolean;
}

/** Makes one view over a checked span. A record can have other variables between two of its slabs. */
function arrayOf(view: DataView, span: Span, stride: number): DatasetVariable {
  const { type, offset, slab, record, header } = span;
  const attribute = (name: string) => header.attributes.find((item) => item.name === name)?.values;
  const fill = attribute("_FillValue")?.[0] ?? numeric(type.fill);
  const missing = new Set(attribute("missing_value"));
  const scale = Number(attribute("scale_factor")?.[0] ?? 1);
  const shift = Number(attribute("add_offset")?.[0] ?? 0);
  const perRecord = slab / type.size;
  return {
    name: header.name,
    shape: header.shape,
    dimensions: header.dimensions,
    units: String(attribute("units")?.[0] ?? ""),
    longName: String(attribute("long_name")?.[0] ?? ""),
    value(index) {
      const at = record ? offset + Math.floor(index / perRecord) * stride + (index % perRecord) * type.size : offset + index * type.size;
      const number = numeric(type.get(view, at));
      if (number === fill || missing.has(number)) return NaN;
      if (typeof number === "string" && type.size === 8 && type.name !== "double") {
        throw new RenderError("E_UNSUPPORTED", "netcdf: the integer is outside the exact range of a plot");
      }
      return Number(number) * scale + shift;
    },
  };
}

/** Checks the layout before any read of a variable. Returns the byte stride of the record dimension. */
function checkSpans(spans: Span[], start: number, end: number, records: number): number {
  let next = start;
  for (const span of spans.filter((item) => !item.record).sort((a, b) => a.offset - b.offset)) {
    if (span.offset < next || span.offset + span.slab > end) throw invalid("a fixed variable overlaps another span or goes past the file");
    next = span.offset + padded(span.slab);
  }
  const parts = spans.filter((item) => item.record);
  if (!parts.length) return 0;
  const first = parts[0]!.offset;
  if (first < next || first > end) throw invalid("the first record offset is outside the record section");
  let stride = 0;
  for (const span of parts) {
    if (span.offset !== first + stride) throw invalid("the record variables are not consecutive");
    stride += parts.length === 1 ? span.slab : padded(span.slab);
  }
  if (!Number.isSafeInteger(stride) || first + records * stride > end) throw invalid("the record data goes past the file");
  return stride;
}

/**
 * Reads the three classic formats of netCDF. Counts and offsets are big-endian. The byte cursor checks every
 * span before a read. The limits of the design bound the lists, the ranks, the names and the attribute values.
 */
export function readNetcdf(bytes: Uint8Array): NetcdfFile {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = bytes[3];
  if (bytes[0] !== 67 || bytes[1] !== 68 || bytes[2] !== 70 || (version !== 1 && version !== 2 && version !== 5)) {
    throw invalid("the file must start with CDF and version 1, 2 or 5");
  }
  let cursor = 4;
  const take = (size: number): number => {
    if (size > bytes.length - cursor) throw invalid(`the header ends at byte ${cursor} before the next field`);
    cursor += size;
    return cursor - size;
  };
  const word = () => view.getUint32(take(4));
  const wide = () => {
    const n = Number(view.getBigUint64(take(8)));
    if (!Number.isSafeInteger(n)) throw limit("a count or offset exceeds the exact integer range");
    return n;
  };
  const size = version === 5 ? wide : word;
  const records = size();
  const list = (tag: number, maximum: number): number => {
    const kind = word();
    const count = size();
    if (kind !== tag && (kind !== 0 || count !== 0)) throw invalid(`the list tag must be ${tag} or an empty list`);
    if (count > maximum) throw limit(`the list of kind ${tag} exceeds ${maximum} entries`);
    return count;
  };
  const decoder = new TextDecoder();
  const text = (length: number): string => {
    const start = take(padded(length));
    return decoder.decode(bytes.subarray(start, start + length));
  };
  const nameOf = (names: Set<string>): string => {
    const length = size();
    if (length > 256) throw limit("a name has more than 256 bytes");
    const name = text(length);
    if (!name || /[\x00-\x1f/\ufffd]/u.test(name) || names.has(name)) throw invalid("a name is invalid or repeated");
    names.add(name);
    return name;
  };
  const primitive = (): Primitive => {
    const code = word();
    const type = TYPES[code - 1];
    if (!type || (version !== 5 && code > 6)) throw invalid(`type ${code} is not in CDF-${version}`);
    return type;
  };
  let attributesLeft = 16384;
  let valuesLeft = 1000000;
  const attributes = (): DatasetAttribute[] => {
    const count = list(12, attributesLeft);
    attributesLeft -= count;
    const names = new Set<string>();
    const result: DatasetAttribute[] = [];
    for (let i = 0; i < count; i++) {
      const name = nameOf(names);
      const type = primitive();
      const length = size();
      if (length > valuesLeft) throw limit("the attributes have more than 1000000 values");
      valuesLeft -= length;
      if (type.name === "char") {
        result.push({ name, type: type.name, values: [text(length).replace(/\0+$/, "")] });
      } else {
        const start = take(padded(length * type.size));
        const values = Array.from({ length }, (_, j) => numeric(type.get(view, start + j * type.size)));
        result.push({ name, type: type.name, values });
      }
    }
    return result;
  };
  const dimensions: DatasetStructure["dimensions"] = [];
  const names = new Set<string>();
  let unlimited = false;
  const dimensionCount = list(10, 4096);
  for (let i = 0; i < dimensionCount; i++) {
    const name = nameOf(names);
    const length = size();
    if (length === 0 && unlimited) throw invalid("the file has more than one unlimited dimension");
    if (length === 0) unlimited = true;
    dimensions.push({ name, length: length || records, unlimited: length === 0 });
  }
  const globals = attributes();
  names.clear();
  const spans: Span[] = [];
  const variableCount = list(11, 4096);
  for (let i = 0; i < variableCount; i++) {
    const name = nameOf(names);
    const rank = size();
    if (rank > 16) throw limit("the variable has more than 16 dimensions");
    const axes = Array.from({ length: rank }, (_, index) => {
      const axis = dimensions[size()];
      if (!axis || (axis.unlimited && index !== 0)) throw invalid("the variable has an invalid dimension");
      return axis;
    });
    const attrs = attributes();
    const type = primitive();
    const stored = size();
    const offset = version === 1 ? word() : wide();
    const slab = axes.reduce((n, axis) => axis.unlimited ? n : n * axis.length, type.size);
    if (!Number.isSafeInteger(slab) || stored !== padded(slab) || offset % 4 !== 0) throw invalid("the size or start of the variable is invalid");
    const header = { name, type: type.name, dimensions: axes.map((axis) => axis.name), shape: axes.map((axis) => axis.length), attributes: attrs };
    spans.push({ header, type, offset, slab, record: axes[0]?.unlimited === true });
  }
  const stride = checkSpans(spans, cursor, bytes.length, records);
  const variables = spans.filter((span) => span.type.name !== "char").map((span) => arrayOf(view, span, stride));
  return {
    variables,
    header: { schema: "dataset", version: 1, source: "netcdf", format: "CDF-" + version, dimensions, attributes: globals, variables: spans.map((span) => span.header) },
  };
}

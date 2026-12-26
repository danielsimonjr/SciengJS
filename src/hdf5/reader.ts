import { bad, bounded, Bytes, HdfFile, unsupported, type Message } from "./objects.ts";
import { numeric, product, storage } from "./storage.ts";

/** A scalar or vector attribute with a fixed-width value type. */
interface Attribute {
  name: string;
  type: string;
  values: (string | number)[];
}

/** A numeric HDF5 array and its metadata. */
interface Variable {
  name: string;
  type: string;
  shape: number[];
  dimensions: string[];
  attributes: Attribute[];
  units?: string;
  longName?: string;
  value: (i: number) => number;
}

/** The current dimensions and the unlimited flags in file order. */
function space(body: Bytes) {
  const version = body.u(0);
  if (version !== 1 && version !== 2) unsupported("dataspace version");
  if (version === 2 && body.u(3) === 2) unsupported("null dataspace");
  const rank = bounded(body.u(1), 10, "rank");
  const start = version === 1 ? 8 : 4;
  const shape = Array.from({ length: rank }, (_, i) => body.u(start + i * 8, 8));
  const unlimited = shape.map((_, i) => !!(body.u(2) & 1) && body.u(start + (rank + i) * 8, 8) === -1);
  product(shape);
  return { shape, unlimited };
}

/** Reads fixed strings and numeric attributes. Object references and variable strings are not data arrays. */
function attribute(body: Bytes): Attribute | undefined {
  const version = body.u(0);
  if (version < 1 || version > 3 || body.u(1)) unsupported("attribute header");
  const aligned = (n: number) => version === 1 ? 8 * Math.ceil(n / 8) : n;
  let p = version === 3 ? 9 : 8;
  const name = body.text(p, body.u(2, 2));
  p += aligned(body.u(2, 2));
  const type = body.part(p, body.u(4, 2));
  p += aligned(body.u(4, 2));
  const kind = type.u(0) & 15;
  if (![0, 1, 3].includes(kind)) return undefined;
  const count = bounded(product(space(body.part(p, body.u(6, 2))).shape), 4096, "attribute elements");
  p += aligned(body.u(6, 2));
  const width = type.u(4, 4);
  body.check(p, count * width);
  if (kind === 3) {
    if (width === 0) bad("empty string type");
    return { name, type: "string", values: Array.from({ length: count }, (_, i) => body.text(p + i * width, width)) };
  }
  const { read, name: label } = numeric(type);
  return { name, type: label, values: Array.from({ length: count }, (_, i) => read(body, p + i * width)) };
}

/** Finds one mandatory message of a dataset. */
function required(messages: Message[], type: number): Bytes {
  const found = messages.filter(m => m.type === type);
  if (found.length !== 1) bad("missing or duplicate dataset field");
  return found[0].body;
}

/** Reads the numeric subset of HDF5 and the dimension scales of the netCDF-4 profile. */
export function readHdf5(bytes: Uint8Array, maxMemoryMb = 128) {
  const file = new HdfFile(bytes);
  const budget = { remaining: Math.min(maxMemoryMb, 128) * 1048576 };
  const seen = new Set<number>();
  const variables: Variable[] = [];
  const attributes: Attribute[] = [];
  const scales = new Map<number, string>();
  const dimensions = new Map<string, { name: string; length: number; unlimited: boolean }>();
  const warnings = new Set<string>();
  let attributeCount = 0;
  const visit = (address: number, name: string, depth: number) => {
    bounded(depth, 32, "group depth");
    bounded(name.length, 4096, "path length");
    if (seen.has(address)) bad("object cycle or repeated hard link");
    seen.add(address);
    bounded(seen.size, 4096, "objects");
    const messages = file.messages(address);
    const attrs: Attribute[] = [];
    for (const { type, body } of messages) {
      if (type !== 12) continue;
      const item = attribute(body);
      if (item) {
        attributeCount += item.values.length;
        bounded(attributeCount, 65536, "attribute values");
        attrs.push(item);
      } else warnings.add("HDF5: the reader skipped attributes with compound or variable types");
    }
    if (!messages.some(m => m.type === 1)) {
      if (!name) attributes.push(...attrs);
      else if (attrs.length) warnings.add("HDF5: the reader skipped attributes of child groups");
      for (const [child, target] of file.links(messages)) visit(target, name ? name + "/" + child : child, depth + 1);
      return;
    }
    const { shape, unlimited } = space(required(messages, 1));
    const get = (key: string) => attrs.find(a => a.name === key)?.values[0];
    const id = get("_Netcdf4Dimid");
    if (typeof id === "number") {
      if (scales.has(id) || !Number.isInteger(id) || id < 0 || shape.length !== 1) bad("invalid dimension scale");
      scales.set(id, name);
      dimensions.set(name, { name, length: shape[0], unlimited: unlimited[0] });
      if (String(get("NAME")).startsWith("This is a netCDF dimension but not a netCDF variable")) return;
    }
    const type = numeric(required(messages, 3));
    const read = storage(file, required(messages, 8), shape, type, budget, messages.find(m => m.type === 11)?.body);
    const fill = get("_FillValue");
    const missing = get("missing_value");
    const units = get("units");
    const longName = get("long_name");
    const count = product(shape);
    variables.push({
      name, shape, type: type.name, dimensions: [], attributes: attrs,
      units: typeof units === "string" ? units : undefined,
      longName: typeof longName === "string" ? longName : undefined,
      value(i: number) {
        if (!Number.isInteger(i) || i < 0 || i >= count) bad("index outside dataset");
        const value = read(i);
        return value === fill || value === missing ? NaN : value;
      },
    });
  };
  visit(file.root, "", 0);
  for (const variable of variables) {
    const coordinates = variable.attributes.find(a => a.name === "_Netcdf4Coordinates")?.values;
    if (coordinates && coordinates.length !== variable.shape.length) bad("incorrect coordinate rank");
    variable.dimensions = variable.shape.map((length, i) => {
      const key = coordinates?.[i];
      const scale = typeof key === "number" ? scales.get(key) : undefined;
      if (scale !== undefined && dimensions.get(scale)?.length !== length) bad("incorrect dimension size");
      if (coordinates && !scale) bad("unknown dimension scale");
      const name = scale ?? (dimensions.has(variable.name) ? variable.name : variable.name + ":" + i);
      if (!dimensions.has(name)) dimensions.set(name, { name, length, unlimited: false });
      return name;
    });
  }
  return { version: file.version, variables, dimensions: [...dimensions.values()], attributes, warnings: [...warnings] };
}

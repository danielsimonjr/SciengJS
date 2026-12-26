import { inflateSync } from "node:zlib";
import { bad, bounded, Bytes, HdfFile, unsupported } from "./objects.ts";

/** A shared decompression budget in bytes. */
export interface Budget {
  remaining: number;
}

/** The dataset type and a scalar reader for the standard integer and floating-point representations. */
export function numeric(type: Bytes) {
  const kind = type.u(0) & 15;
  const width = type.u(4, 4);
  const little = !(type.u(1) & 1);
  const signed = !!(type.u(1) & 8);
  if ((kind !== 0 && kind !== 1) || ![1, 2, 4, 8].includes(width) || (kind === 1 && width < 4)) unsupported("numeric type");
  if (type.u(8, 2) !== 0 || type.u(10, 2) !== 8 * width) unsupported("numeric precision");
  if (kind === 1 && (type.u(2) !== 8 * width - 1 || type.u(13) !== (width === 4 ? 8 : 11))) unsupported("floating-point encoding");
  const name = (kind === 1 ? "float" : signed ? "int" : "uint") + width * 8;
  const read = (bytes: Bytes, p: number): number => {
    bytes.check(p, width);
    const v = bytes.view;
    if (kind === 1) return width === 4 ? v.getFloat32(p, little) : v.getFloat64(p, little);
    if (width === 1) return signed ? v.getInt8(p) : v.getUint8(p);
    if (width === 2) return signed ? v.getInt16(p, little) : v.getUint16(p, little);
    if (width === 4) return signed ? v.getInt32(p, little) : v.getUint32(p, little);
    const n = Number(signed ? v.getBigInt64(p, little) : v.getBigUint64(p, little));
    if (!Number.isSafeInteger(n)) unsupported("integer beyond the safe range");
    return n;
  };
  return { width, name, read };
}

/** Reads the filter identifiers in the order in which the writer applied them. */
function filtersOf(message?: Bytes): number[] {
  if (!message) return [];
  const version = message.u(0);
  if (version !== 1 && version !== 2) unsupported("filter version");
  const count = bounded(message.u(1), 2, "filter count");
  let p = version === 1 ? 8 : 2;
  const filters: number[] = [];
  for (let i = 0; i < count; i++) {
    const id = message.u(p, 2);
    if (![1, 2].includes(id) || filters.includes(id)) unsupported("filter " + id);
    const name = version === 1 ? message.u(p + 2, 2) : 0;
    p += version === 1 ? 4 : 2;
    const n = message.u(p + 2, 2);
    p += 4 + name + 4 * (version === 1 ? n + n % 2 : n);
    message.check(0, p);
    filters.push(id);
  }
  return filters;
}

/** Reverses the filters of one chunk within its declared size. */
function decode(source: Bytes, size: number, width: number, mask: number, filters: number[]): Bytes {
  let data = source.data;
  for (let i = filters.length - 1; i >= 0; i--) {
    if (mask & (1 << i)) continue;
    if (filters[i] === 1) {
      try {
        data = inflateSync(data, { maxOutputLength: size });
      } catch {
        bad("invalid or oversized deflate chunk");
      }
    } else {
      if (data.length !== size) unsupported("shuffle before deflate on read");
      const plain = new Uint8Array(size);
      for (let k = 0; k < size; k++) plain[k] = data[(k % width) * (size / width) + Math.floor(k / width)];
      data = plain;
    }
  }
  if (data.length !== size) bad("incorrect chunk size");
  return new Bytes(data);
}

/** Computes a bounded product of dimensions. */
export function product(shape: number[]): number {
  return shape.reduce((total, n) => bounded(total * bounded(n, 0x7fffffff, "dimension"), 0x7fffffff, "element count"), 1);
}

/** Gives a flat scalar accessor for a compact, contiguous or chunked dataset. */
export function storage(file: HdfFile, layout: Bytes, shape: number[], type: ReturnType<typeof numeric>, budget: Budget, pipeline?: Bytes) {
  const { width, read } = type;
  const length = product(shape) * width;
  const version = layout.u(0);
  if (version !== 3 && version !== 4) unsupported("layout version");
  const kind = layout.u(1);
  if (kind === 0 || kind === 1) {
    if (pipeline) bad("filter on an unchunked dataset");
    const size = kind === 0 ? layout.u(2, 2) : layout.u(10, 8);
    if (size !== length) bad("incorrect dataset size");
    const bytes = kind === 0 ? layout.part(4, size) : file.part(layout.u(2, 8), size);
    return (i: number) => read(bytes, i * width);
  }
  if (kind !== 2) unsupported("virtual data");
  const filters = filtersOf(pipeline);
  const dimensions = layout.u(version === 3 ? 2 : 3);
  if (dimensions !== shape.length + 1) bad("incorrect chunk rank");
  const n = version === 3 ? 4 : layout.u(4);
  if (![1, 2, 4, 8].includes(n)) unsupported("chunk dimension width");
  const first = version === 3 ? 11 : 5;
  const chunk = Array.from({ length: dimensions }, (_, i) => layout.u(first + i * n, n));
  if (chunk.pop() !== width || chunk.some(d => d <= 0)) bad("invalid chunk shape");
  const size = bounded(product(chunk) * width, 16777216, "chunk bytes");
  const grid = shape.map((d, i) => Math.ceil(d / chunk[i]));
  const count = bounded(product(grid), 65536, "chunks");
  const chunks = new Map<number, Bytes>();
  const put = (index: number, address: number, bytes: number, mask: number) => {
    if (index >= count || chunks.has(index)) bad("invalid chunk index");
    bounded(bytes, 16777216, "encoded chunk bytes");
    const cost = Math.max(size, bytes);
    bounded(cost, budget.remaining, "chunk data");
    budget.remaining -= cost;
    chunks.set(index, decode(file.part(address, bytes), size, width, mask, filters));
  };
  if (version === 3) {
    file.tree(layout.u(3, 8), 1, 8 + dimensions * 8, (key, address) => {
      let index = 0;
      for (let j = 0; j < shape.length; j++) {
        const start = key.u(8 + j * 8, 8);
        if (start < 0 || start >= shape[j] || start % chunk[j] !== 0) bad("invalid chunk position");
        index = index * grid[j] + start / chunk[j];
      }
      put(index, address, key.u(0, 4), key.u(4, 4));
    });
  } else {
    const p = first + dimensions * n;
    const index = layout.u(p);
    if (index === 1) {
      const filtered = (layout.u(2) & 2) !== 0;
      put(0, layout.u(p + (filtered ? 13 : 1), 8), filtered ? layout.u(p + 1, 8) : size, filtered ? layout.u(p + 9, 4) : 0);
    } else if (index === 3) {
      const header = layout.u(p + 2, 8);
      file.expect(header, "FAHD");
      const entry = file.u(header + 6);
      if (file.u(header + 8, 8) !== count || count > 2 ** file.u(header + 7)) unsupported("paged fixed array");
      if (filters.length ? entry < 13 || entry > 20 : entry !== 8) bad("incorrect fixed-array entry size");
      const block = file.u(header + 16, 8);
      file.expect(block, "FADB");
      if (file.u(block + 6, 8) !== header) bad("incorrect fixed-array header");
      for (let i = 0; i < count; i++) {
        file.spend();
        const q = block + 14 + i * entry;
        put(i, file.u(q, 8), filters.length ? file.u(q + 8, entry - 12) : size, filters.length ? file.u(q + entry - 4, 4) : 0);
      }
    } else unsupported("chunk index");
  }
  if (chunks.size !== count) unsupported("sparse chunks");
  return (i: number) => {
    let index = 0;
    let local = 0;
    let stride = product(shape);
    for (let j = 0; j < shape.length; j++) {
      stride /= shape[j];
      const coordinate = Math.floor(i / stride) % shape[j];
      index = index * grid[j] + Math.floor(coordinate / chunk[j]);
      local = local * chunk[j] + coordinate % chunk[j];
    }
    return read(chunks.get(index)!, local * width);
  };
}

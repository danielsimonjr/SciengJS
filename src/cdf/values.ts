import { indexedBytes } from "./records.ts";
import { expandCdf } from "./compression.ts";
import { gunzipSync } from "node:zlib";
import { RenderError } from "../errors.ts";
import type { CdfFile, CdfSegment, CdfVariable } from "./records.ts";

/** The largest byte count of the stored values of one variable that the reader reads. */
export const MAX_VALUE_BYTES = 16777216;

/** The values of one variable, in row order. A record with no stored value holds NaN. */
export interface CdfValues {
  /** The count of values in one record: the product of the dimensions that have variance. */
  perRecord: number;
  /** The count of records in the lists. A variable with no record variance has one record at most. */
  records: number;
  /** One number for each element. An EPOCH16 element gives its seconds. A whole number of 64 bits gives its nearest number. */
  numbers: Float64Array;
  /** The exact values of a type of 64-bit whole numbers. A record with no stored value holds 0 here and NaN in `numbers`. */
  exact?: BigInt64Array;
  /** The picoseconds of each EPOCH16 element. */
  pico?: Float64Array;
  /** The count of records with no stored value. */
  missing: number;
}

/** The count of values in one record of a variable: the product of the sizes of the dimensions that have variance. */
export function valuesInRecord(variable: CdfVariable): number {
  return variable.dims.reduce((product, size, k) => (variable.dimVarys[k] === true ? product * size : product), 1);
}

/**
 * The position in row order of each value of a record in column order. In column order the first dimension changes
 * fastest. `sizes` holds the sizes of the dimensions that have variance.
 */
export function rowPositions(sizes: readonly number[]): Int32Array {
  const count = sizes.reduce((product, size) => product * size, 1);
  if (!Number.isSafeInteger(count) || count > MAX_VALUE_BYTES) throw new RenderError("E_LIMIT", "the CDF row map exceeds the value limit", { limit: "unregistered" });
  const map = new Int32Array(count);
  const index = sizes.map(() => 0);
  for (let position = 0; position < count; position++) {
    let row = 0;
    for (let k = 0; k < sizes.length; k++) row = row * sizes[k]! + index[k]!;
    map[position] = row;
    for (let k = 0; k < sizes.length; k++) {
      index[k]! += 1;
      if (index[k]! < sizes[k]!) break;
      index[k] = 0;
    }
  }
  return map;
}

/**
 * Reads the values of one variable of a file that `readCdf` read. The stored size is checked against MAX_VALUE_BYTES
 * before an array exists. A compressed stream expands to the byte count of its records at most, because that count is the
 * output limit of the call. The result holds the values in row order.
 */
export function readValues(bytes: Uint8Array, file: CdfFile, variable: CdfVariable): { values: CdfValues; warnings: string[] } {
  bytes = indexedBytes(file, bytes);
  const { name, type } = variable;
  if (type.kind === "char") throw new RenderError("E_INPUT", `the variable ${name} has the string type ${type.name}; the value reader reads the number types and the time types`);
  if (variable.sparse) throw new RenderError("E_UNSUPPORTED", `the variable ${name} has sparse records; the reader does not read them`);
  if (variable.compression === "unknown" || variable.compression === "zstd") {
    throw new RenderError("E_UNSUPPORTED", `the variable ${name} has the compression ${variable.compression}; the reader reads RLE, Huffman, adaptive Huffman and gzip`);
  }
  const perRecord = valuesInRecord(variable);
  const inRecord = perRecord * variable.elements;
  const recordBytes = inRecord * type.bytes;
  const records = variable.recordVariance ? variable.records : Math.min(variable.records, 1);
  const stored = records * recordBytes;
  if (stored > MAX_VALUE_BYTES) throw new RenderError("E_LIMIT", `the variable ${name} stores ${stored} bytes; the limit is ${MAX_VALUE_BYTES}`, { limit: "unregistered" });

  const segments: CdfSegment[] = [...variable.segments].sort((a, b) => a.first - b.first);
  let next = 0;
  for (const segment of segments) {
    if (segment.last >= records) throw new RenderError("E_INPUT", `the index of the variable ${name} gives the record ${segment.last}; a variable with no record variance has one record`);
    if (segment.first < next) throw new RenderError("E_INPUT", `the index of the variable ${name} gives the record ${segment.first} two times`);
    next = segment.last + 1;
  }

  const count = records * inRecord;
  const numbers = new Float64Array(count).fill(Number.NaN);
  const wide = type.kind === "int64" || type.kind === "tt2000";
  const exact = wide ? new BigInt64Array(count) : undefined;
  const pico = type.kind === "epoch16" ? new Float64Array(count).fill(Number.NaN) : undefined;
  const sizes = variable.dims.filter((_size, k) => variable.dimVarys[k] === true);
  const map = records > 0 && !file.rowMajority && sizes.length > 1 ? rowPositions(sizes) : undefined;
  const little = file.littleEndian;
  let covered = 0;

  for (const segment of segments) {
    const rows = segment.last - segment.first + 1;
    const need = rows * recordBytes;
    let data: Uint8Array;
    if (segment.compressed && ["rle", "huffman", "adaptive-huffman"].includes(variable.compression)) {
      data = expandCdf(bytes.subarray(segment.offset, segment.offset + segment.bytes), variable.compression, need);
    } else if (segment.compressed) {
      if (variable.compression !== "gzip") throw new RenderError("E_INPUT", `the variable ${name} has a CVVR and no gzip compression`);
      const fault = new RenderError("E_INPUT", `the gzip stream of the records ${segment.first} to ${segment.last} of the variable ${name} does not expand to the ${need} bytes of its records`);
      try {
        data = gunzipSync(bytes.subarray(segment.offset, segment.offset + segment.bytes), { maxOutputLength: need });
      } catch {
        throw fault;
      }
      if (data.byteLength !== need) throw fault;
    } else {
      if (segment.bytes < need) {
        throw new RenderError("E_INPUT", `the VVR of the records ${segment.first} to ${segment.last} of the variable ${name} has ${segment.bytes} bytes; the records need ${need}`);
      }
      data = bytes.subarray(segment.offset, segment.offset + need);
    }
    covered += rows;
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    for (let row = 0; row < rows; row++) {
      const from = row * recordBytes;
      const to = (segment.first + row) * inRecord;
      for (let position = 0; position < perRecord; position++) {
        const target = to + (map === undefined ? position : map[position]!) * variable.elements;
        for (let element = 0; element < variable.elements; element++) {
          const p = from + (position * variable.elements + element) * type.bytes;
          const at = target + element;
          if (exact !== undefined) {
            exact[at] = view.getBigInt64(p, little);
            numbers[at] = Number(exact[at]);
          } else if (pico !== undefined) {
            numbers[at] = view.getFloat64(p, little);
            pico[at] = view.getFloat64(p + 8, little);
          } else if (type.kind === "float" || type.kind === "epoch") {
            numbers[at] = type.bytes === 4 ? view.getFloat32(p, little) : view.getFloat64(p, little);
          } else if (type.bytes === 1) {
            numbers[at] = type.kind === "int" ? view.getInt8(p) : view.getUint8(p);
          } else if (type.bytes === 2) {
            numbers[at] = type.kind === "int" ? view.getInt16(p, little) : view.getUint16(p, little);
          } else {
            numbers[at] = type.kind === "int" ? view.getInt32(p, little) : view.getUint32(p, little);
          }
        }
      }
    }
  }
  const missing = records - covered;
  const warnings = missing > 0 ? [`the variable ${name} has no stored value for ${missing} of its ${records} records`] : [];
  return { values: { perRecord, records, numbers, ...(exact === undefined ? {} : { exact }), ...(pico === undefined ? {} : { pico }), missing }, warnings };
}

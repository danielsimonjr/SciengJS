// An own writer of CDF files of version 3 for the tests and for the corpus. No file comes from the NASA library:
// the writer uses the record layout of the design section "CDF records", which is not verified against the
// specification text. The writer also returns the offset of each record, so a test can damage one field.
import { gzipSync } from "node:zlib";

export type CdfScalar = number | bigint;

/** The value of an entry or of one record: a string for a string type, else the flat list of the elements. */
export type CdfData = string | CdfScalar[];

/** One entry of an attribute. */
export interface EntrySpec {
  type: number;
  value: CdfData;
  /** The entry number. The default is the position in the list. */
  entry?: number;
}

/** One global attribute with its entries. */
export interface AttributeSpec {
  name: string;
  scope?: number;
  entries: EntrySpec[];
}

/** One variable. `records` holds one item for each record, with the values in the order of the file. */
export interface VariableSpec {
  name: string;
  kind?: "r" | "z";
  type: number;
  elements?: number;
  dims?: number[];
  dimVarys?: boolean[];
  recordVariance?: boolean;
  records: CdfData[];
  /** The last record of the VDR. The default is the record count minus 1. */
  maxRec?: number;
  /** The compression type of the CPR. The type 5 stores each row of records as a CVVR with a gzip stream. */
  compression?: number;
  /** The record ranges of the index entries. The default is one entry with each record. A record in no range is not stored. */
  ranges?: Array<[number, number]>;
  /** The positions of the ranges that a compressed variable stores as a VVR, with no compression. */
  plain?: number[];
  /** With true, the index has two levels: one VXR that points to one VXR for each range. */
  levels?: boolean;
  /** The value of the sparse records field. */
  sparse?: number;
  /** The entries of the variable attributes of this variable, by attribute name. */
  attributes?: Record<string, EntrySpec>;
}

/** One file. */
export interface CdfSpec {
  encoding?: number;
  majority?: "row" | "column";
  rDims?: number[];
  /** Extra bits of the CDR flags, for example 4 for a checksum. */
  extraFlags?: number;
  attributes?: AttributeSpec[];
  variables?: VariableSpec[];
  /** The compressor of the compressed records. Without it, the writer uses gzip. */
  pack?: (raw: Uint8Array) => Uint8Array;
}

/** The bytes of a file, and the offset of each record. */
export interface CdfBuilt {
  bytes: Uint8Array;
  offsets: {
    cdr: number;
    gdr: number;
    adr: Record<string, number>;
    /** The entries of an attribute, by attribute name, in the order of the write. */
    aedr: Record<string, number[]>;
    vdr: Record<string, number>;
    cpr: Record<string, number>;
    /** The index records of a variable. With two levels, the first is the top record. */
    vxr: Record<string, number[]>;
    /** The VVR or CVVR of each range of a variable. */
    data: Record<string, number[]>;
  };
}

export const CDF_INT1 = 1;
export const CDF_INT2 = 2;
export const CDF_INT4 = 4;
export const CDF_INT8 = 8;
export const CDF_UINT1 = 11;
export const CDF_UINT2 = 12;
export const CDF_UINT4 = 14;
export const CDF_REAL4 = 21;
export const CDF_REAL8 = 22;
export const CDF_EPOCH = 31;
export const CDF_EPOCH16 = 32;
export const CDF_TIME_TT2000 = 33;
export const CDF_BYTE = 41;
export const CDF_FLOAT = 44;
export const CDF_DOUBLE = 45;
export const CDF_CHAR = 51;
export const CDF_UCHAR = 52;

/** The byte count of one element of a data type. EPOCH16 has two numbers of 8 bytes, and its list holds both. */
const ELEMENT_BYTES: Record<number, number> = { 1: 1, 2: 2, 4: 4, 8: 8, 11: 1, 12: 2, 14: 4, 21: 4, 22: 8, 31: 8, 32: 8, 33: 8, 41: 1, 44: 4, 45: 8, 51: 1, 52: 1 };
const LITTLE = [4, 6, 13, 16, 17, 19];

/** The bytes of a list of values in the encoding of the file. */
export function encodeValues(type: number, value: CdfData, little: boolean): Uint8Array {
  if (typeof value === "string") return new TextEncoder().encode(value);
  const size = ELEMENT_BYTES[type] ?? 1;
  const out = new Uint8Array(value.length * size);
  const view = new DataView(out.buffer);
  value.forEach((item, k) => {
    const at = k * size;
    if (type === 8 || type === 33) view.setBigInt64(at, BigInt(item), little);
    else if (type === 21 || type === 44) view.setFloat32(at, Number(item), little);
    else if (type === 22 || type === 45 || type === 31 || type === 32) view.setFloat64(at, Number(item), little);
    else if (size === 1) view.setUint8(at, Number(item) & 0xff);
    else if (size === 2) view.setUint16(at, Number(item) & 0xffff, little);
    else view.setUint32(at, Number(item) >>> 0, little);
  });
  return out;
}

/** The bytes of a name field of 256 bytes. */
function nameField(name: string): Uint8Array {
  const out = new Uint8Array(256);
  out.set(new TextEncoder().encode(name).subarray(0, 256));
  return out;
}

/** A row of fields of one record: `w` is a field of 4 bytes, `q` is a field of 8 bytes, `b` is a row of bytes. */
type Field = { w: number } | { q: number } | { b: Uint8Array };

function record(type: number, fields: Field[]): Uint8Array {
  const size = 12 + fields.reduce((sum, field) => sum + ("w" in field ? 4 : "q" in field ? 8 : field.b.length), 0);
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  view.setBigInt64(0, BigInt(size));
  view.setInt32(8, type);
  let at = 12;
  for (const field of fields) {
    if ("w" in field) {
      view.setInt32(at, field.w);
      at += 4;
    } else if ("q" in field) {
      view.setBigInt64(at, BigInt(field.q));
      at += 8;
    } else {
      out.set(field.b, at);
      at += field.b.length;
    }
  }
  return out;
}

/** Writes a field of 4 bytes of a file, big-endian. A test uses it to damage a record. */
export function patch32(bytes: Uint8Array, at: number, value: number): Uint8Array {
  const out = bytes.slice();
  new DataView(out.buffer).setInt32(at, value);
  return out;
}

/** Writes a field of 8 bytes of a file, big-endian. */
export function patch64(bytes: Uint8Array, at: number, value: number | bigint): Uint8Array {
  const out = bytes.slice();
  new DataView(out.buffer).setBigInt64(at, BigInt(value));
  return out;
}

function gzip(raw: Uint8Array): Uint8Array {
  const packed = new Uint8Array(gzipSync(raw));
  // Byte 9 of a gzip header names the operating system of the writer: zlib writes 3 on Linux and macOS and 10 on
  // Windows. The writer keeps the value 3 of the files in git on each system.
  packed[9] = 3;
  return packed;
}

/** The compressed blocks of a file: the data of each compressed value record (type 13), in file order. */
export function packedBlocks(file: Uint8Array): Uint8Array[] {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const blocks: Uint8Array[] = [];
  for (let at = 8; at < file.byteLength; at += Number(view.getBigUint64(at))) {
    if (view.getInt32(at + 8) === 13) blocks.push(file.subarray(at + 24, at + 24 + Number(view.getBigUint64(at + 16))));
  }
  return blocks;
}

/** Builds one CDF file of version 3 in one file. */
export function buildCdf(spec: CdfSpec = {}): CdfBuilt {
  const encoding = spec.encoding ?? 6;
  const little = LITTLE.includes(encoding);
  const rDims = spec.rDims ?? [];
  const variables = spec.variables ?? [];
  const chunks: Uint8Array[] = [];
  const patches: Array<[number, number]> = [];
  let pos = 0;
  const add = (bytes: Uint8Array): number => {
    const at = pos;
    chunks.push(bytes);
    pos += bytes.length;
    return at;
  };
  const offsets: CdfBuilt["offsets"] = { cdr: 8, gdr: 320, adr: {}, aedr: {}, vdr: {}, cpr: {}, vxr: {}, data: {} };

  add(new Uint8Array([0xcd, 0xf3, 0x00, 0x01, 0x00, 0x00, 0xff, 0xff]));
  const flags = (spec.majority === "column" ? 0 : 1) | 2 | (spec.extraFlags ?? 0);
  const copyright = new Uint8Array(256);
  copyright.set(new TextEncoder().encode("\nA test file of the sciengjs project. An own writer made it.\n"));
  add(record(1, [{ q: 320 }, { w: 3 }, { w: 9 }, { w: encoding }, { w: flags }, { w: 0 }, { w: 0 }, { w: 0 }, { w: -1 }, { w: -1 }, { b: copyright }]));

  const rVars = variables.filter((variable) => (variable.kind ?? "z") === "r");
  const zVars = variables.filter((variable) => (variable.kind ?? "z") === "z");
  const variableAttributes = [...new Set(variables.flatMap((variable) => Object.keys(variable.attributes ?? {})))];
  const globals = spec.attributes ?? [];
  const gdr = add(
    record(2, [
      { q: 0 },
      { q: 0 },
      { q: 0 },
      { q: 0 },
      { w: rVars.length },
      { w: globals.length + variableAttributes.length },
      { w: Math.max(-1, ...rVars.map((variable) => variable.maxRec ?? variable.records.length - 1)) },
      { w: rDims.length },
      { w: zVars.length },
      { q: 0 },
      { w: 0 },
      { w: 20170101 },
      { w: -1 },
      ...rDims.map((size) => ({ w: size })),
    ]),
  );

  /** Writes a list of records. Each record holds its next offset at byte 12, and `head` is the field of the first offset. */
  const chain = (head: number, records: Uint8Array[]): number[] => {
    let link = head;
    return records.map((bytes) => {
      const at = add(bytes);
      patches.push([link, at]);
      link = at + 12;
      return at;
    });
  };
  const aedr = (type: 5 | 9, attribute: number, entry: EntrySpec, num: number): Uint8Array => {
    const value = encodeValues(entry.type, entry.value, little);
    const elements = typeof entry.value === "string" ? value.length : entry.type === 32 ? entry.value.length / 2 : entry.value.length;
    return record(type, [{ q: 0 }, { w: attribute }, { w: entry.type }, { w: num }, { w: elements }, { w: typeof entry.value === "string" ? 1 : 0 }, { w: 0 }, { w: 0 }, { w: -1 }, { w: -1 }, { b: value }]);
  };

  // The attributes: each global attribute, then each variable attribute.
  let adrLink = gdr + 28;
  const addAdr = (name: string, scope: number, number: number, gr: Uint8Array[], z: Uint8Array[]): void => {
    const at = add(record(4, [{ q: 0 }, { q: 0 }, { w: scope }, { w: number }, { w: gr.length }, { w: gr.length - 1 }, { w: 0 }, { q: 0 }, { w: z.length }, { w: z.length - 1 }, { w: -1 }, { b: nameField(name) }]));
    patches.push([adrLink, at]);
    adrLink = at + 12;
    offsets.adr[name] = at;
    offsets.aedr[name] = [...chain(at + 20, gr), ...chain(at + 48, z)];
  };
  globals.forEach((attribute, number) => {
    addAdr(attribute.name, attribute.scope ?? 1, number, attribute.entries.map((entry, k) => aedr(5, number, entry, entry.entry ?? k)), []);
  });
  variableAttributes.forEach((name, k) => {
    const number = globals.length + k;
    const entriesOf = (list: VariableSpec[], type: 5 | 9) =>
      list.flatMap((variable, num) => (variable.attributes?.[name] === undefined ? [] : [aedr(type, number, variable.attributes[name]!, variable.attributes[name]!.entry ?? num)]));
    addAdr(name, 2, number, entriesOf(rVars, 5), entriesOf(zVars, 9));
  });

  // The variables: each VDR, then its CPR, its data records and its index.
  const addVariables = (list: VariableSpec[], kind: "r" | "z", head: number): void => {
    let link = head;
    list.forEach((variable, num) => {
      const dims = kind === "r" ? rDims : (variable.dims ?? []);
      const varys = variable.dimVarys ?? dims.map(() => true);
      const compressed = variable.compression !== undefined;
      const variance = variable.recordVariance ?? true;
      const at = add(
        record(kind === "r" ? 3 : 8, [
          { q: 0 },
          { w: variable.type },
          { w: variable.maxRec ?? variable.records.length - 1 },
          { q: 0 },
          { q: 0 },
          { w: (variance ? 1 : 0) | (compressed ? 4 : 0) },
          { w: variable.sparse ?? 0 },
          { w: 0 },
          { w: -1 },
          { w: -1 },
          { w: variable.elements ?? 1 },
          { w: num },
          { q: 0 },
          { w: 0 },
          { b: nameField(variable.name) },
          ...(kind === "z" ? [{ w: dims.length }, ...dims.map((size) => ({ w: size }))] : []),
          ...varys.map((vary) => ({ w: vary ? -1 : 0 })),
        ]),
      );
      patches.push([link, at]);
      link = at + 12;
      offsets.vdr[variable.name] = at;
      if (compressed) {
        offsets.cpr[variable.name] = add(record(11, [{ w: variable.compression! }, { w: 0 }, { w: 1 }, { w: variable.compression === 5 ? 6 : 0 }]));
        patches.push([at + 72, offsets.cpr[variable.name]!]);
      }
      const ranges = variable.ranges ?? (variable.records.length === 0 ? [] : [[0, variable.records.length - 1] as [number, number]]);
      const data = ranges.map(([first, last], position) => {
        const parts = variable.records.slice(first, last + 1).map((item) => encodeValues(variable.type, item, little));
        const raw = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
        let fill = 0;
        for (const part of parts) {
          raw.set(part, fill);
          fill += part.length;
        }
        if (variable.compression !== 5 || variable.plain?.includes(position) === true) return add(record(7, [{ b: raw }]));
        const packed = (spec.pack ?? gzip)(raw);
        return add(record(13, [{ w: 0 }, { q: packed.length }, { b: packed }]));
      });
      offsets.data[variable.name] = data;
      const vxr = (entries: Array<[number, number, number]>): Uint8Array =>
        record(6, [{ q: 0 }, { w: entries.length }, { w: entries.length }, ...entries.map((entry) => ({ w: entry[0] })), ...entries.map((entry) => ({ w: entry[1] })), ...entries.map((entry) => ({ q: entry[2] }))]);
      if (ranges.length === 0) {
        offsets.vxr[variable.name] = [];
      } else if (variable.levels === true) {
        const low = ranges.map(([first, last], k) => add(vxr([[first, last, data[k]!]])));
        const top = add(vxr(ranges.map(([first, last], k) => [first, last, low[k]!])));
        patches.push([at + 28, top], [at + 36, top]);
        offsets.vxr[variable.name] = [top, ...low];
      } else {
        const only = add(vxr(ranges.map(([first, last], k) => [first, last, data[k]!])));
        patches.push([at + 28, only], [at + 36, only]);
        offsets.vxr[variable.name] = [only];
      }
    });
  };
  addVariables(rVars, "r", gdr + 12);
  addVariables(zVars, "z", gdr + 20);
  patches.push([gdr + 36, pos]);

  const bytes = new Uint8Array(pos);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  const view = new DataView(bytes.buffer);
  for (const [field, value] of patches) view.setBigInt64(field, BigInt(value));
  return { bytes, offsets };
}

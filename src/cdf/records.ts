import { expandFile, widenFile } from "./legacy.ts";
import { RenderError } from "../errors.ts";

/** The largest number of records of all types that the reader reads in one file. */
export const MAX_FILE_RECORDS = 100000;
/** The largest number of variables of one file. */
export const MAX_VARIABLES = 4096;
/** The largest number of attributes of one file. */
export const MAX_ATTRIBUTES = 4096;
/** The largest number of dimensions of a variable. */
export const MAX_DIMS = 10;
/** The largest number of levels of the index of a variable. */
export const MAX_INDEX_DEPTH = 8;
/** The largest number of elements in the value of one attribute entry. */
export const MAX_ENTRY_ELEMENTS = 65536;

/** The group of a data type: the form of one element in the file. */
export type CdfKind = "int" | "uint" | "float" | "int64" | "epoch" | "epoch16" | "tt2000" | "char";

/** One data type: its code, its name, the byte count of one element and its group. */
export interface CdfType {
  code: number;
  name: string;
  bytes: number;
  kind: CdfKind;
}

const TYPE_ROWS: ReadonlyArray<readonly [number, string, number, CdfKind]> = [
  [1, "CDF_INT1", 1, "int"],
  [2, "CDF_INT2", 2, "int"],
  [4, "CDF_INT4", 4, "int"],
  [8, "CDF_INT8", 8, "int64"],
  [11, "CDF_UINT1", 1, "uint"],
  [12, "CDF_UINT2", 2, "uint"],
  [14, "CDF_UINT4", 4, "uint"],
  [21, "CDF_REAL4", 4, "float"],
  [22, "CDF_REAL8", 8, "float"],
  [31, "CDF_EPOCH", 8, "epoch"],
  [32, "CDF_EPOCH16", 16, "epoch16"],
  [33, "CDF_TIME_TT2000", 8, "tt2000"],
  [41, "CDF_BYTE", 1, "int"],
  [44, "CDF_FLOAT", 4, "float"],
  [45, "CDF_DOUBLE", 8, "float"],
  [51, "CDF_CHAR", 1, "char"],
  [52, "CDF_UCHAR", 1, "char"],
];

/** The data types of a CDF file, by code. */
export const CDF_TYPES: ReadonlyMap<number, CdfType> = new Map(TYPE_ROWS.map(([code, name, bytes, kind]) => [code, { code, name, bytes, kind }]));

/** The compression of a variable. `unknown` is a compression type that the reader does not know. */
export type CdfCompression = "none" | "rle" | "huffman" | "adaptive-huffman" | "gzip" | "zstd" | "unknown";

const COMPRESSIONS: Readonly<Record<number, CdfCompression>> = { 0: "none", 1: "rle", 2: "huffman", 3: "adaptive-huffman", 5: "gzip", 16: "zstd" };
/** The encodings with big-endian values. */
const BIG_ENDIAN: readonly number[] = [1, 2, 5, 7, 9, 11, 12, 18];
/** The encodings with little-endian values. */
const LITTLE_ENDIAN: readonly number[] = [4, 6, 13, 16, 17, 19];
/** The encodings with the VAX number format. */
const VAX: readonly number[] = [3, 14, 15, 20, 21];

/** The value of an entry: a string for a string type, else a list. A list item is a string for a 64-bit whole number and for a number that is not finite. */
export type CdfValue = string | Array<number | string>;

/** One entry of a variable attribute: the attribute name, the name of the data type and the value. */
export interface CdfVariableEntry {
  name: string;
  type: string;
  value: CdfValue;
}

/** One entry of a global attribute: the entry number, the name of the data type and the value. */
export interface CdfEntry {
  entry: number;
  type: string;
  value: CdfValue;
}

/** One global attribute. */
export interface CdfAttribute {
  name: string;
  entries: CdfEntry[];
}

/** The stored bytes of a row of records of one variable. */
export interface CdfSegment {
  first: number;
  last: number;
  /** The position of the first data byte in the file. */
  offset: number;
  /** The byte count of the data: the room of a VVR, or the compressed size of a CVVR. */
  bytes: number;
  compressed: boolean;
}

/** One variable. */
export interface CdfVariable {
  name: string;
  kind: "r" | "z";
  number: number;
  type: CdfType;
  elements: number;
  dims: number[];
  dimVarys: boolean[];
  /** The last record plus 1. */
  records: number;
  recordVariance: boolean;
  compression: CdfCompression;
  sparse: boolean;
  /** The index entries in the order of the index. */
  segments: CdfSegment[];
  attributes: CdfVariableEntry[];
}

/** The backing store of a converted file, held as long as its parsed index. */
const expandedFiles = new WeakMap<CdfFile, Uint8Array>();

/** The bytes that the offsets of the index address, after expansion or conversion of a legacy source. */
export function indexedBytes(file: CdfFile, source: Uint8Array): Uint8Array {
  return expandedFiles.get(file) ?? source;
}

/** The content of a file with no value of a variable, and the warnings of the reader. */
export interface CdfFile {
  version: number;
  release: number;
  increment: number;
  littleEndian: boolean;
  rowMajority: boolean;
  /** The global attributes. */
  attributes: CdfAttribute[];
  /** Each rVariable, then each zVariable. */
  variables: CdfVariable[];
  warnings: string[];
}

const RECORD_NAMES: Readonly<Record<number, string>> = { 1: "CDR", 2: "GDR", 3: "rVDR", 4: "ADR", 5: "AgrEDR", 6: "VXR", 7: "VVR", 8: "zVDR", 9: "AzEDR", 10: "CCR", 11: "CPR", 12: "SPR", 13: "CVVR" };
/** The smallest size of a record of each type: the fields that each record of the type has. */
const MIN_SIZES: Readonly<Record<number, number>> = { 1: 56, 2: 84, 3: 340, 4: 324, 5: 56, 6: 28, 7: 12, 8: 340, 9: 56, 11: 16, 12: 12, 13: 24 };

const CDR = 1;
const GDR = 2;
const R_VDR = 3;
const ADR = 4;
const AGR_EDR = 5;
const VXR = 6;
const VVR = 7;
const Z_VDR = 8;
const AZ_EDR = 9;
const CPR = 11;
const SPR = 12;
const CVVR = 13;

function input(message: string): RenderError {
  return new RenderError("E_INPUT", message);
}

function limit(message: string): RenderError {
  return new RenderError("E_LIMIT", message, { limit: "unregistered" });
}

function unsupported(message: string): RenderError {
  return new RenderError("E_UNSUPPORTED", message);
}

/** The words of a list of record types: "VXR, VVR or CVVR". */
function namesOf(types: readonly number[]): string {
  const names = types.map((type) => RECORD_NAMES[type]!);
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
}

// A control character: C0, DEL and C1. A name with one of them cannot be in an XML document.
const CONTROL_PATTERN = /[\u0000-\u001f\u007f-\u009f]/;

/** One open record: its offset, its size and its type. */
interface Opened {
  at: number;
  size: number;
  type: number;
}

/**
 * Reads the records of a CDF file of version 2 or 3 in one file: the CDR, the GDR, each VDR with its index and each ADR
 * with its entries. The reader reads no value of a variable. Each offset and each size is checked against the byte
 * length before a read, each record is read one time only, and the counts have limits. So a loop of offsets and an
 * offset outside the file reject with E_INPUT. A file that the reader does not support rejects with E_UNSUPPORTED.
 */
export function readCdf(bytes: Uint8Array): CdfFile {
  const total = bytes.byteLength;
  if (total < 8) throw input(`a CDF file has 8 bytes or more; the source has ${total}`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, total);
  const magic = view.getUint32(0);
  const second = view.getUint32(4);
  const classic = magic === 0xcdf26002 || magic === 0x0000ffff;
  const packed = (classic || magic === 0xcdf30001) && second === 0xcccc0001;
  if (packed || (classic && second === 0x0000ffff)) {
    const source = packed ? expandFile(bytes, classic) : bytes;
    const indexed = classic ? widenFile(source, MAX_FILE_RECORDS) : source;
    const file = readCdf(indexed);
    if (classic) file.version = 2;
    expandedFiles.set(file, indexed);
    return file;
  }
  if (magic !== 0xcdf30001 || second !== 0x0000ffff) {
    const hex = (value: number) => value.toString(16).padStart(8, "0");
    throw input(`the source is not a CDF file: it starts with ${hex(magic)} ${hex(second)}`);
  }

  const seen = new Set<number>();
  const warnings: string[] = [];

  /** Opens the record at an offset: the offset check, the loop check, the count limit, the type check and the size checks. */
  const open = (offset: number, types: readonly number[], from: string): Opened => {
    // An offset of a field is in the source already. This check is for the CDR, whose offset is a constant.
    if (offset + 12 > total) throw input(`${from}: the offset ${offset} is outside the source of ${total} bytes`);
    if (seen.has(offset)) throw input(`${from}: the record at offset ${offset} comes a second time; the file has a loop of records`);
    if (seen.size >= MAX_FILE_RECORDS) throw limit(`the file has more than ${MAX_FILE_RECORDS} records`);
    seen.add(offset);
    const type = view.getInt32(offset + 8);
    if (!types.includes(type)) {
      const name = RECORD_NAMES[type];
      throw input(`${from}: the record at offset ${offset} has the type ${type}${name === undefined ? "" : ` (${name})`}; the reader needs ${namesOf(types)}`);
    }
    const size = view.getBigInt64(offset);
    const min = MIN_SIZES[type]!;
    if (size < BigInt(min)) throw input(`the ${RECORD_NAMES[type]} record at offset ${offset} has the size ${size}; the smallest size is ${min}`);
    if (size > BigInt(total - offset)) throw input(`the ${RECORD_NAMES[type]} record at offset ${offset} has the size ${size}; the source has ${total} bytes`);
    return { at: offset, size: Number(size), type };
  };
  /** Checks that the fields of a record are in the record. */
  const need = (record: Opened, count: number): void => {
    if (count > record.size) throw input(`the ${RECORD_NAMES[record.type]} record at offset ${record.at} has the size ${record.size}; its fields need ${count} bytes`);
  };
  /**
   * Reads an offset field. Zero is the end of a list. Each other value must leave room for the size and the type of a
   * record in the source. So the result is a safe whole number.
   */
  const offsetAt = (at: number, from: string): number => {
    const value = view.getBigInt64(at);
    if (value !== 0n && !(value >= 8n && value + 12n <= BigInt(total))) throw input(`${from}: the offset ${value} is outside the source of ${total} bytes`);
    return Number(value);
  };
  /** Reads a name field of 256 bytes. The name ends at its first zero byte. */
  const nameAt = (at: number, owner: string): string => {
    let end = at;
    while (end < at + 256 && bytes[end] !== 0) end += 1;
    const name = new TextDecoder().decode(bytes.subarray(at, end));
    if (name === "") throw input(`${owner} has a name with no character`);
    if (CONTROL_PATTERN.test(name)) throw input(`${owner} has a name with a control character`);
    return name;
  };

  // The CDR.
  const cdr = open(8, [CDR], "the file start");
  const version = view.getInt32(cdr.at + 20);
  if (version !== 3) throw unsupported(`the CDR gives the version ${version}; the reader reads version 3`);
  const encoding = view.getInt32(cdr.at + 28);
  const flags = view.getInt32(cdr.at + 32);
  if ((flags & 2) === 0) throw unsupported("the file is a part of a multi-file CDF; the reader reads a CDF in one file");
  if (VAX.includes(encoding)) throw unsupported(`the encoding ${encoding} uses the VAX number format`);
  const littleEndian = LITTLE_ENDIAN.includes(encoding);
  if (!littleEndian && !BIG_ENDIAN.includes(encoding)) throw input(`the CDR gives the unknown encoding ${encoding}`);
  if ((flags & 4) !== 0) warnings.push("the file has a checksum; the reader does not check it");

  // The GDR.
  const gdr = open(offsetAt(cdr.at + 12, "the CDR"), [GDR], "the CDR");
  const rCount = view.getInt32(gdr.at + 44);
  const attributeCount = view.getInt32(gdr.at + 48);
  const rDimCount = view.getInt32(gdr.at + 56);
  const zCount = view.getInt32(gdr.at + 60);
  if (rCount < 0) throw input(`the GDR gives the count ${rCount} of rVariables`);
  if (attributeCount < 0) throw input(`the GDR gives the count ${attributeCount} of attributes`);
  if (zCount < 0) throw input(`the GDR gives the count ${zCount} of zVariables`);
  if (rCount > MAX_VARIABLES) throw limit(`the GDR gives ${rCount} rVariables; the limit is ${MAX_VARIABLES} variables`);
  if (zCount > MAX_VARIABLES) throw limit(`the GDR gives ${zCount} zVariables; the limit is ${MAX_VARIABLES} variables`);
  if (rCount + zCount > MAX_VARIABLES) throw limit(`the GDR gives ${rCount + zCount} variables; the limit is ${MAX_VARIABLES} variables`);
  if (attributeCount > MAX_ATTRIBUTES) throw limit(`the GDR gives ${attributeCount} attributes; the limit is ${MAX_ATTRIBUTES}`);

  /** Reads a dimension count and the sizes after it. `sizesAt` is the position of the first size. */
  const dimsAt = (record: Opened, count: number, sizesAt: number, owner: string): number[] => {
    if (count < 0) throw input(`${owner} gives the dimension count ${count}`);
    if (count > MAX_DIMS) throw limit(`${owner} gives ${count} dimensions; the limit is ${MAX_DIMS}`);
    need(record, sizesAt - record.at + 4 * count);
    const sizes: number[] = [];
    for (let k = 0; k < count; k++) {
      const size = view.getInt32(sizesAt + 4 * k);
      if (size < 1) throw input(`${owner} gives the dimension size ${size}`);
      sizes.push(size);
    }
    return sizes;
  };
  const rDims = dimsAt(gdr, rDimCount, gdr.at + 84, "the GDR");

  /** Reads the index of a variable from one VXR: each VXR of the list, each used entry, and each VXR of a lower level. */
  const readIndex = (head: number, depth: number, variable: CdfVariable, from: string): void => {
    if (depth > MAX_INDEX_DEPTH) throw limit(`the index of the variable ${variable.name} has more than ${MAX_INDEX_DEPTH} levels`);
    let offset = head;
    while (offset !== 0) {
      const vxr = open(offset, [VXR], from);
      const owner = `${from}: the VXR at offset ${vxr.at}`;
      const entries = view.getInt32(vxr.at + 20);
      const used = view.getInt32(vxr.at + 24);
      if (entries < 0) throw input(`${owner} gives the entry count ${entries}`);
      need(vxr, 28 + 16 * entries);
      if (used < 0 || used > entries) throw input(`${owner} gives ${used} used entries of ${entries}`);
      for (let k = 0; k < used; k++) {
        const first = view.getInt32(vxr.at + 28 + 4 * k);
        const last = view.getInt32(vxr.at + 28 + 4 * entries + 4 * k);
        if (first < 0 || first > last || last >= variable.records) {
          throw input(`${owner} gives the records ${first} to ${last}; the variable has the records 0 to ${variable.records - 1}`);
        }
        const target = offsetAt(vxr.at + 28 + 8 * entries + 8 * k, from);
        const record = open(target, [VXR, VVR, CVVR], from);
        if (record.type === VXR) {
          // The record is open, so the walk of the lower level opens it again: take it out of the set first.
          seen.delete(target);
          readIndex(target, depth + 1, variable, from);
        } else if (record.type === VVR) {
          variable.segments.push({ first, last, offset: record.at + 12, bytes: record.size - 12, compressed: false });
        } else {
          const room = record.size - 24;
          const packed = view.getBigInt64(record.at + 16);
          if (packed < 0n || packed > BigInt(room)) throw input(`the CVVR at offset ${record.at} gives the compressed size ${packed}; the record has room for ${room} bytes`);
          variable.segments.push({ first, last, offset: record.at + 24, bytes: Number(packed), compressed: true });
        }
      }
      offset = offsetAt(vxr.at + 12, from);
    }
  };

  // The variables: each rVDR, then each zVDR.
  const variables: CdfVariable[] = [];
  const names = new Set<string>();
  const readVariables = (head: number, kind: "r" | "z", count: number): void => {
    const type = kind === "r" ? R_VDR : Z_VDR;
    const numbers = new Set<number>();
    let offset = head;
    let from = "the GDR";
    while (offset !== 0) {
      const vdr = open(offset, [type], from);
      const owner = `the ${kind}VDR at offset ${vdr.at}`;
      if (numbers.size >= count) throw input(`the list of the ${kind}VDR records has more than ${count} record(s), the count of the GDR`);
      const dataType = CDF_TYPES.get(view.getInt32(vdr.at + 20));
      if (dataType === undefined) throw input(`${owner} gives the unknown data type ${view.getInt32(vdr.at + 20)}`);
      const maxRecord = view.getInt32(vdr.at + 24);
      if (maxRecord < -1) throw input(`${owner} gives the last record ${maxRecord}`);
      const variableFlags = view.getInt32(vdr.at + 44);
      const elements = view.getInt32(vdr.at + 64);
      if (elements < 1) throw input(`${owner} gives the element count ${elements}`);
      const number = view.getInt32(vdr.at + 68);
      if (number < 0) throw input(`${owner} gives the variable number ${number}`);
      if (numbers.has(number)) throw input(`${owner} gives the variable number ${number} a second time`);
      numbers.add(number);
      const name = nameAt(vdr.at + 84, owner);
      if (names.has(name)) throw input(`${owner} gives the name ${name}, which another variable has`);
      names.add(name);
      let dims = rDims;
      let varysAt = vdr.at + 340;
      if (kind === "z") {
        need(vdr, 344);
        dims = dimsAt(vdr, view.getInt32(vdr.at + 340), vdr.at + 344, owner);
        varysAt = vdr.at + 344 + 4 * dims.length;
      }
      need(vdr, varysAt - vdr.at + 4 * dims.length);
      const variable: CdfVariable = {
        name,
        kind,
        number,
        type: dataType,
        elements,
        dims: [...dims],
        dimVarys: dims.map((_size, k) => view.getInt32(varysAt + 4 * k) !== 0),
        records: maxRecord + 1,
        recordVariance: (variableFlags & 1) !== 0,
        compression: "none",
        sparse: view.getInt32(vdr.at + 48) !== 0,
        segments: [],
        attributes: [],
      };
      const here = `the variable ${name}`;
      if ((variableFlags & 4) !== 0) {
        const cpr = open(offsetAt(vdr.at + 72, here), [CPR], here);
        variable.compression = COMPRESSIONS[view.getInt32(cpr.at + 12)] ?? "unknown";
      } else if (variable.sparse && view.getBigInt64(vdr.at + 72) > 0n) {
        open(offsetAt(vdr.at + 72, here), [SPR], here);
      }
      readIndex(offsetAt(vdr.at + 28, here), 1, variable, `the index of the variable ${name}`);
      variables.push(variable);
      from = owner;
      offset = offsetAt(vdr.at + 12, owner);
    }
    if (numbers.size < count) throw input(`the list of the ${kind}VDR records has ${numbers.size} record(s); the GDR gives the count ${count}`);
  };
  readVariables(offsetAt(gdr.at + 12, "the GDR"), "r", rCount);
  readVariables(offsetAt(gdr.at + 20, "the GDR"), "z", zCount);

  /** Reads the value of an entry: `count` elements of a data type at a position. */
  const valueAt = (type: CdfType, at: number, count: number): CdfValue => {
    if (type.kind === "char") {
      let end = at + count;
      while (end > at && bytes[end - 1] === 0) end -= 1;
      return new TextDecoder().decode(bytes.subarray(at, end));
    }
    const shown = (value: number): number | string => (Number.isFinite(value) ? value : String(value));
    const out: Array<number | string> = [];
    for (let k = 0; k < count; k++) {
      const p = at + k * type.bytes;
      if (type.kind === "int64" || type.kind === "tt2000") out.push(view.getBigInt64(p, littleEndian).toString());
      else if (type.kind === "epoch16") out.push(shown(view.getFloat64(p, littleEndian)), shown(view.getFloat64(p + 8, littleEndian)));
      else if (type.kind === "float" || type.kind === "epoch") out.push(shown(type.bytes === 4 ? view.getFloat32(p, littleEndian) : view.getFloat64(p, littleEndian)));
      else if (type.bytes === 1) out.push(type.kind === "int" ? view.getInt8(p) : view.getUint8(p));
      else if (type.bytes === 2) out.push(type.kind === "int" ? view.getInt16(p, littleEndian) : view.getUint16(p, littleEndian));
      else out.push(type.kind === "int" ? view.getInt32(p, littleEndian) : view.getUint32(p, littleEndian));
    }
    return out;
  };
  /** Reads one list of entries of an attribute. */
  const readEntries = (head: number, type: number, name: string): CdfEntry[] => {
    const from = `the attribute ${name}`;
    const entries: CdfEntry[] = [];
    let offset = head;
    while (offset !== 0) {
      const aedr = open(offset, [type], from);
      const dataType = CDF_TYPES.get(view.getInt32(aedr.at + 24));
      if (dataType === undefined) throw input(`an entry of ${from} gives the unknown data type ${view.getInt32(aedr.at + 24)}`);
      const elements = view.getInt32(aedr.at + 32);
      if (elements < 1) throw input(`an entry of ${from} gives the element count ${elements}`);
      if (elements > MAX_ENTRY_ELEMENTS) throw limit(`an entry of ${from} has ${elements} elements; the limit is ${MAX_ENTRY_ELEMENTS}`);
      need(aedr, 56 + elements * dataType.bytes);
      entries.push({ entry: view.getInt32(aedr.at + 28), type: dataType.name, value: valueAt(dataType, aedr.at + 56, elements) });
      offset = offsetAt(aedr.at + 12, from);
    }
    return entries;
  };

  // The attributes.
  const attributes: CdfAttribute[] = [];
  const byNumber = { r: new Map<number, CdfVariable>(), z: new Map<number, CdfVariable>() };
  for (const variable of variables) byNumber[variable.kind].set(variable.number, variable);
  let strays = 0;
  let firstStray = "";
  let walked = 0;
  let offset = offsetAt(gdr.at + 28, "the GDR");
  let from = "the GDR";
  while (offset !== 0) {
    const adr = open(offset, [ADR], from);
    const owner = `the ADR at offset ${adr.at}`;
    if (walked >= attributeCount) throw input(`the list of the ADR records has more than ${attributeCount} record(s), the count of the GDR`);
    walked += 1;
    const scope = view.getInt32(adr.at + 28);
    if (scope < 1 || scope > 4) throw input(`${owner} gives the unknown scope ${scope}`);
    const name = nameAt(adr.at + 68, owner);
    const lists = { r: readEntries(offsetAt(adr.at + 20, `the attribute ${name}`), AGR_EDR, name), z: readEntries(offsetAt(adr.at + 48, `the attribute ${name}`), AZ_EDR, name) };
    if (scope === 1 || scope === 3) {
      attributes.push({ name, entries: [...lists.r, ...lists.z] });
    } else {
      for (const kind of ["r", "z"] as const) {
        for (const entry of lists[kind]) {
          const variable = byNumber[kind].get(entry.entry);
          if (variable !== undefined) {
            variable.attributes.push({ name, type: entry.type, value: entry.value });
            continue;
          }
          if (strays === 0) firstStray = `an entry of the attribute ${name} for the ${kind}Variable ${entry.entry}`;
          strays += 1;
        }
      }
    }
    from = owner;
    offset = offsetAt(adr.at + 12, owner);
  }
  if (walked < attributeCount) throw input(`the list of the ADR records has ${walked} record(s); the GDR gives the count ${attributeCount}`);
  if (strays > 0) warnings.push(`${strays} entries of variable attributes name a variable that the file does not have; the first is ${firstStray}`);

  return { version, release: view.getInt32(cdr.at + 24), increment: view.getInt32(cdr.at + 44), littleEndian, rowMajority: (flags & 1) !== 0, attributes, variables, warnings };
}

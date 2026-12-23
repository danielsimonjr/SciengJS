// The corpus of the CDF stage: each file of test/corpus/cdf, built by the writer of cdf-files.ts. The script
// test/corpus/regenerate-cdf.ts writes the files. A test holds that the files in git are the files of this table, so
// a file cannot change without a change here. No file comes from a download and no file comes from the NASA library:
// the writer uses the record layout of the design, which is not verified against the specification text.
import { cdfToFigure, type CdfPlotOptions } from "../../src/cdf/figure.ts";
import {
  buildCdf,
  CDF_BYTE,
  CDF_CHAR,
  CDF_DOUBLE,
  CDF_EPOCH,
  CDF_EPOCH16,
  CDF_FLOAT,
  CDF_INT1,
  CDF_INT2,
  CDF_INT4,
  CDF_INT8,
  CDF_REAL4,
  CDF_REAL8,
  CDF_TIME_TT2000,
  CDF_UCHAR,
  CDF_UINT1,
  CDF_UINT2,
  CDF_UINT4,
  type CdfSpec,
  patch32,
  patch64,
} from "./cdf-files.ts";

/** A good file: its bytes and the options of its figure. */
export interface GoodCdf {
  bytes: Uint8Array;
  options: CdfPlotOptions;
  /** The description of a file with compressed records. The bytes of those records depend on the zlib of the runtime. */
  spec?: CdfSpec;
}

/** A file that the reader must reject: its bytes, the error code and the message. */
export interface BadCdf {
  bytes: Uint8Array;
  code: "E_INPUT" | "E_LIMIT" | "E_UNSUPPORTED";
  message: string;
}

/** The CDF_EPOCH value of a UTC time. */
const epoch = (utc: string) => Date.parse(utc) + 62167219200000;
/** The TT2000 count of a UTC time from 2017: plus 32.184 s and 37 s, from 2000-01-01T12:00. */
const tt2000 = (utc: string) => BigInt(Date.parse(utc) - Date.UTC(2000, 0, 1, 12) + 32184 + 37000) * 1000000n;
const text = (value: string) => ({ type: CDF_CHAR, value });

/** A density against CDF_EPOCH: 24 records, one for each minute. */
const scalar = buildCdf({
  attributes: [
    { name: "Project", entries: [text("sciengjs test corpus")] },
    { name: "TEXT", entries: [text("An own writer made this file."), text("It holds no data of a mission.")] },
  ],
  variables: [
    {
      name: "Epoch",
      type: CDF_EPOCH,
      records: Array.from({ length: 24 }, (_v, k) => [epoch("2021-05-04T12:00:00Z") + 60000 * k]),
      attributes: { CATDESC: text("Time"), FILLVAL: { type: CDF_EPOCH, value: [-1e31] } },
    },
    {
      name: "density",
      type: CDF_REAL4,
      records: Array.from({ length: 24 }, (_v, k) => [5 + 2 * Math.sin(k / 3)]),
      attributes: { CATDESC: text("Proton density"), UNITS: text("cm^-3"), DEPEND_0: text("Epoch"), FILLVAL: { type: CDF_REAL4, value: [-1e31] } },
    },
  ],
});

/** A field vector against CDF_TIME_TT2000, in a big-endian file of column majority, with two fill values. */
const vector = buildCdf({
  encoding: 1,
  majority: "column",
  variables: [
    { name: "Epoch", type: CDF_TIME_TT2000, records: Array.from({ length: 30 }, (_v, k) => [tt2000("2022-11-08T10:59:30Z") + 2000000000n * BigInt(k)]) },
    {
      name: "B_gse",
      type: CDF_REAL4,
      dims: [3],
      records: Array.from({ length: 30 }, (_v, k) => (k === 7 || k === 8 ? [-1e31, -1e31, -1e31] : [3 * Math.cos(k / 4), 3 * Math.sin(k / 4), -1 + k / 20])),
      attributes: { UNITS: text("nT"), FILLVAL: { type: CDF_REAL4, value: [-1e31] }, VALIDMIN: { type: CDF_REAL4, value: [-100, -100, -100] } },
    },
  ],
});

/** One variable of each number type, with an rVariable and a string variable. */
const ramp = (scale: number) => Array.from({ length: 6 }, (_v, k) => [scale * (k - 2)]);
const types = buildCdf({
  rDims: [2],
  attributes: [
    {
      name: "numbers",
      entries: [
        { type: CDF_INT8, value: [9007199254740993n] },
        { type: CDF_DOUBLE, value: [Number.NaN, 1.5] },
        { type: CDF_EPOCH16, value: [63113904000, 5e11] },
        { type: CDF_TIME_TT2000, value: [0n] },
        { type: CDF_UCHAR, value: "bytes" },
      ],
    },
  ],
  variables: [
    { name: "pair", kind: "r", type: CDF_UINT2, records: Array.from({ length: 6 }, (_v, k) => [k, 100 * k]) },
    { name: "i1", type: CDF_INT1, records: ramp(60) },
    { name: "byte", type: CDF_BYTE, records: ramp(-60) },
    { name: "i2", type: CDF_INT2, records: ramp(16000) },
    { name: "i4", type: CDF_INT4, records: ramp(1e9) },
    { name: "i8", type: CDF_INT8, records: Array.from({ length: 6 }, (_v, k) => [BigInt(k - 2) * 1000000000000n]) },
    { name: "u1", type: CDF_UINT1, records: Array.from({ length: 6 }, (_v, k) => [k * 51]) },
    { name: "u2", type: CDF_UINT2, records: Array.from({ length: 6 }, (_v, k) => [k * 13107]) },
    { name: "u4", type: CDF_UINT4, records: Array.from({ length: 6 }, (_v, k) => [k * 858993459]) },
    { name: "r4", type: CDF_REAL4, records: ramp(0.25) },
    { name: "float", type: CDF_FLOAT, records: ramp(-0.25) },
    { name: "r8", type: CDF_REAL8, records: ramp(1e-3) },
    { name: "double", type: CDF_DOUBLE, records: ramp(-1e-3) },
    { name: "label", type: CDF_CHAR, elements: 3, records: ["one", "two", "six", "ten", "odd", "end"] },
  ],
});

/** Two gzip variables: an index of two levels, and one row of records that the file stores with no compression. */
const wave = Array.from({ length: 600 }, (_v, k) => [Math.round(1000 * Math.sin(k / 25))]);
const gzipSpec: CdfSpec = {
  variables: [
    { name: "t", type: CDF_DOUBLE, records: Array.from({ length: 600 }, (_v, k) => [k * 0.004]), compression: 5 },
    { name: "wave", type: CDF_INT2, records: wave, compression: 5, ranges: [[0, 199], [200, 399], [400, 599]], levels: true, plain: [1] },
  ],
};
const gzip = buildCdf(gzipSpec);

/** A CDF_EPOCH16 time with a step of 250 microseconds. */
const fine = buildCdf({
  variables: [
    { name: "Epoch", type: CDF_EPOCH16, records: Array.from({ length: 16 }, (_v, k) => [epoch("2019-12-31T23:59:59Z") / 1000 + Math.floor((900000 + 250 * k) / 1000000), ((900000 + 250 * k) % 1000000) * 1e6]) },
    { name: "counts", type: CDF_UINT2, records: Array.from({ length: 16 }, (_v, k) => [100 + ((k * 37) % 11)]) },
  ],
});

/** A matrix of 2 by 3 in column majority, a variable with no record variance and a variable with a record that is not stored. */
const matrix = buildCdf({
  majority: "column",
  variables: [
    { name: "m", type: CDF_INT2, dims: [2, 3], records: Array.from({ length: 5 }, (_v, r) => [0, 10, 1, 11, 2, 12].map((value) => value + 100 * r)) },
    { name: "energy", type: CDF_REAL4, dims: [3], recordVariance: false, records: [[10, 100, 1000]] },
    { name: "gap", type: CDF_INT2, records: [[1], [2], [3], [4], [5]], ranges: [[0, 1], [3, 4]] },
  ],
});

/** Attributes only: the file has no variable. */
const attributes = buildCdf({
  extraFlags: 4,
  attributes: [
    { name: "Title", entries: [text("attributes only")] },
    { name: "Versions", entries: [{ type: CDF_INT4, value: [1, 2, 3], entry: 2 }, { type: CDF_REAL8, value: [0.5], entry: 5 }] },
  ],
});

/** Variables that the json output lists and that the value reader does not read. */
const unread = buildCdf({
  variables: [
    { name: "sparse", type: CDF_INT4, records: [[1], [2]], sparse: 1 },
    { name: "rle", type: CDF_INT4, records: [[1], [2]], compression: 1 },
    { name: "zstd", type: CDF_INT4, records: [[1], [2]], compression: 16 },
  ],
});

/** The good files, by file name. */
export const GOOD_CDF: Record<string, GoodCdf> = {
  "scalar.cdf": { bytes: scalar.bytes, options: { y: "density", x: "Epoch", title: "Proton density" } },
  "scalar-date.cdf": { bytes: scalar.bytes, options: { y: "density", x: "Epoch", time: "date" } },
  "vector.cdf": { bytes: vector.bytes, options: { y: "B_gse", x: "Epoch", time: "date" } },
  "types.cdf": { bytes: types.bytes, options: { y: "pair,i1,byte,i2,i4,i8,u1,u2,u4,r4,float,r8,double" } },
  "gzip.cdf": { bytes: gzip.bytes, options: { y: "wave", x: "t" }, spec: gzipSpec },
  "epoch16.cdf": { bytes: fine.bytes, options: { y: "counts", x: "Epoch" } },
  "matrix.cdf": { bytes: matrix.bytes, options: { y: "m,gap,energy" } },
  "attributes.cdf": { bytes: attributes.bytes, options: { y: "none" } },
  "unread.cdf": { bytes: unread.bytes, options: { y: "sparse" } },
};

const { gdr, vdr, vxr, adr, data } = scalar.offsets;
const size = scalar.bytes.byteLength;
const start = (...bytes: number[]) => {
  const out = scalar.bytes.slice();
  out.set(bytes);
  return out;
};

/** The bad files, by file name. Each file is the file scalar.cdf with one fault. */
export const BAD_CDF: Record<string, BadCdf> = {
  "not-cdf.cdf": { bytes: start(0x89, 0x50, 0x4e, 0x47), code: "E_INPUT", message: "the source is not a CDF file: it starts with 89504e47 0000ffff" },
  "version-2.cdf": { bytes: start(0xcd, 0xf2, 0x60, 0x02), code: "E_UNSUPPORTED", message: "the file is a CDF file of version 2; the reader reads version 3" },
  "file-compression.cdf": { bytes: start(0xcd, 0xf3, 0, 1, 0xcc, 0xcc, 0, 1), code: "E_UNSUPPORTED", message: "the file has compression of the whole file; the reader reads a file with no such compression" },
  "multi-file.cdf": { bytes: patch32(scalar.bytes, 8 + 32, 1), code: "E_UNSUPPORTED", message: "the file is a part of a multi-file CDF; the reader reads a CDF in one file" },
  "vax-encoding.cdf": { bytes: patch32(scalar.bytes, 8 + 28, 3), code: "E_UNSUPPORTED", message: "the encoding 3 uses the VAX number format" },
  "cut.cdf": { bytes: scalar.bytes.slice(0, vdr.density! + 100), code: "E_INPUT", message: `the zVDR record at offset ${vdr.density} has the size 344; the source has ${vdr.density! + 100} bytes` },
  "offset-outside.cdf": { bytes: patch64(scalar.bytes, gdr + 20, size + 4096), code: "E_INPUT", message: `the GDR: the offset ${size + 4096} is outside the source of ${size} bytes` },
  "offset-negative.cdf": { bytes: patch64(scalar.bytes, vxr.density![0]! + 36, -1), code: "E_INPUT", message: `the index of the variable density: the offset -1 is outside the source of ${size} bytes` },
  "loop-variables.cdf": {
    bytes: patch64(scalar.bytes, vdr.density! + 12, vdr.Epoch!),
    code: "E_INPUT",
    message: `the zVDR at offset ${vdr.density}: the record at offset ${vdr.Epoch} comes a second time; the file has a loop of records`,
  },
  "loop-index.cdf": {
    bytes: patch64(scalar.bytes, vxr.Epoch![0]! + 12, vxr.Epoch![0]!),
    code: "E_INPUT",
    message: `the index of the variable Epoch: the record at offset ${vxr.Epoch![0]} comes a second time; the file has a loop of records`,
  },
  "loop-attributes.cdf": {
    bytes: patch64(scalar.bytes, adr.TEXT! + 12, adr.Project!),
    code: "E_INPUT",
    message: `the ADR at offset ${adr.TEXT}: the record at offset ${adr.Project} comes a second time; the file has a loop of records`,
  },
  "wrong-type.cdf": { bytes: patch32(scalar.bytes, data.density![0]! + 8, 4), code: "E_INPUT", message: `the index of the variable density: the record at offset ${data.density![0]} has the type 4 (ADR); the reader needs VXR, VVR or CVVR` },
  "huge-record.cdf": { bytes: patch64(scalar.bytes, data.density![0]!, 2n ** 40n), code: "E_INPUT", message: `the VVR record at offset ${data.density![0]} has the size 1099511627776; the source has ${size} bytes` },
  "count.cdf": { bytes: patch32(scalar.bytes, gdr + 60, 5), code: "E_INPUT", message: "the list of the zVDR records has 2 record(s); the GDR gives the count 5" },
  "many-variables.cdf": { bytes: patch32(scalar.bytes, gdr + 60, 1000000), code: "E_LIMIT", message: "the GDR gives 1000000 zVariables; the limit is 4096 variables" },
  "many-dims.cdf": { bytes: patch32(scalar.bytes, vdr.density! + 340, 2000000000), code: "E_LIMIT", message: `the zVDR at offset ${vdr.density} gives 2000000000 dimensions; the limit is 10` },
  "data-type.cdf": { bytes: patch32(scalar.bytes, vdr.density! + 20, 99), code: "E_INPUT", message: `the zVDR at offset ${vdr.density} gives the unknown data type 99` },
  "records.cdf": { bytes: patch32(scalar.bytes, vxr.density![0]! + 32, 24), code: "E_INPUT", message: `the index of the variable density: the VXR at offset ${vxr.density![0]} gives the records 0 to 24; the variable has the records 0 to 23` },
};

/** One line for each variable of a json output, and one line for each global attribute. */
export function structureSummary(bytes: Uint8Array): string[] {
  const value = JSON.parse(new TextDecoder().decode(bytes)) as {
    encoding: string;
    majority: string;
    attributes: Array<{ name: string; entries: Array<{ type: string; value: unknown }> }>;
    variables: Array<{ name: string; kind: string; type: string; elements: number; dims: number[]; records: number; recordVariance: boolean; compression: string; sparse: boolean; attributes: Array<{ name: string }> }>;
  };
  return [
    `${value.encoding}, ${value.majority} majority`,
    ...value.attributes.map((attribute) => `attribute ${attribute.name}: ${attribute.entries.map((entry) => `${entry.type} ${JSON.stringify(entry.value)}`).join("; ")}`),
    ...value.variables.map(
      (v) =>
        `${v.kind}Variable ${v.name}: ${v.type}${v.elements > 1 ? ` of ${v.elements} elements` : ""}, dims [${v.dims.join(",")}], ${v.records} record(s)${v.recordVariance ? "" : ", no record variance"}, compression ${v.compression}${v.sparse ? ", sparse" : ""}, attributes [${v.attributes.map((a) => a.name).join(",")}]`,
    ),
  ];
}

/** The figure of a file: the layout, and for each trace its name, its point count, its first point and its last point. */
export function figureSummary(bytes: Uint8Array, options: CdfPlotOptions): { layout: unknown; traces: string[]; warnings: string[] } {
  const { figure, warnings } = cdfToFigure(bytes, options);
  const traces = figure.data.map((trace) => {
    const x = trace.x as number[];
    const y = trace.y as number[];
    return `${String(trace.name)}: ${y.length} point(s), from (${x[0]}, ${y[0]}) to (${x[x.length - 1]}, ${y[y.length - 1]})`;
  });
  return { layout: figure.layout, traces, warnings };
}

/** The text labels of an SVG of the plot stage, in the order of the document. */
export function svgLabels(svg: string): string[] {
  return [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((match) => match[1]!);
}

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as joinPath } from "node:path";
import { fileURLToPath } from "node:url";
import { readFits } from "../../../src/fits/reader.ts";
import { lasHeader } from "../../../src/mesh/las.ts";
import { MAX_ROWS } from "../../../src/wavedrom/reader.ts";
import { ascii, card, join, padBlock, BLOCK } from "../../support/fits-files.ts";
import { fixture } from "./fixtures.ts";

const encode = (value: string) => new TextEncoder().encode(value);
const text = (name: string) => new TextDecoder().decode(fixture(name));

// The pinned text inputs contain only ASCII. Stop before the next complete record exceeds the target.
function extend(target: number, head: string, row: (i: number) => string, limit = Infinity, tail = "") {
  const rows = [head];
  let size = head.length + tail.length;
  for (let i = 0; i < limit; i++) {
    const next = row(i);
    if (size + next.length > target) break;
    rows.push(next);
    size += next.length;
  }
  return encode(rows.join("") + tail);
}

function plot(target: number) {
  const figure = JSON.parse(text("plot"));
  const traces: { x: number[]; y: number[] }[] = figure.data;
  let size = JSON.stringify(figure).length;
  for (let i = 0; ; i++) {
    const trace = traces[i % traces.length];
    const x = trace.x.at(-1)! + 1;
    const y = trace.y[trace.y.length % 4];
    size += String(x).length + String(y).length + 2;
    if (size > target) break;
    trace.x.push(x);
    trace.y.push(y);
  }
  return encode(JSON.stringify(figure));
}

function table(target: number, name: "csv" | "tsv") {
  const [header, ...rows] = text(name).trimEnd().split(/\r?\n/);
  const eol = name === "csv" ? "\r\n" : "\n";
  return extend(target, header + eol, i => {
    const time = name === "csv" ? '"' + i + '"' : String(i);
    return rows[i % rows.length].replace(/^"?\d+"?/, time) + eol;
  });
}

function jcamp(target: number) {
  const source = text("jcamp");
  const begin = source.indexOf("\n", source.indexOf("##XYDATA=")) + 1;
  const samples = source.slice(begin, source.indexOf("##END=")).trim().split("\n")
    .flatMap(line => line.split(" ").slice(1));
  const head = (count: number) => source.slice(0, begin)
    .replace("##LASTX=1000", "##LASTX=" + (4000 - 50 * (count - 1)))
    .replace("##NPOINTS=61", "##NPOINTS=" + count);
  const tail = "##END=\n";
  const rows: string[] = [];
  let size = 0;
  for (let i = 0; ; i++) {
    const row = (4000 - i * 50) + " " + samples[i % samples.length] + "\n";
    size += row.length;
    if (size + tail.length + head(i + 1).length > target) break;
    rows.push(row);
  }
  return encode(head(rows.length) + rows.join("") + tail);
}

function wavedrom(target: number) {
  const { signal } = JSON.parse(text("wavedrom"));
  return extend(target, '{"signal":[', i => {
    const row = signal[i % signal.length];
    return (i ? "," : "") + JSON.stringify({ ...row, name: row.name + "-" + i });
  }, MAX_ROWS, "]}");
}

function vcd(target: number) {
  // The first eight signals keep their time window. Extra scopes alias the same codes.
  const input = text("vcd");
  const pre = input.slice(0, input.indexOf("$var"));
  const tail = input.slice(input.indexOf("$enddefinitions"));
  const declarations = input.slice(pre.length, -tail.length);
  let output = pre;
  for (let i = 0; ; i++) {
    const group = declarations.replace("top_level", "top_level_" + i).replace("module soc ", "module soc_" + i + " ");
    if (output.length + group.length + tail.length > target) break;
    output += group;
  }
  return encode(output + tail);
}

function touchstone(target: number) {
  const lines = text("touchstone").trimEnd().split("\n");
  const head = lines.splice(0, 3).join("\n") + "\n";
  return extend(target, head, i => ((i + 1) / 10).toFixed(1) + lines[i % lines.length].replace(/^\S+/, "") + "\n");
}

function fits(target: number) {
  const bytes = fixture("fits");
  const unit = readFits(bytes).units.at(-1)!;
  const [width, rows] = unit.axes;
  const header = new Uint8Array(bytes.subarray(0, unit.dataOffset));
  const data = new Uint8Array(Math.max(BLOCK, Math.floor((target - header.length) / BLOCK) * BLOCK));
  for (let i = 0; i < data.length; i++) data[i] = bytes[header.length + i % (width * rows)];
  const start = header.length - BLOCK;
  const at = new TextDecoder().decode(header.subarray(start)).indexOf("NAXIS2  ");
  header.set(ascii(card("NAXIS2", data.length / width)), start + at);
  return join(header, padBlock(data, 32));
}

function las(target: number) {
  const source = fixture("las");
  const { pointCount, pointOffset, pointSize } = lasHeader(source);
  const count = Math.max(pointCount, Math.floor((target - pointOffset) / pointSize));
  const bytes = new Uint8Array(pointOffset + count * pointSize);
  bytes.set(source.subarray(0, pointOffset));
  const view = new DataView(bytes.buffer);
  view.setBigUint64(247, BigInt(count), true);
  view.setBigUint64(255, BigInt(count), true);
  for (let i = 0; i < count; i++) {
    const start = pointOffset + i % pointCount * pointSize;
    const at = pointOffset + i * pointSize;
    bytes.set(source.subarray(start, start + pointSize), at);
    bytes[at + 14] = 0x11; // First and only return.
  }
  return bytes;
}

function dicom(target: number) {
  const source = Buffer.from(fixture("dicom"));
  const offset = source.length - 4;
  const columns = 2 * Math.floor(Math.sqrt(target - offset) / 2);
  const rows = 2 * Math.floor((target - offset) / (2 * columns));
  const bytes = new Uint8Array(offset + rows * columns);
  bytes.set(source.subarray(0, offset));
  const view = new DataView(bytes.buffer);
  // The nested sequence has another Rows field. Patch the last, top-level pair.
  for (const [tag, count] of [[16, rows], [17, columns]]) {
    const at = source.lastIndexOf(Buffer.from([40, 0, tag, 0, 85, 83, 2, 0]));
    view.setUint16(at + 8, count, true);
  }
  view.setUint32(offset - 4, rows * columns, true);
  for (let i = 0; i < rows * columns; i++) bytes[offset + i] = source[offset + (Math.floor(i / columns) % 2) * 2 + i % 2];
  return bytes;
}

function netcdf(target: number) {
  // The three CDF-5 records end the pinned file. Each holds time, temperature and three grid cells.
  const source = fixture("netcdf");
  const stride = 8 + 4 + 3 * 4;
  const offset = source.length - 3 * stride;
  const count = Math.max(3, Math.floor((target - offset) / stride));
  const bytes = new Uint8Array(offset + count * stride);
  bytes.set(source.subarray(0, offset));
  const view = new DataView(bytes.buffer);
  view.setBigUint64(4, BigInt(count));
  for (let i = 0; i < count; i++) {
    const start = offset + i % 3 * stride;
    bytes.set(source.subarray(start, start + stride), offset + i * stride);
    view.setFloat64(offset + i * stride, i * 10);
  }
  return bytes;
}

// Use only the optional corpus writers in a local probe. CI has no Python package dependency.
function external(name: string, target: number) {
  const python = process.env.SCIENG_SIZE_PYTHON;
  if (!python) throw new Error("Set SCIENG_SIZE_PYTHON for the optional corpus writers");
  const directory = mkdtempSync(joinPath(tmpdir(), "fit2-"));
  try {
    const script = fileURLToPath(new URL("./science/generate.py", import.meta.url));
    const source = joinPath(directory, "source.cdf");
    const output = joinPath(directory, "result.cdf");
    writeFileSync(source, fixture(name));
    execFileSync(python, [script, name, source, output, String(target)], { timeout: 60000 });
    return readFileSync(output);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

export const scienceSize: Record<string, (targetBytes: number) => Uint8Array | Promise<Uint8Array>> = {
  plot, csv: size => table(size, "csv"), tsv: size => table(size, "tsv"), jcamp, wavedrom, vcd, touchstone,
  fits, las, dicom, netcdf,
  ...(process.env.SCIENG_SIZE_PYTHON ? {
    cdf: (size: number) => external("cdf", size),
    hdf5: (size: number) => external("hdf5", size),
    netcdf4: (size: number) => external("netcdf4", size),
  } : {}),
};

export const scienceCaps: Record<string, { bytes: number; key?: string }> = {
  wavedrom: { bytes: wavedrom(Infinity).length },
};

export const scienceNotes: Record<string, string> = {
  plot: "Extend each trace in turn with the next x value and a repeated y sample.",
  csv: "Repeat quoted records at later times.",
  tsv: "Repeat tab-separated records at later times.",
  jcamp: "Repeat the infrared samples in AFFN form with one coordinate per sample. Update LASTX and NPOINTS.",
  wavedrom: "Repeat named signals with their bus labels up to the fixed 256-row limit.",
  vcd: "Repeat named scopes and signal declarations as aliases. Keep the original dump, changes and default selection.",
  touchstone: "Repeat the complex two-port samples at higher frequencies.",
  fits: "Extend the ASCII table with full blocks of magnitude rows. Update NAXIS2.",
  las: "Repeat the five points and update the LAS 1.4 point and first-return counts.",
  dicom: "Tile the four grey samples and update the dimensions and pixel length.",
  netcdf: "Extend the unlimited time dimension with repeated CDF-5 records at later times.",
  cdf: "Repeat series with NASA adaptive Huffman compression. Requires the optional SpacePy writer.",
  hdf5: "Extend the compressed image by repeating its rows and keep the chunk shape. Requires the optional h5py writer.",
  netcdf4: "Repeat temperature rows with the same units, compression and chunk shape. Requires the optional netCDF4 writer.",
};

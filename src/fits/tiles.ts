import { gunzipSync } from "node:zlib";
import { RenderError } from "../errors.ts";
import { BITPIX_VALUES, findCard, type FitsUnit } from "./reader.ts";
import { describeTable, type FitsColumn } from "./table.ts";
import { decodeRice } from "./rice.ts";
import type { PlaneValues } from "./image.ts";

/** The decoded size limit of one tile. */
const MAX_TILE_BYTES = 16 * 1048576;
const MAX_ROWS = 1000000;

function invalid(field: string): never {
  throw new RenderError("E_INPUT", "invalid FITS tile " + field);
}

function unsupported(method: string): never {
  throw new RenderError("E_UNSUPPORTED", "unsupported FITS tile compression: " + method);
}

function numberOf(unit: FitsUnit, key: string, fallback?: number): number {
  const value = findCard(unit.cards, key)?.value ?? fallback;
  if (typeof value !== "number" || !Number.isFinite(value)) invalid(key);
  return value;
}

/** The logical image axes, distinct from the width and row count of the binary table. */
export function tileAxes(unit: FitsUnit): number[] {
  const count = numberOf(unit, "ZNAXIS");
  if (count !== 2 && count !== 3) invalid("axis count");
  const axes = Array.from({ length: count }, (_, i) => numberOf(unit, "ZNAXIS" + (i + 1)));
  if (!axes.every(v => Number.isSafeInteger(v) && v > 0)) invalid("image dimensions");
  return axes;
}

/** The fixed part of a tiled image. The table and the logical tile grid must agree. */
function layout(unit: FitsUnit) {
  const method = String(findCard(unit.cards, "ZCMPTYPE")?.value ?? "");
  if (!["GZIP_1", "GZIP_2", "RICE_1"].includes(method)) unsupported(method);
  const axes = tileAxes(unit);
  const bitpix = numberOf(unit, "ZBITPIX");
  if (!BITPIX_VALUES.includes(bitpix)) invalid("ZBITPIX");
  const shape = axes.map((axis, i) => {
    const length = numberOf(unit, "ZTILE" + (i + 1), i === 0 ? axis : 1);
    if (!Number.isSafeInteger(length) || length < 1) invalid("dimensions");
    return Math.min(axis, length);
  });
  const grid = axes.map((axis, i) => Math.ceil(axis / shape[i]!));
  const table = describeTable(unit);
  if (grid.reduce((a, b) => a * b, 1) !== table.rows) invalid("row count");
  if (table.rows > MAX_ROWS) throw new RenderError("E_LIMIT", "too many FITS tile rows", { limit: "unregistered" });
  const heap = numberOf(unit, "THEAP", table.rowBytes * table.rows);
  if (!Number.isSafeInteger(heap) || heap < table.rowBytes * table.rows || heap > unit.dataBytes) invalid("heap start");
  const columns = new Map<string, FitsColumn>();
  for (const col of table.columns) {
    const name = col.name?.toUpperCase();
    if (!name) continue;
    if (columns.has(name)) invalid("duplicate column");
    columns.set(name, col);
  }
  const compressed = columns.get("COMPRESSED_DATA") ?? invalid("COMPRESSED_DATA");
  const gzip = columns.get("GZIP_COMPRESSED_DATA");
  if (columns.has("NULL_PIXEL_MASK")) unsupported("NULL_PIXEL_MASK");
  for (const col of [compressed, gzip]) {
    if (col && !/^1?[PQ]B(?:\(\d*\))?$/.test(col.format)) invalid("byte descriptor");
  }
  const scale = columns.get("ZSCALE");
  const zero = columns.get("ZZERO");
  const blank = columns.get("ZBLANK");
  const quantized = bitpix < 0 && scale !== undefined && zero !== undefined;
  if ((scale || zero) && !quantized) invalid("quantization columns");
  for (const col of [scale, zero]) if (col && (col.repeat !== 1 || !["D", "E"].includes(col.letter))) invalid("scale column");
  if (blank && (blank.repeat !== 1 || blank.letter !== "J")) invalid("ZBLANK column");
  const quant = findCard(unit.cards, "ZQUANTIZ")?.value ?? "NO_DITHER";
  if (quantized && quant !== "NO_DITHER" && quant !== "SUBTRACTIVE_DITHER_1" && quant !== "SUBTRACTIVE_DITHER_2") unsupported(String(quant));
  if (!quantized && quant !== "NO_DITHER" && quant !== "NONE") invalid("ZQUANTIZ");
  const seed = quantized && quant !== "NO_DITHER" ? numberOf(unit, "ZDITHER0") : undefined;
  if (seed !== undefined && (!Number.isInteger(seed) || seed < 1 || seed > 10000)) invalid("ZDITHER0");
  const dataType = quantized ? 32 : bitpix;
  let bytes = Math.abs(dataType) / 8;
  let block = 32;
  if (method === "RICE_1") {
    bytes = 4;
    for (const card of unit.cards) {
      if (!/^ZNAME[1-9]\d{0,2}$/.test(card.keyword)) continue;
      const key = "ZVAL" + card.keyword.slice(5);
      if (card.value === "BYTEPIX") bytes = numberOf(unit, key);
      if (card.value === "BLOCKSIZE") block = numberOf(unit, key);
    }
    if (dataType < 0 || ![1, 2, 4].includes(bytes) || ![16, 32].includes(block)) unsupported("RICE_1 parameters");
  }
  const maxSamples = shape.reduce((a, b) => a * b, 1);
  const tileBytes = maxSamples * Math.max(bytes, Math.abs(bitpix) / 8, method === "RICE_1" ? 4 : 1);
  if (tileBytes > MAX_TILE_BYTES) throw new RenderError("E_LIMIT", "FITS tile exceeds the decoded size limit", { limit: "unregistered" });
  const bscale = numberOf(unit, "BSCALE", 1);
  const bzero = numberOf(unit, "BZERO", 0);
  if (bscale === 0) invalid("BSCALE");
  const blankKey = bitpix > 0 ? "BLANK" : "ZBLANK";
  const missing = findCard(unit.cards, blankKey) ? numberOf(unit, blankKey) : undefined;
  if (missing !== undefined && !Number.isSafeInteger(missing)) invalid(blankKey);
  return { axes, shape, grid, bitpix, dataType, tileBytes, method, block, bytes, table, heap, compressed, gzip,
    scale, zero, blank, quant, seed, bscale, bzero, missing };
}

type Layout = ReturnType<typeof layout>;

/** The peak space for compressed image work apart from the plane and the PNG. */
export function tileWork(unit: FitsUnit): number {
  return layout(unit).tileBytes * 3;
}

/** Validates both words of a P or Q descriptor. The offset starts at THEAP, not at the table. */
function descriptor(view: DataView, heap: number, row: number, column: FitsColumn): Uint8Array {
  const p = row + column.offset;
  const short = column.letter === "P";
  const length = short ? view.getInt32(p) : Number(view.getBigInt64(p));
  const offset = short ? view.getInt32(p + 4) : Number(view.getBigInt64(p + 8));
  if (length < 0 || offset < 0 || (!length && offset) || offset + length > view.byteLength - heap) invalid("heap descriptor");
  return new Uint8Array(view.buffer, view.byteOffset + heap + offset, length);
}

/** Checks even the rows outside the selected plane before the first inflation. */
function checkRows(view: DataView, l: Layout): void {
  for (let i = 0; i < l.table.rows; i++) {
    const row = i * l.table.rowBytes;
    const normal = descriptor(view, l.heap, row, l.compressed);
    const fallback = l.gzip && descriptor(view, l.heap, row, l.gzip);
    if (Boolean(normal.length) === Boolean(fallback?.length)) invalid("heap data selection");
  }
}

/** Checks the table and heap references of a compressed image without decoding the pixels. */
export function checkTiles(bytes: Uint8Array, unit: FitsUnit): void {
  checkRows(new DataView(bytes.buffer, bytes.byteOffset + unit.dataOffset, unit.dataBytes), layout(unit));
}

/** Enforces the exact output size while inflating, then undoes byte-plane shuffling for GZIP_2. */
function inflate(data: Uint8Array, count: number, size: number, shuffle: boolean): DataView {
  const need = count * size;
  let raw: Uint8Array;
  try {
    raw = gunzipSync(data, { maxOutputLength: need });
  } catch {
    return invalid("Gzip stream or size");
  }
  if (raw.length !== need) invalid("Gzip size");
  if (!shuffle || size === 1) return new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const out = new Uint8Array(need);
  for (let i = 0; i < count; i++) for (let j = 0; j < size; j++) out[i * size + j] = raw[j * count + i]!;
  return new DataView(out.buffer);
}

/** The random numbers of FITS 4.0 appendix I. A single-precision table is part of the format. */
function randomTable(): Float32Array {
  const table = new Float32Array(10000);
  let seed = 1;
  for (let i = 0; i < table.length; i++) {
    seed = (16807 * seed) % 2147483647;
    table[i] = seed / 2147483647;
  }
  return table;
}

const RANDOM = randomTable();

/** The starting index for a tile and the sequence for successive samples, including blanks. */
function dither(row: number, seed: number): () => number {
  let base = (row + seed - 1) % 10000;
  let index = Math.floor(RANDOM[base]! * 500);
  return () => {
    const number = RANDOM[index++]!;
    if (index >= 10000) {
      base = (base + 1) % 10000;
      index = Math.floor(RANDOM[base]! * 500);
    }
    return number;
  };
}

/** Reads a fixed scalar column of the quantization table. */
function scalar(view: DataView, p: number, column: FitsColumn): number {
  const at = p + column.offset;
  const value = column.letter === "D" ? view.getFloat64(at) : column.letter === "E" ? view.getFloat32(at) : view.getInt32(at);
  const result = value * column.scale + column.zero;
  if (!Number.isFinite(result)) invalid("scale or zero");
  return result;
}

type Getter = (view: DataView, at: number) => number;

/** Reads one logical image plane, decoding only tiles that touch the plane. */
export function readTiles(bytes: Uint8Array, unit: FitsUnit, plane: number, getters: Readonly<Record<number, Getter>>): PlaneValues {
  const l = layout(unit);
  const view = new DataView(bytes.buffer, bytes.byteOffset + unit.dataOffset, unit.dataBytes);
  checkRows(view, l);
  const [width, height, depth = 1] = l.axes as [number, number, number?];
  const [tw, th, td = 1] = l.shape as [number, number, number?];
  const [nx, ny] = l.grid as [number, number];
  if (width > 65535 || height > 65535 || width * height > 67108864) throw new RenderError("E_LIMIT", "FITS tile image exceeds the pixel limit", { limit: "unregistered" });
  const values = new Float64Array(width * height);
  const z = Math.floor((plane - 1) / td);
  let blank = 0;
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const row = (z * ny + y) * nx + x;
    const p = row * l.table.rowBytes;
    const w = Math.min(tw, width - x * tw);
    const h = Math.min(th, height - y * th);
    const count = w * h * Math.min(td, depth - z * td);
    let data = descriptor(view, l.heap, p, l.compressed);
    const fallback = data.length === 0;
    if (fallback) data = descriptor(view, l.heap, p, l.gzip!);
    const type = fallback ? l.bitpix : l.dataType;
    const size = Math.abs(type) / 8;
    const rice = !fallback && l.method === "RICE_1" ? decodeRice(data, count, l.bytes, l.block) : undefined;
    const raw = rice ? undefined : inflate(data, count, size, !fallback && l.method === "GZIP_2");
    const scale = !fallback && l.scale ? scalar(view, p, l.scale) : 1;
    const zero = !fallback && l.zero ? scalar(view, p, l.zero) : 0;
    const missing = l.blank ? scalar(view, p, l.blank) : l.missing;
    const random = !fallback && l.seed !== undefined ? dither(row, l.seed) : undefined;
    const start = ((plane - 1) % td) * w * h;
    if (random) for (let i = 0; i < start; i++) random();
    for (let i = 0; i < w * h; i++) {
      const at = start + i;
      const stored = rice ? rice[at]! : getters[type]!(raw!, at * size);
      const adjusted = random ? stored - random() + 0.5 : stored;
      const physical = random && l.quant === "SUBTRACTIVE_DITHER_2" && stored === -2147483647 ? 0 : adjusted * scale + zero;
      const value = type > 0 && stored === missing ? Number.NaN : physical * l.bscale + l.bzero;
      const target = (y * th + Math.floor(i / w)) * width + x * tw + i % w;
      if (Number.isFinite(value)) values[target] = value;
      else {
        values[target] = Number.NaN;
        blank++;
      }
    }
  }
  return { values, blank };
}

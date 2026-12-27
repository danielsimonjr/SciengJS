import { RenderError } from "../../../../src/errors.ts";
import { checkImageMemory, chooseImage } from "../../../../src/fits/image.ts";
import { writeGreyPng } from "../../../../src/fits/png.ts";
import { findCard, readFits } from "../../../../src/fits/reader.ts";
import { readImageOptions } from "../../../../src/fits/render.ts";
import { greyOf } from "../../../../src/fits/stretch.ts";
import { modelLimits } from "../../../../src/limits.ts";
import { collectChunkUses, writeContainer } from "../../../../src/model/container.ts";
import { parseModelJson } from "../../../../src/model/json.ts";
import { readModelContainer } from "../../../../src/model/reader.ts";

const memory = 128;
const limits = modelLimits({}, memory);
const version = { version: "0.1", minVersion: "0.1" };

function unsupported(): never {
  throw new RenderError("E_UNSUPPORTED", "the FITS slice requires one dense int16, float32 or float64 image");
}

// Keep the FITS bytes in their original order. Only the mask needs a new allocation.
export function fitsToScng(bytes: Uint8Array): Uint8Array {
  const file = readFits(bytes);
  const { unit, width, height } = chooseImage(file, {});
  if (file.units.length !== 1 || unit.kind !== "image" || unit.axes.length !== 2) unsupported();
  checkImageMemory(width, height, memory);
  const dtype = unit.bitpix === 16 ? "int16" : unit.bitpix === -32 ? "float32" : unit.bitpix === -64 ? "float64" : unsupported();
  const data = bytes.subarray(unit.dataOffset, unit.dataOffset + unit.dataBytes);
  const pixels = { endian: "big" };
  const chunks = new Map<object, Uint8Array>([[pixels, data]]);
  const blank = findCard(unit.cards, "BLANK")?.value;
  let mask;
  if (dtype === "int16" && typeof blank === "number") {
    const valid = new Uint8Array(Math.ceil(width * height / 8));
    const stored = new DataView(data.buffer, data.byteOffset, data.length);
    for (let i = 0; i < width * height; i++) {
      if (stored.getInt16(i * 2) !== blank) valid[i >> 3] |= 1 << (i % 8);
    }
    const ref = {};
    chunks.set(ref, valid);
    mask = { chunks: [ref] };
  }
  const values = {
    dtype, shape: [height, width], dims: ["_y", "_x"], chunks: [pixels],
    scale: findCard(unit.cards, "BSCALE")?.value ?? 1,
    offset: findCard(unit.cards, "BZERO")?.value ?? 0,
    ...(mask ? { mask } : {}),
  };
  const doc = {
    scieng: version,
    vocabularies: { data: { ...version, id: "data", required: true } },
    source: { type: "fits", bytes: bytes.byteLength },
    root: { type: "data:variable", props: { name: "image" }, children: [
      { type: "data:attribute", props: { name: "pixels", value: values } },
      ...unit.cards.map(card => {
        const value = typeof card.value === "string" ? card.value : card.value === undefined ? undefined :
          { dtype: typeof card.value === "boolean" ? "bool" : "float64", values: [card.value], shape: [], dims: [] };
        return { type: "data:attribute", props: { name: card.keyword, value },
          children: card.comment === undefined ? [] : [{ type: "core:comment", props: { text: card.comment } }] };
      }),
    ] },
  };
  return writeContainer(doc, chunks, limits, text => {
    const model = parseModelJson(text, limits);
    return { model, uses: collectChunkUses(model, limits) };
  });
}

type Checked = ReturnType<typeof readModelContainer>;
interface ArrayField {
  dtype: string;
  shape: number[];
  chunks?: object[];
  scale?: number;
  offset?: number;
  mask?: { chunks: object[] } | boolean[];
}

// The validator returns decoded little-endian bytes. Only the typed pixel array enters the projection.
export function readPhysical({ model, chunks }: Checked) {
  const plane = model.root.children?.[0];
  if (plane?.type !== "data:attribute" || plane.props?.name !== "pixels") unsupported();
  const array = plane.props.value as ArrayField | undefined;
  if (model.root.type !== "data:variable" || !array || array.shape.length !== 2 || !Array.isArray(array.chunks)) unsupported();
  const { dtype, shape: [height, width], scale = 1, offset = 0 } = array;
  const bytes = chunks.get(array.chunks[0]);
  if (!bytes || Array.isArray(array.mask)) unsupported();
  const mask = array.mask && chunks.get(array.mask.chunks[0]);
  if (array.mask && !mask) unsupported();
  checkImageMemory(width, height, memory);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const stored = dtype === "int16" ? (i: number) => view.getInt16(i * 2, true) :
    dtype === "float32" ? (i: number) => view.getFloat32(i * 4, true) :
    dtype === "float64" ? (i: number) => view.getFloat64(i * 8, true) : unsupported();
  function at(i: number) {
    if (!Number.isInteger(i) || i < 0 || i >= width * height) throw new RangeError("outside the image");
    if (mask && !(mask[i >> 3] & (1 << (i % 8)))) return undefined;
    return offset + scale * stored(i);
  }
  return { width, height, at };
}

export function scngToPng(bytes: Uint8Array, raw: Record<string, unknown> = {}) {
  const { width, height, at } = readPhysical(readModelContainer(bytes, limits));
  const options = readImageOptions(raw);
  if (options.hdu !== undefined || options.plane !== undefined) unsupported();
  const pixel = (i: number) => at(i) ?? NaN;
  // Sort indices for the percentile lookup. Fixed physical limits need no sort.
  const order: number[] = [];
  if (options.min === undefined || options.max === undefined) {
    for (let i = 0; i < height * width; i++) if (Number.isFinite(pixel(i))) order.push(i);
    order.sort((a, b) => pixel(a) - pixel(b));
  }
  function percentile(p: number) {
    if (!order.length) return NaN;
    const rank = p * (order.length - 1) / 100;
    const below = Math.floor(rank);
    const low = pixel(order[below]);
    return low + (rank - below) * (pixel(order[Math.ceil(rank)]) - low);
  }
  const range = { low: options.min ?? percentile(100 - options.percentile), high: options.max ?? percentile(options.percentile) };
  const grey = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const value = pixel((height - 1 - y) * width + x);
      if (Number.isFinite(value)) grey[y * width + x] = greyOf(value, range, options.stretch);
    }
  }
  return writeGreyPng(width, height, grey);
}

// One header followed by one dense image. Only the END marker, spaces and zero fill are syntax.
export function imageRanges(bytes: Uint8Array, model: Checked["model"]) {
  const unit = readFits(bytes).units[0];
  const ranges: { start: number; end: number; kind: "typed" | "syntax"; pointer?: string }[] = [];
  const decoder = new TextDecoder();
  for (const [i,card] of unit.cards.entries()) {
    const start = i * 80;
    const keyword = decoder.decode(bytes.subarray(start, start + 8)).trimEnd();
    const entry = model.root.children?.[i+1];
    if (keyword !== card.keyword || entry?.props?.name !== keyword) unsupported();
    ranges.push({ start, end: start + 80, kind: "typed", pointer: "/root/children/" + (i+1) });
  }
  const end = unit.cards.length * 80;
  if (!/^END +$/.test(decoder.decode(bytes.subarray(end, unit.dataOffset)))) unsupported();
  ranges.push({ start: end, end: unit.dataOffset, kind: "syntax" });
  const last = unit.dataOffset + unit.dataBytes;
  ranges.push({ start: unit.dataOffset, end: last, kind: "typed", pointer: "/root/children/0/props/value" });
  if (last < bytes.length) {
    if (bytes.subarray(last).some(v => v !== 0)) unsupported();
    ranges.push({ start: last, end: bytes.length, kind: "syntax" });
  }
  return ranges;
}

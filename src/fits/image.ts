import { isTileImage } from "./table.ts";
import { readTiles, tileAxes } from "./tiles.ts";
import { RenderError } from "../errors.ts";
import { findCard, type FitsFile, type FitsUnit } from "./reader.ts";

/** The largest number of pixels of an image. */
export const MAX_PIXELS = 67108864;
/** The longest side of an image, in pixels. */
export const MAX_SIDE = 65535;
/** The work memory of one pixel, in bytes: its value, its place in the sorted copy, its grey level and its byte in the rows of the PNG. */
export const WORK_BYTES_PER_PIXEL = 18;

/** The image that a render draws: its unit, its size and its plane. */
export interface ImageChoice {
  unit: FitsUnit;
  /** NAXIS1. */
  width: number;
  /** NAXIS2. */
  height: number;
  /** NAXIS3, or 1 for an image of two axes. */
  planes: number;
  /** The plane to draw, from 1. */
  plane: number;
  warnings: string[];
}

/** The options that choose the image. */
export interface ChoiceOptions {
  /** The index of the unit, from 0. */
  hdu?: number;
  /** The plane of a cube, from 1. */
  plane?: number;
}

/** Why a unit is not an image that the stage draws, or undefined when the stage draws it. */
function refusal(unit: FitsUnit): RenderError | undefined {
  if (unit.kind === "bintable" && findCard(unit.cards, "ZIMAGE")?.value === true) {
    if (findCard(unit.cards, "ZNAXIS")) return undefined;
    return new RenderError("E_UNSUPPORTED", `unit ${unit.index} holds a tile-compressed image without ZNAXIS`);
  }
  if (unit.kind === "groups") return new RenderError("E_UNSUPPORTED", `unit ${unit.index} holds random groups; the engine draws no random groups`);
  if (unit.kind !== "image") return new RenderError("E_INPUT", `unit ${unit.index} is a ${unit.kind} unit, not an image`);
  if (unit.axes.length !== 2 && unit.axes.length !== 3) {
    return new RenderError("E_INPUT", `unit ${unit.index} has ${unit.axes.length} axes; an image output needs 2 or 3`);
  }
  if (unit.axes.includes(0)) return new RenderError("E_INPUT", `unit ${unit.index} has an axis of length 0`);
  return undefined;
}

/** The unit of the option hdu, or the first unit that the stage draws. */
function chooseUnit(file: FitsFile, hdu: number | undefined): FitsUnit {
  if (hdu !== undefined) {
    const unit = file.units[hdu];
    if (unit === undefined) throw new RenderError("E_INPUT", `option hdu is ${hdu}; the file has the units 0 to ${file.units.length - 1}`);
    const why = refusal(unit);
    if (why !== undefined) throw why;
    return unit;
  }
  let unsupported: RenderError | undefined;
  for (const unit of file.units) {
    const why = refusal(unit);
    if (why === undefined) return unit;
    if (unit.kind === "bintable" && why.code === "E_UNSUPPORTED") unsupported ??= why;
  }
  throw unsupported ?? new RenderError("E_INPUT", "the file holds no image of two or three axes");
}

/**
 * Chooses the image of a render. The option hdu names the unit. Without it, the image is the first unit with two or
 * three axes and no axis of length 0. The option plane names the plane of a cube, from 1. Without it, the plane is 1,
 * and a cube of more than one plane gives a warning. A unit that is no such image rejects with E_INPUT. A
 * tile-compressed image needs ZNAXIS and random groups reject with E_UNSUPPORTED.
 */
export function chooseImage(file: FitsFile, options: ChoiceOptions): ImageChoice {
  const unit = chooseUnit(file, options.hdu);
  const [width, height, depth] = (isTileImage(unit) ? tileAxes(unit) : unit.axes) as [number, number, number | undefined];
  const planes = depth ?? 1;
  const warnings: string[] = [];
  if (options.plane !== undefined) {
    if (depth === undefined) throw new RenderError("E_INPUT", `option plane needs a cube; unit ${unit.index} has 2 axes`);
    if (options.plane > planes) throw new RenderError("E_INPUT", `option plane is ${options.plane}; unit ${unit.index} has ${planes} planes`);
  } else if (planes > 1) {
    warnings.push(`unit ${unit.index} is a cube of ${planes} planes; the image shows plane 1 (see the option plane)`);
  }
  return { unit, width, height, planes, plane: options.plane ?? 1, warnings };
}

/**
 * Checks the size of an image before an array of its pixels exists. More than MAX_PIXELS pixels, a side of more than
 * MAX_SIDE pixels, and a work memory over maxMemoryMb megabytes reject with E_LIMIT.
 */
export function checkImageMemory(width: number, height: number, maxMemoryMb: number, scratch = 0): void {
  if (width * height > MAX_PIXELS) {
    throw new RenderError("E_LIMIT", `the image has ${width} by ${height} pixels; the limit is ${MAX_PIXELS} pixels`, { limit: "unregistered" });
  }
  if (width > MAX_SIDE || height > MAX_SIDE) {
    throw new RenderError("E_LIMIT", `the image has ${width} by ${height} pixels; the limit of a side is ${MAX_SIDE} pixels`, { limit: "unregistered" });
  }
  const need = width * height * WORK_BYTES_PER_PIXEL + scratch;
  const limit = Math.floor(maxMemoryMb * 1048576);
  if (need > limit) {
    throw new RenderError("E_LIMIT", `the image of ${width} by ${height} pixels needs ${need} bytes of work memory; the limit of maxMemoryMb is ${limit} bytes`, { limit: "maxMemoryMb" });
  }
}

/** The number value of a card, or the fallback when the header has no such card. The reader checked the kind of the value. */
function numberOf(unit: FitsUnit, keyword: string, fallback: number): number {
  const value = findCard(unit.cards, keyword)?.value;
  return typeof value === "number" ? value : fallback;
}

/** The read of one stored number at a byte position. */
type Getter = (view: DataView, at: number) => number;

const GETTERS: Readonly<Record<number, Getter>> = {
  8: (view, at) => view.getUint8(at),
  16: (view, at) => view.getInt16(at),
  32: (view, at) => view.getInt32(at),
  64: (view, at) => Number(view.getBigInt64(at)),
  [-32]: (view, at) => view.getFloat32(at),
  [-64]: (view, at) => view.getFloat64(at),
};

/** The pixel values of one plane, in the order of the file, and the count of the pixels with no value. */
export interface PlaneValues {
  /** The value of each pixel: BZERO plus BSCALE times the stored number. A pixel with no value is NaN. */
  values: Float64Array;
  /** The count of the pixels with no value: a BLANK pixel and a value that is not finite. */
  blank: number;
}

/**
 * Reads the pixels of the chosen plane. The numbers of the file are big-endian. A stored integer that equals BLANK
 * has no value. A value that is not finite after the scaling has no value. The reader of the file checked that the
 * data of the unit is in the bytes.
 */
export function readPlane(bytes: Uint8Array, choice: ImageChoice): PlaneValues {
  const { unit, width, height } = choice;
  if (isTileImage(unit)) return readTiles(bytes, unit, choice.plane, GETTERS);
  const bitpix = unit.bitpix;
  const size = Math.abs(bitpix) / 8;
  const count = width * height;
  const base = unit.dataOffset + (choice.plane - 1) * count * size;
  const bscale = numberOf(unit, "BSCALE", 1);
  const bzero = numberOf(unit, "BZERO", 0);
  const blankValue = bitpix > 0 ? numberOf(unit, "BLANK", Number.NaN) : Number.NaN;
  const values = new Float64Array(count);
  let blank = 0;
  const identity = bscale === 1 && bzero === 0;
  const hasBlank = !Number.isNaN(blankValue);

  if (bitpix === 8) {
    if (!hasBlank && identity) {
      for (let i = 0; i < count; i++) values[i] = bytes[base + i]!;
    } else if (!hasBlank && Number.isFinite(bzero) && Number.isFinite(bzero + bscale * 255)) {
      for (let i = 0; i < count; i++) values[i] = bzero + bscale * bytes[base + i]!;
    } else {
      for (let i = 0; i < count; i++) {
        const stored = bytes[base + i]!;
        const value = stored === blankValue ? Number.NaN : bzero + bscale * stored;
        if (Number.isFinite(value)) values[i] = value;
        else {
          values[i] = Number.NaN;
          blank += 1;
        }
      }
    }
    return { values, blank };
  }

  if (bitpix === 16) {
    if (!hasBlank && identity) {
      for (let i = 0, at = base; i < count; i++, at += 2) {
        values[i] = ((bytes[at]! << 24) >> 16) | bytes[at + 1]!;
      }
    } else if (!hasBlank && Number.isFinite(bzero + bscale * -32768) && Number.isFinite(bzero + bscale * 32767)) {
      for (let i = 0, at = base; i < count; i++, at += 2) {
        values[i] = bzero + bscale * (((bytes[at]! << 24) >> 16) | bytes[at + 1]!);
      }
    } else {
      for (let i = 0, at = base; i < count; i++, at += 2) {
        const stored = ((bytes[at]! << 24) >> 16) | bytes[at + 1]!;
        const value = stored === blankValue ? Number.NaN : bzero + bscale * stored;
        if (Number.isFinite(value)) values[i] = value;
        else {
          values[i] = Number.NaN;
          blank += 1;
        }
      }
    }
    return { values, blank };
  }

  if (bitpix === 32) {
    if (!hasBlank && identity) {
      for (let i = 0, at = base; i < count; i++, at += 4) {
        values[i] = (bytes[at]! << 24) | (bytes[at + 1]! << 16) | (bytes[at + 2]! << 8) | bytes[at + 3]!;
      }
    } else if (!hasBlank && Number.isFinite(bzero + bscale * -2147483648) && Number.isFinite(bzero + bscale * 2147483647)) {
      for (let i = 0, at = base; i < count; i++, at += 4) {
        values[i] = bzero + bscale * ((bytes[at]! << 24) | (bytes[at + 1]! << 16) | (bytes[at + 2]! << 8) | bytes[at + 3]!);
      }
    } else {
      for (let i = 0, at = base; i < count; i++, at += 4) {
        const stored = (bytes[at]! << 24) | (bytes[at + 1]! << 16) | (bytes[at + 2]! << 8) | bytes[at + 3]!;
        const value = stored === blankValue ? Number.NaN : bzero + bscale * stored;
        if (Number.isFinite(value)) values[i] = value;
        else {
          values[i] = Number.NaN;
          blank += 1;
        }
      }
    }
    return { values, blank };
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset + base, count * size);
  if (bitpix === -32) {
    if (identity) {
      for (let i = 0, at = 0; i < count; i++, at += 4) {
        const value = view.getFloat32(at);
        if (Number.isFinite(value)) values[i] = value === 0 ? 0 : value;
        else {
          values[i] = Number.NaN;
          blank += 1;
        }
      }
    } else {
      for (let i = 0, at = 0; i < count; i++, at += 4) {
        const value = bzero + bscale * view.getFloat32(at);
        if (Number.isFinite(value)) values[i] = value;
        else {
          values[i] = Number.NaN;
          blank += 1;
        }
      }
    }
    return { values, blank };
  }

  if (bitpix === -64) {
    if (identity) {
      for (let i = 0, at = 0; i < count; i++, at += 8) {
        const value = view.getFloat64(at);
        if (Number.isFinite(value)) values[i] = value === 0 ? 0 : value;
        else {
          values[i] = Number.NaN;
          blank += 1;
        }
      }
    } else {
      for (let i = 0, at = 0; i < count; i++, at += 8) {
        const value = bzero + bscale * view.getFloat64(at);
        if (Number.isFinite(value)) values[i] = value;
        else {
          values[i] = Number.NaN;
          blank += 1;
        }
      }
    }
    return { values, blank };
  }

  for (let i = 0, at = 0; i < count; i++, at += 8) {
    const stored = Number(view.getBigInt64(at));
    const value = stored === blankValue ? Number.NaN : bzero + bscale * stored;
    if (Number.isFinite(value)) values[i] = value;
    else {
      values[i] = Number.NaN;
      blank += 1;
    }
  }
  return { values, blank };
}

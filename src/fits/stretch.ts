import { STRETCHES } from "../option-limits.ts";
import { isWasmKernelsAvailable, STRETCH_WASM_MIN_PIXELS, stretchGreyPixels } from "../wasm/index.ts";

export { STRETCHES } from "../option-limits.ts";

/** One stretch of an image. */
export type Stretch = (typeof STRETCHES)[number];

/** The factor of the log stretch: the result is log10(1 + LOG_FACTOR t) / log10(1 + LOG_FACTOR). */
export const LOG_FACTOR = 1000;
/** The factor of the asinh stretch: the result is asinh(ASINH_FACTOR t) / asinh(ASINH_FACTOR). */
export const ASINH_FACTOR = 10;
/** The default of the option percentile. */
export const DEFAULT_PERCENTILE = 99.5;

const LOG_DENOM = Math.log10(1 + LOG_FACTOR);
const ASINH_DENOM = Math.asinh(ASINH_FACTOR);

/** Fine-region cutoff for steep stretches (`log` and `sqrt`): exact power of two `1 / 64`. */
const FINE_LIMIT = 1 / 64;
const FINE_BINS = 4096;
const FINE_SCALE = FINE_BINS / FINE_LIMIT;
const COARSE_BINS = 4096;
const ASINH_BINS = 8192;

interface TwoLevelLut {
  fine: Int16Array;
  coarse: Int16Array;
}

let sqrtLut: TwoLevelLut | null = null;
let logLut: TwoLevelLut | null = null;
let asinhLut: Int16Array | null = null;

/**
 * Builds a uniform lookup table over `[0, maxT]` with `bins` entries. Each entry stores the exact rounded grey level
 * `0..255` when both ends of the bin (expanded by a `1e-12` margin against float rounding) map to the same level away
 * from any `.5` boundary, or `-1` when the caller must evaluate the exact formula.
 */
function buildUniformLut(kind: Stretch, bins: number, maxT: number): Int16Array {
  const lut = new Int16Array(bins + 1);
  const step = maxT / bins;
  for (let b = 0; b < bins; b++) {
    const t0 = Math.max(0, b * step - 1e-12);
    const t1 = Math.min(1, (b + 1) * step + 1e-12);
    const y0 = 255 * stretchOf(t0, kind);
    const y1 = 255 * stretchOf(t1, kind);
    const g0 = Math.round(y0);
    const g1 = Math.round(y1);
    const safe = g0 === g1 && Math.abs(y0 - g0) < 0.499999 && Math.abs(y1 - g1) < 0.499999;
    lut[b] = safe ? g0 : -1;
  }
  lut[bins] = -1;
  return lut;
}

function getSqrtLut(): TwoLevelLut {
  if (sqrtLut === null) {
    sqrtLut = {
      fine: buildUniformLut("sqrt", FINE_BINS, FINE_LIMIT),
      coarse: buildUniformLut("sqrt", COARSE_BINS, 1),
    };
  }
  return sqrtLut;
}

function getLogLut(): TwoLevelLut {
  if (logLut === null) {
    logLut = {
      fine: buildUniformLut("log", FINE_BINS, FINE_LIMIT),
      coarse: buildUniformLut("log", COARSE_BINS, 1),
    };
  }
  return logLut;
}

function getAsinhLut(): Int16Array {
  if (asinhLut === null) asinhLut = buildUniformLut("asinh", ASINH_BINS, 1);
  return asinhLut;
}

/** The pixel values that draw black and white. */
export interface Limits {
  low: number;
  high: number;
}

/** The options that give the limits of an image. */
export interface LimitOptions {
  min?: number;
  max?: number;
  /** The upper percentile, above 50 and not more than 100. The lower percentile is 100 less this number. */
  percentile: number;
}

/**
 * The percentile of sorted values, from 0 to 100. The rank is the percentile times the count less 1, divided by 100.
 * A rank between two values interpolates linearly. The list is in ascending order and holds one value or more.
 */
export function percentileOf(sorted: Float64Array, percentile: number): number {
  const rank = (percentile * (sorted.length - 1)) / 100;
  const below = Math.floor(rank);
  const low = sorted[below]!;
  if (below + 1 >= sorted.length) return low;
  return low + (rank - below) * (sorted[below + 1]! - low);
}

/**
 * Partitions `values[left..right]` in place so `values[k]` holds the element that would sit at index `k` in ascending
 * order, with all elements before `k` not greater and all elements after `k` not less. Returns `k` when `values[k + 1]`
 * is already in order, or the smallest right bound `> k` containing the next order statistic.
 */
function selectNth(values: Float64Array, left: number, right: number, k: number): number {
  let lo = left;
  let hi = right;
  while (hi - lo > 16) {
    const mid = (lo + hi) >>> 1;
    if (values[mid]! < values[lo]!) {
      const t = values[lo]!;
      values[lo] = values[mid]!;
      values[mid] = t;
    }
    if (values[hi]! < values[lo]!) {
      const t = values[lo]!;
      values[lo] = values[hi]!;
      values[hi] = t;
    }
    if (values[hi]! < values[mid]!) {
      const t = values[mid]!;
      values[mid] = values[hi]!;
      values[hi] = t;
    }
    const pivot = values[mid]!;
    const sentinel = hi - 1;
    values[mid] = values[sentinel]!;
    values[sentinel] = pivot;
    let i = lo;
    let j = sentinel;
    for (;;) {
      while (values[++i]! < pivot) {}
      while (values[--j]! > pivot) {}
      if (i >= j) break;
      const t = values[i]!;
      values[i] = values[j]!;
      values[j] = t;
    }
    values[sentinel] = values[i]!;
    values[i] = pivot;
    if (k < i) hi = i - 1;
    else if (k > i) lo = i + 1;
    else return hi;
  }
  for (let i = lo + 1; i <= hi; i++) {
    const v = values[i]!;
    let j = i - 1;
    while (j >= lo && values[j]! > v) {
      values[j + 1] = values[j]!;
      j--;
    }
    values[j + 1] = v;
  }
  return k;
}

/**
 * Selects the percentile at `percentile` from an unsorted slice `values[left..right]` representing a subset of
 * `count` finite values, partitioning in place without sorting the full array.
 */
function selectPercentile(values: Float64Array, left: number, right: number, count: number, percentile: number): number {
  const rank = (percentile * (count - 1)) / 100;
  const below = Math.floor(rank);
  const bound = selectNth(values, left, right, below);
  const low = values[below]!;
  if (below + 1 >= count) return low;
  const frac = rank - below;
  if (frac === 0) return low + 0;
  let next = values[below + 1]!;
  if (bound > below) {
    for (let i = below + 2; i <= bound; i++) {
      const v = values[i]!;
      if (v < next) next = v;
    }
  }
  return low + frac * (next - low);
}

/** Resolves a lower-tail percentile from the values strictly below `tLo` and equal to `tLo`, or returns NaN to fall back. */
function resolveLowBucket(
  loBuf: Float64Array,
  loLess: number,
  loEq: number,
  loCap: number,
  tLo: number,
  count: number,
  percentile: number,
): number {
  const rank = (percentile * (count - 1)) / 100;
  const below = Math.floor(rank);
  const frac = rank - below;
  if (below < loLess) {
    if (loLess > loCap) return Number.NaN;
    if (below + 1 < loLess) {
      const bound = selectNth(loBuf, 0, loLess - 1, below);
      const v0 = loBuf[below]!;
      if (frac === 0) return v0 + 0;
      let v1 = loBuf[below + 1]!;
      if (bound > below) {
        for (let i = below + 2; i <= bound; i++) {
          const v = loBuf[i]!;
          if (v < v1) v1 = v;
        }
      }
      return v0 + frac * (v1 - v0);
    }
    // below === loLess - 1: v0 is max(loBuf[0..loLess-1])
    let v0 = loBuf[0]!;
    for (let i = 1; i < loLess; i++) {
      const v = loBuf[i]!;
      if (v > v0) v0 = v;
    }
    if (below + 1 >= count) return v0;
    if (frac === 0) return v0 + 0;
    if (loEq === 0) return Number.NaN;
    return v0 + frac * (tLo - v0);
  }
  if (below < loLess + loEq) {
    if (below + 1 >= count) return tLo;
    if (frac === 0) return tLo + 0;
    if (below + 1 < loLess + loEq) return tLo + 0;
    return Number.NaN;
  }
  return Number.NaN;
}

/** Resolves an upper-tail percentile from the values strictly above `tHi` and equal to `tHi`, or returns NaN to fall back. */
function resolveHighBucket(
  hiBuf: Float64Array,
  hiGreater: number,
  hiEq: number,
  hiCap: number,
  tHi: number,
  count: number,
  percentile: number,
): number {
  const hiStart = count - hiGreater;
  const hiEqStart = hiStart - hiEq;
  const rank = (percentile * (count - 1)) / 100;
  const below = Math.floor(rank);
  const frac = rank - below;
  if (below >= hiStart) {
    if (hiGreater > hiCap) return Number.NaN;
    const idx = below - hiStart;
    const bound = selectNth(hiBuf, 0, hiGreater - 1, idx);
    const v0 = hiBuf[idx]!;
    if (below + 1 >= count) return v0;
    if (frac === 0) return v0 + 0;
    let v1 = hiBuf[idx + 1]!;
    if (bound > idx) {
      for (let i = idx + 2; i <= bound; i++) {
        const v = hiBuf[i]!;
        if (v < v1) v1 = v;
      }
    }
    return v0 + frac * (v1 - v0);
  }
  if (below >= hiEqStart) {
    if (below + 1 >= count) return tHi;
    if (frac === 0) return tHi + 0;
    if (below + 1 < hiStart) return tHi + 0;
    if (hiGreater === 0 || hiGreater > hiCap) return Number.NaN;
    let v1 = hiBuf[0]!;
    for (let i = 1; i < hiGreater; i++) {
      const v = hiBuf[i]!;
      if (v < v1) v1 = v;
    }
    return tHi + frac * (v1 - tHi);
  }
  return Number.NaN;
}

/**
 * Single-pass sample-filtered quantile selection for large arrays. Avoids allocating a full copy of `values` when the
 * requested percentiles lie near the tails. Returns `false` to signal fallback to full quickselect.
 */
function tryBucketLimits(values: Float64Array, options: LimitOptions): Limits | undefined | false {
  const len = values.length;
  const sampleSize = 257;
  const sample = new Float64Array(sampleSize);
  let m = 0;
  for (let i = 0; i < sampleSize; i++) {
    const v = values[Math.floor((i * len) / sampleSize)]!;
    if (Number.isFinite(v)) sample[m++] = v;
  }
  if (m < 64) return false;
  const sub = sample.subarray(0, m);
  sub.sort();
  const needLo = options.min === undefined;
  const needHi = options.max === undefined;
  const pLo = 100 - options.percentile;
  const pHi = options.percentile;
  const margin = Math.max(4, Math.ceil(Math.sqrt(m)));
  const idxLo = Math.min(m - 1, Math.floor((pLo * (m - 1)) / 100) + margin);
  const idxHi = Math.max(0, Math.ceil((pHi * (m - 1)) / 100) - margin);
  const expectedFrac = (needLo ? (idxLo + 1) / m : 0) + (needHi ? (m - idxHi) / m : 0);
  if (expectedFrac > 0.4) return false;

  const tLo = sub[idxLo]!;
  const tHi = sub[idxHi]!;
  const loCap = needLo ? Math.min(len, Math.ceil(len * ((idxLo + margin + 1) / m)) + 1024) : 0;
  const hiCap = needHi ? Math.min(len, Math.ceil(len * ((m - idxHi + margin) / m)) + 1024) : 0;
  const loBuf = needLo ? new Float64Array(loCap) : new Float64Array(0);
  const hiBuf = needHi ? new Float64Array(hiCap) : new Float64Array(0);

  let count = 0;
  let loLess = 0;
  let loEq = 0;
  let hiGreater = 0;
  let hiEq = 0;

  if (needLo && needHi) {
    for (let i = 0; i < len; i++) {
      const v = values[i]!;
      if (v - v === 0) {
        count++;
        if (v <= tLo) {
          if (v < tLo) {
            if (loLess < loCap) loBuf[loLess] = v;
            loLess++;
          } else {
            loEq++;
          }
        }
        if (v >= tHi) {
          if (v > tHi) {
            if (hiGreater < hiCap) hiBuf[hiGreater] = v;
            hiGreater++;
          } else {
            hiEq++;
          }
        }
      }
    }
  } else if (needLo) {
    for (let i = 0; i < len; i++) {
      const v = values[i]!;
      if (v - v === 0) {
        count++;
        if (v <= tLo) {
          if (v < tLo) {
            if (loLess < loCap) loBuf[loLess] = v;
            loLess++;
          } else {
            loEq++;
          }
        }
      }
    }
  } else {
    for (let i = 0; i < len; i++) {
      const v = values[i]!;
      if (v - v === 0) {
        count++;
        if (v >= tHi) {
          if (v > tHi) {
            if (hiGreater < hiCap) hiBuf[hiGreater] = v;
            hiGreater++;
          } else {
            hiEq++;
          }
        }
      }
    }
  }

  if (count === 0) return undefined;
  const low = needLo ? resolveLowBucket(loBuf, loLess, loEq, loCap, tLo, count, pLo) : options.min!;
  if (Number.isNaN(low)) return false;
  const high = needHi ? resolveHighBucket(hiBuf, hiGreater, hiEq, hiCap, tHi, count, pHi) : options.max!;
  if (Number.isNaN(high)) return false;
  return { low, high };
}

/**
 * The limits of an image. `min` and `max` give their side. Each other side is a percentile of the finite values: the
 * option percentile for the upper limit, and 100 less that number for the lower limit. The function partitions a copy,
 * so the values keep their order. The result is undefined when a side needs a percentile and no value is finite.
 */
export function limitsOf(values: Float64Array, options: LimitOptions): Limits | undefined {
  if (options.min !== undefined && options.max !== undefined) return { low: options.min, high: options.max };
  const len = values.length;
  if (options.percentile === 100) {
    let lo = Number.POSITIVE_INFINITY;
    let hi = Number.NEGATIVE_INFINITY;
    let found = false;
    for (let i = 0; i < len; i++) {
      const v = values[i]!;
      if (v - v === 0) {
        found = true;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    if (!found) return undefined;
    return { low: options.min ?? lo, high: options.max ?? hi };
  }
  if (len >= 4096) {
    const fast = tryBucketLimits(values, options);
    if (fast !== false) return fast;
  }
  const finite = new Float64Array(len);
  let count = 0;
  for (let i = 0; i < len; i++) {
    const v = values[i]!;
    if (v - v === 0) finite[count++] = v;
  }
  if (count === 0) return undefined;
  if (options.min !== undefined) {
    return { low: options.min, high: selectPercentile(finite, 0, count - 1, count, options.percentile) };
  }
  if (options.max !== undefined) {
    return { low: selectPercentile(finite, 0, count - 1, count, 100 - options.percentile), high: options.max };
  }
  const lowRank = ((100 - options.percentile) * (count - 1)) / 100;
  const highRank = (options.percentile * (count - 1)) / 100;
  const lowBelow = Math.floor(lowRank);
  const highBelow = Math.floor(highRank);
  if (lowBelow > highBelow) {
    return {
      low: selectPercentile(finite, 0, count - 1, count, 100 - options.percentile),
      high: selectPercentile(finite, 0, count - 1, count, options.percentile),
    };
  }
  // Narrow the search interval for highBelow while partitioning for lowBelow.
  let lo = 0;
  let hi = count - 1;
  let highLo = 0;
  let highHi = count - 1;
  let lowBound = lowBelow;
  while (hi - lo > 16) {
    const mid = (lo + hi) >>> 1;
    if (finite[mid]! < finite[lo]!) {
      const t = finite[lo]!;
      finite[lo] = finite[mid]!;
      finite[mid] = t;
    }
    if (finite[hi]! < finite[lo]!) {
      const t = finite[lo]!;
      finite[lo] = finite[hi]!;
      finite[hi] = t;
    }
    if (finite[hi]! < finite[mid]!) {
      const t = finite[mid]!;
      finite[mid] = finite[hi]!;
      finite[hi] = t;
    }
    const pivot = finite[mid]!;
    const sentinel = hi - 1;
    finite[mid] = finite[sentinel]!;
    finite[sentinel] = pivot;
    let i = lo;
    let j = sentinel;
    for (;;) {
      while (finite[++i]! < pivot) {}
      while (finite[--j]! > pivot) {}
      if (i >= j) break;
      const t = finite[i]!;
      finite[i] = finite[j]!;
      finite[j] = t;
    }
    finite[sentinel] = finite[i]!;
    finite[i] = pivot;
    if (lo <= highLo && highHi <= hi) {
      if (highBelow < i) highHi = i - 1;
      else if (highBelow > i) highLo = i + 1;
      else highLo = i;
    }
    if (lowBelow < i) hi = i - 1;
    else if (lowBelow > i) lo = i + 1;
    else {
      lowBound = hi;
      lo = hi;
      break;
    }
  }
  if (lowBound === lowBelow) {
    for (let i = lo + 1; i <= hi; i++) {
      const v = finite[i]!;
      let j = i - 1;
      while (j >= lo && finite[j]! > v) {
        finite[j + 1] = finite[j]!;
        j--;
      }
      finite[j + 1] = v;
    }
  }
  const lowVal = finite[lowBelow]!;
  let low: number;
  if (lowBelow + 1 >= count) {
    low = lowVal;
  } else {
    const lowFrac = lowRank - lowBelow;
    if (lowFrac === 0) {
      low = lowVal + 0;
    } else {
      let next = finite[lowBelow + 1]!;
      if (lowBound > lowBelow) {
        for (let i = lowBelow + 2; i <= lowBound; i++) {
          const v = finite[i]!;
          if (v < next) next = v;
        }
      }
      low = lowVal + lowFrac * (next - lowVal);
    }
  }
  if (highBelow === lowBelow) {
    const highVal = finite[highBelow]!;
    if (highBelow + 1 >= count) return { low, high: highVal };
    const highFrac = highRank - highBelow;
    if (highFrac === 0) return { low, high: highVal + 0 };
    let next = finite[highBelow + 1]!;
    if (lowBound > highBelow) {
      for (let i = highBelow + 2; i <= lowBound; i++) {
        const v = finite[i]!;
        if (v < next) next = v;
      }
    }
    return { low, high: highVal + highFrac * (next - highVal) };
  }
  if (highLo <= lowBelow) highLo = lowBelow + 1;
  return { low, high: selectPercentile(finite, highLo, highHi, count, options.percentile) };
}

/** The stretch of a number from 0 to 1. Each stretch gives 0 for 0 and 1 for 1. */
export function stretchOf(t: number, kind: Stretch): number {
  if (kind === "sqrt") return Math.sqrt(t);
  if (kind === "log") return Math.log10(1 + LOG_FACTOR * t) / LOG_DENOM;
  if (kind === "asinh") return Math.asinh(ASINH_FACTOR * t) / ASINH_DENOM;
  return t;
}

/**
 * The grey level of a pixel value, from 0 to 255. The limits map the value to a number from 0 to 1, and a number
 * outside is clamped. The level is the stretch of that number times 255, rounded to the nearest integer. A value that
 * is not a number gives 0. Limits whose low is not less than their high give 0.
 */
export function greyOf(value: number, limits: Limits, kind: Stretch): number {
  if (!(limits.high > limits.low) || Number.isNaN(value)) return 0;
  const t = Math.min(1, Math.max(0, (value - limits.low) / (limits.high - limits.low)));
  return Math.round(255 * stretchOf(t, kind));
}

/**
 * The grey pixels of an image, the top row first. The values are in the order of a FITS file, where row 1 is the
 * bottom row, so the function turns the rows. Without limits, each pixel is 0.
 */
export function greyPixels(values: Float64Array, width: number, height: number, limits: Limits | undefined, kind: Stretch): Uint8Array {
  const total = width * height;
  if (limits === undefined || !(limits.high > limits.low)) return new Uint8Array(total);
  const low = limits.low;
  const high = limits.high;
  if (width > 0 && height > 0 && total >= STRETCH_WASM_MIN_PIXELS && isWasmKernelsAvailable()) {
    return stretchGreyPixels(values, width, height, low, high, kind);
  }
  const pixels = new Uint8Array(total);
  const span = high - low;
  const invSpan = 1 / span;
  const useFastScale = Number.isFinite(span) && invSpan > 1e-290 && invSpan < 1e290;
  if (!useFastScale) {
    for (let row = 0; row < height; row++) {
      const from = (height - 1 - row) * width;
      const to = row * width;
      for (let x = 0; x < width; x++) pixels[to + x] = greyOf(values[from + x]!, limits, kind);
    }
    return pixels;
  }
  if (kind === "linear") {
    const scale = 255 / span;
    for (let row = 0; row < height; row++) {
      const from = (height - 1 - row) * width;
      const to = row * width;
      for (let x = 0; x < width; x++) {
        const v = values[from + x]!;
        if (v > low) {
          if (v >= high) {
            pixels[to + x] = 255;
          } else {
            const s = (v - low) * scale;
            const r = (s + 0.5) | 0;
            const d = s - r;
            pixels[to + x] = d > -0.499999 && d < 0.499999 ? r : Math.round(255 * ((v - low) / span));
          }
        }
      }
    }
  } else if (kind === "sqrt") {
    const { fine, coarse } = getSqrtLut();
    for (let row = 0; row < height; row++) {
      const from = (height - 1 - row) * width;
      const to = row * width;
      for (let x = 0; x < width; x++) {
        const v = values[from + x]!;
        if (v > low) {
          if (v >= high) {
            pixels[to + x] = 255;
          } else {
            const approxT = (v - low) * invSpan;
            const g = approxT < FINE_LIMIT ? fine[(approxT * FINE_SCALE) | 0]! : coarse[(approxT * COARSE_BINS) | 0]!;
            pixels[to + x] = g >= 0 ? g : Math.round(255 * Math.sqrt((v - low) / span));
          }
        }
      }
    }
  } else if (kind === "log") {
    const { fine, coarse } = getLogLut();
    for (let row = 0; row < height; row++) {
      const from = (height - 1 - row) * width;
      const to = row * width;
      for (let x = 0; x < width; x++) {
        const v = values[from + x]!;
        if (v > low) {
          if (v >= high) {
            pixels[to + x] = 255;
          } else {
            const approxT = (v - low) * invSpan;
            const g = approxT < FINE_LIMIT ? fine[(approxT * FINE_SCALE) | 0]! : coarse[(approxT * COARSE_BINS) | 0]!;
            pixels[to + x] = g >= 0 ? g : Math.round(255 * (Math.log10(1 + LOG_FACTOR * ((v - low) / span)) / LOG_DENOM));
          }
        }
      }
    }
  } else {
    const lut = getAsinhLut();
    for (let row = 0; row < height; row++) {
      const from = (height - 1 - row) * width;
      const to = row * width;
      for (let x = 0; x < width; x++) {
        const v = values[from + x]!;
        if (v > low) {
          if (v >= high) {
            pixels[to + x] = 255;
          } else {
            const approxT = (v - low) * invSpan;
            const g = lut[(approxT * ASINH_BINS) | 0]!;
            pixels[to + x] = g >= 0 ? g : Math.round(255 * (Math.asinh(ASINH_FACTOR * ((v - low) / span)) / ASINH_DENOM));
          }
        }
      }
    }
  }
  return pixels;
}

/** The stretches of an image. */
export const STRETCHES = ["linear", "log", "sqrt", "asinh"] as const;

/** One stretch of an image. */
export type Stretch = (typeof STRETCHES)[number];

/** The factor of the log stretch: the result is log10(1 + LOG_FACTOR t) / log10(1 + LOG_FACTOR). */
export const LOG_FACTOR = 1000;
/** The factor of the asinh stretch: the result is asinh(ASINH_FACTOR t) / asinh(ASINH_FACTOR). */
export const ASINH_FACTOR = 10;
/** The default of the option percentile. */
export const DEFAULT_PERCENTILE = 99.5;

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
 * The limits of an image. `min` and `max` give their side. Each other side is a percentile of the finite values: the
 * option percentile for the upper limit, and 100 less that number for the lower limit. The function sorts a copy, so
 * the values keep their order. The result is undefined when a side needs a percentile and no value is finite.
 */
export function limitsOf(values: Float64Array, options: LimitOptions): Limits | undefined {
  if (options.min !== undefined && options.max !== undefined) return { low: options.min, high: options.max };
  let count = 0;
  for (let i = 0; i < values.length; i++) {
    if (Number.isFinite(values[i]!)) count += 1;
  }
  if (count === 0) return undefined;
  const sorted = new Float64Array(count);
  let at = 0;
  for (let i = 0; i < values.length; i++) {
    const value = values[i]!;
    if (Number.isFinite(value)) sorted[at++] = value;
  }
  sorted.sort();
  return {
    low: options.min ?? percentileOf(sorted, 100 - options.percentile),
    high: options.max ?? percentileOf(sorted, options.percentile),
  };
}

/** The stretch of a number from 0 to 1. Each stretch gives 0 for 0 and 1 for 1. */
export function stretchOf(t: number, kind: Stretch): number {
  if (kind === "sqrt") return Math.sqrt(t);
  if (kind === "log") return Math.log10(1 + LOG_FACTOR * t) / Math.log10(1 + LOG_FACTOR);
  if (kind === "asinh") return Math.asinh(ASINH_FACTOR * t) / Math.asinh(ASINH_FACTOR);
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
  const pixels = new Uint8Array(width * height);
  if (limits === undefined) return pixels;
  for (let row = 0; row < height; row++) {
    const from = (height - 1 - row) * width;
    const to = row * width;
    for (let x = 0; x < width; x++) pixels[to + x] = greyOf(values[from + x]!, limits, kind);
  }
  return pixels;
}

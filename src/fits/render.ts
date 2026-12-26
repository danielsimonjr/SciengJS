import { isTileImage } from "./table.ts";
import { tileWork } from "./tiles.ts";
import { RenderError } from "../errors.ts";
import { checkImageMemory, chooseImage, readPlane } from "./image.ts";
import { writeGreyPng } from "./png.ts";
import { readFits } from "./reader.ts";
import { DEFAULT_PERCENTILE, greyPixels, limitsOf, STRETCHES, type Stretch } from "./stretch.ts";

/** The options of an image of a FITS file. */
export interface FitsImageOptions {
  hdu?: number;
  plane?: number;
  stretch: Stretch;
  min?: number;
  max?: number;
  percentile: number;
}

/** The PNG of an image, its size in pixels and the warnings of the render. */
export interface FitsPng {
  png: Uint8Array;
  width: number;
  height: number;
  warnings: string[];
}

/** The names of the options of an image. */
const OPTION_NAMES: readonly string[] = ["hdu", "plane", "stretch", "min", "max", "percentile"];

/** A whole number option of `least` or more, or undefined when the option is absent. */
function readInteger(options: Record<string, unknown>, name: string, least: number, rule: string): number | undefined {
  const value: unknown = options[name];
  if (value === undefined) return undefined;
  if (typeof value === "number" && Number.isInteger(value) && value >= least) return value;
  throw new RenderError("E_INPUT", `option ${name} must be ${rule}`);
}

/** A finite number option, or undefined when the option is absent. */
function readNumber(options: Record<string, unknown>, name: string): number | undefined {
  const value: unknown = options[name];
  if (value === undefined) return undefined;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  throw new RenderError("E_INPUT", `option ${name} must be a finite number`);
}

/**
 * Reads the options of an image. A name that is not an option of an image, and a value of the wrong kind or outside
 * its range, reject with E_INPUT. `min` and `max` together must leave a range.
 */
export function readImageOptions(options: Record<string, unknown>): FitsImageOptions {
  for (const name of Object.keys(options)) {
    if (!OPTION_NAMES.includes(name)) throw new RenderError("E_INPUT", `fits to an image takes no option ${name}`);
  }
  const hdu = readInteger(options, "hdu", 0, "an integer that is not negative");
  const plane = readInteger(options, "plane", 1, "an integer of 1 or more");
  const stretch: unknown = options.stretch ?? "linear";
  if (!(STRETCHES as readonly unknown[]).includes(stretch)) {
    throw new RenderError("E_INPUT", `option stretch must be one of ${STRETCHES.join(", ")}`);
  }
  const min = readNumber(options, "min");
  const max = readNumber(options, "max");
  const percentile: unknown = options.percentile ?? DEFAULT_PERCENTILE;
  if (!(typeof percentile === "number" && percentile > 50 && percentile <= 100)) {
    throw new RenderError("E_INPUT", "option percentile must be a number above 50 and not more than 100");
  }
  if (min !== undefined && max !== undefined) checkRange(min, max);
  return { hdu, plane, stretch: stretch as Stretch, min, max, percentile };
}

/** Rejects limits with no range with E_INPUT. */
function checkRange(low: number, high: number): void {
  if (!(low < high)) throw new RenderError("E_INPUT", `the lower limit ${low} is not less than the upper limit ${high}`);
}

/** The warning of the pixels with no value. */
function blankWarning(count: number): string {
  return count === 1 ? "1 pixel has no value and draws black" : `${count} pixels have no value and draw black`;
}

/**
 * Renders one image of a FITS file to a grey PNG of 8 bits. The reader checks the file. The size check of the image
 * comes before an array of its pixels exists. The limits come from the options `min` and `max`, or from the
 * percentiles of the finite pixel values. A pixel with no value draws black. Row 1 of the file is the bottom row.
 */
export function renderFitsPng(bytes: Uint8Array, rawOptions: Record<string, unknown>, maxMemoryMb: number): FitsPng {
  const options = readImageOptions(rawOptions);
  const file = readFits(bytes);
  const choice = chooseImage(file, options);
  const { width, height } = choice;
  checkImageMemory(width, height, maxMemoryMb, isTileImage(choice.unit) ? tileWork(choice.unit) : 0);
  const warnings = [...file.warnings, ...choice.warnings];
  const plane = readPlane(bytes, choice);
  if (plane.blank > 0) warnings.push(blankWarning(plane.blank));
  const limits = limitsOf(plane.values, options);
  if (limits !== undefined && !(limits.low < limits.high)) {
    if (options.min !== undefined || options.max !== undefined) checkRange(limits.low, limits.high);
    warnings.push(`the lower limit and the upper limit are both ${limits.low}, so each pixel draws black (see the options min and max)`);
  }
  const pixels = greyPixels(plane.values, width, height, limits, options.stretch);
  return { png: writeGreyPng(width, height, pixels), width, height, warnings };
}

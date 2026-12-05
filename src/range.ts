/**
 * The values that a number may take. Each bound is optional. A bound is inclusive unless its `Exclusive` flag is set.
 * The check of a configuration value and the check of a render option share this type, so a range is read one way.
 */
export interface NumberRange {
  min?: number;
  max?: number;
  /** The value must be greater than `min`, not equal to it. */
  minExclusive?: boolean;
  /** The value must be less than `max`, not equal to it. */
  maxExclusive?: boolean;
  /** The value must be a whole number. */
  integer?: boolean;
}

/** Tells whether a value is a finite number inside the range. A value that is not a number is outside every range. */
export function inRange(value: unknown, range: NumberRange): value is number {
  if (typeof value !== "number" || !Number.isFinite(value)) return false;
  if (range.integer === true && !Number.isInteger(value)) return false;
  if (range.min !== undefined && (range.minExclusive === true ? value <= range.min : value < range.min)) return false;
  if (range.max !== undefined && (range.maxExclusive === true ? value >= range.max : value > range.max)) return false;
  return true;
}

/** The text of the allowed values of a range, for a message: "a whole number from 1 to 9", "a finite number greater than 0". */
export function describeNumber(range: NumberRange): string {
  const noun = range.integer === true ? "a whole number" : "a finite number";
  const { min, max } = range;
  if (range.integer === true && min !== undefined && max !== undefined && range.minExclusive !== true && range.maxExclusive !== true) {
    return `${noun} from ${min} to ${max}`;
  }
  const parts: string[] = [];
  if (min !== undefined) parts.push(range.minExclusive === true ? `greater than ${min}` : `of at least ${min}`);
  if (max !== undefined) parts.push(range.maxExclusive === true ? `less than ${max}` : `not more than ${max}`);
  return parts.length === 0 ? noun : `${noun} ${parts.join(" and ")}`;
}

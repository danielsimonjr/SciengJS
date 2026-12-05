/**
 * The characters that the scan of a TeX source has read. Every search, loop and expression in the scan adds the
 * characters that it reads. A test sets `characters` to zero, runs a scan and reads the count, so that the test checks
 * the growth of the work in steps and not in time. A test can also set `limit`: a scan that reads more characters than
 * the limit throws `ScanLimitError` at once, so a scan that is too slow ends early. The limit is infinite by default.
 */
export const scanWork = { characters: 0, limit: Number.POSITIVE_INFINITY };

/** The error of a scan that has read more characters than `scanWork.limit`. */
export class ScanLimitError extends Error {}

/** Adds `n` characters to the count. Throws `ScanLimitError` when the count is over the limit. */
export function count(n: number): void {
  scanWork.characters += n;
  if (scanWork.characters > scanWork.limit) throw new ScanLimitError(`the scan read more than ${scanWork.limit} characters`);
}

/** Adds the characters of the range from `from` up to, but not including, `to`. A range with no characters adds nothing. */
export function countRead(from: number, to: number): void {
  if (to > from) count(to - from);
}

/**
 * Finds the first `needle` at or after `from`, as `text.indexOf` does, and counts the characters that the search read.
 * A search that finds nothing has read the text up to its end. The count adds the characters after the search, so a
 * search that one call makes is never longer than the text.
 */
export function indexFrom(text: string, needle: string, from: number): number {
  const at = text.indexOf(needle, from);
  countRead(from, at < 0 ? text.length : at + needle.length);
  return at;
}

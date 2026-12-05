/**
 * The work that a scan of a source has done. Every search, loop and expression in a scan adds the characters (or the
 * bytes) that it reads, and every copy of bytes into a text adds the bytes that it copies. A test sets `characters` and
 * `copied` to zero, runs a scan and reads the counts, so that the test checks the growth of the work in steps and not
 * in time. A test can also set `limit`: a scan that reads more than the limit throws `ScanLimitError` at once, so a scan
 * that is too slow ends early. The limit is infinite by default. The TeX package scan and the STEP and IGES unit check
 * use the counts. The wall check and the gap check of the design for manufacture count their geometry in the same way:
 * `sections` is the number of sections that they cut, and `steps` is the number of vertices, candidates and edges that
 * their operations read.
 */
export const scanWork = { characters: 0, copied: 0, sections: 0, steps: 0, limit: Number.POSITIVE_INFINITY };

/** The error of a scan that has read more than `scanWork.limit`. */
export class ScanLimitError extends Error {}

/** Adds `n` characters to the count. Throws `ScanLimitError` when the count is over the limit. */
export function count(n: number): void {
  scanWork.characters += n;
  if (scanWork.characters > scanWork.limit) throw new ScanLimitError(`the scan read more than ${scanWork.limit} characters`);
}

/** Adds `n` steps of a section operation to the count. */
export function countSteps(n: number): void {
  scanWork.steps += n;
}

/** Adds one section that a section check has cut. */
export function countSection(): void {
  scanWork.sections += 1;
}

/** Adds the characters of the range from `from` up to, but not including, `to`. A range with no characters adds nothing. */
export function countRead(from: number, to: number): void {
  if (to > from) count(to - from);
}

/** Adds `n` bytes that the scan copied into a text. */
export function countCopy(n: number): void {
  scanWork.copied += n;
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

/**
 * Runs one task for each item, with not more than `limit` tasks at one time. A new task starts when one task ends.
 * The tasks start in the order of the items, and the results keep that order. A task that rejects rejects the call,
 * so a caller that wants each result settles each task itself. A limit that is not a whole number of 1 or more throws.
 */
export async function runBounded<T, R>(items: readonly T[], limit: number, run: (item: T, index: number) => Promise<R>): Promise<R[]> {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError(`the limit of a bounded run must be a whole number of 1 or more, got ${limit}`);
  const results = new Array<R>(items.length);
  let next = 0;
  const lane = async (): Promise<void> => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await run(items[index] as T, index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
  return results;
}

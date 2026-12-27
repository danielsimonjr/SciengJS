// Fit whole objects. Indices, names and offsets can acquire more digits as the files grow.
export function fit(target: number, estimate: number, build: (copies: number) => Uint8Array): Uint8Array {
  let low = 0;
  let high = Infinity;
  let count = Math.max(1, Math.floor(target / estimate));
  let best: Uint8Array | undefined;
  while (low + 1 < high) {
    const bytes = build(count);
    if (bytes.length <= target) {
      best = bytes;
      low = count;
    } else high = count;
    const guess = Math.floor(count * target / bytes.length);
    count = Math.max(low + 1, Math.min(high - 1, guess));
  }
  if (!best) throw new RangeError("One geometry object exceeds the size target");
  return best;
}

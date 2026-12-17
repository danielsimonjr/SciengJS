/**
 * A typed array with room for `extra` values after its first `used` values. The function gives the same array when it
 * has the room. Otherwise it gives a copy of two times the length, or of the needed length when that is larger. The
 * caller checks its limit before it asks for room, so the array never grows past the limit of the caller by more than
 * a factor of two.
 */
export function withRoom<T extends Float32Array | Uint32Array>(data: T, used: number, extra: number): T {
  if (used + extra <= data.length) return data;
  const next = new (data.constructor as new (length: number) => T)(Math.max(used + extra, data.length * 2));
  next.set(data.subarray(0, used));
  return next;
}
